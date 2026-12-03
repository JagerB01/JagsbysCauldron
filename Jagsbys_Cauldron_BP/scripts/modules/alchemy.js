import { Potions, system, world } from "@minecraft/server";
import { ModalFormData } from "@minecraft/server-ui";
import { isCauldronModuleActive } from "../module_controller.js";
import { EYE, getReversal, getUpgrades, GUNPOWDER, planBrew, REAGENTS, UPGRADES, WART, WATER } from "./alchemy/recipes.js";

const TABLE = "jagsby:alchemy_table";
const FORM_TITLE = "JC_ALCHEMY|Table";
const TABLE_SWING = "animation.jagsby.alchemy_table.interact";
const TABLE_SWING_TICKS = 4;
const MAX_DISTANCE = 8;
const FUEL_CAPACITY = 20;
const BLAZE_POWDER = { id: "minecraft:blaze_powder", name: "Blaze Powder" };
const openMenus = new Set();

function fuelKey(dimension, { x, y, z }) {
  return `jagsby:alchemy_fuel:${dimension.id}:${x},${y},${z}`;
}

function fuelLevel(key) {
  const value = world.getDynamicProperty(key);
  return Number.isInteger(value) && value > 0 && value <= FUEL_CAPACITY ? value : 0;
}

function ingredientId(item) {
  if (item?.typeId !== "minecraft:potion") return item?.typeId;
  const potion = item.getComponent("minecraft:potion");
  return potion?.potionEffectType.id === "minecraft:water" ? WATER.id : item.typeId;
}

function inventorySnapshot(player) {
  const inventory = player.getComponent("minecraft:inventory")?.container;
  if (!inventory) return;
  const slots = Array.from({ length: inventory.size }, (_, slot) => inventory.getItem(slot));
  return { inventory, slots };
}

function countIngredients(slots) {
  const counts = new Map();
  for (const item of slots) {
    if (!item) continue;
    const id = ingredientId(item);
    counts.set(id, (counts.get(id) ?? 0) + item.amount);
  }
  return counts;
}

function tableInReach(player, dimension, location) {
  if (!player.isValid || player.dimension.id !== dimension.id) return false;
  const delta = player.location;
  const distance = Math.hypot(delta.x - location.x - .5, delta.y - location.y - .5, delta.z - location.z - .5);
  return distance <= MAX_DISTANCE && dimension.getBlock(location)?.typeId === TABLE;
}

function takeIngredients(slots, requirements) {
  const changes = new Map();
  for (const ingredient of requirements) {
    const slot = slots.findIndex((item, index) => ingredientId(changes.has(index) ? changes.get(index) : item) === ingredient.id);
    if (slot === -1) return { missing: ingredient.name };
    const item = changes.has(slot) ? changes.get(slot) : slots[slot];
    const remaining = item.amount > 1 ? item.clone() : undefined;
    if (remaining) remaining.amount--;
    changes.set(slot, remaining);
  }
  return { changes };
}

function commitBrew({ inventory, slots }, changes, key, fuel) {
  const written = [];
  try {
    for (const [slot, item] of changes) {
      written.push(slot);
      inventory.setItem(slot, item);
    }
    world.setDynamicProperty(key, fuel || undefined);
  } catch (error) {
    for (const slot of written.reverse()) inventory.setItem(slot, slots[slot]);
    throw error;
  }
}

function brew(player, plan, key, location) {
  const fuel = fuelLevel(key);
  const snapshot = inventorySnapshot(player);
  if (!snapshot) return "Your inventory is unavailable.";
  const requirements = fuel ? plan.requirements : [...plan.requirements, BLAZE_POWDER];
  const { changes, missing } = takeIngredients(snapshot.slots, requirements);
  if (missing) return `Missing ${missing}.`;
  const outputSlot = snapshot.slots.findIndex((item, index) => changes.has(index) ? !changes.get(index) : !item);
  if (outputSlot === -1) return "Make room in your inventory for the potion.";
  changes.set(outputSlot, Potions.resolve(plan.effectId, plan.deliveryId));
  commitBrew(snapshot, changes, key, (fuel || FUEL_CAPACITY) - 1);
  try {
    player.dimension.playSound("random.potion.brewed", {
      x: location.x + 0.5, y: location.y + 0.5, z: location.z + 0.5,
    });
  } catch (error) {
    console.warn(`[Jagsby's Alchemy] Could not play the brewing sound: ${error}`);
  }
  return `Brewed ${plan.name}.`;
}

