import test from 'node:test';
import assert from 'node:assert/strict';

import { createEventBus } from '../src/core/eventBus.js';
import { createGameState } from '../src/core/gameState.js';
import { createCoreResources } from '../src/sandbox/coreResources.js';
import { harvestResourceNode } from '../src/sandbox/gatheringSystem.js';
import { executeCraftRecipe, canCraftRecipe } from '../src/sandbox/craftingRecipes.js';
import { createBuildGrid } from '../src/sandbox/buildGrid.js';
import { createWaterSim } from '../src/sim/waterSim.js';
import { depositIntoChest, withdrawAllFromChest } from '../src/sim/itemTransport.js';
import { createChunkManager } from '../src/world/chunks/ChunkManager.js';
import { FloatingOrigin } from '../src/world/FloatingOrigin.js';
import { getMiddleRingLayout } from '../src/world/worldSeed.js';

function makeFreshGameState() {
  if (typeof globalThis.window === 'undefined') {
    const store = new Map();
    globalThis.window = {
      localStorage: {
        getItem: (k) => (store.has(k) ? store.get(k) : null),
        setItem: (k, v) => store.set(k, String(v)),
        removeItem: (k) => store.delete(k),
      },
      setTimeout: globalThis.setTimeout.bind(globalThis),
      clearTimeout: globalThis.clearTimeout.bind(globalThis),
    };
  }
  const bus = createEventBus();
  const gs = createGameState(bus);
  return { gs, bus };
}

test('Part 1.1: Stillwater Bay coreResources provide pine, bamboo, stone & flax with +3d regrowth', () => {
  const core = createCoreResources({ getElevation: () => 1.5, currentDay: 1 });
  const counts = core.getCounts();
  assert.ok(counts.total >= 30, `Expected >= 30 core nodes, got ${counts.total}`);

  const kinds = new Set(core.nodes.map((n) => n.nodeKind));
  assert.ok(kinds.has('wood'), 'Core island must have coastal pine');
  assert.ok(kinds.has('bamboo_grove'), 'Core island must have bamboo groves');
  assert.ok(kinds.has('stone_boulder'), 'Core island must have stone boulders');
  assert.ok(kinds.has('hemp_patch'), 'Core island must have wild flax patches');

  // Axe harvests bamboo; wrong tool rejected
  const bamboo = core.nodes.find((n) => n.nodeKind === 'bamboo_grove');
  assert.equal(harvestResourceNode(bamboo, { toolId: 'pickaxe', currentDay: 1 }).ok, false);
  const hCheck = harvestResourceNode(bamboo, { toolId: 'axe', currentDay: 1 });
  assert.equal(hCheck.ok, true);
  const hRes = core.harvestResourceNode(bamboo.id, 1);
  assert.equal(hRes.ok, true);
  assert.equal(hRes.regrowDay, 4);

  // Hand-forageable wild flax works even while holding fishing_rod!
  const flax = core.nodes.find((n) => n.nodeKind === 'hemp_patch');
  assert.equal(harvestResourceNode(flax, { toolId: 'fishing_rod', currentDay: 1 }).ok, true);

  // Depleted on day 2, regrows on day 4
  assert.equal(core.getNearbyResources(bamboo.x, bamboo.z, 2, 2).some((n) => n.id === bamboo.id), false);
  const reg = core.advanceDay(4);
  assert.equal(reg.regrownCount, 1);
  assert.equal(core.getNearbyResources(bamboo.x, bamboo.z, 2, 4).some((n) => n.id === bamboo.id), true);
  core.dispose();
});

test('Part 1.2: Full legitimate crafting chain (workbench, loom, Whitecliff blacksmith brass_gear) with zero cheat pouch', () => {
  const { gs } = makeFreshGameState();
  // Seed ONLY raw gathered materials + coins
  gs.data.coins = 300;
  gs.data.sandbox.materials = {
    wood_log: 10,
    hardwood: 2,
    flax_fiber: 12,
    copper_ore: 6,
    tin_ore: 3,
    seashell: 4,
    resin: 2,
  };

  assert.equal(executeCraftRecipe('craft_plank_from_log', { gameState: gs, times: 4 }).ok, true);
  assert.equal(executeCraftRecipe('craft_pole_from_log', { gameState: gs, times: 2 }).ok, true);
  assert.equal(executeCraftRecipe('craft_hemp_rope', { gameState: gs, times: 2 }).ok, true);
  assert.equal(executeCraftRecipe('craft_flax_cloth', { gameState: gs, times: 2 }).ok, true);
  assert.equal(executeCraftRecipe('craft_wood_barrel', { gameState: gs, times: 1 }).ok, true);
  assert.equal(executeCraftRecipe('craft_glow_float_handmade', { gameState: gs, times: 1 }).ok, true);
  assert.equal(executeCraftRecipe('forge_copper_nail', { gameState: gs, times: 1 }).ok, true);
  assert.equal(executeCraftRecipe('forge_brass_gear', { gameState: gs, times: 2 }).ok, true);

  const m = gs.getSandboxMaterials();
  assert.equal(m.wood_plank, 4); // 8 made - 4 used for barrel
  assert.equal(m.wood_pole, 4);
  assert.equal(m.hemp_rope, 1); // 2 made - 1 used for barrel
  assert.equal(m.flax_cloth, 2);
  assert.equal(m.wood_barrel, 1);
  assert.equal(m.glow_float, 1);
  assert.equal(m.copper_nail, 4);
  assert.equal(m.brass_gear, 2);
  assert.equal(canCraftRecipe('forge_brass_gear', { materials: m, coins: gs.data.coins }).ok, false);
});

