import { Potions, system, world } from "@minecraft/server";
import { ActionFormData } from "@minecraft/server-ui";
import { isCauldronModuleActive } from "../module_controller.js";
import { EYE, getReversal, getUpgrades, GUNPOWDER, planBrew, REAGENTS, UPGRADES, WART, WATER } from "./alchemy/recipes.js";

const TABLE = "jagsby:alchemy_table";
const MAX_DISTANCE = 8;
const openMenus = new Set();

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

function brew(player, plan) {
  const snapshot = inventorySnapshot(player);
  if (!snapshot) return "Your inventory is unavailable.";
  const { inventory, slots } = snapshot;
  const changes = new Map();
  for (const ingredient of plan.requirements) {
    const slot = slots.findIndex((item, index) => !changes.has(index) && ingredientId(item) === ingredient.id);
    if (slot === -1) return `Missing ${ingredient.name}.`;
    const item = slots[slot];
    const remaining = item.amount > 1 ? item.clone() : undefined;
    if (remaining) remaining.amount--;
    changes.set(slot, remaining);
  }

  const outputSlot = slots.findIndex((item, index) => changes.has(index) ? !changes.get(index) : !item);
  if (outputSlot === -1) return "Make room in your inventory for the potion.";
  changes.set(outputSlot, Potions.resolve(plan.effectId, plan.deliveryId));

  const written = [];
  try {
    for (const [slot, item] of changes) {
      written.push(slot);
      inventory.setItem(slot, item);
    }
  } catch (error) {
    for (const slot of written.reverse()) inventory.setItem(slot, slots[slot]);
    throw error;
  }
  return `Brewed ${plan.name}.`;
}

function normalizeSelection(selection) {
  if (!getReversal(selection.reagent)) selection.reversed = false;
  if (!getUpgrades(selection.reagent, selection.reversed).includes(selection.upgrade)) {
    selection.upgrade = undefined;
  }
}

async function pick(player, title, options, counts) {
  const form = new ActionFormData().title(title);
  for (const option of options) {
    let label = option.name;
    if (option.id) label += ` · ${counts.get(option.id) ?? 0} owned`;
    form.button(label);
  }
  form.button("Back");
  const response = await form.show(player);
  return response.canceled ? undefined : options[response.selection];
}

async function showAlchemy(player, dimension, location) {
  const selection = { reagent: undefined, splash: false, upgrade: undefined, reversed: false };
  let notice = "";
  while (isCauldronModuleActive("alchemy") && tableInReach(player, dimension, location)) {
    const snapshot = inventorySnapshot(player);
    if (!snapshot) return;
    const counts = countIngredients(snapshot.slots);
    const plan = planBrew(selection);
    const missing = (plan?.requirements ?? [WATER, WART])
      .filter(item => !counts.get(item.id))
      .map(item => item.name);
    const body = [
      "Base · 1 Water Bottle + 1 Nether Wart",
      plan ? `Result · ${plan.name}` : "Choose a primary reagent to preview a potion.",
    ];
    if (missing.length) body.push(`Missing · ${missing.join(", ")}`);
    if (notice) body.push(notice);

    const form = new ActionFormData().title("Alchemy Table").body(body.join("\n\n"));
    const actions = [];
    const button = (label, action) => {
      form.button(label);
      actions.push(action);
    };

    button(`Primary Reagent · ${selection.reagent?.name ?? "Choose"}`, "reagent");
    button(`Delivery · ${selection.splash ? GUNPOWDER.name : "Drinkable"}`, "splash");
    const upgrades = getUpgrades(selection.reagent, selection.reversed);
    if (upgrades.length) button(`Upgrade · ${UPGRADES[selection.upgrade]?.name ?? "None"}`, "upgrade");
    if (getReversal(selection.reagent)) button(`Reversal · ${selection.reversed ? EYE.name : "None"}`, "reversal");
    if (plan && !missing.length) button("Brew", "brew");

    const response = await form.show(player);
    if (response.canceled) return;
    notice = "";
    switch (actions[response.selection]) {
      case "reagent": {
        const reagent = await pick(player, "Primary Reagent", REAGENTS, counts);
        if (reagent) selection.reagent = reagent;
        break;
      }
      case "splash":
        selection.splash = !selection.splash;
        break;
      case "upgrade": {
        const options = [{ name: "None", type: undefined }, ...upgrades.map(type => ({ ...UPGRADES[type], type }))];
        const upgrade = await pick(player, "Upgrade", options, counts);
        if (upgrade) selection.upgrade = upgrade.type;
        break;
      }
      case "reversal":
        selection.reversed = !selection.reversed;
        break;
      case "brew":
        if (!isCauldronModuleActive("alchemy") || !tableInReach(player, dimension, location)) {
          if (player.isValid) player.sendMessage("Stay near the Alchemy Table to brew.");
          return;
        }
        notice = brew(player, plan);
        break;
      default:
        return;
    }
    normalizeSelection(selection);
  }
}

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
