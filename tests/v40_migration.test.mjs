import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  SCHEMA_VERSION_V10,
  CHUNK_SIZE,
  ISLAND_GRID_METERS,
  SHIPYARD_GRID_METERS,
  DEFAULT_YOISLAND_NAME,
  STARTER_VILLAGE_ID,
  S1_S2_UNLOCKED_PARTS,
  MIGRATION_STARTER_MATERIALS,
  STARTER_RAFT_BLUEPRINT,
  getLegacyFarmPlotWorldCoord,
  migrateSaveV9ToV10,
} from '../src/save/migrateV9toV10.js';
import {
  DEFAULT_ISLAND_NAME,
  MAX_ISLAND_NAME_LEN,
  encodeSaveCode,
  decodeSaveInput,
} from '../src/core/saveCodec.js';
import { createGameState, CURRENT_SAVE_VERSION } from '../src/core/gameState.js';
import { createEventBus } from '../src/core/eventBus.js';
import { FARM_PLOT_SPEC } from '../src/world/layout.js';
import { getMaterialSpec, getPartSpec } from '../src/sandbox/partRegistry.js';
import { normalizeShipDesign } from '../src/ships/shipGrid.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(__dirname, '..');

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
    clear: () => map.clear(),
  };
}

function buildVeteranV9Save() {
  const prevWin = globalThis.window;
  globalThis.window = {
    localStorage: createMemoryStorage(),
    setTimeout: (fn) => {
      fn();
      return 1;
    },
    clearTimeout: () => {},
  };
  try {
    const bus = createEventBus();
    const gs = createGameState(bus);
    const s = structuredClone(gs.data);
    assert.equal(s.version, CURRENT_SAVE_VERSION);
    s.worldSeed = 778899;
    s.day = 42;
    s.islandName = '星海微风湾';
    s.coins = 18450;
    s.echoPoints = 315;
    s.fishDex = {
      stillwater_koi: { caughtCount: 14, maxLengthCm: 64, bestGrade: '王冠' },
      bluefin_tuna: { caughtCount: 3, maxLengthCm: 198, bestGrade: '大物' },
    };
    s.inventory = [
      {
        uid: 'fish_vet_1',
        kind: 'fish',
        speciesId: 'stillwater_koi',
        lengthCm: 64,
        sizeRatio: 1.48,
        grade: '王冠',
        caughtDay: 41,
        price: 420,
      },
      {
        uid: 'fish_vet_2',
        kind: 'fish',
        speciesId: 'bluefin_tuna',
        lengthCm: 198,
        sizeRatio: 1.32,
        grade: '大物',
        caughtDay: 42,
        price: 780,
      },
    ];
    s.stacks = {
      seed_wheat: 11,
      seed_moonberry: 4,
      crop_tomato: 9,
      item_fish_fertilizer: 7,
    };
    s.equipment = {
      rodId: 'rod_coral',
      baitId: 'bait_glow',
      ownedRods: ['rod_bamboo', 'rod_cedar', 'rod_coral'],
      baitCounts: {
        bait_dough: 24,
        bait_shrimp: 12,
        bait_lure: 8,
        bait_glow: 6,
      },
    };
    s.npcs.npc_market = { friendship: 85, lastTalkDay: 42, lastGiftDay: 41, flags: ['best_friend'] };
    s.npcs.npc_artisan = { friendship: 62, lastTalkDay: 40, lastGiftDay: 39, flags: ['gift_rod'] };
    s.npcFriendship = { npc_market: 85, npc_artisan: 62, npc_lighthouse: 48 };
    s.home = {
      sunroomBuilt: true,
      sunroomBuiltDay: 26,
      ownedFurniture: {
        furn_oak_table: 2,
        furn_hearth_stove: 1,
        furn_sakura_bonsai: 1,
      },
      placedFurniture: [
        { uid: 'f1', itemId: 'furn_hearth_stove', x: 0.5, z: -0.75, rot: 0 },
        { uid: 'f2', itemId: 'furn_sakura_bonsai', x: 3.25, z: 0.25, rot: 2 },
      ],
      greenhousePots: [
        { slot: 0, cropId: 'moonberry', growthDays: 2, watered: true },
        { slot: 1, cropId: 'tomato', growthDays: 2, watered: false },
      ],
    };
    s.aquariumFish = [
      {
        uid: 'aq_crown_1',
        speciesId: 'stillwater_koi',
        lengthCm: 61,
        sizeRatio: 1.42,
        grade: '王冠',
        caughtDay: 19,
      },
    ];
    s.cooking = {
      unlockedRecipes: [
        'dish_seafood_chowder',
        'dish_grilled_bream',
        'dish_moonberry_tart',
      ],
      dishes: { dish_seafood_chowder: 3, dish_moonberry_tart: 2 },
      activeBuff: { day: 42, kind: 'fishing_bite', value: 0.18 },
      mealsCooked: 29,
      commissions: { d42_chef: { done: true } },
    };
    s.festivals = {
      claimedBadges: ['spring_tide', 'summer_lantern', 'autumn_harvest'],
      participatedDays: { d28_spring_tide: true, d58_summer_lantern: true },
    };
    s.world = { visualSeasonOverride: 'autumn' };

    // Populate diverse legacy farm plots (tilled, planted sprout, watered mid-growth, ripe fertilized, untouched grass)
    s.farmPlots[0] = {
      index: 0,
      soilState: 'tilled',
      cropId: null,
      growthDays: 0,
      growthStage: 0,
      plantedDay: null,
      lastWateredDay: null,
      fertilized: false,
    };
    s.farmPlots[1] = {
      index: 1,
      soilState: 'watered',
      cropId: 'wheat',
      growthDays: 0,
      growthStage: 1,
      plantedDay: 42,
      lastWateredDay: 42,
      fertilized: false,
    };
    s.farmPlots[5] = {
      index: 5,
      soilState: 'watered',
      cropId: 'tomato',
      growthDays: 1,
      growthStage: 2,
      plantedDay: 41,
      lastWateredDay: 42,
      fertilized: true,
    };
    s.farmPlots[11] = {
      index: 11,
      soilState: 'tilled',
      cropId: 'moonberry',
      growthDays: 3,
      growthStage: 3,
      plantedDay: 39,
      lastWateredDay: 41,
      fertilized: true,
    };
    return s;
  } finally {
    globalThis.window = prevWin;
  }
}

