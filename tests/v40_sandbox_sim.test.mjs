import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';

import {
  CHUNK_SIZE,
  HAND_TOOLS,
  FREE_BUILD_STRUCTURES,
  CONTRAPTION_PARTS,
  ALL_PARTS,
  getPartSpec,
  getPartRecipe,
  getToolSpec,
} from '../src/sandbox/partRegistry.js';
import {
  createBuildGrid,
  keyFromWorld,
  worldFromKey,
} from '../src/sandbox/buildGrid.js';
import {
  DEFAULT_REGROW_DAYS,
  harvestResourceNode,
  isNodeAvailable,
  createGatheringTracker,
} from '../src/sandbox/gatheringSystem.js';
import { getTideState, getWindState, getEnvironmentAt } from '../src/sim/tides.js';
import { createPowerNet } from '../src/sim/powerNet.js';
import { createWaterSim, MAX_WATER_LEVEL } from '../src/sim/waterSim.js';
import { createItemTransport, getChestSummary } from '../src/sim/itemTransport.js';
import {
  createSimScheduler,
  computeElapsedSleepMinutes,
  TICK_BUDGET_MS,
} from '../src/sim/SimScheduler.js';
import {
  createBuildModeRenderer,
  getBuildModeCameraPose,
} from '../src/sandbox/buildModeRenderer.js';

test('M1/M2 Part Registry: 5 hand tools, 4 structures, and exact 9 M2 contraption parts', () => {
  assert.equal(CHUNK_SIZE, 128);
  assert.equal(HAND_TOOLS.length, 5);
  assert.deepEqual(
    HAND_TOOLS.map((t) => t.id),
    ['axe', 'pickaxe', 'hoe', 'bucket', 'fishing_rod']
  );

  assert.equal(FREE_BUILD_STRUCTURES.length, 4);
  assert.deepEqual(
    FREE_BUILD_STRUCTURES.map((s) => s.id),
    ['tilled_soil', 'wood_pier_tile', 'stone_foundation', 'shipyard_pad']
  );

  assert.equal(CONTRAPTION_PARTS.length, 9);
  assert.deepEqual(
    CONTRAPTION_PARTS.map((p) => p.id),
    [
      'bamboo_channel',
      'wood_sluice',
      'hand_pump',
      'wood_chute',
      'collect_chest',
      'windmill',
      'drive_shaft',
      'wind_pump',
      'pusher_paddle',
    ]
  );

  assert.equal(ALL_PARTS.length, 13);
  assert.equal(getPartSpec('windmill').powerProduce, 4);
  assert.equal(getPartSpec('wind_pump').powerConsume, 2);
  assert.equal(getPartSpec('pusher_paddle').powerConsume, 1);
  assert.equal(getPartSpec('collect_chest').capacitySlots, 48);
  assert.ok(getToolSpec('axe'));
});

test('M1 BuildGrid: 50 unlimited free-tilled soil plots + 100% material refund + chunk diff round-trip', () => {
  const grid = createBuildGrid();

  // Key round-trip & centered 128m chunk alignment with FloatingOrigin.js & migrateV9toV10.js
  for (const [wx, wy, wz, expectedChunk] of [
    [0, 0, 0, '0,0'],
    [-4, 1, -25, '0,0'],   // South Bay legacy farm plots sit in centered core chunk (0,0)
    [-64, 1, -64, '0,0'],
    [63, 3, 63, '0,0'],
    [64, 2, 64, '1,1'],
    [-65, 5, -65, '-1,-1'],
    [128, 2, -1, '1,0'],
    [-1, 5, -129, '0,-1'],
  ]) {
    const k = keyFromWorld(wx, wy, wz);
    assert.match(k, /^-?\d+,-?\d+\|\d+,-?\d+,\d+$/);
    const decoded = worldFromKey(k);
    assert.equal(decoded.chunkKey, expectedChunk);
    assert.equal(decoded.wx, wx);
    assert.equal(decoded.wy, wy);
    assert.equal(decoded.wz, wz);
  }

  // Till 50 unlimited free plots across positive and negative coordinates
  for (let i = 0; i < 50; i++) {
    const wx = (i % 10) - 5;
    const wz = Math.floor(i / 10) - 2;
    const res = grid.tillSoil(wx, 1, wz);
    assert.equal(res.ok, true);
  }
  assert.equal(grid.getTilledPlots().length, 50);

  // Plant & verify wheat crop
  const plantRes = grid.plantCrop(0, 1, 0, 'wheat', { day: 1 });
  assert.equal(plantRes.ok, true);

  // Place contraption parts, rotate 4-way, and verify 100% material refund on demolish
  const placedWm = grid.placePart(10, 4, 10, 'windmill', { orientation: 0 });
  assert.equal(placedWm.ok, true);
  const rotRes = grid.rotatePart(10, 4, 10, 1);
  assert.equal(rotRes.ok, true);
  assert.equal(rotRes.orientation, 1);

  const expectedRecipe = getPartRecipe('windmill');
  const demolished = grid.removePart(10, 4, 10);
  assert.equal(demolished.ok, true);
  assert.deepEqual(demolished.refund, expectedRecipe);
  assert.equal(grid.getPart(10, 4, 10), null);

  // Chunk diff serialization & reload round-trip
  grid.placePart(2, 2, 3, 'bamboo_channel', { orientation: 2 });
  const diff00 = grid.serializeChunkDiff(0, 0);
  assert.ok(diff00.cells.length > 0);

  const gridReloaded = createBuildGrid();
  const loadRes = gridReloaded.loadChunkDiff(0, 0, diff00);
  assert.equal(loadRes.ok, true);
  assert.equal(loadRes.loadedCount, diff00.cells.length);
  const restoredChan = gridReloaded.getPart(2, 2, 3, 'body');
  assert.equal(restoredChan.partId, 'bamboo_channel');
  assert.equal(restoredChan.orientation, 2);
  const restoredPlot = gridReloaded.getPart(0, 1, 0, 'ground');
  assert.equal(restoredPlot.partId, 'tilled_soil');
  assert.equal(restoredPlot.state.cropId, 'wheat');
});

