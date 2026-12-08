/**
 * Centralized Game State & LocalStorage Persistence Manager (Schema v3).
 * Versioned migration pipeline guarantees lossless upgrades from v1 & v2 saves
 * while laying the clean foundation for day cycles, audio buses, NPC affinity,
 * daily requests, lagoon restoration, farming, cooking, and home expansion.
 */

import { createDefaultEconomyState } from '../data/economyCatalog.js';
import { createDefaultHomeState, SUNROOM_UPGRADE_SPEC } from '../data/homeDecorCatalog.js';
import { DRIFTWOOD_BOTTLE_STORIES } from '../data/outerReefsCatalog.js';
import { migrateEconomyToV9 } from '../economy/core/migrationV9.js';
import {
  migrateSaveV9ToV10,
  SCHEMA_VERSION_V10,
  S1_STARTER_TOOLS,
  S1_S2_UNLOCKED_PARTS,
  MIGRATION_STARTER_MATERIALS,
  STARTER_RAFT_BLUEPRINT,
} from '../save/migrateV9toV10.js';
import { getMaterialSpec } from '../sandbox/partRegistry.js';
import { SHIPYARD_UPGRADE_COSTS } from '../sandbox/craftingRecipes.js';
import {
  DEFAULT_ISLAND_NAME,
  sanitizeIslandName,
  encodeSaveCode,
  decodeSaveInput,
} from './saveCodec.js';

const SAVE_KEY = 'stillwater_fishing_adventure_save_v1';
export const CURRENT_SAVE_VERSION = 9;
export const V10_SCHEMA_VERSION = SCHEMA_VERSION_V10;
export const MAX_BASKET_FISH = 60;

const NPC_IDS = [
  'npc_market', 'npc_artisan', 'npc_lighthouse', 'npc_exchange',
  'npc_mayor', 'npc_harbormaster', 'npc_chef',
];

function defaultNpcState() {
  return { friendship: 0, lastTalkDay: 0, lastGiftDay: 0, flags: [] };
}

function defaultCookingState() {
  return {
    unlockedRecipes: [
      'dish_seafood_chowder', 'dish_grilled_bream', 'dish_wheat_fish_sandwich', 'dish_radish_fish_stew',
    ],
    dishes: {}, activeBuff: null, mealsCooked: 0, commissions: {},
  };
}

export function getDailyCookingBuff(state, kind) {
  const buff = state.cooking?.activeBuff;
  return buff && buff.day === state.day && buff.kind === kind && Number.isFinite(buff.value)
    ? Math.min(0.25, Math.max(-0.25, buff.value)) : 0;
}

function generateWorldSeed() {
  return Math.floor(100000 + Math.random() * 899999);
}

function createEmptyDailyLog(day = 1) {
  return {
    day,
    caughtCount: 0,
    releasedCount: 0,
    coinsEarned: 0,
    echoEarned: 0,
    newSpecies: [],
    biggest: null, // { speciesId, lengthCm, grade }
  };
}

function createDefaultState() {
  const seed = generateWorldSeed();
  return {
    version: CURRENT_SAVE_VERSION,
    v40SchemaVersion: SCHEMA_VERSION_V10,
    worldSeed: seed,
    islandName: DEFAULT_ISLAND_NAME,
    introTourSeen: false,
    day: 1,
    weather: 'sunny', // 'morning' | 'sunny' | 'sunset' | 'night' | 'overcast'
    clock: {
      minuteOfDay: 450, // 07:30 AM cozy start
      autoAdvance: true,
    },
    playerMode: 'sailing', // 'sailing' | 'walking' | 'fishing' | 'aquarium'
    insideBuildingId: null,
    mooredDockId: 'dock_home',
    coins: 120,
    echoPoints: 0,
    settings: {
      quality: 'auto', // 'auto' | 'ultra' | 'high' | 'balanced' | 'low'
      resolution: 'auto', // 'auto' | '720p' | '1080p' | '1440p' | '2160p'
      touchControls: 'auto', // 'auto' | 'on' | 'off'
      voiceMuted: false, // kept for backward compatibility with v2
      audio: {
        muted: false,
        master: 0.85,
        ambient: 0.72,
        sfx: 0.85,
        voice: 0.80,
      },
    },
    equipment: {
      rodId: 'rod_bamboo',
      baitId: 'bait_dough',
      ownedRods: ['rod_bamboo'],
      baitCounts: {
        bait_dough: 15,
        bait_shrimp: 5,
        bait_lure: 2,
        bait_glow: 1,
      },
    },
    /**
     * Individual fish instances (each preserves length, sizeRatio, grade, caughtDay).
     */
    inventory: [],
    /**
     * Stackable non-fish items (seeds, crops, natural fish fertilizer, dishes).
     */
    stacks: {
      seed_wheat: 3,
      seed_tomato: 2,
      item_fish_fertilizer: 1,
    },
    /**
     * Live fish swimming inside the player's indoor home aquarium!
     */
    aquariumFish: [
      {
        uid: 'starter_koi_1',
        speciesId: 'stillwater_koi',
        lengthCm: 42,
        sizeRatio: 1.05,
        grade: '普通',
        caughtDay: 1,
      },
      {
        uid: 'starter_discus_1',
        speciesId: 'blue_diamond_discus',
        lengthCm: 19,
        sizeRatio: 1.0,
        grade: '普通',
        caughtDay: 1,
      },
      {
        uid: 'starter_tetra_1',
        speciesId: 'cardinal_tetra',
        lengthCm: 5,
        sizeRatio: 1.0,
        grade: '普通',
        caughtDay: 1,
      },
    ],
    /**
     * Per-species compendium stats: { [speciesId]: { caughtCount, maxLengthCm, bestGrade } }
     */
    fishDex: {},
    dexRewardsClaimed: [],
    /**
     * NPC relationship state (foundation for v1.0 requests, gifts & story unlocks)
     */
    npcs: Object.fromEntries(NPC_IDS.map((id) => [id, defaultNpcState()])),
    cooking: defaultCookingState(),
    plazaDecor: {},
    world: {
      visualSeasonOverride: 'auto', // 'auto' | 'spring' | 'summer' | 'autumn' | 'winter' (visual preview only)
      seed,
      chunkSize: 128,
      starterVillage: 'stillwater_bay',
      discoveredIslands: ['stillwater_bay'],
    },
    ships: {
      activeBlueprint: structuredClone(STARTER_RAFT_BLUEPRINT),
      blueprints: [],
      shipyardTier: 1,
      useModularShip: false,
      cargo: [],
    },
    sandbox: {
      gridGranularity: 1,
      initialTilledPlots: [],
      unlockedTools: [...S1_STARTER_TOOLS],
      unlockedParts: [...S1_S2_UNLOCKED_PARTS],
      materials: { ...MIGRATION_STARTER_MATERIALS, seed_flax: 4, seed_wheat: 4 },
      activeToolId: 'fishing_rod',
      activeSeedId: 'seed_flax',
      starterGiftClaimed: false,
    },
    festivals: {
      claimedBadges: [],
      participatedDays: {},
    },
    requests: {
      day: 1,
      completedIds: [],
    },
    lagoon: {
      restorationLevel: 0,
      spentEcho: 0,
    },
    home: createDefaultHomeState(),
    reefs: {
      forageDay: 1,
      collectedIds: [],
      bottlesFound: [],
    },
    tutorial: {
      done: [],
      dismissed: false,
    },
    /**
     * 12-tile sunny garden plots beside player's house (v1.1.5 Farming!).
     */
    farmPlots: Array.from({ length: 12 }, (_, idx) => ({
      index: idx,
      soilState: 'grass', // 'grass' | 'tilled' | 'watered'
      cropId: null,
      growthDays: 0,
      growthStage: 0,
      plantedDay: null,
      lastWateredDay: null,
      fertilized: false,
    })),
    stats: {
      casts: 0,
      caughtTotal: 0,
      released: 0,
      daysPlayed: 1,
      biggestCatch: null,
    },
    dailyLog: createEmptyDailyLog(1),
    lastPostcardDay: 0,
    economy: migrateEconomyToV9(createDefaultEconomyState(1), 1),
    boatPose: {
      x: -1.15,
      z: 0.85,
      yaw: 0.42,
    },
  };
}

