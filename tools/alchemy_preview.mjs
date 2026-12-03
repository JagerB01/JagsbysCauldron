import { readFileSync, writeFileSync } from "node:fs";

const recipeSource = new URL("../Jagsbys_Cauldron_BP/scripts/modules/alchemy/recipes.js", import.meta.url);
const output = new URL("../Jagsbys_Cauldron_RP/ui/jagsby_alchemy_preview.json", import.meta.url);
const source = Buffer.from(readFileSync(recipeSource)).toString("base64");
const { BREWABLE_RECIPES_LABEL, brewVariants, DURATION_FIELD_WIDTH, durationText, EMPTY_INGREDIENTS, EYE, GUNPOWDER, POTIONS_PER_BREW, REAGENTS, UPGRADES, WART } = await import(`data:text/javascript;base64,${source}`);

const anchor = { anchor_from: "top_left", anchor_to: "top_left" };
const image = (texture, size, offset) => ({
  type: "image", ...anchor, texture, size, offset, bilinear: false, keep_ratio: false,
});
const view = (source_property_name, target_property_name, source) => ({
  binding_type: "view", source_property_name, target_property_name, binding_condition: "always",
  ...(source ? { source_control_name: source } : {}),
});
const beginsWith = (property, label) => {
  // A prefix without literal quotes can be used even for Rabbit's Foot.
  const prefix = label.split("'")[0];
  return `(('%.${prefix.length}s' * #${property}) = '${prefix}')`;
};
const label = (text, size, offset, scale) => ({
  type: "label", ...anchor, text, size, max_size: size, offset,
  text_alignment: "center", font_scale_factor: scale, color: [.93, .88, .79],
});

const itemIcons = {
  "minecraft:golden_carrot": "carrot_golden",
  "minecraft:glistering_melon_slice": "melon_speckled",
  "minecraft:pufferfish": "fish_pufferfish_raw",
  "minecraft:fermented_spider_eye": "spider_eye_fermented",
  "minecraft:redstone": "redstone_dust",
};
const summaryNames = {
  "minecraft:glistering_melon_slice": "Glistering\nMelon Slice",
  "minecraft:fermented_spider_eye": "Fermented\nSpider Eye",
  "minecraft:phantom_membrane": "Phantom\nMembrane",
};

const ingredients = [WART, ...REAGENTS, GUNPOWDER, EYE, ...Object.values(UPGRADES)];
const ingredientControls = ingredients.map((item, index) => ({
  [`ingredient_${index}@jagsby_alchemy_preview.ingredient`]: {
    "$ingredient_texture": `textures/items/${itemIcons[item.id] ?? item.id.split(":")[1]}`,
    "$ingredient_name": summaryNames[item.id] ?? item.name,
    bindings: [
      {
        binding_type: "collection", binding_collection_name: "custom_form",
        binding_name: "#dropdown_option_text", binding_name_override: "#ingredient",
        binding_condition: "always",
      },
      view(beginsWith("ingredient", item.name), "#visible"),
    ],
  },
}));

const fields = ["base", "reagent", "splash", "reversed", "upgrade", "available"];
const property_bag = Object.fromEntries(fields.map(field => [`#${field}`, ""]));
const bindings = fields.map(field => ({
  ...view(`#${field}`, `#${field}`, "alchemy_preview_state"), resolve_sibling_scope: true,
}));
const variants = [...brewVariants()];
const countChunks = [];
const rowChunks = [];
for (let start = 0; start < variants.length; start += 8) {
  const chunk = variants.slice(start, start + 8);
  const chunkCount = `#count_${start}`;
  const chunkRow = `#row_${start}`;
  const matches = [];
  const rows = [];
  for (const { index, reagent, reversed, upgrade, splash } of chunk) {
    const key = `#match_${index}`;
    const conditions = [
      beginsWith("base", WART.name),
      beginsWith("reagent", reagent.name),
      beginsWith("splash", splash ? GUNPOWDER.name : EMPTY_INGREDIENTS[2]),
      beginsWith("reversed", reversed ? EYE.name : EMPTY_INGREDIENTS[3]),
      beginsWith("upgrade", upgrade ? UPGRADES[upgrade].name : EMPTY_INGREDIENTS[4]),
      `(not ((#available - '|${index}|') = #available))`,
    ];
    property_bag[key] = 0;
    bindings.push(view(`(1 * (${conditions.join(" and ")}))`, key));
    matches.push(key);
    rows.push(`(${key} * ${index + 1})`);
  }
  property_bag[chunkCount] = property_bag[chunkRow] = 0;
  bindings.push(view(`(${matches.join(" + ")})`, chunkCount), view(`(${rows.join(" + ")})`, chunkRow));
  countChunks.push(chunkCount);
  rowChunks.push(chunkRow);
}
property_bag["#match_count"] = property_bag["#selected_row"] = 0;
bindings.push(view(`(${countChunks.join(" + ")})`, "#match_count"));
bindings.push(view(`((${rowChunks.join(" + ")}) * (#match_count = 1))`, "#selected_row"));

const previewSize = [78, 82];
function durationBindings(index, plan) {
  if (!plan.durationSeconds) return [];
  // The form sends one fixed-width duration for each preview row before the availability flags.
  const start = BREWABLE_RECIPES_LABEL.length + DURATION_FIELD_WIDTH * index;
  const end = start + DURATION_FIELD_WIDTH;
  return [view(`(('%.${end}s' * #available) - ('%.${start}s' * #available))`, "#duration", "alchemy_recipe_lookup")];
}

const previewControls = variants.map(({ index, plan }) => ({
  [`potion_${index}@jagsby_alchemy_preview.potion`]: {
    "$recipe_name": plan.name.replace(" of ", " of\n"),
    "$recipe_icon": plan.icon,
    "$recipe_duration": durationText(plan.durationSeconds),
    "$duration_bindings": durationBindings(index, plan),
    bindings: [view(`(#selected_row = ${index + 1})`, "#visible", "alchemy_recipe_lookup")],
  },
}));

const ui = {
  namespace: "jagsby_alchemy_preview",
  ingredient: {
    type: "panel", ...anchor, size: [44, 62], visible: false,
    controls: [
      { icon: image("$ingredient_texture", [20, 20], [12, 17]) },
      { name: label("$ingredient_name", [44, 18], [0, 45], .62) },
    ],
  },
  ingredient_icons: { type: "panel", ...anchor, layer: 5, size: [44, 62], clips_children: true, controls: ingredientControls },
  lookup: { type: "panel", size: [0, 0], property_bag, bindings },
  potion: {
    type: "panel", ...anchor, size: previewSize, visible: false,
    controls: [
      { icon: { ...image("$recipe_icon", [24, 24], [27, 8]), layer: 5 } },
      { count: { ...label(`×${POTIONS_PER_BREW}`, [17, 8], [44, 27], .7), layer: 6 } },
      { name: label("$recipe_name", [78, 26], [0, 43], .67) },
      { duration: {
        ...label("#duration", [78, 10], [0, 71], .65),
        property_bag: { "#duration": "$recipe_duration" },
        bindings: "$duration_bindings",
      } },
    ],
  },
  recipes: {
    type: "panel", ...anchor, layer: 10, offset: [0, 12], size: previewSize, clips_children: true,
    controls: previewControls,
  },
};
const json = JSON.stringify(ui, null, 2) + "\n";
if (process.argv.includes("--check")) {
  if (readFileSync(output, "utf8") !== json) throw new Error("Regenerate the Alchemy Table preview with node tools/alchemy_preview.mjs");
} else {
  writeFileSync(output, json);
}