test('M1 GatheringSystem: tool validation, drops, infinite water bucket, and +3 day regrowDay', () => {
  const treeNode = { id: 'tree_01', resourceType: 'pine_tree', wx: 12, wz: -8 };
  const copperNode = { id: 'ore_01', resourceType: 'copper_vein', wx: 480, wz: 20 };
  const springNode = { id: 'spring_01', resourceType: 'freshwater_spring', wx: 0, wz: 15 };

  // Wrong tool rejected cleanly
  const badChop = harvestResourceNode(treeNode, { toolId: 'pickaxe', currentDay: 4 });
  assert.equal(badChop.ok, false);
  assert.equal(badChop.reason, 'wrong_tool');
  assert.equal(badChop.requiredTool, 'axe');

  const badMine = harvestResourceNode(copperNode, { toolId: 'axe', currentDay: 4 });
  assert.equal(badMine.ok, false);
  assert.equal(badMine.reason, 'wrong_tool');
  assert.equal(badMine.requiredTool, 'pickaxe');

  // Correct harvests with tracker + 3-day regrowth
  const tracker = createGatheringTracker();
  const chopRes = tracker.harvest('0,-1', treeNode, { toolId: 'axe', currentDay: 4, deterministic: true });
  assert.equal(chopRes.ok, true);
  assert.equal(chopRes.regrowDay, 4 + DEFAULT_REGROW_DAYS);
  assert.ok(chopRes.drops.some((d) => d.itemId === 'wood_log' && d.count >= 2));

  // Depleted on days 4, 5, 6 -> regrown on day 7!
  assert.equal(isNodeAvailable(chopRes.nextNodeState, 5), false);
  assert.equal(isNodeAvailable(chopRes.nextNodeState, 6), false);
  assert.equal(isNodeAvailable(chopRes.nextNodeState, 7), true);
  assert.equal(tracker.isDepleted('0,-1', 'tree_01', 6), true);
  assert.equal(tracker.isDepleted('0,-1', 'tree_01', 7), false);

  // Pickaxe mines copper, tin, quartz, magnetite
  for (const [resType, expectedItem] of [
    ['copper_vein', 'copper_ore'],
    ['tin_vein', 'tin_ore'],
    ['quartz_cluster', 'quartz'],
    ['magnetite_vein', 'magnetite'],
  ]) {
    const r = harvestResourceNode({ id: resType, resourceType: resType }, { toolId: 'pickaxe', currentDay: 2, deterministic: true });
    assert.equal(r.ok, true);
    assert.ok(r.drops.some((d) => d.itemId === expectedItem && d.count >= 1));
    assert.equal(r.regrowDay, 5);
  }

  // Bucket collects freshwater without depleting the spring
  const bucketRes = harvestResourceNode(springNode, { toolId: 'bucket', currentDay: 2 });
  assert.equal(bucketRes.ok, true);
  assert.equal(bucketRes.depleted, false);
  assert.equal(bucketRes.regrowDay, null);
  assert.equal(bucketRes.drops[0].itemId, 'water_fresh');
});

