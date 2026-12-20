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
        run: callback => addRun(callback, 1),
        runTimeout: (callback, ticks) => addRun(callback, ticks),
        runInterval: (callback, ticks) => addRun(callback, ticks, ticks),
        clearRun: handle => handles.delete(handle),
        beforeEvents: { startup: signal() },
    };
    const scores = new Map();
    const world = {
        scoreboard: { getObjective: () => ({getScore:k=>scores.get(k)}) },
        beforeEvents, afterEvents,
        getDynamicProperty: key => properties.get(key),
        setDynamicProperty: (key, value) => properties.set(key, value),
        getAllPlayers: () => players,
        getEntity(id) { lookups.push({ tick, id }); return entities.get(id); },
    };
    const context = {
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
        queries, lookups, rewards, properties, scores,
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
    [configKey]: { distanceStep: 400, animalEnabled: true, oreDropEnabled: false },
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

{
    const sim = realm();
    const alt = sim.dimension("mm:alterrealm"), outside = sim.dimension("overworld");
    sim.occupy(alt, outside);
    sim.advance(15);
    for (const axis of "xyz") {
        sim.scores.set(axis+"0",0);
        sim.scores.set(axis+"1",300);
    }
    sim.scores.set("live",1);
    for (const level of [0,8,13,2147483647]) {
        sim.scores.set("level",level);
        const pos = {x:155,y:16,z:155};
        const entity = sim.register(mob(alt,"zombie",["monster"],pos),"entitySpawn");
        const normal = sim.register(mob(outside,"zombie",["monster"],pos),"entityLoad");
        sim.advance(2);
        assert.equal(entity.properties.get(levelKey) ?? 0,level);
        assert.equal(normal.properties.get(levelKey),3);
        const applied = entity.effects.length;
        sim.emit("entityLoad",entity);
        sim.advance(2);
        assert.equal(entity.effects.length,applied);
        assert.equal(entity.properties.get("jagsby_cauldron:expedition_reward_level"),3);
    }
}
