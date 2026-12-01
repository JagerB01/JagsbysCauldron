import assert from "node:assert/strict";
import fs from "node:fs";

const moduleDir = new URL("../Jagsbys_Cauldron_BP/scripts/modules/", import.meta.url);
const source = (file) => fs.readFileSync(new URL(file, moduleDir), "utf8");
const dataModule = (code) => `data:text/javascript;base64,${Buffer.from(code).toString("base64")}`;
const recipesModule = dataModule(source("alchemy/recipes.js"));
const { planBrew, REAGENTS } = await import(recipesModule);
const reagent = (effect) => REAGENTS.find(recipe => recipe.effect === effect);

assert.equal(planBrew({ reagent: reagent("nightvision"), upgrade: "strong" }), undefined);
assert.equal(planBrew({ reagent: reagent("strength"), reversed: true }), undefined);
assert.equal(planBrew({ reagent: reagent("poison"), reversed: true, upgrade: "long" }), undefined);
assert.equal(planBrew({ reagent: reagent("swiftness"), reversed: true, upgrade: "strong" }).effectId, "minecraft:strong_slowness");
assert.equal(planBrew({ reagent: reagent("swiftness"), splash: true, upgrade: "long" }).effectId, "minecraft:long_swiftness");

let interact;
let enabled = true;
const pending = [];
const responses = [];
const close = { canceled: true };
const messages = [];
const forms = [];
const resolved = [];
const tableFuel = new Map();
const blockChanged = {};
const storageKey = "jagsby:alchemy_fuel:minecraft:overworld:0,64,0";
const dimension = {
  id: "minecraft:overworld",
  getBlock: () => table,
};
const table = { typeId: "jagsby:alchemy_table", dimension, location: { x: 0, y: 64, z: 0 } };
let slots = [];
let rejectSlot;
const inventory = {
  get size() { return slots.length; },
  getItem(slot) { return slots[slot]?.clone(); },
  setItem(slot, item) {
    if (slot === rejectSlot) {
      rejectSlot = undefined;
      throw new Error("Simulated inventory failure");
    }
    slots[slot] = item?.clone();
  },
};
const player = {
  id: "brewer",
  isValid: true,
  isSneaking: false,
  dimension,
  location: { x: 1, y: 64, z: 1 },
  getComponent(name) { return name === "minecraft:inventory" ? { container: inventory } : undefined; },
  sendMessage(message) { messages.push(message); },
};

function item(typeId, amount = 1, effectId) {
  return {
    typeId, amount, effectId,
    clone() { return item(this.typeId, this.amount, this.effectId); },
    getComponent(name) {
      return name === "minecraft:potion" && this.effectId
        ? { potionEffectType: { id: this.effectId } }
        : undefined;
    },
  };
}
function ids() {
  return slots.map(entry => entry && [entry.typeId, entry.amount, entry.effectId]);
}
class ActionFormData {
  buttons = [];
  icons = [];
  title(text) { this.heading = text; return this; }
  body(text) { this.message = text; return this; }
  button(text, icon) { this.buttons.push(text); this.icons.push(icon); return this; }
  async show() {
    forms.push(this);
    const response = responses.shift();
    if (typeof response === "function") return response(this);
    if (response === null) return { canceled: true };
    assert.ok(response, "Unexpected form: " + this.heading);
    const selection = this.buttons.findIndex(label => label.startsWith(response));
    assert.notEqual(selection, -1, `Missing button ${response} in ${this.buttons.join(", ")}`);
    return { selection };
  }
}
globalThis.alchemyMocks = {
  world: {
    beforeEvents: { playerInteractWithBlock: { subscribe(callback) { interact = callback; } } },
    afterEvents: Object.fromEntries(["playerPlaceBlock", "playerBreakBlock"].map(name => [
      name, { subscribe(callback) { blockChanged[name] = callback; } },
    ])),
    getDynamicProperty(key) { return tableFuel.get(key); },
    setDynamicProperty(key, value) {
      if (value === undefined) tableFuel.delete(key);
      else tableFuel.set(key, value);
    },
  },
  system: { run(callback) { pending.push(callback); } },
  Potions: {
    resolve(effectId, deliveryId) {
      resolved.push({ effectId, deliveryId });
      const id = deliveryId === "ThrownSplash" ? "minecraft:splash_potion" : "minecraft:potion";
      return item(id, 1, effectId);
    },
  },
  ActionFormData,
  isCauldronModuleActive(name) { return name === "alchemy" && enabled; },
};
await import(dataModule(source("alchemy.js")
  .replace(/^import .* from "(?:@minecraft\/server(?:-ui)?|\.\.\/module_controller\.js)";\n/gm, "")
  .replace('"./alchemy/recipes.js"', JSON.stringify(recipesModule))
  .replace(/^/, "const { world, system, Potions, ActionFormData, isCauldronModuleActive } = globalThis.alchemyMocks;\n")));

