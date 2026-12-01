import { Potions, system, world } from "@minecraft/server";
import { ActionFormData } from "@minecraft/server-ui";
import { isCauldronModuleActive } from "../module_controller.js";
import { EYE, getReversal, getUpgrades, GUNPOWDER, planBrew, REAGENTS, UPGRADES, WART, WATER } from "./alchemy/recipes.js";

const TABLE = "jagsby:alchemy_table";
// The prefix lets Frontier keep its standard-form renderer hidden for this form.
const FORM_TITLE = "JF_CHARTER|CauldronAlchemy/Table";
const CHOICE_START = 10;
const EMPTY_ICON = "textures/ui/jagsby_alchemy/add";
const CLEAR_ICON = "textures/ui/jagsby_alchemy/close";
const MAX_DISTANCE = 8;
const FUEL_CAPACITY = 20;
const BLAZE_POWDER = { id: "minecraft:blaze_powder", name: "Blaze Powder" };
const ITEM_ICONS = {
  "minecraft:golden_carrot": "carrot_golden",
  "minecraft:glistering_melon_slice": "melon_speckled",
  "minecraft:pufferfish": "fish_pufferfish_raw",
  "minecraft:fermented_spider_eye": "spider_eye_fermented",
  "minecraft:redstone": "redstone_dust",
};
const openMenus = new Set();

function itemIcon(ingredient) {
  return ingredient ? `textures/items/${ITEM_ICONS[ingredient.id] ?? ingredient.id.split(":")[1]}` : undefined;
}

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

function brew(player, plan, key) {
  const fuel = fuelLevel(key);
  if (!fuel) return "Add blaze powder to brew.";
  const snapshot = inventorySnapshot(player);
  if (!snapshot) return "Your inventory is unavailable.";
  const { changes, missing } = takeIngredients(snapshot.slots, plan.requirements);
  if (missing) return `Missing ${missing}.`;
  const outputSlot = snapshot.slots.findIndex((item, index) => changes.has(index) ? !changes.get(index) : !item);
  if (outputSlot === -1) return "Make room in your inventory for the potion.";
  changes.set(outputSlot, Potions.resolve(plan.effectId, plan.deliveryId));
  commitBrew(snapshot, changes, key, fuel - 1);
  return `Brewed ${plan.name}.`;
}

function refuel(player, key) {
  if (fuelLevel(key)) return "The table still has fuel.";
  const snapshot = inventorySnapshot(player);
  if (!snapshot) return "Your inventory is unavailable.";
  const { changes, missing } = takeIngredients(snapshot.slots, [BLAZE_POWDER]);
  if (missing) return `Missing ${missing}.`;
  commitBrew(snapshot, changes, key, FUEL_CAPACITY);
  return "Added 20 brews of fuel.";
}

function normalizeSelection(selection) {
  if (!getReversal(selection.reagent)) selection.reversed = false;
  if (!getUpgrades(selection.reagent, selection.reversed).includes(selection.upgrade)) {
    selection.upgrade = undefined;
  }
}

function addIngredientChoices(form, counts, selection) {
  // The capacities match the fixed collection indices in jagsby_alchemy.json.
  const groups = [
    { key: "base", capacity: 2, items: [[WART, true]] },
    { key: "reagent", capacity: 12, items: REAGENTS.map(item => [item, item]) },
    { key: "splash", capacity: 2, items: [[GUNPOWDER, true]] },
    { key: "reversed", capacity: 2, items: getReversal(selection.reagent) ? [[EYE, true]] : [] },
    {
      key: "upgrade",
      capacity: 3,
      items: getUpgrades(selection.reagent, selection.reversed).map(type => [UPGRADES[type], type]),
    },
  ];
  const actions = [];
  for (const { key, capacity, items } of groups) {
    const owned = items.filter(([item]) => counts.has(item.id));
    for (let row = 0; row < capacity; row++) {
      const choice = owned[row];
      if (choice) {
        const [item, value] = choice;
        form.button(`${item.name} ×${counts.get(item.id)}`, itemIcon(item));
        actions.push({ key, value, item });
      } else if (row === owned.length && selection[key]) {
        form.button("Clear slot", CLEAR_ICON);
        actions.push({ key, value: undefined });
      } else {
        form.button(row === 0 ? "No matching items" : " ");
        actions.push(undefined);
      }
    }
  }
  return actions;
}

async function showAlchemy(player, dimension, location) {
  const selection = { base: false, reagent: undefined, splash: false, upgrade: undefined, reversed: false };
  const key = fuelKey(dimension, location);
  let notice = "";
  while (isCauldronModuleActive("alchemy") && tableInReach(player, dimension, location)) {
    const snapshot = inventorySnapshot(player);
    if (!snapshot) return;
    const counts = countIngredients(snapshot.slots);
    const plan = planBrew(selection);
    const fuel = fuelLevel(key);
    const missing = (plan?.requirements ?? [WATER, WART])
      .filter(item => !counts.get(item.id))
      .map(item => item.name);
    const status = notice || (missing.length ? `Missing: ${missing.join(", ")}` :
      !selection.base ? "Choose Nether Wart for the base" :
      plan ? (fuel ? "Ready to brew" : "Add blaze powder to brew") : "Choose a primary reagent");
    const form = new ActionFormData().title(FORM_TITLE).body(status);
    const ingredient = (item) => itemIcon(item) ?? EMPTY_ICON;
    const upgrade = UPGRADES[selection.upgrade];
    // Fixed indices also drive the custom resource-pack slots and meter.
    form.button(selection.base ? WART.name : "Select", ingredient(selection.base ? WART : undefined));
    form.button(selection.reagent?.name ?? "Select", ingredient(selection.reagent));
    form.button(selection.splash ? "Gunpowder" : "Drinkable", ingredient(selection.splash ? GUNPOWDER : undefined));
    form.button(selection.reversed ? EYE.name : "None", ingredient(selection.reversed ? EYE : undefined));
    form.button(upgrade?.name ?? "None", ingredient(upgrade));
    form.button(plan?.name ?? "Select a reagent", plan?.icon ?? "textures/items/potion_bottle_empty");
    form.button(`${fuel} / ${FUEL_CAPACITY}`, `textures/ui/jagsby_alchemy/fuel_${fuel}`);
    form.button(fuel || !counts.get(BLAZE_POWDER.id) ? "Refuel unavailable" : "Refuel");
    form.button(selection.base && plan && fuel && !missing.length ? "Brew" : "Brew unavailable");
    form.button("Close");
    const choices = addIngredientChoices(form, counts, selection);

    const response = await form.show(player);
    if (response.canceled || response.selection === 9) return;
    notice = "";
    if (response.selection === 7 || response.selection === 8) {
      if (!isCauldronModuleActive("alchemy") || !tableInReach(player, dimension, location)) {
        if (player.isValid) player.sendMessage("Stay near the Alchemy Table to brew.");
        return;
      }
      if (response.selection === 7) notice = refuel(player, key);
      else if (!selection.base) notice = "Choose Nether Wart for the base.";
      else notice = plan ? brew(player, plan, key) : "Choose a primary reagent.";
    } else {
      const choice = choices[response.selection - CHOICE_START];
      if (choice) {
        if (choice.item) {
          const current = inventorySnapshot(player);
          if (!current) return;
          if (!countIngredients(current.slots).has(choice.item.id)) {
            notice = `Missing ${choice.item.name}.`;
            continue;
          }
        }
        selection[choice.key] = choice.value;
        normalizeSelection(selection);
      }
    }
  }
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
