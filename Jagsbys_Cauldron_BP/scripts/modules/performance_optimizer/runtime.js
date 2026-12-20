import { world, system } from "@minecraft/server";
import * as Cfg from "./config.js";
import { registerUI } from "./ui.js";
let started = false;
export function initialize() {
  if (started) return;
  started = true;
  Cfg.loadSettings();
  registerUI();
  if (!Cfg.Item_Cleanup.Clump) return;
  const tracked = new Map();
  function track({entity}) {
    try {
      if (entity.typeId !== "minecraft:item" || !entity.isValid) return;
      const stack = entity.getComponent("minecraft:item")?.itemStack;
      // Exclude custom items, companion pack chest drops, and single-stack items.
      if (!stack || !stack.typeId.startsWith("minecraft:") || stack.typeId === "minecraft:chest" || !stack.isStackable) return;
      tracked.set(entity.id, entity);
    } catch {}
  }
  world.afterEvents.entitySpawn.subscribe(track);
  world.afterEvents.entityLoad.subscribe(track);
  world.afterEvents.entityRemove.subscribe(({removedEntityId}) => tracked.delete(removedEntityId));
  for (const dim of ["overworld", "nether", "the_end"]) {
    try { for (const entity of world.getDimension(dim).getEntities({type:"minecraft:item"})) track({entity}); } catch {}
  }
  system.runInterval(() => {
    const groups = new Map();
    const size = Math.max(1, Math.min(16, Number(Cfg.Item_Cleanup.Clump_Distance) || 9));
    for (const [id, entity] of tracked) {
      try {
        if (!entity.isValid) { tracked.delete(id); continue; }
        const stack = entity.getComponent("minecraft:item")?.itemStack;
        if (!stack || !stack.isStackable || stack.amount >= stack.maxAmount) continue;
        const {x,y,z} = entity.location;
        const key = `${entity.dimension.id}:${Math.floor(x/size)}:${Math.floor(y/size)}:${Math.floor(z/size)}:${stack.typeId}`;
        const group = groups.get(key) ?? [];
        group.push({entity,stack}); groups.set(key,group);
      } catch { tracked.delete(id); }
    }
    for (const group of groups.values()) {
      if (group.length < 2) continue;
      const anchor = group[0];
      for (const other of group.slice(1)) {
        try {
          if (!anchor.entity.isValid || !other.entity.isValid || !anchor.stack.isStackableWith(other.stack)) continue;
          const a = anchor.entity.location, b = other.entity.location;
          if ((a.x-b.x)**2+(a.y-b.y)**2+(a.z-b.z)**2 <= 1) continue;
          other.entity.teleport(a);
        } catch {}
      }
    }
  },203);
}
