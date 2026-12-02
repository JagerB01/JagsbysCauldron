import { readFileSync, writeFileSync } from "node:fs";

const recipeSource = new URL("../Jagsbys_Cauldron_BP/scripts/modules/alchemy/recipes.js", import.meta.url);
const output = new URL("../Jagsbys_Cauldron_RP/ui/jagsby_alchemy_preview.json", import.meta.url);
const source = Buffer.from(readFileSync(recipeSource)).toString("base64");
const { EYE, GUNPOWDER, planBrew, REAGENTS, UPGRADES, WART } = await import(`data:text/javascript;base64,${source}`);

const textureRoot = "textures/ui/jagsby_alchemy/";
const anchor = { anchor_from: "top_left", anchor_to: "top_left" };
const image = (texture, size, offset) => ({
  type: "image", ...anchor, texture, size, offset, bilinear: false, keep_ratio: false,
});
const binds = (source_property_name, source_control_name) => ({
  binding_type: "view", source_control_name, source_property_name, target_property_name: "#visible",
});
const hasItem = (property, item) => `(not ((#${property} - '${item.name} ×') = #${property}))`;
const whenSelected = (property, item, selected) => selected ? hasItem(property, item) : `(not ${hasItem(property, item)})`;

const itemIcons = {
  "minecraft:golden_carrot": "carrot_golden",
  "minecraft:glistering_melon_slice": "melon_speckled",
  "minecraft:pufferfish": "fish_pufferfish_raw",
  "minecraft:fermented_spider_eye": "spider_eye_fermented",
  "minecraft:redstone": "redstone_dust",
};

const controls = [];
for (const reagent of REAGENTS) {
  for (const reversed of [false, true]) {
    for (const upgrade of [undefined, ...Object.keys(UPGRADES)]) {
      for (const splash of [false, true]) {
        const plan = planBrew({ reagent, reversed, upgrade, splash });
        if (!plan) continue;
        const when = [
          hasItem("base", WART),
          hasItem("reagent", reagent),
          whenSelected("reversed", EYE, reversed),
          whenSelected("splash", GUNPOWDER, splash),
          whenSelected("upgrade", UPGRADES.strong, upgrade === "strong"),
          whenSelected("upgrade", UPGRADES.long, upgrade === "long"),
        ];
        controls.push({
          [`potion_${controls.length}@jagsby_alchemy_preview.potion`]: {
            "$recipe_name": plan.name,
            "$recipe_icon": plan.icon,
            "$recipe_selected": `(${when.join(" and ")})`,
          },
        });
      }
    }
  }
}

const sprite = {
  ...image("$ingredient_texture", [20, 20], [12, 17]),
  visible: false,
  bindings: [
    {
      binding_type: "collection", binding_collection_name: "custom_form",
      binding_name: "#dropdown_option_text", binding_name_override: "#ingredient",
      binding_condition: "always",
    },
    {
      binding_type: "view", source_property_name: "$ingredient_selected", target_property_name: "#visible",
    },
  ],
};
const ingredients = [WART, ...REAGENTS, GUNPOWDER, EYE, ...Object.values(UPGRADES)];
const icons = ingredients.map((item, index) => ({
  [`ingredient_${index}@jagsby_alchemy_preview.ingredient_sprite`]: {
    "$ingredient_texture": `textures/items/${itemIcons[item.id] ?? item.id.split(":")[1]}`,
    "$ingredient_selected": hasItem("ingredient", item),
  },
}));

const ui = {
  namespace: "jagsby_alchemy_preview",
  ingredient_sprite: sprite,
  ingredient_icons: { type: "panel", ...anchor, layer: 5, size: [44, 51], controls: icons },
  potion: {
    type: "panel", ...anchor, size: [56, 77], visible: false,
    bindings: [binds("$recipe_selected", "alchemy_preview_state")],
    controls: [
      { frame: image(`${textureRoot}output`, [40, 40], [8, 12]) },
      { icon: { ...image("$recipe_icon", [24, 24], [16, 20]), layer: 5 } },
      { name: {
        type: "label", ...anchor, text: "$recipe_name", size: [67, 26], max_size: [67, 26],
        offset: [-5, 55], text_alignment: "center", font_scale_factor: .66, color: [.93, .88, .79],
      } },
    ],
  },
  recipes: { type: "panel", ...anchor, layer: 10, size: [56, 77], controls },
};
const json = JSON.stringify(ui, null, 2) + "\n";
if (process.argv.includes("--check")) {
  if (readFileSync(output, "utf8") !== json) throw new Error("Regenerate the Alchemy Table preview with node tools/alchemy_preview.mjs");
} else {
  writeFileSync(output, json);
}
