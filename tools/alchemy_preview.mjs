import { readFileSync, writeFileSync } from "node:fs";

const recipeSource = new URL("../Jagsbys_Cauldron_BP/scripts/modules/alchemy/recipes.js", import.meta.url);
const output = new URL("../Jagsbys_Cauldron_RP/ui/jagsby_alchemy_preview.json", import.meta.url);
const source = Buffer.from(readFileSync(recipeSource)).toString("base64");
const { brewVariants, EMPTY_INGREDIENTS, EYE, GUNPOWDER, REAGENTS, UPGRADES, WART } = await import(`data:text/javascript;base64,${source}`);

const textureRoot = "textures/ui/jagsby_alchemy/";
const anchor = { anchor_from: "top_left", anchor_to: "top_left" };
const image = (texture, size, offset) => ({
  type: "image", ...anchor, texture, size, offset, bilinear: false, keep_ratio: false,
});
const beginsWith = (property, label) => {
  // A prefix without literal quotes can be used even for Rabbit's Foot.
  const prefix = label.split("'")[0];
  return `(('%.${prefix.length}s' * #${property}) = '${prefix}')`;
};

const itemIcons = {
  "minecraft:golden_carrot": "carrot_golden",
  "minecraft:glistering_melon_slice": "melon_speckled",
  "minecraft:pufferfish": "fish_pufferfish_raw",
  "minecraft:fermented_spider_eye": "spider_eye_fermented",
  "minecraft:redstone": "redstone_dust",
};

const controls = Array.from(brewVariants(), ({ index, reagent, reversed, upgrade, splash, plan }) => {
  const when = [
    beginsWith("base", WART.name),
    beginsWith("reagent", reagent.name),
    beginsWith("splash", splash ? GUNPOWDER.name : EMPTY_INGREDIENTS[2]),
    beginsWith("reversed", reversed ? EYE.name : EMPTY_INGREDIENTS[3]),
    beginsWith("upgrade", upgrade ? UPGRADES[upgrade].name : EMPTY_INGREDIENTS[4]),
    `(not ((#available - '|${index}|') = #available))`,
  ];
  return {
    [`potion_${index}@jagsby_alchemy_preview.recipe_gate`]: {
      "$recipe_name": plan.name.replace(" of ", " of\n"),
      "$recipe_icon": plan.icon,
      bindings: [{
        binding_type: "view", source_control_name: "alchemy_preview_state",
        source_property_name: `(1 * (${when.join(" and ")}))`,
        target_property_name: "#maximum_grid_items", binding_condition: "always",
      }],
    },
  };
});

const sprite = {
  ...image("$ingredient_texture", [20, 20], [12, 17]),
  visible: false,
};
const ingredients = [WART, ...REAGENTS, GUNPOWDER, EYE, ...Object.values(UPGRADES)];
const icons = ingredients.map((item, index) => ({
  [`ingredient_${index}@jagsby_alchemy_preview.ingredient_sprite`]: {
    "$ingredient_texture": `textures/items/${itemIcons[item.id] ?? item.id.split(":")[1]}`,
    bindings: [
      {
        binding_type: "collection", binding_collection_name: "custom_form",
        binding_name: "#dropdown_option_text", binding_name_override: "#ingredient",
        binding_condition: "always",
      },
      {
        binding_type: "view", source_property_name: beginsWith("ingredient", item.name),
        target_property_name: "#visible",
      },
    ],
  },
}));

const ui = {
  namespace: "jagsby_alchemy_preview",
  ingredient_sprite: sprite,
  ingredient_icons: { type: "panel", ...anchor, layer: 5, size: [44, 51], controls: icons },
  recipe_gate: {
    type: "grid", ...anchor, size: [73, 116], grid_dimensions: [1, 1],
    grid_rescaling_type: "none", grid_item_template: "jagsby_alchemy_preview.potion",
    maximum_grid_items: 0, precached_grid_item_count: 0,
  },
  potion: {
    type: "panel", ...anchor, size: [73, 116],
    controls: [
      { icon: { ...image("$recipe_icon", [24, 24], [24, 20]), layer: 5 } },
      { name: {
        type: "label", ...anchor, text: "$recipe_name", size: [73, 38], max_size: [73, 38],
        offset: [0, 56], text_alignment: "center", font_scale_factor: .66, color: [.93, .88, .79],
      } },
      { "brew@jagsby_alchemy.brew_button": { offset: [7, 99] } },
    ],
  },
  recipes: { type: "panel", ...anchor, layer: 10, size: [73, 116], controls },
};
const json = JSON.stringify(ui, null, 2) + "\n";
if (process.argv.includes("--check")) {
  if (readFileSync(output, "utf8") !== json) throw new Error("Regenerate the Alchemy Table preview with node tools/alchemy_preview.mjs");
} else {
  writeFileSync(output, json);
}
