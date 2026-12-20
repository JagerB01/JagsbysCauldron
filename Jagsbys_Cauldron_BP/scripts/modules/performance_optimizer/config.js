import{world}from'@minecraft/server';
import*as Burst from'./dsl.js';
const time=secs=>secs*20;

// === MOB DESPAWN ===
export let Mob_Despawn={
	__proto__:null,
	Active: false, // Enable/disable mob despawning
	Distance: 128, // Blocks from nearest player (default: 128)
	Despawn_Baby: true,
	Min_Age: time(200), // Minimum time a mob must be alive before getting allowed to despawn
// Farm animal settings
// Min crowd count to be considered in a farm
	Min_Crowd_Count: 3,
// Max distance animals can have to be still considered crowded
	Max_Crowd_Dist: 5,
// Mobs with HP higher than this wont despawn
	HP_Despawn_Threshold: 130 // 65 hearts (130 ÷ 2)
};
// === GENERAL SETTINGS ===
export let General={
	__proto__:null,
// how long it takes for projectiles to despawn
	Projectile_Despawn_Time: time(600),
	Despawn_Tridents: false
};

export let Farm_Animals=Object.create(null);
[/* === FARM ANIMALS LIST ===
Entities in this list will NOT despawn if crowded
(crammed into small spaces) Remove all entries
inorder to despawn farms also*/
	"minecraft:sheep",
	"minecraft:cow",
	"minecraft:pig",
	"minecraft:horse",
	"minecraft:chicken",
	"minecraft:mooshroom"
].forEach(x=>Farm_Animals[x]=1);
//=== ITEM CLEANUP ===
export let Item_Cleanup={
	__proto__:null,
	Clump: true,	// Merge nearby items together
	Clump_Distance: 9 // Blocks (recommended: 6-16)
};
export let Protected_Entities=Object.create(null);
[
/*=== PROTECTED ENTITIES LIST ===
Entities in this list will NEVER despawn.
Add custom mob IDs to protect them.
Format: *"namespace:mob_id",*
Vanilla Entities*/
	"minecraft:wither",
	"minecraft:ender_dragon",
	"minecraft:elder_guardian",
	"minecraft:warden",
	"minecraft:villager_v2",
	"minecraft:iron_golem",
	"minecraft:player",
	"minecraft:ender_crystal",
	"minecraft:armor_stand",
	"minecraft:boat",
	"minecraft:chest_minecart",
	"minecraft:hopper_minecart",
	"minecraft:tnt_minecart",
	"minecraft:command_block_minecart",
	"minecraft:bee",
	"minecraft:copper_golem",
	"minecraft:leash_knot",
	"minecraft:fishing_hook",
	"minecraft:cushion",
// ADD HERE =====


// ===== Boss mobs from addons
	"dk:stinky_medical",
	"dk:outcast",
	"mc:fire_dragon",
	"mc:griffin_skull",
	"mc:goblin_skull",
	"mc:giant_skull",
	"mc:centaur_skull",
	"mc:fire_dragon_skull1",
	"mc:fire_dragon_skull2",
	"mc:fire_dragon_skull3",
	"mc:fire_dragon_skull4",
	"mc:fire_dragon_skull5",
	"better_on_bedrock:inferno_shield",
	"better_on_bedrock:inferno_shield_boss",
	"better_on_bedrock:inferno_shield_poggy",
	"fc:nekros_colossus",
	"jerrys_colonies:supply_chest_entity",
	"jerrys_colonies:spectator",
	"jerrys_colonies:mega_golem",
	"jerrys_colonies:large_boat",
	"jerrys_colonies:knight",
	"jerrys_colonies:cosmetic_flag_entity",
	"jerrys_colonies:colony_flag_entity",
	"jerrys_colonies:citizen",
	"jerrys_colonies:arena_display",
	"jerrys_colonies:arena_king",
	"lv_mo:the_void",
	"lv_mo:magma_king",
	"lv_mo:sea_sentry",
	"lv_mo:skulkosaurus",
	"better_on_bedrock:player_corpse",
	"better_on_bedrock:willager",
	"better_on_bedrock:flender",
	"better_on_bedrock:enchantaegis",
	"better_on_bedrock:withered_samurai",
	"better_on_bedrock:seeker",
	"better_on_bedrock:soot_collector",
	"better_on_bedrock:lonely_wizard",
	"dk:gargoyle",
	"dk:sentinel",
	"dk:sentinel_soldier",
	"dk:mercenary",
	"dk:plague",
	"dk:unbound_elemental",
	"dk:elemental_knight",
	"dk:unboned",
	"dk:flagon_mysthic",
	"mc:ice_dragon",
	"mc:fireball_dragon",
	"mc:blue_ice_dragon_egg",
	"mc:red_fire_dragon_egg",
	"mc:tamed_fireball_dragon",
	"mc:tamed_iceball_dragon",
	"mc:ogre",
	"mc:rock_golem",
	"mc:minotaur",
	"mc:leshy",
	"mc:cerbero",
	"mc:medusa",
	"mc:chiron",
	"mc:cyclop",
	"fc:fc_fire_drake",
	"fc:orc_ringleader",
	"wypnt_mss:queen_spider",
	"dungeons:redstone_monstrosity",
	"dungeons:redstone_monstrosity_resting",
	"dungeons:endersent",
	"dungeons:wretched_wraith",
	"dungeons:diamond_chest",
	"dungeons:squall_golem_resting",
	"dungeons:squall_golem",
	"dungeons:binding_eye_resting",
	"dungeons:binding_eye",
	"dungeons:blight_eye_resting",
	"dungeons:blight_eye",
	"dungeons:ravenous_eye_resting",
	"dungeons:ravenous_eye",
	"dungeons:reaping_eye_resting",
	"dungeons:reaping_eye",
	"dungeons:savage_eye_resting",
	"dungeons:savage_eye",
	"dungeons:spiked_eye_resting",
	"dungeons:spiked_eye",
	"dungeons:corrupted_cauldron",
	"dungeons:corrupted_cauldron_resting",
	"dungeons:jungle_abomination_resting",
	"dungeons:jungle_abomination",
	"dungeons:ancient_guardian",
	"dungeons:ancient_guardian_resting",
	"dungeons:vengeful_heart_of_ender",
	"dungeons:vengeful_heart_of_ender_resting",
	"dungeons:nameless_one_resting",
	"dungeons:nameless_one",
	"kubo_rpg:omni_guard",
	"kubo_rpg:omni_healer",
	"kubo_rpg:omni_rogue",
	"kubo_rpg:torchflower_pot",
	"kubo_rpg:archer_workbench",
	"kubo_rpg:guardian_sword_rack",
	"kubo_rpg:big_furnace",
	"kubo_rpg:big_anvil",
	"kubo_rpg:iron_training_dummy",
	"kubo_rpg:flower_rack",
	"kubo_rpg:potion_table",
	"kubo_rpg:big_cauldron",
	"kubo_rpg:floating_books",
	"kubo_rpg:table_with_papers",
	"kubo_rpg:ancient_chest",
	"kubo_rpg:log_and_daggers",
	"kubo_rpg:hourglass",
	"kubo_rpg:dagger_rack",
	"kubo_rpg:dusty_carpet",
	"kubo_rpg:warrior_training_dummy",
	"kubo_rpg:warrior_sword_rack",
	"kubo_rpg:armor_rack",
	"kubo_rpg:warrior_workbench",
	"kubo_rpg:warrior_chest",
	"kubo_rpg:archery_target",
	"kubo_rpg:arrow_pegboard",
	"kubo_rpg:archer_statue",
	"ntk:shulkore",
	"ntk:rat_curserer",
	"ntk:elder_golem",
	"ntk:brute_zombie",
	"ntk:piglin_chief",
	"low:netherboss",
	"legacy:villager_guard",
	"legacy:swordman_villager",
	"legacy:archer_villager",
	"legacy:crossbow_villager",
	"legacy:hunter_villager",
	"legacy:archer_cavalry_villager",
	"legacy:healer_villager",
	"legacy:the_lord_illager",
	"legacy:iron_minion",
	"legacy:iron_minion_diamond",
	"legacy:iron_minion_gold",
	"legacy:iron_minion_upgraded",
	"rt:cursed_land",
	"edx:abomination",
	"edx:abomination2",
	"edx:wither",
	"edx:true_wither",
	"edx:training_dummy",
	"edx:player_soul",
	"edx:runic_wave_manager",
	"edx:blazeblade_arena_manager",
	"edx:blazeblade",
	"edx:blazeblade2",
	"edx:soul_blazeblade",
	"edx:soul_blazeblade2",
	"edx:shulker_king",
	"edx:vender",
	"edx:copper_golem",
	"edx:artifact_trader",
	"decayed:endertown_human",
	"decayed:wither_storm",
	"decayed:tentacle_grab",
	"decayed:unreal",
	"decayed:powered_beacon",
	"decayed:primed_formidibomb",
	"decayed:storm_head",
	"decayed:skybox",
	"decayed:direction_helper",
	"decayed:flesh_deposit",
	"decayed:cluster",
	"decayed:command_block_visuals",
	"decayed:commanded_wither",
	"decayed:tall_armor_stand",
	"oct_drag:elda",
	"oct_drag:ember_sage",
	"oct_drag:tephra",
	"oct_drag:fisherman_marlin",
	"oct_drag:fenric",
	"oct_drag:elderroot", 
	"oct_drag:arcane_scholar", 
	"oct_drag:summoner_of_tromos",
	"oct_drag:disciple_of_tromos",
	"oct_drag:frostborn",
	"oct_drag:frostborn_brute",
	"oct_drag:frostborn_mage",
	"oct_drag:frostborn_rider",
	"oct_drag:frostborn_trial",
	"oct_drag:treant_protector", 
	"oct_drag:seedling", 
	"oct_drag:seedling_villager",
	"shapescape_dra:dragon_hunter_spear",
	"shapescape_dra:dragon_hunter_sword",
	"shapescape_dra:cave_dragon_egg",
	"shapescape_dra:crystal_dragon_egg",
	"shapescape_dra:fae_dragon_egg",
	"shapescape_dra:fire_dragon_egg",
	"shapescape_dra:ice_dragon_egg",
	"shapescape_dra:poison_dragon_egg",
	"shapescape_dra:thunder_dragon_egg"
].forEach(x=>Protected_Entities[x]=1);

