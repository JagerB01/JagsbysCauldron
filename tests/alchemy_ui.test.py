"""Check the workbench uses native modal fields without replacing MineScape's factory."""
import json
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parents[1]
RP = ROOT / "Jagsbys_Cauldron_RP"
UI = RP / "ui"
definitions = json.loads((UI / "_ui_defs.json").read_text())["ui_defs"]
assert definitions == ["ui/jagsby_alchemy.json", "ui/jagsby_alchemy_preview.json"]
screen = json.loads((UI / "jagsby_alchemy.json").read_text())
main = {name.split("@")[0]: value for control in screen["main"]["controls"] for name, value in control.items()}
slots = {
    key.split("@")[0]: value
    for control in screen["modal_field"]["controls"]
    for key, value in control.items()
}
assert list(slots) == ["base", "reagent", "gunpowder", "reversal", "upgrade"]
assert len({slots[name]["offset"][1] for name in list(slots)[:4]}) == 1
assert slots["gunpowder"]["offset"][0] == slots["upgrade"]["offset"][0]
assert slots["gunpowder"]["offset"][1] < slots["upgrade"]["offset"][1]
assert slots["reversal"]["offset"][0] < main["result"]["offset"][0]
slot_width = screen["ingredient_slot"]["size"][0]
top_row = [slots[name]["offset"][0] for name in list(slots)[:4]]
assert all(right - left >= slot_width for left, right in zip(top_row, top_row[1:]))
result = {name: value for control in main["result"]["controls"] for name, value in control.items()}
assert "empty" not in result
assert "brew_disabled" in result and not any(
    "@common.button" in name for control in result["brew_disabled"]["controls"] for name in control
)
assert screen["brew_button"]["controls"][0]["click@common.button"]["$pressed_button_name"] == "button.submit_custom_form"
assert result["brew@jagsby_alchemy.brew_button"]["bindings"][1]["source_property_name"] == "(#selected_row > 0)"
assert "Sneak-use" in main["refuel_hint"]["text"]

fields = screen["form_fields"]
assert fields["type"] == "collection_panel"
assert fields["collection_name"] == "custom_form"
assert fields["factory"] == {
    "name": "buttons",
    "control_ids": {
        "dropdown": "@jagsby_alchemy.modal_field",
        "label": "@jagsby_alchemy.modal_metadata",
    },
}
assert fields["bindings"][0]["binding_name"] == "#custom_form_length"
dropdown = screen["modal_dropdown@common.dropdown"]
assert dropdown["$dropdown_content"] == "server_form.custom_dropdown_content"
toggle = screen["slot_dropdown_toggle@common.toggle"]
assert toggle["$toggle_binding_type"] == "collection"
assert toggle["$toggle_grid_collection_name"] == "custom_form"
assert "form_buttons" not in (UI / "jagsby_alchemy.json").read_text()

selection = screen["selection_values"]
assert selection["collection_name"] == "custom_form"
assert [next(iter(control.values()))["collection_index"] for control in selection["controls"]] == [0, 1, 2, 3, 4, 7]
assert screen["selection_value"]["bindings"][1]["binding_name"] == "#dropdown_option_text"
assert any(binding["target_property_name"] == "#available" for binding in screen["preview_state"]["bindings"])
preview = json.loads((UI / "jagsby_alchemy_preview.json").read_text())
viewport = preview["recipes"]
assert viewport["clips_children"]
height = viewport["size"][1]
potion = {name: value for control in preview["potion"]["controls"] for name, value in control.items()}
assert preview["potion"]["visible"] is False
assert potion["count"]["text"] == "×3"
name_bottom = potion["name"]["offset"][1] + potion["name"]["size"][1]
duration_top = potion["duration"]["offset"][1]
duration_bottom = duration_top + potion["duration"]["size"][1]
assert name_bottom <= duration_top < duration_bottom <= height
assert viewport["offset"][1] + duration_bottom < result["brew@jagsby_alchemy.brew_button"]["offset"][1]
lookup = preview["lookup"]
assert lookup["property_bag"]["#selected_row"] == 0
assert lookup["bindings"][-1]["target_property_name"] == "#selected_row"
assert "(#match_count = 1)" in lookup["bindings"][-1]["source_property_name"]
matches = {binding["target_property_name"]: binding for binding in lookup["bindings"]}
selection_keys = set()
prefixes = {}
recipe_examples = {}
duration_examples = {}
for index, control in enumerate(viewport["controls"]):
    row = control[f"potion_{index}@jagsby_alchemy_preview.potion"]
    assert "offset" not in row
    visibility, = row["bindings"]
    assert visibility["source_property_name"] == f"(#selected_row = {index + 1})"
    assert visibility["target_property_name"] == "#visible"
    assert visibility["source_control_name"] == result["brew@jagsby_alchemy.brew_button"]["bindings"][0]["source_control_name"]
    condition = re.fullmatch(r"\(1 \* (.+)\)", matches[f"#match_{index}"]["source_property_name"])[1]
    clauses = condition[1:-1].split(" and ")
    assert len(clauses) == 6
    assert tuple(clauses[:5]) not in selection_keys
    selection_keys.add(tuple(clauses[:5]))
    for field, clause in zip(("base", "reagent", "splash", "reversed", "upgrade"), clauses):
        match = re.fullmatch(r"\(\('%\.(\d+)s' \* #" + field + r"\) = '([^']+)'\)", clause)
        assert match and int(match[1]) == len(match[2]), clause
        prefixes.setdefault(field, set()).add(match[2])
    assert clauses[5] == f"(not ((#available - '|{index}|') = #available))"
    recipe_examples[row["$recipe_name"]] = row["$recipe_icon"]
    duration = row["$recipe_duration"]
    if duration:
        assert re.fullmatch(r"\d+:[0-5]\d", duration)
        start = len("Recipes: ") + 5 * index
        binding, = row["$duration_bindings"]
        assert binding["source_property_name"] == f"(('%.{start + 5}s' * #available) - ('%.{start}s' * #available))"
        assert binding["target_property_name"] == "#duration"
    else:
        assert row["$duration_bindings"] == []
    duration_examples[row["$recipe_name"]] = duration
