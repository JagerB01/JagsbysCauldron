export const REAGENTS = [
  { id: "minecraft:golden_carrot", name: "Golden Carrot", effect: "nightvision" },
  { id: "minecraft:sugar", name: "Sugar", effect: "swiftness" },
  { id: "minecraft:blaze_powder", name: "Blaze Powder", effect: "strength" },
  { id: "minecraft:magma_cream", name: "Magma Cream", effect: "fire_resistance" },
  { id: "minecraft:glistering_melon_slice", name: "Glistering Melon Slice", effect: "healing" },
  { id: "minecraft:ghast_tear", name: "Ghast Tear", effect: "regeneration" },
  { id: "minecraft:spider_eye", name: "Spider Eye", effect: "poison" },
  { id: "minecraft:rabbit_foot", name: "Rabbit's Foot", effect: "leaping" },
  { id: "minecraft:pufferfish", name: "Pufferfish", effect: "water_breathing" },
  { id: "minecraft:phantom_membrane", name: "Phantom Membrane", effect: "slow_falling" },
  { id: "minecraft:turtle_helmet", name: "Turtle Shell", effect: "turtle_master" },
];

// Vanilla Bedrock drinkable potion durations in seconds. Healing and harming are instant.
const EFFECTS = {
  nightvision: { name: "Night Vision", duration: 180, long: 480, reversal: "invisibility" },
  invisibility: { name: "Invisibility", duration: 180, long: 480 },
  swiftness: { name: "Swiftness", duration: 180, long: 480, strong: "II", strongDuration: 90, reversal: "slowness" },
  strength: { name: "Strength", duration: 180, long: 480, strong: "II", strongDuration: 90 },
  fire_resistance: { name: "Fire Resistance", duration: 180, long: 480 },
  healing: { name: "Healing", duration: 0, strong: "II", strongDuration: 0, reversal: "harming" },
  harming: { name: "Harming", duration: 0, strong: "II", strongDuration: 0 },
  regeneration: { name: "Regeneration", duration: 45, long: 120, strong: "II", strongDuration: 22 },
  poison: { name: "Poison", duration: 45, long: 120, strong: "II", strongDuration: 22, reversal: "harming" },
  leaping: { name: "Leaping", duration: 180, long: 480, strong: "II", strongDuration: 90, reversal: "slowness" },
  slowness: { name: "Slowness", duration: 90, long: 240, strong: "IV", strongDuration: 20 },
  water_breathing: { name: "Water Breathing", duration: 180, long: 480 },
  slow_falling: { name: "Slow Falling", duration: 90, long: 240 },
  turtle_master: { name: "the Turtle Master", duration: 20, long: 40, strong: "II", strongDuration: 20 },
};

const POTION_TEXTURES = {
  nightvision: "nightVision", invisibility: "invisibility", swiftness: "moveSpeed",
  strength: "damageBoost", fire_resistance: "fireResistance", healing: "heal",
  harming: "harm", regeneration: "regeneration", poison: "poison", leaping: "jump",
  slowness: "moveSlowdown", water_breathing: "waterBreathing", slow_falling: "slowFall",
  turtle_master: "turtleMaster",
};

export const WART = { id: "minecraft:nether_wart", name: "Nether Wart" };
export const GUNPOWDER = { id: "minecraft:gunpowder", name: "Gunpowder" };
export const EYE = { id: "minecraft:fermented_spider_eye", name: "Fermented Spider Eye" };
export const UPGRADES = {
  strong: { id: "minecraft:glowstone_dust", name: "Glowstone Dust" },
  long: { id: "minecraft:redstone", name: "Redstone" },
};
export const EMPTY_INGREDIENTS = ["Select Nether Wart", "Select a reagent", "Drinkable", "No reversal", "No upgrade"];
export const BREWABLE_RECIPES_LABEL = "Recipes: ";
export const DURATION_FIELD_WIDTH = 5;
export const POTIONS_PER_BREW = 3;

export function durationText(seconds) {
  if (!seconds) return "";
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

export function getReversal(reagent) {
  return EFFECTS[reagent?.effect]?.reversal;
}

export function getUpgrades(reagent, reversed) {
  const effect = EFFECTS[reversed ? getReversal(reagent) : reagent?.effect];
  return Object.keys(UPGRADES).filter(upgrade => effect?.[upgrade]);
}

export function planBrew({ reagent, splash, upgrade, reversed }) {
  if (!reagent) return;
  const effect = reversed ? getReversal(reagent) : reagent.effect;
  const potion = EFFECTS[effect];
  if (!potion || (upgrade && !potion[upgrade])) return;

  const requirements = [WART, reagent];
  if (splash) requirements.push(GUNPOWDER);
  if (upgrade) requirements.push(UPGRADES[upgrade]);
  if (reversed) requirements.push(EYE);
  const prefix = splash ? "Splash Potion" : "Potion";
  const extended = upgrade === "long" ? " (Extended)" : "";
  const tier = upgrade === "strong" ? ` ${potion.strong}` : "";
  const duration = upgrade === "long" ? potion.long : upgrade === "strong" ? potion.strongDuration : potion.duration;
  return {
    name: `${prefix} of ${potion.name}${tier}${extended}`,
    effectId: `minecraft:${upgrade ? `${upgrade}_` : ""}${effect}`,
    deliveryId: splash ? "ThrownSplash" : "Consume",
    icon: `textures/items/potion_bottle_${splash ? "splash_" : ""}${POTION_TEXTURES[effect]}`,
    durationSeconds: duration,
    requirements,
  };
}

export function* brewVariants() {
  let index = 0;
  for (const reagent of REAGENTS) {
    for (const reversed of [false, true]) {
      for (const upgrade of [undefined, ...Object.keys(UPGRADES)]) {
        for (const splash of [false, true]) {
          const plan = planBrew({ reagent, reversed, upgrade, splash });
          if (plan) yield { index: index++, reagent, reversed, upgrade, splash, plan };
        }
      }
    }
  }
}
