import { world, system } from "@minecraft/server";
import { ModalFormData } from "@minecraft/server-ui";
import * as cfg from "./config.js";
import * as Burst from "./dsl.js";
export function registerUI() {
  system.afterEvents.scriptEventReceive.subscribe(async e => {
    if (e.id !== "perf:cfg" || e.sourceEntity?.typeId !== "minecraft:player") return;
    const p = e.sourceEntity;
    try {
      if (!p.isOp()) return;
      const r = await new ModalFormData().title("Performance Optimizer - Item merging only")
        .toggle("Enable item merging", {defaultValue:cfg.Item_Cleanup.Clump})
        .slider("Clustering distance", 1,16,{valueStep:1,defaultValue:Math.max(1,Math.min(16,cfg.Item_Cleanup.Clump_Distance))}).show(p);
      if (r.canceled) return;
      world.setDynamicProperty("jagsbys_cauldron:bpo_item_cleanup",Burst.string({Clump:r.formValues[0],Clump_Distance:r.formValues[1]}));
      p.sendMessage("Performance Optimizer settings saved. Restart the Realm to apply.");
    } catch(error) { console.warn("[Performance Optimizer] " + error); }
  });
}