for field_prefixes in prefixes.values():
    assert all(not name.startswith(other) for name in field_prefixes for other in field_prefixes - {name})
assert recipe_examples["Potion of\nSwiftness"] == "textures/items/potion_bottle_moveSpeed"
assert recipe_examples["Splash Potion of\nInvisibility"] == "textures/items/potion_bottle_splash_invisibility"
assert recipe_examples["Splash Potion of\nStrength"] == "textures/items/potion_bottle_splash_damageBoost"
assert duration_examples["Potion of\nSwiftness (Extended)"] == "8:00"
assert duration_examples["Splash Potion of\nSlowness IV"] == "0:20"
assert duration_examples["Splash Potion of\nHarming II"] == ""
for level in range(21):
    assert (RP / f"textures/ui/jagsby_alchemy/fuel_{level}.png").is_file()

router = json.loads((UI / "server_form.json").read_text())
assert set(router) == {"namespace", "custom_form@common_dialogs.main_panel_no_buttons"}
assert router["namespace"] == "server_form"
vanilla = router["custom_form@common_dialogs.main_panel_no_buttons"]
assert vanilla["controls"] == [{"alchemy_route@jagsby_alchemy.vanilla_router": {}}]
globals_ui = json.loads((UI / "_global_variables.json").read_text())
assert globals_ui == {"$msfm_external_modal_form": "jagsby_alchemy.minescape_router"}
minescape = screen["minescape_router@jagsby_alchemy.router"]
assert minescape["$default_renderer|default"] == "jagsby_alchemy.stock_modal"
assert minescape["$msfm_external_long_form|default"] == ""
assert minescape["variables"] == [{
    "requires": "($msfm_external_long_form = 'jagsby_frontier.jf_router')",
    "$default_renderer": "jagsby_frontier.jf_modal_router",
}]
assert screen["vanilla_router@jagsby_alchemy.router"]["$default_renderer"] == "jagsby_alchemy.stock_modal"
assert screen["stock_modal@common_dialogs.main_panel_no_buttons"]["$child_control"] == "server_form.custom_form_panel"

script = (ROOT / "Jagsbys_Cauldron_BP/scripts/modules/alchemy.js").read_text()
title = re.search(r'const FORM_TITLE = "([^"]+)";', script)[1]
assert script.count("new ModalFormData()") == 1
assert 'title(FORM_TITLE)' in script

def assert_route(bindings, expression):
    assert bindings[0] == {"binding_name": "#title_text", "binding_type": "none"}
    assert {binding["target_property_name"] for binding in bindings[1:]} == {"#visible", "#enabled"}
    assert all(binding["source_property_name"] == expression for binding in bindings[1:])

custom_routes = {name: control for entry in screen["router"]["controls"] for name, control in entry.items()}
is_alchemy = f"(#title_text = '{title}')"
assert_route(custom_routes["alchemy@jagsby_alchemy.main"]["bindings"], is_alchemy)
assert_route(custom_routes["stock@$default_renderer"]["bindings"], f"(not {is_alchemy})")
print("PASS: native selection factory, modal routing, upgrade layout, preview bindings and fuel meter assets.")