test('v4.0 migration: preserves 100% of legacy v9 player fields losslessly and never mutates input', () => {
  const v9 = buildVeteranV9Save();
  const snapshotBefore = structuredClone(v9);

  const v10 = migrateSaveV9ToV10(v9);

  // Input must never be mutated
  assert.deepStrictEqual(v9, snapshotBefore);

  // Schema bumped to v10
  assert.equal(v10.version, SCHEMA_VERSION_V10);
  assert.equal(v10.version, 10);

  // Every single legacy field preserved 100% verbatim
  assert.equal(v10.coins, 18450);
  assert.equal(v10.echoPoints, 315);
  assert.equal(v10.day, 42);
  assert.equal(v10.islandName, '星海微风湾');
  assert.deepStrictEqual(v10.fishDex, snapshotBefore.fishDex);
  assert.deepStrictEqual(v10.inventory, snapshotBefore.inventory);
  assert.deepStrictEqual(v10.stacks, snapshotBefore.stacks);
  assert.deepStrictEqual(v10.equipment, snapshotBefore.equipment);
  assert.deepStrictEqual(v10.npcs, snapshotBefore.npcs);
  assert.deepStrictEqual(v10.npcFriendship, snapshotBefore.npcFriendship);
  assert.deepStrictEqual(v10.home, snapshotBefore.home);
  assert.deepStrictEqual(v10.aquariumFish, snapshotBefore.aquariumFish);
  assert.deepStrictEqual(v10.cooking, snapshotBefore.cooking);
  assert.deepStrictEqual(v10.festivals, snapshotBefore.festivals);
  assert.deepStrictEqual(v10.economy, snapshotBefore.economy);

  // World slice preserves seed & visualSeasonOverride while initializing v10 open sea fields
  assert.equal(v10.worldSeed, 778899);
  assert.equal(v10.world.seed, 778899);
  assert.equal(v10.world.chunkSize, CHUNK_SIZE);
  assert.equal(v10.world.visualSeasonOverride, 'autumn');
  assert.equal(v10.world.starterVillage, STARTER_VILLAGE_ID);
  assert.deepStrictEqual(v10.world.discoveredIslands, ['stillwater_bay']);

  // Ships slice initialized with canonical 0.5m starter raft & empty blueprint library
  assert.equal(v10.ships.activeBlueprint.id, STARTER_RAFT_BLUEPRINT.id);
  assert.equal(v10.ships.activeBlueprint.tier, 1);
  assert.equal(SHIPYARD_GRID_METERS, 0.5);
  assert.ok(v10.ships.activeBlueprint.modules.some((m) => m.layer === 0 && m.moduleId === 'raft_plank'));
  assert.ok(v10.ships.activeBlueprint.modules.some((m) => m.layer === 1 && m.moduleId === 'oar_seat'));
  const normalizedShip = normalizeShipDesign(v10.ships.activeBlueprint);
  assert.equal(normalizedShip.tier, 1);
  assert.equal(normalizedShip.modules.length, STARTER_RAFT_BLUEPRINT.modules.length);
  assert.deepStrictEqual(v10.ships.blueprints, []);

  // Sandbox slice initialized on 1m grid with S1/S2 basics and starter material pouch
  assert.equal(v10.sandbox.gridGranularity, ISLAND_GRID_METERS);
  for (const partId of S1_S2_UNLOCKED_PARTS) {
    assert.ok(v10.sandbox.unlockedParts.includes(partId), `Missing S1/S2 part: ${partId}`);
    assert.ok(getPartSpec(partId), `Part ${partId} must exist in partRegistry.js`);
  }
  assert.deepStrictEqual(v10.sandbox.materials, { ...MIGRATION_STARTER_MATERIALS });
  for (const matId of Object.keys(v10.sandbox.materials)) {
    assert.ok(getMaterialSpec(matId), `Starter material ${matId} must exist in partRegistry.js`);
  }

  // Save code round-trip works seamlessly on migrated v10 save
  const code = encodeSaveCode(v10);
  const decoded = decodeSaveInput(code);
  assert.equal(decoded.ok, true);
  assert.deepStrictEqual(decoded.data, v10);
});

