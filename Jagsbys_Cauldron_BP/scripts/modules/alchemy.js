import { Potions, system, world } from "@minecraft/server";
import { ModalFormData } from "@minecraft/server-ui";
import { isCauldronModuleActive } from "../module_controller.js";
import { BREWABLE_RECIPES_LABEL, brewVariants, DURATION_FIELD_WIDTH, durationText, EMPTY_INGREDIENTS, EYE, getReversal, getUpgrades, GUNPOWDER, planBrew, POTIONS_PER_BREW, REAGENTS, UPGRADES, WART } from "./alchemy/recipes.js";

const TABLE = "jagsby:alchemy_table";
const FORM_TITLE = "JC_ALCHEMY|Table";
const MAX_DISTANCE = 8;
const FUEL_CAPACITY = 20;
const BLAZE_POWDER = { id: "minecraft:blaze_powder", name: "Blaze Powder" };
const openMenus = new Set();
const variants = [...brewVariants()];
let previewDurations;

function potionDurationText(plan) {
  if (plan.durationSeconds === 0) return "";
  try {
    const ticks = Potions.getEffectType(plan.effectId)?.durationTicks;
    if (Number.isFinite(ticks) && ticks >= 20) {
      const text = durationText(Math.floor(ticks / 20));
      if (text.length <= DURATION_FIELD_WIDTH) return text;
    }
  } catch {
    // Keep the vanilla reference duration when the effect registry is unavailable.
  }
  return durationText(plan.durationSeconds);
}

function fuelKey(dimension, { x, y, z }) {
  return `jagsby:alchemy_fuel:${dimension.id}:${x},${y},${z}`;
}

