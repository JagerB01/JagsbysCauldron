import { ItemStack, Potions, system } from "@minecraft/server";
import { ActionFormData } from "@minecraft/server-ui";
import { isCauldronModuleActive } from "../../module_controller.js";
import { getPouchPotion, POUCH_DELIVERIES } from "./pouch_potions.js";

const CAPACITY = 16;
const STATE_PROPERTY = "jagsby:potion_pouch_contents";
const COLORS = ["brown", "black", "white"];
const openMenus = new Set();

function pouchId(color) {
  return color === "brown" ? "jagsby:potion_pouch" : `jagsby:potion_pouch_${color}`;
}

function potionIn(item) {
  if (!item || !Object.hasOwn(POUCH_DELIVERIES, item.typeId)) return;
  const effectId = item.getComponent("minecraft:potion")?.potionEffectType.id;
  return getPouchPotion(item.typeId, effectId);
}

function readContents(item) {
  const property = item.getDynamicProperty(STATE_PROPERTY);
  if (typeof property !== "string") return;
  const [typeId, effectId, count] = property.split("|");
  const charges = Number(count);
  if (!Number.isInteger(charges) || charges < 1 || charges > CAPACITY) return;
  const potion = getPouchPotion(typeId, effectId);
  if (potion) return { potion, charges };
}

function withContents(item, potion, charges) {
  const updated = item.clone();
  if (charges > 0) {
    updated.setDynamicProperty(STATE_PROPERTY, `${potion.typeId}|${potion.effectId}|${charges}`);
    updated.setLore([potion.name, `${charges}/${CAPACITY} doses`]);
  } else {
    updated.setDynamicProperty(STATE_PROPERTY);
    updated.setLore();
  }
  return updated;
}

function inventoryOf(player) {
  return player.getComponent("minecraft:inventory")?.container;
}

function* inventoryPotions(inventory) {
  for (let slot = 0; slot < inventory.size; slot++) {
    const item = inventory.getItem(slot);
    const potion = potionIn(item);
    if (potion) yield { slot, item, potion };
  }
}

function potionChoices(inventory) {
  const available = new Map();
  for (const { potion, item } of inventoryPotions(inventory)) {
    const key = `${potion.typeId}|${potion.effectId}`;
    const choice = available.get(key);
    if (choice) choice.amount += item.amount;
    else available.set(key, { potion, amount: item.amount });
  }
  return [...available.values()].sort((a, b) => a.potion.name.localeCompare(b.potion.name));
}

function refill(inventory, pouchSlot, pouch, potion, charges) {
  const changes = [];
  let added = 0;
  for (const { slot, item, potion: candidate } of inventoryPotions(inventory)) {
    if (candidate.typeId !== potion.typeId || candidate.effectId !== potion.effectId) continue;
    const take = Math.min(item.amount, CAPACITY - charges - added);
    let remaining;
    if (take < item.amount) {
      remaining = item.clone();
      remaining.amount -= take;
    }
    changes.push({ slot, original: item, remaining });
    added += take;
    if (charges + added === CAPACITY) break;
  }
  if (!added) return charges;

  const updated = withContents(pouch, potion, charges + added);
  const written = [];
  try {
    for (const change of changes) {
      inventory.setItem(change.slot, change.remaining);
      written.push(change);
    }
    inventory.setItem(pouchSlot, updated);
  } catch (error) {
    for (const { slot, original } of written.reverse()) inventory.setItem(slot, original);
    throw error;
  }
  return charges + added;
}

function showCharges(player, potion, charges) {
  player.onScreenDisplay.setActionBar(charges ? `${potion.name} · ${charges}/${CAPACITY}` : "Potion Pouch is empty");
}

