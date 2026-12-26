import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

const source = fs.readFileSync(new URL("../Jagsbys_Cauldron_BP/scripts/modules/mob_far_scaling.js", import.meta.url), "utf8");
const configKey = "mobfarscaling_global_config";
const levelKey = "jagsby_cauldron:mfs_level";
const resistanceKey = "jagsby_cauldron:mfs_boss_resistance";
const scaled = "mobfarscaling_scaled";
const bossScaled = "mobfarscaling_boss_scaled";
const dragonScaled = "mobfarscaling_ender_dragon";

function signal() {
    const callbacks = [];
    return {
        subscribe(callback, options) { callbacks.push({ callback, filter: options?.entityFilter }); },
        unsubscribe(callback) {
            const index = callbacks.findIndex(entry => entry.callback === callback);
            assert.notEqual(index, -1);
            callbacks.splice(index, 1);
        },
        emit(event) {
            for (const { callback, filter } of callbacks) {
                const target = event.hurtEntity;
                if (filter?.type && target.typeId !== filter.type) continue;
                if (filter?.excludeTypes?.includes(target.typeId)) continue;
                if (filter?.tags?.some(tag => !target.hasTag(tag))) continue;
                callback(event);
            }
        },
    };
}

function realm(saved = {}, moduleEnabled = true) {
    const properties = new Map(Object.entries(saved).map(([key, value]) => [key, JSON.stringify(value)]));
    const entities = new Map();
    const lookups = [];
    const queries = [];
    const rewards = [];
    const afterEvents = Object.fromEntries(["entitySpawn", "entityLoad", "entityRemove", "entityDie", "playerJoin"]
        .map(name => [name, signal()]));
    const beforeEvents = { entityHurt: signal() };
    const handles = new Map();
    let nextHandle = 0;
    let tick = 0;
    let players = [];
    const addRun = (callback, ticks, interval = 0) => {
        handles.set(++nextHandle, { callback, due: tick + ticks, interval });
        return nextHandle;
    };
    const system = {
        afterEvents: { scriptEventReceive: signal() },
        run: callback => addRun(callback, 1),
        runTimeout: (callback, ticks) => addRun(callback, ticks),
        runInterval: (callback, ticks) => addRun(callback, ticks, ticks),
        clearRun: handle => handles.delete(handle),
        beforeEvents: { startup: signal() },
    };
    const world = {
        beforeEvents, afterEvents,
        getDynamicProperty: key => properties.get(key),
        setDynamicProperty: (key, value) => properties.set(key, value),
        getAllPlayers: () => players,
        getEntity(id) { lookups.push({ tick, id }); return entities.get(id); },
    };
    const context = {
        ItemStack: class { constructor(type) { this.typeId = type; } },
        world, system, isCauldronModuleActive: () => moduleEnabled,
        EntityTypes: { get: type => type !== "missing:mob" && { id: type } },
        console: { log() {}, warn() {}, error() {} },
    };
    vm.runInNewContext(source.replace(/^import .*;\n/gm, "") + `
        globalThis.api = {
            get config() { return config; },
            get queued() { return pendingEntities.size; },
            saveGlobalConfig, calculateMobLevel,
        };
    `, context);
    return {
        queries, lookups, rewards, properties,
        world, probe(message, id = "mm:exp_probe") { system.afterEvents.scriptEventReceive.emit({ id, message }); },
        setRandom(value) { context.Math = Object.assign(Object.create(Math), { random: () => value }); },
        saveGlobalConfig: context.api.saveGlobalConfig,
        calculateMobLevel: context.api.calculateMobLevel,
        get config() { return context.api.config; },
        get queued() { return context.api.queued; },
        get intervals() { return [...handles.values()].filter(run => run.interval).map(run => run.interval); },
        dimension(id) {
            const dimension = {
                id,
                getEntities(options) {
                    assert.deepEqual([...options.excludeTags], [scaled, bossScaled, dragonScaled]);
                    queries.push({ tick, id, excludeTypes: [...options.excludeTypes] });
                    return [...entities.values()].filter(entity => entity.dimension === dimension && entity.isValid
                        && !options.excludeTypes.includes(entity.typeId)
                        && !options.excludeTags.some(tag => entity.hasTag(tag)));
                },
                spawnEntity(type) { rewards.push(type); },
                spawnItem(item) { rewards.push(item.typeId); },
            };
            return dimension;
        },
        occupy(...dimensions) { players = dimensions.map(dimension => ({ dimension, isValid: true })); },
        register(entity, event) {
            entities.set(entity.id, entity);
            if (event) afterEvents[event].emit({ entity });
            return entity;
        },
        emit(name, entity) { afterEvents[name].emit({ entity }); },
        remove(entity) {
            entities.delete(entity.id);
            entity.isValid = false;
            afterEvents.entityRemove.emit({ removedEntityId: entity.id, typeId: entity.typeId });
        },
        hurt(entity, damage) {
            const event = { hurtEntity: entity, damage };
            beforeEvents.entityHurt.emit(event);
            return event.damage;
        },
        die(entity) {
            entity.health.currentValue = 0;
            afterEvents.entityDie.emit({ deadEntity: entity });
        },
        advance(ticks = 1) {
            for (let i = 0; i < ticks; i++) {
                tick++;
                for (const [id, run] of [...handles.entries()]) {
                    if (run.due > tick || !handles.has(id)) continue;
                    if (run.interval) run.due += run.interval;
                    else handles.delete(id);
                    run.callback();
                }
            }
        },
    };
}