test('M2 Tides & Wind: smooth twice-daily ±0.6m tide cycle and weather wind multipliers', () => {
  const tHigh1 = getTideState(180); // 03:00
  const tLow1 = getTideState(540);  // 09:00
  const tHigh2 = getTideState(900); // 15:00
  const tLow2 = getTideState(1260); // 21:00

  assert.ok(Math.abs(tHigh1.tideHeight - 0.6) < 1e-6);
  assert.ok(Math.abs(tLow1.tideHeight + 0.6) < 1e-6);
  assert.ok(Math.abs(tHigh2.tideHeight - 0.6) < 1e-6);
  assert.ok(Math.abs(tLow2.tideHeight + 0.6) < 1e-6);
  assert.equal(tLow1.intertidalExposed, true);
  assert.equal(tHigh1.isHighTide, true);

  const wBreezy = getWindState('breezy_clear', 420);
  const wSunny = getWindState('sunny', 420);
  const wMist = getWindState('sea_mist', 420);
  assert.equal(wBreezy.multiplier, 1.5);
  assert.equal(wSunny.multiplier, 1.0);
  assert.equal(wMist.multiplier, 0.5);

  const env = getEnvironmentAt({ minuteOfDay: 600, weatherKey: 'breezy_clear' });
  assert.equal(env.wind.multiplier, 1.5);
  assert.ok(env.tide.tideHeight >= -0.6 && env.tide.tideHeight <= 0.6);
});

test('M2 Water Rules: zero-decay bamboo_channel, no unpumped upward flow, seawater never waters soil', () => {
  const grid = createBuildGrid();
  const powerNet = createPowerNet({ buildGrid: grid });
  const waterSim = createWaterSim({ buildGrid: grid, powerNet });

  // Natural freshwater spring at (0, 2, 0) feeding a 12-cell bamboo_channel East
  waterSim.addWaterSource(0, 2, 0, { waterType: 'freshwater', level: 8, outputDir: 1 });
  for (let x = 1; x <= 12; x++) {
    grid.placePart(x, 2, 0, 'bamboo_channel', { orientation: 1 });
  }
  // Place an elevated channel above at (5, 3, 0) — must stay dry without a pump!
  grid.placePart(5, 3, 0, 'bamboo_channel', { orientation: 1 });

  waterSim.step(0.25, { currentDay: 1 });
  assert.equal(waterSim.getWaterAt(12, 2, 0)?.level, MAX_WATER_LEVEL);
  assert.equal(waterSim.getWaterAt(5, 3, 0), null);

  // Seawater channel adjacent to tilled_soil must NEVER water the soil!
  waterSim.addWaterSource(0, 2, 10, { waterType: 'seawater', level: 8, outputDir: 1 });
  grid.placePart(1, 2, 10, 'bamboo_channel', { orientation: 1 });
  grid.tillSoil(1, 2, 11);
  grid.plantCrop(1, 2, 11, 'wheat', { day: 1 });

  waterSim.step(0.25, { currentDay: 1 });
  assert.equal(waterSim.getWaterAt(1, 2, 10)?.waterType, 'seawater');
  assert.equal(grid.getPart(1, 2, 11, 'ground').state.soilState, 'tilled');

  // Direct seawater watering call also rejected
  const seaTry = grid.waterSoil(1, 2, 11, { waterType: 'seawater' });
  assert.equal(seaTry.ok, false);
  assert.equal(seaTry.reason, 'seawater_cannot_water');

  // Powered wind_pump lifts freshwater up 4 layers (GDD §6 #8) and hand_pump outputs 30s level-8 source
  grid.placePart(20, 4, 0, 'windmill');
  grid.placePart(20, 3, 0, 'drive_shaft');
  grid.placePart(20, 2, 0, 'drive_shaft');
  grid.placePart(20, 1, 0, 'wind_pump', { orientation: 1, state: { liftLayers: 4, waterType: 'freshwater' } });
  grid.placePart(21, 5, 0, 'bamboo_channel', { orientation: 1 });
  grid.placePart(22, 5, 0, 'bamboo_channel', { orientation: 1 });
  powerNet.step(1.0);
  waterSim.step(0.25, { currentDay: 1 });
  assert.equal(waterSim.getWaterAt(22, 5, 0)?.level, MAX_WATER_LEVEL);

  grid.placePart(30, 1, 0, 'hand_pump', { orientation: 1, state: { liftLayers: 2, waterType: 'freshwater' } });
  grid.placePart(31, 3, 0, 'bamboo_channel', { orientation: 1 });
  waterSim.crankHandPump(30, 1, 0, 30);
  waterSim.step(0.25, { currentDay: 1 });
  assert.equal(waterSim.getWaterAt(31, 3, 0)?.level, MAX_WATER_LEVEL);
});

