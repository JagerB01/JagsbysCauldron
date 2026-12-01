import { Potions, system, world } from "@minecraft/server";
import { ActionFormData } from "@minecraft/server-ui";
import { isCauldronModuleActive } from "../module_controller.js";
import { EYE, getReversal, getUpgrades, GUNPOWDER, planBrew, REAGENTS, UPGRADES, WART, WATER } from "./alchemy/recipes.js";

const TABLE = "jagsby:alchemy_table";
// Frontier leaves its own list hidden for this prefix. The resource pack
// routes these three Cauldron forms separately from Frontier's Charter forms.
const FORM_PREFIX = "JF_CHARTER|CauldronAlchemy/";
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

async function pick(player, title, options, counts) {
  const form = new ActionFormData().title(FORM_PREFIX + title);
  for (const option of options) {
    let label = option.name;
    if (option.id) label += ` · ${counts.get(option.id) ?? 0} owned`;
    form.button(label, itemIcon(option.id ? option : undefined));
  }
  form.button("Back");
  const response = await form.show(player);
  return response.canceled ? undefined : options[response.selection];
}

async function showAlchemy(player, dimension, location) {
  const selection = { reagent: undefined, splash: false, upgrade: undefined, reversed: false };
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
      plan ? (fuel ? "Ready to brew" : "Add blaze powder to brew") : "Choose a primary reagent");
    const form = new ActionFormData().title(FORM_PREFIX + "Table").body(status);
    const upgrades = getUpgrades(selection.reagent, selection.reversed);
    const ingredient = (item) => itemIcon(item) ?? "textures/ui/jagsby_alchemy/add";
    const upgrade = UPGRADES[selection.upgrade];
    // Fixed indices also drive the custom resource-pack slots and meter.
    form.button("Water Bottle + Nether Wart", ingredient(WART));
    form.button(selection.reagent?.name ?? "Select reagent", ingredient(selection.reagent));
    form.button(selection.splash ? "Gunpowder" : "Drinkable", ingredient(selection.splash ? GUNPOWDER : undefined));
    form.button(selection.reversed ? EYE.name : "None", ingredient(selection.reversed ? EYE : undefined));
    form.button(upgrade?.name ?? "None", ingredient(upgrade));
    form.button(plan?.name ?? "Select a reagent", plan?.icon ?? "textures/items/potion_bottle_empty");
    form.button(`${fuel} / ${FUEL_CAPACITY}`, `textures/ui/jagsby_alchemy/fuel_${fuel}`);
    form.button(fuel || !counts.get(BLAZE_POWDER.id) ? "Refuel unavailable" : "Refuel");
    form.button(plan && fuel && !missing.length ? "Brew" : "Brew unavailable");
    form.button("Close");

    const response = await form.show(player);
    if (response.canceled) return;
    notice = "";
    switch (response.selection) {
      case 0:
        notice = "Each brew uses one water bottle and one nether wart.";
        break;
      case 1: {
        const reagent = await pick(player, "Reagents", REAGENTS, counts);
        if (reagent) selection.reagent = reagent;
        break;
      }
      case 2:
        selection.splash = !selection.splash;
        break;
      case 3:
        if (getReversal(selection.reagent)) selection.reversed = !selection.reversed;
        else notice = "This reagent has no reversal.";
        break;
      case 4: {
        if (!upgrades.length) {
          notice = "Choose a potion that supports an upgrade.";
          break;
        }
        const options = [{ name: "None", type: undefined }, ...upgrades.map(type => ({ ...UPGRADES[type], type }))];
        const chosenUpgrade = await pick(player, "Upgrade", options, counts);
        if (chosenUpgrade) selection.upgrade = chosenUpgrade.type;
        break;
      }
      case 5:
      case 6:
        break;
      case 7:
      case 8:
        if (!isCauldronModuleActive("alchemy") || !tableInReach(player, dimension, location)) {
          if (player.isValid) player.sendMessage("Stay near the Alchemy Table to brew.");
          return;
        }
        if (response.selection === 7) notice = refuel(player, key);
        else notice = plan ? brew(player, plan, key) : "Choose a primary reagent.";
        break;
      default:
        return;
    }
    normalizeSelection(selection);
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
