import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import * as THREE from 'three';

import {
  CHUNK_SIZE,
  CORE_CHUNK_RADIUS,
  LIGHTHOUSE_ORIGIN,
  normalizeWorldSeed,
  formatSeedShareString,
  hashChunk,
  hashChunkFloat,
  isCoreChunk,
  getMiddleRingIslands,
  getMiddleRingLayout,
  getSteppingStoneIslets,
} from '../src/world/worldSeed.js';
import {
  FloatingOrigin,
  DEFAULT_REBASE_THRESHOLD,
  worldToChunk,
  chunkToWorldCenter,
} from '../src/world/FloatingOrigin.js';
import {
  BIOME_TABLE,
  getDistanceTier,
  classifyOuterChunkRoll,
} from '../src/world/chunks/biomeTable.js';
import {
  generateChunk,
  sampleChunkHeight,
  DEEP_SEA_ELEVATION,
} from '../src/world/chunks/chunkGenerator.js';
import { handleChunkWorkerRequest } from '../src/world/chunks/chunkWorker.js';
import { ChunkManager } from '../src/world/chunks/ChunkManager.js';
import { IdbStore, STORE_NAMES, createIdbStore } from '../src/save/idbStore.js';

function shortestAngleDiffDeg(a, b) {
  return ((a - b + 540) % 360) - 180;
}

test('M0 worldSeed: deterministic PRNG, chunk hashing, and share-code round-trip', () => {
  assert.equal(CHUNK_SIZE, 128);
  assert.equal(CORE_CHUNK_RADIUS, 1);

  // Core 3x3 bounds check
  for (let cx = -1; cx <= 1; cx++) {
    for (let cz = -1; cz <= 1; cz++) {
      assert.equal(isCoreChunk(cx, cz), true, `(${cx},${cz}) must be core`);
    }
  }
  assert.equal(isCoreChunk(2, 0), false);
  assert.equal(isCoreChunk(-2, 1), false);
  assert.equal(isCoreChunk(0, -2), false);

  // Normalization & share code round-trip
  const numericSeed = normalizeWorldSeed(20261207);
  const share = formatSeedShareString(numericSeed);
  assert.ok(share.startsWith('YOISLAND-'), `Unexpected share code: ${share}`);
  assert.equal(normalizeWorldSeed(share), numericSeed);
  assert.equal(normalizeWorldSeed(share.toLowerCase()), numericSeed);
  assert.equal(normalizeWorldSeed('20261207'), numericSeed);

  // Free-form text seeds normalize deterministically
  const textSeedA = normalizeWorldSeed('stillwater-ghibli-harbor');
  const textSeedB = normalizeWorldSeed('stillwater-ghibli-harbor');
  const textSeedC = normalizeWorldSeed('another-archipelago');
  assert.equal(textSeedA, textSeedB);
  assert.notEqual(textSeedA, textSeedC);
  assert.ok(textSeedA > 0);

  // Chunk hashing is deterministic and breaks symmetry across axes & signs
  const h1 = hashChunk(numericSeed, 3, -5);
  const h2 = hashChunk(numericSeed, 3, -5);
  const hSwap = hashChunk(numericSeed, -5, 3);
  const hNeg = hashChunk(numericSeed, -3, 5);
  const hOtherSeed = hashChunk(numericSeed + 1, 3, -5);
  assert.equal(h1, h2);
  assert.notEqual(h1, hSwap);
  assert.notEqual(h1, hNeg);
  assert.notEqual(h1, hOtherSeed);

  const f = hashChunkFloat(numericSeed, 10, 12);
  assert.ok(f >= 0 && f < 1);
});

