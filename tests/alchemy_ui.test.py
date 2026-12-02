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
assert main["result"]["offset"][1] < main["brew"]["offset"][1]
assert main["brew"]["controls"][0]["click@common.button"]["$pressed_button_name"] == "button.submit_custom_form"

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
assert [next(iter(control.values()))["collection_index"] for control in selection["controls"]] == list(range(5))
assert screen["selection_value"]["bindings"][1]["binding_name"] == "#dropdown_option_text"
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
