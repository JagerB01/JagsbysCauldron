import assert from "node:assert/strict";
import fs from "node:fs";

const moduleDir = new URL("../Jagsbys_Cauldron_BP/scripts/modules/", import.meta.url);
const source = (file) => fs.readFileSync(new URL(file, moduleDir), "utf8");
const dataModule = (code) => `data:text/javascript;base64,${Buffer.from(code).toString("base64")}`;
const recipesModule = dataModule(source("alchemy/recipes.js"));
const { BREWABLE_RECIPES_LABEL, brewVariants, DURATION_FIELD_WIDTH, durationText, planBrew, REAGENTS } = await import(recipesModule);
const variants = [...brewVariants()];
const reagent = (effect) => REAGENTS.find(recipe => recipe.effect === effect);
const availabilityOffset = BREWABLE_RECIPES_LABEL.length + variants.length * DURATION_FIELD_WIDTH;

function previewDuration(payload, index) {
  const start = BREWABLE_RECIPES_LABEL.length + index * DURATION_FIELD_WIDTH;
  return payload.slice(start, start + DURATION_FIELD_WIDTH).trim();
}

assert.equal(planBrew({ reagent: reagent("nightvision"), upgrade: "strong" }), undefined);
assert.equal(planBrew({ reagent: reagent("strength"), reversed: true }), undefined);
assert.equal(planBrew({ reagent: reagent("poison"), reversed: true, upgrade: "long" }), undefined);
assert.equal(planBrew({ reagent: reagent("swiftness"), reversed: true, upgrade: "strong" }).effectId, "minecraft:strong_slowness");
assert.equal(planBrew({ reagent: reagent("swiftness"), splash: true, upgrade: "long" }).effectId, "minecraft:long_swiftness");
assert.equal(planBrew({ reagent: reagent("swiftness") }).durationSeconds, 180);
assert.equal(planBrew({ reagent: reagent("swiftness"), reversed: true, upgrade: "long" }).durationSeconds, 240);
assert.equal(planBrew({ reagent: reagent("swiftness"), reversed: true, upgrade: "strong", splash: true }).durationSeconds, 20);
assert.equal(planBrew({ reagent: reagent("regeneration"), splash: true, upgrade: "long" }).durationSeconds, 120);
assert.equal(planBrew({ reagent: reagent("healing"), reversed: true, upgrade: "strong", splash: true }).durationSeconds, 0);
for (const { plan, reagent, reversed, upgrade } of variants) {
  assert.ok(Number.isInteger(plan.durationSeconds) && plan.durationSeconds >= 0);
  assert.equal(plan.durationSeconds, planBrew({ reagent, reversed, upgrade }).durationSeconds);
}