test('Part 1.3: Pinewave & Whitecliff expose outer docks, walkable land, bamboo & Whitecliff blacksmith foundry', () => {
  const seed = 20260401;
  const layout = getMiddleRingLayout(seed);
  const pine = layout.islandById.get('pinewave_isle');
  const white = layout.islandById.get('whitecliff_isle');
  assert.ok(pine && white);

  const fo = new FloatingOrigin({ threshold: 512, snapToChunk: true });
  const cm = createChunkManager({ worldSeed: seed, floatingOrigin: fo, useWorker: false });

  cm.update(pine.x, pine.z, 1);
  const pineDocks = cm.getActiveOuterDocks().filter((d) => d.islandId === 'pinewave_isle');
  assert.ok(pineDocks.length >= 1, 'Pinewave Isle must expose a disembarkable dock');
  assert.equal(cm.isOuterWalkableAt(pine.x, pine.z), true, 'Pinewave Isle interior must be walkable');
  const pineNodes = cm.getNearbyResources(pine.x, pine.z, 60, 1);
  assert.ok(pineNodes.some((n) => n.nodeKind === 'bamboo_grove'), 'Pinewave Isle should include bamboo_grove');

  cm.update(white.x, white.z, 1);
  const whiteDocks = cm.getActiveOuterDocks().filter((d) => d.islandId === 'whitecliff_isle');
  assert.ok(whiteDocks.length >= 1, 'Whitecliff Isle must expose a disembarkable dock');
  assert.equal(cm.isOuterWalkableAt(white.x, white.z), true, 'Whitecliff Isle interior must be walkable');
  const landmarks = cm.getActiveOuterLandmarks();
  assert.ok(landmarks.some((lm) => lm.kind === 'quarry_foundry'), 'Whitecliff must expose quarry_foundry for Lao Tong');
  cm.dispose();
});

test('Part 1.4: Player-built piers are walkable, chests withdraw cleanly, and pumps lift water uphill', () => {
  const grid = createBuildGrid();
  assert.equal(grid.getWalkableDeckElevationAt(5.5, 10.5), null);
  grid.placePart(5, 0, 10, 'wood_pier_tile');
  const deckY = grid.getWalkableDeckElevationAt(5.5, 10.5);
  assert.ok(deckY >= 0.44, `Built wood_pier_tile must be walkable at >= 0.44m, got ${deckY}`);

  // Collect chest deposit + withdraw
  grid.placePart(6, 1, 10, 'collect_chest');
  const chestCell = grid.getCell(6, 1, 10);
  depositIntoChest(chestCell, 'crop_wheat', 15);
  depositIntoChest(chestCell, 'wood_log', 4);
  const wRes = withdrawAllFromChest(chestCell);
  assert.equal(wRes.ok, true);
  assert.equal(wRes.totalItems, 19);
  assert.equal(withdrawAllFromChest(chestCell).ok, false);

  // Hand pump uphill lift (+2 layers) + seawater toggle + source persistence
  const waterSim = createWaterSim({ buildGrid: grid });
  grid.placePart(0, 1, 0, 'hand_pump', { orientation: 1 });
  const liftRes = waterSim.setPumpLift(0, 1, 0, 2);
  assert.equal(liftRes.ok, true);
  assert.equal(liftRes.liftLayers, 2);
  waterSim.crankHandPump(0, 1, 0, 30);
  waterSim.step(0.25, {});
  const liftedWater = waterSim.getWaterAt(1, 3, 0);
  assert.ok(liftedWater && liftedWater.level === 8, 'Hand pump with +2 lift must output level 8 water at Y+2');

  waterSim.addWaterSource(-11, 2, -26, { waterType: 'freshwater', level: 8, outputDir: 2 });
  const exported = waterSim.exportWaterSources();
  assert.equal(exported.length, 1);
});

test('Part 1.5: Real ship cargo hold enforces slot cap + mass and Shipyard upgrades Lv1 -> Lv2 -> Lv3', () => {
  const { gs } = makeFreshGameState();
  // Starter cargo deposit enforces cap & updates mass
  const dep1 = gs.depositShipCargo('stone', 64, 2);
  assert.equal(dep1.accepted, true);
  assert.equal(dep1.usedSlots, 1);
  assert.ok(dep1.totalMass > 0, 'Cargo mass must be > 0');

  const dep2 = gs.depositShipCargo('wood_log', 64, 2);
  assert.equal(dep2.accepted, true);
  assert.equal(dep2.usedSlots, 2);

  // 3rd distinct item rejected when 2-slot hold is full!
  const dep3 = gs.depositShipCargo('copper_ore', 10, 2);
  assert.equal(dep3.accepted, false);

  // Unload moves items cleanly to player pouch & clears mass
  const unload = gs.unloadShipCargoToPouch();
  assert.equal(unload.ok, true);
  assert.equal(unload.totalItems, 128);
  assert.equal(gs.getShipCargoSummary(2).totalMass, 0);

  // Shipyard upgrades Lv1 -> Lv2 -> Lv3 legitimately
  assert.equal(gs.getShipyardTier(), 1);
  gs.data.coins = 1000;
  gs.refundSandboxMaterials({ hardwood: 30, copper_nail: 10, hemp_rope: 10, brass_gear: 5, flax_cloth: 10 });
  assert.equal(gs.upgradeShipyardTier(2).ok, true);
  assert.equal(gs.getShipyardTier(), 2);
  assert.equal(gs.upgradeShipyardTier(3).ok, true);
  assert.equal(gs.getShipyardTier(), 3);
});