test('v4.0 migration: converts legacy 12 farmPlots & farm.plots losslessly at real South Bay coordinates', () => {
  const v9 = buildVeteranV9Save();
  const v10 = migrateSaveV9ToV10(v9);

  // Only the 4 active plots (indices 0, 1, 5, 11) are converted; 8 untouched grass plots are skipped
  const plots = v10.sandbox.initialTilledPlots;
  assert.equal(plots.length, 4);

  const byLegacyIdx = new Map(plots.map((p) => [p.legacyIndex, p]));

  // Plot 0: tilled empty soil
  const p0 = byLegacyIdx.get(0);
  assert.equal(p0.soilState, 'tilled');
  assert.equal(p0.watered, false);
  assert.equal(p0.cropId, null);
  assert.equal(p0.ripe, false);

  // Plot 1: watered fresh wheat sprout
  const p1 = byLegacyIdx.get(1);
  assert.equal(p1.soilState, 'watered');
  assert.equal(p1.watered, true);
  assert.equal(p1.cropId, 'wheat');
  assert.equal(p1.growthDays, 0);
  assert.equal(p1.growthStage, 1);
  assert.equal(p1.plantedDay, 42);
  assert.equal(p1.lastWateredDay, 42);
  assert.equal(p1.ripe, false);

  // Plot 5: watered fertilized mid-growth tomato
  const p5 = byLegacyIdx.get(5);
  assert.equal(p5.soilState, 'watered');
  assert.equal(p5.cropId, 'tomato');
  assert.equal(p5.growthDays, 1);
  assert.equal(p5.growthStage, 2);
  assert.equal(p5.fertilized, true);
  assert.equal(p5.ripe, false);

  // Plot 11: ripe fertilized moonberry
  const p11 = byLegacyIdx.get(11);
  assert.equal(p11.soilState, 'tilled');
  assert.equal(p11.cropId, 'moonberry');
  assert.equal(p11.growthDays, 3);
  assert.equal(p11.growthStage, 3);
  assert.equal(p11.fertilized, true);
  assert.equal(p11.ripe, true);

  // Verify ALL 12 plots converted together occupy 12 strictly unique 1m cells centered on South Bay FARM_PLOT_SPEC
  const all12Save = {
    version: 9,
    worldSeed: 123456,
    farm: {
      plots: Array.from({ length: 12 }, (_, idx) => ({
        index: idx,
        soilState: idx % 2 === 0 ? 'watered' : 'tilled',
        cropId: idx % 3 === 0 ? 'wheat' : 'radish',
        growthDays: idx % 3 === 0 ? 1 : 2,
        plantedDay: 10,
        lastWateredDay: 11,
        fertilized: idx === 7,
      })),
    },
  };
  const migratedAll12 = migrateSaveV9ToV10(all12Save);
  assert.equal(migratedAll12.sandbox.initialTilledPlots.length, 12);

  const uniqueCoords = new Set();
  let sumX = 0;
  let sumZ = 0;
  for (const p of migratedAll12.sandbox.initialTilledPlots) {
    const key = `${p.wx},${p.wy},${p.wz}`;
    assert.ok(!uniqueCoords.has(key), `Duplicate 1m world cell coordinate: ${key}`);
    uniqueCoords.add(key);
    assert.equal(p.wy, 1);
    assert.equal(p.chunkX, 0);
    assert.equal(p.chunkZ, 0);
    assert.equal(p.ripe, true, `Plot ${p.legacyIndex} should be detected as ripe`);
    assert.equal(p.growthStage, 3);
    sumX += p.wx;
    sumZ += p.wz;
  }
  const meanX = sumX / 12;
  const meanZ = sumZ / 12;
  assert.ok(
    Math.abs(meanX - FARM_PLOT_SPEC.x) <= 0.5,
    `Migrated farm center X (${meanX}) must stay aligned to South Bay FARM_PLOT_SPEC.x (${FARM_PLOT_SPEC.x})`
  );
  assert.ok(
    Math.abs(meanZ - FARM_PLOT_SPEC.z) <= 0.5,
    `Migrated farm center Z (${meanZ}) must stay aligned to South Bay FARM_PLOT_SPEC.z (${FARM_PLOT_SPEC.z})`
  );

  // Confirm helper coordinates match directly
  const c0 = getLegacyFarmPlotWorldCoord(0);
  const c11 = getLegacyFarmPlotWorldCoord(11);
  assert.deepStrictEqual(c0, { wx: -4, wy: 1, wz: -25, chunkX: 0, chunkZ: 0 });
  assert.deepStrictEqual(c11, { wx: -1, wy: 1, wz: -23, chunkX: 0, chunkZ: 0 });
});