test('Combo 7.1 End-to-End: spring -> bamboo_channel -> auto-water -> ripen -> open wood_sluice -> flush -> wood_chute -> collect_chest', () => {
  const grid = createBuildGrid();
  const scheduler = createSimScheduler({ buildGrid: grid, deterministic: true });
  const { waterSim } = scheduler;

  // Mountain spring at (0, 2, 0) feeding main bamboo_channel (1, 2, 0) East
  waterSim.addWaterSource(0, 2, 0, { waterType: 'freshwater', level: 8, outputDir: 1 });
  grid.placePart(1, 2, 0, 'bamboo_channel', { orientation: 1 });

  // Closed wood_sluice at (2, 2, 0) facing East onto terraced tilled_soil at (3, 2, 0) & (4, 2, 0)
  grid.placePart(2, 2, 0, 'wood_sluice', { orientation: 1, state: { open: false } });

  // Side irrigation bamboo_channel branch along z = 1 keeps soil hydrated while sluice stays closed!
  grid.placePart(1, 2, 1, 'bamboo_channel', { orientation: 1 });
  grid.placePart(2, 2, 1, 'bamboo_channel', { orientation: 1 });
  grid.placePart(3, 2, 1, 'bamboo_channel', { orientation: 1 });
  grid.placePart(4, 2, 1, 'bamboo_channel', { orientation: 1 });

  // Tilled crops downstream of the closed sluice
  grid.tillSoil(3, 2, 0);
  grid.tillSoil(4, 2, 0);
  grid.plantCrop(3, 2, 0, 'wheat', { day: 1 });
  grid.plantCrop(4, 2, 0, 'wheat', { day: 1 });

  // Collection wood_chute at (5, 2, 0) & (6, 2, 0) leading into collect_chest at (7, 2, 0)
  grid.placePart(5, 2, 0, 'wood_chute', { orientation: 1, state: { slope: 'down' } });
  grid.placePart(6, 2, 0, 'wood_chute', { orientation: 1, state: { slope: 'down' } });
  grid.placePart(7, 2, 0, 'collect_chest', { orientation: 1 });

  // Step simulation while sluice is CLOSED:
  // - Side irrigation branch waters both tilled plots
  // - Closed sluice keeps surface dry (no premature flooding)
  scheduler.stepTick({ day: 1, weatherKey: 'sunny' });
  assert.equal(waterSim.getWaterAt(3, 2, 1)?.level, 8);
  assert.equal(waterSim.getWaterAt(3, 2, 0), null);
  assert.equal(grid.getPart(3, 2, 0, 'ground').state.soilState, 'watered');
  assert.equal(grid.getPart(4, 2, 0, 'ground').state.soilState, 'watered');

  // Advance 1 day -> wheat (growDays: 1) becomes ripe!
  const adv = grid.advanceCropDay({ day: 2, seasonId: 'spring', calendarWeather: 'sunny' });
  assert.equal(adv.newlyRipe, 2);
  assert.equal(grid.isCropRipe(3, 2, 0), true);
  assert.equal(grid.isCropRipe(4, 2, 0), true);

  // Open wood_sluice -> strong freshwater (level 8 -> 7) rushes over ripe crops, pops them into
  // floating items -> water carries them into wood_chute -> rolls into collect_chest!
  waterSim.setSluiceOpen(2, 2, 0, true);
  for (let i = 0; i < 20; i++) {
    scheduler.stepTick({ day: 2, weatherKey: 'sunny' });
  }

  // Both plots harvested & cleared cleanly
  assert.equal(grid.getPart(3, 2, 0, 'ground').state.cropId, null);
  assert.equal(grid.getPart(4, 2, 0, 'ground').state.cropId, null);

  // Harvested wheat rolled all the way into collect_chest!
  const chestSummary = getChestSummary(grid.getCell(7, 2, 0));
  assert.ok(chestSummary.countsByItem.crop_wheat >= 2, `Expected >= 2 crop_wheat in chest, got ${JSON.stringify(chestSummary.countsByItem)}`);
  assert.equal(scheduler.itemTransport.getEntities().length, 0);

  // Close sluice -> downstream surface water drains completely back to dry!
  waterSim.setSluiceOpen(2, 2, 0, false);
  for (let i = 0; i < 6; i++) {
    scheduler.stepTick({ day: 2, weatherKey: 'sunny' });
  }
  assert.equal(waterSim.getWaterAt(3, 2, 0), null);
  assert.equal(waterSim.getWaterAt(4, 2, 0), null);
});

