"""Verify the Alchemy Table's crafting and placement definitions."""
from collections import Counter
import json
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parents[1]
BP = ROOT / "Jagsbys_Cauldron_BP"
RP = ROOT / "Jagsbys_Cauldron_RP"

block = json.loads((BP / "blocks/alchemy_table.json").read_text())["minecraft:block"]
description = block["description"]
components = block["components"]
block_id = description["identifier"]
assert description["menu_category"]["category"] == "construction"

recipe = json.loads((BP / "recipes/alchemy_table.json").read_text())["minecraft:recipe_shapeless"]
assert recipe["tags"] == ["crafting_table"]
assert recipe["unlock"] == {"context": "AlwaysUnlocked"}
assert recipe["result"] == {"item": block_id, "count": 1}
ingredients = Counter()
for ingredient in recipe["ingredients"]:
    ingredients[ingredient["item"]] += ingredient.get("count", 1)
assert ingredients == {
    "minecraft:copper_ingot": 1,
    "minecraft:gold_ingot": 1,
    "minecraft:brewing_stand": 1,
    "minecraft:glass_bottle": 1,
}

placement = description["traits"]["minecraft:placement_direction"]
assert placement["enabled_states"] == ["minecraft:cardinal_direction"]
assert placement["y_rotation_offset"] == 180
rotations = {}
for permutation in block["permutations"]:
    condition = re.fullmatch(
        r"q\.block_state\('minecraft:cardinal_direction'\) == '(\w+)'", permutation["condition"],
    )
    assert condition and condition[1] not in rotations
    rotations[condition[1]] = permutation["components"]["minecraft:transformation"]["rotation"]
# The model's carved face and metal straps face south in the unrotated geometry.
assert rotations == {"north": [0, 180, 0], "east": [0, 90, 0], "south": [0, 0, 0], "west": [0, -90, 0]}

geometry, = json.loads((RP / "models/blocks/alchemy_table.geo.json").read_text())["minecraft:geometry"]
assert components["minecraft:geometry"] == geometry["description"]["identifier"]
base = next(bone for bone in geometry["bones"] if bone["name"] == "Stone_base")
assert components["minecraft:collision_box"]["size"][1] == max(
    cube["origin"][1] + cube["size"][1] for cube in base["cubes"]
) == 12
atlas = json.loads((RP / "textures/terrain_texture.json").read_text())["texture_data"]
texture = components["minecraft:material_instances"]["*"]["texture"]
assert (RP / (atlas[texture]["textures"] + ".png")).is_file()
animation = json.loads((RP / "animations/alchemy_table.animation.json").read_text())["animations"]
script = (BP / "scripts/modules/alchemy.js").read_text()
swing = animation[re.search(r'const TABLE_SWING = "([^"]+)";', script)[1]]
ticks = int(re.search(r"const TABLE_SWING_TICKS = (\d+);", script)[1])
assert not swing["loop"] and swing["animation_length"] * 20 == ticks
assert set(swing["bones"]) == {"rightarm", "rightitem"}
assert all(keyframes[str(swing["animation_length"])] == [0, 0, 0]
           for bone in swing["bones"].values() for keyframes in bone.values())
print("PASS: Alchemy Table recipe, placement, geometry, texture and interaction animation.")