function click(block = table, isFirstEvent = true) {
  const event = { player, block, isFirstEvent, cancel: false };
  interact(event);
  return event.cancel;
}
async function run(...steps) {
  responses.push(...steps);
  assert.equal(click(), true);
  assert.equal(click(), true);
  assert.equal(click(table, false), true);
  assert.equal(pending.length, 1);
  await pending.shift()();
  assert.deepEqual(responses, []);
}

assert.equal(click({ typeId: "minecraft:stone" }), false);
enabled = false;
assert.equal(click(), false);
enabled = true;
player.isSneaking = true;
assert.equal(click(), false);
player.isSneaking = false;
assert.equal(pending.length, 0);

// Refueling consumes one powder, and a full inventory can reuse the bottle slot.
slots = [
  item("minecraft:potion", 1, "minecraft:water"),
  item("minecraft:nether_wart", 2),
  item("minecraft:blaze_powder", 3),
  item("minecraft:gunpowder", 2),
  item("minecraft:glowstone_dust", 2),
  item("minecraft:stone", 64),
];
await run(form => {
  assert.deepEqual(form.buttons.slice(0, 10), [
    "Select", "Select", "Drinkable", "None", "None",
    "Select a reagent", "0 / 20", "Refuel", "Brew unavailable", "Close",
  ]);
  assert.deepEqual(form.buttons.slice(10, 12), ["Nether Wart ×2", " "]);
  assert.deepEqual(form.buttons.slice(12, 24).filter(label => label.trim()), ["Blaze Powder ×3"]);
  assert.deepEqual(form.buttons.slice(24, 31), [
    "Gunpowder ×2", " ", "No matching items", " ", "No matching items", " ", " ",
  ]);
  assert.equal(form.icons[6], "textures/ui/jagsby_alchemy/fuel_0");
  return { selection: 7 };
}, form => {
  assert.equal(form.buttons[6], "20 / 20");
  assert.equal(form.buttons[7], "Refuel unavailable");
  return { selection: 10 };
}, "Blaze Powder ×", "Gunpowder ×", "Glowstone Dust ×", form => {
  assert.equal(form.buttons[0], "Nether Wart");
  assert.equal(form.buttons[5], "Splash Potion of Strength II");
  assert.equal(form.icons[5], "textures/items/potion_bottle_splash_damageBoost");
  assert.equal(form.buttons[8], "Brew");
  return { selection: 8 };
}, form => {
  assert.match(form.message, /Brewed Splash Potion of Strength II/);
  assert.equal(form.buttons[6], "19 / 20");
  assert.equal(form.buttons[8], "Brew unavailable");
  return close;
});
assert.equal(tableFuel.get(storageKey), 19);
assert.deepEqual(resolved.at(-1), { effectId: "minecraft:strong_strength", deliveryId: "ThrownSplash" });
assert.deepEqual(ids(), [
  ["minecraft:splash_potion", 1, "minecraft:strong_strength"],
  ["minecraft:nether_wart", 1, undefined],
  ["minecraft:blaze_powder", 1, undefined],
  ["minecraft:gunpowder", 1, undefined],
  ["minecraft:glowstone_dust", 1, undefined],
  ["minecraft:stone", 64, undefined],
]);