test('v4.0 migration: upgrades default/unset islandName to YOIsland · 静水湾 while preserving custom names', () => {
  assert.ok(DEFAULT_YOISLAND_NAME.length <= MAX_ISLAND_NAME_LEN);
  assert.equal(DEFAULT_YOISLAND_NAME, 'YOIsland · 静水湾');

  // Legacy default & unset names upgrade cleanly to YOIsland · 静水湾
  for (const rawName of [undefined, null, '', '   ', DEFAULT_ISLAND_NAME]) {
    const res = migrateSaveV9ToV10({ version: 9, worldSeed: 42, islandName: rawName });
    assert.equal(res.islandName, DEFAULT_YOISLAND_NAME, `Expected upgrade for rawName=${String(rawName)}`);
  }

  // Custom player island names are preserved 100% verbatim
  for (const custom of ['晴空珊瑚岛', 'Sunny Cove', '小黑的秘密湾']) {
    const res = migrateSaveV9ToV10({ version: 9, worldSeed: 42, islandName: custom });
    assert.equal(res.islandName, custom);
  }
  // Leading/trailing whitespace trimmed cleanly without replacing custom name
  assert.equal(
    migrateSaveV9ToV10({ version: 9, worldSeed: 42, islandName: '  琥珀暖灯港  ' }).islandName,
    '琥珀暖灯港'
  );
});