test('Combo 7.2 End-to-End: bamboo_channel floats wood_logs -> powered pusher_paddle -> wood_chute -> docked ship cargo callback', () => {
  const grid = createBuildGrid();
  const dockDeliveries = [];

  const scheduler = createSimScheduler({
    buildGrid: grid,
    onDockCargoDeposit: (wx, wy, wz, item) => {
      dockDeliveries.push({ wx, wy, wz, itemId: item.itemId, count: item.count });
      return true;
    },
  });
  const { waterSim, itemTransport } = scheduler;

  // Water channel carrying felled wood logs East from (1, 1, 0) -> (3, 1, 0)
  waterSim.addWaterSource(0, 1, 0, { waterType: 'freshwater', level: 8, outputDir: 1 });
  grid.placePart(1, 1, 0, 'bamboo_channel', { orientation: 1 });
  grid.placePart(2, 1, 0, 'bamboo_channel', { orientation: 1 });
  grid.placePart(3, 1, 0, 'bamboo_channel', { orientation: 1 });

  // Shore pusher_paddle at (4, 1, 0) facing East onto pier wood_chute (5, 1, 0) -> (6, 1, 0) -> docked ship at (7, 1, 0)
  grid.placePart(4, 1, 0, 'pusher_paddle', { orientation: 1 });
  grid.placePart(5, 1, 0, 'wood_pier_tile');
  grid.placePart(6, 1, 0, 'wood_pier_tile');
  grid.placePart(5, 1, 0, 'wood_chute', { orientation: 1, state: { slope: 'down' } });
  grid.placePart(6, 1, 0, 'wood_chute', { orientation: 1, state: { slope: 'down' } });

  // Drop 3 wood logs into the water channel WITHOUT windmill connected first -> must stop at unpowered pusher!
  itemTransport.spawnItem(1, 1, 0, 'wood_log', 3, { dir: 1 });
  for (let i = 0; i < 16; i++) {
    scheduler.stepTick({ weatherKey: 'sunny' });
  }
  assert.equal(dockDeliveries.length, 0);
  assert.equal(itemTransport.getItemsAt(4, 1, 0).length, 1);

  // Now connect elevated windmill (y = 4 >= 3) via vertical drive_shafts down to pusher_paddle at (4, 1, 0)!
  grid.placePart(4, 2, 0, 'drive_shaft');
  grid.placePart(4, 3, 0, 'drive_shaft');
  grid.placePart(4, 4, 0, 'windmill', { orientation: 0 });

  for (let i = 0; i < 16; i++) {
    scheduler.stepTick({ weatherKey: 'breezy_clear' });
  }

  assert.equal(dockDeliveries.length, 1);
  assert.equal(dockDeliveries[0].wx, 7);
  assert.equal(dockDeliveries[0].wy, 1);
  assert.equal(dockDeliveries[0].wz, 0);
  assert.equal(dockDeliveries[0].itemId, 'wood_log');
  assert.equal(dockDeliveries[0].count, 3);
  assert.equal(itemTransport.getEntities().length, 0);

  // Also verify registerDockCargoReceiver({ id, wx, wy, wz, radius, onDeposit }) matching shipRender.getDockCargoAnchor()
  const shipReceiverHits = [];
  itemTransport.setDockCargoCallback(null);
  itemTransport.registerDockCargoReceiver({
    id: 'moored_cargo_ship',
    wx: 7.5,
    wy: 1.0,
    wz: 0.5,
    radius: 2.2,
    onDeposit: (wx, wy, wz, item) => {
      shipReceiverHits.push({ wx, wy, wz, ...item });
      return { accepted: true };
    },
  });
  itemTransport.spawnItem(5, 1, 0, 'wood_log', 2, { dir: 1 });
  for (let i = 0; i < 12; i++) scheduler.stepTick({ weatherKey: 'sunny' });
  assert.equal(shipReceiverHits.length, 1);
  assert.equal(shipReceiverHits[0].count, 2);
});