slots = [
  item("minecraft:potion", 1, "minecraft:water"),
  item("minecraft:nether_wart"),
  item("minecraft:golden_carrot"),
  item("minecraft:fermented_spider_eye"),
  item("minecraft:redstone"),
];
await run("Nether Wart ×", "Golden Carrot ×", "Fermented Spider Eye ×", form => {
  assert.deepEqual(form.buttons.slice(28, 31), ["Redstone ×1", " ", " "]);
  return { selection: 28 };
}, "Brew", null);
assert.deepEqual(resolved.at(-1), { effectId: "minecraft:long_invisibility", deliveryId: "Consume" });
assert.equal(slots.filter(Boolean).length, 1);
assert.equal(tableFuel.get(storageKey), 18);

slots = [
  item("minecraft:potion", 1, "minecraft:water"),
  item("minecraft:nether_wart"),
  item("minecraft:sugar"),
];
const original = ids();
const brewed = resolved.length;
await run("Nether Wart ×", "Sugar ×", form => {
  slots[1] = undefined; // Inventory changed while the preview was open.
  return { selection: form.buttons.indexOf("Brew") };
}, form => {
  assert.match(form.message, /Missing Nether Wart/);
  return close;
});
assert.equal(resolved.length, brewed);
assert.equal(tableFuel.get(storageKey), 18);
slots[1] = item("minecraft:nether_wart");
assert.deepEqual(ids(), original);

await run("Nether Wart ×", "Sugar ×", form => {
  player.location = { x: 100, y: 64, z: 100 };
  return { selection: form.buttons.indexOf("Brew") };
});
assert.deepEqual(ids(), original);
assert.match(messages.at(-1), /Stay near/);
player.location = { x: 1, y: 64, z: 1 };

const warn = console.warn;
console.warn = () => {};
try {
  await run("Nether Wart ×", "Sugar ×", form => {
    rejectSlot = 2;
    return { selection: form.buttons.indexOf("Brew") };
  });
} finally {
  console.warn = warn;
}
assert.deepEqual(ids(), original);
assert.equal(tableFuel.get(storageKey), 18);
assert.match(messages.at(-1), /ran into a problem/);

blockChanged.playerBreakBlock({ block: table, brokenBlockPermutation: { type: { id: table.typeId } } });
assert.equal(tableFuel.has(storageKey), false);
tableFuel.set(storageKey, 8);
blockChanged.playerPlaceBlock({ block: table });
assert.equal(tableFuel.has(storageKey), false);
await run("Nether Wart ×", "Sugar ×", form => {
  assert.equal(form.buttons[8], "Brew unavailable");
  return { selection: 8 };
}, form => {
  assert.match(form.message, /Add blaze powder/);
  return close;
});
assert.deepEqual(ids(), original);

// A player with every reagent can clear the chosen one from the last row.
slots = [item("minecraft:nether_wart"), ...REAGENTS.map(entry => item(entry.id, 2))];
await run(form => {
  assert.deepEqual(form.buttons.slice(12, 23), REAGENTS.map(entry => `${entry.name} ×2`));
  return { selection: 22 };
}, form => {
  assert.equal(form.buttons[1], REAGENTS.at(-1).name);
  assert.equal(form.buttons[23], "Clear slot");
  return { selection: 23 };
}, form => {
  assert.equal(form.buttons[1], "Select");
  assert.equal(form.buttons[5], "Select a reagent");
  return close;
});
assert.ok(forms.every(form => form.heading === "JF_CHARTER|CauldronAlchemy/Table"));
console.log("PASS: inventory-only choices on one workbench, potion preview, instant brewing, fuel and inventory rechecks.");