test('M0 + M4 worldSeed: Middle-Ring layout guarantees hold across 60 diverse seeds', () => {
  const testSeeds = [
    1,
    42,
    1337,
    20261129,
    20261207,
    99999999,
    'YOISLAND-ALPHA',
    'cozy-bay',
    'whitecliff-forge',
    'pinewave-breeze',
  ];
  for (let i = 0; i < 50; i++) {
    testSeeds.push(100000 + i * 7919);
  }

  for (const rawSeed of testSeeds) {
    const islands = getMiddleRingIslands(rawSeed);
    const steppingStones = getSteppingStoneIslets(rawSeed);
    const layoutAgain = getMiddleRingLayout(rawSeed);

    assert.equal(islands.length, 5, `Seed ${rawSeed} must have 5 middle-ring islands`);
    assert.equal(steppingStones.length, 5, `Seed ${rawSeed} must have 5 stepping-stone islets`);

    // Determinism across repeated calls
    assert.deepEqual(
      islands.map((i) => [i.id, i.x, i.z, i.cx, i.cz]),
      layoutAgain.islands.map((i) => [i.id, i.x, i.z, i.cx, i.cz])
    );

    // 1. Pinewave Isle: distance 450-600m within South Bay lighthouse sightline (S/SE clear arc)
    const pine = islands.find((i) => i.id === 'pinewave_isle');
    assert.ok(pine, 'pinewave_isle must exist');
    const pineDistOrigin = Math.hypot(pine.x, pine.z);
    const pineDistLighthouse = Math.hypot(pine.x - LIGHTHOUSE_ORIGIN.x, pine.z - LIGHTHOUSE_ORIGIN.z);
    assert.ok(
      pineDistOrigin >= 450 && pineDistOrigin <= 600,
      `Seed ${rawSeed}: pinewave origin dist ${pineDistOrigin} out of [450, 600]`
    );
    assert.ok(
      pineDistLighthouse >= 450 && pineDistLighthouse <= 600,
      `Seed ${rawSeed}: pinewave lighthouse dist ${pineDistLighthouse} out of [450, 600]`
    );
    assert.ok(pine.z > 0 && pine.x >= 0, `Seed ${rawSeed}: pinewave must lie in S/SE sightline (+Z, +X)`);
    assert.ok(
      pine.angleDeg >= 40 && pine.angleDeg <= 90,
      `Seed ${rawSeed}: pinewave angle ${pine.angleDeg} outside clear S/SE lighthouse arc`
    );

    // 2. Remaining 4 middle-ring islands: 72° sectors ±20° at radius 650-1450m
    const expectedIds = ['pinewave_isle', 'whitecliff_isle', 'coral_port', 'volcano_isle', 'aurora_isle'];
    for (let idx = 1; idx < expectedIds.length; idx++) {
      const isl = islands[idx];
      assert.equal(isl.id, expectedIds[idx]);
      const dist = Math.hypot(isl.x, isl.z);
      assert.ok(
        dist >= 650 && dist <= 1450,
        `Seed ${rawSeed}: ${isl.id} dist ${dist} out of [650, 1450]`
      );
      const expectedSector = (pine.angleDeg + idx * 72) % 360;
      const angularDelta = Math.abs(shortestAngleDiffDeg(isl.angleDeg, expectedSector));
      assert.ok(
        angularDelta <= 20,
        `Seed ${rawSeed}: ${isl.id} angular deviation ${angularDelta.toFixed(2)}° > 20°`
      );
      assert.equal(isCoreChunk(isl.cx, isl.cz), false);
    }

    // 3. Pairwise distance >= 500m and distinct chunks
    const chunkKeys = new Set();
    for (let a = 0; a < islands.length; a++) {
      assert.equal(chunkKeys.has(islands[a].chunkKey), false, 'Duplicate middle-ring island chunk');
      chunkKeys.add(islands[a].chunkKey);
      for (let b = a + 1; b < islands.length; b++) {
        const pairDist = Math.hypot(islands[a].x - islands[b].x, islands[a].z - islands[b].z);
        assert.ok(
          pairDist >= 500,
          `Seed ${rawSeed}: pairwise dist ${islands[a].id}<->${islands[b].id} = ${pairDist.toFixed(1)}m < 500m`
        );
      }
    }

    // 4. At least 1 stepping-stone islet between every adjacent pair, distinct from core & middle islands
    for (let i = 0; i < islands.length; i++) {
      const stone = islands[i].nextSteppingStone;
      assert.ok(stone, `Seed ${rawSeed}: missing stepping stone after ${islands[i].id}`);
      assert.equal(isCoreChunk(stone.cx, stone.cz), false);
      assert.equal(chunkKeys.has(stone.chunkKey), false, 'Stepping stone overlaps existing island chunk');
      chunkKeys.add(stone.chunkKey);
    }
  }
});