/**
 * Lossless versioned migration pipeline for old island saves.
 */
function migrateSaveData(parsed) {
  const base = createDefaultState();
  const rawVersion = Number(parsed.version) || 1;

  const data = {
    ...base,
    ...parsed,
    worldSeed: Number.isFinite(Number(parsed.worldSeed)) ? Number(parsed.worldSeed) : base.worldSeed,
    islandName: sanitizeIslandName(parsed.islandName),
    introTourSeen:
      typeof parsed.introTourSeen === 'boolean'
        ? parsed.introTourSeen
        : Number(parsed.day) > 1 || (Number(parsed.stats?.caughtTotal) || 0) > 0,
    clock: {
      ...base.clock,
      ...(parsed.clock || {}),
    },
    equipment: {
      ...base.equipment,
      ...(parsed.equipment || {}),
      ownedRods:
        Array.isArray(parsed.equipment?.ownedRods) && parsed.equipment.ownedRods.length
          ? parsed.equipment.ownedRods
          : [...base.equipment.ownedRods],
      baitCounts: {
        ...base.equipment.baitCounts,
        ...((parsed.equipment && parsed.equipment.baitCounts) || {}),
      },
    },
    settings: {
      ...base.settings,
      ...(parsed.settings || {}),
      audio: {
        ...base.settings.audio,
        ...(parsed.settings?.audio || {}),
      },
    },
    npcs: {
      ...parsed.npcs,
      ...Object.fromEntries(NPC_IDS.map((id) => [id, { ...base.npcs[id], ...parsed.npcs?.[id] }])),
    },
    requests: {
      ...base.requests,
      ...(parsed.requests || {}),
      completedIds: Array.isArray(parsed.requests?.completedIds) ? parsed.requests.completedIds : [],
    },
    lagoon: {
      ...base.lagoon,
      ...(parsed.lagoon || {}),
    },
    home: (() => {
      const defHome = createDefaultHomeState();
      const rawH = parsed.home && typeof parsed.home === 'object' ? parsed.home : {};
      const hasV8Home = Boolean(rawH.ownedFurniture && typeof rawH.ownedFurniture === 'object');
      return {
        ...defHome,
        ...rawH,
        sunroomBuilt: Boolean(rawH.sunroomBuilt),
        sunroomBuiltDay: Number(rawH.sunroomBuiltDay) || 0,
        ownedFurniture: hasV8Home
          ? { ...defHome.ownedFurniture, ...rawH.ownedFurniture }
          : { ...defHome.ownedFurniture },
        placedFurniture: Array.isArray(rawH.placedFurniture)
          ? rawH.placedFurniture
          : defHome.placedFurniture,
        greenhousePots:
          Array.isArray(rawH.greenhousePots) && rawH.greenhousePots.length === 2
            ? rawH.greenhousePots.map((p, i) => ({ ...defHome.greenhousePots[i], ...p }))
            : defHome.greenhousePots,
      };
    })(),
    reefs: {
      forageDay: Number(parsed.reefs?.forageDay) || Number(parsed.day) || 1,
      collectedIds: Array.isArray(parsed.reefs?.collectedIds) ? [...parsed.reefs.collectedIds] : [],
      bottlesFound: Array.isArray(parsed.reefs?.bottlesFound) ? [...parsed.reefs.bottlesFound] : [],
    },
    tutorial: {
      ...base.tutorial,
      ...(parsed.tutorial || {}),
      done: Array.isArray(parsed.tutorial?.done) ? parsed.tutorial.done : [],
    },
    stats: {
      ...base.stats,
      ...(parsed.stats || {}),
    },
    dailyLog:
      parsed.dailyLog && parsed.dailyLog.day === (parsed.day || 1)
        ? { ...createEmptyDailyLog(parsed.day || 1), ...parsed.dailyLog }
        : createEmptyDailyLog(parsed.day || 1),
    boatPose: {
      ...base.boatPose,
      ...(parsed.boatPose || {}),
    },
    inventory: Array.isArray(parsed.inventory) ? parsed.inventory : [],
    stacks: parsed.stacks && typeof parsed.stacks === 'object' ? parsed.stacks : {},
    aquariumFish: Array.isArray(parsed.aquariumFish) ? parsed.aquariumFish : base.aquariumFish,
    fishDex: parsed.fishDex && typeof parsed.fishDex === 'object' ? parsed.fishDex : {},
    dexRewardsClaimed: Array.isArray(parsed.dexRewardsClaimed) ? parsed.dexRewardsClaimed : [],
    farmPlots:
      Array.isArray(parsed.farmPlots) && parsed.farmPlots.length === 12
        ? parsed.farmPlots.map((p, idx) => ({
            ...base.farmPlots[idx],
            ...p,
          }))
        : base.farmPlots,
  };

  // v1 -> v2
  if (rawVersion < 2) {
    data.settings.quality = data.settings.quality || 'auto';
    data.settings.voiceMuted = Boolean(data.settings.voiceMuted);
  }

  // v2 -> v3: hydrate stats from fishDex, sync legacy voiceMuted, avoid re-tutorializing veteran saves
  if (rawVersion < 3) {
    if (data.settings.voiceMuted && parsed.settings?.audio?.voice === undefined) {
      data.settings.audio.voice = 0;
    }
    let totalCaught = 0;
    let best = null;
    for (const [spId, rec] of Object.entries(data.fishDex)) {
      totalCaught += Number(rec.caughtCount) || 0;
      if (!best || (rec.maxLengthCm || 0) > best.lengthCm) {
        best = { speciesId: spId, lengthCm: rec.maxLengthCm || 0, grade: rec.bestGrade || '普通' };
      }
    }
    data.stats.caughtTotal = Math.max(data.stats.caughtTotal || 0, totalCaught);
    data.stats.daysPlayed = Math.max(data.stats.daysPlayed || 1, data.day || 1);
    if (!data.stats.biggestCatch && best) data.stats.biggestCatch = best;
    if (totalCaught > 0 && !data.tutorial.done.length) {
      data.tutorial.done = ['move', 'dock', 'cast', 'basket'];
    }
    // Sync initial clock minute nicely to saved weather preset
    const w = data.weather;
    data.clock.minuteOfDay =
      w === 'morning' ? 450 : w === 'sunset' ? 1080 : w === 'night' ? 1290 : 780;
  }

  // v3 -> v4: gift cozy starter seeds + fertilizer for the newly opened 12-plot Sunny Garden!
  if (rawVersion < 4) {
    if (!data.stacks || typeof data.stacks !== 'object') data.stacks = {};
    const hasAnyFarmItem = Object.keys(data.stacks).some((k) => k.startsWith('seed_') || k.startsWith('crop_'));
    if (!hasAnyFarmItem) {
      data.stacks.seed_wheat = (data.stacks.seed_wheat || 0) + 3;
      data.stacks.seed_tomato = (data.stacks.seed_tomato || 0) + 2;
      data.stacks.item_fish_fertilizer = (data.stacks.item_fish_fertilizer || 0) + 1;
    }
    data.settings.touchControls = data.settings.touchControls || 'auto';
    if (data.tutorial.dismissed === undefined) {
      data.tutorial.dismissed = (data.stats?.caughtTotal || 0) >= 3;
    }
  }

  // v4 -> v5: initialize Stillwater Archipelago v2.1 Economy & Maritime Trade slice without replaying prior farm growth!
  if (rawVersion < 5 || !data.economy || !data.economy.ports) {
    const econ = createDefaultEconomyState(data.day || 1);
    econ.milestones.soldOldMarketFish = Math.max(0, (data.stats?.caughtTotal || 0) - (data.stats?.released || 0));
    econ.milestones.completedRequests = Array.isArray(data.requests?.completedIds)
      ? data.requests.completedIds.length
      : 0;
    data.economy = econ;
  } else {
    const defEcon = createDefaultEconomyState(data.day || 1);
    data.economy = {
      ...defEcon,
      ...data.economy,
      charter: { ...defEcon.charter, ...(data.economy.charter || {}) },
      fleet: { ...defEcon.fleet, ...(data.economy.fleet || {}) },
      dailyCounters: { ...defEcon.dailyCounters, ...(data.economy.dailyCounters || {}) },
      milestones: { ...defEcon.milestones, ...(data.economy.milestones || {}) },
      relief: { ...defEcon.relief, ...(data.economy.relief || {}) },
      ledger: { ...defEcon.ledger, ...(data.economy.ledger || {}) },
    };
  }
  // v8 -> v9: idempotent deep-merge of v2.6 maritime/fishery/steward/guild expansion slice
  migrateEconomyToV9(data.economy, data.day || 1);

  // v5 -> v6: initialize town life state while keeping game and market progress.
  const cooking = parsed.cooking;
  data.cooking = {
    ...base.cooking,
    ...cooking,
    unlockedRecipes: Array.isArray(cooking?.unlockedRecipes)
      ? cooking.unlockedRecipes : base.cooking.unlockedRecipes,
    dishes: { ...cooking?.dishes },
    commissions: { ...cooking?.commissions },
    activeBuff: cooking?.activeBuff?.day === data.day ? cooking.activeBuff : null,
  };
  data.plazaDecor = { ...parsed.plazaDecor };

  // v6 -> v7: 30-day seasonal calendar visual preview preference & festival commemorative badges
  const validSeasonOverrides = new Set(['auto', 'spring', 'summer', 'autumn', 'winter']);
  const rawSeasonOverride = parsed.world?.visualSeasonOverride;
  data.world = {
    ...(parsed.world && typeof parsed.world === 'object' ? parsed.world : {}),
    visualSeasonOverride: validSeasonOverrides.has(rawSeasonOverride) ? rawSeasonOverride : 'auto',
  };
  data.festivals = {
    claimedBadges: Array.isArray(parsed.festivals?.claimedBadges)
      ? Array.from(new Set(parsed.festivals.claimedBadges))
      : [],
    participatedDays:
      parsed.festivals?.participatedDays && typeof parsed.festivals.participatedDays === 'object'
        ? { ...parsed.festivals.participatedDays }
        : {},
  };

  // v9 -> v10 (YOIsland v4.0-alpha): lossless open-sea world, modular ships & 1m sandbox slice migration
  const alreadyV10 =
    rawVersion >= SCHEMA_VERSION_V10 || Number(parsed.v40SchemaVersion) >= SCHEMA_VERSION_V10;
  const v10Migrated = migrateSaveV9ToV10({
    ...data,
    version: alreadyV10 ? SCHEMA_VERSION_V10 : rawVersion,
  });
  data.worldSeed = v10Migrated.worldSeed;
  data.world = v10Migrated.world;
  data.ships = {
    useModularShip: Boolean(parsed.ships?.useModularShip),
    ...v10Migrated.ships,
  };
  data.sandbox = {
    activeToolId:
      typeof parsed.sandbox?.activeToolId === 'string' && parsed.sandbox.activeToolId
        ? parsed.sandbox.activeToolId
        : 'fishing_rod',
    ...v10Migrated.sandbox,
  };
  data.v40SchemaVersion = SCHEMA_VERSION_V10;

  // Always resume cleanly in sailing or walking (never stuck mid-cast or mid-aquarium modal)
  if (data.playerMode !== 'sailing' && data.playerMode !== 'walking') {
    data.playerMode = 'sailing';
  }
  if (data.playerMode === 'sailing') {
    data.insideBuildingId = null;
  }
  data.version = Math.max(rawVersion, CURRENT_SAVE_VERSION);
  return data;
}