test('M2 Wind Power Satisfaction Scaling, Elevation Clearance & < 2ms Tick Performance', () => {
  const grid = createBuildGrid();
  const powerNet = createPowerNet({ buildGrid: grid });

  // Low windmill (y = 1 < 3, no mast) produces 0 power
  grid.placePart(0, 1, 0, 'windmill');
  grid.placePart(1, 1, 0, 'wind_pump');
  powerNet.step(1.0);
  assert.equal(powerNet.getNodeInfo(0, 1, 0).clearanceOk, false);
  assert.equal(powerNet.getSatisfactionAt(1, 1, 0), 0);

  // Elevated windmill (y = 4 >= 3) feeding 3 wind_pumps (total demand = 6) via drive_shafts
  grid.placePart(10, 4, 0, 'windmill');
  grid.placePart(10, 3, 0, 'drive_shaft');
  grid.placePart(10, 2, 0, 'drive_shaft');
  grid.placePart(10, 1, 0, 'drive_shaft');
  grid.placePart(11, 1, 0, 'wind_pump'); // demand 2
  grid.placePart(12, 1, 0, 'wind_pump'); // demand 2
  grid.placePart(13, 1, 0, 'wind_pump'); // demand 2 -> total demand 6

  // breezy_clear (1.5): supply = 4 * 1.5 = 6 -> satisfaction = 1.0
  powerNet.step(1.5);
  assert.ok(Math.abs(powerNet.getSatisfactionAt(11, 1, 0) - 1.0) < 1e-6);

  // sunny (1.0): supply = 4 -> satisfaction = 4/6
  powerNet.step(1.0);
  assert.ok(Math.abs(powerNet.getSatisfactionAt(11, 1, 0) - 4 / 6) < 1e-6);

  // sea_mist (0.5): supply = 2 -> satisfaction = 2/6
  powerNet.step(0.5);
  assert.ok(Math.abs(powerNet.getSatisfactionAt(11, 1, 0) - 2 / 6) < 1e-6);

  // Performance benchmark: 200+ active water cells + power net + 120 moving items -> < 2.0ms avg tick!
  const benchGrid = createBuildGrid();
  const benchSched = createSimScheduler({ buildGrid: benchGrid });
  for (let row = 0; row < 10; row++) {
    benchSched.waterSim.addWaterSource(0, 2, row * 2, { waterType: 'freshwater', level: 8, outputDir: 1 });
    for (let x = 1; x <= 20; x++) {
      benchGrid.placePart(x, 2, row * 2, 'bamboo_channel', { orientation: 1 });
    }
    benchGrid.placePart(21, 2, row * 2, 'wood_chute', { orientation: 1 });
    benchGrid.placePart(22, 2, row * 2, 'collect_chest', { orientation: 1 });
    for (let k = 0; k < 12; k++) {
      benchSched.itemTransport.spawnItem(1 + k, 2, row * 2, 'wood_log', 1, { dir: 1 });
    }
  }
  // Warm up 5 ticks, then measure 40 ticks
  for (let i = 0; i < 5; i++) benchSched.stepTick({ weatherKey: 'breezy_clear' });
  const tStart = performance.now();
  const N = 40;
  for (let i = 0; i < N; i++) {
    benchSched.stepTick({ weatherKey: 'breezy_clear' });
  }
  const avgMs = (performance.now() - tStart) / N;
  assert.ok(avgMs < TICK_BUDGET_MS, `Expected avg tick < ${TICK_BUDGET_MS}ms, measured ${avgMs.toFixed(3)}ms`);
});