test('M0 FloatingOrigin: 3000m+ sailing rebase precision, root syncing & worldToChunk math', () => {
  assert.equal(DEFAULT_REBASE_THRESHOLD, 512);

  // Centered chunk math check: [-64, 64) -> (0,0), [-192, -64) -> (-1,0), [64, 192) -> (1,0)
  assert.deepEqual(
    { cx: worldToChunk(0, 0).cx, cz: worldToChunk(0, 0).cz },
    { cx: 0, cz: 0 }
  );
  assert.deepEqual(
    { cx: worldToChunk(-180, -180).cx, cz: worldToChunk(-180, -180).cz },
    { cx: -1, cz: -1 }
  );
  assert.deepEqual(
    { cx: worldToChunk(180, 180).cx, cz: worldToChunk(180, 180).cz },
    { cx: 1, cz: 1 }
  );
  assert.deepEqual(
    { cx: worldToChunk(192, 0).cx, cz: worldToChunk(192, 0).cz },
    { cx: 2, cz: 0 }
  );

  const origin = new FloatingOrigin({ threshold: 512 });
  const worldRoot = new THREE.Group();
  origin.addRoot(worldRoot);

  let rebaseEvents = 0;
  origin.onRebase(() => {
    rebaseEvents += 1;
  });

  // Sail incrementally from (0, 0) out past 3000m (to 3350, 1920 -> dist ~3861m)
  let wx = 0;
  let wz = 0;
  for (let step = 1; step <= 120; step++) {
    wx = (step / 120) * 3350.123456;
    wz = (step / 120) * 1920.654321;
    origin.update(wx, wz);

    const local = origin.toLocal(wx, wz);
    const localDist = Math.hypot(local.x, local.z);
    assert.ok(
      localDist <= 512 + 1e-6,
      `Local distance ${localDist} exceeded 512m rebase threshold at step ${step}`
    );

    const recovered = origin.toWorld(local.x, local.z);
    assert.ok(Math.abs(recovered.x - wx) < 1e-9, `X precision loss: ${recovered.x} vs ${wx}`);
    assert.ok(Math.abs(recovered.z - wz) < 1e-9, `Z precision loss: ${recovered.z} vs ${wz}`);

    // Registered Three.js scene root stays exact: worldRoot.position + worldCoord == localCoord
    assert.ok(Math.abs(worldRoot.position.x + wx - local.x) < 1e-9);
    assert.ok(Math.abs(worldRoot.position.z + wz - local.z) < 1e-9);
  }

  assert.ok(rebaseEvents >= 6, `Expected >= 6 rebases sailing > 3800m, got ${rebaseEvents}`);
  assert.equal(origin.rebaseCount, rebaseEvents);

  // Chunk center helper round-trip
  const c = worldToChunk(wx, wz);
  const center = chunkToWorldCenter(c.cx, c.cz);
  assert.ok(Math.abs(wx - center.x) <= 64);
  assert.ok(Math.abs(wz - center.z) <= 64);
});