export function createGameState(eventBus) {
  let state = createDefaultState();

  function load() {
    try {
      const raw = window.localStorage.getItem(SAVE_KEY);
      if (!raw) return false;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return false;
      const oldVer = Number(parsed.version) || 1;
      const oldV40 = Number(parsed.v40SchemaVersion) || 0;
      state = migrateSaveData(parsed);
      if (oldVer < CURRENT_SAVE_VERSION || oldV40 < SCHEMA_VERSION_V10) {
        saveNow();
      }
      return true;
    } catch (err) {
      console.warn('[GameState] Failed to load save, using fresh state:', err);
      state = createDefaultState();
      return false;
    }
  }

  let saveTimer = null;
  function scheduleSave() {
    if (saveTimer) return;
    saveTimer = window.setTimeout(() => {
      saveTimer = null;
      saveNow();
    }, 350);
  }

  function saveNow() {
    try {
      window.localStorage.setItem(SAVE_KEY, JSON.stringify(state));
    } catch (err) {
      console.warn('[GameState] Save skipped:', err);
    }
  }

  load();

  function recordCatchToLogs(entry, isNewSpecies = false) {
    state.stats.caughtTotal = (state.stats.caughtTotal || 0) + 1;
    if (!state.stats.biggestCatch || entry.lengthCm > state.stats.biggestCatch.lengthCm) {
      state.stats.biggestCatch = {
        speciesId: entry.speciesId,
        lengthCm: entry.lengthCm,
        grade: entry.grade,
      };
    }

    if (!state.dailyLog || state.dailyLog.day !== state.day) {
      state.dailyLog = createEmptyDailyLog(state.day);
    }
    state.dailyLog.caughtCount += 1;
    if (isNewSpecies && !state.dailyLog.newSpecies.includes(entry.speciesId)) {
      state.dailyLog.newSpecies.push(entry.speciesId);
    }
    if (!state.dailyLog.biggest || entry.lengthCm > state.dailyLog.biggest.lengthCm) {
      state.dailyLog.biggest = {
        speciesId: entry.speciesId,
        lengthCm: entry.lengthCm,
        grade: entry.grade,
      };
    }
  }

  return {
    get data() {
      return state;
    },

    saveNow,
    scheduleSave,

    reset() {
      state = createDefaultState();
      saveNow();
      eventBus.emit('state:changed', state);
      eventBus.emit('aquarium:updated', state.aquariumFish);
    },

    setIslandName(rawName) {
      const next = sanitizeIslandName(rawName);
      state.islandName = next;
      eventBus.emit('island:renamed', { islandName: next });
      eventBus.emit('state:changed', state);
      saveNow();
      return next;
    },

    markIntroTourSeen() {
      if (state.introTourSeen) return false;
      state.introTourSeen = true;
      scheduleSave();
      return true;
    },

    exportSaveCode() {
      saveNow();
      return encodeSaveCode(state);
    },

    exportSaveJson() {
      saveNow();
      return JSON.stringify(state, null, 2);
    },

    importSaveData(rawInput) {
      const decoded = decodeSaveInput(rawInput);
      if (!decoded.ok) return decoded;
      state = migrateSaveData(decoded.data);
      saveNow();
      eventBus.emit('island:renamed', { islandName: state.islandName });
      eventBus.emit('aquarium:updated', state.aquariumFish);
      eventBus.emit('inventory:updated', state.inventory);
      eventBus.emit('state:changed', state);
      return {
        ok: true,
        format: decoded.format,
        islandName: state.islandName,
        day: state.day,
        coins: state.coins,
      };
    },

    setPlayerMode(mode) {
      if (state.playerMode === mode) return;
      const prev = state.playerMode;
      state.playerMode = mode;
      eventBus.emit('player:modeChanged', { prev, next: mode });
      eventBus.emit('state:changed', state);
      scheduleSave();
    },

    setInsideBuilding(buildingId) {
      if (state.insideBuildingId === buildingId) return;
      const prev = state.insideBuildingId;
      state.insideBuildingId = buildingId;
      eventBus.emit('building:occupancyChanged', { prev, next: buildingId });
      eventBus.emit('state:changed', state);
    },

    setWeather(presetKey, advanceDay = false) {
      state.weather = presetKey;
      if (advanceDay) {
        state.day += 1;
        state.cooking.activeBuff = null;
        state.stats.daysPlayed = Math.max(state.stats.daysPlayed || 1, state.day);
        state.dailyLog = createEmptyDailyLog(state.day);
        state.requests = { day: state.day, completedIds: [] };
        if (!state.reefs) state.reefs = { forageDay: state.day, collectedIds: [], bottlesFound: [] };
        state.reefs.forageDay = state.day;
        state.reefs.collectedIds = [];
      }
      eventBus.emit('world:weatherChanged', { weather: presetKey, day: state.day });
      eventBus.emit('state:changed', state);
      scheduleSave();
    },

    setClockMinute(minuteOfDay, persist = false) {
      state.clock.minuteOfDay = minuteOfDay;
      if (persist) scheduleSave();
    },

    setClockAutoAdvance(enabled) {
      state.clock.autoAdvance = Boolean(enabled);
      scheduleSave();
    },

    advanceCalendarDay(morningWeather = 'morning', minuteOfDay = 420) {
      state.day += 1;
      state.cooking.activeBuff = null;
      state.weather = morningWeather;
      state.clock.minuteOfDay = minuteOfDay;
      state.stats.daysPlayed = Math.max(state.stats.daysPlayed || 1, state.day);
      state.dailyLog = createEmptyDailyLog(state.day);
      state.requests = { day: state.day, completedIds: [] };
      if (!state.reefs) state.reefs = { forageDay: state.day, collectedIds: [], bottlesFound: [] };
      state.reefs.forageDay = state.day;
      state.reefs.collectedIds = [];
      eventBus.emit('world:weatherChanged', { weather: morningWeather, day: state.day });
      eventBus.emit('state:changed', state);
      saveNow();
    },

    markPostcardShown(day) {
      state.lastPostcardDay = day;
      scheduleSave();
    },

    getDailySummarySnapshot() {
      const log = state.dailyLog && state.dailyLog.day === state.day
        ? state.dailyLog
        : createEmptyDailyLog(state.day);
      return {
        ...log,
        day: state.day,
        coins: state.coins,
        echoPoints: state.echoPoints,
        dexCount: Object.keys(state.fishDex || {}).length,
        basketCount: state.inventory.filter((i) => i.kind === 'fish').length,
      };
    },

    recordCast() {
      state.stats.casts = (state.stats.casts || 0) + 1;
      scheduleSave();
    },

    setEquipment({ rodId, baitId }) {
      if (rodId) state.equipment.rodId = rodId;
      if (baitId) state.equipment.baitId = baitId;
      eventBus.emit('equipment:changed', state.equipment);
      eventBus.emit('state:changed', state);
      scheduleSave();
    },

    addFishToInventory(fishRecord) {
      const entry = {
        uid: `fish_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        kind: 'fish',
        caughtDay: state.day,
        ...fishRecord,
      };
      const prevDex = state.fishDex[entry.speciesId];
      const isNewSpecies = !prevDex || prevDex.caughtCount === 0;

      state.inventory.push(entry);

      const dex = prevDex || {
        caughtCount: 0,
        maxLengthCm: 0,
        bestGrade: '普通',
      };
      dex.caughtCount += 1;
      if (entry.lengthCm > dex.maxLengthCm) dex.maxLengthCm = entry.lengthCm;
      if (entry.grade === '王冠' || (entry.grade === '大物' && dex.bestGrade === '普通')) {
        dex.bestGrade = entry.grade;
      }
      state.fishDex[entry.speciesId] = dex;
      recordCatchToLogs(entry, isNewSpecies);

      eventBus.emit('fish:caught', { entry, isNewSpecies });
      eventBus.emit('inventory:updated', state.inventory);
      eventBus.emit('state:changed', state);
      scheduleSave();
      return entry;
    },

    recordReleasedFish(fishInfo) {
      const spId = fishInfo?.spec?.id || fishInfo?.speciesId;
      const len = fishInfo?.lengthCm || 20;
      const grade = fishInfo?.grade || '普通';
      const echo = fishInfo?.echo || 10;

      // Released fish ALSO count toward your Fish Compendium (cozy, zero punishment for releasing!)
      const prevDex = spId ? state.fishDex[spId] : null;
      const isNewSpecies = Boolean(spId && (!prevDex || prevDex.caughtCount === 0));
      if (spId) {
        const dex = prevDex || { caughtCount: 0, maxLengthCm: 0, bestGrade: '普通' };
        dex.caughtCount += 1;
        if (len > dex.maxLengthCm) dex.maxLengthCm = len;
        if (grade === '王冠' || (grade === '大物' && dex.bestGrade === '普通')) {
          dex.bestGrade = grade;
        }
        state.fishDex[spId] = dex;
      }

      recordCatchToLogs({ speciesId: spId, lengthCm: len, grade }, isNewSpecies);
      state.stats.released = (state.stats.released || 0) + 1;
      state.echoPoints = Math.max(0, state.echoPoints + echo);
      if (state.dailyLog && state.dailyLog.day === state.day) {
        state.dailyLog.releasedCount += 1;
        state.dailyLog.echoEarned += echo;
      }

      eventBus.emit('fish:released', { speciesId: spId, lengthCm: len, grade, echo, isNewSpecies });
      eventBus.emit('state:changed', state);
      scheduleSave();
    },

    getMaxAquariumFish() {
      return state.home?.sunroomBuilt
        ? SUNROOM_UPGRADE_SPEC.aquariumCapSunroom
        : SUNROOM_UPGRADE_SPEC.aquariumCapBase;
    },

    moveFishToAquarium(fishUid) {
      const idx = state.inventory.findIndex((item) => item.uid === fishUid && item.kind === 'fish');
      if (idx === -1) return false;
      const cap = state.home?.sunroomBuilt
        ? SUNROOM_UPGRADE_SPEC.aquariumCapSunroom
        : SUNROOM_UPGRADE_SPEC.aquariumCapBase;
      if (state.aquariumFish.length >= cap) return false;
      const [fish] = state.inventory.splice(idx, 1);
      state.aquariumFish.push(fish);
      eventBus.emit('inventory:updated', state.inventory);
      eventBus.emit('aquarium:updated', state.aquariumFish);
      eventBus.emit('state:changed', state);
      scheduleSave();
      return true;
    },

    removeFishFromAquarium(fishUid) {
      const idx = state.aquariumFish.findIndex((f) => f.uid === fishUid);
      if (idx === -1) return false;
      const [fish] = state.aquariumFish.splice(idx, 1);
      state.inventory.push({ ...fish, kind: 'fish' });
      eventBus.emit('inventory:updated', state.inventory);
      eventBus.emit('aquarium:updated', state.aquariumFish);
      eventBus.emit('state:changed', state);
      scheduleSave();
      return true;
    },

    addCoins(delta) {
      state.coins = Math.max(0, state.coins + delta);
      if (delta > 0 && state.dailyLog && state.dailyLog.day === state.day) {
        state.dailyLog.coinsEarned += delta;
      }
      eventBus.emit('state:changed', state);
      scheduleSave();
    },

    addEcho(delta) {
      state.echoPoints = Math.max(0, state.echoPoints + delta);
      if (delta > 0 && state.dailyLog && state.dailyLog.day === state.day) {
        state.dailyLog.echoEarned += delta;
      }
      eventBus.emit('state:changed', state);
      scheduleSave();
    },

    getStackCount(itemId) {
      return Math.max(0, Number(state.stacks?.[itemId]) || 0);
    },

    addStackItem(itemId, delta, opts = {}) {
      if (!state.stacks) state.stacks = {};
      const next = Math.max(0, (Number(state.stacks[itemId]) || 0) + delta);
      if (next === 0) delete state.stacks[itemId];
      else state.stacks[itemId] = next;
      if (!opts.silent) {
        eventBus.emit('state:changed', state);
        scheduleSave();
      }
      return next;
    },

    addBait(baitId, count = 1) {
      if (!baitId || count <= 0) return;
      state.equipment.baitCounts[baitId] = (state.equipment.baitCounts[baitId] || 0) + count;
      eventBus.emit('equipment:changed', state.equipment);
      eventBus.emit('state:changed', state);
      scheduleSave();
    },

    removeFishByUid(fishUid) {
      const idx = state.inventory.findIndex((item) => item.uid === fishUid && item.kind === 'fish');
      if (idx === -1) return null;
      const [fish] = state.inventory.splice(idx, 1);
      eventBus.emit('inventory:updated', state.inventory);
      eventBus.emit('state:changed', state);
      scheduleSave();
      return fish;
    },

    markTutorialStep(stepId) {
      if (!state.tutorial) state.tutorial = { done: [], dismissed: false };
      if (!Array.isArray(state.tutorial.done)) state.tutorial.done = [];
      if (state.tutorial.done.includes(stepId)) return false;
      state.tutorial.done.push(stepId);
      eventBus.emit('tutorial:updated', state.tutorial);
      scheduleSave();
      return true;
    },

    dismissTutorial() {
      if (!state.tutorial) state.tutorial = { done: [], dismissed: true };
      state.tutorial.dismissed = true;
      eventBus.emit('tutorial:updated', state.tutorial);
      scheduleSave();
    },

    sellFishFromInventory(fishUid, salePrice) {
      const idx = state.inventory.findIndex((item) => item.uid === fishUid && item.kind === 'fish');
      if (idx === -1) return null;
      const [fish] = state.inventory.splice(idx, 1);
      const earned = Math.max(1, Math.round(salePrice ?? fish.price ?? 20));
      state.coins += earned;
      if (state.dailyLog && state.dailyLog.day === state.day) {
        state.dailyLog.coinsEarned += earned;
      }
      eventBus.emit('fish:sold', { count: 1, totalEarned: earned, fishes: [fish] });
      eventBus.emit('inventory:updated', state.inventory);
      eventBus.emit('state:changed', state);
      scheduleSave();
      return { fish, earned };
    },

    sellAllFishFromInventory(getPriceFn) {
      const fishes = state.inventory.filter((item) => item.kind === 'fish');
      if (!fishes.length) return { count: 0, totalEarned: 0 };
      let totalEarned = 0;
      for (const f of fishes) {
        totalEarned += Math.max(1, Math.round(getPriceFn ? getPriceFn(f) : f.price ?? 20));
      }
      state.inventory = state.inventory.filter((item) => item.kind !== 'fish');
      state.coins += totalEarned;
      if (state.dailyLog && state.dailyLog.day === state.day) {
        state.dailyLog.coinsEarned += totalEarned;
      }
      eventBus.emit('fish:sold', { count: fishes.length, totalEarned, fishes });
      eventBus.emit('inventory:updated', state.inventory);
      eventBus.emit('state:changed', state);
      scheduleSave();
      return { count: fishes.length, totalEarned };
    },

    buyRod(rodSpec) {
      if (!rodSpec) return { ok: false, reason: '无效鱼竿' };
      if (state.equipment.ownedRods.includes(rodSpec.id)) {
        state.equipment.rodId = rodSpec.id;
        eventBus.emit('equipment:changed', state.equipment);
        eventBus.emit('state:changed', state);
        scheduleSave();
        return { ok: true, equippedOnly: true };
      }
      if (state.coins < rodSpec.price) {
        return { ok: false, reason: `贝币不足，还需要 ${rodSpec.price - state.coins} 贝币` };
      }
      state.coins -= rodSpec.price;
      state.equipment.ownedRods.push(rodSpec.id);
      state.equipment.rodId = rodSpec.id;
      eventBus.emit('shop:bought', { kind: 'rod', id: rodSpec.id, price: rodSpec.price });
      eventBus.emit('equipment:changed', state.equipment);
      eventBus.emit('state:changed', state);
      scheduleSave();
      return { ok: true, equippedOnly: false };
    },

    buyBaitPack(baitSpec, packSize = 5) {
      if (!baitSpec) return { ok: false, reason: '无效鱼饵' };
      const packPrice = baitSpec.price * packSize;
      if (state.coins < packPrice) {
        return { ok: false, reason: `贝币不足，还需要 ${packPrice - state.coins} 贝币` };
      }
      state.coins -= packPrice;
      state.equipment.baitCounts[baitSpec.id] = (state.equipment.baitCounts[baitSpec.id] || 0) + packSize;
      state.equipment.baitId = baitSpec.id;
      eventBus.emit('shop:bought', { kind: 'bait', id: baitSpec.id, price: packPrice });
      eventBus.emit('equipment:changed', state.equipment);
      eventBus.emit('state:changed', state);
      scheduleSave();
      return { ok: true, packPrice, packSize };
    },

    consumeActiveBait() {
      const id = state.equipment.baitId;
      const cur = state.equipment.baitCounts[id] || 0;
      if (cur > 0) {
        state.equipment.baitCounts[id] = cur - 1;
        // If specialty bait just ran out, gracefully fall back to dough if player has dough!
        if (cur - 1 === 0 && id !== 'bait_dough' && (state.equipment.baitCounts.bait_dough || 0) > 0) {
          state.equipment.baitId = 'bait_dough';
          eventBus.emit('ui:toast', {
            text: '当前特制鱼饵已用完，已自动切回「面团香饵」，去老周工坊可以补充哦！',
            portrait: 'npc_artisan',
            mood: 'neutral',
          });
        }
        eventBus.emit('state:changed', state);
        scheduleSave();
      }
    },

    updateBoatPose(x, z, yaw) {
      state.boatPose.x = Number(x.toFixed(2));
      state.boatPose.z = Number(z.toFixed(2));
      state.boatPose.yaw = Number(yaw.toFixed(3));
      scheduleSave();
    },

    setSetting(key, value) {
      if (!state.settings) state.settings = {};
      if (state.settings[key] === value) return;
      state.settings[key] = value;
      eventBus.emit('settings:changed', state.settings);
      scheduleSave();
    },

    setAudioSetting(patch) {
      if (!state.settings.audio) {
        state.settings.audio = { muted: false, master: 0.85, ambient: 0.72, sfx: 0.85, voice: 0.80 };
      }
      Object.assign(state.settings.audio, patch);
      state.settings.voiceMuted = Boolean(state.settings.audio.muted || state.settings.audio.voice <= 0.01);
      eventBus.emit('audio:settingsChanged', state.settings.audio);
      scheduleSave();
    },

    setVisualSeasonOverride(seasonKey = 'auto') {
      const allowed = ['auto', 'spring', 'summer', 'autumn', 'winter'];
      const next = allowed.includes(seasonKey) ? seasonKey : 'auto';
      if (!state.world) state.world = { visualSeasonOverride: 'auto' };
      if (state.world.visualSeasonOverride === next) return;
      state.world.visualSeasonOverride = next;
      eventBus.emit('world:seasonPreviewChanged', { seasonOverride: next });
      scheduleSave();
    },

    claimFestivalBadge(festivalId, day = state.day) {
      if (!festivalId) return { ok: false };
      if (!state.festivals) state.festivals = { claimedBadges: [], participatedDays: {} };
      const dayKey = `d${day}_${festivalId}`;
      if (state.festivals.participatedDays[dayKey]) {
        return { ok: false, alreadyClaimedToday: true };
      }
      state.festivals.participatedDays[dayKey] = true;
      const isNewBadge = !state.festivals.claimedBadges.includes(festivalId);
      if (isNewBadge) state.festivals.claimedBadges.push(festivalId);
      if (state.economy) {
        state.economy.decorationBadges = (state.economy.decorationBadges || 0) + 1;
      }
      eventBus.emit('sfx:sunriseChord');
      eventBus.emit('state:changed', state);
      saveNow();
      return { ok: true, isNewBadge, badgeCount: state.festivals.claimedBadges.length };
    },

    getReefCollectedMap() {
      if (!state.reefs) state.reefs = { forageDay: state.day, collectedIds: [], bottlesFound: [] };
      if (state.reefs.forageDay !== state.day) {
        state.reefs.forageDay = state.day;
        state.reefs.collectedIds = [];
      }
      const map = {};
      for (const id of state.reefs.collectedIds) map[id] = true;
      return map;
    },

    claimReefForage(reefSpec, economyEngine = null) {
      if (!reefSpec?.forageId) return { ok: false, reason: '无效礁石采集点' };
      if (!state.reefs) state.reefs = { forageDay: state.day, collectedIds: [], bottlesFound: [] };
      if (state.reefs.forageDay !== state.day) {
        state.reefs.forageDay = state.day;
        state.reefs.collectedIds = [];
      }
      if (state.reefs.collectedIds.includes(reefSpec.forageId)) {
        return { ok: false, alreadyCollected: true, reason: '今天的潮汐赠礼已经拾取过啦，明天涨潮再来吧！' };
      }

      state.reefs.collectedIds.push(reefSpec.forageId);
      const depositToStillwater = (goodId, qty) => {
        const econ = economyEngine?.getEcon?.();
        const wh = econ?.ports?.stillwater?.warehouse;
        if (!wh) return false;
        if (!wh[goodId]) wh[goodId] = { qty: 0, avgCost: 0, bondedQty: 0 };
        wh[goodId].qty = (wh[goodId].qty || 0) + qty;
        return true;
      };

      let bottleStory = null;
      let coinsAwarded = 0;
      let echoAwarded = 0;
      const goodsAwarded = {};

      if (reefSpec.forageKind === 'driftwood') {
        coinsAwarded = 28;
        if (depositToStillwater('timber', 1)) goodsAwarded.timber = 1;
        else coinsAwarded += 20;
        if (!Array.isArray(state.reefs.bottlesFound)) state.reefs.bottlesFound = [];
        const nextIdx = state.reefs.bottlesFound.length % DRIFTWOOD_BOTTLE_STORIES.length;
        if (!state.reefs.bottlesFound.includes(nextIdx)) {
          state.reefs.bottlesFound.push(nextIdx);
        }
        bottleStory = DRIFTWOOD_BOTTLE_STORIES[nextIdx];
      } else if (reefSpec.forageKind === 'quartz') {
        coinsAwarded = 32;
        if (depositToStillwater('cliff_ore', 1)) goodsAwarded.cliff_ore = 1;
        if (depositToStillwater('sea_salt', 1)) goodsAwarded.sea_salt = 1;
        if (!Object.keys(goodsAwarded).length) coinsAwarded += 24;
      } else if (reefSpec.forageKind === 'pearl') {
        coinsAwarded = 42;
        echoAwarded = 15;
        if (!state.stacks) state.stacks = {};
        state.stacks.seed_moonberry = (state.stacks.seed_moonberry || 0) + 1;
      }

      if (coinsAwarded > 0) {
        state.coins += coinsAwarded;
        if (state.dailyLog && state.dailyLog.day === state.day) {
          state.dailyLog.coinsEarned += coinsAwarded;
        }
      }
      if (echoAwarded > 0) {
        state.echoPoints += echoAwarded;
        if (state.dailyLog && state.dailyLog.day === state.day) {
          state.dailyLog.echoEarned += echoAwarded;
        }
      }

      if (economyEngine && Object.keys(goodsAwarded).length > 0) {
        eventBus.emit('economy:changed', economyEngine.getEcon());
      }
      eventBus.emit('reefs:foraged', {
        reefId: reefSpec.id,
        forageId: reefSpec.forageId,
        coinsAwarded,
        echoAwarded,
        goodsAwarded,
        bottleStory,
      });
      eventBus.emit('sfx:coin');
      eventBus.emit('state:changed', state);
      saveNow();
      return { ok: true, coinsAwarded, echoAwarded, goodsAwarded, bottleStory };
    },

    // ---- YOIsland v4.0-alpha Sandbox Materials, World & Modular Ship Helpers ----

    getSandboxMaterials() {
      if (!state.sandbox) state.sandbox = { materials: {} };
      if (!state.sandbox.materials || typeof state.sandbox.materials !== 'object') {
        state.sandbox.materials = {};
      }
      return { ...state.sandbox.materials };
    },

    getMaterialCount(matId) {
      return Math.max(0, Math.trunc(Number(state.sandbox?.materials?.[matId]) || 0));
    },

    addSandboxMaterial(matId, delta, opts = {}) {
      if (!matId || !Number.isFinite(Number(delta))) return 0;
      if (!state.sandbox) state.sandbox = { materials: {} };
      if (!state.sandbox.materials || typeof state.sandbox.materials !== 'object') {
        state.sandbox.materials = {};
      }
      const next = Math.max(0, Math.trunc((Number(state.sandbox.materials[matId]) || 0) + Number(delta)));
      state.sandbox.materials[matId] = next;
      if (!opts.silent) {
        eventBus.emit('sandbox:materialsChanged', state.sandbox.materials);
        eventBus.emit('state:changed', state);
        scheduleSave();
      }
      return next;
    },

    consumeSandboxMaterials(costInput) {
      const entries = Array.isArray(costInput)
        ? costInput.map((r) => [r.itemId, Math.max(0, Math.trunc(Number(r.count) || 0))])
        : Object.entries(costInput || {}).map(([k, v]) => [k, Math.max(0, Math.trunc(Number(v) || 0))]);
      if (!state.sandbox) state.sandbox = { materials: {} };
      if (!state.sandbox.materials) state.sandbox.materials = {};
      for (const [matId, need] of entries) {
        if (need <= 0) continue;
        if ((Number(state.sandbox.materials[matId]) || 0) < need) return false;
      }
      for (const [matId, need] of entries) {
        if (need <= 0) continue;
        state.sandbox.materials[matId] = Math.max(0, (Number(state.sandbox.materials[matId]) || 0) - need);
      }
      eventBus.emit('sandbox:materialsChanged', state.sandbox.materials);
      eventBus.emit('state:changed', state);
      scheduleSave();
      return true;
    },

    refundSandboxMaterials(refundInput) {
      const entries = Array.isArray(refundInput)
        ? refundInput.map((r) => [r.itemId, Math.max(0, Math.trunc(Number(r.count) || 0))])
        : Object.entries(refundInput || {}).map(([k, v]) => [k, Math.max(0, Math.trunc(Number(v) || 0))]);
      if (!state.sandbox) state.sandbox = { materials: {} };
      if (!state.sandbox.materials) state.sandbox.materials = {};
      let refundedAny = false;
      for (const [matId, qty] of entries) {
        if (qty <= 0) continue;
        state.sandbox.materials[matId] = (Number(state.sandbox.materials[matId]) || 0) + qty;
        refundedAny = true;
      }
      if (refundedAny) {
        eventBus.emit('sandbox:materialsChanged', state.sandbox.materials);
        eventBus.emit('state:changed', state);
        scheduleSave();
      }
      return refundedAny;
    },

    getActiveTool() {
      return state.sandbox?.activeToolId || 'fishing_rod';
    },

    setActiveTool(toolId) {
      if (!toolId) return 'fishing_rod';
      if (!state.sandbox) state.sandbox = { materials: {} };
      if (state.sandbox.activeToolId === toolId) return toolId;
      state.sandbox.activeToolId = toolId;
      eventBus.emit('sandbox:toolChanged', { toolId });
      eventBus.emit('state:changed', state);
      scheduleSave();
      return toolId;
    },

    getWorldSeed() {
      return Number(state.world?.seed ?? state.worldSeed) || 20260401;
    },

    getDiscoveredIslands() {
      const list = state.world?.discoveredIslands;
      return Array.isArray(list) && list.length > 0 ? [...list] : ['stillwater_bay'];
    },

    markDiscoveredIsland(islandId) {
      if (!islandId || typeof islandId !== 'string') return false;
      if (!state.world) state.world = { visualSeasonOverride: 'auto', discoveredIslands: ['stillwater_bay'] };
      if (!Array.isArray(state.world.discoveredIslands)) {
        state.world.discoveredIslands = ['stillwater_bay'];
      }
      if (state.world.discoveredIslands.includes(islandId)) return false;
      state.world.discoveredIslands.push(islandId);
      eventBus.emit('world:islandDiscovered', { islandId, discoveredIslands: [...state.world.discoveredIslands] });
      eventBus.emit('state:changed', state);
      scheduleSave();
      return true;
    },

    getActiveShipBlueprint() {
      return state.ships?.activeBlueprint
        ? structuredClone(state.ships.activeBlueprint)
        : structuredClone(STARTER_RAFT_BLUEPRINT);
    },

    setActiveShipBlueprint(blueprint, { useModular = true } = {}) {
      if (!blueprint || typeof blueprint !== 'object') return false;
      if (!state.ships) {
        state.ships = { activeBlueprint: structuredClone(STARTER_RAFT_BLUEPRINT), blueprints: [], shipyardTier: 1 };
      }
      state.ships.activeBlueprint = structuredClone(blueprint);
      state.ships.useModularShip = Boolean(useModular);
      eventBus.emit('ships:changed', state.ships);
      eventBus.emit('state:changed', state);
      saveNow();
      return true;
    },

    isUsingModularShip() {
      return Boolean(state.ships?.useModularShip);
    },

    setUseModularShip(enabled) {
      if (!state.ships) {
        state.ships = { activeBlueprint: structuredClone(STARTER_RAFT_BLUEPRINT), blueprints: [], shipyardTier: 1 };
      }
      state.ships.useModularShip = Boolean(enabled);
      eventBus.emit('ships:changed', state.ships);
      eventBus.emit('state:changed', state);
      scheduleSave();
      return state.ships.useModularShip;
    },

    getShipBlueprints() {
      return Array.isArray(state.ships?.blueprints) ? structuredClone(state.ships.blueprints) : [];
    },

    saveShipBlueprint(blueprint) {
      if (!blueprint || typeof blueprint !== 'object') return false;
      if (!state.ships) {
        state.ships = { activeBlueprint: structuredClone(STARTER_RAFT_BLUEPRINT), blueprints: [], shipyardTier: 1 };
      }
      if (!Array.isArray(state.ships.blueprints)) state.ships.blueprints = [];
      const copy = structuredClone(blueprint);
      const idx = state.ships.blueprints.findIndex((bp) => bp && bp.name === copy.name);
      if (idx >= 0) state.ships.blueprints[idx] = copy;
      else state.ships.blueprints.push(copy);
      eventBus.emit('ships:changed', state.ships);
      eventBus.emit('state:changed', state);
      saveNow();
      return true;
    },

    getShipyardTier() {
      return Math.max(1, Math.min(3, Math.trunc(Number(state.ships?.shipyardTier) || 1)));
    },

    setShipyardTier(tier) {
      const next = Math.max(1, Math.min(3, Math.trunc(Number(tier) || 1)));
      if (!state.ships) {
        state.ships = { activeBlueprint: structuredClone(STARTER_RAFT_BLUEPRINT), blueprints: [], shipyardTier: next, cargo: [] };
      } else {
        state.ships.shipyardTier = next;
      }
      eventBus.emit('ships:changed', state.ships);
      eventBus.emit('state:changed', state);
      scheduleSave();
      return next;
    },

    hasClaimedStarterGift() {
      return Boolean(state.sandbox?.starterGiftClaimed);
    },

    claimStarterGift(giftMaterials = {}) {
      if (!state.sandbox) state.sandbox = { materials: {} };
      if (state.sandbox.starterGiftClaimed) return false;
      state.sandbox.starterGiftClaimed = true;
      if (!state.sandbox.materials) state.sandbox.materials = {};
      for (const [k, v] of Object.entries(giftMaterials || {})) {
        const qty = Math.max(0, Math.trunc(Number(v) || 0));
        if (qty > 0) state.sandbox.materials[k] = (Number(state.sandbox.materials[k]) || 0) + qty;
      }
      eventBus.emit('sandbox:materialsChanged', state.sandbox.materials);
      eventBus.emit('state:changed', state);
      saveNow();
      return true;
    },

    getActiveSeedId() {
      return state.sandbox?.activeSeedId || 'seed_flax';
    },

    setActiveSeedId(seedId) {
      if (!seedId) return 'seed_flax';
      if (!state.sandbox) state.sandbox = { materials: {} };
      state.sandbox.activeSeedId = seedId;
      eventBus.emit('sandbox:seedChanged', { seedId });
      eventBus.emit('state:changed', state);
      scheduleSave();
      return seedId;
    },

    getShipCargo() {
      if (!state.ships) state.ships = { activeBlueprint: structuredClone(STARTER_RAFT_BLUEPRINT), blueprints: [], shipyardTier: 1, cargo: [] };
      if (!Array.isArray(state.ships.cargo)) state.ships.cargo = [];
      return state.ships.cargo;
    },

    getShipCargoSummary(maxSlots = 12) {
      const slots = this.getShipCargo();
      const cap = Math.max(0, Math.trunc(Number(maxSlots) || 0));
      let totalItems = 0;
      let totalMass = 0;
      for (const s of slots) {
        if (!s?.itemId || !(s.count > 0)) continue;
        totalItems += s.count;
        const unitMass = Number(getMaterialSpec(s.itemId)?.mass) || 0.5;
        totalMass += s.count * unitMass * 0.25;
      }
      return {
        usedSlots: slots.length,
        maxSlots: cap,
        totalItems,
        totalMass: Math.round(totalMass * 100) / 100,
        isFull: cap <= 0 || (slots.length >= cap && slots.every((s) => s.count >= 64)),
        slots: slots.map((s) => ({ itemId: s.itemId, count: s.count })),
      };
    },

    depositShipCargo(itemId, count = 1, maxSlots = 12) {
      const cap = Math.max(0, Math.trunc(Number(maxSlots) || 0));
      const qty = Math.max(0, Math.trunc(Number(count) || 0));
      if (!itemId || qty <= 0 || cap <= 0) {
        return { accepted: false, deposited: 0, remaining: qty, usedSlots: this.getShipCargo().length, totalMass: this.getShipCargoSummary(cap).totalMass };
      }
      const slots = this.getShipCargo();
      const stackLimit = 64;
      let remaining = qty;
      let deposited = 0;
      for (const s of slots) {
        if (remaining <= 0) break;
        if (s.itemId === itemId && s.count < stackLimit) {
          const add = Math.min(remaining, stackLimit - s.count);
          s.count += add;
          deposited += add;
          remaining -= add;
        }
      }
      while (remaining > 0 && slots.length < cap) {
        const add = Math.min(remaining, stackLimit);
        slots.push({ itemId, count: add });
        deposited += add;
        remaining -= add;
      }
      if (deposited > 0) {
        eventBus.emit('ships:cargoChanged', this.getShipCargoSummary(cap));
        eventBus.emit('state:changed', state);
        scheduleSave();
      }
      const summary = this.getShipCargoSummary(cap);
      return {
        accepted: deposited > 0,
        deposited,
        remaining,
        usedSlots: summary.usedSlots,
        totalMass: summary.totalMass,
      };
    },

    unloadShipCargoToPouch() {
      const slots = this.getShipCargo();
      if (!slots.length) return { ok: false, items: [], totalItems: 0 };
      const merged = new Map();
      let totalItems = 0;
      for (const s of slots) {
        if (!s?.itemId || !(s.count > 0)) continue;
        merged.set(s.itemId, (merged.get(s.itemId) || 0) + s.count);
        totalItems += s.count;
      }
      state.ships.cargo = [];
      const items = Array.from(merged.entries()).map(([itemId, count]) => ({ itemId, count }));
      this.refundSandboxMaterials(items);
      eventBus.emit('ships:cargoChanged', this.getShipCargoSummary(0));
      saveNow();
      return { ok: totalItems > 0, items, totalItems };
    },

    upgradeShipyardTier(targetTier = null) {
      const cur = this.getShipyardTier();
      const next = targetTier ? Math.trunc(Number(targetTier)) : cur + 1;
      if (next <= cur || next > 3) return { ok: false, reason: 'max_or_invalid_tier', tier: cur };
      const spec = SHIPYARD_UPGRADE_COSTS[next];
      if (!spec) return { ok: false, reason: 'missing_upgrade_spec', tier: cur };
      if ((Number(state.coins) || 0) < spec.coins) {
        return { ok: false, reason: 'insufficient_coins', needCoins: spec.coins, tier: cur };
      }
      const mats = this.getSandboxMaterials();
      for (const m of spec.materials) {
        if ((Number(mats[m.itemId]) || 0) < m.count) {
          return { ok: false, reason: 'insufficient_materials', missingItemId: m.itemId, tier: cur };
        }
      }
      if (!this.consumeSandboxMaterials(spec.materials)) {
        return { ok: false, reason: 'consume_failed', tier: cur };
      }
      state.coins = Math.max(0, (Number(state.coins) || 0) - spec.coins);
      this.setShipyardTier(next);
      saveNow();
      return { ok: true, tier: next, spec };
    },
  };
}