let interact;
let start;
let workbench;
let enabled = true;
const pending = [];
const responses = [];
const retryWaits = [];
const close = { canceled: true };
const messages = [];
const forms = [];
const resolved = [];
const brewSounds = [];
const brewEvents = [];
const tableFuel = new Map();
const blockChanged = {};
const storageKey = "jagsby:alchemy_fuel:minecraft:overworld:0,64,0";
const dimension = {
  id: "minecraft:overworld",
  getBlock: () => table,
  playSound(name, location) { brewSounds.push({ name, location, fuel: tableFuel.get(storageKey) }); },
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
  selectedSlotIndex: 0,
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
class ModalFormData {
  dropdowns = [];
  labels = [];
  title(text) { this.heading = text; return this; }
  submitButton(text) { this.submit = text; return this; }
  dropdown(name, items, options) { this.dropdowns.push({ name, items, options }); return this; }
  label(text) { this.labels.push(text); return this; }
  async show() {
    forms.push(this);
    const response = responses.shift();
    assert.ok(response, "Unexpected form: " + this.heading);
    return typeof response === "function" ? response(this) : response;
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
  system: {
    beforeEvents: { startup: { subscribe(callback) { start = callback; } } },
    run(callback) { pending.push(callback); },
    async waitTicks(ticks) { retryWaits.push(ticks); },
    sendScriptEvent(id, message) {
      brewEvents.push({ id, payload: JSON.parse(message), fuel: tableFuel.get(storageKey), items: ids() });
    },
  },
  Potions: {
    getEffectType(effectId) {
      // A distinct duration checks that the preview uses the runtime's data over its reference value.
      if (effectId === "minecraft:long_slow_falling") return { durationTicks: 2380 };
      if (effectId === "minecraft:strong_slowness") return { durationTicks: 400 };
    },
    resolve(effectId, deliveryId) {
      resolved.push({ effectId, deliveryId });
      const id = deliveryId === "ThrownSplash" ? "minecraft:splash_potion" : "minecraft:potion";
      return item(id, 1, effectId);
    },
  },
  ModalFormData,
  isCauldronModuleActive(name) { return name === "alchemy" && enabled; },
};
await import(dataModule(source("alchemy.js")
  .replace(/^import .* from "(?:@minecraft\/server(?:-ui)?|\.\.\/module_controller\.js)";\n/gm, "")
  .replace('"./alchemy/recipes.js"', JSON.stringify(recipesModule))
  .replace(/^/, "const { world, system, Potions, ModalFormData, isCauldronModuleActive } = globalThis.alchemyMocks;\n")));
start({
  blockComponentRegistry: {
    registerCustomComponent(name, handlers) {
      assert.equal(name, "jagsby:alchemy_workbench");
      workbench = handlers;
    },
  },
});

function click(block = table, isFirstEvent = true, itemStack) {
  const event = { player, block, isFirstEvent, itemStack, cancel: false };
  interact(event);
  if (!event.cancel && block === table && itemStack?.typeId !== "minecraft:bucket") {
    workbench.onPlayerInteract({ block, player });
  }
  return event.cancel;
}
async function run(response, itemStack) {
  const steps = Array.isArray(response) ? response : [response];
  responses.push(...steps);
  assert.equal(click(table, true, itemStack), false);
  assert.equal(click(table, true, itemStack), false);
  assert.equal(click(table, false), true);
  assert.equal(pending.length, 1);
  const initialCount = forms.length;
  await pending.shift()();
  assert.equal(forms.length, initialCount + steps.length, "The workbench returns only after a submission.");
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
await run(close, item("minecraft:stone"));
await run(close, item("minecraft:bucket"));

// An empty table charges and brews atomically, including when the reagent is also blaze powder.
slots = [
  undefined,
  item("minecraft:nether_wart", 2),
  item("minecraft:blaze_powder", 3),
  item("minecraft:gunpowder", 2),
  item("minecraft:glowstone_dust", 2),
  item("minecraft:stone", 64),
  undefined,
  undefined,
];
await run([form => {
  assert.equal(form.submit, "Brew");
  assert.deepEqual(form.dropdowns.map(entry => entry.name), ["Base", "Reagent", "Gunpowder", "Reversal", "Upgrade"]);
  assert.deepEqual(form.dropdowns.map(entry => entry.items), [
    ["Select Nether Wart", "Nether Wart ×2"],
    ["Select a reagent", "Blaze Powder ×3"],
    ["Drinkable", "Gunpowder ×2"],
    ["No reversal · none owned"],
    ["No upgrade", "Glowstone Dust ×2"],
  ]);
  assert.ok(form.dropdowns.every(entry => entry.options.defaultValueIndex === 0));
  assert.equal(form.labels[0], "Fuel: 0 / 20");
  const expected = [...brewVariants()]
    .filter(({ reagent, upgrade }) => reagent.effect === "strength" && upgrade !== "long")
    .map(({ index }) => index);
  assert.ok(form.labels[2].startsWith(BREWABLE_RECIPES_LABEL));
  assert.equal(form.labels[2].slice(availabilityOffset), `|${expected.join("|")}|`);
  for (const { index, plan } of variants) {
    const expectedTime = plan.effectId === "minecraft:long_slow_falling" ? "1:59" : durationText(plan.durationSeconds);
    assert.equal(previewDuration(form.labels[2], index), expectedTime, plan.name);
  }
  return { formValues: [1, 1, 1, 0, 1] };
}, form => {
  assert.deepEqual(form.dropdowns.map(entry => entry.options.defaultValueIndex), [1, 1, 1, 0, 1]);
  assert.equal(form.labels[0], "Fuel: 19 / 20");
  assert.match(form.labels[1], /Brewed Splash Potion of Strength II ×3/);
  return close;
}]);
assert.equal(tableFuel.get(storageKey), 19);
assert.deepEqual(resolved.at(-1), { effectId: "minecraft:strong_strength", deliveryId: "ThrownSplash" });
assert.deepEqual(ids(), [
  ["minecraft:splash_potion", 1, "minecraft:strong_strength"],
  ["minecraft:nether_wart", 1, undefined],
  ["minecraft:blaze_powder", 1, undefined],
  ["minecraft:gunpowder", 1, undefined],
  ["minecraft:glowstone_dust", 1, undefined],
  ["minecraft:stone", 64, undefined],
  ["minecraft:splash_potion", 1, "minecraft:strong_strength"],
  ["minecraft:splash_potion", 1, "minecraft:strong_strength"],
]);
assert.deepEqual(brewEvents, [{
  id: "jagsby_cauldron:alchemy_brewed",
  payload: {
    playerId: player.id,
    effectId: "minecraft:strong_strength",
    deliveryId: "ThrownSplash",
    ingredients: ["minecraft:nether_wart", "minecraft:blaze_powder", "minecraft:gunpowder", "minecraft:glowstone_dust"],
    count: 3,
  },
  fuel: 19,
  items: ids(),
}]);

slots = [
  item("minecraft:potion", 1, "minecraft:water"),
  item("minecraft:nether_wart"),
  item("minecraft:golden_carrot"),
  item("minecraft:fermented_spider_eye"),
  item("minecraft:redstone"),
];
await run([form => {
  assert.deepEqual(form.dropdowns[3].items, ["No reversal", "Fermented Spider Eye ×1"]);
  assert.deepEqual(form.dropdowns[4].items, ["No upgrade", "Redstone ×1"]);
  return { formValues: [1, 1, 0, 1, 1, undefined, undefined] };
}, form => {
  assert.deepEqual(form.dropdowns.map(entry => entry.options.defaultValueIndex), [0, 0, 0, 0, 0]);
  return close;
}]);
assert.deepEqual(resolved.at(-1), { effectId: "minecraft:long_invisibility", deliveryId: "Consume" });
assert.equal(slots.filter(Boolean).length, 4);
assert.equal(slots[0].effectId, "minecraft:water");
assert.deepEqual(slots.slice(1, 4).map(stack => stack.effectId), Array(3).fill("minecraft:long_invisibility"));
assert.equal(tableFuel.get(storageKey), 18);

slots = [
  item("minecraft:potion", 1, "minecraft:water"),
  item("minecraft:nether_wart"),
  item("minecraft:sugar"),
  undefined,
];
const original = ids();
const brewed = resolved.length;
const swiftness = { formValues: [1, 1, 0, 0, 0] };
await run(close);
await run({ formValues: [1, 3, 0, 0, 0] });
assert.deepEqual(ids(), original);

await run([() => {
  slots[1] = undefined; // Inventory changed while the modal was open.
  return swiftness;
}, close]);
assert.match(forms.at(-1).labels[1], /Missing Nether Wart/);
assert.equal(resolved.length, brewed);
assert.equal(tableFuel.get(storageKey), 18);
slots[1] = item("minecraft:nether_wart");
assert.deepEqual(ids(), original);

await run(() => {
  player.location = { x: 100, y: 64, z: 100 };
  return swiftness;
});
assert.deepEqual(ids(), original);
assert.match(messages.at(-1), /Stay near/);
player.location = { x: 1, y: 64, z: 1 };

const warn = console.warn;
console.warn = () => {};
try {
  await run(() => {
    rejectSlot = 3; // The last potion write fails after the first two have been placed.
    return swiftness;
  });
} finally {
  console.warn = warn;
}
assert.deepEqual(ids(), original);
assert.equal(tableFuel.get(storageKey), 18);
assert.match(messages.at(-1), /ran into a problem/);

slots.push(item("minecraft:glowstone_dust"));
await run([{ formValues: [1, 1, 0, 0, 1] }, close]); // Sugar supports Glowstone.
assert.equal(resolved.at(-1).effectId, "minecraft:strong_swiftness");

blockChanged.playerBreakBlock({ block: table, brokenBlockPermutation: { type: { id: table.typeId } } });
assert.equal(tableFuel.has(storageKey), false);
tableFuel.set(storageKey, 8);
blockChanged.playerPlaceBlock({ block: table });
assert.equal(tableFuel.has(storageKey), false);
slots = [item("minecraft:potion", 1, "minecraft:water"), item("minecraft:nether_wart"), item("minecraft:blaze_powder")];
const beforeFuelFailure = ids();
await run([form => {
  assert.equal(form.labels[2].slice(availabilityOffset), "||");
  return swiftness;
}, close]);
assert.match(forms.at(-1).labels[1], /Missing Blaze Powder/);
assert.deepEqual(ids(), beforeFuelFailure);
assert.equal(tableFuel.has(storageKey), false);

// The client can select an owned modifier before it has picked a reagent.
slots = [
  item("minecraft:potion", 1, "minecraft:water"),
  item("minecraft:nether_wart"),
  item("minecraft:golden_carrot"),
  item("minecraft:glowstone_dust"),
];
const incompatible = ids();
await run([{ formValues: [1, 1, 0, 0, 1] }, close]);
assert.match(forms.at(-1).labels[1], /does not support that upgrade/);
assert.deepEqual(ids(), incompatible);

// Two free slots are insufficient for a three-potion batch.
slots = [
  item("minecraft:nether_wart", 2),
  item("minecraft:sugar", 2),
  item("minecraft:blaze_powder", 3),
  undefined,
  undefined,
];
const beforeCapacityFailure = ids();
await run([form => {
  assert.equal(form.labels[2].slice(availabilityOffset), "||");
  return swiftness;
}, close]);
assert.match(forms.at(-1).labels[1], /Make room.*3 potions/);
assert.deepEqual(ids(), beforeCapacityFailure);
assert.equal(tableFuel.has(storageKey), false);

// Sneak-use charges the table from the held stack without opening a form.
slots = [item("minecraft:blaze_powder", 1), item("minecraft:blaze_powder", 2)];
player.selectedSlotIndex = 1;
player.isSneaking = true;
const priorForms = forms.length;
assert.equal(click(table, true, slots[1]), true);
assert.equal(click(table, false, slots[1]), true);
assert.equal(pending.length, 1);
await pending.shift()();
assert.equal(tableFuel.get(storageKey), 20);
assert.deepEqual(slots.map(stack => stack.amount), [1, 1]);
assert.match(messages.at(-1), /refueled/);
assert.equal(forms.length, priorForms);
assert.equal(click(table, true, slots[1]), true);
await pending.shift()();
assert.deepEqual(slots.map(stack => stack.amount), [1, 1]);

player.isSneaking = false;
slots = [...Array(6).fill(undefined), item("minecraft:nether_wart", 2), item("minecraft:sugar", 2)];
await run([
  swiftness,
  { canceled: true, cancelationReason: "UserBusy" },
  form => {
    assert.equal(form.labels[0], "Fuel: 19 / 20");
    assert.deepEqual(form.dropdowns.map(entry => entry.options.defaultValueIndex), [1, 1, 0, 0, 0]);
    return swiftness;
  },
  close,
]);
assert.deepEqual(retryWaits, [1]);
assert.equal(tableFuel.get(storageKey), 18);
assert.deepEqual(slots.slice(0, 6).map(stack => stack.effectId), Array(6).fill("minecraft:swiftness"));

assert.deepEqual(brewSounds, [19, 18, 17, 19, 18].map(fuel => ({
  name: "random.potion.brewed", location: { x: 0.5, y: 64.5, z: 0.5 }, fuel,
})));
assert.deepEqual(brewEvents.map(event => event.payload.effectId), [
  "minecraft:strong_strength", "minecraft:long_invisibility", "minecraft:strong_swiftness",
  "minecraft:swiftness", "minecraft:swiftness",
]);
assert.ok(brewEvents.every(event => event.id === "jagsby_cauldron:alchemy_brewed" && event.payload.count === 3));
assert.ok(forms.every(form => form.heading === "JC_ALCHEMY|Table"));
console.log("PASS: workbench clicks, repeated brewing, saved choices, refueling, and one MineScape event per committed batch.");
