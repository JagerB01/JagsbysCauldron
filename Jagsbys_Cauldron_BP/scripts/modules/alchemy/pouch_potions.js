// Indexed by the vanilla Bedrock potion aux value used by projectile impacts.
// Each row gives the potion ID, name, bottle texture suffix and drink effects.
const potions = [
  ["water", "Water", "", []],
  ["mundane", "Mundane", "", []],
  ["long_mundane", "Mundane (Extended)", "", []],
  ["thick", "Thick", "", []],
  ["awkward", "Awkward", "", []],
  ["nightvision", "Night Vision", "nightVision", [["night_vision", 0]], 180],
  ["long_nightvision", "Night Vision (Extended)", "nightVision", [["night_vision", 0]], 480],
  ["invisibility", "Invisibility", "invisibility", [["invisibility", 0]], 180],
  ["long_invisibility", "Invisibility (Extended)", "invisibility", [["invisibility", 0]], 480],
  ["leaping", "Leaping", "jump", [["jump_boost", 0]], 180],
  ["long_leaping", "Leaping (Extended)", "jump", [["jump_boost", 0]], 480],
  ["strong_leaping", "Leaping II", "jump", [["jump_boost", 1]], 90],
  ["fire_resistance", "Fire Resistance", "fireResistance", [["fire_resistance", 0]], 180],
  ["long_fire_resistance", "Fire Resistance (Extended)", "fireResistance", [["fire_resistance", 0]], 480],
  ["swiftness", "Swiftness", "moveSpeed", [["speed", 0]], 180],
  ["long_swiftness", "Swiftness (Extended)", "moveSpeed", [["speed", 0]], 480],
  ["strong_swiftness", "Swiftness II", "moveSpeed", [["speed", 1]], 90],
  ["slowness", "Slowness", "moveSlowdown", [["slowness", 0]], 90],
  ["long_slowness", "Slowness (Extended)", "moveSlowdown", [["slowness", 0]], 240],
  ["water_breathing", "Water Breathing", "waterBreathing", [["water_breathing", 0]], 180],
  ["long_water_breathing", "Water Breathing (Extended)", "waterBreathing", [["water_breathing", 0]], 480],
  ["healing", "Healing", "heal", [["instant_health", 0]]],
  ["strong_healing", "Healing II", "heal", [["instant_health", 1]]],
  ["harming", "Harming", "harm", [["instant_damage", 0]]],
  ["strong_harming", "Harming II", "harm", [["instant_damage", 1]]],
  ["poison", "Poison", "poison", [["poison", 0]], 45],
  ["long_poison", "Poison (Extended)", "poison", [["poison", 0]], 120],
  ["strong_poison", "Poison II", "poison", [["poison", 1]], 22.5],
  ["regeneration", "Regeneration", "regeneration", [["regeneration", 0]], 45],
  ["long_regeneration", "Regeneration (Extended)", "regeneration", [["regeneration", 0]], 120],
  ["strong_regeneration", "Regeneration II", "regeneration", [["regeneration", 1]], 22.5],
  ["strength", "Strength", "damageBoost", [["strength", 0]], 180],
  ["long_strength", "Strength (Extended)", "damageBoost", [["strength", 0]], 480],
  ["strong_strength", "Strength II", "damageBoost", [["strength", 1]], 90],
  ["weakness", "Weakness", "weakness", [["weakness", 0]], 90],
  ["long_weakness", "Weakness (Extended)", "weakness", [["weakness", 0]], 240],
  ["wither", "Decay", "wither", [["wither", 1]], 40],
  ["turtle_master", "the Turtle Master", "turtleMaster", [["slowness", 3], ["resistance", 2]], 20],
  ["long_turtle_master", "the Turtle Master (Extended)", "turtleMaster", [["slowness", 3], ["resistance", 2]], 40],
  ["strong_turtle_master", "the Turtle Master II", "turtleMaster", [["slowness", 5], ["resistance", 3]], 20],
  ["slow_falling", "Slow Falling", "slowFall", [["slow_falling", 0]], 90],
  ["long_slow_falling", "Slow Falling (Extended)", "slowFall", [["slow_falling", 0]], 240],
  ["strong_slowness", "Slowness IV", "moveSlowdown", [["slowness", 3]], 20],
  ["wind_charged", "Wind Charging", "windCharged", [["wind_charged", 0]], 180],
  ["weaving", "Weaving", "weaving", [["weaving", 0]], 180],
  ["oozing", "Oozing", "oozing", [["oozing", 0]], 180],
  ["infested", "Infestation", "infested", [["infested", 0]], 180],
];

export const POUCH_POTIONS = new Map(potions.map(([id, name, texture, effects, seconds], aux) => [
  `minecraft:${id}`, { aux, name, texture, effects, seconds },
]));

export const POUCH_DELIVERIES = {
  "minecraft:potion": { name: "Potion", texture: "", projectile: undefined },
  "minecraft:splash_potion": { name: "Splash Potion", texture: "_splash", projectile: "jagsby:pouch_splash_potion" },
  "minecraft:lingering_potion": { name: "Lingering Potion", texture: "_lingering", projectile: "jagsby:pouch_lingering_potion" },
};

export function getPouchPotion(typeId, effectId) {
  const delivery = POUCH_DELIVERIES[typeId];
  const potion = POUCH_POTIONS.get(effectId);
  if (!delivery || !potion) return;
  let name = potion.texture ? `${delivery.name} of ${potion.name}` : `${potion.name} ${delivery.name}`;
  if (typeId === "minecraft:potion" && potion.aux === 0) name = "Water Bottle";
  const suffix = potion.texture ? `${delivery.texture}_${potion.texture}` : delivery.texture || "_drinkable";
  const icon = `textures/items/potion_bottle${suffix}`;
  return { ...potion, typeId, effectId, name, icon, projectile: delivery.projectile };
}
