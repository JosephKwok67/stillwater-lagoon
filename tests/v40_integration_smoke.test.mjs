import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';

import { createEventBus } from '../src/core/eventBus.js';
import {
  createGameState,
  CURRENT_SAVE_VERSION,
  V10_SCHEMA_VERSION,
} from '../src/core/gameState.js';
import { createGameClock } from '../src/core/clock.js';
import { createSleepSequence } from '../src/core/sleepSequence.js';
import { createCameraDirector } from '../src/core/cameraDirector.js';
import { FloatingOrigin } from '../src/world/FloatingOrigin.js';
import { createChunkManager } from '../src/world/chunks/ChunkManager.js';
import { createIdbStore } from '../src/save/idbStore.js';
import { createBuildGrid } from '../src/sandbox/buildGrid.js';
import { createBuildModeRenderer } from '../src/sandbox/buildModeRenderer.js';
import { createSimScheduler } from '../src/sim/SimScheduler.js';
import { getEnvironmentAt } from '../src/sim/tides.js';
import {
  STARTER_RAFT_BLUEPRINT,
  SCOUT_BOAT_BLUEPRINT,
} from '../src/ships/shipModules.js';
import {
  evaluateShipStats,
  createShipState,
  stepModularShip,
} from '../src/ships/shipPhysics.js';
import { createModularShipMesh } from '../src/ships/shipRender.js';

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

function withMockWindow(savedObj, fn) {
  const prevWin = globalThis.window;
  const storage = createMemoryStorage();
  if (savedObj) {
    storage.setItem('stillwater_fishing_adventure_save_v1', JSON.stringify(savedObj));
  }
  globalThis.window = {
    localStorage: storage,
    setTimeout: (cb) => {
      cb();
      return 1;
    },
    clearTimeout: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    innerWidth: 1440,
    innerHeight: 900,
  };
  try {
    return fn(storage);
  } finally {
    globalThis.window = prevWin;
  }
}

test('v4.0 integration: gameState v10 fields, materials, ships, world seed & legacy v9 backward compat', () => {
  withMockWindow(
    {
      version: 9,
      worldSeed: 20261207,
      day: 12,
      coins: 2400,
      farmPlots: Array.from({ length: 12 }, (_, idx) => ({
        index: idx,
        soilState: idx < 2 ? 'watered' : 'grass',
        cropId: idx === 0 ? 'wheat' : null,
        growthDays: idx === 0 ? 1 : 0,
        growthStage: idx === 0 ? 3 : 0,
        plantedDay: idx === 0 ? 11 : null,
        lastWateredDay: idx < 2 ? 12 : null,
        fertilized: false,
      })),
    },
    () => {
      const bus = createEventBus();
      const gs = createGameState(bus);

      assert.equal(CURRENT_SAVE_VERSION, 9);
      assert.equal(V10_SCHEMA_VERSION, 10);
      assert.equal(gs.data.version, 9);
      assert.equal(gs.data.v40SchemaVersion, 10);
      assert.equal(gs.data.coins, 2400);

      // World seed & discovered islands helpers
      assert.equal(gs.getWorldSeed(), 20261207);
      assert.deepStrictEqual(gs.getDiscoveredIslands(), ['stillwater_bay']);
      assert.equal(gs.markDiscoveredIsland('pinewave_isle'), true);
      assert.equal(gs.markDiscoveredIsland('pinewave_isle'), false);
      assert.deepStrictEqual(gs.getDiscoveredIslands(), ['stillwater_bay', 'pinewave_isle']);

      // Legacy farmPlots migrated into sandbox.initialTilledPlots
      assert.equal(gs.data.sandbox.initialTilledPlots.length, 2);

      // Materials consume & 100% refund helpers (both object map & recipe array)
      const beforePlank = gs.getMaterialCount('wood_plank');
      assert.ok(beforePlank >= 16);
      assert.equal(gs.consumeSandboxMaterials([{ itemId: 'wood_plank', count: 4 }]), true);
      assert.equal(gs.getMaterialCount('wood_plank'), beforePlank - 4);
      gs.refundSandboxMaterials([{ itemId: 'wood_plank', count: 4 }]);
      assert.equal(gs.getMaterialCount('wood_plank'), beforePlank);

      // Atomic rejection when short on materials
      assert.equal(gs.consumeSandboxMaterials({ wood_plank: 9999 }), false);
      assert.equal(gs.getMaterialCount('wood_plank'), beforePlank);

      // Active tool & ship blueprint helpers
      assert.equal(gs.getActiveTool(), 'fishing_rod');
      gs.setActiveTool('hoe');
      assert.equal(gs.getActiveTool(), 'hoe');

      assert.equal(gs.getActiveShipBlueprint().id, STARTER_RAFT_BLUEPRINT.id);
      assert.equal(gs.isUsingModularShip(), false);
      gs.saveShipBlueprint(SCOUT_BOAT_BLUEPRINT);
      assert.equal(gs.getShipBlueprints().length, 1);
      gs.setActiveShipBlueprint(SCOUT_BOAT_BLUEPRINT, { useModular: true });
      assert.equal(gs.isUsingModularShip(), true);
      assert.equal(gs.getActiveShipBlueprint().id, SCOUT_BOAT_BLUEPRINT.id);
    }
  );
});