let nextId = 0;
function mob(dimension, id, families = [], location = { x: 12000, y: 64, z: 0 }) {
    const tags = new Set();
    const properties = new Map();
    const effects = [];
    const health = {
        effectiveMax: 20, currentValue: 20,
        setCurrentValue(value) { this.currentValue = value; },
    };
    return {
        id: String(++nextId), typeId: id.includes(":") ? id : "minecraft:" + id,
        isValid: true, dimension, location, families, effects, tags, properties, health, familyReads: 0,
        healthReady: true, familiesReady: true,
        hasTag: tag => tags.has(tag), addTag: tag => tags.add(tag), removeTag: tag => tags.delete(tag),
        getDynamicProperty: key => properties.get(key),
        setDynamicProperty(key, value) {
            if (value === undefined) properties.delete(key);
            else properties.set(key, value);
        },
        getComponent(name) {
            if (name === "minecraft:health") return this.healthReady ? health : undefined;
            if (name === "minecraft:type_family") {
                this.familyReads++;
                if (this.familiesReady && this.families !== null) return { getTypeFamilies: () => this.families };
            }
        },
        addEffect(effect, duration, options) {
            effects.push({ effect, duration, ...options });
            if (effect === "health_boost") health.effectiveMax += 4 * (options.amplifier + 1);
        },
    };
}

const r = realm({
    [configKey]: { distanceStep: 400, animalEnabled: true, oreDropEnabled: false, bossEnabled: true, enderDragonResistance: 75 },
    mobfarscaling_blacklist: ["custom:excluded", "missing:mob", "custom:boss"],
    mobfarscaling_creaturelist: ["custom:defender", "jagsby_frontier:town_guard"],
    mobfarscaling_animallist: ["custom:animal"],
    mobfarscaling_bosslist: ["custom:boss"],
});
const overworld = r.dimension("overworld");
const nether = r.dimension("nether");
const empty = r.dimension("unoccupied");
r.occupy(overworld, overworld, nether);
const resident = r.register(mob(overworld, "custom:loaded_monster", ["infected"]));
const otherDimension = r.register(mob(nether, "custom:nether_monster", ["monster"]));
const tickingArea = r.register(mob(empty, "zombie", ["monster"]), "entitySpawn");
const legacy = r.register(mob(overworld, "zombie", ["monster"]));
legacy.tags.add(scaled);
r.advance(11);
assert.equal(JSON.parse(r.properties.get(configKey)).scalingPolicyVersion, 1);
assert.equal(r.config.animalEnabled, false);
assert.deepEqual(r.intervals, [100]);
assert.deepEqual(r.queries.map(query => query.id), ["overworld"]);
assert.ok(r.queries[0].excludeTypes.includes("custom:excluded"));
assert.ok(r.queries[0].excludeTypes.includes("minecraft:item"));
assert.ok(!r.queries[0].excludeTypes.includes("custom:boss"));
assert.ok(!r.queries[0].excludeTypes.includes("missing:mob"));
r.advance();
assert.deepEqual(r.queries.map(query => query.id), ["overworld", "nether"]);
assert.notEqual(r.queries[0].tick, r.queries[1].tick);
assert.equal(resident.effects.length, 3);
assert.equal(otherDimension.effects.length, 3);
assert.equal(legacy.effects.length, 0);
assert.ok(!r.lookups.some(({ id }) => id === legacy.id));
assert.equal(tickingArea.effects.length, 0);

