import { world, system } from "@minecraft/server";
import { isCauldronModuleActive } from "../../module_controller.js";

export function initialize() {

const PICKUP_RADIUS = 1.5;
const DIMENSIONS = ["overworld", "nether", "the_end"];

system.runInterval(() => {
  if (!isCauldronModuleActive("conquest_commerce")) return;
  for (const dimName of DIMENSIONS) {
    const dimension = world.getDimension(dimName);

    for (const player of dimension.getPlayers()) {
      const villagers = dimension.getEntities({
        type: "minecraft:villager_v2",
        location: player.location,
        maxDistance: 4,
      }).filter(v => {
        const isBaby = v.getComponent("is_baby");
        const variantComp = v.getComponent("variant");
        const variant = variantComp?.value ?? 0;

        return !isBaby && variant !== 0;
      });

      // Avoid querying dropped items when no eligible villager is in range.
      if (villagers.length === 0) continue;

      const emeraldDrops = dimension.getEntities({
        type: "minecraft:item",
        location: player.location,
        maxDistance: 4,
      });

      for (const item of emeraldDrops) {
        if (!item.isValid) continue;
        const itemComp = item.getComponent("item");
        if (!itemComp || itemComp.itemStack.typeId !== "minecraft:emerald") continue;

        for (const villager of villagers) {
          if (!villager.isValid) continue;
          const dx = item.location.x - villager.location.x;
          const dy = item.location.y - villager.location.y;
          const dz = item.location.z - villager.location.z;
          const distance = Math.sqrt(dx * dx + dy * dy + dz * dz);

          if (distance <= PICKUP_RADIUS) {
            const loc = villager.location;
            try {
              villager.triggerEvent("haggle");
            } catch (error) {
              console.warn("Error triggering haggle: " + error.message);
              continue;
            }

            item.remove();
            dimension.playSound("random.pop", loc);
            dimension.playSound("mob.villager.yes", loc);
            dimension.playSound("armor.equip_gold", loc);

            const baseY = loc.y + 1.2;
            const coords = [
              [0.25, baseY + 0.5, -0.25],
              [-0.25, baseY, 0.25],
              [0.25, baseY + 0.5, 0.25],
              [-0.25, baseY, -0.25],
              [0, baseY + 0.2, 0],
            ];

            for (const [xOff, y, zOff] of coords) {
              dimension.runCommand(`particle minecraft:crop_growth_emitter ${loc.x + xOff} ${y} ${loc.z + zOff}`);
            }

            break;
          }
        }
      }
    }
  }
}, 20);

}