test('Game-Clock Sleep Catch-Up: strictly proportional to elapsed clock hours (10h > 6h) and strictly chest-capped', () => {
  // Verify exact midnight-wrapping elapsed minute math
  assert.equal(computeElapsedSleepMinutes(1260, 420), 600); // 21:00 -> 07:00 = 10h
  assert.equal(computeElapsedSleepMinutes(60, 420), 360);   // 01:00 -> 07:00 = 6h
  assert.equal(computeElapsedSleepMinutes(1410, 420), 450); // 23:30 -> 07:00 = 7.5h

  function setupAnchoredProducerGrid(chestMaxSlots = 48, chestStackLimit = 64) {
    const grid = createBuildGrid();
    const scheduler = createSimScheduler({ buildGrid: grid });

    // Place elevated windmill + wind_pump + collect_chest in Home anchored chunk (0, 0)
    grid.placePart(0, 4, 0, 'windmill');
    grid.placePart(0, 3, 0, 'drive_shaft');
    grid.placePart(0, 2, 0, 'drive_shaft');
    grid.placePart(0, 1, 0, 'wind_pump', { orientation: 1 });
    grid.placePart(5, 1, 0, 'collect_chest', {
      orientation: 1,
      state: { maxSlots: chestMaxSlots, stackLimit: chestStackLimit, slots: [] },
    });

    scheduler.registerAnchoredProducer({
      id: 'home_wheat_mill',
      wx: 0,
      wy: 1,
      wz: 0,
      chestWx: 5,
      chestWy: 1,
      chestWz: 0,
      itemId: 'crop_wheat',
      itemsPerGameHour: 12, // At sleepRateFactor 0.5 -> 6 items / game hour
      requiresPower: true,
    });

    // Also register a producer in a distant NON-anchored chunk (chunk 10, 10) -> MUST produce 0!
    const farX = 10 * CHUNK_SIZE + 5;
    const farZ = 10 * CHUNK_SIZE + 5;
    grid.placePart(farX, 1, farZ, 'collect_chest');
    scheduler.registerAnchoredProducer({
      id: 'unanchored_far_mill',
      wx: farX - 1,
      wy: 1,
      wz: farZ,
      chestWx: farX,
      chestWy: 1,
      chestWz: farZ,
      itemId: 'wood_log',
      itemsPerGameHour: 20,
      requiresPower: false,
    });

    return { grid, scheduler, farX, farZ };
  }

  // Scenario A: Ample chest space -> 21:00->07:00 (10h) produces strictly more than 01:00->07:00 (6h)
  const run10h = setupAnchoredProducerGrid(48, 64);
  const res10h = run10h.scheduler.simulateSleepElapsed({
    startMinuteOfDay: 1260, // 21:00
    endMinuteOfDay: 420,    // 07:00
    weatherKey: 'sunny',
  });

  const run6h = setupAnchoredProducerGrid(48, 64);
  const res6h = run6h.scheduler.simulateSleepElapsed({
    startMinuteOfDay: 60,   // 01:00
    endMinuteOfDay: 420,    // 07:00
    weatherKey: 'sunny',
  });

  assert.equal(res10h.elapsedGameMinutes, 600);
  assert.equal(res10h.elapsedGameHours, 10);
  assert.equal(res6h.elapsedGameMinutes, 360);
  assert.equal(res6h.elapsedGameHours, 6);

  // Exact proportional yield: 10h * 12 * 0.5 = 60 vs 6h * 12 * 0.5 = 36
  assert.equal(res10h.totalDeposited, 60);
  assert.equal(res6h.totalDeposited, 36);
  assert.ok(res10h.totalDeposited > res6h.totalDeposited);
  assert.ok(Math.abs(res10h.totalDeposited / res6h.totalDeposited - 10 / 6) < 1e-6);

  // Non-anchored distant chunk produced 0 during sleep
  assert.equal(getChestSummary(run10h.grid.getCell(run10h.farX, 1, run10h.farZ)).totalItems, 0);

  // Scenario B: Tight chest capacity (cap = 20 items: 2 slots × 10) -> BOTH 10h & 6h strictly capped at 20!
  const cap10h = setupAnchoredProducerGrid(2, 10);
  const capRes10h = cap10h.scheduler.simulateSleepElapsed({
    startMinuteOfDay: 1260,
    endMinuteOfDay: 420,
    weatherKey: 'sunny',
  });
  const cap6h = setupAnchoredProducerGrid(2, 10);
  const capRes6h = cap6h.scheduler.simulateSleepElapsed({
    startMinuteOfDay: 60,
    endMinuteOfDay: 420,
    weatherKey: 'sunny',
  });

  assert.equal(capRes10h.totalDeposited, 20);
  assert.equal(capRes10h.cappedByChest, true);
  assert.equal(capRes10h.droppedDueToChestCap, 40);
  assert.equal(getChestSummary(cap10h.grid.getCell(5, 1, 0)).totalItems, 20);

  assert.equal(capRes6h.totalDeposited, 20);
  assert.equal(capRes6h.cappedByChest, true);
  assert.equal(capRes6h.droppedDueToChestCap, 16);
  assert.equal(getChestSummary(cap6h.grid.getCell(5, 1, 0)).totalItems, 20);

  // Verify simulateSleepElapsed propagates gameClock calendarWeather/day/season when weatherKey is omitted!
  // Put 3 wind_pumps (demand = 6) on 1 windmill (base 4):
  //   - breezy_clear (1.5): supply 6 -> satisfaction 1.0 -> 8h * 12 * 0.5 * 1.0 = 48 items
  //   - sea_mist     (0.5): supply 2 -> satisfaction 1/3 -> 8h * 12 * 0.5 * (1/3) = 16 items
  function setupWindSensitiveClockRun(calendarWeather) {
    const run = setupAnchoredProducerGrid(48, 64);
    run.grid.placePart(1, 1, 0, 'wind_pump', { orientation: 1 });
    run.grid.placePart(2, 1, 0, 'wind_pump', { orientation: 1 }); // total demand = 6
    const mockGameClock = {
      getState: () => ({ minuteOfDay: 1380, day: 5, calendarWeather, season: { seasonId: 'spring' } }), // 23:00
    };
    return run.scheduler.simulateSleepElapsed({ gameClock: mockGameClock, endMinuteOfDay: 420 });
  }
  const clockBreezy = setupWindSensitiveClockRun('breezy_clear');
  const clockMist = setupWindSensitiveClockRun('sea_mist');
  assert.equal(clockBreezy.elapsedGameMinutes, 480); // 23:00 -> 07:00 = 8h
  assert.equal(clockBreezy.elapsedGameHours, 8);
  assert.equal(clockBreezy.day, 5);
  assert.equal(clockBreezy.weatherKey, 'breezy_clear');
  assert.equal(clockBreezy.totalDeposited, 48);
  assert.equal(clockMist.weatherKey, 'sea_mist');
  assert.equal(clockMist.totalDeposited, 16);
  assert.ok(clockBreezy.totalDeposited > clockMist.totalDeposited);

  // Verify beacon anchor limit (max 3 outpost beacons)
  assert.equal(run10h.scheduler.addBeaconAnchor(4, 4).ok, true);
  assert.equal(run10h.scheduler.addBeaconAnchor(5, 5).ok, true);
  assert.equal(run10h.scheduler.addBeaconAnchor(6, 6).ok, true);
  const fourth = run10h.scheduler.addBeaconAnchor(7, 7);
  assert.equal(fourth.ok, false);
  assert.equal(fourth.reason, 'max_beacons_reached');
});