const custom = r.register(mob(overworld, "custom:defender", null), "entitySpawn");
const late = r.register(mob(overworld, "custom:late", ["hoglin"]), "entitySpawn");
late.familiesReady = false;
late.healthReady = false;
r.emit("entityLoad", late);
const guards = [
    r.register(mob(overworld, "jagsby_frontier:guard", ["frontier_guard", "mob"]), "entityLoad"),
    r.register(mob(overworld, "jagsby_frontier:town_guard", ["frontier_guard", "mob"]), "entitySpawn"),
];
guards[1].familiesReady = false;
const baseZone = r.register(mob(overworld, "zombie", ["monster"], { x: -399, y: 49, z: 399 }), "entitySpawn");
const depth = r.register(mob(overworld, "zombie", ["monster"], { x: 0, y: 48, z: 0 }), "entityLoad");
const passive = r.register(mob(overworld, "sheep", ["animal"]), "entitySpawn");
const wolf = r.register(mob(overworld, "wolf", ["animal"]), "entitySpawn");
const companion = r.register(mob(overworld, "mscompanion:veyr", ["mscompanion", "mob"]), "entitySpawn");
const excluded = r.register(mob(overworld, "custom:excluded", ["monster"]), "entitySpawn");
const removed = r.register(mob(overworld, "zombie", ["monster"]), "entitySpawn");
r.remove(removed);
r.advance();
assert.equal(r.queries.length, 2); // Spawn and load work requires no dimension entity query.
assert.equal(r.lookups.filter(({ id }) => id === late.id).length, 1);
assert.equal(late.effects.length, 0);
assert.equal(custom.effects.length, 3);
assert.equal(custom.familyReads, 0);
assert.equal(depth.properties.get(levelKey), 1);
assert.equal(wolf.effects.length, 3);
for (const entity of [baseZone, passive, companion, excluded, removed, guards[1]]) {
    assert.equal(entity.effects.length, 0);
}
assert.ok(!r.lookups.some(({ id }) => id === removed.id || id === excluded.id));

late.familiesReady = true;
guards[1].familiesReady = true;
r.advance();
assert.equal(late.effects.length, 0);
late.healthReady = true;
r.advance();
assert.deepEqual(late.effects, resident.effects);
assert.equal(late.health.currentValue, late.health.effectiveMax);
for (const guard of guards) {
    assert.deepEqual(guard.effects, resident.effects.slice(0, 2));
    assert.equal(guard.properties.has(levelKey), false);
}
r.remove(late);
late.isValid = true;
r.register(late, "entityLoad");
r.emit("entitySpawn", late);
r.advance();
assert.equal(late.effects.length, 3);
assert.equal(r.queued, 0);

baseZone.location.x = -400;
r.config.animalEnabled = true;
r.saveGlobalConfig();
const customAnimal = r.register(mob(overworld, "custom:animal", null), "entitySpawn");
const fallbackOnly = r.register(mob(nether, "custom:fallback_only", ["monster"]));
r.advance(100);
assert.equal(baseZone.properties.get(levelKey), 1);
assert.equal(passive.effects.length, 3);
assert.equal(customAnimal.effects.length, 3);
assert.equal(fallbackOnly.effects.length, 3);
assert.equal(companion.effects.length, 0);
assert.equal(r.queries.length, 4);
assert.equal(r.calculateMobLevel(-400, 64, 400), 1);
assert.equal(r.calculateMobLevel(-399, 49, 399), 0);
assert.equal(r.calculateMobLevel(400, 16, 0), 3);