test('v4.0 integration: sleepSequence invokes gameClock-driven SimScheduler.simulateSleepElapsed before dawn reset', () => {
  withMockWindow(null, () => {
    const bus = createEventBus();
    const gs = createGameState(bus);
    // Bedtime at 21:00 (1260 min) -> wake at 07:00 (420 min) = exactly 600 game minutes (10.0 hours)
    gs.data.clock.minuteOfDay = 1260;

    const clock = createGameClock({ gameState: gs, eventBus: bus, speciesCatalog: [] });
    const buildGrid = createBuildGrid();
    buildGrid.placePart(2, 1, 2, 'collect_chest');
    const simScheduler = createSimScheduler({ buildGrid, deterministic: true });
    simScheduler.registerAnchoredProducer({
      id: 'home_press',
      wx: 1,
      wy: 1,
      wz: 2,
      chestWx: 2,
      chestWy: 1,
      chestWz: 2,
      itemId: 'wood_plank',
      itemsPerGameHour: 2,
    });

    const toasts = [];
    let wakeSimResult = null;
    const fakeAvatar = {
      root: new THREE.Group(),
      updateAnimation: () => {},
    };
    const fakePlayerController = {
      walkerState: { pos: new THREE.Vector3(0, 0, 0), yaw: 0 },
      clearKeys: () => {},
    };
    const fakeTown = {
      playerHome: {
        rotY: 0,
        worldAnchors: {
          bedLie: new THREE.Vector3(1, 0.5, 1),
          bedWake: new THREE.Vector3(2, 0, 2),
        },
      },
    };
    const seq = createSleepSequence({
      camera: new THREE.PerspectiveCamera(23, 16 / 9, 0.25, 960),
      town: fakeTown,
      playerAvatar: fakeAvatar,
      playerController: fakePlayerController,
      atmosphere: { applyPreset: () => {} },
      gameState: gs,
      gameClock: clock,
      simScheduler,
      showToast: (t) => toasts.push(t),
      syncWeatherUI: () => {},
      onWakeMorning: (_forecast, simRes) => {
        wakeSimResult = simRes;
      },
    });

    seq.start();
    // Advance through Stage 1 (0..0.45), Stage 2 (0.45..2.20), Stage 3 (2.20..2.75)
    for (let i = 0; i < 30; i++) {
      seq.update(0.1, i * 0.1);
    }

    assert.ok(wakeSimResult, 'Expected sleepSimResult from SimScheduler');
    assert.equal(wakeSimResult.startMinuteOfDay, 1260);
    assert.equal(wakeSimResult.endMinuteOfDay, 420);
    assert.equal(wakeSimResult.elapsedGameMinutes, 600);
    assert.equal(wakeSimResult.elapsedGameHours, 10);
    assert.ok(wakeSimResult.totalDeposited > 0, 'Overnight producer should deposit items into home chest');
    assert.equal(gs.data.day, 2);
    assert.equal(gs.data.clock.minuteOfDay, 420);
    assert.ok(toasts.some((t) => t.text.includes('自动收集')));
  });
});