function fuelLevel(key) {
  const value = world.getDynamicProperty(key);
  return Number.isInteger(value) && value > 0 && value <= FUEL_CAPACITY ? value : 0;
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
    const id = item.typeId;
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

function consumeOne(item) {
  if (item.amount <= 1) return;
  const remaining = item.clone();
  remaining.amount--;
  return remaining;
}

function takeIngredients(slots, requirements) {
  const changes = new Map();
  for (const ingredient of requirements) {
    const slot = slots.findIndex((item, index) => (changes.has(index) ? changes.get(index) : item)?.typeId === ingredient.id);
    if (slot === -1) return { missing: ingredient.name };
    const item = changes.has(slot) ? changes.get(slot) : slots[slot];
    changes.set(slot, consumeOne(item));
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

function prepareBrew(snapshot, plan, fuel) {
  const requirements = fuel ? plan.requirements : [...plan.requirements, BLAZE_POWDER];
  const { changes, missing } = takeIngredients(snapshot.slots, requirements);
  if (missing) return { error: `Missing ${missing}.` };
  const outputSlots = [];
  for (const [index, item] of snapshot.slots.entries()) {
    if (changes.has(index) ? changes.get(index) : item) continue;
    outputSlots.push(index);
    if (outputSlots.length === POTIONS_PER_BREW) return { changes, outputSlots };
  }
  return { error: `Make room in your inventory for ${POTIONS_PER_BREW} potions.` };
}

function brew(player, plan, key, location) {
  const fuel = fuelLevel(key);
  const snapshot = inventorySnapshot(player);
  if (!snapshot) return "Your inventory is unavailable.";
  const { changes, outputSlots, error } = prepareBrew(snapshot, plan, fuel);
  if (error) return error;
  const potion = Potions.resolve(plan.effectId, plan.deliveryId);
  for (const slot of outputSlots) changes.set(slot, potion.clone());
  commitBrew(snapshot, changes, key, (fuel || FUEL_CAPACITY) - 1);
  try {
    system.sendScriptEvent("jagsby_cauldron:alchemy_brewed", JSON.stringify({
      playerId: player.id,
      effectId: plan.effectId,
      deliveryId: plan.deliveryId,
      ingredients: plan.requirements.map(ingredient => ingredient.id),
      count: outputSlots.length,
    }));
  } catch (eventError) {
    console.warn(`[Jagsby's Alchemy] Could not send the completed brew event: ${eventError}`);
  }

  try {
    player.dimension.playSound("random.potion.brewed", {
      x: location.x + 0.5, y: location.y + 0.5, z: location.z + 0.5,
    });
  } catch (soundError) {
    console.warn(`[Jagsby's Alchemy] Could not play the brewing sound: ${soundError}`);
  }
  return `Brewed ${plan.name} ×${POTIONS_PER_BREW}.`;
}

function refuel(player, dimension, location) {
  if (!isCauldronModuleActive("alchemy") || !tableInReach(player, dimension, location)) return;
  const key = fuelKey(dimension, location);
  const snapshot = inventorySnapshot(player);
  const slot = player.selectedSlotIndex;
  const held = snapshot?.slots[slot];
  if (held?.typeId !== BLAZE_POWDER.id) return;
  if (fuelLevel(key)) {
    player.sendMessage("The Alchemy Table still has fuel.");
    return;
  }
  commitBrew(snapshot, new Map([[slot, consumeOne(held)]]), key, FUEL_CAPACITY);
  player.sendMessage("Alchemy Table refueled for 20 brews.");
}

function brewingFields(counts) {
  const fields = [
    { name: "Base", items: [[WART, true]] },
    { name: "Reagent", items: REAGENTS.map(item => [item, item]) },
    { name: "Gunpowder", items: [[GUNPOWDER, true]] },
    { name: "Reversal", items: [[EYE, true]] },
    { name: "Upgrade", items: Object.entries(UPGRADES).map(([key, item]) => [item, key]) },
  ];
  return fields.map(({ name, items }, index) => ({
    name,
    choices: [
      { label: EMPTY_INGREDIENTS[index] + (items.some(([item]) => counts.has(item.id)) ? "" : " · none owned") },
      ...items.filter(([item]) => counts.has(item.id))
        .map(([item, value]) => ({ label: `${item.name} ×${counts.get(item.id)}`, value })),
    ],
  }));
}

function brewStatus(counts, fuel) {
  if (!counts.has(WART.id)) return "Bring Nether Wart for the base";
  if (!fuel && !counts.has(BLAZE_POWDER.id)) return "Bring blaze powder to fuel this table";
  if (!fuel) return "Brew can refill an empty table with one blaze powder";
  return "Choose Nether Wart and a reagent to preview a potion";
}

async function showAlchemy(player, dimension, location) {
  const key = fuelKey(dimension, location);
  let selections = [];
  let notice;
  while (isCauldronModuleActive("alchemy") && tableInReach(player, dimension, location)) {
    const snapshot = inventorySnapshot(player);
    if (!snapshot) return;

    const counts = countIngredients(snapshot.slots);
    const fuel = fuelLevel(key);
    const fields = brewingFields(counts);
    const form = new ModalFormData().title(FORM_TITLE).submitButton("Brew");
    for (const [index, { name, choices }] of fields.entries()) {
      const selectedIndex = choices.findIndex(choice => choice.value === selections[index]);
      form.dropdown(name, choices.map(choice => choice.label), { defaultValueIndex: Math.max(0, selectedIndex) });
    }
    form.label(`Fuel: ${fuel} / ${FUEL_CAPACITY}`);
    form.label(notice ?? brewStatus(counts, fuel));
    const available = variants.filter(({ plan }) => !prepareBrew(snapshot, plan, fuel).error);
    previewDurations ??= variants.map(({ plan }) => potionDurationText(plan).padEnd(DURATION_FIELD_WIDTH)).join("");
    form.label(`${BREWABLE_RECIPES_LABEL}${previewDurations}|${available.map(({ index }) => index).join("|")}|`);

    let response = await form.show(player);
    if (notice && response.canceled && response.cancelationReason === "UserBusy") {
      // The client can still be finishing the previous form's exit transition.
      await system.waitTicks(1);
      if (!isCauldronModuleActive("alchemy") || !tableInReach(player, dimension, location)) return;
      response = await form.show(player);
    }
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
    selections = choices.map(choice => choice.value);
    const [base, reagent, splash, reversed, upgrade] = selections;
    if (!base) notice = "Choose Nether Wart for the base.";
    else if (!reagent) notice = "Choose a primary reagent.";
    else if (reversed && !getReversal(reagent)) notice = "This reagent cannot be reversed.";
    else if (upgrade && !getUpgrades(reagent, reversed).includes(upgrade)) notice = "This potion does not support that upgrade.";
    else notice = brew(player, planBrew({ reagent, splash, reversed, upgrade }), key, location);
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

function runTableAction(player, block, action) {
  const playerId = player.id;
  if (openMenus.has(playerId)) return;

  const { dimension, location } = block;
  openMenus.add(playerId);
  system.run(async () => {
    try {
      await action(player, dimension, location);
    } catch (error) {
      console.warn(`[Jagsby's Alchemy] ${error}`);
      if (player.isValid) player.sendMessage("The Alchemy Table ran into a problem.");
    } finally {
      openMenus.delete(playerId);
    }
  });
}

system.beforeEvents.startup.subscribe(({ blockComponentRegistry }) => {
  blockComponentRegistry.registerCustomComponent("jagsby:alchemy_workbench", {
    onPlayerInteract({ block, player }) {
      if (!player || player.isSneaking || !isCauldronModuleActive("alchemy")) return;
      runTableAction(player, block, showAlchemy);
    },
  });
});

world.beforeEvents.playerInteractWithBlock.subscribe(event => {
  const { player, block, isFirstEvent, itemStack } = event;
  if (event.cancel || block.typeId !== TABLE || !isCauldronModuleActive("alchemy")) return;

  if (player.isSneaking) {
    if (itemStack?.typeId !== BLAZE_POWDER.id) return;
    event.cancel = true;
    if (isFirstEvent) runTableAction(player, block, refuel);
    return;
  }

  // Held use repeats do not start a new menu after a player closes the first one.
  if (!isFirstEvent) {
    event.cancel = true;
    return;
  }

  // Bedrock skips custom block interaction callbacks when the hand holds an empty bucket.
  if (itemStack?.typeId === "minecraft:bucket") runTableAction(player, block, showAlchemy);
});