const boss = r.register(mob(overworld, "custom:boss", null, { x: 1600, y: 64, z: 0 }), "entitySpawn");
const vanillaBoss = r.register(mob(overworld, "warden", ["monster"]), "entityLoad");
const dragon = r.register(mob(overworld, "ender_dragon"), "entityLoad");
r.advance();
assert.equal(boss.properties.get(levelKey), 4);
assert.equal(boss.properties.get(resistanceKey), 20);
assert.equal(boss.effects.length, 0);
assert.equal(vanillaBoss.properties.get(resistanceKey), 75);
assert.ok(dragon.hasTag(dragonScaled));
assert.equal(r.hurt(boss, 100), 80);
assert.equal(r.hurt(dragon, 100), 25);
assert.equal(r.hurt(late, 100), 100);
assert.equal(r.hurt(legacy, 100), 100);

r.remove(boss);
const restarted = realm({ [configKey]: { maxResistance: 10, oreDropEnabled: false } });
boss.dimension = restarted.dimension("overworld");
restarted.occupy(boss.dimension);
boss.isValid = true;
boss.location.x = 0;
restarted.register(boss, "entityLoad");
restarted.advance(12);
assert.equal(restarted.hurt(boss, 100), 80);
restarted.die(boss);
assert.equal(restarted.rewards.length, 4); // Rewards use the recorded level, not the death location.
assert.equal(boss.properties.size, 0);
assert.equal(boss.hasTag(bossScaled), false);

r.die(resident);
assert.equal(r.rewards.length, 10);
assert.equal(resident.properties.size, 0);
assert.equal(resident.tags.size, 0);
r.die(guards[0]);
assert.equal(r.rewards.length, 10); // Frontier manages its own rewards.

r.config.creatureEnabled = false;
r.saveGlobalConfig();
const guardWithoutCreatureScaling = r.register(mob(overworld, "jagsby_frontier:guard", ["frontier_guard"]), "entitySpawn");
r.advance();
assert.equal(guardWithoutCreatureScaling.effects.length, 0);
r.config.creatureEnabled = true;
r.saveGlobalConfig();

const burst = Array.from({ length: 160 }, () => r.register(mob(overworld, "zombie", ["monster"]), "entitySpawn"));
r.advance();
assert.equal(burst.filter(entity => entity.hasTag(scaled)).length, 64);
assert.equal(r.queued, 96);
r.advance(2);
assert.ok(burst.every(entity => entity.effects.length === 3));
assert.equal(r.queued, 0);

const missed = Array.from({ length: 130 }, () => r.register(mob(overworld, "zombie", ["monster"])));
const beforeFallback = r.queries.length;
for (let tick = 0; tick < 101 && r.queries.length === beforeFallback; tick++) r.advance();
assert.equal(missed.filter(entity => entity.hasTag(scaled)).length, 64);
r.advance(3);
assert.ok(missed.every(entity => entity.effects.length === 3));
assert.deepEqual(r.queries.slice(beforeFallback).map(query => query.id), ["overworld", "nether"]);

const deferred = r.register(mob(overworld, "zombie", ["monster"]), "entitySpawn");
r.config.enabled = false;
r.saveGlobalConfig();
r.advance(101);
assert.equal(deferred.effects.length, 0);
assert.equal(r.queued, 0);
assert.deepEqual(r.intervals, []);
assert.equal(r.hurt(vanillaBoss, 100), 25); // The command has always preserved existing resistance.
r.config.enabled = true;
r.saveGlobalConfig();
r.advance(2);
assert.equal(deferred.effects.length, 3);

const disabled = realm({}, false);
disabled.occupy(disabled.dimension("overworld"));
disabled.advance(210);
assert.deepEqual(disabled.queries, []);
assert.deepEqual(disabled.intervals, []);
const idle = realm();
idle.advance(210);
assert.deepEqual(idle.queries, []);
assert.deepEqual(idle.lookups, []);

const crowded = realm();
const crowdedDimension = crowded.dimension("overworld");
crowded.occupy(crowdedDimension);
crowded.advance(11);
const queued = Array.from({ length: 2050 }, () => crowded.register(mob(crowdedDimension, "zombie", ["monster"]), "entitySpawn"));
assert.equal(crowded.queued, 2048);
for (const entity of queued) crowded.remove(entity);
assert.equal(crowded.queued, 0);
crowded.advance();
assert.deepEqual(crowded.lookups, []);