test('v4.0 integration: cameraDirector supports 60° build & shipyard modes while preserving 45° default diorama', () => {
  withMockWindow(null, () => {
    const cam = new THREE.PerspectiveCamera(23, 16 / 9, 0.25, 960);
    const fakeCanvas = { addEventListener: () => {} };
    const fakeAvatar = { root: new THREE.Group() };

    const dir = createCameraDirector({
      camera: cam,
      canvas: fakeCanvas,
      playerAvatar: fakeAvatar,
      initialMode: 'boat',
    });

    assert.equal(dir.state.mode, 'boat');
    assert.equal(dir.state.targetPitchDeg, 50);

    dir.setMode('build', { x: 10, y: 1, z: -15 });
    assert.equal(dir.state.mode, 'build');
    assert.equal(dir.state.targetPitchDeg, 60);
    assert.equal(dir.state.buildTarget.x, 10);
    assert.equal(dir.state.buildTarget.z, -15);

    dir.setMode('shipyard');
    assert.equal(dir.state.mode, 'shipyard');
    assert.equal(dir.state.targetPitchDeg, 60);

    dir.setMode('walking');
    assert.equal(dir.state.targetPitchDeg, 48);
  });
});

test('v4.0 integration: ChunkManager + FloatingOrigin + SimScheduler + ModularShip live loop smoke (3000m+ sea)', async () => {
  const scene = new THREE.Scene();
  const floatingOrigin = new FloatingOrigin({ threshold: 512, snapToChunk: true });
  const idbStore = createIdbStore({ forceMemory: true });
  await idbStore.open();

  const chunkManager = createChunkManager({
    scene,
    worldSeed: 20261207,
    floatingOrigin,
    idbStore,
    useWorker: false,
    currentDay: 1,
  });

  // Sail modular scout ship far beyond legacy 172m clamp (e.g., to 3000m+)
  const shipStats = evaluateShipStats(SCOUT_BOAT_BLUEPRINT, 0);
  assert.equal(shipStats.canLaunch, true);
  const shipMesh = createModularShipMesh(SCOUT_BOAT_BLUEPRINT);
  const shipState = createShipState({ x: 3050, z: 120, yaw: 0, sailTrimDeg: 0 });
  const env = getEnvironmentAt({ minuteOfDay: 600, day: 1, weatherKey: 'breezy_clear', seasonId: 'spring' });

  const stepRes = stepModularShip(
    shipState,
    shipStats,
    { throttle: 1, steer: 0, trimRight: true },
    { ...env, getElevation: (wx, wz) => chunkManager.getWorldElevationAt(wx, wz) },
    0.05
  );
  assert.equal(stepRes.blocked, false);
  assert.ok(shipState.x > 3050, 'Ship must sail freely beyond 3000m with zero 172m boundary clamp');
  assert.ok(shipState.sailTrimDeg > 0, 'R key trimRight should adjust sailTrimDeg');

  const chunkUpdate = chunkManager.update(shipState.x, shipState.z, 1);
  assert.equal(chunkUpdate.rebased, true, 'FloatingOrigin must rebase at 3000m+');
  assert.ok(chunkUpdate.activeCount > 0 && chunkUpdate.activeCount <= 25);

  // BuildGrid + SimScheduler + BuildModeRenderer + Dock Cargo Receiver live loop
  const buildGrid = createBuildGrid();
  buildGrid.placePart(0, 1, 0, 'wood_chute', { orientation: 1 });
  const sim = createSimScheduler({ buildGrid, deterministic: true });
  const rendererCtrl = createBuildModeRenderer({
    scene,
    buildGrid,
    waterSim: sim.waterSim,
    powerNet: sim.powerNet,
    itemTransport: sim.itemTransport,
  });

  const anchor = shipMesh.getDockCargoAnchor();
  let received = 0;
  sim.itemTransport.registerDockCargoReceiver({
    id: 'smoke_ship',
    wx: 1.5,
    wy: 1,
    wz: 0.5,
    radius: anchor.radius,
    onDeposit: (_nx, _ny, _nz, payload) => {
      received += payload.count;
      return { accepted: true };
    },
  });
  sim.itemTransport.spawnItem(0, 1, 0, 'wood_plank', 5, { dir: 1, t: 0.5 });
  for (let i = 0; i < 4; i++) {
    sim.stepTick({ minuteOfDay: 600, day: 1, weatherKey: 'breezy_clear' });
  }
  assert.equal(received, 5, 'Docked ship cargo receiver must collect items rolling off wood_chute');

  rendererCtrl.update(0.016, 1.0, { windSpeed: env.wind.multiplier });
  const inspect = rendererCtrl.inspectCell(0, 1, 0);
  assert.equal(inspect.bodyPart?.partId, 'wood_chute');

  rendererCtrl.dispose();
  shipMesh.dispose();
  chunkManager.dispose();
  idbStore.close();
});

