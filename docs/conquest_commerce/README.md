# Conquest & Commerce integration

Source: user-supplied `Conquest_Commerce_v1.1.1_SoundFix_Performance_v1.1.3.mcaddon`
by Kaleo5. The upload identifies its behavior pack as 1.1.3 and resource pack as
1.1.2, while its display names say v1.1.1. `upstream_inventory.json` records the
upload SHA-256, exact content hashes, and shared registry/translation entries.

Conquest & Commerce gameplay definitions, textures, models, UI, audio assets,
recipes, loot, trades and world generation match this upload apart from the
documented integration and compatibility changes. This includes
animal sound-variant properties and cartographer exploration-map functions.
The sound fix removes the old bulk vanilla sound overrides: only upstream's
`sparkler.use` and Croft's `apiary.honey_collect` remain in sound definitions.
Shared texture and translation registries retain Cauldron/Croft entries alongside
unchanged Conquest & Commerce entries. Cauldron pack manifests, icons, UUIDs and
current Script API dependencies remain in use. Spreadsheet lock files are excluded.

Cauldron omits the upstream vanilla horse client definition and the five
bundled copies of stock horse models and render controllers. Bedrock can use
the current built-in horse visuals or the active horse resource pack, such as
Actions & Stuff. Horse armor trades still use the vanilla item identifiers.

`original_scripts` retains the upload's scripts byte-for-byte for comparison.
Only `mta/haggle.js` is imported by upstream's entry point; `fletch.js` remains
inactive here too. The obsolete reference `haggletest.js` has been removed.
The active haggling implementation retains upstream's 20-tick interval,
4-block player search, 1.5-block pickup radius, and employed-adult filtering.
It also skips dropped-item queries when no eligible villager is nearby.

The runtime adapter integrates with Cauldron and the current Script API:
- Explicit initialization from the world-load coordinator.
- A module-switch guard on the interval.
- `dimension.getPlayers()` for dimension-scoped players.
- Presence-based baby-component checks and `isValid` property guards.

Haggling uses Bedrock's normal transformation event to carry the villager's age
and profession into the temporary entity. The first transformation adds the
trade-refresh component group to start the return transformation. Both steps
retain the trade level. The temporary entity is persistent, and the return
transformation applies fire resistance.

The administrator-only conquest_commerce switch controls scripted haggling.
Settings apply on world restart; old worlds default this module to enabled.
Data-driven entities (including vanilla overrides), trades, recipes, loot,
world generation and resource/UI changes remain loaded while disabled.
A script toggle cannot unload those definitions.

Cauldron's villager exposes the `jagsby_frontier:request` and
`jagsby_frontier:reset` events and reports `ready` and `raw_rank` properties in
the same namespace. The behavior animation controller responds on demand using
Bedrock's trade-tier queries. It returns tiers 0–4 for ranked villagers and
leaves the result unset when no trade tier is available. There is no Frontier
UUID or version dependency. Frontier builds using this survey protocol can read
the result with Cauldron above Frontier in the behavior pack order.

`python3 tools/package.py` runs source-content parity checks, JSON/JSONC and
JavaScript validation, mocked settings/haggling/performance tests, and builds
the archive. These checks do not establish Minecraft runtime compatibility.
In a copied world, test content logs, animal audio, music, adult employed-villager
haggling, cartographer maps, trades, fishing, wild crops in new chunks, resource
and trade UI, and existing modules. Disable haggling as an operator, restart,
and verify dropped emeralds no longer trigger scripted conversion.