test('v4.0 migration: 100% idempotent across fresh v9, veteran v9, edited v10, and empty saves', () => {
  const veteranV9 = buildVeteranV9Save();
  const once = migrateSaveV9ToV10(veteranV9);
  const twice = migrateSaveV9ToV10(once);
  const thrice = migrateSaveV9ToV10(twice);

  assert.deepStrictEqual(twice, once);
  assert.deepStrictEqual(thrice, once);

  // Minimal / null inputs are also deterministic and 100% idempotent
  const emptyOnce = migrateSaveV9ToV10({});
  const emptyTwice = migrateSaveV9ToV10(emptyOnce);
  assert.deepStrictEqual(emptyTwice, emptyOnce);

  const nullOnce = migrateSaveV9ToV10(null);
  const nullTwice = migrateSaveV9ToV10(nullOnce);
  assert.deepStrictEqual(nullTwice, nullOnce);

  // An already-v10 save where the player spent materials, discovered islands, built custom ships,
  // and harvested/cleared initialTilledPlots must NOT be overwritten or re-granted starter pouches!
  const activeV10 = structuredClone(once);
  activeV10.sandbox.materials = {};
  activeV10.sandbox.initialTilledPlots = [];
  activeV10.sandbox.unlockedParts.push('windmill', 'wind_pump');
  activeV10.world.discoveredIslands.push('pinewave_isle', 'whitecliff_isle');
  activeV10.ships.blueprints.push({ version: 1, id: 'my_scout', name: '疾风小艇', tier: 1, modules: [] });

  const reMigratedV10 = migrateSaveV9ToV10(activeV10);
  assert.deepStrictEqual(reMigratedV10, activeV10);
  assert.deepStrictEqual(reMigratedV10.sandbox.materials, {});
  assert.deepStrictEqual(reMigratedV10.sandbox.initialTilledPlots, []);
  assert.deepStrictEqual(reMigratedV10.world.discoveredIslands, [
    'stillwater_bay',
    'pinewave_isle',
    'whitecliff_isle',
  ]);
  assert.equal(reMigratedV10.ships.blueprints.length, 1);
});

test('v4.0 GDD rebrand finalization: official YOIsland naming, gameClock sleep rule & all 5 finalized decisions', () => {
  const gddPath = path.join(PROJECT_ROOT, 'docs', 'GDD_V4_TIDECRAFT.md');
  const text = fs.readFileSync(gddPath, 'utf8');

  // Title, header & status
  assert.match(text, /^# 《YOIsland（YourOwnIsland）》完整游戏设计文档（GDD v4\.0）/m);
  assert.ok(text.includes('v4.0 正式定案'), 'GDD status must be v4.0 正式定案');
  assert.ok(text.includes('静水湾'), 'GDD must preserve 静水湾 as starter village');

  // Section 5.7 sleep catch-up strictly tied to gameClock elapsed sleep time + chest capacity
  assert.ok(text.includes('gameClock'), 'Section 5.7 must reference gameClock');
  assert.ok(text.includes('sleepMinuteOfDay') && text.includes('wakeMinuteOfDay'));
  assert.ok(text.includes('1440'), 'Section 5.7 must specify midnight 1440-minute wrap');
  assert.ok(text.includes('严禁'), 'Section 5.7 must prohibit hardcoded sleep constants');

  // Section 16: all 5 decisions explicitly marked ✅ 已定案
  const sec16Idx = text.indexOf('## 16.');
  assert.ok(sec16Idx !== -1, 'Section 16 must exist');
  const sec16 = text.slice(sec16Idx);
  const decidedMatches = sec16.match(/✅ 已定案/g) || [];
  assert.ok(decidedMatches.length >= 5, `Expected all 5 decisions marked ✅ 已定案, found ${decidedMatches.length}`);
  assert.ok(sec16.includes('YOIsland'));
  assert.ok(sec16.includes('1m') && sec16.includes('0.5m'));
  assert.ok(sec16.includes('v4.2') && sec16.includes('70%'));
  assert.ok(sec16.includes('松涛木岛') && sec16.includes('白崖矿岛'));
});
