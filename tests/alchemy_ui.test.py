"""Check the server-form entry point and alchemy's fixed action indices."""
import json
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parents[1]
RP = ROOT / "Jagsbys_Cauldron_RP"
UI = RP / "ui"
definitions = json.loads((UI / "_ui_defs.json").read_text())["ui_defs"]
assert definitions == ["ui/jagsby_alchemy.json"]
screen = json.loads((UI / "jagsby_alchemy.json").read_text())
main = {key.split("@")[0]: value for control in screen["main"]["controls"] for key, value in control.items()}
slots = ("base", "reagent", "gunpowder", "reversal", "upgrade", "result", "fuel", "refuel", "brew", "close")
for index, name in enumerate(slots):
    assert main[name].get("$slot_index", main[name].get("collection_index")) == index
assert len({main[name]["offset"][1] for name in slots[:4]}) == 1
assert main["gunpowder"]["offset"][0] == main["upgrade"]["offset"][0]
assert main["gunpowder"]["offset"][1] < main["upgrade"]["offset"][1]
assert main["reversal"]["offset"][0] < main["result"]["offset"][0]
assert main["result"]["offset"][1] < main["brew"]["offset"][1]
for level in range(21):
    assert (RP / f"textures/ui/jagsby_alchemy/fuel_{level}.png").is_file()

router = json.loads((UI / "server_form.json").read_text())
assert router["namespace"] == "server_form"
script = (ROOT / "Jagsbys_Cauldron_BP/scripts/modules/alchemy.js").read_text()
title = re.search(r'const FORM_TITLE = "([^"]+)";', script)[1]
prefix = title.rsplit("/", 1)[0] + "/"
assert prefix.startswith("JF_CHARTER|")
assert script.count("new ActionFormData()") == 1
assert 'title(FORM_TITLE)' in script

dropdown_templates = {
    "short_dropdown": screen["short_dropdown@common.dropdown_no_scrollpanel"],
    "reagent_dropdown": screen["reagent_dropdown@common.dropdown"],
}
ingredient = screen["ingredient_slot"]
assert {"dropdown@$dropdown_template": {}} in ingredient["controls"]
assert ingredient["$dropdown_template|default"] == "jagsby_alchemy.short_dropdown"
for dropdown in dropdown_templates.values():
    assert dropdown["$dropdown_area"] == "alchemy"
    assert dropdown["$dropdown_toggle"] == "jagsby_alchemy.slot_dropdown_toggle"
assert len({main[name]["$dropdown_name"] for name in slots[:5]}) == 5
assert main["reagent"]["$dropdown_template"] == "jagsby_alchemy.reagent_dropdown"
choice_indices = []
for slot in slots[:5]:
    if slot == "reagent":
        choice_indices.extend(next(iter(c.values()))["$choice_index"] for c in screen["reagent_choices"]["controls"])
    else:
        entry = main[slot]
        choice_indices.extend((entry["$first_choice"], entry["$second_choice"]))
        if entry.get("$has_third_choice"):
            choice_indices.append(entry["$third_choice"])
assert choice_indices == list(range(10, 31))
assert screen["choice_row"]["collection_index"] == "$choice_index"
assert (RP / "textures/ui/jagsby_alchemy/dropdown_chevron.png").is_file()

def assert_route(bindings, expression):
    assert bindings[0] == {"binding_name": "#title_text", "binding_type": "none"}
    assert {b["target_property_name"] for b in bindings[1:]} == {"#visible", "#enabled"}
    assert all(b["source_property_name"] == expression for b in bindings[1:])

for root, stock_renderer in (
    ("main_screen_content", "long_form"),
    ("msfm_main_screen_content", "msfm_shared_router"),
):
    (insert,) = router[root]["modifications"]
    assert insert["array_name"] == "controls" and insert["operation"] == "insert_back"
    assert insert["value"] == [{
        "jagsby_alchemy_factory": {
            "type": "panel",
            "factory": {
                "name": "server_form_factory",
                "control_ids": {"long_form": "@jagsby_alchemy.router"},
            },
        }
    }]
    (gate,) = router[stock_renderer]["modifications"]
    assert gate["array_name"] == "bindings" and gate["operation"] == "insert_back"
    assert_route(gate["value"], f"((#title_text - '{prefix}') = #title_text)")

custom_routes = {name: control for entry in screen["router"]["controls"] for name, control in entry.items()}
assert set(custom_routes) == {"alchemy@jagsby_alchemy.main"}
assert_route(custom_routes["alchemy@jagsby_alchemy.main"]["bindings"], f"(#title_text = '{title}')")
print("PASS: workbench dropdown controls and indices, form routing, layout and fuel meter states.")