console.log("PASS: MFS spawn/load, delayed components, filtered and staggered fallback, level thresholds, custom mobs, boss reloads, death rewards, and disabled scheduling.");

// The probe is synchronous and can precede any live state or players.
const exp = realm({ mobfarscaling_bosslist: ["custom:boss"], [configKey]: { scalingPolicyVersion: 1, bossEnabled: true, enderDragonResistance: 75 } });
const scores = { serial: 41 };
const writes = [];
const board = {
    getScore(key) { return scores[key]; },
    setScore(key, value) { writes.push([key, value]); scores[key] = value; },
};
let reads = 0;
const scoreboard = { getObjective(name) {
    reads++;
    assert.equal(name, "mm_expedition");
    return board;
} };
exp.world.scoreboard = disabled.world.scoreboard = scoreboard;
exp.probe("41");
disabled.probe("41");
exp.advance(11);
exp.config.enabled = false;
exp.probe("41");
exp.config.enabled = true;
exp.probe("41", "other:probe");
assert.equal(reads, 0);
for (const serial of [undefined, -1, 0, 1.2, "41"]) {
    scores.serial = serial;
    exp.probe(String(serial));
}
scores.serial = 41;
for (const msg of ["40", "041", "41 ", ""]) exp.probe(msg);
assert.deepEqual(writes, []);
exp.probe("41");
assert.deepEqual(writes, [["mfs", 41]]);

const alter = exp.dimension("mm:alterrealm");
const outside = exp.dimension("minecraft:overworld");
exp.occupy(alter, outside);
const origin = { x: -1200, y: 64, z: -5 };
const bounds = { x0: -1200, x1: 5, y0: 64, y1: 70, z0: -5, z1: -1 };
Object.assign(scores, bounds, { live: 1, level: 50 });
function enemy(pos = origin, type = "zombie", event = "entitySpawn", dim = alter) {
    const e = exp.register(mob(dim, type, ["monster"], { ...pos }), event);
    exp.advance();
    return e;
}
const beforeReads = reads;
assert.equal(enemy(origin, "zombie", "entitySpawn", outside).properties.get(levelKey), 3);
assert.equal(reads, beforeReads);
for (const axis of ["x", "y", "z"]) {
    for (const value of [bounds[axis+"0"] - 0.01, bounds[axis+"1"] + 1]) {
        const pos = { ...origin, [axis]: value };
        const geo = exp.calculateMobLevel(pos.x, pos.y, pos.z);
        assert.equal(enemy(pos).properties.get(levelKey), geo || undefined);
    }
}
const farCorner = { x: 5.99, y: 70.99, z: -0.01 };
const free = enemy(farCorner, "custom:enemy", "entityLoad");
assert.equal(free.properties.get(levelKey), 50);
exp.die(free);
assert.deepEqual(exp.rewards, []);

// Expected default amplifiers (zero-based), including caps.
for (const [level, hp, str, speed] of [
    [1,0], [5,4], [8,7,0], [13,10,0,0], [25,14,1,0],
    [50,22,3,1], [100,33,5,3], [2147483647,251,5,3],
]) {
    scores.level = level;
    const e = enemy();
    assert.equal(e.properties.get(levelKey), level);
    assert.deepEqual(["health_boost","strength","speed"].map(name =>
        e.effects.find(effect => effect.effect === name)?.amplifier), [hp, str, speed]);
    assert.equal(e.health.effectiveMax, 20 + 4 * (hp + 1));
    assert.equal(e.health.currentValue, e.health.effectiveMax);
    exp.emit("entityLoad", e);
    exp.advance();
    assert.equal(e.health.effectiveMax, 20 + 4 * (hp + 1));
    const b = enemy(origin, "custom:boss");
    assert.equal(b.properties.get(resistanceKey), Math.min(level * 5, 75));
}
exp.config.healthBoostPerLevel = exp.config.strengthPerLevel = exp.config.speedPerLevel = 0;
exp.saveGlobalConfig();
assert.deepEqual(enemy().effects, []);
exp.config.healthBoostPerLevel = exp.config.strengthPerLevel = exp.config.speedPerLevel = 1;
exp.saveGlobalConfig();