test('M0 + M4 chunkGenerator & chunkWorker: determinism, < 30ms speed, Pinewave/Whitecliff content & outer distribution', () => {
  const seed = 20261207;
  const islands = getMiddleRingIslands(seed);
  const pine = islands.find((i) => i.id === 'pinewave_isle');
  const whitecliff = islands.find((i) => i.id === 'whitecliff_isle');
  const stone0 = getSteppingStoneIslets(seed)[0];

  // 1. Pinewave Isle sculpted chunk + deterministic equality
  const tPine0 = performance.now();
  const pineChunkA = generateChunk(seed, pine.cx, pine.cz);
  const pineMs = performance.now() - tPine0;
  const pineChunkB = generateChunk(seed, pine.cx, pine.cz);

  assert.ok(pineMs < 30, `pinewave_isle generation took ${pineMs.toFixed(2)}ms (>= 30ms budget)`);
  assert.equal(pineChunkA.biomeId, 'pinewave_isle');
  assert.equal(pineChunkA.isCore, false);
  assert.equal(pineChunkA.hasLand, true);
  assert.ok(pineChunkA.heightField instanceof Float32Array);
  assert.deepEqual(pineChunkA.heightField, pineChunkB.heightField);
  assert.deepEqual(pineChunkA.resources, pineChunkB.resources);
  assert.ok(pineChunkA.dockAnchor, 'pinewave_isle must have a dockAnchor');
  assert.ok(pineChunkA.landmarkSpec, 'pinewave_isle must have a landmarkSpec');
  assert.ok(pineChunkA.fishSpawns.length >= 1);

  // Verify flat dock pad & landmark pad elevation match sampled terrain closely
  const dockTerrainY = sampleChunkHeight(pineChunkA, pineChunkA.dockAnchor.x, pineChunkA.dockAnchor.z);
  assert.ok(
    Math.abs(dockTerrainY - pineChunkA.dockAnchor.y) < 0.35,
    `Pinewave dock pad elevation ${dockTerrainY} drifted from ${pineChunkA.dockAnchor.y}`
  );
  const lmTerrainY = sampleChunkHeight(pineChunkA, pineChunkA.landmarkSpec.x, pineChunkA.landmarkSpec.z);
  assert.ok(
    Math.abs(lmTerrainY - pineChunkA.landmarkSpec.y) < 0.35,
    `Pinewave landmark pad elevation ${lmTerrainY} drifted from ${pineChunkA.landmarkSpec.y}`
  );

  // Verify Pinewave signature resources (hardwood, resin, hemp)
  const pineTypes = new Set(pineChunkA.resources.map((r) => r.resourceType));
  assert.ok(pineTypes.has('hardwood'), 'pinewave_isle must spawn hardwood');
  assert.ok(pineTypes.has('resin'), 'pinewave_isle must spawn resin');
  assert.ok(pineTypes.has('hemp'), 'pinewave_isle must spawn hemp');

  // 2. Whitecliff Isle sculpted chunk + copper/tin/quartz/magnetite/clay
  const tWc0 = performance.now();
  const wcChunk = generateChunk(seed, whitecliff.cx, whitecliff.cz);
  const wcMs = performance.now() - tWc0;
  assert.ok(wcMs < 30, `whitecliff_isle generation took ${wcMs.toFixed(2)}ms (>= 30ms budget)`);
  assert.equal(wcChunk.biomeId, 'whitecliff_isle');
  assert.equal(wcChunk.hasLand, true);
  assert.ok(wcChunk.dockAnchor && wcChunk.landmarkSpec);

  const wcTypes = new Set(wcChunk.resources.map((r) => r.resourceType));
  for (const required of ['copper_ore', 'tin_ore', 'quartz', 'magnetite', 'clay']) {
    assert.ok(wcTypes.has(required), `whitecliff_isle must spawn ${required}`);
  }

  // 3. Stepping-stone chunk produces actual land
  const stoneChunk = generateChunk(seed, stone0.cx, stone0.cz);
  assert.equal(stoneChunk.category, 'stepping_stone');
  assert.equal(stoneChunk.hasLand, true);
  assert.ok(['coconut_sandbar', 'mossy_reef_cluster'].includes(stoneChunk.biomeId));

  // 4. Chunk generation speed benchmark across 40 outer chunks (< 30ms each!)
  let maxMs = 0;
  let totalMs = 0;
  const sampleCount = 40;
  for (let i = 0; i < sampleCount; i++) {
    const cx = 14 + (i % 8);
    const cz = 14 + Math.floor(i / 8);
    const t0 = performance.now();
    const ch = generateChunk(seed, cx, cz);
    const dt = performance.now() - t0;
    totalMs += dt;
    if (dt > maxMs) maxMs = dt;
    assert.equal(ch.isCore, false);
    assert.ok(ch.heightField.length === ch.gridRes * ch.gridRes);
  }
  const avgMs = totalMs / sampleCount;
  assert.ok(maxMs < 30, `Max outer chunk gen ${maxMs.toFixed(2)}ms >= 30ms`);
  assert.ok(avgMs < 15, `Average outer chunk gen ${avgMs.toFixed(2)}ms too slow`);

  // 5. Outer chunk statistical distribution check (60% open_sea / 25% island / 10% reef / 5% wonder)
  const counts = { open_sea: 0, island: 0, reef: 0, wonder: 0 };
  const totalRolls = 1000;
  for (let i = 0; i < totalRolls; i++) {
    const roll = hashChunkFloat(seed, 30 + (i % 50), 30 + Math.floor(i / 50), 101);
    counts[classifyOuterChunkRoll(roll)] += 1;
  }
  assert.ok(counts.open_sea / totalRolls > 0.54 && counts.open_sea / totalRolls < 0.66);
  assert.ok(counts.island / totalRolls > 0.20 && counts.island / totalRolls < 0.30);
  assert.ok(counts.reef / totalRolls > 0.06 && counts.reef / totalRolls < 0.14);
  assert.ok(counts.wonder / totalRolls > 0.02 && counts.wonder / totalRolls < 0.09);

  // Distance-tiered rarity scales monotonically
  assert.ok(getDistanceTier(200).rarityMultiplier < getDistanceTier(700).rarityMultiplier);
  assert.ok(getDistanceTier(700).rarityMultiplier < getDistanceTier(1300).rarityMultiplier);
  assert.ok(getDistanceTier(1300).rarityMultiplier < getDistanceTier(2200).rarityMultiplier);
  assert.ok(getDistanceTier(2200).rarityMultiplier < getDistanceTier(3500).rarityMultiplier);
  assert.ok(BIOME_TABLE.coconut_sandbar && BIOME_TABLE.mossy_reef_cluster);

  // 6. Web Worker message wrapper returns transferable Float32Array buffer
  const { response, transferables } = handleChunkWorkerRequest({
    type: 'generate',
    requestId: 7,
    worldSeed: seed,
    cx: pine.cx,
    cz: pine.cz,
  });
  assert.equal(response.type, 'generated');
  assert.equal(response.requestId, 7);
  assert.equal(transferables.length, 1);
  assert.equal(transferables[0], response.chunk.heightField.buffer);
});

