import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const scripts = new URL("../Jagsbys_Cauldron_BP/scripts/modules/alchemy/", import.meta.url);
const read = name => readFileSync(new URL(name, scripts), "utf8");
const dataModule = source => "data:text/javascript;base64," + Buffer.from(source).toString("base64");
const potionModule = dataModule(read("pouch_potions.js"));
const stateKey = "jagsby:potion_pouch_contents";
const brown = "jagsby:potion_pouch";
const black = "jagsby:potion_pouch_black";
const drink = "minecraft:potion";
const splash = "minecraft:splash_potion";
const lingering = "minecraft:lingering_potion";
const { getPouchPotion } = await import(potionModule);
const { brewVariants } = await import(dataModule(read("recipes.js")));
for (const { plan } of brewVariants()) {
  assert.ok(getPouchPotion(plan.deliveryId === "Consume" ? drink : splash, plan.effectId));
}

class ItemStack {
  properties = new Map();
  lore = [];
  constructor(typeId, amount = 1, effectId) {
    Object.assign(this, { typeId, amount, effectId });
  }
  clone() {
    const copy = new ItemStack(this.typeId, this.amount, this.effectId);
    Object.assign(copy, this, { properties: new Map(this.properties), lore: [...this.lore] });
    return copy;
  }
  getComponent(name) {
    if (name === "minecraft:potion" && this.effectId) return { potionEffectType: { id: this.effectId } };
  }
  getDynamicProperty(key) { return this.properties.get(key); }
  setDynamicProperty(key, value) {
    if (value === undefined) this.properties.delete(key);
    else this.properties.set(key, value);
  }
  setLore(lore = []) { this.lore = lore; }
}

let slots;
let failSlot;
let failThrow = false;
let onUse;
let response;
const forms = [];
const effects = [];
const projectiles = [];
const inventory = {
  get size() { return slots.length; },
  getItem(index) { return slots[index]?.clone(); },
  setItem(index, item) {
    if (index === failSlot) {
      failSlot = undefined;
      throw new Error("Inventory edit failed");
    }
    slots[index] = item?.clone();
  },
};
const player = {
  id: "tester",
  typeId: "minecraft:player",
  isValid: true,
  selectedSlotIndex: 0,
  isSneaking: true,
  getComponent: () => ({ container: inventory }),
  onScreenDisplay: { setActionBar() {} },
  addEffect(effect, duration, { amplifier }) { effects.push([effect, duration, amplifier]); },
  getViewDirection: () => ({ x: 0, y: 0, z: 1 }),
  getHeadLocation: () => ({ x: 1, y: 2, z: 3 }),
  dimension: {
    playSound(name) { assert.equal(name, "random.bow"); },
    spawnEntity(id, location, { spawnEvent }) {
      const flight = {
        shoot(velocity) {
          if (failThrow) throw new Error("Throw failed");
          projectiles.push({ id, spawnEvent, owner: this.owner, velocity });
        },
      };
      return { getComponent: () => flight, remove() {} };
    },
  },
};
class ActionFormData {
  buttons = [];
  title() { return this; }
  body() { return this; }
  divider() { return this; }
  header() { return this; }
  button(text) { this.buttons.push(text); return this; }
  async show() {
    forms.push(this.buttons);
    return typeof response === "function" ? response() : response;
  }
}
globalThis.pouchMocks = {
  ItemStack, ActionFormData,
  Potions: { getEffectType: id => ({ durationTicks: id === "minecraft:long_swiftness" ? 9599 : undefined }) },
  system: {
    beforeEvents: {
      startup: {
        subscribe(callback) {
          callback({
            itemComponentRegistry: {
              registerCustomComponent(id, component) {
                assert.equal(id, "jagsby:potion_pouch");
                onUse = component.onUse;
              },
            },
          });
        },
      },
    },
  },
};
await import(dataModule(read("potion_pouch.js")
  .replace('import { ItemStack, Potions, system } from "@minecraft/server";', "const { ItemStack, Potions, system } = globalThis.pouchMocks;")
  .replace('import { ActionFormData } from "@minecraft/server-ui";', "const { ActionFormData } = globalThis.pouchMocks;")
  .replace('import { isCauldronModuleActive } from "../../module_controller.js";', "const isCauldronModuleActive = () => true;")
  .replace('"./pouch_potions.js"', JSON.stringify(potionModule))));