// load saved values at startup
export function loadSettings(){
function load(k,t){
	const r=world.getDynamicProperty("jagsbys_cauldron:bpo_"+k);
	if(typeof r!=='string'||!r)return;
	try{
		Object.assign(t,Burst.parse(r));
	}catch{}
}
load('mob_despawn',Mob_Despawn);
load('general',General);
load('item_cleanup',Item_Cleanup);
// Migrate older configurations once; users may explicitly opt in afterward.
if (world.getDynamicProperty('jagsbys_cauldron:bpo_safe_cleanup_revision') !== 1) {
  Mob_Despawn.Active = false;
  world.setDynamicProperty('jagsbys_cauldron:bpo_mob_despawn', Burst.string(Mob_Despawn));
  world.setDynamicProperty('jagsbys_cauldron:bpo_safe_cleanup_revision', 1);
}
delete General.Falling_Block_Timeout;
delete Item_Cleanup.Despawn_Time;
{
	const r=world.getDynamicProperty('jagsbys_cauldron:bpo_pe');
	if(typeof r==='string'&&r.trim()){
		for(const k in Protected_Entities)delete Protected_Entities[k];
		for(const id of Burst.parse(r))Protected_Entities[id]=1;
	}
}
{
	const r=world.getDynamicProperty('jagsbys_cauldron:bpo_fa');
	if(typeof r==='string'&&r.trim()){
		for(const k in Farm_Animals)delete Farm_Animals[k];
		for(const id of Burst.parse(r))
			Farm_Animals[id]=1;
	}
}

}