test('M0 idbStore: memory fallback, all 4 stores, chunkDiff round-trip, dual-slot recovery & JSON export/import', async () => {
  const store = createIdbStore({ dbName: 'yoi_test_unit' });
  await store.open();
  assert.equal(store.backend, 'memory');
  assert.deepEqual([...STORE_NAMES], ['meta', 'chunkDiffs', 'ships', 'blueprints']);

  // 1. Chunk diff round-trip + empty-diff pruning
  const diffIn = {
    cx: 2,
    cz: 4,
    harvestedNodes: {
      '2,4:node_0_hardwood_tree': { harvestedDay: 2, regrowDay: 5, nodeKind: 'hardwood_tree' },
    },
    buildCells: { '2,4|10,2,-4': { partId: 'bamboo_channel', rot: 1 } },
  };
  await store.saveChunkDiff('2,4', diffIn);
  const diffOut = await store.loadChunkDiff('2,4');
  assert.equal(diffOut.chunkKey, '2,4');
  assert.equal(diffOut.harvestedNodes['2,4:node_0_hardwood_tree'].regrowDay, 5);
  assert.equal(diffOut.buildCells['2,4|10,2,-4'].partId, 'bamboo_channel');

  // Empty diff is automatically pruned to shrink save size
  const pruned = await store.saveChunkDiff('9,9', { harvestedNodes: {}, buildCells: {} });
  assert.equal(pruned.pruned, true);
  assert.equal(await store.loadChunkDiff('9,9'), null);

  // 2. Ships & blueprints CRUD
  await store.saveShip({ id: 'ship_raft_1', name: '初始木筏', modules: [{ id: 'raft_plank', x: 0, z: 0 }] });
  await store.saveBlueprint({ id: 'bp_water_farm', name: '梯田冲收农场', cells: [] });
  assert.equal((await store.listShips()).length, 1);
  assert.equal((await store.listBlueprints()).length, 1);

  // 3. Dual-slot safe writes & corruption fallback recovery
  const s1 = await store.saveMetaSlot({ worldSeed: 20261207, day: 1, coins: 120 });
  assert.equal(s1.slot, 'a');
  const s2 = await store.saveMetaSlot({ worldSeed: 20261207, day: 2, coins: 350 }, { dailyBackupDay: 2 });
  assert.equal(s2.slot, 'b');

  const loadedNormal = await store.loadMetaSlot();
  assert.equal(loadedNormal.ok, true);
  assert.equal(loadedNormal.slot, 'b');
  assert.equal(loadedNormal.recoveredFromBackup, false);
  assert.equal(loadedNormal.data.coins, 350);

  // Simulate active slot (`b`) corruption -> must recover automatically from healthy slot (`a`)!
  const corruptedRec = await store.get('meta', 'world_meta:slot_b');
  corruptedRec.data.coins = 999999; // tamper without updating checksum
  await store.put('meta', corruptedRec);

  const recovered = await store.loadMetaSlot();
  assert.equal(recovered.ok, true);
  assert.equal(recovered.slot, 'a');
  assert.equal(recovered.recoveredFromBackup, true);
  assert.equal(recovered.data.coins, 120);

  // Restore clean slot b before export
  await store.saveMetaSlot({ worldSeed: 20261207, day: 3, coins: 480 });

  // 4. Full JSON export / import round-trip & tamper rejection
  const exportedJson = await store.exportAllToJson();
  const store2 = new IdbStore({ dbName: 'yoi_test_restore', forceMemory: true });
  await store2.open();

  const importRes = await store2.importAllFromJson(exportedJson);
  assert.equal(importRes.ok, true);
  assert.equal(importRes.counts.chunkDiffs, 1);
  assert.equal(importRes.counts.ships, 1);
  assert.equal(importRes.counts.blueprints, 1);
  assert.equal((await store2.loadChunkDiff('2,4')).harvestedNodes['2,4:node_0_hardwood_tree'].regrowDay, 5);
  assert.equal((await store2.loadMetaSlot()).data.coins, 480);

  // Tampered JSON must be rejected
  const tampered = exportedJson.replace('"coins":480', '"coins":99999');
  const badRes = await store2.importAllFromJson(tampered);
  assert.equal(badRes.ok, false);

  store.close();
  store2.close();
});