const item = (type, potion, amount = 1) => new ItemStack(type, amount, potion && `minecraft:${potion}`);
const use = sneaking => {
  player.isSneaking = sneaking;
  return onUse({ source: player, itemStack: inventory.getItem(0) });
};
const contents = () => slots[0].getDynamicProperty(stateKey);

slots = [item(brown), item(drink, "long_swiftness", 12), item(drink, "swiftness"), item(splash, "long_swiftness"), item("minecraft:leather")];
response = { selection: 1 };
await use(true);
assert.deepEqual(forms.at(-1), ["Potion of Swiftness ×1", "Potion of Swiftness (Extended) ×12", "Splash Potion of Swiftness (Extended) ×1", "Black", "White"]);
assert.equal(contents(), `${drink}|minecraft:long_swiftness|12`);
assert.equal(slots[1], undefined);
assert.equal(slots[2].amount, 1);
assert.equal(slots[3].amount, 1);

// A failed pouch write restores the inventory. A retry takes only the amount that fits.
slots[1] = item(drink, "long_swiftness", 6);
failSlot = 0;
await use(true);
assert.equal(slots[1].amount, 6);
assert.equal(contents(), `${drink}|minecraft:long_swiftness|12`);
await use(true);
assert.equal(slots[1].amount, 2);
assert.equal(contents(), `${drink}|minecraft:long_swiftness|16`);
assert.equal(forms.length, 1);

// Copying the item preserves its charges. Spending all charges clears its saved type and lore.
slots[0] = slots[0].clone();
for (let charge = 0; charge < 16; charge++) await use(false);
assert.equal(effects.length, 16);
assert.deepEqual(effects[0], ["speed", 9599, 0]);
assert.equal(contents(), undefined);
assert.deepEqual(slots[0].lore, []);

// Choose only from inventory at the time of use. A changed inventory cannot create a charge.
slots = [item(brown), item(splash, "strong_slowness")];
response = () => {
  slots[1] = item(splash, "long_slowness");
  return { selection: 0 };
};
await use(true);
assert.equal(contents(), undefined);
assert.equal(slots[1].effectId, "minecraft:long_slowness");

// Alternate icons remain interchangeable and the two thrown deliveries use different impacts.
slots = [item(brown)];
response = { selection: 0 };
await use(true);
assert.equal(slots[0].typeId, black);
for (const [type, effect, projectile, event] of [
  [splash, "strong_slowness", "jagsby:pouch_splash_potion", "jagsby:potion_42"],
  [lingering, "strong_turtle_master", "jagsby:pouch_lingering_potion", "jagsby:potion_39"],
]) {
  slots[1] = item(type, effect);
  await use(true);
  const beforeThrow = contents();
  failThrow = true;
  await use(false);
  assert.equal(contents(), beforeThrow);
  failThrow = false;
  await use(false);
  assert.equal(projectiles.at(-1).id, projectile);
  assert.equal(projectiles.at(-1).spawnEvent, event);
  assert.equal(projectiles.at(-1).owner, player);
  assert.ok(projectiles.at(-1).velocity.y > 0);
  assert.equal(contents(), undefined);
  assert.equal(slots[0].typeId, black);
}

slots[1] = item(drink, "strong_healing");
await use(true);
await use(false);
assert.deepEqual(effects.at(-1), ["instant_health", 1, 1]);
console.log("PASS: potion pouch selection, exact variant, capacity, rollback, recoloring, drink effects and thrown doses");