scores.level = 0;
const zero = enemy();
assert.ok(zero.hasTag(scaled));
exp.emit("entityLoad", zero);
exp.advance(205);
assert.deepEqual(zero.effects, []);
assert.equal(exp.hurt(enemy(origin, "custom:boss"), 100), 100);
scores.level = 25;
const friendly = exp.register(mob(alter, "custom:ally", ["friendly"], origin), "entitySpawn");
exp.advance();
assert.equal(friendly.tags.size, 0);
assert.deepEqual(friendly.effects, []);
exp.config.maxResistance = 95;
for (const [difficulty, resistance] of [[16,76], [21,77], [2147483647,95]]) {
    scores.level = difficulty;
    assert.equal(enemy(origin, "custom:boss").properties.get(resistanceKey), resistance);
}
exp.config.maxResistance = 75;

// Exercise both sides of the geographic 3% / 6% ore rolls, even after reload.
for (const type of ["zombie", "custom:boss"]) {
    const boss = type === "custom:boss";
    for (const level of [0, 3, 50, 2147483647]) {
        for (const drop of [true, false]) {
            scores.level = level;
            const e = enemy(origin, type);
            e.location = farCorner;
            exp.emit("entityLoad", e);
            exp.advance();
            exp.rewards.length = 0;
            exp.setRandom((boss ? 0.06 : 0.03) + (drop ? -0.001 : 0.001));
            exp.die(e);
            assert.equal(exp.rewards.filter(t => t === "minecraft:xp_orb").length, boss ? 3 : 1);
            assert.equal(exp.rewards.filter(t => t !== "minecraft:xp_orb").length, drop ? (boss ? 3 : 1) : 0);
            assert.equal(e.properties.size, 0);
        }
    }
}
const waiting = exp.register(mob(alter, "zombie", ["monster"], origin), "entitySpawn");
scores.live = 0;
exp.advance();
assert.equal(waiting.properties.get(levelKey), 3);
scores.serial++;
exp.probe("41");
exp.probe("42");
assert.deepEqual(writes, [["mfs",41], ["mfs",42]]);
Object.assign(scores, { live: 1, level: 8 });
assert.equal(enemy().properties.get(levelKey), 8);
for (const bad of [{ live: 2 }, { level: -1 }, { level: 1.5 }, { x0: undefined }, { y1: 63 }, { z0: -5.1 }]) {
    Object.assign(scores, bounds, { live: 1, level: 8 }, bad);
    assert.equal(enemy().properties.get(levelKey), 3);
}
for (const getObjective of [() => undefined, () => { throw Error("removed"); }]) {
    exp.world.scoreboard = { getObjective };
    exp.probe("42");
    assert.equal(enemy().properties.get(levelKey), 3);
}
assert.equal(writes.length, 2);
console.log("PASS: Alterrealm handshake, live bounds, levels, effects, reloads, rewards and recovery.");

// By default distance does not change bosses: listed ones (Revoid included) and the Ender Dragon are left alone.
const plain = realm({});
const far = plain.dimension("overworld");
plain.occupy(far);
plain.advance(11);
assert.equal(plain.config.bossEnabled, false);
assert.equal(plain.config.enderDragonResistance, 0);
const place = { x: 8000, y: 64, z: 0 };
for (const type of ["mm:revoid", "5fs_br:malgoreth", "ender_dragon", "minecraft:ender_dragon", "minecraft:wither"]) {
    const b = plain.register(mob(far, type, ["monster", "boss"], { ...place }), "entitySpawn");
    plain.advance(205);
    assert.deepEqual([b.effects.length, b.tags.size, b.properties.size], [0, 0, 0], type);
    assert.equal(plain.hurt(b, 100), 100, type);
}
const ordinary = plain.register(mob(far, "zombie", ["monster"], { ...place }), "entitySpawn");
plain.advance();
assert.equal(ordinary.effects.length, 3);
console.log("PASS: bosses ignore distance by default.");
