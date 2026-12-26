# Jagsby's Cauldron

Minecraft Bedrock add-on combining Croft (Apiary Cap and Hen House),
Mob Far Scaling, Conquest & Commerce, Jagsby's Alchemy and Performance Optimizer.

[Download v0.0.60 (.mcaddon)](https://github.com/JagerB01/JagsbysCauldron/blob/download/cauldron-v0.0.60/downloads/Jagsbys_Cauldron_v0.0.60.mcaddon)

The `downloads` directory contains the installable add-on and SHA-256 checksum.
Source for both packs is included, so the add-on can be rebuilt independently.

## Logo

`textures/ui/title.png` in the resource pack is the Jagsby's Cauldron logo. Minecraft
shows it on the loading screen, and in the pause menu when Bedrock Reimagined's
pause layout is active. Full-size art is in `art/jagsbys_cauldron_title.png`.
`ui/ui_art_assets_common.json` enlarges its slot on the loading screens to 30% of
the screen height, ending above the loading box.
Any resource pack above Cauldron with its own `title.png` replaces it.

## Jagsby's Alchemy

Craft the Alchemy Table at a crafting table using one copper ingot, one gold
ingot, one brewing stand, and one glass bottle in any order. Its recipe is
always unlocked, and the table faces you when placed. The table is also
available in the Creative Construction tab.

Interact with the table to open its brewing screen. The top row has Base,
Reagent, Gunpowder and Reversal. Upgrade sits beneath Gunpowder. Click any slot
to open its dropdown on the workbench and choose an ingredient you own. Your
choices stay on the workbench, and the workbench returns after a brew with the
ingredients you still have selected. Select the first dropdown entry to clear
a slot. Choose Nether Wart for the base. Gunpowder
makes the potion splash. Choose glowstone
dust for potency or redstone for duration. Fermented spider eye reverses
supported effects before the upgrade is applied.

The output slot previews a batch of three matching potions and the listed effect
duration when there are enough ingredients, fuel and inventory space. Instant
effects leave the duration line blank. Brew delivers all three potions instantly
for one set of ingredients and one fuel charge, and plays the vanilla brewing
sound. Sneak-use an empty table with blaze powder to charge it
for 20 brews. Brew can also charge an empty table from your inventory. Sneak
with a block to place it against the table.

Each completed brew reports the batch to MineScape for Alchemy XP when its
Cauldron bridge is installed.

With MineScape and Frontier active, put Cauldron above Frontier in the
**Resource Packs** stack. This lets Cauldron route the Alchemy Table through
MineScape and forward Frontier's dialog forms to Frontier's renderer.

The [Blockbench project](art/alchemy_table.bbmodel) and
[render](art/alchemy_table_preview.png) are included.

### Potion Pouch

At a crafting table, place an empty glass bottle above a bundle in the center
and fill the seven other slots with leather. The recipe makes a brown Potion
Pouch. When the pouch is empty, its menu also lets you choose white or black.

Sneak-use an empty pouch to choose a potion from your inventory. It loads up
to 16 doses. Sneak-use a loaded pouch to refill it with the same potion,
including the same potency, duration and delivery type. Use it normally to
spend one dose. Drinkable potions take effect immediately. Splash and lingering
potions are thrown. The pouch becomes empty again after the last dose.

## Installation and module settings

Import the `.mcaddon` in Minecraft Bedrock and enable both included packs in a
copied world first. The manifests require engine version 1.26.40 or newer and
Script API server 2.9.0 / server-ui 2.1.0.

With Bedrock Reimagined 1.1.46 or newer, operators find the module switches in
Jagsby's Brewbook under Settings. Without it, use `/give @s jagsby:cauldron`; the
item has no recipe and is not in the creative menu. Only operators can change toggles;
changes apply on world restart. Existing Apiary settings migrate to Croft.
Craft a Hen House at a crafting table. Fill the top row with wood planks, put
an egg between two planks in the middle row, and fill the bottom row with
wooden slabs. Wood types can be mixed. The recipe is always unlocked.

Hen Houses use the medieval coop model when placed, and the inventory icon
matches. Each coop occupies one block and faces whoever places it. In older
worlds, each half of a saved two-block coop now behaves as its own Hen House.
With Croft enabled,
the nearest Hen House with room collects chicken eggs laid within 16 blocks of
its center. It holds up to 64 eggs in total, including regular, brown, and blue
eggs. Interact with the coop to move eggs into your inventory, or break it to drop
its contents. The coop does not change how often chickens lay eggs.

For other add-ons, Croft attempts to collect freshly spawned duck and turkey egg
items near a matching bird when the item and bird identifiers identify the species.
The external pack must spawn a loose egg item for this check to work.

The Conquest & Commerce switch controls scripted haggling only. Its data-driven
trades, entities (including vanilla replacements), recipes, world generation,
and resource/UI changes remain loaded when the script switch is disabled.
See [integration notes](docs/conquest_commerce/README.md).

With Jagsby's Frontier installed, keep Cauldron above Frontier in the behavior
pack load order. Cauldron's villager definition answers Frontier's survey requests
with the villager's current trade tier. The hook uses Frontier's survey events
and properties and works independently of the haggling toggle. Cauldron can
also run standalone and has no Frontier pack dependency.

Use a vanilla lead on a Frontier town or provincial guard, or lead a mounted
patrol by its horse. The Cauldron behavior pack includes guard definitions
from Frontier 0.0.168 with the same lead distances as Cauldron's villagers.
Frontier still enforces town patrol boundaries. If Frontier changes these
entity definitions in a future release, refresh Cauldron's overrides.

Mob Far Scaling retains Cauldron's 400-block default per scaling level.
Pack identifiers retain the original Cauldron UUIDs; do not activate
standalone copies of the integrated add-ons alongside Cauldron.

## Alterrealm expeditions (v0.0.54)

With Myths & Magic 1.0.24, enabled Mob Far Scaling answers a matching
`mm:exp_probe` immediately by copying the positive serial to `mfs` on
`mm_expedition`. Myths & Magic controls the other scores and cleanup.

When processing an eligible enemy in `mm:alterrealm`, MFS reads the live
bounds and difficulty. Both boundary blocks count. Level zero keeps the
enemy unboosted. Existing tags prevent repeat scaling on reload. XP and ore
still use the original geographical level, even if the enemy moves.
Without a valid live region, geographic scaling works as usual.

For in-game verification, use a test Realm with two players. Check entry
before activation, spawn and reload enemies at both corners and just outside,
compare Gravity Well damage with effective maximum health, and check boss
resistance and drops. End the run, repeat at another difficulty, then
verify ordinary scaling without Myths & Magic.

## Mob Far Scaling eligibility

Passive-animal scaling is off by default, including in migrated existing worlds.
Hostiles and combat-capable neutral mobs/defenders remain eligible: iron and snow
golems, wolves (including tamed wolves), polar bears, bees, endermen, piglins,
zombified piglins, llamas, trader llamas, pandas, dolphins, pufferfish and axolotls.
Villagers, wandering traders, allays and copper golems are excluded by default.
By default bosses, the Revoid and the Ender Dragon do not scale with distance;
turn that back on with `/mobfarscaling:boss enable`. Existing scaling effects are not removed.
Buffs are applied once on spawn or load and marked with persistent entity tags.
The original scaling level and boss resistance are stored on each newly scaled
mob so they survive unloading and a world restart. A filtered fallback runs
every 100 ticks for occupied dimensions to catch missed events and unscaled
mobs that enter a scaling zone. The fallback queries one dimension at a time,
and scaling work is limited to 64 candidates per tick. A mob that walks into
a scaling zone can take until the next fallback pass to receive its buffs.

Frontier town and provincial guards get the usual Health Boost and Strength
effects when creature scaling is enabled. They keep their normal movement
speed and use Frontier's usual death rewards.

Operators can explicitly opt passive animals back in with
`/mobfarscaling:animal enable`. `/mobfarscaling:creature disable` disables the
neutral/defender group; monster-family mobs also follow the monster switch.
Existing custom lists remain available as operator overrides. The one-time
migration preserves other settings and subsequent explicit animal opt-ins.

## Vibrant Visuals

The resource pack declares the `pbr` capability and retains Conquest & Commerce's
existing villager/zombie-villager MERS texture sets. Other textures use the game's
default material behavior. On supported hardware, enable **Settings → Video →
Graphics Mode → Vibrant Visuals**. Standard graphics modes remain usable.
This enables compatibility; it does not add a custom lighting preset or a full
PBR material overhaul. In-game rendering still needs verification.

Both pack icons and the Cauldron item use the supplied `Jagsbys_Cauldron.png`
artwork, resized to 256 × 256 with transparency, replacing the old images.

## Build and validation

With Python 3 and Node.js installed, run from this checkout:

```sh
python3 tools/package.py
```

This validates JSON/JSONC, JavaScript syntax, relative imports, pack linkage,
upstream Conquest & Commerce content parity, and mocked settings/haggling tests,
then builds a reproducible archive and checksum.
These checks passed for this rebuild. Minecraft runtime behaviour, world-data
migration, trade UI and world generation still require in-game validation.

Diplomacy has been removed, including the Realm Sigil and its recipe. Existing
worlds ignore the old Diplomacy module setting; the remaining settings keep their
values. Previously saved realm data is left unused. Back up existing worlds before
updating, since Realm Sigil items no longer have a pack definition.

## Credits and provenance

Rebuilt from the user-provided Jagsby's Cauldron v0.0.12 DIAGNOSTIC and Conquest
& Commerce v1.1.0 uploads to restore the previously prepared v0.0.14 integration.
Conquest & Commerce is now synced to the supplied v1.1.1 SoundFix / Performance
update (behavior pack 1.1.3, resource pack 1.1.2).
This is a fresh rebuild, not a byte-for-byte recovery of the lost artifact.
Conquest & Commerce: Kaleo5. Mob Far Scaling: IsraOrbit. Original content and
identifiers are preserved except for documented module wiring and shared registries.
