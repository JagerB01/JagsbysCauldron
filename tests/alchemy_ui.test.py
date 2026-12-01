"""Keep the custom inventory selectors aligned with action-form button indices."""
import json
from pathlib import Path

RP = Path(__file__).resolve().parents[1] / "Jagsbys_Cauldron_RP"
UI = RP / "ui"
definitions = json.loads((UI / "_ui_defs.json").read_text())["ui_defs"]
assert "ui/jagsby_alchemy.json" in definitions
assert "ui/jagsby_alchemy_router.json" in definitions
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

router = json.loads((UI / "jagsby_alchemy_router.json").read_text())
assert router["namespace"] == "server_form"
for root, renderer, modal, fallback in (
    ("main_screen_content", "vanilla_router", "custom_form", "long_form"),
    ("msfm_main_screen_content", "minescape_router", "msfm_optional_modal", "msfm_shared_router"),
):
    remove, insert = router[root]["modifications"]
    assert remove == {
        "array_name": "controls", "operation": "remove", "where": {"control_name": "server_form_factory"},
    }
    assert insert["value"][0]["server_form_factory"]["control_ids"] == {
        "long_form": f"@jagsby_alchemy.{renderer}", "custom_form": f"@server_form.{modal}",
    }
    assert screen[f"{renderer}@jagsby_alchemy.router"]["$fallback"] == f"server_form.{fallback}"
print("PASS: dedicated alchemy form routing, slot indices, upgrade position and all fuel meter states.")