test('M0 + M4 ChunkManager: 5x5 window, 3x3 core protection, discovery, harvest & regrowDay regeneration', async () => {
  const seed = 20261207;
  const scene = new THREE.Scene();
  const origin = new FloatingOrigin({ threshold: 512 });
  const store = createIdbStore({ forceMemory: true });
  await store.open();

  const manager = new ChunkManager({
    scene,
    worldSeed: seed,
    floatingOrigin: origin,
    idbStore: store,
    useWorker: false,
    currentDay: 1,
  });

  // 1. At Stillwater Bay origin (0, 0): 5x5 window = 25 chunks minus 9 protected core chunks = 16 active chunks
  await manager.updateAsync(0, 0, 1);
  const originKeys = manager.getLoadedChunkKeys();
  assert.equal(originKeys.length, 16, `Expected 16 outer ring chunks around 3x3 core, got ${originKeys.length}`);
  for (const key of originKeys) {
    const [cx, cz] = key.split(',').map(Number);
    assert.equal(isCoreChunk(cx, cz), false, `Core chunk ${key} must NEVER be overwritten`);
  }

  // Core Stillwater Bay elevation delegates cleanly to core terrain
  const southBayVillageY = manager.getWorldElevationAt(0, -20);
  assert.ok(southBayVillageY > 0.5, `Expected positive Stillwater village height, got ${southBayVillageY}`);

  // Initially only Stillwater Bay is discovered
  assert.equal(manager.getDiscoveredIslands().length, 1);
  assert.equal(manager.getDiscoveredIslands()[0].id, 'stillwater_bay');

  // 2. Sail to Pinewave Isle -> discovers island, loads 5x5 chunks, exposes land elevation & nearby resources
  const pine = getMiddleRingIslands(seed).find((i) => i.id === 'pinewave_isle');
  await manager.updateAsync(pine.x, pine.z, 1);

  const discoveredIds = manager.getDiscoveredIslands().map((d) => d.id);
  assert.ok(discoveredIds.includes('pinewave_isle'), 'Sailing to pinewave_isle must mark it discovered');

  const pineElevation = manager.getWorldElevationAt(pine.x, pine.z);
  assert.ok(pineElevation > 0.4, `Expected dry land at pinewave center, got ${pineElevation}`);

  // Verify terrain mesh vertex Y matches heightField exactly
  const pineEntry = manager.getChunk(pine.cx, pine.cz);
  assert.ok(pineEntry && pineEntry.terrainMesh);
  const posAttr = pineEntry.terrainMesh.geometry.attributes.position;
  for (let i = 0; i < pineEntry.data.heightField.length; i += 37) {
    assert.ok(Math.abs(posAttr.getY(i) - pineEntry.data.heightField[i]) < 1e-5);
  }

  // 3. Harvest a resource node -> drops returned, hidden until regrowDay, persisted in idbStore, then regrows!
  const nearbyBefore = manager.getNearbyResources(pine.x, pine.z, 50, 1);
  assert.ok(nearbyBefore.length >= 15, `Expected >= 15 nearby resources on pinewave, got ${nearbyBefore.length}`);

  const targetNode = nearbyBefore.find((n) => n.resourceType === 'hardwood') || nearbyBefore[0];
  const harvestRes = manager.harvestResourceNode(targetNode.chunkKey, targetNode.nodeId, 1);
  assert.equal(harvestRes.ok, true);
  assert.ok(harvestRes.drops.length >= 1);
  assert.equal(harvestRes.regrowDay, 1 + (targetNode.regrowDays ?? 3));
  await manager.whenIdle();

  // Persisted diff exists in idbStore
  const savedDiff = await store.loadChunkDiff(targetNode.chunkKey);
  assert.ok(savedDiff && savedDiff.harvestedNodes[targetNode.nodeId]);
  assert.equal(savedDiff.harvestedNodes[targetNode.nodeId].regrowDay, harvestRes.regrowDay);

  // Double-harvesting before regrowDay fails cleanly
  const dupRes = manager.harvestResourceNode(targetNode.chunkKey, targetNode.nodeId, 2);
  assert.equal(dupRes.ok, false);
  assert.equal(dupRes.reason, 'already_harvested');

  // Depleted node is hidden from getNearbyResources on day 2 and day 3
  assert.equal(
    manager.getNearbyResources(pine.x, pine.z, 50, 2).some((n) => n.nodeId === targetNode.nodeId),
    false
  );
  assert.equal(
    manager.getNearbyResources(pine.x, pine.z, 50, harvestRes.regrowDay - 1).some((n) => n.nodeId === targetNode.nodeId),
    false
  );

  // Advancing to regrowDay restores the node AND prunes the empty diff from idbStore!
  const advRes = manager.advanceDay(harvestRes.regrowDay);
  await manager.whenIdle();
  assert.equal(advRes.regrownCount, 1);
  assert.equal(
    manager.getNearbyResources(pine.x, pine.z, 50, harvestRes.regrowDay).some((n) => n.nodeId === targetNode.nodeId),
    true
  );
  assert.equal(await store.loadChunkDiff(targetNode.chunkKey), null, 'Empty regrown diff must be pruned from idbStore');

  // 4. Sail 3000m+ away -> unloads old chunks, maintains <= 25 active chunks, rebases FloatingOrigin cleanly
  await manager.updateAsync(3100, 1400, harvestRes.regrowDay);
  assert.equal(manager.getLoadedChunkKeys().length, 25);
  assert.ok(origin.rebaseCount >= 1);
  assert.equal(manager.getChunk(pine.cx, pine.cz), null, 'Far-away pinewave chunk must be unloaded');

  // All mounted Three.js chunk groups stay near local origin (< 512m) after rebase
  for (const key of manager.getLoadedChunkKeys()) {
    const entry = manager.getChunkByKey(key);
    assert.ok(
      Math.hypot(entry.group.position.x, entry.group.position.z) < 512,
      `Chunk ${key} local position drifted far from origin after rebase`
    );
  }

  // Unloaded chunk elevation safely returns DEEP_SEA_ELEVATION
  assert.equal(manager.getWorldElevationAt(pine.x, pine.z), DEEP_SEA_ELEVATION);

  manager.dispose();
  assert.equal(scene.children.includes(manager.root), false);
  store.close();
});

test('M0 + M4 Guardrail: zero EffectComposer references across all world-chunks modules', async () => {
  const files = [
    'src/world/worldSeed.js',
    'src/world/FloatingOrigin.js',
    'src/world/chunks/biomeTable.js',
    'src/world/chunks/chunkGenerator.js',
    'src/world/chunks/chunkWorker.js',
    'src/world/chunks/ChunkManager.js',
    'src/save/idbStore.js',
  ];
  for (const rel of files) {
    const src = await readFile(resolve(rel), 'utf8');
    assert.equal(src.includes('EffectComposer'), false, `${rel} must never reference EffectComposer`);
  }
});