test('v4.0 integration: lazy UI modules, branding, zero EffectComposer & zero hotkey conflicts', () => {
  const buildUiSrc = fs.readFileSync(path.join(PROJECT_ROOT, 'src/sandbox/buildModeUI.js'), 'utf8');
  const shipyardUiSrc = fs.readFileSync(path.join(PROJECT_ROOT, 'src/ships/shipyardUI.js'), 'utf8');
  const mainSrc = fs.readFileSync(path.join(PROJECT_ROOT, 'src/main.js'), 'utf8');
  const htmlSrc = fs.readFileSync(path.join(PROJECT_ROOT, 'index.html'), 'utf8');

  // Module exports present
  assert.match(buildUiSrc, /export function createBuildModeUI/);
  assert.match(shipyardUiSrc, /export function createShipyardUI/);

  // Lazy-loaded via dynamic import() in main.js (never statically imported)
  assert.ok(!/import\s+.*from\s+['"]\.\/sandbox\/buildModeUI\.js['"]/.test(mainSrc));
  assert.ok(!/import\s+.*from\s+['"]\.\/ships\/shipyardUI\.js['"]/.test(mainSrc));
  assert.match(mainSrc, /import\(['"]\.\/sandbox\/buildModeUI\.js['"]\)/);
  assert.match(mainSrc, /import\(['"]\.\/ships\/shipyardUI\.js['"]\)/);

  // Zero EffectComposer anywhere in main.js or new UI
  assert.ok(!mainSrc.includes('EffectComposer'));
  assert.ok(!buildUiSrc.includes('EffectComposer'));
  assert.ok(!shipyardUiSrc.includes('EffectComposer'));

  // Branding & required HUD elements present without breaking legacy IDs
  assert.match(htmlSrc, /<title>YOIsland · 静水湾<\/title>/);
  assert.ok(htmlSrc.includes('id="btn-open-build"'));
  assert.ok(htmlSrc.includes('id="btn-open-shipyard"'));
  assert.ok(htmlSrc.includes('id="hud-wind-tide-pill"'));
  assert.ok(htmlSrc.includes('id="hand-tool-bar"'));
  assert.ok(htmlSrc.includes('id="btn-open-basket"'));
  assert.ok(htmlSrc.includes('id="loading-curtain"'));

  // Hotkey separation: C = build mode, V = shipyard, B = basket, E = interact
  assert.match(mainSrc, /e\.code === 'KeyC'[\s\S]{0,160}toggleBuildMode/);
  assert.match(mainSrc, /e\.code === 'KeyV'[\s\S]{0,160}toggleShipyard/);
  assert.match(mainSrc, /e\.code === 'KeyB'[\s\S]{0,160}btn-open-basket/);
  assert.match(mainSrc, /e\.code === 'KeyE'[\s\S]{0,200}interactionSystem\.trigger/);
});
