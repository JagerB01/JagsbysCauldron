import { world, system } from "@minecraft/server";
import { ActionFormData, ModalFormData } from "@minecraft/server-ui";
import { getModuleSettings, saveModuleSettings, settingsRequireRestart } from "./module_controller.js";

// Bedrock Reimagined's Brewbook opens this menu from its settings. The item stays for old copies and /give.
const ITEM_ID = "jagsby:cauldron";
const OPEN_EVENT = "jagsby:open_cauldron";
const READY_EVENT = "jagsby:cauldron_ready";
const lastOpenTick = new Map();

function tryOpenFromCauldron(player, itemStack) {
  if (!player || !itemStack || itemStack.typeId !== ITEM_ID) return;

  const now = system.currentTick;
  const last = lastOpenTick.get(player.name) ?? -100;
  if (now - last < 4) return;
  lastOpenTick.set(player.name, now);

  system.run(() => {
    showMenu(player).catch((e) => {
      player.sendMessage(`§c[Jagsby's Cauldron] Could not open the settings menu: ${String(e)}`);
    });
  });
}

async function showMenu(player) {
  const settings = getModuleSettings();
  const op = player.isOp();
  const names = { croft: 'Croft', mfs: 'Mob Far Scaling', conquest_commerce: 'Conquest & Commerce (scripts)', alchemy: "Jagsby's Alchemy", performance_optimizer: "Performance Optimizer (scripts)" };
  const status = Object.entries(settings)
    .map(([key, value]) => `${value ? '§aEnabled' : '§cDisabled'}§r  §f${names[key] ?? key}§r`)
    .join('\n');

  const form = new ActionFormData()
    .title("§aJagsby's Cauldron§r")
    .body(`§fToggle which bundled modules should load the next time the world starts.

${status}

§7Conquest & Commerce: the toggle pauses scripted haggling only. Trades, entities, recipes, world generation and resources stay loaded.\nPerformance Optimizer: toggle controls server scripts; animation and particle resource overrides remain loaded.§r${settingsRequireRestart() ? '\n\n§eRestart the world to apply changes.§r' : ''}`)
    .button('Close');

  if (op) form.button('Configure Modules');
  else form.button('Administrator settings only');

  const result = await form.show(player);
  if (result.canceled || result.selection === 0) return result;
  if (op) await showSettings(player);
  return result;
}

async function showSettings(player) {
  if (!player.isOp()) return;
  const s = getModuleSettings();
  const form = new ModalFormData()
    .title("Jagsby's Cauldron Modules")
    .toggle('Croft', { defaultValue: s.croft })
    .toggle('Mob Far Scaling', { defaultValue: s.mfs })
    .toggle('Conquest & Commerce (scripted haggling)', { defaultValue: s.conquest_commerce })
    .toggle("Jagsby's Alchemy", { defaultValue: s.alchemy })
    .toggle("Performance Optimizer (scripts)", { defaultValue: s.performance_optimizer })
    .submitButton('Save for next world load');

  const res = await form.show(player);
  if (res.canceled || !res.formValues || !player.isOp()) return;

  saveModuleSettings({
    croft: res.formValues[0] === true,
    mfs: res.formValues[1] === true,
    conquest_commerce: res.formValues[2] === true,
    alchemy: res.formValues[3] === true,
    performance_optimizer: res.formValues[4] === true
  });

  player.sendMessage("§a[Jagsby\'s Cauldron] Module settings saved. Restart the world to apply changes.");
}

world.afterEvents.itemUse.subscribe((event) => {
  tryOpenFromCauldron(event.source, event.itemStack);
});

world.afterEvents.playerInteractWithBlock.subscribe((event) => {
  if (!event.isFirstEvent) return;
  tryOpenFromCauldron(event.player, event.beforeItemStack ?? event.itemStack);
});

world.afterEvents.playerInteractWithEntity.subscribe((event) => {
  tryOpenFromCauldron(event.player, event.beforeItemStack ?? event.itemStack);
});

// The Brewbook's own form may still be closing, so a busy player is asked again for a moment.
async function showWhenFree(player, tries = 20) {
  while (player.isValid && player.isOp()) {
    const result = await showMenu(player);
    if (result?.cancelationReason !== "UserBusy" || --tries <= 0) return;
    await system.waitTicks(5);
  }
}

system.afterEvents.scriptEventReceive.subscribe(({ id, message }) => {
  if (id !== OPEN_EVENT) return;
  const player = world.getAllPlayers().find((p) => p.id === message);
  if (player) showWhenFree(player).catch((e) => console.warn(`[Jagsby's Cauldron] ${e}`));
}, { namespaces: ["jagsby"] });

world.afterEvents.worldLoad.subscribe(() => {
  system.runTimeout(() => system.sendScriptEvent(READY_EVENT, ""), 40);
});
