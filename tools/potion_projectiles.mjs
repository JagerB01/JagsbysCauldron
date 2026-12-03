import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const script = readFileSync(resolve(root, "Jagsbys_Cauldron_BP/scripts/modules/alchemy/pouch_potions.js"), "utf8");
const { POUCH_POTIONS } = await import("data:text/javascript;base64," + Buffer.from(script).toString("base64"));
const check = process.argv.includes("--check");
const potions = [...POUCH_POTIONS.values()];
const textures = [...new Set(potions.map(potion => potion.texture))];

function writeJson(path, contents) {
  const file = resolve(root, path);
  const json = JSON.stringify(contents, null, 2) + "\n";
  if (check) assert.equal(readFileSync(file, "utf8"), json, `${path} is out of date`);
  else writeFileSync(file, json);
}

for (const delivery of ["splash", "lingering"]) {
  const identifier = `jagsby:pouch_${delivery}_potion`;
  const runtimeIdentifier = `minecraft:${delivery}_potion`;
  const componentGroups = {};
  const events = {};

  for (const { aux, texture } of potions) {
    const event = `jagsby:potion_${aux}`;
    const impact = delivery === "splash"
      ? { thrown_potion_effect: { effect: aux } }
      : { spawn_aoe_cloud: { potion: aux, duration: 30, radius: 3, radius_on_use: -0.5, reapplication_delay: 40 } };
    componentGroups[event] = {
      "minecraft:variant": { value: textures.indexOf(texture) },
      "minecraft:projectile": {
        angle_offset: -20,
        gravity: 0.05,
        hit_sound: "glass",
        power: 0.5,
        potion_effect: aux,
        isolated_physics: false,
        on_hit: { douse_fire: {}, remove_on_hit: {}, ...impact },
      },
    };
    events[event] = { add: { component_groups: [event] } };
  }
  componentGroups["jagsby:expire"] = { "minecraft:instant_despawn": {} };
  events["jagsby:expire"] = { add: { component_groups: ["jagsby:expire"] } };

  writeJson(`Jagsbys_Cauldron_BP/entities/pouch_${delivery}_potion.json`, {
    format_version: "1.26.45",
    "minecraft:entity": {
      description: { identifier, runtime_identifier: runtimeIdentifier, is_spawnable: false, is_summonable: true },
      component_groups: componentGroups,
      components: {
        "minecraft:type_family": { family: ["projectile", `${delivery}_potion`] },
        "minecraft:collision_box": { width: 0.25, height: 0.25 },
        "minecraft:physics": {},
        "minecraft:timer": { time: 10, looping: false, time_down_event: { event: "jagsby:expire", target: "self" } },
      },
      events,
    },
  });

  writeJson(`Jagsbys_Cauldron_RP/entity/pouch_${delivery}_potion.entity.json`, {
    format_version: "1.10.0",
    "minecraft:client_entity": {
      description: {
        identifier,
        materials: { default: `${delivery}_potion_enchanted` },
        textures: {
          ...Object.fromEntries(textures.map((suffix, index) => [
            `bottle_${index}`, `textures/items/potion_bottle_${delivery}${suffix ? "_" + suffix : ""}`,
          ])),
          enchanted: "textures/misc/enchanted_item_glint",
        },
        geometry: { default: "geometry.item_sprite" },
        render_controllers: ["controller.render.jagsby.pouch_potion"],
        animations: { flying: "animation.actor.billboard" },
        scripts: { animate: ["flying"] },
      },
    },
  });
}

writeJson("Jagsbys_Cauldron_RP/render_controllers/pouch_potion.render_controllers.json", {
  format_version: "1.10.0",
  render_controllers: {
    "controller.render.jagsby.pouch_potion": {
      arrays: { textures: { "Array.bottles": textures.map((_, index) => `Texture.bottle_${index}`) } },
      geometry: "Geometry.default",
      materials: [{ "*": "Material.default" }],
      textures: ["Array.bottles[query.variant]", "Texture.enchanted"],
      filter_lighting: true,
    },
  },
});