async function choosePotion(player, inventory, slot, pouch) {
  const choices = potionChoices(inventory);
  const colors = COLORS.filter(color => pouchId(color) !== pouch.typeId);
  const form = new ActionFormData().title("Potion Pouch");
  form.body(choices.length ? "Choose a potion to load." : "You have no potions to load.");
  for (const { potion, amount } of choices) form.button(`${potion.name} ×${amount}`, potion.icon);
  form.divider().header("Pouch Color");
  for (const color of colors) {
    form.button(color[0].toUpperCase() + color.slice(1), `textures/items/potion_pouch_${color}`);
  }

  const { canceled, selection } = await form.show(player);
  if (canceled || selection === undefined || !player.isValid || player.selectedSlotIndex !== slot) return;
  if (!isCauldronModuleActive("alchemy")) return;
  const currentInventory = inventoryOf(player);
  const held = currentInventory?.getItem(slot);
  if (held?.typeId !== pouch.typeId || readContents(held)) return;

  const choice = choices[selection];
  if (choice) {
    const charges = refill(currentInventory, slot, held, choice.potion, 0);
    if (charges) showCharges(player, choice.potion, charges);
    else player.onScreenDisplay.setActionBar("That potion is no longer in your inventory");
    return;
  }
  const color = colors[selection - choices.length];
  if (color) {
    const recolored = new ItemStack(pouchId(color));
    recolored.nameTag = held.nameTag;
    recolored.keepOnDeath = held.keepOnDeath;
    recolored.lockMode = held.lockMode;
    currentInventory.setItem(slot, recolored);
  }
}

function throwPotion(player, potion) {
  const { x, y, z } = player.getViewDirection();
  const head = player.getHeadLocation();
  const pitch = Math.asin(y) + Math.PI / 9; // Vanilla potions throw 20 degrees above the aim.
  const yaw = Math.atan2(z, x);
  const speed = 0.5;
  const projectile = player.dimension.spawnEntity(potion.projectile, { x: head.x, y: head.y - 0.1, z: head.z }, {
    spawnEvent: `jagsby:potion_${potion.aux}`,
  });
  try {
    const physics = projectile.getComponent("minecraft:projectile");
    physics.owner = player;
    physics.shoot({
      x: Math.cos(yaw) * Math.cos(pitch) * speed,
      y: Math.sin(pitch) * speed,
      z: Math.sin(yaw) * Math.cos(pitch) * speed,
    }, { uncertainty: 1 });
  } catch (error) {
    projectile.remove();
    throw error;
  }
  try {
    player.dimension.playSound("random.bow", head, { volume: 0.5, pitch: 0.4 });
  } catch (error) {
    console.warn(`[Jagsby's Alchemy] Could not play the potion throw sound: ${error}`);
  }
}

function applyDrink(player, potion) {
  if (!potion.effects.length) return;
  const ticks = potion.seconds ? Potions.getEffectType(potion.effectId)?.durationTicks : 1;
  const duration = ticks > 0 ? ticks : Math.floor(potion.seconds * 20);
  for (const [effect, amplifier] of potion.effects) {
    player.addEffect(effect, duration, { amplifier });
  }
}

function spendCharge(player, inventory, slot, pouch, { potion, charges }) {
  const remaining = charges - 1;
  inventory.setItem(slot, withContents(pouch, potion, remaining));
  try {
    if (potion.projectile) throwPotion(player, potion);
    else applyDrink(player, potion);
  } catch (error) {
    inventory.setItem(slot, pouch);
    throw error;
  }
  showCharges(player, potion, remaining);
}

async function usePouch({ source: player, itemStack }) {
  if (player.typeId !== "minecraft:player" || !isCauldronModuleActive("alchemy") || openMenus.has(player.id)) return;
  const inventory = inventoryOf(player);
  const slot = player.selectedSlotIndex;
  const pouch = inventory?.getItem(slot);
  if (!pouch || pouch.typeId !== itemStack?.typeId) return;
  const contents = readContents(pouch);

  openMenus.add(player.id);
  try {
    if (player.isSneaking) {
      if (!contents) await choosePotion(player, inventory, slot, pouch);
      else {
        const { potion, charges } = contents;
        const filled = charges < CAPACITY ? refill(inventory, slot, pouch, potion, charges) : charges;
        if (filled !== charges || charges === CAPACITY) showCharges(player, potion, filled);
        else player.onScreenDisplay.setActionBar(`No matching potions · ${charges}/${CAPACITY}`);
      }
    } else if (contents) spendCharge(player, inventory, slot, pouch, contents);
    else player.onScreenDisplay.setActionBar("Sneak + Use to load potions");
  } catch (error) {
    console.warn(`[Jagsby's Alchemy] Potion Pouch: ${error}`);
    if (player.isValid) player.onScreenDisplay.setActionBar("Could not use the Potion Pouch");
  } finally {
    openMenus.delete(player.id);
  }
}

system.beforeEvents.startup.subscribe(({ itemComponentRegistry }) => {
  itemComponentRegistry.registerCustomComponent("jagsby:potion_pouch", { onUse: usePouch });
});