function brewingFields(counts) {
  const fields = [
    { name: "Base", empty: "Select Nether Wart", items: [[WART, true]] },
    { name: "Reagent", empty: "Select a reagent", items: REAGENTS.map(item => [item, item]) },
    { name: "Gunpowder", empty: "Drinkable", items: [[GUNPOWDER, true]] },
    { name: "Reversal", empty: "No reversal", items: [[EYE, true]] },
    { name: "Upgrade", empty: "No upgrade", items: Object.entries(UPGRADES).map(([key, item]) => [item, key]) },
  ];
  return fields.map(({ name, empty, items }) => ({
    name,
    choices: [
      { label: items.some(([item]) => counts.has(item.id)) ? empty : `${empty} · none owned` },
      ...items.filter(([item]) => counts.has(item.id))
        .map(([item, value]) => ({ label: `${item.name} ×${counts.get(item.id)}`, value })),
    ],
  }));
}

function brewStatus(counts, fuel) {
  const missing = [WATER, WART].filter(item => !counts.has(item.id)).map(item => item.name);
  if (missing.length) return `Missing: ${missing.join(", ")}`;
  if (!fuel && !counts.has(BLAZE_POWDER.id)) return "Bring blaze powder to fuel this table";
  if (!fuel) return "Brew uses one blaze powder to refill the empty table";
  return "Each brew uses one water bottle and one nether wart";
}

async function showAlchemy(player, dimension, location) {
  if (!isCauldronModuleActive("alchemy") || !tableInReach(player, dimension, location)) return;

  try {
    player.playAnimation(TABLE_SWING, {
      controller: "jagsby_alchemy_table_interact",
      stopExpression: "query.any_animation_finished",
    });
    await system.waitTicks(TABLE_SWING_TICKS);
  } catch (error) {
    console.warn(`[Jagsby's Alchemy] Could not play the table interaction: ${error}`);
  }

  if (!isCauldronModuleActive("alchemy") || !tableInReach(player, dimension, location)) return;
  const snapshot = inventorySnapshot(player);
  if (!snapshot) return;

  const counts = countIngredients(snapshot.slots);
  const key = fuelKey(dimension, location);
  const fuel = fuelLevel(key);
  const fields = brewingFields(counts);
  const form = new ModalFormData().title(FORM_TITLE).submitButton("Brew");
  for (const { name, choices } of fields) {
    form.dropdown(name, choices.map(choice => choice.label), { defaultValueIndex: 0 });
  }
  form.label(`Fuel: ${fuel} / ${FUEL_CAPACITY}`);
  form.label(brewStatus(counts, fuel));
  const response = await form.show(player);
  if (response.canceled) return;
  if (!isCauldronModuleActive("alchemy") || !tableInReach(player, dimension, location)) {
    if (player.isValid) player.sendMessage("Stay near the Alchemy Table to brew.");
    return;
  }

  const choices = fields.map(({ choices }, index) => {
    const selected = response.formValues?.[index];
    return Number.isInteger(selected) ? choices[selected] : undefined;
  });
  if (choices.some(choice => !choice)) return;
  const [base, reagent, splash, reversed, upgrade] = choices.map(choice => choice.value);
  let message;
  if (!base) message = "Choose Nether Wart for the base.";
  else if (!reagent) message = "Choose a primary reagent.";
  else if (reversed && !getReversal(reagent)) message = "This reagent cannot be reversed.";
  else if (upgrade && !getUpgrades(reagent, reversed).includes(upgrade)) message = "This potion does not support that upgrade.";
  else {
    const plan = planBrew({ reagent, splash, reversed, upgrade });
    message = brew(player, plan, key, location);
  }
  player.sendMessage(message);
}

function clearFuel(block) {
  const key = fuelKey(block.dimension, block.location);
  if (fuelLevel(key)) world.setDynamicProperty(key, undefined);
}

world.afterEvents.playerPlaceBlock.subscribe(({ block }) => {
  if (block.typeId === TABLE) clearFuel(block);
});

world.afterEvents.playerBreakBlock.subscribe(({ block, brokenBlockPermutation }) => {
  if (brokenBlockPermutation.type.id === TABLE) clearFuel(block);
});

world.beforeEvents.playerInteractWithBlock.subscribe(event => {
  const { player, block, isFirstEvent } = event;
  if (event.cancel || block.typeId !== TABLE || player.isSneaking || !isCauldronModuleActive("alchemy")) return;
  event.cancel = true;
  const playerId = player.id;
  if (!isFirstEvent || openMenus.has(playerId)) return;

  const { dimension, location } = block;
  openMenus.add(playerId);
  system.run(async () => {
    try {
      await showAlchemy(player, dimension, location);
    } catch (error) {
      console.warn(`[Jagsby's Alchemy] ${error}`);
      if (player.isValid) player.sendMessage("The Alchemy Table ran into a problem.");
    } finally {
      openMenus.delete(playerId);
    }
  });
});