test('BuildModeRenderer: headless InstancedMesh sync, 60° build camera pose, and inspectCell data', () => {
  const scene = new THREE.Scene();
  const grid = createBuildGrid();
  const scheduler = createSimScheduler({ buildGrid: grid });
  const renderer = createBuildModeRenderer({
    scene,
    buildGrid: grid,
    waterSim: scheduler.waterSim,
    powerNet: scheduler.powerNet,
    itemTransport: scheduler.itemTransport,
  });

  grid.tillSoil(2, 1, 2);
  grid.plantCrop(2, 1, 2, 'wheat', { day: 1 });
  scheduler.waterSim.addWaterSource(0, 1, 2, { waterType: 'freshwater', level: 8, outputDir: 1 });
  grid.placePart(1, 1, 2, 'bamboo_channel', { orientation: 1 });
  grid.placePart(4, 4, 2, 'windmill');
  scheduler.itemTransport.spawnItem(1, 1, 2, 'wood_log', 1, { dir: 1 });

  scheduler.stepTick({ weatherKey: 'breezy_clear' });
  renderer.setBuildModeActive(true, { focusX: 2, focusY: 1, focusZ: 2 });
  renderer.setGhostPreview({ wx: 3, wy: 1, wz: 2, partId: 'wood_chute', orientation: 1, valid: true });
  renderer.update(0.016, 1.0, { windSpeed: 1.5 });

  const renderStats = renderer.getRenderStats();
  assert.equal(renderStats.partMeshTypes, ALL_PARTS.length);
  assert.equal(renderStats.activePartInstances, 3);
  assert.equal(renderStats.activeItemInstances, 1);
  assert.ok(renderStats.activeWaterStrips >= 1);
  assert.equal(renderStats.activeWindmillSails, 2);

  // Verify InstancedMesh base materials stay 0xffffff so instanceColors are never multiplied dark
  for (const mesh of renderer.partMeshes.values()) {
    assert.equal(mesh.material.color.getHex(), 0xffffff);
  }
  assert.equal(renderer.waterStripMesh.material.color.getHex(), 0xffffff);
  assert.equal(renderer.itemInstancedMesh.material.color.getHex(), 0xffffff);

  // 60° build-mode camera pose
  const pose = getBuildModeCameraPose({ x: 2, y: 1, z: 2 });
  assert.equal(pose.mode, 'build');
  assert.equal(pose.pitchDeg, 60);
  assert.ok(pose.position.y > 10);

  // Hover inspector
  const soilInfo = renderer.inspectCell(2, 1, 2);
  assert.equal(soilInfo.hasContent, true);
  assert.equal(soilInfo.groundPart.partId, 'tilled_soil');
  assert.equal(soilInfo.groundPart.cropSummary.soilState, 'watered');
  assert.ok(soilInfo.summaryLinesZh.length >= 1);

  const wmInfo = renderer.inspectCell(4, 4, 2);
  assert.equal(wmInfo.bodyPart.partId, 'windmill');
  assert.equal(wmInfo.power.clearanceOk, true);
  assert.equal(wmInfo.power.supply, 6);

  renderer.dispose();
});
