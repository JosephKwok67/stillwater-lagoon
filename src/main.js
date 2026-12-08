import './style.css';
import * as THREE from 'three';
import { clamp } from './noise.js';
import { underwaterSharedUniforms } from './underwaterMaterial.js';
import { createAtmosphereSystem, WEATHER_PRESETS } from './atmosphere.js';
import { buildLagoonEnvironment } from './environment.js';
import { buildLakesideTown } from './town.js';
import { buildMeadowGrass, setMeadowSeasonPalette } from './grass.js';
import { buildAquaticEcosystem, buildSwimmingCompanion } from './wildlife.js';
import { createPlayableBoat } from './boat.js';
import { createLagoonWater } from './water.js';
import { createPlayerAvatar } from './player.js';
import { createPointLightPool } from './core/lightPool.js';
import { createSeasonalAtmosphereEffects } from './world/seasonalParticles.js';
import { buildUnderwaterCoralReef } from './world/coralReef.js';
import { createLivingEcologyDirector } from './world/livingEcologyDirector.js';
import { createLongTermEcologySystem } from './systems/longTermEcologySystem.js';
import { getSeasonVisualPalette } from './data/seasonPalettes.js';
import { createEventBus } from './core/eventBus.js';
import { createGameState } from './core/gameState.js';
import { createInteractionSystem } from './core/interactionSystem.js';
import { createPlayerController } from './core/playerController.js';
import { createFishingSystem } from './core/fishingSystem.js';
import { createVoiceBlip } from './core/voiceBlip.js';
import { createDialogueSystem } from './core/dialogueSystem.js';
import { createCameraDirector, DEFAULT_DIORAMA_YAW_DEG, DEFAULT_DIORAMA_FOV } from './core/cameraDirector.js';
import { createClickToMoveController } from './core/clickToMove.js';
import { createLazyPanel } from './core/lazyPanel.js';
import { createGameClock } from './core/clock.js';
import { createShopAndModals } from './ui/shopAndModals.js';
import { createDayCycleModals } from './ui/dayCycleModals.js';
import { createV1HubModals } from './ui/v1HubModals.js';
import { createLoadingCurtain } from './ui/loadingCurtain.js';
import { createTutorialGuide } from './ui/tutorialGuide.js';
import { createTouchControls } from './ui/touchControls.js';
import { syncDeliveredGoodsIcons } from './data/economyCatalog.js';
import { loadIslandWorldData } from './world/islandData.js';
import { installGameplaySystems } from './systems/index.js';
import { getWaterZoneAt, getSpeciesEcology } from './data/speciesEcology.js';
import { createAudioEngine } from './audio/audioEngine.js';
import { createAmbientBed } from './audio/ambientBed.js';
import { attachSfxListeners } from './audio/sfxMap.js';
import { getWorldElevation } from './terrain.js';
import { FloatingOrigin } from './world/FloatingOrigin.js';
import { formatSeedShareString } from './world/worldSeed.js';
import { createChunkManager } from './world/chunks/ChunkManager.js';
import { createIdbStore } from './save/idbStore.js';
import { createBuildGrid, getSandboxCropSpec } from './sandbox/buildGrid.js';
import { createBuildModeRenderer } from './sandbox/buildModeRenderer.js';
import { HAND_TOOLS, getMaterialSpec, getPartSpec, getToolSpec } from './sandbox/partRegistry.js';
import { harvestResourceNode } from './sandbox/gatheringSystem.js';
import { createCoreResources, CORE_RESOURCE_CHUNK_KEY } from './sandbox/coreResources.js';
import { SANDBOX_SEED_TO_CROP, SANDBOX_CROP_TO_SEED } from './sandbox/craftingRecipes.js';
import { withdrawAllFromChest } from './sim/itemTransport.js';
import { getEnvironmentAt } from './sim/tides.js';
import { createSimScheduler } from './sim/SimScheduler.js';
import { createTowBarge } from './ships/towBarge.js';
import { createUnderwaterDiveSystem } from './world/underwaterDive.js';
import { applyMaxAnisotropyToScene } from './core/bakeVertexAO.js';
import {
  BAIT_CATALOG,
  PORTRAITS,
  MODEL_PATHS,
  COSMETIC_OUTFITS,
  BOAT_PAINTS,
  syncDeliveredFishIcons,
  getFishIconUrl,
  getRodSpec,
  getBaitSpec,
} from './core/assetRegistry.js';
import {
  fetchAssetManifest,
  loadCharacterGlb,
  loadBuildingGlb,
  loadTreeGlb,
  loadEnvironmentGlb,
  loadLagoonRockGlb,
  loadRowboatGlb,
  loadPropGlb,
  loadHillsideCottageGlb,
  loadIslandLandmarkGlb,
} from './core/glbLoader.js';

// ---------------------------------------------------------------------------
// 1. Core Foundation Systems
// ---------------------------------------------------------------------------
const eventBus = createEventBus();
const gameState = createGameState(eventBus);
const interactionSystem = createInteractionSystem(eventBus);
const audioEngine = createAudioEngine(gameState.data.settings?.audio);
const ambientBed = createAmbientBed(audioEngine);
attachSfxListeners(audioEngine, eventBus);
const voiceBlip = createVoiceBlip(audioEngine);
const dialogueSystem = createDialogueSystem({ voiceBlip, eventBus });

const QUALITY_PROFILES = {
  ultra: { maxDpr: 2.0, shadowSize: 4096, refractionScale: 0.72, grassScale: 1.0, maxLights: 8, fxScale: 1.0, envScale: 1.15 },
  high: { maxDpr: 1.5, shadowSize: 2048, refractionScale: 0.62, grassScale: 1.0, maxLights: 8, fxScale: 1.0, envScale: 1.0 },
  balanced: { maxDpr: 1.25, shadowSize: 1024, refractionScale: 0.50, grassScale: 0.72, maxLights: 6, fxScale: 0.65, envScale: 0.85 },
  low: { maxDpr: 1.0, shadowSize: 1024, refractionScale: 0.40, grassScale: 0.48, maxLights: 4, fxScale: 0.40, envScale: 0.65 },
};

const RESOLUTION_PRESETS = {
  auto: { label: '自动', targetH: null },
  '720p': { label: '720p HD', targetH: 720 },
  '1080p': { label: '1080p FHD', targetH: 1080 },
  '1440p': { label: '2K QHD', targetH: 1440 },
  '2160p': { label: '4K UHD', targetH: 2160 },
};

function detectDefaultQuality() {
  const cores = typeof navigator !== 'undefined' ? navigator.hardwareConcurrency || 8 : 8;
  return cores <= 2 ? 'balanced' : 'high';
}

let activeQualityKey =
  QUALITY_PROFILES[gameState.data.settings?.quality] ? gameState.data.settings.quality : detectDefaultQuality();
let activeResolutionKey =
  RESOLUTION_PRESETS[gameState.data.settings?.resolution] ? gameState.data.settings.resolution : 'auto';
let currentBufferW = Math.max(1, window.innerWidth);
let currentBufferH = Math.max(1, window.innerHeight);
let liveFps = 60;

// ---------------------------------------------------------------------------
// 2. Renderer & Scene Setup
// ---------------------------------------------------------------------------
const canvas = document.getElementById('scene-canvas');
if (canvas) {
  canvas.style.width = '100%';
  canvas.style.height = '100%';
}
const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  powerPreference: 'high-performance',
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, QUALITY_PROFILES[activeQualityKey].maxDpr));
renderer.setSize(window.innerWidth, window.innerHeight, false);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();

const camera = new THREE.PerspectiveCamera(DEFAULT_DIORAMA_FOV, window.innerWidth / window.innerHeight, 0.25, 960);

// Load full 360m × 360m Stillwater Isle 16-bit heightmap, linear splatmap & lot coordinates BEFORE world build!
const [{ buildTownNpcs }] = await Promise.all([import('./npcs.js'), loadIslandWorldData()]);

// ---------------------------------------------------------------------------
// 3. World, Enterable Town, Meadow, 3 Town NPCs, Ecosystem, Avatar, Boat & Water
// ---------------------------------------------------------------------------
// Wrap core 3x3 Stillwater Bay world in a dedicated root so FloatingOrigin rebases cleanly at 512m+
const coreWorldGroup = new THREE.Group();
coreWorldGroup.name = 'CoreStillwaterWorld';
scene.add(coreWorldGroup);

const atmosphere = createAtmosphereSystem(scene, renderer);
const environment = buildLagoonEnvironment(coreWorldGroup);
const town = buildLakesideTown(coreWorldGroup);
const meadow = buildMeadowGrass(coreWorldGroup, { town });
const townNpcs = buildTownNpcs(coreWorldGroup, town);
const ecosystem = buildAquaticEcosystem(coreWorldGroup);
const companion = buildSwimmingCompanion(scene);

const playerAvatar = createPlayerAvatar();
playerAvatar.setRodStyle(gameState.data.equipment.rodId);

const boat = createPlayableBoat(scene, playerAvatar, gameState.data.boatPose);
const water = createLagoonWater(scene, renderer, atmosphere);

// ---------------------------------------------------------------------------
// 3B. YOIsland v4.0 Open-Sea Chunks, Floating Origin, IndexedDB & 4Hz Contraption Sim
// ---------------------------------------------------------------------------
const floatingOrigin = new FloatingOrigin({ threshold: 512, snapToChunk: true });
floatingOrigin.addRoot(coreWorldGroup);

const idbStore = createIdbStore();
idbStore.open().catch((err) => console.warn('[YOIsland] IndexedDB open fallback:', err));

const chunkManager = createChunkManager({
  scene,
  worldSeed: gameState.getWorldSeed(),
  floatingOrigin,
  idbStore,
  coreElevationSampler: getWorldElevation,
  currentDay: gameState.data.day,
  initialDiscovered: gameState.getDiscoveredIslands(),
});

// Enable unlimited open-sea navigation (removes 172m boundary clamp!) + outer-island shoreline collision
boat.setOpenSeaSampler((lx, lz) => {
  const w = floatingOrigin.toWorld(lx, lz);
  return chunkManager.getWorldElevationAt(w.x, w.z);
});

const buildGrid = createBuildGrid();
// Allow walking seamlessly across player-built wooden piers, stone foundations & shipyard pads!
town.setExtraWalkableSampler?.({
  isWalkable: (wx, wz) => buildGrid.getWalkableDeckElevationAt(wx, wz) !== null,
  getElevation: (wx, wz) => buildGrid.getWalkableDeckElevationAt(wx, wz),
});

function isWorldWalkableLocal(lx, lz) {
  const w = floatingOrigin.toWorld(lx, lz);
  if (buildGrid.getWalkableDeckElevationAt(w.x, w.z) !== null) return true;
  if (Math.abs(w.x) <= 192 && Math.abs(w.z) <= 192) {
    return town.isWalkableLand(w.x, w.z);
  }
  return chunkManager.isOuterWalkableAt(w.x, w.z);
}

function getWorldWalkElevationLocal(lx, lz) {
  const w = floatingOrigin.toWorld(lx, lz);
  const builtY = buildGrid.getWalkableDeckElevationAt(w.x, w.z);
  let baseY;
  if (Math.abs(w.x) <= 192 && Math.abs(w.z) <= 192) {
    baseY = town.getWalkableElevation(w.x, w.z);
  } else {
    baseY = chunkManager.getOuterWalkableElevationAt(w.x, w.z);
  }
  return builtY !== null ? Math.max(builtY, baseY) : baseY;
}

// Native renewable gatherable resources on Stillwater Bay (pine, bamboo, stone, wild flax)
const coreResources = createCoreResources({
  parent: coreWorldGroup,
  getElevation: getWorldElevation,
  currentDay: gameState.data.day,
});

// Hydrate migrated legacy tilled farm plots into 1m sparse build grid
if (Array.isArray(gameState.data.sandbox?.initialTilledPlots)) {
  for (const p of gameState.data.sandbox.initialTilledPlots) {
    if (!p || !Number.isFinite(p.wx) || !Number.isFinite(p.wz)) continue;
    buildGrid.placePart(p.wx, Number.isFinite(p.wy) ? p.wy : 1, p.wz, 'tilled_soil', {
      replace: true,
      state: {
        soilState: p.soilState || 'tilled',
        cropId: p.cropId || null,
        growthDays: p.growthDays || 0,
        growthStage: p.growthStage || 0,
        plantedDay: p.plantedDay ?? null,
        lastWateredDay: p.lastWateredDay ?? null,
        fertilized: Boolean(p.fertilized),
      },
    });
  }
}

function syncShipCargoVisualsAndMass() {
  const info = boat.getModularShipInfo();
  const cap = info.active ? (info.stats?.cargoCapacity || 0) : 12;
  const summary = gameState.getShipCargoSummary(cap);
  if (info.active) {
    boat.setCargoMass(summary.totalMass);
    boat.setCargoFill(summary.usedSlots, Math.max(1, cap));
  }
  towBarge?.syncCargo?.(gameState.data.ships?.cargo || {}, boat.state);
  syncTowButtonUI?.();
  return summary;
}

function depositItemToDockedShip(payload) {
  if (!payload?.itemId || !payload?.count) return false;
  const info = boat.getModularShipInfo();
  const cap = info.active ? (info.stats?.cargoCapacity || 0) : 12;
  if (cap <= 0) return false;
  const res = gameState.depositShipCargo(payload.itemId, payload.count, cap);
  if (!res.accepted) return false;
  syncShipCargoVisualsAndMass();
  return { accepted: true, deposited: res.deposited, remaining: res.remaining };
}

const simScheduler = createSimScheduler({
  buildGrid,
  getGroundHeight: (wx, wz) => Math.floor(chunkManager.getWorldElevationAt(wx, wz)),
  onDockCargoDeposit: (_wx, _wy, _wz, payload) => depositItemToDockedShip(payload),
});

// Seed 2 permanent natural freshwater mountain springs on Stillwater Bay hillsides (GDD §7.1!)
const NATURAL_SPRING_SPOTS = [
  { wx: -11, wz: -26, outputDir: 2 }, // West terrace spring flowing south toward open west fields
  { wx: 14, wz: -28, outputDir: 2 },  // East hillside spring flowing south toward east slope
];
for (const sp of NATURAL_SPRING_SPOTS) {
  const sy = Math.max(1, Math.round(getWorldElevation(sp.wx, sp.wz)));
  simScheduler.waterSim.addWaterSource(sp.wx, sy, sp.wz, {
    waterType: 'freshwater',
    level: 8,
    outputDir: sp.outputDir,
  });
}

const buildModeRenderer = createBuildModeRenderer({
  scene,
  buildGrid,
  waterSim: simScheduler.waterSim,
  powerNet: simScheduler.powerNet,
  itemTransport: simScheduler.itemTransport,
});
floatingOrigin.addRoot(buildModeRenderer.root);

// Persist dirty buildGrid & coreResources chunk diffs safely into IndexedDB (preserving harvestedNodes!)
const buildDiffSaveTimers = new Map();
function persistBuildChunkDiff(ck) {
  if (!ck || !idbStore) return;
  if (buildDiffSaveTimers.has(ck)) window.clearTimeout(buildDiffSaveTimers.get(ck));
  const timer = window.setTimeout(async () => {
    buildDiffSaveTimers.delete(ck);
    try {
      const [cxStr, czStr] = String(ck).split(',');
      const cx = Number(cxStr);
      const cz = Number(czStr);
      const serialized = buildGrid.serializeChunkDiff(cx, cz);
      const existing = (await idbStore.loadChunkDiff(ck)) || { chunkKey: ck, cx, cz };
      const buildCellsObj = {};
      for (const c of serialized.cells) {
        buildCellsObj[`${c.lx},${c.wy},${c.lz}`] = true;
      }
      const nextRec = {
        ...existing,
        chunkKey: ck,
        cx,
        cz,
        buildCells: buildCellsObj,
        buildDiff: serialized.cells.length > 0 ? serialized : null,
      };
      if (ck === CORE_RESOURCE_CHUNK_KEY) {
        nextRec.coreHarvestedNodes = coreResources.exportHarvestedMap();
        nextRec.townHarvestedTrees = town.trees?.exportHarvestedMap?.() || {};
        nextRec.townHarvestedRocks = town.rocks?.exportHarvestedMap?.() || {};
      }
      await idbStore.saveChunkDiff(ck, nextRec);
    } catch (err) {
      console.warn('[YOIsland] Save build chunk diff skipped:', err);
    }
  }, 450);
  buildDiffSaveTimers.set(ck, timer);
}

// Restore persisted outer-chunk diffs, discovered islands, core resources & buildGrid contraptions
chunkManager
  .hydrateFromStore()
  .then(() => {
    for (const isl of chunkManager.getDiscoveredIslands()) {
      gameState.markDiscoveredIsland(isl.id);
    }
    syncWorldSeedAndIslandsUI?.();
  })
  .catch(() => {});

idbStore
  .loadAllChunkDiffs()
  .then((diffs) => {
    let loadedAny = false;
    for (const rec of diffs || []) {
      if (rec?.chunkKey === CORE_RESOURCE_CHUNK_KEY) {
        if (rec.coreHarvestedNodes) {
          coreResources.hydrateHarvestedMap(rec.coreHarvestedNodes, gameState.data.day);
        }
        if (rec.townHarvestedTrees) {
          town.trees?.hydrateHarvestedMap?.(rec.townHarvestedTrees, gameState.data.day);
        }
        if (rec.townHarvestedRocks) {
          town.rocks?.hydrateHarvestedMap?.(rec.townHarvestedRocks, gameState.data.day);
        }
      }
      if (rec?.buildDiff && Array.isArray(rec.buildDiff.cells) && rec.buildDiff.cells.length > 0) {
        buildGrid.loadChunkDiff(rec.buildDiff.cx, rec.buildDiff.cz, rec.buildDiff);
        loadedAny = true;
      }
    }
    if (loadedAny) buildModeRenderer.syncGridInstances(true);
  })
  .catch(() => {});

// Restore player's launched modular ship & real cargo mass if enabled in v10 save
if (gameState.isUsingModularShip()) {
  const bp = gameState.getActiveShipBlueprint();
  const initMass = gameState.getShipCargoSummary(999).totalMass;
  const attached = boat.attachModularShip(bp, null, { cargoMass: initMass });
  if (!attached.ok) {
    const retryEmpty = boat.attachModularShip(bp);
    if (!retryEmpty.ok) gameState.setUseModularShip(false);
  }
  syncShipCargoVisualsAndMass();
}

const playerController = createPlayerController({
  scene,
  playerAvatar,
  boat,
  town,
  companion,
  gameState,
  eventBus,
  floatingOrigin,
  isWorldWalkable: isWorldWalkableLocal,
  getWorldWalkElevation: getWorldWalkElevationLocal,
});

const fishingSystem = createFishingSystem({
  scene,
  playerAvatar,
  boat,
  town,
  ecosystem,
  playerController,
  gameState,
  eventBus,
});

const specMap = new Map(ecosystem.speciesCatalog.map((sp) => [sp.id, sp]));
const gameClock = createGameClock({
  gameState,
  eventBus,
  speciesCatalog: ecosystem.speciesCatalog,
});
const loadingCurtain = createLoadingCurtain({ maxWaitMs: 5200 });

const gameplaySystems = installGameplaySystems({
  eventBus,
  gameState,
  speciesCatalog: ecosystem.speciesCatalog,
  adapters: {
    setSpawnModifiers: (mods) => ecosystem.setSpawnModifiers?.(mods),
    setFishRunMarker: (runInfo) => environment.setFishRunMarker?.(runInfo),
    syncFarmVisuals: (plots) => town.syncFarmPlots?.(plots),
    syncHomeVisuals: (home) => town.syncHomeVisuals?.(home),
    setRestorationStage: (level) => {
      environment.setRestorationStage?.(level);
      if (level >= 3) {
        underwaterSharedUniforms.uCausticsIntensity.value = Math.max(
          underwaterSharedUniforms.uCausticsIntensity.value,
          0.95
        );
      }
    },
  },
});
town.syncHomeAquarium(gameState.data.aquariumFish);
town.syncReefForageVisuals?.(gameState.getReefCollectedMap());
atmosphere.applyPreset(gameState.data.weather);

// Objects strictly inland or atmospheric FX: skipped in water's off-screen refraction pass!
const seasonalFX = createSeasonalAtmosphereEffects(scene);
const lightPool = createPointLightPool(scene, { maxActive: QUALITY_PROFILES[activeQualityKey].maxLights });
// v3.2 Living Island Ecology Director (strictly observational obs_* fish schools + Wave-1 wildlife; visible in water refraction!)
const livingEcology = createLivingEcologyDirector(coreWorldGroup, { enabled: true, density: activeQualityKey });
window.__LIVING_ECOLOGY__ = livingEcology;
// Physical trailing tow cable + floating 3D cargo raft & Underwater Periscope Dive system
const towBarge = createTowBarge(scene);
towBarge.syncCargo(gameState.data.ships?.cargo || {}, boat.state);
const underwaterDive = createUnderwaterDiveSystem({
  scene,
  coreWorldGroup,
  getElevation: getWorldElevation,
});
// Hide non-underwater inland, outer-chunk & sandbox instanced pools from the offscreen underwater refraction pass
// (eliminates 50%+ redundant GPU draw calls & prevents frame spikes when approaching new islands!)
const refractionHiddenObjects = [
  town.inlandVisualGroup,
  townNpcs.root,
  seasonalFX.root,
  meadow.group,
  chunkManager.root,
  buildModeRenderer.root,
  coreResources.root,
  towBarge.root,
  underwaterDive.fxRoot,
];

// Lightweight 1-draw-call 3D tool impact particle burst pool (wood chips / stone sparks / soil clods / water droplets)
const TOOL_FX_COUNT = 24;
const toolFxGeo = new THREE.OctahedronGeometry(0.085, 0);
const toolFxMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.72, metalness: 0.08 });
const toolFxInst = new THREE.InstancedMesh(toolFxGeo, toolFxMat, TOOL_FX_COUNT);
toolFxInst.name = 'ToolImpactParticleBurst';
toolFxInst.frustumCulled = false;
toolFxInst.count = 0;
scene.add(toolFxInst);
refractionHiddenObjects.push(toolFxInst);
const toolFxParticles = [];
const toolFxDummy = new THREE.Object3D();
const toolFxColor = new THREE.Color();
const TOOL_FX_PALETTES = {
  axe: [0xc89552, 0x8f5d32, 0x67a84f, 0xe8c78a],
  pickaxe: [0x9ba6b0, 0xd8dfe6, 0xf5cc6b, 0x737d87],
  hoe: [0x8b6239, 0x6b4a2b, 0x7ab855, 0xa87d4e],
  bucket: [0x58c7e8, 0x9ae8ff, 0xe8fbff, 0x3ba6cc],
  hand: [0x9fd066, 0xe3e896, 0x74b358, 0xf2e4a8],
};

function spawnToolBurst(lx, ly, lz, toolId = 'axe') {
  const pal = TOOL_FX_PALETTES[toolId] || TOOL_FX_PALETTES.axe;
  for (let i = 0; i < 8; i++) {
    if (toolFxParticles.length >= TOOL_FX_COUNT) toolFxParticles.shift();
    const ang = (i / 8) * Math.PI * 2 + Math.random() * 0.55;
    const spd = 1.4 + Math.random() * 1.9;
    toolFxParticles.push({
      x: lx + (Math.random() - 0.5) * 0.25,
      y: ly + 0.35 + Math.random() * 0.35,
      z: lz + (Math.random() - 0.5) * 0.25,
      vx: Math.cos(ang) * spd,
      vy: 2.3 + Math.random() * 1.8,
      vz: Math.sin(ang) * spd,
      life: 0,
      maxLife: 0.38 + Math.random() * 0.18,
      hex: pal[i % pal.length],
    });
  }
}

function updateToolFxParticles(dt) {
  if (toolFxParticles.length === 0) {
    if (toolFxInst.count !== 0) toolFxInst.count = 0;
    return;
  }
  const cdt = Math.min(dt, 0.05);
  let writeIdx = 0;
  for (let i = 0; i < toolFxParticles.length; i++) {
    const p = toolFxParticles[i];
    p.life += cdt;
    if (p.life >= p.maxLife) continue;
    p.vy -= 9.5 * cdt;
    p.x += p.vx * cdt;
    p.y += p.vy * cdt;
    p.z += p.vz * cdt;
    const scale = Math.max(0.05, 1.0 - p.life / p.maxLife) * 1.15;
    toolFxDummy.position.set(p.x, p.y, p.z);
    toolFxDummy.rotation.set(p.life * 9, p.life * 7, 0);
    toolFxDummy.scale.setScalar(scale);
    toolFxDummy.updateMatrix();
    toolFxInst.setMatrixAt(writeIdx, toolFxDummy.matrix);
    toolFxColor.setHex(p.hex);
    toolFxInst.setColorAt(writeIdx, toolFxColor);
    toolFxParticles[writeIdx] = p;
    writeIdx += 1;
  }
  toolFxParticles.length = writeIdx;
  toolFxInst.count = writeIdx;
  if (writeIdx > 0) {
    toolFxInst.instanceMatrix.needsUpdate = true;
    if (toolFxInst.instanceColor) toolFxInst.instanceColor.needsUpdate = true;
  }
}

if (gameState.data.playerMode === 'walking') {
  const dock = town.docks.find((d) => d.id === gameState.data.mooredDockId) || town.docks[0];
  scene.add(playerAvatar.root);
  playerController.walkerState.pos.copy(dock.disembarkPos);
  playerController.walkerState.yaw = Math.PI;
  playerAvatar.root.position.copy(dock.disembarkPos);
  playerAvatar.root.rotation.set(0, Math.PI, 0);
  boat.setOccupied(false);
  boat.state.pos.copy(dock.boatMoorPos);
  boat.state.yaw = dock.boatMoorYaw;
  companion.teleportNear(dock.disembarkPos.x + 0.55, dock.disembarkPos.y, dock.disembarkPos.z + 0.35, true);
}

const allWaterColliders = [];
function registerCoreWaterCollider(wc) {
  if (!wc || !Number.isFinite(wc.x) || !Number.isFinite(wc.z)) return;
  if (!Number.isFinite(wc._worldX)) {
    wc._worldX = wc.x;
    wc._worldZ = wc.z;
  }
  wc.x = wc._worldX - floatingOrigin.originX;
  wc.z = wc._worldZ - floatingOrigin.originZ;
  allWaterColliders.push(wc);
}
function syncCoreWaterCollidersToOrigin() {
  const ox = floatingOrigin.originX;
  const oz = floatingOrigin.originZ;
  for (const wc of allWaterColliders) {
    if (Number.isFinite(wc._worldX)) {
      wc.x = wc._worldX - ox;
      wc.z = wc._worldZ - oz;
    }
  }
}
for (const c of environment.isletColliders) registerCoreWaterCollider(c);
for (const c of town.townColliders) registerCoreWaterCollider(c);
water.addRipple({ x: -1.65, z: -1.45, dirX: -0.9, dirZ: 0.42, mode: 1, radiusScale: 0.34, intensity: 0.55 });

// Async zero-404 hot-swap for Blender .glb characters, dog, seamless walk-in buildings & new fish PNGs
fetchAssetManifest()
  .then(async (manifest) => {
    if (!manifest) {
      loadingCurtain.finishNow();
      return;
    }

    if (Array.isArray(manifest.goodsIconsDelivered)) {
      syncDeliveredGoodsIcons(manifest.goodsIconsDelivered);
    }
    if (Array.isArray(manifest.fishIconsDelivered)) {
      syncDeliveredFishIcons(manifest.fishIconsDelivered);
      document.querySelectorAll('.species-item').forEach((el) => {
        const id = el.dataset.speciesId;
        const sp = specMap.get(id);
        const img = el.querySelector('img.species-thumb');
        if (sp && img) {
          img.src = getFishIconUrl(id, sp) || img.src;
        }
      });
    }

    const charFlags = manifest.characters || {};
    if (charFlags.player) {
      loadingCurtain.track(
        loadCharacterGlb(MODEL_PATHS.characters.player, { targetHeight: 1.24 })
          .then((adapter) => playerAvatar.attachGlb(adapter))
          .catch((err) => console.warn('[GLB] player.glb load failed:', err))
      );
    }
    if (charFlags.dog) {
      loadingCurtain.track(
        loadCharacterGlb(MODEL_PATHS.characters.dog, { targetHeight: 0.65, isQuadruped: true })
          .then((adapter) => companion.attachGlb(adapter))
          .catch((err) => console.warn('[GLB] dog.glb load failed:', err))
      );
    }
    for (const { id: npcId } of townNpcs.npcs) {
      if (charFlags[npcId]) {
        loadingCurtain.track(
          loadCharacterGlb(MODEL_PATHS.characters[npcId], { targetHeight: 1.26 })
            .then((adapter) => townNpcs.attachNpcGlb(npcId, adapter))
            .catch((err) => console.warn(`[GLB] ${npcId}.glb load failed:`, err))
        );
      }
    }

    const bldFlags = manifest.buildings || {};
    for (const bId of ['player_home', 'artisan_workshop', 'neighbor_east']) {
      if (bldFlags[bId]) {
        loadingCurtain.track(
          loadBuildingGlb(MODEL_PATHS.buildings[bId])
            .then((data) => town.attachBuildingGlb(bId, data))
            .catch((err) => console.warn(`[GLB] ${bId} load failed:`, err))
        );
      }
    }
    for (const lmId of ['market_stall', 'lighthouse']) {
      if (bldFlags[lmId] && MODEL_PATHS.buildings[lmId] && town.attachLandmarkGlb) {
        loadingCurtain.track(
          loadBuildingGlb(MODEL_PATHS.buildings[lmId])
            .then((data) => town.attachLandmarkGlb(lmId, data))
            .catch((err) => console.warn(`[GLB] ${lmId} load failed:`, err))
        );
      }
    }

    const envFlags = manifest.environment || {};
    const treeIds = ['tree_pine', 'tree_fir', 'tree_alder'].filter(
      (id) => envFlags[id] && MODEL_PATHS.environment?.[id]
    );
    if (treeIds.length && town.attachTreeGlbs) {
      loadingCurtain.track(
        Promise.allSettled(treeIds.map((id) => loadTreeGlb(MODEL_PATHS.environment[id]).then((data) => [id, data]))).then(
          (results) => {
            const loaded = {};
            for (const r of results) {
              if (r.status === 'fulfilled') loaded[r.value[0]] = r.value[1];
            }
            if (Object.keys(loaded).length) {
              town.attachTreeGlbs(loaded);
              chunkManager.setSharedGhibliAssets({ trees: loaded });
            }
          }
        )
      );
    }
    if (envFlags.backdrop_mountain && MODEL_PATHS.environment?.backdrop_mountain && town.attachBackdropMountainGlb) {
      loadingCurtain.track(
        loadEnvironmentGlb(MODEL_PATHS.environment.backdrop_mountain)
          .then((data) => town.attachBackdropMountainGlb(data))
          .catch((err) => console.warn('[GLB] backdrop_mountain load failed:', err))
      );
    }
    const rockIsletIds = ['rock_shore_wide', 'rock_cliff_crag', 'islet_plateau', 'islet_peak'].filter(
      (id) => envFlags[id] && MODEL_PATHS.environment?.[id]
    );
    if (rockIsletIds.length) {
      loadingCurtain.track(
        Promise.allSettled(
          rockIsletIds.map((id) =>
            loadLagoonRockGlb(MODEL_PATHS.environment[id], {
              causticsScale: id.startsWith('islet') ? 0.95 : 0.85,
              wetline: true,
            }).then((data) => [id, data])
          )
        ).then((results) => {
          const loaded = {};
          for (const r of results) {
            if (r.status === 'fulfilled') loaded[r.value[0]] = r.value[1];
          }
          if (Object.keys(loaded).length) {
            if (town.attachRockGlbs) town.attachRockGlbs(loaded);
            if (environment.attachIsletGlbs) environment.attachIsletGlbs(loaded);
          }
        })
      );
    }

    // Hero hand-painted wooden rowboat GLB
    const propFlags = manifest.props || {};
    if (propFlags.prop_market_front_props && MODEL_PATHS.props?.prop_market_front_props && town.attachMarketFrontPropsGlb) {
      loadingCurtain.track(
        loadBuildingGlb(MODEL_PATHS.props.prop_market_front_props)
          .then((data) => town.attachMarketFrontPropsGlb(data))
          .catch((err) => console.warn('[GLB] prop_market_front_props load failed:', err))
      );
    }
    if (propFlags.rowboat_v1 && MODEL_PATHS.props?.rowboat_v1 && boat.attachRowboatGlb) {
      loadingCurtain.track(
        loadRowboatGlb(MODEL_PATHS.props.rowboat_v1)
          .then((data) => boat.attachRowboatGlb(data))
          .catch((err) => console.warn('[GLB] rowboat_v1 load failed:', err))
      );
    }

    // 6 GPU-Instanced Village Props & Hydrangea Bushes
    const propIds = [
      'prop_hydrangea_bush',
      'prop_coastal_shrub',
      'prop_pier_crate',
      'prop_dock_barrel',
      'prop_harbor_lantern',
      'prop_promenade_bench',
    ].filter((id) => propFlags[id] && MODEL_PATHS.props?.[id]);
    if (propIds.length && town.attachPropGlbs) {
      loadingCurtain.track(
        Promise.allSettled(
          propIds.map((id) =>
            loadPropGlb(MODEL_PATHS.props[id], {
              windSway: id === 'prop_hydrangea_bush' || id === 'prop_coastal_shrub',
            }).then((data) => [id, data])
          )
        ).then((results) => {
          const loaded = {};
          for (const r of results) {
            if (r.status === 'fulfilled') loaded[r.value[0]] = r.value[1];
          }
          if (Object.keys(loaded).length) town.attachPropGlbs(loaded);
        })
      );
    }

    // 2 Hillside Background Cottage Variants
    const hillsideIds = ['house_hillside_dormer', 'house_hillside_stonebase'].filter(
      (id) => envFlags[id] && MODEL_PATHS.environment?.[id]
    );
    if (hillsideIds.length && town.attachHillsideCottageGlbs) {
      loadingCurtain.track(
        Promise.allSettled(
          hillsideIds.map((id) => loadHillsideCottageGlb(MODEL_PATHS.environment[id]).then((data) => [id, data]))
        ).then((results) => {
          const loaded = {};
          for (const r of results) {
            if (r.status === 'fulfilled') loaded[r.value[0]] = r.value[1];
          }
          if (Object.keys(loaded).length) town.attachHillsideCottageGlbs(loaded);
        })
      );
    }

    // v2.0 Milestone 2: 7 Baked Stillwater Isle Civic & East Harbor Landmarks
    const islandLandmarkIds = [
      'landmark_grand_market',
      'landmark_town_hall',
      'landmark_seaside_tavern',
      'landmark_windmill_mill',
      'landmark_customs_wharf',
      'landmark_smokehouse_cannery',
      'landmark_shipyard_guild',
    ].filter((id) => envFlags[id] && MODEL_PATHS.environment?.[id]);
    if (islandLandmarkIds.length && town.attachIslandLandmarkGlbs) {
      loadingCurtain.track(
        Promise.allSettled(
          islandLandmarkIds.map((id) =>
            loadIslandLandmarkGlb(MODEL_PATHS.environment[id]).then((data) => [id, data])
          )
        ).then((results) => {
          const loaded = {};
          for (const r of results) {
            if (r.status === 'fulfilled') loaded[r.value[0]] = r.value[1];
          }
          if (Object.keys(loaded).length) town.attachIslandLandmarkGlbs(loaded);
        })
      );
    }

    // v2.2: 4 Buildable Vacant-Lot 3D Workshops (Timber Salt, Artisan Bakery, Glass Pearl, Provision Depot)
    const vacantWorkshopIds = [
      'workshop_timber_salt',
      'workshop_artisan_bakery',
      'workshop_glass_pearl',
      'workshop_provision_depot',
    ].filter((id) => envFlags[id] && MODEL_PATHS.environment?.[id]);
    if (vacantWorkshopIds.length && town.attachVacantWorkshopGlbs) {
      loadingCurtain.track(
        Promise.allSettled(
          vacantWorkshopIds.map((id) =>
            loadIslandLandmarkGlb(MODEL_PATHS.environment[id]).then((data) => [id, data])
          )
        ).then((results) => {
          const loaded = {};
          for (const r of results) {
            if (r.status === 'fulfilled') loaded[r.value[0]] = r.value[1];
          }
          if (Object.keys(loaded).length) {
            town.attachVacantWorkshopGlbs(loaded);
            town.syncBuiltWorkshops?.(gameplaySystems.economy?.getBuiltWorkshops?.(), { instant: true });
          }
        })
      );
    }

    // v2.0 Milestone 2: Coastal Merchant Schooner (Moored at Berth 01 + Sailing Berth 02 Route!)
    if (propFlags.prop_merchant_schooner && MODEL_PATHS.props?.prop_merchant_schooner && town.attachMerchantSchoonerGlb) {
      loadingCurtain.track(
        loadIslandLandmarkGlb(MODEL_PATHS.props.prop_merchant_schooner)
          .then((data) => {
            if (town.attachMerchantSchoonerGlb(data) && Array.isArray(town.schoonerWaterColliders)) {
              for (const wc of town.schoonerWaterColliders) {
                registerCoreWaterCollider(wc);
              }
            }
          })
          .catch((err) => console.warn('[GLB] prop_merchant_schooner load failed:', err))
      );
    }

    // v2.7.0: Blender 5.3 Cycles-baked East Harbor Drydock + 2 Working Fishing Vessels (1-Draw-Call GLBs!)
    if (town.attachFisheryGlbs) {
      const fisheryKeys = [
        ['drydock', 'prop_east_drydock'],
        ['trawler', 'prop_fishing_trawler'],
        ['coldchain', 'prop_fishing_coldchain'],
      ].filter(([, k]) => envFlags[k] && MODEL_PATHS.environment?.[k]);
      if (fisheryKeys.length > 0) {
        loadingCurtain.track(
          Promise.all(
            fisheryKeys.map(([slotKey, glbKey]) =>
              loadIslandLandmarkGlb(MODEL_PATHS.environment[glbKey])
                .then((data) => [slotKey, data?.model || null])
                .catch((err) => {
                  console.warn(`[GLB] ${glbKey} load failed:`, err);
                  return [slotKey, null];
                })
            )
          ).then((pairs) => {
            const bundle = Object.fromEntries(pairs.filter(([, m]) => Boolean(m)));
            if (Object.keys(bundle).length) town.attachFisheryGlbs(bundle);
          })
        );
      }
    }

    loadingCurtain.markAllQueued();
  })
  .catch(() => loadingCurtain.finishNow());

// ---------------------------------------------------------------------------
// 4. DOM References, Toast & Weather/Quality Sync
// ---------------------------------------------------------------------------
const btnTown = document.getElementById('btn-focus-town');
const btnVoice = document.getElementById('btn-toggle-voice');
const pitchSlider = document.getElementById('ctrl-pitch');
const sunElevSlider = document.getElementById('ctrl-sun-elev');
const sunAzimSlider = document.getElementById('ctrl-sun-azim');
const sparkleSlider = document.getElementById('ctrl-sparkle');
const tweakPanel = document.getElementById('tweak-panel');
const fishPanel = document.getElementById('fish-panel');
const basketModal = document.getElementById('basket-modal');
const interactPromptEl = document.getElementById('interact-prompt');
const interactKeyEl = document.getElementById('interact-key');
const interactTextEl = document.getElementById('interact-text');
const toastEl = document.getElementById('toast-banner');
const toastImgEl = document.getElementById('toast-portrait');
const toastMsgEl = document.getElementById('toast-msg');

const biteAlertEl = document.getElementById('bite-alert');
const reelHudEl = document.getElementById('fishing-reel-hud');
const reelFishLabelEl = document.getElementById('reel-fish-label');
const reelMoodPillEl = document.getElementById('reel-mood-pill');
const reelProgressFillEl = document.getElementById('reel-progress-fill');
const reelProgressPctEl = document.getElementById('reel-progress-pct');
const reelTensionFillEl = document.getElementById('reel-tension-fill');
const reelTensionPctEl = document.getElementById('reel-tension-pct');
const btnReelHold = document.getElementById('btn-reel-hold');
const btnCastAction = document.getElementById('btn-cast-action');
const btnCastLabel = document.getElementById('btn-cast-label');

const catchModalEl = document.getElementById('catch-modal');
const catchBadgesEl = document.getElementById('catch-badges');
const catchFishImgEl = document.getElementById('catch-fish-img');
const catchFishFallbackEl = document.getElementById('catch-fish-fallback');
const catchFishNameEl = document.getElementById('catch-fish-name');
const catchFishMetaEl = document.getElementById('catch-fish-meta');
const catchFishFactEl = document.getElementById('catch-fish-fact');
const catchReleaseLabelEl = document.getElementById('catch-release-label');
const hudDepthBadgeEl = document.getElementById('hud-depth-badge');

let toastTimeout = null;
function showToast({ text, portrait = 'player', mood = 'neutral' }) {
  if (!toastEl || !toastMsgEl) return;
  toastMsgEl.textContent = text;
  if (toastImgEl) {
    toastImgEl.src = (PORTRAITS[portrait] && PORTRAITS[portrait][mood]) || PORTRAITS.player.neutral;
  }
  toastEl.classList.remove('hidden');
  if (toastTimeout) window.clearTimeout(toastTimeout);
  toastTimeout = window.setTimeout(() => {
    toastEl.classList.add('hidden');
  }, 4200);
}
eventBus.on('ui:toast', showToast);

const weatherButtons = document.querySelectorAll('.weather-btn[data-weather]');
function syncWeatherUI(presetKey) {
  const p = WEATHER_PRESETS[presetKey];
  if (!p) return;
  weatherButtons.forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.weather === presetKey);
  });
  if (sunElevSlider) sunElevSlider.value = String(p.elevation);
  if (sunAzimSlider) sunAzimSlider.value = String(p.azimuth);
  if (sparkleSlider) sparkleSlider.value = String(p.sparkleBoost);
  water.uniforms.uSparkleIntensity.value = p.sparkleBoost;
}
syncWeatherUI(gameState.data.weather);

const qualityButtons = document.querySelectorAll('.quality-btn[data-quality]');
const resolutionButtons = document.querySelectorAll('.resolution-btn[data-resolution]');
const btnToggleFullscreen = document.getElementById('btn-toggle-fullscreen');
const renderStatsEl = document.getElementById('settings-render-stats');

function syncRenderStatsUI() {
  if (!renderStatsEl) return;
  const qLabel =
    activeQualityKey === 'ultra'
      ? '4K旗舰'
      : activeQualityKey === 'high'
      ? '高画质'
      : activeQualityKey === 'balanced'
      ? '均衡'
      : '省电';
  const shadowSz = atmosphere.sunLight?.shadow?.mapSize?.x || 2048;
  renderStatsEl.textContent = `渲染缓冲：${currentBufferW}×${currentBufferH} · ${liveFps} FPS · ${qLabel} / ${shadowSz}px 阴影`;
}

function applyRenderResolution(resKey = activeResolutionKey, persist = false) {
  const validKey = RESOLUTION_PRESETS[resKey] ? resKey : 'auto';
  activeResolutionKey = validKey;
  const preset = RESOLUTION_PRESETS[validKey];
  resolutionButtons.forEach((btn) => btn.classList.toggle('active', btn.dataset.resolution === activeResolutionKey));

  const vw = Math.max(1, window.innerWidth);
  const vh = Math.max(1, window.innerHeight);
  const aspect = vw / vh;
  camera.aspect = aspect;
  camera.updateProjectionMatrix();

  if (canvas) {
    canvas.style.width = '100%';
    canvas.style.height = '100%';
  }

  if (preset.targetH) {
    const bufH = preset.targetH;
    const bufW = Math.max(1, Math.round(bufH * aspect));
    renderer.setPixelRatio(1);
    renderer.setSize(bufW, bufH, false);
    water.resize(bufW, bufH, 1);
    currentBufferW = bufW;
    currentBufferH = bufH;
  } else {
    const profile = QUALITY_PROFILES[activeQualityKey] || QUALITY_PROFILES.high;
    const dpr = Math.min(window.devicePixelRatio || 1, profile.maxDpr);
    renderer.setPixelRatio(dpr);
    renderer.setSize(vw, vh, false);
    water.resize(vw, vh, dpr);
    currentBufferW = Math.max(1, Math.round(vw * dpr));
    currentBufferH = Math.max(1, Math.round(vh * dpr));
  }

  if (persist) {
    gameState.setSetting('resolution', activeResolutionKey);
  }
  syncRenderStatsUI();
  return { width: currentBufferW, height: currentBufferH, preset: activeResolutionKey };
}

function syncFullscreenBtnUI() {
  if (!btnToggleFullscreen) return;
  const isFs = Boolean(document.fullscreenElement);
  btnToggleFullscreen.classList.toggle('active', isFs);
  btnToggleFullscreen.textContent = isFs ? '🗗 退出全屏模式 (Esc)' : '🖥️ 进入全屏体验 (推荐配合 4K UHD)';
}

function applyQualityPreset(key, persist = true) {
  const profile = QUALITY_PROFILES[key] || QUALITY_PROFILES.high;
  activeQualityKey = QUALITY_PROFILES[key] ? key : 'high';
  qualityButtons.forEach((btn) => btn.classList.toggle('active', btn.dataset.quality === activeQualityKey));

  water.setRefractionScale(profile.refractionScale);
  applyRenderResolution(activeResolutionKey, false);
  atmosphere.setShadowQuality(profile.shadowSize);
  atmosphere.setEnvironmentIntensityScale?.(profile.envScale ?? 1.0);
  meadow.setQualityScale(profile.grassScale);
  seasonalFX.setQualityScale(profile.fxScale);
  lightPool.setMaxActive(profile.maxLights);
  town.setQuality(activeQualityKey);
  livingEcology.setDensity(activeQualityKey);

  if (persist) {
    gameState.setSetting('quality', activeQualityKey);
  }
  syncRenderStatsUI();
}
applyQualityPreset(activeQualityKey, false);
syncFullscreenBtnUI();

const hudClockIconEl = document.getElementById('hud-clock-icon');
const hudDayNumEl = document.getElementById('hud-day-num');
const hudClockTimeEl = document.getElementById('hud-clock-time');
const hudDepthZoneEl = document.getElementById('hud-depth-zone');
const hudDepthValEl = document.getElementById('hud-depth-val');

const CLOCK_PHASE_SVGS = {
  morning:
    '<svg viewBox="0 0 20 20" fill="none"><circle cx="10" cy="11" r="4" fill="#F2A33C"/><path d="M10 3.2V5M4.5 5.6L5.8 6.9M15.5 5.6L14.2 6.9M2.5 13.5H17.5M4.5 16H15.5" stroke="#C96D24" stroke-width="1.6" stroke-linecap="round"/></svg>',
  day:
    '<svg viewBox="0 0 20 20" fill="none"><circle cx="10" cy="10" r="4.2" fill="#F5B83D" stroke="#C5791A" stroke-width="1.3"/><path d="M10 2.4V4.2M10 15.8V17.6M2.4 10H4.2M15.8 10H17.6M4.7 4.7L6 6M14 14L15.3 15.3M15.3 4.7L14 6M6 14L4.7 15.3" stroke="#C97D1B" stroke-width="1.5" stroke-linecap="round"/></svg>',
  overcast:
    '<svg viewBox="0 0 20 20" fill="none"><path d="M6.2 14.8H14.5C16.2 14.8 17.4 13.6 17.4 12C17.4 10.5 16.3 9.4 14.9 9.2C14.5 6.9 12.6 5.3 10.2 5.3C7.9 5.3 6 6.8 5.6 8.9C4 9.2 2.8 10.4 2.8 12C2.8 13.6 4.2 14.8 6.2 14.8Z" fill="#CFE3EC" stroke="#5A859C" stroke-width="1.5" stroke-linejoin="round"/></svg>',
  sunset:
    '<svg viewBox="0 0 20 20" fill="none"><circle cx="10" cy="11.5" r="4.3" fill="#EB7B4B"/><path d="M2.5 13.8H17.5M4.8 16.4H15.2M10 3.6V5.4M5 6.4L6.2 7.5M15 6.4L13.8 7.5" stroke="#B94B27" stroke-width="1.6" stroke-linecap="round"/></svg>',
  night:
    '<svg viewBox="0 0 20 20" fill="none"><path d="M13.8 13.4A5.4 5.4 0 0 1 7.6 4.6A5.6 5.6 0 1 0 15.4 12.4C14.9 12.9 14.4 13.2 13.8 13.4Z" fill="#F2D479" stroke="#8C6B28" stroke-width="1.3" stroke-linejoin="round"/><circle cx="14.6" cy="5.6" r="1.1" fill="#F2D479"/></svg>',
};

const btnWeatherFollowAuto = document.getElementById('btn-weather-follow-auto');
const seasonPreviewButtons = document.querySelectorAll('.season-btn[data-season-preview]');
const _terrainGrassTarget = new THREE.Color('#ffffff');
let _terrainGrassMixTarget = 0.0;
let _terrainFrostTarget = 0.0;

function getActiveVisualSeasonId() {
  const ov = gameState.data.world?.visualSeasonOverride || 'auto';
  if (ov !== 'auto') return ov;
  return gameClock.getTodayCalendarContext().seasonId;
}

function syncSeasonVisuals(instant = false) {
  const ov = gameState.data.world?.visualSeasonOverride || 'auto';
  seasonPreviewButtons.forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.seasonPreview === ov);
  });
  const activeSeasonId = getActiveVisualSeasonId();
  const pal = getSeasonVisualPalette(activeSeasonId);
  setMeadowSeasonPalette(pal, instant);
  _terrainGrassTarget.set(pal.terrainGrassTint || '#ffffff');
  _terrainGrassMixTarget = Number(pal.terrainGrassMix) || 0.0;
  _terrainFrostTarget = Number(pal.winterFrost) || 0.0;
  if (instant) {
    underwaterSharedUniforms.uSeasonGrassTint.value.copy(_terrainGrassTarget);
    underwaterSharedUniforms.uSeasonGrassMix.value = _terrainGrassMixTarget;
    underwaterSharedUniforms.uWinterFrost.value = _terrainFrostTarget;
  }
}

function syncDayBadgeUI(day, clk) {
  const s = clk?.season;
  if (hudDayNumEl) {
    const nextLabel = s ? `${s.icon} ${s.dateBadgeZh}` : `第 ${day} 天`;
    if (hudDayNumEl.textContent !== nextLabel) hudDayNumEl.textContent = nextLabel;
  }
  if (hudClockTimeEl && hudClockTimeEl.textContent !== clk.timeText) {
    hudClockTimeEl.textContent = clk.timeText;
  }
  if (btnWeatherFollowAuto) {
    btnWeatherFollowAuto.classList.toggle('hidden', !clk.visualOverride);
  }
  if (hudClockIconEl) {
    const visW = clk.activeVisualWeather || clk.autoWeather;
    const iconKey =
      clk.phase === 'day' && (visW === 'overcast' || visW === 'sea_mist' || visW === 'sunshower' || visW === 'snowfall')
        ? 'overcast'
        : clk.phase;
    if (hudClockIconEl.dataset.phase !== iconKey) {
      hudClockIconEl.dataset.phase = iconKey;
      hudClockIconEl.innerHTML = CLOCK_PHASE_SVGS[iconKey] || CLOCK_PHASE_SVGS.day;
    }
  }
}
syncSeasonVisuals(true);

function syncVoiceButtonUI(muted) {
  if (!btnVoice) return;
  btnVoice.classList.toggle('is-muted', Boolean(muted));
  btnVoice.setAttribute('aria-pressed', muted ? 'true' : 'false');
  btnVoice.title = muted ? '声音已关闭（点击开启）' : '声音已开启（点击一键静音）';
  const onEl = btnVoice.querySelector('.icon-sound-on');
  const offEl = btnVoice.querySelector('.icon-sound-off');
  if (onEl && offEl) {
    onEl.classList.toggle('hidden', Boolean(muted));
    offEl.classList.toggle('hidden', !muted);
  } else {
    btnVoice.textContent = muted ? '声音: 关' : '声音: 开';
  }
}

const initialAudio = gameState.data.settings?.audio || {
  muted: Boolean(gameState.data.settings?.voiceMuted),
  master: 0.85,
  ambient: 0.72,
  sfx: 0.85,
  voice: 0.80,
};
audioEngine.setSettings(initialAudio);
voiceBlip.setMuted(Boolean(initialAudio.muted || initialAudio.voice <= 0.01));
syncVoiceButtonUI(initialAudio.muted);

const volAmbientSlider = document.getElementById('ctrl-vol-ambient');
const volSfxSlider = document.getElementById('ctrl-vol-sfx');
const volVoiceSlider = document.getElementById('ctrl-vol-voice');
const autoClockCheck = document.getElementById('ctrl-auto-clock');
if (volAmbientSlider) volAmbientSlider.value = String(initialAudio.ambient ?? 0.72);
if (volSfxSlider) volSfxSlider.value = String(initialAudio.sfx ?? 0.85);
if (volVoiceSlider) volVoiceSlider.value = String(initialAudio.voice ?? 0.80);
if (autoClockCheck) autoClockCheck.checked = gameState.data.clock?.autoAdvance !== false;

// ---------------------------------------------------------------------------
// 5. Camera Director, Sleep Sequence, Day-Cycle Cards & Village Modals/Shop
// ---------------------------------------------------------------------------
let uiModals = null;
let dayCycleModals = null;
let v1HubModals = null;
const cameraDirector = createCameraDirector({
  camera,
  canvas,
  playerAvatar,
  initialMode: gameState.data.playerMode === 'walking' ? 'walking' : 'boat',
  btnTown,
  pitchSlider,
  onSpeciesHighlight: (id) => uiModals?.highlightSelectedSpecies(id),
  onFishingActionDown: () => fishingSystem.onActionDown(water.addRipple),
  getFishingPhase: () => fishingSystem.state.phase,
});

const sleepSequence = createLazyPanel(async () => {
  const { createSleepSequence } = await import('./core/sleepSequence.js');
  const sequence = createSleepSequence({
    camera,
    town,
    playerAvatar,
    playerController,
    atmosphere,
    gameState,
    gameClock,
    simScheduler,
    showToast,
    syncWeatherUI,
    onWakeMorning: (forecast) => {
      dayCycleModals?.openMorningPostcard(forecast);
    },
  });
  return { open: sequence.start, close() {}, isOpen: sequence.isActive, update: sequence.update };
}, (error) => panelError(error));

dayCycleModals = createDayCycleModals({
  gameState,
  gameClock,
  farmSystem: gameplaySystems.farm,
  specMap,
  eventBus,
  onConfirmSleep: () => sleepSequence.open(),
});

v1HubModals = createV1HubModals({
  gameState,
  systems: gameplaySystems,
  specMap,
  eventBus,
  playerController,
  showToast,
});

const panelError = (error) => {
  console.error('[Island panels]', error);
  showToast({ text: '面板暂时无法打开，请重试。', portrait: 'player', mood: 'neutral' });
};

const farmModal = createLazyPanel(async () => (await import('./ui/farmModal.js')).createFarmModal({
  gameState,
  farmSystem: gameplaySystems.farm,
  specMap,
  eventBus,
  showToast,
}), panelError);

const tutorialGuide = createTutorialGuide({
  gameState,
  eventBus,
  showToast,
});

const islandMinimap = createLazyPanel(async () => (await import('./ui/islandMinimap.js')).createIslandMinimap({
  gameState,
  boat,
  town,
  playerController,
  cameraDirector,
  eventBus,
  showToast,
}), panelError);

const economyModal = createLazyPanel(async () => (await import('./ui/economyModal.js')).createEconomyModal({
  gameState,
  gameClock,
  economyEngine: gameplaySystems.economy,
  eventBus,
  showToast,
}), panelError);

const homeDecorModal = createLazyPanel(async () => (await import('./ui/homeDecorModal.js')).createHomeDecorModal({
  gameState,
  homeDecorSystem: gameplaySystems.homeDecor,
  economyEngine: gameplaySystems.economy,
  showToast,
}), panelError);

// Lazy-loaded YOIsland v4.0-beta Crafting Workbench / Spinning Wheel / Whitecliff Blacksmith Modal (`K`)
const craftingModal = createLazyPanel(async () => (await import('./sandbox/craftingModal.js')).createCraftingModal({
  gameState,
  showToast,
  onCrafted: () => {
    buildModeUI.refresh?.();
    syncHandToolBarUI();
  },
}), panelError);

// Lazy-loaded YOIsland v4.0 Build Mode UI (`C` key / top-right `建造 C`)
const buildModeUI = createLazyPanel(async () => (await import('./sandbox/buildModeUI.js')).createBuildModeUI({
  canvas,
  camera,
  cameraDirector,
  gameState,
  buildGrid,
  buildModeRenderer,
  simScheduler,
  floatingOrigin,
  getElevationAt: (lx, lz) => {
    const w = floatingOrigin.toWorld(lx, lz);
    const coreE = Math.abs(w.x) <= 192 && Math.abs(w.z) <= 192 ? town.getWalkableElevation(w.x, w.z) : null;
    return coreE !== null ? coreE : chunkManager.getWorldElevationAt(w.x, w.z);
  },
  playerController,
  boat,
  showToast,
  onChunkModified: persistBuildChunkDiff,
  onOpenChanged: () => syncHandToolBarVisibility(),
  onOpenCrafting: (station) => craftingModal.open(station || 'workbench'),
}), panelError);

// Lazy-loaded YOIsland v4.0 Modular Shipyard UI (`V` key / top-right `造船台 V` / coastal shipyard pad `E`)
let preShipyardCamMode = 'boat';
const shipyardUI = createLazyPanel(async () => {
  const { createShipyardUI } = await import('./ships/shipyardUI.js');
  const ui = createShipyardUI({
    getInventory: () => gameState.getSandboxMaterials(),
    getCoins: () => gameState.data.coins,
    getCargoSummary: (cap) => gameState.getShipCargoSummary(cap),
    onUnloadCargo: () => {
      const res = gameState.unloadShipCargoToPouch();
      syncShipCargoVisualsAndMass();
      return res;
    },
    onUpgradeTier: (nextTier) => gameState.upgradeShipyardTier(nextTier),
    onOpenCrafting: (station) => craftingModal.open(station || 'workbench'),
    onConsumeMaterials: (costMap) => gameState.consumeSandboxMaterials(costMap),
    onRefundMaterials: (refundMap) => gameState.refundSandboxMaterials(refundMap),
    initialDesign: gameState.getActiveShipBlueprint(),
    tier: gameState.getShipyardTier(),
    getSavedBlueprints: () => gameState.getShipBlueprints(),
    onSaveBlueprint: (bp) => gameState.saveShipBlueprint(bp),
    onLaunchShip: ({ blueprint }) => {
      gameState.setActiveShipBlueprint(blueprint, { useModular: true });
      const cargoMass = gameState.getShipCargoSummary(999).totalMass;
      const res = boat.attachModularShip(blueprint, null, { cargoMass });
      if (res.ok) {
        syncShipCargoVisualsAndMass();
        syncShipModeButtonUI();
        syncWindTideHud(true);
      }
    },
    showToast,
  });
  return {
    open(opts = {}) {
      const curMode = cameraDirector.state.mode;
      if (curMode !== 'shipyard' && curMode !== 'build') preShipyardCamMode = curMode;
      cameraDirector.setMode('shipyard');
      ui.open({
        design: gameState.getActiveShipBlueprint(),
        tier: gameState.getShipyardTier(),
        ...opts,
      });
      const dlg = document.getElementById('yoisland-shipyard-dialog');
      if (dlg && !dlg.dataset.camRestoreBound) {
        dlg.dataset.camRestoreBound = '1';
        dlg.addEventListener('close', () => {
          if (cameraDirector.state.mode === 'shipyard') {
            cameraDirector.setMode(preShipyardCamMode);
          }
        });
      }
    },
    close() {
      ui.close();
      if (cameraDirector.state.mode === 'shipyard') {
        cameraDirector.setMode(preShipyardCamMode);
      }
    },
    isOpen: () => ui.isOpen(),
  };
}, panelError);

// Synchronize ALL world/actor/collider/camera/marker coordinates smoothly on FloatingOrigin 512m rebase
floatingOrigin.onRebase(({ dx, dz }) => {
  boat.shiftOrigin(dx, dz);
  towBarge.shiftOrigin(dx, dz);
  water.shiftOrigin(dx, dz);
  playerController.shiftOrigin(dx, dz);
  clickToMove?.shiftOrigin?.(dx, dz);
  cameraDirector.shiftOrigin(dx, dz);
  syncCoreWaterCollidersToOrigin();
  if (companion?.pos) {
    companion.pos.x -= dx;
    companion.pos.z -= dz;
  }
  if (companion?.root) {
    companion.root.position.x -= dx;
    companion.root.position.z -= dz;
  }
});

const ecoBadgeDotEl = document.getElementById('economy-badge-dot');
function syncEconomyBadgeDot() {
  if (!ecoBadgeDotEl) return;
  const e = gameplaySystems.economy.getEcon();
  const hasArrived = (e.fleet?.ships || []).some((s) => s.lastArrivedVoyage && !s.lastArrivedVoyage.settled);
  const hasRipeRelief = (e.relief?.pots || []).some((p) => p.active && p.ripe);
  const canRelief = gameplaySystems.economy.canClaimEmergencyRelief().ok;
  ecoBadgeDotEl.classList.toggle('hidden', !(hasArrived || hasRipeRelief || canRelief));
}
eventBus.on('economy:changed', syncEconomyBadgeDot);
syncEconomyBadgeDot();

uiModals = createShopAndModals({
  gameState,
  gameClock,
  systems: gameplaySystems,
  ecosystem,
  specMap,
  playerAvatar,
  playerController,
  dialogueSystem,
  voiceBlip,
  atmosphere,
  cameraDirector,
  syncWeatherUI,
  showToast,
  onOpenEcologyCard: (speciesId) => v1HubModals.openEcologyCard(speciesId),
  onOpenHub: (tab) => v1HubModals.openHub(tab),
  onOfferMeal: (npcId) => kitchen.open(npcId),
});

const photoMode = createLazyPanel(async () => (await import('./core/photoMode.js')).createPhotoMode({
  renderer,
  scene,
  camera,
  water,
  cameraDirector,
  gameState,
  gameClock,
  eventBus,
  getRefractionHidden: () => [
    town.inlandVisualGroup,
    townNpcs.root,
    meadow.group,
    seasonalFX.root,
    chunkManager.root,
    buildModeRenderer.root,
    coreResources.root,
  ],
  onRestoreQuality: () => applyQualityPreset(activeQualityKey, false),
  showToast,
}), panelError);

const introFlyover = createLazyPanel(async () => (await import('./core/introFlyover.js')).createIntroFlyover({
  camera,
  cameraDirector,
  gameState,
  eventBus,
}), panelError);

document.getElementById('btn-photo-mode')?.addEventListener('click', () => {
  if (photoMode.isOpen()) photoMode.close();
  else if (!isBusyModalOrSeq()) photoMode.open('panorama_4k');
});

let cookingReady;
function loadCooking() {
  return cookingReady ??= import('./systems/cookingSystem.js').then(({ createCookingSystem }) => createCookingSystem({
    gameState, eventBus, npcRelations: gameplaySystems.npcRelations, economyEngine: gameplaySystems.economy,
  })).catch((error) => {
    cookingReady = undefined;
    throw error;
  });
}

const kitchen = createLazyPanel(async () => {
  const [cookingSystem, { createCookingModal }] = await Promise.all([loadCooking(), import('./ui/cookingModal.js')]);
  return createCookingModal({ gameState, cookingSystem, speciesCatalog: ecosystem.speciesCatalog, showToast });
}, panelError);

let plazaDecor;
const coralReef = buildUnderwaterCoralReef(coreWorldGroup);
gameplaySystems.longTermEcology = createLongTermEcologySystem({ gameState, eventBus });
const syncCoralReefVisuals = () => coralReef.syncStage(gameplaySystems.longTermEcology.getCoralStage());
syncCoralReefVisuals();
eventBus.on('ecology:coralChanged', syncCoralReefVisuals);
eventBus.on('state:changed', syncCoralReefVisuals);

const syncFleet = () => town.syncFleetVisuals?.(
  gameState.data.economy.fleet.ships,
  gameState.data.economy.charter.activeId,
  gameState.data.day,
  gameState.data.clock.minuteOfDay,
  gameState.data.economy.merchantFleetExt,
  gameState.data.economy.fishery
);
syncFleet();
eventBus.on('economy:changed', syncFleet);
eventBus.on('clock:tick', syncFleet);

// Automatic atmosphere transition when the 20-minute cozy game clock crosses morning -> day -> sunset -> night!
eventBus.on('clock:phaseChanged', ({ weatherPreset, nextPhase }) => {
  if (!WEATHER_PRESETS[weatherPreset]) return;
  atmosphere.applyPreset(weatherPreset);
  syncWeatherUI(weatherPreset);
  gameState.setWeather(weatherPreset, false);
  const msgMap = {
    morning: '晨光柔和洒满湖面，静水泻湖迎来了清晨微光。',
    day: `日头升高，今天是舒心的「${WEATHER_PRESETS[weatherPreset].label}」。`,
    sunset: '天边染上橘金晚霞，海伯的灯塔与渔村灯火渐渐亮起……',
    night: '星河渐明，静水泻湖迎来了温柔的星夜，回家小憩就能迎来新的一天！',
  };
  if (msgMap[nextPhase]) {
    showToast({ text: msgMap[nextPhase], portrait: 'npc_lighthouse', mood: 'happy' });
  }
});

eventBus.on('aquarium:updated', (list) => {
  town.syncHomeAquarium(list);
  uiModals.renderAquariumModal();
  uiModals.renderBasketModal();
});
eventBus.on('inventory:updated', () => {
  uiModals.renderAquariumModal();
  uiModals.renderBasketModal();
  if (uiModals.isShopOpen()) uiModals.renderShopContent();
});

// ---------------------------------------------------------------------------
// 6. Register World Interactables (Docks, Boat, Doors, Aquarium, Bed, NPCs, Farm)
// ---------------------------------------------------------------------------
const isBusyModalOrSeq = () =>
  fishingSystem.isActive() ||
  dialogueSystem.isOpen() ||
  uiModals.isShopOpen() ||
  dayCycleModals.isOpen() ||
  v1HubModals.isAnyOpen() ||
  farmModal.isOpen() ||
  homeDecorModal.isOpen() ||
  islandMinimap.isOpen() ||
  economyModal.isOpen() ||
  buildModeUI.isOpen() ||
  craftingModal.isOpen() ||
  shipyardUI.isOpen() ||
  photoMode.isOpen() ||
  introFlyover.isOpen() ||
  kitchen.isOpen() ||
  Boolean(plazaDecor?.isOpen()) ||
  sleepSequence.isOpen();

function findNearbyGatherableResources(wx, wz, radius = 4.4) {
  const day = gameState.data.day;
  const list = [];
  if (Math.abs(wx) <= 192 && Math.abs(wz) <= 192) {
    list.push(...coreResources.getNearbyResources(wx, wz, radius, day));
    if (town.trees) list.push(...town.trees.getNearbyTrees(wx, wz, radius, day));
    if (town.rocks) list.push(...town.rocks.getNearbyRocks(wx, wz, radius, day));
  }
  list.push(...chunkManager.getNearbyResources(wx, wz, radius, day));
  list.sort((a, b) => (a.distance ?? 99) - (b.distance ?? 99));
  return list;
}

let pendingGatherTarget = null;
let pendingBoardBoat = false;

function boardMooredBoatNow() {
  pendingBoardBoat = false;
  pendingGatherTarget = null;
  fishingSystem.cancel();
  playerController.boardBoat();
  cameraDirector.setMode('boat');
}

function handleClickMooredBoat() {
  if (gameState.data.playerMode !== 'walking' || gameState.data.insideBuildingId || isBusyModalOrSeq()) {
    return false;
  }
  const wp = playerController.walkerState.pos;
  const distToBoat = Math.hypot(boat.state.pos.x - wp.x, boat.state.pos.z - wp.z);
  if (distToBoat <= 8.2) {
    boardMooredBoatNow();
    return true;
  }
  // Walk straight toward the shore edge beside the moored boat and auto-board upon reaching boarding range!
  pendingGatherTarget = null;
  pendingBoardBoat = true;
  const dirX = wp.x - boat.state.pos.x;
  const dirZ = wp.z - boat.state.pos.z;
  const len = Math.hypot(dirX, dirZ) || 1;
  const edgeX = boat.state.pos.x + (dirX / len) * 2.5;
  const edgeZ = boat.state.pos.z + (dirZ / len) * 2.5;
  playerController.setMoveTarget(new THREE.Vector3(edgeX, wp.y, edgeZ), distToBoat > 6.5);
  return true;
}

function performResourceHarvest(targetNode, toolId) {
  if (!targetNode) return false;
  const check = harvestResourceNode(targetNode, {
    toolId,
    currentDay: gameState.data.day,
  });
  if (!check.ok) {
    if (check.reason === 'wrong_tool') {
      showToast({
        text: `需要用「${check.requiredToolNameZh}」才能采集「${targetNode.nameZh}」哦！按数字键 1 伐木斧 / 2 采矿镐切换。`,
        portrait: 'player',
        mood: 'neutral',
      });
      return true;
    }
    return false;
  }
  let res;
  if (targetNode.isTownTree && town.trees) {
    res = town.trees.chopTree(targetNode.id, gameState.data.day);
  } else if (targetNode.isTownRock && town.rocks) {
    res = town.rocks.mineRock(targetNode.id, gameState.data.day);
  } else if (targetNode.isCoreResource) {
    res = coreResources.harvestResourceNode(targetNode.id, gameState.data.day);
  } else {
    res = chunkManager.harvestResourceNode(targetNode.chunkKey, targetNode.id, gameState.data.day);
  }
  if (!res || !res.ok) return false;

  if (targetNode.isCoreResource || targetNode.isTownTree || targetNode.isTownRock) {
    persistBuildChunkDiff(CORE_RESOURCE_CHUNK_KEY);
  }
  const dropList =
    (targetNode.isCoreResource || targetNode.isTownTree || targetNode.isTownRock) && targetNode.drops?.length
      ? targetNode.drops
      : check.drops;
  for (const d of dropList) {
    gameState.addSandboxMaterial(d.itemId, d.count);
  }

  // Face the harvested tree/rock, swing the 3D hand tool, burst particles & play crisp SFX!
  const nodeLoc = floatingOrigin.toLocal(targetNode.x, targetNode.z);
  const wp = playerController.walkerState.pos;
  const faceDx = nodeLoc.x - wp.x;
  const faceDz = nodeLoc.z - wp.z;
  if (Math.hypot(faceDx, faceDz) > 0.1) {
    playerController.walkerState.yaw = Math.atan2(faceDx, faceDz);
  }
  const swingTool = targetNode.tool === 'hand' ? 'hand' : toolId;
  playerAvatar.triggerToolSwing(swingTool === 'hand' ? gameState.getActiveTool() : swingTool);
  spawnToolBurst(nodeLoc.x, targetNode.y ?? wp.y, nodeLoc.z, swingTool);
  eventBus.emit('tool:swing', { toolId: swingTool, hit: true });

  const dropStr = dropList.map((d) => `${d.nameZh || getMaterialSpec(d.itemId)?.nameZh || d.itemId}×${d.count}`).join('、');
  showToast({
    text: `${getToolSpec(toolId)?.icon || '🧺'} 采集【${targetNode.nameZh}】获得 ${dropStr}（${targetNode.regrowDays || 3} 天后再生）！`,
    portrait: 'player',
    mood: 'happy',
  });
  return true;
}

function tryPlantOrHarvestTilledCell(gx, gy, gz) {
  const soil = buildGrid.getPart(gx, gy, gz, 'ground');
  if (!soil || soil.partId !== 'tilled_soil') return false;
  const cal = gameClock.getTodayCalendarContext();

  // 1. Ripe crop -> harvest into sandbox materials (+1 seed return for sustainable loop!)
  if (buildGrid.isCropRipe(gx, gy, gz, { seasonId: cal.seasonId })) {
    const h = buildGrid.harvestCropAt(gx, gy, gz, { seasonId: cal.seasonId, calendarWeather: cal.calendarWeather });
    if (h.ok) {
      gameState.addSandboxMaterial(h.cropItemId, h.qty);
      const seedBack = SANDBOX_CROP_TO_SEED[h.cropId];
      if (seedBack) gameState.addSandboxMaterial(seedBack, 1);
      if (h.cropId === 'flax') gameState.addSandboxMaterial('flax_fiber', h.qty);
      buildModeRenderer.syncGridInstances(true);
      persistBuildChunkDiff(buildGrid.chunkKeyFromWorld(gx, gz));
      playerAvatar.triggerInteractPulse();
      showToast({
        text: `🌾 收获【${h.nameZh}】×${h.qty}${seedBack ? ' + 种子×1' : ''}！`,
        portrait: 'player',
        mood: 'happy',
      });
      return true;
    }
  }

  // 2. Empty tilled soil -> plant active seed!
  if (!soil.state?.cropId) {
    const seedId = gameState.getActiveSeedId();
    const cropId = SANDBOX_SEED_TO_CROP[seedId] || 'flax';
    const mats = gameState.getSandboxMaterials();
    if ((Number(mats[seedId]) || 0) <= 0) {
      showToast({
        text: `🌱 【${getMaterialSpec(seedId)?.nameZh || seedId}】已用完，按 K 打开工坊种子袋补充或采野亚麻！`,
        portrait: 'player',
        mood: 'neutral',
      });
      return true;
    }
    const pRes = buildGrid.plantCrop(gx, gy, gz, cropId, { day: gameState.data.day });
    if (pRes.ok) {
      gameState.consumeSandboxMaterials([{ itemId: seedId, count: 1 }]);
      buildModeRenderer.syncGridInstances(true);
      persistBuildChunkDiff(buildGrid.chunkKeyFromWorld(gx, gz));
      playerAvatar.triggerInteractPulse();
      const cSpec = getSandboxCropSpec(cropId);
      showToast({
        text: `🌱 已在 (${gx}, ${gz}) 播下【${cSpec?.nameZh || cropId}】！接竹筒水渠或用水桶（4）浇水即可生长。`,
        portrait: 'player',
        mood: 'happy',
      });
      return true;
    }
  }
  return false;
}

function triggerOutdoorToolSwing() {
  if (gameState.data.playerMode !== 'walking' || gameState.data.insideBuildingId || isBusyModalOrSeq()) {
    return false;
  }
  const activeTool = gameState.getActiveTool();
  if (!activeTool || activeTool === 'fishing_rod') return false;

  const wp = playerController.walkerState.pos;
  const fwdX = Math.sin(playerController.walkerState.yaw);
  const fwdZ = Math.cos(playerController.walkerState.yaw);
  const frontLocalX = wp.x + fwdX * 1.45;
  const frontLocalZ = wp.z + fwdZ * 1.45;
  const frontWorld = floatingOrigin.toWorld(frontLocalX, frontLocalZ);
  const selfWorld = floatingOrigin.toWorld(wp.x, wp.z);

  if (activeTool === 'axe' || activeTool === 'pickaxe') {
    const candidates = findNearbyGatherableResources(frontWorld.x, frontWorld.z, 3.8);
    if (candidates.length === 0) {
      candidates.push(...findNearbyGatherableResources(selfWorld.x, selfWorld.z, 3.4));
    }
    const preferred =
      candidates.find((n) => n.tool === activeTool || n.tool === 'hand') || candidates[0] || null;
    if (preferred) {
      return performResourceHarvest(preferred, activeTool);
    }
    playerAvatar.triggerToolSwing(activeTool);
    eventBus.emit('tool:swing', { toolId: activeTool, hit: false });
    return true;
  }

  if (activeTool === 'hoe') {
    const gx = Math.floor(frontWorld.x);
    const gz = Math.floor(frontWorld.z);
    const elev = getWorldWalkElevationLocal(frontLocalX, frontLocalZ);
    const gy = Math.max(0, Math.round(elev));
    playerAvatar.triggerToolSwing('hoe');
    if (elev < 0.14) {
      eventBus.emit('tool:swing', { toolId: 'hoe', hit: false });
      showToast({ text: '只能在干燥的平地草坡上自由开垦田地哦！', portrait: 'player', mood: 'neutral' });
      return true;
    }
    const existingSoil = buildGrid.getPart(gx, gy, gz, 'ground');
    if (existingSoil && existingSoil.partId === 'tilled_soil') {
      spawnToolBurst(frontLocalX, elev, frontLocalZ, 'hoe');
      eventBus.emit('tool:swing', { toolId: 'hoe', hit: true });
      if (tryPlantOrHarvestTilledCell(gx, gy, gz)) return true;
      showToast({ text: `🌾 (${gx}, ${gz}) 的作物正在生长中，保持润水次日成熟！`, portrait: 'player', mood: 'neutral' });
      return true;
    }
    const res = buildGrid.tillSoil(gx, gy, gz);
    if (res.ok) {
      buildModeRenderer.syncGridInstances(true);
      persistBuildChunkDiff(buildGrid.chunkKeyFromWorld(gx, gz));
      spawnToolBurst(frontLocalX, elev, frontLocalZ, 'hoe');
      eventBus.emit('tool:swing', { toolId: 'hoe', hit: true });
      showToast({
        text: `🌾 已在脚前 (${gx}, ${gz}) 自由开垦一块 1m 田地！再按一次 Space 即可播种。`,
        portrait: 'player',
        mood: 'happy',
      });
    } else {
      eventBus.emit('tool:swing', { toolId: 'hoe', hit: false });
    }
    return true;
  }

  if (activeTool === 'bucket') {
    const gx = Math.floor(frontWorld.x);
    const gz = Math.floor(frontWorld.z);
    const elev = getWorldWalkElevationLocal(frontLocalX, frontLocalZ);
    const gy = Math.max(0, Math.round(elev));
    playerAvatar.triggerToolSwing('bucket');
    const cell = buildGrid.getPart(gx, gy, gz, 'ground');
    if (cell && cell.partId === 'tilled_soil') {
      const res = buildGrid.waterSoil(gx, gy, gz, { waterType: 'freshwater', day: gameState.data.day });
      if (res.ok) {
        buildModeRenderer.syncGridInstances(true);
        persistBuildChunkDiff(buildGrid.chunkKeyFromWorld(gx, gz));
        spawnToolBurst(frontLocalX, elev, frontLocalZ, 'bucket');
        eventBus.emit('tool:swing', { toolId: 'bucket', hit: true });
        showToast({ text: `💧 已用山泉淡水润湿 (${gx}, ${gz}) 田地！`, portrait: 'player', mood: 'happy' });
        return true;
      }
    }
    if (elev <= 0.22) {
      gameState.addSandboxMaterial('water_sea', 1);
      spawnToolBurst(frontLocalX, Math.max(0.05, elev), frontLocalZ, 'bucket');
      eventBus.emit('tool:swing', { toolId: 'bucket', hit: true });
      showToast({ text: '🪣 盛起一桶碧蓝海水（提示：海水不能浇田，需山泉淡水哦）！', portrait: 'player', mood: 'neutral' });
      return true;
    }
    spawnToolBurst(frontLocalX, Math.max(0.2, elev), frontLocalZ, 'bucket');
    eventBus.emit('tool:swing', { toolId: 'bucket', hit: true });
    return true;
  }

  return false;
}

function handleOutdoorHandToolClick({ localPos }) {
  pendingBoardBoat = false;
  pendingGatherTarget = null;
  const activeTool = gameState.getActiveTool();
  if (!activeTool) return false;

  const pPos = playerController.walkerState.pos;
  const distToPlayer = Math.hypot(localPos.x - pPos.x, localPos.z - pPos.z);
  const wPos = floatingOrigin.toWorld(localPos.x, localPos.z);
  const gx = Math.floor(wPos.x);
  const gy = Math.max(0, Math.round(localPos.y));
  const gz = Math.floor(wPos.z);

  // Check if player clicked on/near ANY gatherable tree, bamboo, stone, ore, or wild flax!
  const nearby = findNearbyGatherableResources(wPos.x, wPos.z, 3.8);
  if (nearby.length > 0) {
    const targetNode =
      nearby.find((n) => n.tool === activeTool || n.tool === 'hand') || nearby[0];
    const wantsToolAction =
      targetNode.tool === 'hand' ||
      activeTool === 'axe' ||
      activeTool === 'pickaxe';
    if (wantsToolAction) {
      const nodeLoc = floatingOrigin.toLocal(targetNode.x, targetNode.z);
      const distPlayerToNode = Math.hypot(nodeLoc.x - pPos.x, nodeLoc.z - pPos.z);
      if (distPlayerToNode <= 5.2) {
        if (performResourceHarvest(targetNode, activeTool)) return true;
      } else if (distPlayerToNode <= 22.0) {
        // Walk straight up to the clicked tree/rock and automatically chop/mine on arrival!
        pendingGatherTarget = { node: targetNode, toolId: activeTool };
        const vx = pPos.x - nodeLoc.x;
        const vz = pPos.z - nodeLoc.z;
        const vl = Math.hypot(vx, vz) || 1;
        const standX = nodeLoc.x + (vx / vl) * 1.65;
        const standZ = nodeLoc.z + (vz / vl) * 1.65;
        playerController.setMoveTarget(new THREE.Vector3(standX, localPos.y, standZ), distPlayerToNode > 6.5);
        return true;
      }
    }
  }

  if (activeTool === 'fishing_rod') return false;

  if (activeTool === 'hoe') {
    if (distToPlayer > 5.4) return false;
    playerAvatar.triggerToolSwing('hoe');
    if (localPos.y < 0.14) {
      eventBus.emit('tool:swing', { toolId: 'hoe', hit: false });
      showToast({ text: '只能在干燥的平地草坡上自由开垦田地哦！', portrait: 'player', mood: 'neutral' });
      return true;
    }
    const existingSoil = buildGrid.getPart(gx, gy, gz, 'ground');
    if (existingSoil && existingSoil.partId === 'tilled_soil') {
      spawnToolBurst(localPos.x, localPos.y, localPos.z, 'hoe');
      eventBus.emit('tool:swing', { toolId: 'hoe', hit: true });
      if (tryPlantOrHarvestTilledCell(gx, gy, gz)) return true;
      showToast({ text: `🌾 (${gx}, ${gz}) 的作物正在生长中，保持润水次日成熟！`, portrait: 'player', mood: 'neutral' });
      return true;
    }
    const res = buildGrid.tillSoil(gx, gy, gz);
    if (res.ok) {
      buildModeRenderer.syncGridInstances(true);
      persistBuildChunkDiff(buildGrid.chunkKeyFromWorld(gx, gz));
      spawnToolBurst(localPos.x, localPos.y, localPos.z, 'hoe');
      eventBus.emit('tool:swing', { toolId: 'hoe', hit: true });
      showToast({
        text: `🌾 已在 (${gx}, ${gz}) 自由开垦一块 1m 田地！再点一次即可播种，或按 C 接竹筒水渠自动润田。`,
        portrait: 'player',
        mood: 'happy',
      });
      return true;
    }
    return false;
  }

  if (activeTool === 'bucket') {
    if (distToPlayer > 5.4) return false;
    playerAvatar.triggerToolSwing('bucket');
    const cell = buildGrid.getPart(gx, gy, gz, 'ground');
    if (cell && cell.partId === 'tilled_soil') {
      const res = buildGrid.waterSoil(gx, gy, gz, { waterType: 'freshwater', day: gameState.data.day });
      if (res.ok) {
        buildModeRenderer.syncGridInstances(true);
        persistBuildChunkDiff(buildGrid.chunkKeyFromWorld(gx, gz));
        spawnToolBurst(localPos.x, localPos.y, localPos.z, 'bucket');
        eventBus.emit('tool:swing', { toolId: 'bucket', hit: true });
        showToast({ text: `💧 已用山泉淡水润湿 (${gx}, ${gz}) 田地！`, portrait: 'player', mood: 'happy' });
        return true;
      }
    }
    if (localPos.y <= 0.22) {
      gameState.addSandboxMaterial('water_sea', 1);
      spawnToolBurst(localPos.x, Math.max(0.05, localPos.y), localPos.z, 'bucket');
      eventBus.emit('tool:swing', { toolId: 'bucket', hit: true });
      showToast({ text: '🪣 盛起一桶碧蓝海水（提示：海水不能浇田，需山泉淡水哦）！', portrait: 'player', mood: 'neutral' });
      return true;
    }
    return false;
  }

  return false;
}

import('./town/plazaDecor.js').then(({ createPlazaDecor }) => {
  plazaDecor = createPlazaDecor({
    town,
    gameState,
    eventBus,
    interactionSystem,
    showToast,
    canInteract: () => !gameState.data.insideBuildingId && !isBusyModalOrSeq(),
  });
}).catch(panelError);

const clickToMove = createClickToMoveController({
  scene,
  camera,
  canvas,
  town,
  boat,
  water,
  gameState,
  playerController,
  cameraDirector,
  floatingOrigin,
  isBlocked: () => loadingCurtain.isVisible() || isBusyModalOrSeq(),
  getElevationAt: getWorldWalkElevationLocal,
  isWalkableAt: isWorldWalkableLocal,
  getExtraDocks: () => chunkManager.getActiveOuterDocks(),
  onHandToolClick: handleOutdoorHandToolClick,
  onClickMooredBoat: handleClickMooredBoat,
});

const touchControls = createTouchControls({
  gameState,
  boat,
  playerController,
  interactionSystem,
  fishingSystem,
  water,
  onOpenBasket: () => document.getElementById('btn-open-basket')?.click(),
  onOpenFarm: () => {
    if (!isBusyModalOrSeq()) farmModal.open('plots');
  },
  isBusyModalOrSeq,
});

document.getElementById('btn-open-farm')?.addEventListener('click', () => {
  if (sleepSequence.isOpen() || fishingSystem.isActive() || photoMode.isOpen()) return;
  if (farmModal.isOpen()) {
    farmModal.close();
  } else {
    uiModals.closeSidePanels();
    v1HubModals.closeHub();
    v1HubModals.closeEcologyCard();
    dayCycleModals.close();
    islandMinimap.close();
    homeDecorModal.close();
    farmModal.open('plots');
  }
});

document.getElementById('btn-open-home-decor')?.addEventListener('click', () => {
  if (sleepSequence.isOpen() || fishingSystem.isActive() || photoMode.isOpen()) return;
  if (homeDecorModal.isOpen()) {
    homeDecorModal.close();
  } else {
    uiModals.closeSidePanels();
    v1HubModals.closeHub();
    v1HubModals.closeEcologyCard();
    dayCycleModals.close();
    farmModal.close();
    islandMinimap.close();
    economyModal.close();
    homeDecorModal.open('layout');
  }
});

document.getElementById('btn-open-island-map')?.addEventListener('click', () => {
  if (sleepSequence.isOpen() || fishingSystem.isActive() || photoMode.isOpen()) return;
  if (islandMinimap.isOpen()) {
    islandMinimap.close();
  } else {
    uiModals.closeSidePanels();
    v1HubModals.closeHub();
    v1HubModals.closeEcologyCard();
    dayCycleModals.close();
    farmModal.close();
    homeDecorModal.close();
    economyModal.close();
    islandMinimap.open();
  }
});

document.getElementById('btn-open-economy')?.addEventListener('click', () => {
  if (sleepSequence.isOpen() || fishingSystem.isActive() || photoMode.isOpen()) return;
  if (economyModal.isOpen()) {
    economyModal.close();
  } else {
    uiModals.closeSidePanels();
    v1HubModals.closeHub();
    v1HubModals.closeEcologyCard();
    dayCycleModals.close();
    farmModal.close();
    homeDecorModal.close();
    islandMinimap.close();
    buildModeUI.close();
    shipyardUI.close();
    economyModal.open('market');
  }
});

function closeOtherPanelsForV40() {
  uiModals.closeSidePanels();
  v1HubModals.closeHub();
  v1HubModals.closeEcologyCard();
  dayCycleModals.close();
  farmModal.close();
  homeDecorModal.close();
  islandMinimap.close();
  economyModal.close();
  craftingModal.close();
  kitchen.close();
  plazaDecor?.close();
}

function toggleCraftingModal(station = 'workbench') {
  if (sleepSequence.isOpen() || fishingSystem.isActive() || photoMode.isOpen() || cameraDirector.state.mode === 'aquarium') return;
  if (craftingModal.isOpen()) {
    craftingModal.close();
  } else {
    closeOtherPanelsForV40();
    craftingModal.open(station);
  }
}

function toggleBuildMode() {
  if (sleepSequence.isOpen() || fishingSystem.isActive() || photoMode.isOpen() || cameraDirector.state.mode === 'aquarium') return;
  if (buildModeUI.isOpen()) {
    buildModeUI.close();
  } else {
    closeOtherPanelsForV40();
    shipyardUI.close();
    buildModeUI.open();
  }
}

function toggleShipyard() {
  if (sleepSequence.isOpen() || fishingSystem.isActive() || photoMode.isOpen() || cameraDirector.state.mode === 'aquarium') return;
  if (shipyardUI.isOpen()) {
    shipyardUI.close();
  } else {
    closeOtherPanelsForV40();
    buildModeUI.close();
    shipyardUI.open();
  }
}

document.getElementById('btn-open-build')?.addEventListener('click', toggleBuildMode);
document.getElementById('btn-open-shipyard')?.addEventListener('click', toggleShipyard);

// v4.1 Breathable Collapsible Top-Right Drawer + Underwater Dive (`Z`) + Physical Tow Barge (`U`)
const btnToggleHudDrawer = document.getElementById('btn-toggle-hud-drawer');
const hudMoreDrawerEl = document.getElementById('hud-more-drawer');
const hudDrawerArrowEl = document.getElementById('hud-drawer-arrow');
const hudDrawerBadgeEl = document.getElementById('hud-drawer-badge');
const btnToggleDive = document.getElementById('btn-toggle-dive');
const btnExitDive = document.getElementById('btn-exit-dive');
const diveBannerEl = document.getElementById('dive-mode-banner');
const btnToggleTow = document.getElementById('btn-toggle-tow');

function closeHudMoreDrawer() {
  if (!hudMoreDrawerEl) return;
  hudMoreDrawerEl.classList.add('hidden');
  if (hudDrawerArrowEl) hudDrawerArrowEl.textContent = '▾';
}

function syncHudDrawerBadge() {
  if (!hudDrawerBadgeEl) return;
  const anyDot =
    !document.getElementById('hub-badge-dot')?.classList.contains('hidden') ||
    !document.getElementById('farm-badge-dot')?.classList.contains('hidden') ||
    !document.getElementById('economy-badge-dot')?.classList.contains('hidden');
  hudDrawerBadgeEl.classList.toggle('hidden', !anyDot);
}

btnToggleHudDrawer?.addEventListener('click', (e) => {
  e.stopPropagation();
  const willShow = hudMoreDrawerEl?.classList.contains('hidden');
  hudMoreDrawerEl?.classList.toggle('hidden', !willShow);
  if (hudDrawerArrowEl) hudDrawerArrowEl.textContent = willShow ? '▴' : '▾';
});
hudMoreDrawerEl?.addEventListener('click', (e) => {
  if (e.target.closest('button')) closeHudMoreDrawer();
});
document.addEventListener('pointerdown', (e) => {
  if (!hudMoreDrawerEl || hudMoreDrawerEl.classList.contains('hidden')) return;
  if (!e.target.closest('.hud-more-wrap')) closeHudMoreDrawer();
});

let preDiveCamMode = 'boat';
function setUnderwaterDiveActive(nextActive) {
  const want = Boolean(nextActive);
  if (want === underwaterDive.isActive()) return want;
  if (want) {
    if (sleepSequence.isOpen() || fishingSystem.isActive() || photoMode.isOpen() || gameState.data.insideBuildingId) {
      return false;
    }
    closeOtherPanelsForV40();
    buildModeUI.close();
    shipyardUI.close();
    closeHudMoreDrawer();
    preDiveCamMode =
      cameraDirector.state.mode !== 'dive'
        ? cameraDirector.state.mode
        : gameState.data.playerMode === 'walking'
          ? 'walking'
          : 'boat';
    underwaterDive.setActive(true);
    water.setDiveMode(true);
    cameraDirector.setMode('dive');
    document.body.classList.add('yoi-dive-active');
    diveBannerEl?.classList.remove('hidden');
    btnToggleDive?.classList.add('active');
    showToast({
      text: '🤿 已潜入水下珊瑚泻湖！拖动环顾游鱼与珊瑚，靠近珍珠贝/海带按 E 采摘，按 Z 浮出水面。',
      portrait: 'player',
      mood: 'happy',
    });
  } else {
    underwaterDive.setActive(false);
    water.setDiveMode(false);
    document.body.classList.remove('yoi-dive-active');
    diveBannerEl?.classList.add('hidden');
    btnToggleDive?.classList.remove('active');
    if (cameraDirector.state.mode === 'dive') {
      cameraDirector.setMode(
        preDiveCamMode === 'dive'
          ? gameState.data.playerMode === 'walking'
            ? 'walking'
            : 'boat'
          : preDiveCamMode
      );
    }
  }
  return underwaterDive.isActive();
}

function toggleUnderwaterDive() {
  return setUnderwaterDiveActive(!underwaterDive.isActive());
}

function syncTowButtonUI() {
  if (!btnToggleTow) return;
  btnToggleTow.classList.toggle('active', Boolean(towBarge?.state?.enabled));
}

function toggleTowBarge() {
  const next = !towBarge.state.manualToggle;
  const active = towBarge.setManualToggle(next, boat.state);
  syncTowButtonUI();
  showToast({
    text: active
      ? '🪝 已在船尾挂接物理拖缆与漂浮 3D 货筏！开船即可在海面拖拽货物与木材。'
      : towBarge.state.cargoItemCount > 0
        ? '📦 船舱里还有货物，卸货后货筏会自动收起！'
        : '🪝 已收起船尾漂浮货筏。',
    portrait: 'player',
    mood: 'happy',
  });
  return active;
}

btnToggleDive?.addEventListener('click', toggleUnderwaterDive);
btnExitDive?.addEventListener('click', () => setUnderwaterDiveActive(false));
btnToggleTow?.addEventListener('click', toggleTowBarge);
syncTowButtonUI();
eventBus.on('economy:changed', syncHudDrawerBadge);
eventBus.on('farm:changed', syncHudDrawerBadge);
eventBus.on('state:changed', syncHudDrawerBadge);
syncHudDrawerBadge();

// Compact 1–5 Hand Tool Bar + Material Pouch UI sync
const handToolBarEl = document.getElementById('hand-tool-bar');
const htbWoodEl = document.getElementById('htb-mat-wood');
const htbPlankEl = document.getElementById('htb-mat-plank');
const htbBambooEl = document.getElementById('htb-mat-bamboo');
const htbStoneEl = document.getElementById('htb-mat-stone');
const htbSeedLabelEl = document.getElementById('htb-seed-label');
const SANDBOX_SEED_ORDER = ['seed_flax', 'seed_wheat', 'seed_radish', 'seed_tomato', 'seed_moonberry'];
const SANDBOX_SEED_SHORT = {
  seed_flax: '亚麻',
  seed_wheat: '麦子',
  seed_radish: '萝卜',
  seed_tomato: '番茄',
  seed_moonberry: '月莓',
};

const TOOL_ACTION_LABELS = {
  axe: '🪓 挥斧伐木 <em>SPACE</em>',
  pickaxe: '⛏️ 挥镐采矿 <em>SPACE</em>',
  hoe: '🌾 挥锄开垦 <em>SPACE</em>',
  bucket: '🪣 水桶浇水 <em>SPACE</em>',
  fishing_rod: '蓄力抛竿 <em>SPACE</em>',
};

function syncPrimaryActionButtonLabel() {
  if (!btnCastLabel || fishingSystem.isActive()) return;
  const walkingOutdoors =
    gameState.data.playerMode === 'walking' && !gameState.data.insideBuildingId;
  const activeId = gameState.getActiveTool();
  if (walkingOutdoors && TOOL_ACTION_LABELS[activeId]) {
    btnCastLabel.innerHTML = TOOL_ACTION_LABELS[activeId];
  } else {
    btnCastLabel.innerHTML = '蓄力抛竿 <em>SPACE</em>';
  }
}

function syncHandToolBarVisibility() {
  if (!handToolBarEl) return;
  const showBar =
    gameState.data.playerMode === 'walking' &&
    !gameState.data.insideBuildingId &&
    !isBusyModalOrSeq() &&
    !loadingCurtain.isVisible() &&
    cameraDirector.state.mode !== 'aquarium';
  handToolBarEl.classList.toggle('hidden', !showBar);
  playerAvatar.setActiveHandTool(
    gameState.getActiveTool(),
    gameState.data.playerMode === 'walking' && !gameState.data.insideBuildingId
  );
  syncPrimaryActionButtonLabel();
}

function syncHandToolBarUI() {
  if (!handToolBarEl) return;
  const activeId = gameState.getActiveTool();
  handToolBarEl.querySelectorAll('[data-tool-id]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.toolId === activeId);
  });
  const mats = gameState.getSandboxMaterials();
  if (htbWoodEl) htbWoodEl.textContent = String(mats.wood_log || 0);
  if (htbPlankEl) htbPlankEl.textContent = String(mats.wood_plank || 0);
  if (htbBambooEl) htbBambooEl.textContent = String(mats.bamboo || 0);
  if (htbStoneEl) htbStoneEl.textContent = String(mats.stone || 0);
  if (htbSeedLabelEl) {
    const sid = gameState.getActiveSeedId();
    htbSeedLabelEl.textContent = `${SANDBOX_SEED_SHORT[sid] || '种子'}×${Number(mats[sid]) || 0}`;
  }
  syncHandToolBarVisibility();
}

function selectHandTool(toolId, notify = false) {
  const spec = getToolSpec(toolId);
  if (!spec) return;
  gameState.setActiveTool(spec.id);
  syncHandToolBarUI();
  if (notify && gameState.data.playerMode === 'walking' && !gameState.data.insideBuildingId) {
    const useTip =
      spec.id === 'axe'
        ? '点击树木/竹丛或按 Space 挥斧伐木'
        : spec.id === 'pickaxe'
          ? '点击礁石/矿脉或按 Space 挥镐采矿'
          : spec.id === 'hoe'
            ? '点击草地或按 Space 开垦自由田地'
            : spec.id === 'bucket'
              ? '点击田地浇水或水边打水（按 Space 也可使用）'
              : '按住 Space 蓄力抛竿垂钓';
    showToast({ text: `${spec.icon} 已手持【${spec.nameZh}】——${useTip}！`, portrait: 'player', mood: 'neutral' });
  }
}

handToolBarEl?.querySelectorAll('[data-tool-id]').forEach((btn) => {
  btn.addEventListener('click', () => selectHandTool(btn.dataset.toolId, true));
});
document.getElementById('btn-cycle-seed')?.addEventListener('click', () => {
  const cur = gameState.getActiveSeedId();
  const idx = SANDBOX_SEED_ORDER.indexOf(cur);
  const next = SANDBOX_SEED_ORDER[(idx + 1) % SANDBOX_SEED_ORDER.length];
  gameState.setActiveSeedId(next);
  const qty = Number(gameState.getSandboxMaterials()[next]) || 0;
  showToast({ text: `🌱 已切换自由田播种种子：【${getMaterialSpec(next)?.nameZh || next}】（余 ${qty} 份）`, portrait: 'player', mood: 'neutral' });
});
document.getElementById('btn-open-crafting')?.addEventListener('click', () => toggleCraftingModal('workbench'));
eventBus.on('sandbox:materialsChanged', syncHandToolBarUI);
eventBus.on('sandbox:toolChanged', syncHandToolBarUI);
eventBus.on('sandbox:seedChanged', syncHandToolBarUI);
eventBus.on('player:modeChanged', syncHandToolBarUI);
eventBus.on('building:occupancyChanged', syncHandToolBarUI);
syncHandToolBarUI();

// Live Wind & Tide Compass Pill + Settings World Seed / Discovered Islands / Ship Mode UI
const hudWindArrowEl = document.getElementById('hud-wind-arrow');
const hudWindLabelEl = document.getElementById('hud-wind-label');
const hudTideLabelEl = document.getElementById('hud-tide-label');
const hudSailTrimPillEl = document.getElementById('hud-sail-trim-pill');
const settingsWorldSeedEl = document.getElementById('settings-world-seed');
const settingsDiscoveredCountEl = document.getElementById('settings-discovered-count');
const settingsDiscoveredIslandsEl = document.getElementById('settings-discovered-islands');
const btnToggleShipMode = document.getElementById('btn-toggle-ship-mode');

const ISLAND_NAME_ZH_MAP = {
  stillwater_bay: '静水湾',
  pinewave_isle: '松涛木岛',
  whitecliff_isle: '白崖矿岛',
  coral_port: '珊瑚香料港',
  volcano_isle: '火山热泉岛',
  aurora_isle: '极光冰岛',
};

const TIDE_PHASE_ZH = {
  rising: '涨潮',
  falling: '退潮',
  high_slack: '满潮',
  low_slack: '低潮',
};

function syncWorldSeedAndIslandsUI() {
  const seedNum = gameState.getWorldSeed();
  if (settingsWorldSeedEl) {
    settingsWorldSeedEl.textContent = `${formatSeedShareString(seedNum)} (#${seedNum})`;
  }
  const chunkDiscovered = chunkManager.getDiscoveredIslands();
  const discoveredById = new Map(chunkDiscovered.map((d) => [d.id, d]));
  const ids = Array.from(new Set([...gameState.getDiscoveredIslands(), ...discoveredById.keys()]));
  if (settingsDiscoveredCountEl) {
    settingsDiscoveredCountEl.textContent = `${ids.length} 座`;
  }
  if (settingsDiscoveredIslandsEl) {
    settingsDiscoveredIslandsEl.innerHTML = ids
      .map((id) => {
        const rec = discoveredById.get(id);
        const label = rec?.nameZh || ISLAND_NAME_ZH_MAP[id] || id;
        return `<span class="yoi-island-tag">🏝️ ${label}</span>`;
      })
      .join('');
  }
}

function syncShipModeButtonUI() {
  if (!btnToggleShipMode) return;
  const info = boat.getModularShipInfo();
  if (info.active) {
    const nm = info.design?.name || '自定义帆船';
    btnToggleShipMode.textContent = `🚢 当前：模块化【${nm}】（点击切回经典木船）`;
  } else {
    btnToggleShipMode.textContent = '⛵ 当前：经典手划船（点击切换造船台船只）';
  }
}

btnToggleShipMode?.addEventListener('click', () => {
  if (boat.getModularShipInfo().active) {
    boat.detachModularShip();
    gameState.setUseModularShip(false);
    showToast({ text: '🚣 已切回经典手绘木船！', portrait: 'player', mood: 'happy' });
  } else {
    const bp = gameState.getActiveShipBlueprint();
    const res = boat.attachModularShip(bp);
    if (res.ok) {
      gameState.setUseModularShip(true);
      showToast({
        text: `🚢 已下水模块化船只【${bp.name || '静水初航木筏'}】！（有风帆时按 Q/R 调帆角）`,
        portrait: 'player',
        mood: 'happy',
      });
    } else {
      showToast({ text: `⛔ 当前蓝图无法下水：${res.reason}，按 V 打开造船台调整吧！`, portrait: 'player', mood: 'neutral' });
    }
  }
  syncShipModeButtonUI();
  syncWindTideHud(true);
});

let latestEnvSnapshot = getEnvironmentAt({
  minuteOfDay: gameState.data.clock?.minuteOfDay ?? 450,
  day: gameState.data.day,
  weatherKey: gameClock.getTodayCalendarContext().calendarWeather,
  seasonId: gameClock.getTodayCalendarContext().seasonId,
});

function syncWindTideHud(force = false) {
  const cal = gameClock.getTodayCalendarContext();
  const clk = gameClock.getState();
  latestEnvSnapshot = getEnvironmentAt({
    minuteOfDay: clk.minuteOfDay,
    day: clk.day,
    weatherKey: cal.calendarWeather || 'sunny',
    seasonId: cal.seasonId,
  });

  if (hudWindArrowEl) {
    hudWindArrowEl.style.transform = `rotate(${Math.round(latestEnvSnapshot.wind.directionDeg)}deg)`;
  }
  if (hudWindLabelEl) {
    const dirShort = latestEnvSnapshot.wind.compassLabel.split(' ')[0];
    hudWindLabelEl.textContent = `${dirShort} ${latestEnvSnapshot.wind.multiplier.toFixed(1)}×`;
  }
  if (hudTideLabelEl) {
    const t = latestEnvSnapshot.tide;
    const sign = t.tideHeight >= 0 ? '+' : '';
    hudTideLabelEl.textContent = `🌊 ${TIDE_PHASE_ZH[t.phase] || '平潮'} ${sign}${t.tideHeight.toFixed(1)}m`;
  }
  if (hudSailTrimPillEl) {
    const modInfo = boat.getModularShipInfo();
    const showSail = modInfo.active && (modInfo.stats?.sailArea || 0) > 0 && gameState.data.playerMode !== 'walking';
    hudSailTrimPillEl.classList.toggle('hidden', !showSail);
    if (showSail || force) {
      const deg = Math.round(modInfo.sailTrimDeg || 0);
      hudSailTrimPillEl.innerHTML = `⛵ ${deg >= 0 ? '+' : ''}${deg}° <kbd class="mini-kbd">Q/R</kbd>`;
    }
  }
}
syncWorldSeedAndIslandsUI();
syncShipModeButtonUI();
syncWindTideHud(true);
eventBus.on('world:islandDiscovered', syncWorldSeedAndIslandsUI);
eventBus.on('ships:changed', syncShipModeButtonUI);

const farmBadgeDot = document.getElementById('farm-badge-dot');
function syncFarmBadge() {
  if (!farmBadgeDot) return;
  const s = gameplaySystems.farm.getSummary();
  farmBadgeDot.classList.toggle('hidden', s.ripeCount <= 0);
}
eventBus.on('farm:changed', syncFarmBadge);
syncFarmBadge();

const isNearStillwaterOrigin = () =>
  Math.abs(floatingOrigin.originX) <= 256 && Math.abs(floatingOrigin.originZ) <= 256;

for (const dock of town.docks) {
  const localDockPos = new THREE.Vector3();
  interactionSystem.register({
    id: `disembark_${dock.id}`,
    modes: ['sailing'],
    radius: 4.3,
    priority: 3,
    promptYOffset: 1.55,
    getPosition: () =>
      localDockPos.set(
        dock.triggerPos.x - floatingOrigin.originX,
        dock.triggerPos.y,
        dock.triggerPos.z - floatingOrigin.originZ
      ),
    canInteract: () => isNearStillwaterOrigin() && !isBusyModalOrSeq(),
    getLabel: () => `停船上岸 · ${dock.nameZh}`,
    onInteract: () => {
      fishingSystem.cancel();
      playerController.disembarkAtDock(dock);
      cameraDirector.setMode('walking');
    },
  });
}

// Dynamic outer-island wooden dock & dry-beach disembark (Pinewave, Whitecliff & ALL procedural islands!)
let activeOuterDockCache = null;
let lastOuterDockScanMs = -999;
let lastOuterDockX = 1e9;
let lastOuterDockZ = 1e9;
const outerDockTmpPos = new THREE.Vector3();
function resolveNearestOuterLanding() {
  const boatLocal = boat.state.pos;
  const docks = chunkManager.getActiveOuterDocks();
  let best = null;
  let bestD = 10.5;
  for (const dk of docks) {
    const dTrig = Math.hypot(dk.triggerPos.x - boatLocal.x, dk.triggerPos.z - boatLocal.z);
    const dMoor = dk.boatMoorPos
      ? Math.hypot(dk.boatMoorPos.x - boatLocal.x, dk.boatMoorPos.z - boatLocal.z)
      : dTrig;
    const d = Math.min(dTrig, dMoor);
    if (d < bestD) {
      bestD = d;
      best = dk;
    }
  }
  if (best) return best;
  const bw = floatingOrigin.toWorld(boatLocal.x, boatLocal.z);
  return chunkManager.findNearestBeachLanding(bw.x, bw.z, 9.5);
}
interactionSystem.register({
  id: 'outer_island_disembark',
  modes: ['sailing'],
  radius: 12.0,
  priority: 4,
  promptYOffset: 1.55,
  canInteract: () => {
    if (isBusyModalOrSeq()) {
      activeOuterDockCache = null;
      return false;
    }
    const now = performance.now();
    const bp = boat.state.pos;
    if (now - lastOuterDockScanMs >= 100 || Math.hypot(bp.x - lastOuterDockX, bp.z - lastOuterDockZ) > 0.6) {
      lastOuterDockScanMs = now;
      lastOuterDockX = bp.x;
      lastOuterDockZ = bp.z;
      activeOuterDockCache = resolveNearestOuterLanding();
    }
    return Boolean(activeOuterDockCache);
  },
  getPosition: () => {
    if (activeOuterDockCache) {
      outerDockTmpPos.copy(activeOuterDockCache.triggerPos);
      return outerDockTmpPos;
    }
    return null;
  },
  getLabel: () => (activeOuterDockCache ? `靠岸登岛 · ${activeOuterDockCache.nameZh}` : '靠岸登岛'),
  onInteract: () => {
    const landing = activeOuterDockCache || resolveNearestOuterLanding();
    if (!landing) return;
    lastOuterDockScanMs = -999;
    fishingSystem.cancel();
    playerController.disembarkAtDock(landing);
    cameraDirector.setMode('walking');
  },
});

// Dynamic Whitecliff Blacksmith Lao Tong Foundry `[E]` on Whitecliff Quarry Isle!
let activeOuterForgeCache = null;
let lastOuterForgeScanMs = -999;
const outerForgeTmpPos = new THREE.Vector3();
function resolveNearestOuterForge() {
  const lms = chunkManager.getActiveOuterLandmarks();
  const wp = playerController.walkerState.pos;
  let best = null;
  let bestD = 6.2;
  for (const lm of lms) {
    if (lm.kind !== 'quarry_foundry') continue;
    const d = Math.hypot(lm.localPos.x - wp.x, lm.localPos.z - wp.z);
    if (d < bestD) {
      bestD = d;
      best = lm;
    }
  }
  return best;
}
interactionSystem.register({
  id: 'outer_whitecliff_blacksmith',
  modes: ['walking'],
  radius: 6.4,
  priority: 6,
  promptYOffset: 1.8,
  canInteract: () => {
    if (gameState.data.insideBuildingId || isBusyModalOrSeq()) {
      activeOuterForgeCache = null;
      return false;
    }
    const now = performance.now();
    if (now - lastOuterForgeScanMs >= 120) {
      lastOuterForgeScanMs = now;
      activeOuterForgeCache = resolveNearestOuterForge();
    }
    return Boolean(activeOuterForgeCache);
  },
  getPosition: () => {
    if (activeOuterForgeCache) {
      outerForgeTmpPos.copy(activeOuterForgeCache.localPos);
      return outerForgeTmpPos;
    }
    return null;
  },
  getLabel: () => '拜访白崖铁匠「老铜」（锻造铜钉 / 黄铜齿轮）',
  onInteract: () => toggleCraftingModal('blacksmith'),
});

// Dynamic Moored Ship Cargo Unload `[E]` when standing beside your loaded ship!
interactionSystem.register({
  id: 'ship_unload_cargo',
  modes: ['walking'],
  radius: 7.2,
  priority: 4,
  promptYOffset: 1.65,
  getPosition: () => boat.state.pos,
  canInteract: () =>
    !gameState.data.insideBuildingId &&
    !isBusyModalOrSeq() &&
    gameState.getShipCargoSummary(999).totalItems > 0,
  getLabel: () => {
    const s = gameState.getShipCargoSummary(999);
    return `卸下船舱货物（共 ${s.totalItems} 件 · ${s.totalMass.toFixed(1)}t）`;
  },
  onInteract: () => {
    const res = gameState.unloadShipCargoToPouch();
    syncShipCargoVisualsAndMass();
    if (res.ok) {
      const txt = res.items.map((it) => `${getMaterialSpec(it.itemId)?.nameZh || it.itemId}×${it.count}`).join('、');
      showToast({ text: `📥 已卸下船舱货物至随身材料包：${txt}`, portrait: 'player', mood: 'happy' });
    }
  },
});

// Dynamic Walking-Mode `[E]` Interaction for Placed Contraptions (Collect Chest / Sluice / Pump / Shipyard Pad / Free Farm)
let activeSandboxInteract = null;
let lastSandboxInteractScanMs = -999;
const sandboxInteractTmpPos = new THREE.Vector3();
interactionSystem.register({
  id: 'sandbox_contraption_interact',
  modes: ['walking'],
  radius: 2.9,
  priority: 5,
  promptYOffset: 1.15,
  canInteract: () => {
    if (gameState.data.insideBuildingId || isBusyModalOrSeq()) {
      activeSandboxInteract = null;
      return false;
    }
    const now = performance.now();
    if (now - lastSandboxInteractScanMs >= 100) {
      lastSandboxInteractScanMs = now;
      const wp = playerController.walkerState.pos;
      const world = floatingOrigin.toWorld(wp.x, wp.z);
      activeSandboxInteract = buildGrid.findNearestInteractiveCell(world.x, world.z, 2.85);
    }
    return Boolean(activeSandboxInteract);
  },
  getPosition: () => {
    if (!activeSandboxInteract) return null;
    const loc = floatingOrigin.toLocal(activeSandboxInteract.cell.wx + 0.5, activeSandboxInteract.cell.wz + 0.5);
    sandboxInteractTmpPos.set(loc.x, activeSandboxInteract.cell.wy + 0.4, loc.z);
    return sandboxInteractTmpPos;
  },
  getLabel: () => {
    const hit = activeSandboxInteract;
    if (!hit) return '操作机关';
    const pid = hit.part.partId;
    if (pid === 'collect_chest') {
      const total = (hit.part.state?.slots || []).reduce((acc, s) => acc + (s?.count || 0), 0);
      return total > 0 ? `收取收集木箱（共 ${total} 件）` : '查看收集木箱（当前为空）';
    }
    if (pid === 'wood_sluice') {
      return hit.part.state?.open ? '关闭木水闸（截流）' : '拉开木水闸（强流放水）';
    }
    if (pid === 'hand_pump') return '手摇水泵抽水 30 秒';
    if (pid === 'wind_pump') {
      const lift = Number(hit.part.state?.liftLayers) || 0;
      return `调整风力水泵扬程（当前 +${lift} 层）`;
    }
    if (pid === 'shipyard_pad') return `打开造船台（Lv.${gameState.getShipyardTier()}）`;
    if (pid === 'tilled_soil') {
      const cal = gameClock.getTodayCalendarContext();
      if (buildGrid.isCropRipe(hit.cell.wx, hit.cell.wy, hit.cell.wz, { seasonId: cal.seasonId })) {
        const c = getSandboxCropSpec(hit.part.state?.cropId);
        return `收获成熟【${c?.nameZh || '作物'}】`;
      }
      if (!hit.part.state?.cropId) {
        const sid = gameState.getActiveSeedId();
        return `播种【${getMaterialSpec(sid)?.nameZh || '海风亚麻'}】`;
      }
      return '浇水润田（山泉淡水）';
    }
    return `操作 ${getPartSpec(pid)?.nameZh || pid}`;
  },
  onInteract: () => {
    const hit = activeSandboxInteract;
    if (!hit) return;
    const { wx, wy, wz } = hit.cell;
    const pid = hit.part.partId;
    if (pid === 'collect_chest') {
      const res = withdrawAllFromChest(hit.cell);
      if (res.ok) {
        gameState.refundSandboxMaterials(res.items);
        persistBuildChunkDiff(buildGrid.chunkKeyFromWorld(wx, wz));
        playerAvatar.triggerInteractPulse();
        const txt = res.items.map((it) => `${getMaterialSpec(it.itemId)?.nameZh || it.itemId}×${it.count}`).join('、');
        showToast({ text: `📦 已从收集木箱收取：${txt}`, portrait: 'player', mood: 'happy' });
      } else {
        showToast({ text: '📦 收集木箱里暂时还没有物品，接上木滑槽或等过夜结算就会自动入箱哦！', portrait: 'player', mood: 'neutral' });
      }
    } else if (pid === 'wood_sluice') {
      const res = simScheduler.waterSim.toggleSluice(wx, wy, wz);
      if (res.ok) {
        buildModeRenderer.syncGridInstances(true);
        persistBuildChunkDiff(buildGrid.chunkKeyFromWorld(wx, wz));
        playerAvatar.triggerInteractPulse();
        showToast({ text: res.open ? '💧 木水闸已拉开，强流奔涌而出！' : '🪵 木水闸已闭合截流。', portrait: 'player', mood: 'happy' });
      }
    } else if (pid === 'hand_pump') {
      const res = simScheduler.waterSim.crankHandPump(wx, wy, wz, 30);
      if (res.ok) {
        playerAvatar.triggerInteractPulse();
        showToast({ text: '💧 手摇水泵启动！持续输出 8 级水源 30 秒！', portrait: 'player', mood: 'happy' });
      }
    } else if (pid === 'wind_pump') {
      const nextLift = ((Number(hit.part.state?.liftLayers) || 0) + 1) % 5;
      const res = simScheduler.waterSim.setPumpLift(wx, wy, wz, nextLift);
      if (res.ok) {
        persistBuildChunkDiff(buildGrid.chunkKeyFromWorld(wx, wz));
        showToast({ text: `⬆️ 风力水泵扬程已调至 +${res.liftLayers} 层！`, portrait: 'player', mood: 'happy' });
      }
    } else if (pid === 'shipyard_pad') {
      toggleShipyard();
    } else if (pid === 'tilled_soil') {
      if (!tryPlantOrHarvestTilledCell(wx, wy, wz)) {
        const wRes = buildGrid.waterSoil(wx, wy, wz, { waterType: 'freshwater', day: gameState.data.day });
        if (wRes.ok) {
          buildModeRenderer.syncGridInstances(true);
          persistBuildChunkDiff(buildGrid.chunkKeyFromWorld(wx, wz));
          playerAvatar.triggerInteractPulse();
          showToast({ text: '💧 已为自由田地浇灌山泉淡水！', portrait: 'player', mood: 'happy' });
        }
      }
    }
  },
});

// Dynamic Walking-Mode `[E]` Gathering for Nearest Resource Node (Stillwater Bay & ALL Outer Islands!)
let activeResourceNodeCache = null;
let lastResourceNodeScanMs = -999;
let lastResScanX = 1e9;
let lastResScanZ = 1e9;
const resourceNodeTmpPos = new THREE.Vector3();
interactionSystem.register({
  id: 'gather_nearest_resource',
  modes: ['walking'],
  radius: 3.8,
  priority: 2,
  promptYOffset: 1.25,
  canInteract: () => {
    if (gameState.data.insideBuildingId || isBusyModalOrSeq()) {
      activeResourceNodeCache = null;
      return false;
    }
    const now = performance.now();
    const wp = playerController.walkerState.pos;
    if (now - lastResourceNodeScanMs >= 100 || Math.hypot(wp.x - lastResScanX, wp.z - lastResScanZ) > 0.35) {
      lastResourceNodeScanMs = now;
      lastResScanX = wp.x;
      lastResScanZ = wp.z;
      const world = floatingOrigin.toWorld(wp.x, wp.z);
      const list = findNearbyGatherableResources(world.x, world.z, 3.6);
      activeResourceNodeCache = list[0] || null;
    }
    return Boolean(activeResourceNodeCache);
  },
  getPosition: () => {
    if (!activeResourceNodeCache) return null;
    const loc = floatingOrigin.toLocal(activeResourceNodeCache.x, activeResourceNodeCache.z);
    resourceNodeTmpPos.set(loc.x, activeResourceNodeCache.y ?? 1.0, loc.z);
    return resourceNodeTmpPos;
  },
  getLabel: () => {
    const n = activeResourceNodeCache;
    if (!n) return '采集资源';
    const toolLabel = n.tool === 'axe' ? '伐木斧' : n.tool === 'pickaxe' ? '采矿镐' : '徒手采摘';
    return `采集【${n.nameZh}】（${toolLabel}）`;
  },
  onInteract: () => {
    const n = activeResourceNodeCache;
    if (!n) return;
    lastResourceNodeScanMs = -999;
    // Automatically equip the matching 3D tool (`axe`/`pickaxe`) when pressing E for effortless hands-on gathering!
    const useTool = n.tool === 'axe' || n.tool === 'pickaxe' ? n.tool : gameState.getActiveTool();
    if (n.tool === 'axe' || n.tool === 'pickaxe') selectHandTool(n.tool, false);
    performResourceHarvest(n, useTool);
  },
});

// Register Crafting Workbench `[E]` inside Lao Zhou's Artisan Workshop!
const artisanBldg = town.enterableBuildings.find((b) => b.id === 'artisan_workshop');
if (artisanBldg?.worldAnchors?.workbench || artisanBldg?.doorWorldPos) {
  const wbAnchor = artisanBldg.worldAnchors?.workbench || artisanBldg.doorWorldPos;
  interactionSystem.register({
    id: 'artisan_crafting_workbench',
    modes: ['walking'],
    radius: 2.3,
    priority: 5,
    promptYOffset: 0.9,
    getPosition: () => wbAnchor,
    canInteract: () => isNearStillwaterOrigin() && gameState.data.insideBuildingId === 'artisan_workshop' && !isBusyModalOrSeq(),
    getLabel: () => '使用老周工坊工作台 / 纺车（K）',
    onInteract: () => toggleCraftingModal('workbench'),
  });
}

interactionSystem.register({
  id: 'board_boat',
  modes: ['walking'],
  radius: 8.2,
  priority: 3,
  promptYOffset: 1.25,
  getPosition: () => boat.state.pos,
  canInteract: () => !gameState.data.insideBuildingId && !isBusyModalOrSeq(),
  getLabel: () => '登船出海（也可直接点击小船）',
  onInteract: () => boardMooredBoatNow(),
});

// Dynamic Underwater Seabed Foraging `[E]` while in Dive Mode (`Z`)
let activeDiveNodeCache = null;
const diveNodeTmpPos = new THREE.Vector3();
interactionSystem.register({
  id: 'dive_forage_node',
  modes: ['sailing', 'walking'],
  radius: 12.0,
  priority: 7,
  promptYOffset: 0.9,
  canInteract: () => {
    if (!underwaterDive.isActive() || isBusyModalOrSeq()) {
      activeDiveNodeCache = null;
      return false;
    }
    const w = floatingOrigin.toWorld(boat.state.pos.x, boat.state.pos.z);
    const list = underwaterDive.getNearbyDiveNodes(w.x, w.z, 11.5, gameState.data.day);
    activeDiveNodeCache = list[0] || null;
    return Boolean(activeDiveNodeCache);
  },
  getPosition: () => {
    if (!activeDiveNodeCache) return null;
    const loc = floatingOrigin.toLocal(activeDiveNodeCache.x, activeDiveNodeCache.z);
    diveNodeTmpPos.set(loc.x, activeDiveNodeCache.y, loc.z);
    return diveNodeTmpPos;
  },
  getLabel: () => (activeDiveNodeCache ? `潜采【${activeDiveNodeCache.nameZh}】` : '潜采海底物产'),
  onInteract: () => {
    if (!activeDiveNodeCache) return;
    const res = underwaterDive.harvestDiveNode(activeDiveNodeCache.id, gameState.data.day);
    if (!res.ok) return;
    for (const d of res.drops) {
      gameState.addSandboxMaterial(d.itemId, d.count);
    }
    const loc = floatingOrigin.toLocal(res.node.x, res.node.z);
    spawnToolBurst(loc.x, res.node.y, loc.z, 'bucket');
    eventBus.emit('tool:swing', { toolId: 'bucket', hit: true });
    const txt = res.drops.map((d) => `${d.nameZh}×${d.count}`).join('、');
    showToast({ text: `🤿 海底潜采【${res.node.nameZh}】获得 ${txt}！`, portrait: 'player', mood: 'happy' });
    activeDiveNodeCache = null;
  },
});

for (const b of town.enterableBuildings) {
  interactionSystem.register({
    id: `door_${b.id}`,
    modes: ['walking'],
    radius: 1.85,
    priority: 5,
    promptYOffset: 1.45,
    getPosition: () => b.doorWorldPos,
    canInteract: () => isNearStillwaterOrigin() && !isBusyModalOrSeq(),
    getLabel: () => (b.isDoorOpen ? `关上门 · ${b.nameZh}` : `推开门进入 · ${b.nameZh}`),
    onInteract: () => {
      const opened = b.toggleDoor();
      playerAvatar.triggerInteractPulse();
      eventBus.emit('door:toggled', { buildingId: b.id, opened });
      eventBus.emit('ui:toast', {
        text: opened ? `已推开「${b.nameZh}」的木门，直接走进去吧！` : `已轻轻关上「${b.nameZh}」的木门`,
        portrait: 'player',
        mood: opened ? 'happy' : 'neutral',
      });
    },
  });
}

async function talkToResident(npc) {
  if (!npc.economyTab) {
    uiModals.startNpcConversation(npc);
    return;
  }
  try {
    const cooking = await loadCooking();
    if (isBusyModalOrSeq()) return;
    const actor = playerController.walkerState.pos;
    if (gameState.data.playerMode !== 'walking' || actor.distanceTo(npc.pos) > 2.8) return;
    playerController.clearKeys();
    npc.setTalking(true);
    cameraDirector.setMode('dialogue', npc.id);
    gameplaySystems.npcRelations.recordDailyTalk(npc.id);
    const calCtx = gameClock.getTodayCalendarContext();
    const choices = [];
    if (npc.id === 'npc_mayor' && calCtx.isFestivalDay && calCtx.festival) {
      const fKey = `d${calCtx.day}_${calCtx.festival.id}`;
      const claimed = Boolean(gameState.data.festivals?.participatedDays?.[fKey]);
      choices.push({
        label: claimed ? `🎉 已领「${calCtx.festival.nameZh}」徽章` : `🎉 参加「${calCtx.festival.nameZh}」领限定徽章`,
        primary: !claimed,
        onSelect: () => {
          const res = gameState.claimFestivalBadge(calCtx.festival.id, calCtx.day);
          showToast({
            text: res.ok
              ? `🎉 梅姨为你别上「${calCtx.festival.nameZh}」徽章，并赠 +1 街区装饰章！`
              : `今天已经领过「${calCtx.festival.nameZh}」庆典徽章啦，尽情逛逛广场吧！`,
            portrait: 'npc_mayor',
            mood: 'happy',
          });
        },
      });
    }
    choices.push(
      { label: npc.id === 'npc_chef' ? '打开食谱 · 委托与赠礼' : '领取送餐委托 / 赠送料理', primary: choices.length === 0, onSelect: () => kitchen.open(npc.id) },
      ...(npc.id === 'npc_chef'
        ? [{ label: '海风晨报 · 请茶与海运契约', onSelect: () => economyModal.open('tavern') }]
        : []),
      { label: '打开商贸总署', onSelect: () => economyModal.open(npc.economyTab,
        npc.id === 'npc_chef' ? { buildingId: 'seaside_tavern' } : {}) },
      { label: '下次再聊' }
    );
    dialogueSystem.open({
      speakerId: npc.id, speakerName: npc.nameZh, role: npc.roleLabel,
      lines: [{ mood: 'neutral', text: cooking.getTip(npc.id) }],
      choices,
    }, () => {
      npc.setTalking(false);
      cameraDirector.setMode('walking');
    });
  } catch (error) {
    panelError(error);
  }
}

for (const npc of townNpcs.npcs) {
  interactionSystem.register({
    id: `talk_${npc.id}`,
    modes: ['walking'],
    radius: 2.35,
    priority: 6,
    promptYOffset: 1.55,
    getPosition: () => npc.pos,
    canInteract: () => {
      if (!isNearStillwaterOrigin() || isBusyModalOrSeq()) return false;
      if (npc.buildingId && gameState.data.insideBuildingId !== npc.buildingId) return false;
      return true;
    },
    getLabel: () => `对话 · ${npc.nameZh}`,
    onInteract: () => talkToResident(npc),
  });
}

if (town.playerHome?.worldAnchors?.kitchen) {
  interactionSystem.register({
    id: 'home_kitchen', modes: ['walking'], radius: 1.65, priority: 5,
    promptYOffset: 0.58, getPosition: () => town.playerHome.worldAnchors.kitchen,
    canInteract: () => gameState.data.insideBuildingId === 'player_home' && !isBusyModalOrSeq(),
    getLabel: () => '打开家中食谱', onInteract: () => kitchen.open(),
  });
}

if (town.playerHome?.worldAnchors?.aquarium) {
  interactionSystem.register({
    id: 'home_aquarium',
    modes: ['walking'],
    radius: 1.65,
    priority: 4,
    promptYOffset: 0.85,
    getPosition: () => town.playerHome.worldAnchors.aquarium,
    canInteract: () => gameState.data.insideBuildingId === 'player_home' && !isBusyModalOrSeq(),
    getLabel: () => {
      const cap = gameState.getMaxAquariumFish();
      return `观赏 / 管理家里鱼缸（${gameState.data.aquariumFish.length}/${cap}）`;
    },
    onInteract: () => uiModals.openAquariumView(),
  });
}

if (town.playerHome?.worldAnchors?.decor) {
  interactionSystem.register({
    id: 'home_decor_workbench',
    modes: ['walking'],
    radius: 1.65,
    priority: 4,
    promptYOffset: 0.72,
    getPosition: () => town.playerHome.worldAnchors.decor,
    canInteract: () => gameState.data.insideBuildingId === 'player_home' && !isBusyModalOrSeq(),
    getLabel: () => '布置室内家具 / 扩建海景玻璃阳光房（H）',
    onInteract: () => homeDecorModal.open('layout'),
  });
}

if (town.walkInLandmarks?.seaside_tavern?.worldAnchors?.counter) {
  interactionSystem.register({
    id: 'walkin_tavern_counter',
    modes: ['walking'],
    radius: 2.35,
    priority: 5,
    promptYOffset: 0.85,
    getPosition: () => town.walkInLandmarks.seaside_tavern.worldAnchors.counter,
    canInteract: () => gameState.data.insideBuildingId === 'seaside_tavern' && !isBusyModalOrSeq(),
    getLabel: () => town.walkInLandmarks.seaside_tavern.counterActionLabel,
    onInteract: () => kitchen.open('npc_chef'),
  });
}

if (town.walkInLandmarks?.grand_market_hall?.worldAnchors?.counter) {
  interactionSystem.register({
    id: 'walkin_market_counter',
    modes: ['walking'],
    radius: 2.55,
    priority: 5,
    promptYOffset: 0.85,
    getPosition: () => town.walkInLandmarks.grand_market_hall.worldAnchors.counter,
    canInteract: () => gameState.data.insideBuildingId === 'grand_market_hall' && !isBusyModalOrSeq(),
    getLabel: () => town.walkInLandmarks.grand_market_hall.counterActionLabel,
    onInteract: () => economyModal.open('market', { portId: 'stillwater' }),
  });
}

if (town.outerReefs?.forageNodes?.length) {
  for (const node of town.outerReefs.forageNodes) {
    interactionSystem.register({
      id: node.forageId,
      modes: ['walking'],
      radius: 2.45,
      priority: 6,
      promptYOffset: 0.72,
      getPosition: () => node.pos,
      canInteract: () => isNearStillwaterOrigin() && !node.collected && !gameState.data.insideBuildingId && !isBusyModalOrSeq(),
      getLabel: () => `${node.forageLabelZh}（${node.nameZh}）`,
      onInteract: () => {
        const res = gameState.claimReefForage(node, gameplaySystems.economy);
        town.syncReefForageVisuals?.(gameState.getReefCollectedMap());
        if (!res.ok) {
          showToast({ text: res.reason, portrait: 'player', mood: 'neutral' });
          return;
        }
        playerAvatar.triggerInteractPulse();
        const msg = res.bottleStory
          ? `🐚 ${node.nameZh}潮汐收获：${node.rewardNoteZh} — ${res.bottleStory}`
          : `🐚 ${node.nameZh}潮汐收获：${node.rewardNoteZh}`;
        showToast({ text: msg, portrait: 'player', mood: 'happy' });
      },
    });
  }
}

if (town.playerHome?.worldAnchors?.bed) {
  interactionSystem.register({
    id: 'home_bed',
    modes: ['walking'],
    radius: 1.55,
    priority: 4,
    promptYOffset: 0.75,
    getPosition: () => town.playerHome.worldAnchors.bed,
    canInteract: () => gameState.data.insideBuildingId === 'player_home' && !isBusyModalOrSeq(),
    getLabel: () => '上床休息（查看今日小结并睡到明天）',
    onInteract: () => dayCycleModals.openBedtimeSummary(),
  });
}

if (town.noticeboardAnchor) {
  interactionSystem.register({
    id: 'village_noticeboard',
    modes: ['walking'],
    radius: 2.3,
    priority: 5,
    promptYOffset: 0.72,
    getPosition: () => town.noticeboardAnchor,
    canInteract: () => isNearStillwaterOrigin() && !gameState.data.insideBuildingId && !isBusyModalOrSeq(),
    getLabel: () => '查看渔村公告板（每日委托 & 泻湖修复）',
    onInteract: () => v1HubModals.openHub('requests'),
  });
}

interactionSystem.register({
  id: 'sunny_farm_garden',
  modes: ['walking'],
  radius: 2.35,
  priority: 4,
  // Put the label on the path, clear of the plants in the walking camera.
  promptYOffset: 0.02,
  promptZOffset: 1.25,
  getPosition: () => town.farmPlotAnchor,
  canInteract: () => isNearStillwaterOrigin() && !gameState.data.insideBuildingId && !isBusyModalOrSeq(),
  getLabel: () => {
    const s = gameplaySystems.farm.getSummary();
    if (s.ripeCount > 0) return `收获向阳菜地（✨ ${s.ripeCount} 格已成熟！）`;
    if (s.needsWaterCount > 0) return `照料向阳菜地（💧 ${s.needsWaterCount} 格待浇水）`;
    return '打理 12 格向阳菜地（种菜 / 鱼肥 / 制饵）';
  },
  onInteract: () => {
    farmModal.open('plots');
  },
});

if (Array.isArray(town.vacantLotAnchors)) {
  for (const vl of town.vacantLotAnchors) {
    interactionSystem.register({
      id: `vacant_lot_${vl.id}`,
      modes: ['walking'],
      radius: 3.1,
      priority: 3,
      promptYOffset: 0.72,
      getPosition: () => vl.pos,
      canInteract: () => isNearStillwaterOrigin() && !gameState.data.insideBuildingId && !isBusyModalOrSeq(),
      getLabel: () => {
        const built = gameplaySystems.economy?.getBuiltWorkshops?.()?.[vl.id];
        return built ? `进入工坊排产 · ${built.nameZh}` : `兴建新工坊 · ${vl.nameZh}`;
      },
      onInteract: () => {
        uiModals.closeSidePanels();
        economyModal.open('industry', { vacantLotId: vl.id });
      },
    });
  }
}

eventBus.on('economy:workshopBuilt', ({ builtWorkshops } = {}) => {
  town.syncBuiltWorkshops?.(builtWorkshops, { instant: false });
});

if (Array.isArray(town.landmarkAnchors)) {
  const LANDMARK_ECON_ROUTE = {
    grand_market_hall: { tab: 'market', opts: { portId: 'stillwater' }, verb: '进入行情交易所' },
    town_hall: { tab: 'civic', opts: {}, verb: '查看自治宪章与居民水准' },
    seaside_tavern: { tab: 'industry', opts: { buildingId: 'seaside_tavern' }, verb: '排产海滨料理屋' },
    windmill_mill: { tab: 'industry', opts: { buildingId: 'windmill_mill' }, verb: '排产向阳风车磨坊' },
    smokehouse_cannery: { tab: 'industry', opts: { buildingId: 'smokehouse_cannery' }, verb: '排产烟熏罐头工坊' },
    shipyard_guild: { tab: 'industry', opts: { buildingId: 'shipyard_guild' }, verb: '排产造船绳索工坊' },
    customs_wharf: { tab: 'trade', opts: {}, verb: '调度东港双桅商船' },
  };
  for (const lm of town.landmarkAnchors) {
    const route = LANDMARK_ECON_ROUTE[lm.id];
    interactionSystem.register({
      id: `landmark_sign_${lm.id}`,
      modes: ['walking'],
      radius: 3.1,
      priority: 3,
      promptYOffset: 0.72,
      getPosition: () => lm.pos,
      canInteract: () => isNearStillwaterOrigin() && !gameState.data.insideBuildingId && !isBusyModalOrSeq(),
      getLabel: () => (route ? `${route.verb} · ${lm.nameZh}` : `查看地标牌 · ${lm.nameZh}`),
      onInteract: () => {
        if (route) {
          uiModals.closeSidePanels();
          economyModal.open(route.tab, route.opts);
        } else {
          showToast({
            text: lm.previewZh,
            portrait: lm.portrait || 'player',
            mood: lm.mood || 'happy',
          });
        }
      },
    });
  }
}

// ---------------------------------------------------------------------------
// 7. HUD, Fishing Events & Keyboard/UI Bindings
// ---------------------------------------------------------------------------
btnVoice?.addEventListener('click', () => {
  audioEngine.unlock();
  const nextMuted = !audioEngine.getSettings().muted;
  audioEngine.setSettings({ muted: nextMuted });
  voiceBlip.setMuted(nextMuted || audioEngine.getSettings().voice <= 0.01);
  syncVoiceButtonUI(nextMuted);
  gameState.setAudioSetting({ muted: nextMuted });
});

document.getElementById('hud-day-badge')?.addEventListener('click', () => {
  if (sleepSequence.isOpen() || fishingSystem.isActive()) return;
  if (dayCycleModals.isOpen()) {
    dayCycleModals.close();
  } else {
    v1HubModals.closeHub();
    v1HubModals.closeEcologyCard();
    dayCycleModals.openMorningPostcard();
  }
});

volAmbientSlider?.addEventListener('input', (e) => {
  const val = parseFloat(e.target.value);
  audioEngine.setSettings({ ambient: val });
  gameState.setAudioSetting({ ambient: val });
});
volSfxSlider?.addEventListener('input', (e) => {
  const val = parseFloat(e.target.value);
  audioEngine.setSettings({ sfx: val });
  gameState.setAudioSetting({ sfx: val });
});
volVoiceSlider?.addEventListener('input', (e) => {
  const val = parseFloat(e.target.value);
  audioEngine.setSettings({ voice: val });
  voiceBlip.setMuted(audioEngine.getSettings().muted || val <= 0.01);
  gameState.setAudioSetting({ voice: val });
});
autoClockCheck?.addEventListener('change', (e) => {
  gameClock.setAutoAdvance(e.target.checked);
});

eventBus.on('fishing:stateChanged', ({ phase, spec }) => {
  if (btnCastAction) btnCastAction.dataset.phase = phase;
  if (phase === 'idle') {
    biteAlertEl?.classList.add('hidden');
    reelHudEl?.classList.add('hidden');
    catchModalEl?.classList.add('hidden');
    syncPrimaryActionButtonLabel();
  } else if (phase === 'charging') {
    if (btnCastLabel) btnCastLabel.innerHTML = '松开抛竿！ <em>SPACE</em>';
  } else if (phase === 'waiting') {
    biteAlertEl?.classList.add('hidden');
    if (btnCastLabel) btnCastLabel.innerHTML = '静候咬钩 / 收竿 <em>SPACE</em>';
  } else if (phase === 'bite') {
    biteAlertEl?.classList.remove('hidden');
    if (btnCastLabel) btnCastLabel.innerHTML = '立刻提竿！ <em>SPACE</em>';
  } else if (phase === 'fighting') {
    biteAlertEl?.classList.add('hidden');
    reelHudEl?.classList.remove('hidden');
    if (reelFishLabelEl) {
      reelFishLabelEl.textContent = spec ? `正在遛鱼 · 感觉不小！` : '正在遛鱼...';
    }
    if (btnCastLabel) btnCastLabel.innerHTML = '按住收线 <em>SPACE</em>';
  } else if (phase === 'landing') {
    reelHudEl?.classList.add('hidden');
    biteAlertEl?.classList.add('hidden');
  }
});

eventBus.on('fishing:fightTick', ({ progress, tension, fishMood }) => {
  const pPct = Math.round(progress * 100);
  const tPct = Math.round(tension * 100);
  if (reelProgressFillEl) reelProgressFillEl.style.width = `${pPct}%`;
  if (reelProgressPctEl) reelProgressPctEl.textContent = `${pPct}%`;
  if (reelTensionFillEl) {
    reelTensionFillEl.style.width = `${tPct}%`;
    reelTensionFillEl.classList.toggle('danger', tension > 0.78);
  }
  if (reelTensionPctEl) reelTensionPctEl.textContent = `${tPct}%`;
  if (reelMoodPillEl) {
    const thrash = fishMood === 'thrashing';
    reelMoodPillEl.textContent = thrash ? '猛烈挣扎 · 松手卸力！' : '游累了 · 按住收线！';
    reelMoodPillEl.className = `reel-mood-pill ${thrash ? 'mood-thrashing' : 'mood-tired'}`;
  }
});

eventBus.on('fishing:caught', (info) => {
  if (!catchModalEl || !info) return;
  gameState.consumeActiveBait();
  voiceBlip.playBlip('dog', 66);

  const { spec, lengthCm, grade, price, echo, isNewSpecies, isNewRecord } = info;
  const iconUrl = getFishIconUrl(spec.id, spec);
  const eco = getSpeciesEcology(spec.id);

  if (catchBadgesEl) {
    const badges = [];
    if (isNewSpecies) badges.push('<span class="catch-pill catch-pill-new">NEW 新图鉴</span>');
    else if (isNewRecord) badges.push('<span class="catch-pill catch-pill-new">新体长纪录</span>');
    const gradeCls =
      grade === '王冠' ? 'catch-pill-crown' : grade === '大物' ? 'catch-pill-large' : 'catch-pill-normal';
    badges.push(`<span class="catch-pill ${gradeCls}">${grade}</span>`);
    badges.push(`<span class="catch-pill catch-pill-normal">${eco.zoneInfo.icon} ${eco.zoneInfo.nameZh}</span>`);
    catchBadgesEl.innerHTML = badges.join('');
  }

  if (iconUrl && catchFishImgEl && catchFishFallbackEl) {
    catchFishImgEl.src = iconUrl;
    catchFishImgEl.alt = spec.nameZh;
    catchFishImgEl.classList.remove('hidden');
    catchFishFallbackEl.classList.add('hidden');
  }

  if (catchFishNameEl) catchFishNameEl.textContent = spec.nameZh;
  if (catchFishMetaEl) {
    catchFishMetaEl.textContent = `体长 ${lengthCm} cm · ${grade} · 渔市估价约 ${price} 贝币`;
  }
  if (catchFishFactEl) {
    catchFishFactEl.textContent = `📖 科普小记：${eco.scienceFact}`;
  }
  if (catchReleaseLabelEl) {
    catchReleaseLabelEl.innerHTML = `温柔放生 (+${echo} 回响) <em>2</em>`;
  }

  catchModalEl.classList.remove('hidden');
});

document.getElementById('btn-catch-keep')?.addEventListener('click', () => {
  fishingSystem.resolveCatchChoice('keep', water.addRipple);
});
document.getElementById('btn-catch-release')?.addEventListener('click', () => {
  fishingSystem.resolveCatchChoice('release', water.addRipple);
});
biteAlertEl?.addEventListener('click', () => fishingSystem.onActionDown(water.addRipple));

btnCastAction?.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  if (dialogueSystem.isOpen() || uiModals.isShopOpen() || sleepSequence.isOpen()) return;
  if (!fishingSystem.isActive() && triggerOutdoorToolSwing()) return;
  fishingSystem.onActionDown(water.addRipple);
});
window.addEventListener('pointerup', () => fishingSystem.onActionUp());
btnReelHold?.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  fishingSystem.onActionDown(water.addRipple);
});

function syncHudState() {
  const s = gameState.data;
  const coinsEl = document.getElementById('hud-coins');
  const echoEl = document.getElementById('hud-echo');
  const basketEl = document.getElementById('hud-basket');
  const modeEl = document.getElementById('hud-mode-badge');
  const rodImg = document.getElementById('btn-rod-img');
  const rodName = document.getElementById('btn-rod-name');
  const baitImg = document.getElementById('btn-bait-img');
  const baitName = document.getElementById('btn-bait-name');
  const baitQtyEl = document.getElementById('btn-bait-qty');

  const fishCount = s.inventory.filter((i) => i.kind === 'fish').length;
  if (coinsEl) coinsEl.textContent = String(s.coins);
  if (echoEl) echoEl.textContent = String(s.echoPoints);
  if (basketEl) basketEl.textContent = `${fishCount}`;
  const clk = gameClock.getState();
  syncDayBadgeUI(s.day, clk);
  if (modeEl) {
    if (s.insideBuildingId) {
      const b = town.enterableBuildings.find((item) => item.id === s.insideBuildingId);
      modeEl.textContent = b ? b.nameZh : '小屋';
      modeEl.dataset.mode = 'indoor';
    } else if (s.playerMode === 'walking') {
      modeEl.textContent = '小镇漫步';
      modeEl.dataset.mode = 'walking';
    } else {
      modeEl.textContent = '划船出海';
      modeEl.dataset.mode = 'sailing';
    }
  }

  const rod = getRodSpec(s.equipment.rodId);
  const bait = getBaitSpec(s.equipment.baitId);
  const baitQty = s.equipment.baitCounts[bait.id] || 0;
  if (rodImg) rodImg.src = rod.icon;
  if (rodName) rodName.textContent = rod.nameZh;
  if (baitImg) baitImg.src = bait.icon;
  if (baitName) baitName.textContent = bait.nameZh;
  if (baitQtyEl) baitQtyEl.textContent = `×${baitQty}`;
}
eventBus.on('state:changed', syncHudState);
eventBus.on('clock:tick', (clk) => {
  syncDayBadgeUI(clk.day, clk);
});
syncHudState();

document.getElementById('btn-cycle-rod')?.addEventListener('click', () => {
  if (isBusyModalOrSeq()) return;
  const owned = gameState.data.equipment.ownedRods;
  if (owned.length <= 1) {
    showToast({
      text: '目前只有初始竹竿，推门进渔市后面的「老周渔具工坊」可以购买进阶鱼竿哦！',
      portrait: 'npc_artisan',
      mood: 'happy',
    });
    return;
  }
  const idx = owned.indexOf(gameState.data.equipment.rodId);
  const next = getRodSpec(owned[(idx + 1) % owned.length]);
  gameState.setEquipment({ rodId: next.id });
  playerAvatar.setRodStyle(next.id);
  showToast({ text: `已切换鱼竿：${next.nameZh}`, portrait: 'player', mood: 'happy' });
});

document.getElementById('btn-cycle-bait')?.addEventListener('click', () => {
  if (isBusyModalOrSeq()) return;
  const idx = BAIT_CATALOG.findIndex((b) => b.id === gameState.data.equipment.baitId);
  const next = BAIT_CATALOG[(idx + 1) % BAIT_CATALOG.length];
  gameState.setEquipment({ baitId: next.id });
  const qty = gameState.data.equipment.baitCounts[next.id] || 0;
  showToast({
    text: `已切换鱼饵：${next.nameZh}（余 ${qty} 份 · 吸引：${next.targetHint}）`,
    portrait: 'player',
    mood: 'neutral',
  });
});

document.getElementById('btn-warp-home')?.addEventListener('click', () => {
  if (sleepSequence.isOpen()) return;
  fishingSystem.cancel();
  dialogueSystem.close();
  dayCycleModals.close();
  v1HubModals.closeHub();
  v1HubModals.closeEcologyCard();
  farmModal.close();
  homeDecorModal.close();
  buildModeUI.close();
  shipyardUI.close();
  craftingModal.close();
  uiModals.closeShop();
  uiModals.closeAquariumView();
  kitchen.close();
  plazaDecor?.close();
  floatingOrigin.reset();
  playerController.warpToHomeDock();
  cameraDirector.setMode(gameState.data.playerMode === 'walking' ? 'walking' : 'boat');
});

window.addEventListener('keydown', (e) => {
  if (e.repeat || sleepSequence.isOpen()) return;

  // Never steal keystrokes while typing custom Island Name or pasting Save Codes!
  const activeTag = e.target?.tagName;
  if (activeTag === 'INPUT' || activeTag === 'TEXTAREA' || activeTag === 'SELECT' || e.target?.isContentEditable) {
    if (e.code === 'Escape') e.target.blur();
    return;
  }

  if (introFlyover.isOpen()) {
    if (e.code === 'Escape' || e.code === 'Space' || e.code === 'Enter') {
      e.preventDefault();
      introFlyover.close();
    }
    return;
  }

  if (kitchen.isOpen() || plazaDecor?.isOpen()) {
    if (e.code === 'Escape') {
      e.preventDefault();
      kitchen.close();
      plazaDecor?.close();
    }
    return;
  }

  if (photoMode.isOpen()) {
    if (e.code === 'Escape' || e.code === 'KeyP') {
      e.preventDefault();
      photoMode.close();
    } else if (e.code === 'Space' || e.code === 'Enter') {
      e.preventDefault();
      photoMode.capture4K();
    }
    return;
  }

  if (islandMinimap.isOpen()) {
    if (e.code === 'Escape' || e.code === 'KeyM') {
      islandMinimap.close();
    }
    return;
  }

  if (economyModal.isOpen()) {
    if (e.code === 'Escape' || e.code === 'KeyT') {
      economyModal.close();
    }
    return;
  }

  if (craftingModal.isOpen()) {
    if (e.code === 'Escape' || e.code === 'KeyK') {
      e.preventDefault();
      craftingModal.close();
    }
    return;
  }

  if (shipyardUI.isOpen()) {
    if (e.code === 'Escape' || e.code === 'KeyV') {
      e.preventDefault();
      shipyardUI.close();
    }
    return;
  }

  if (buildModeUI.isOpen()) {
    // Capture listener in buildModeUI handles R / Tab / C / Escape cleanly
    return;
  }

  if (farmModal.isOpen()) {
    if (e.code === 'Escape' || e.code === 'KeyG') {
      farmModal.close();
    }
    return;
  }

  if (homeDecorModal.isOpen()) {
    if (e.code === 'Escape' || e.code === 'KeyH') {
      homeDecorModal.close();
    }
    return;
  }

  if (v1HubModals.isEcoOpen()) {
    if (e.code === 'Escape' || e.code === 'Space' || e.code === 'Enter') {
      e.preventDefault();
      v1HubModals.closeEcologyCard();
    }
    return;
  }

  if (v1HubModals.isHubOpen()) {
    if (e.code === 'Escape' || e.code === 'KeyJ') {
      v1HubModals.closeHub();
    }
    return;
  }

  if (dayCycleModals.isOpen()) {
    if (e.code === 'Escape') {
      dayCycleModals.close();
    } else if (e.code === 'Enter' || e.code === 'Space') {
      e.preventDefault();
      dayCycleModals.confirmActive();
    }
    return;
  }

  if (uiModals.isShopOpen()) {
    if (e.code === 'Escape') uiModals.closeShop();
    return;
  }

  if (dialogueSystem.isOpen()) {
    if (e.code === 'Escape') dialogueSystem.close();
    else if (e.code === 'Space' || e.code === 'KeyE' || e.code === 'Enter') {
      e.preventDefault();
      dialogueSystem.advance();
    }
    return;
  }

  if (fishingSystem.state.phase === 'modal') {
    if (e.code === 'Digit1' || e.code === 'Enter' || e.code === 'KeyE') {
      e.preventDefault();
      fishingSystem.resolveCatchChoice('keep', water.addRipple);
    } else if (e.code === 'Digit2') {
      e.preventDefault();
      fishingSystem.resolveCatchChoice('release', water.addRipple);
    }
    return;
  }

  if (e.code === 'Escape') {
    if (underwaterDive.isActive()) {
      setUnderwaterDiveActive(false);
      return;
    }
    if (fishingSystem.isActive()) {
      fishingSystem.cancel();
      return;
    }
    closeHudMoreDrawer();
    uiModals.closeAquariumView();
    uiModals.closeSidePanels();
    return;
  }

  if (e.code === 'KeyZ') {
    if (cameraDirector.state.mode === 'aquarium' || fishingSystem.isActive()) return;
    e.preventDefault();
    toggleUnderwaterDive();
    return;
  }

  if (e.code === 'KeyU') {
    if (cameraDirector.state.mode === 'aquarium' || fishingSystem.isActive()) return;
    e.preventDefault();
    toggleTowBarge();
    return;
  }

  if (e.code === 'KeyB') {
    if (cameraDirector.state.mode === 'aquarium' || fishingSystem.isActive()) return;
    document.getElementById('btn-open-basket')?.click();
    return;
  }

  if (e.code === 'KeyC') {
    if (cameraDirector.state.mode === 'aquarium' || fishingSystem.isActive()) return;
    e.preventDefault();
    toggleBuildMode();
    return;
  }

  if (e.code === 'KeyV') {
    if (cameraDirector.state.mode === 'aquarium' || fishingSystem.isActive()) return;
    e.preventDefault();
    toggleShipyard();
    return;
  }

  if (e.code === 'KeyK') {
    if (cameraDirector.state.mode === 'aquarium' || fishingSystem.isActive()) return;
    e.preventDefault();
    toggleCraftingModal('workbench');
    return;
  }

  if (
    e.code === 'Digit1' ||
    e.code === 'Digit2' ||
    e.code === 'Digit3' ||
    e.code === 'Digit4' ||
    e.code === 'Digit5'
  ) {
    if (cameraDirector.state.mode !== 'aquarium' && !fishingSystem.isActive()) {
      const idx = Number(e.code.slice(5)) - 1;
      const tool = HAND_TOOLS[idx];
      if (tool) selectHandTool(tool.id, true);
    }
    return;
  }

  if (e.code === 'KeyJ') {
    if (cameraDirector.state.mode === 'aquarium' || fishingSystem.isActive()) return;
    v1HubModals.openHub('requests');
    return;
  }

  if (e.code === 'KeyG') {
    if (cameraDirector.state.mode === 'aquarium' || fishingSystem.isActive()) return;
    uiModals.closeSidePanels();
    farmModal.open('plots');
    return;
  }

  if (e.code === 'KeyH') {
    if (cameraDirector.state.mode === 'aquarium' || fishingSystem.isActive()) return;
    uiModals.closeSidePanels();
    homeDecorModal.open('layout');
    return;
  }

  if (e.code === 'KeyM') {
    if (cameraDirector.state.mode === 'aquarium' || fishingSystem.isActive()) return;
    uiModals.closeSidePanels();
    islandMinimap.open();
    return;
  }

  if (e.code === 'KeyT') {
    if (cameraDirector.state.mode === 'aquarium' || fishingSystem.isActive()) return;
    uiModals.closeSidePanels();
    economyModal.open('market');
    return;
  }

  if (e.code === 'KeyP') {
    if (cameraDirector.state.mode === 'aquarium' || fishingSystem.isActive()) return;
    uiModals.closeSidePanels();
    photoMode.open('panorama_4k');
    return;
  }

  if (e.code === 'KeyE') {
    if (cameraDirector.state.mode === 'aquarium') {
      uiModals.closeAquariumView();
      return;
    }
    if (!fishingSystem.isActive()) {
      interactionSystem.trigger({ mode: gameState.data.playerMode });
    }
    return;
  }

  if (e.code === 'Space' || e.code === 'KeyF') {
    if (cameraDirector.state.mode === 'aquarium') return;
    e.preventDefault();
    if (!fishingSystem.isActive() && triggerOutdoorToolSwing()) return;
    fishingSystem.onActionDown(water.addRipple);
    return;
  }

  if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
    pendingBoardBoat = false;
    pendingGatherTarget = null;
    if (cameraDirector.state.mode === 'town' || cameraDirector.state.mode === 'fish') {
      cameraDirector.setMode(
        gameState.data.insideBuildingId ? 'indoor' : gameState.data.playerMode === 'walking' ? 'walking' : 'boat'
      );
    }
  }
});

window.addEventListener('keyup', (e) => {
  if (e.code === 'Space' || e.code === 'KeyF') {
    fishingSystem.onActionUp();
  }
});

btnTown?.addEventListener('click', () => {
  if (cameraDirector.state.mode === 'town' || cameraDirector.state.mode === 'fish') {
    cameraDirector.setMode(
      gameState.data.insideBuildingId ? 'indoor' : gameState.data.playerMode === 'walking' ? 'walking' : 'boat'
    );
  } else {
    cameraDirector.setMode('town');
  }
});

document.getElementById('btn-reset-cam')?.addEventListener('click', () => {
  uiModals.closeAquariumView();
  cameraDirector.state.targetYawDeg = DEFAULT_DIORAMA_YAW_DEG;
  cameraDirector.setMode(
    gameState.data.insideBuildingId ? 'indoor' : gameState.data.playerMode === 'walking' ? 'walking' : 'boat'
  );
});

document.getElementById('btn-toggle-fish')?.addEventListener('click', () => {
  const willShow = fishPanel?.classList.contains('hidden');
  tweakPanel?.classList.add('hidden');
  basketModal?.classList.add('hidden');
  fishPanel?.classList.toggle('hidden', !willShow);
});
document.getElementById('btn-close-fish')?.addEventListener('click', () => fishPanel?.classList.add('hidden'));

document.getElementById('btn-toggle-panel')?.addEventListener('click', () => {
  const willShow = tweakPanel?.classList.contains('hidden');
  fishPanel?.classList.add('hidden');
  basketModal?.classList.add('hidden');
  tweakPanel?.classList.toggle('hidden', !willShow);
});
document.getElementById('btn-close-panel')?.addEventListener('click', () => tweakPanel?.classList.add('hidden'));

// Pure visual weather preview buttons (STRICT DUAL-TRACK ISOLATION: never alters calendarWeather/farm/economy!)
weatherButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    const key = btn.dataset.weather;
    if (!WEATHER_PRESETS[key]) return;
    atmosphere.applyPreset(key);
    syncWeatherUI(key);
    gameClock.notifyManualWeatherPick(key);
    btnWeatherFollowAuto?.classList.remove('hidden');
  });
});

btnWeatherFollowAuto?.addEventListener('click', () => {
  gameClock.clearVisualWeatherPreview();
  const clk = gameClock.getState();
  atmosphere.applyPreset(clk.autoWeather);
  syncWeatherUI(clk.autoWeather);
  btnWeatherFollowAuto.classList.add('hidden');
});

seasonPreviewButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    const sKey = btn.dataset.seasonPreview || 'auto';
    gameState.setVisualSeasonOverride(sKey);
    syncSeasonVisuals(false);
    const labelMap = { auto: '跟随日历自然流转', spring: '春 · 海樱季（预览）', summer: '夏 · 碧海季（预览）', autumn: '秋 · 金穗季（预览）', winter: '冬 · 暖灯季（预览）' };
    showToast({ text: `四季画面：${labelMap[sKey] || sKey}`, portrait: 'player', mood: 'happy' });
  });
});

eventBus.on('day:started', ({ day, calendarContext } = {}) => {
  syncSeasonVisuals(false);
  town.syncReefForageVisuals?.(gameState.getReefCollectedMap());
  buildGrid.advanceCropDay({
    day: day || gameState.data.day,
    seasonId: calendarContext?.seasonId || 'spring',
    calendarWeather: calendarContext?.calendarWeather || 'sunny',
  });
  chunkManager.advanceDay(day || gameState.data.day);
  coreResources.advanceDay(day || gameState.data.day);
  town.trees?.advanceDay?.(day || gameState.data.day);
  town.rocks?.advanceDay?.(day || gameState.data.day);
  underwaterDive.advanceDay(day || gameState.data.day);
  persistBuildChunkDiff(CORE_RESOURCE_CHUNK_KEY);
  buildModeRenderer.syncGridInstances(true);
});
eventBus.on('world:seasonPreviewChanged', () => syncSeasonVisuals(false));

qualityButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    const key = btn.dataset.quality;
    applyQualityPreset(key, true);
    const label =
      key === 'ultra' ? '✨ 4K 旗舰（4096 阴影 + 增强 IBL 烘培）' : key === 'high' ? '高画质' : key === 'balanced' ? '均衡' : '省电流畅';
    showToast({ text: `已切换画质档位：${label}`, portrait: 'player', mood: 'happy' });
  });
});

resolutionButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    const key = btn.dataset.resolution;
    const res = applyRenderResolution(key, true);
    const label = RESOLUTION_PRESETS[key]?.label || key;
    showToast({
      text: `🖥️ 已切换渲染分辨率：${label}（实际缓冲 ${res.width}×${res.height}）`,
      portrait: 'player',
      mood: 'happy',
    });
  });
});

btnToggleFullscreen?.addEventListener('click', async () => {
  try {
    if (!document.fullscreenElement) {
      await document.documentElement.requestFullscreen();
    } else {
      await document.exitFullscreen();
    }
  } catch (_) {
    showToast({ text: '浏览器拦截了全屏请求，可按 F11 直接全屏哦！', portrait: 'player', mood: 'neutral' });
  }
});
document.addEventListener('fullscreenchange', () => {
  syncFullscreenBtnUI();
  handleResize();
});

sunElevSlider?.addEventListener('input', (e) => atmosphere.setSunAngles(parseFloat(e.target.value), undefined));
sunAzimSlider?.addEventListener('input', (e) => atmosphere.setSunAngles(undefined, parseFloat(e.target.value)));
document.getElementById('ctrl-clarity')?.addEventListener('input', (e) => {
  water.uniforms.uWaterClarity.value = parseFloat(e.target.value);
});
sparkleSlider?.addEventListener('input', (e) => {
  water.uniforms.uSparkleIntensity.value = parseFloat(e.target.value);
});
document.getElementById('ctrl-caustics')?.addEventListener('input', (e) => {
  underwaterSharedUniforms.uCausticsIntensity.value = parseFloat(e.target.value);
});
pitchSlider?.addEventListener('input', (e) => {
  cameraDirector.state.targetPitchDeg = parseFloat(e.target.value);
});
document.getElementById('ctrl-companion')?.addEventListener('change', (e) => {
  companion.setVisible(e.target.checked);
});

// Deluxe Codex Cosmetic Wardrobe (4 Outfits + 3 Seasonal Player Portraits) & 4 Live 3D Boat Paints
const hudPlayerAvatarEl = document.getElementById('hud-player-avatar');
const outfitPickerEl = document.getElementById('outfit-picker-grid');
const boatPaintPickerEl = document.getElementById('boat-paint-picker-grid');
let activeOutfitId = localStorage.getItem('stillwater_outfit_id') || 'outfit_straw_denim';
let activeBoatPaintId = localStorage.getItem('stillwater_boat_paint_id') || 'paint_coral_wood';

function applyCosmeticOutfit(outfitId, notify = false) {
  const spec = COSMETIC_OUTFITS.find((o) => o.id === outfitId) || COSMETIC_OUTFITS[0];
  activeOutfitId = spec.id;
  try { localStorage.setItem('stillwater_outfit_id', spec.id); } catch (_) {}
  if (hudPlayerAvatarEl && spec.portrait) hudPlayerAvatarEl.src = spec.portrait;
  outfitPickerEl?.querySelectorAll('[data-outfit-id]').forEach((b) => {
    b.classList.toggle('active', b.dataset.outfitId === spec.id);
  });
  if (notify) {
    showToast({ text: `已换上「${spec.nameZh}」！`, portrait: 'player', mood: 'happy' });
  }
}

function applyBoatPaint(paintId, notify = false) {
  const spec = BOAT_PAINTS.find((p) => p.id === paintId) || BOAT_PAINTS[0];
  activeBoatPaintId = spec.id;
  try { localStorage.setItem('stillwater_boat_paint_id', spec.id); } catch (_) {}
  boat.setHullPaint?.(spec.hullHex, spec.trimHex);
  boatPaintPickerEl?.querySelectorAll('[data-paint-id]').forEach((b) => {
    b.classList.toggle('active', b.dataset.paintId === spec.id);
  });
  if (notify) {
    showToast({ text: `小木船已焕新「${spec.nameZh}」！`, portrait: 'player', mood: 'happy' });
  }
}

if (outfitPickerEl) {
  outfitPickerEl.innerHTML = COSMETIC_OUTFITS.map(
    (o) => `
      <button class="cosmetic-chip ${o.id === activeOutfitId ? 'active' : ''}" data-outfit-id="${o.id}" type="button" title="${o.nameZh}">
        <img src="${o.icon}" alt="${o.nameZh}" loading="lazy" />
        <span>${o.nameZh.slice(0, 4)}</span>
      </button>`
  ).join('');
  outfitPickerEl.addEventListener('click', (ev) => {
    const btn = ev.target.closest('[data-outfit-id]');
    if (btn) applyCosmeticOutfit(btn.dataset.outfitId, true);
  });
}

if (boatPaintPickerEl) {
  boatPaintPickerEl.innerHTML = BOAT_PAINTS.map(
    (p) => `
      <button class="cosmetic-chip ${p.id === activeBoatPaintId ? 'active' : ''}" data-paint-id="${p.id}" type="button" title="${p.nameZh}">
        <img src="${p.icon}" alt="${p.nameZh}" loading="lazy" />
        <span>${p.nameZh.slice(0, 4)}</span>
      </button>`
  ).join('');
  boatPaintPickerEl.addEventListener('click', (ev) => {
    const btn = ev.target.closest('[data-paint-id]');
    if (btn) applyBoatPaint(btn.dataset.paintId, true);
  });
}

document.querySelectorAll('.season-gallery-card[data-season-preview]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const targetSeason = btn.dataset.seasonPreview || 'auto';
    gameState.setVisualSeasonOverride?.(targetSeason);
    syncSeasonVisuals(false);
    showToast({ text: `已切换四季画风预览！`, portrait: 'player', mood: 'happy' });
  });
});

applyCosmeticOutfit(activeOutfitId, false);
applyBoatPaint(activeBoatPaintId, false);

// v3.0.0 Custom Island Name Signature, Cross-Device Save Code & Aerial Flyover Replay
const hudIslandTitleEl = document.getElementById('hud-island-title');
const islandNameInputEl = document.getElementById('ctrl-island-name');
const btnSaveIslandName = document.getElementById('btn-save-island-name');
const btnReplayFlyover = document.getElementById('btn-replay-flyover');
const btnExportSaveCode = document.getElementById('btn-export-save-code');
const btnExportSaveJson = document.getElementById('btn-export-save-json');
const btnToggleSaveImport = document.getElementById('btn-toggle-save-import');
const saveImportBoxEl = document.getElementById('save-import-box');
const saveImportInputEl = document.getElementById('ctrl-import-save-input');
const saveImportFileEl = document.getElementById('ctrl-import-save-file');
const btnImportSaveFile = document.getElementById('btn-import-save-file');
const btnApplySaveImport = document.getElementById('btn-apply-save-import');
const saveIoStatusEl = document.getElementById('save-io-status');

function syncIslandNameUI() {
  const rawName = gameState.data.islandName || '静水湾';
  const displayName = rawName === '静水泻湖' ? '静水湾' : rawName;
  const fullTitle = displayName.startsWith('YOIsland') ? displayName : `YOIsland · ${displayName}`;
  if (hudIslandTitleEl) hudIslandTitleEl.textContent = fullTitle;
  if (islandNameInputEl && document.activeElement !== islandNameInputEl) {
    islandNameInputEl.value = displayName;
  }
  document.title = fullTitle;
}
syncIslandNameUI();
eventBus.on('island:renamed', syncIslandNameUI);

function showSaveIoStatus(msg, isError = false) {
  if (!saveIoStatusEl) return;
  saveIoStatusEl.textContent = msg;
  saveIoStatusEl.classList.toggle('is-error', isError);
  saveIoStatusEl.classList.remove('hidden');
}

function commitIslandNameFromSettings() {
  if (!islandNameInputEl) return;
  const saved = gameState.setIslandName(islandNameInputEl.value);
  islandNameInputEl.value = saved;
  showToast({ text: `🏝️ 岛屿已正式命名为「${saved}」，早安明信片与 4K 落款已同步！`, portrait: 'npc_mayor', mood: 'happy' });
}

btnSaveIslandName?.addEventListener('click', commitIslandNameFromSettings);
islandNameInputEl?.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') {
    e.preventDefault();
    commitIslandNameFromSettings();
    islandNameInputEl.blur();
  }
});

btnReplayFlyover?.addEventListener('click', () => {
  tweakPanel?.classList.add('hidden');
  uiModals.closeSidePanels();
  if (!isBusyModalOrSeq()) {
    introFlyover.open();
  }
});

btnExportSaveCode?.addEventListener('click', async () => {
  try {
    const code = gameState.exportSaveCode();
    let copied = false;
    if (navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(code);
        copied = true;
      } catch {
        copied = false;
      }
    }
    if (!copied && saveImportBoxEl && saveImportInputEl) {
      saveImportBoxEl.classList.remove('hidden');
      saveImportInputEl.value = code;
      saveImportInputEl.select();
    }
    showSaveIoStatus(
      copied
        ? `✅ 跨设备存档码已复制（${code.length} 字符，含防篡改校验），可在另一台设备粘贴恢复！`
        : `📋 已生成存档码（${code.length} 字符），请从下方输入框 Ctrl+C 复制保存！`
    );
    showToast({ text: '📋 跨设备存档码已就绪！', portrait: 'player', mood: 'happy' });
  } catch (err) {
    showSaveIoStatus(`生成存档码失败：${err?.message || '未知错误'}`, true);
  }
});

btnExportSaveJson?.addEventListener('click', () => {
  try {
    const json = gameState.exportSaveJson();
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `stillwater-save-day${gameState.data.day || 1}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    showSaveIoStatus(`💾 已下载第 ${gameState.data.day} 天本地 JSON 存档备份！`);
    showToast({ text: '💾 本地 JSON 存档备份已开始下载！', portrait: 'player', mood: 'happy' });
  } catch (err) {
    showSaveIoStatus(`导出 JSON 失败：${err?.message || '未知错误'}`, true);
  }
});

btnToggleSaveImport?.addEventListener('click', () => {
  saveImportBoxEl?.classList.toggle('hidden');
});

btnImportSaveFile?.addEventListener('click', () => {
  saveImportFileEl?.click();
});

saveImportFileEl?.addEventListener('change', async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  try {
    const text = await file.text();
    if (saveImportInputEl) saveImportInputEl.value = text;
    showSaveIoStatus(`📂 已读取文件「${file.name}」，点击「恢复存档」即可应用。`);
  } catch {
    showSaveIoStatus('读取存档文件失败，请重试。', true);
  } finally {
    saveImportFileEl.value = '';
  }
});

btnApplySaveImport?.addEventListener('click', () => {
  const raw = saveImportInputEl?.value || '';
  const res = gameState.importSaveData(raw);
  if (!res.ok) {
    showSaveIoStatus(`⚠️ ${res.error}`, true);
    return;
  }
  // Sync all live visuals & subsystems seamlessly without requiring a hard page reload!
  syncIslandNameUI();
  syncHudState();
  syncWorldSeedAndIslandsUI();
  syncHandToolBarUI();
  syncShipModeButtonUI();
  syncSeasonVisuals(true);
  if (WEATHER_PRESETS[gameState.data.weather]) {
    atmosphere.applyPreset(gameState.data.weather);
    syncWeatherUI(gameState.data.weather);
  }
  syncFleet();
  syncCoralReefVisuals();
  syncEconomyBadgeDot();
  town.syncFarmPlots?.(gameState.data.farmPlots);
  town.syncHomeVisuals?.(gameState.data.home);
  town.syncBuiltWorkshops?.(gameplaySystems.economy?.getBuiltWorkshops?.(), { instant: true });
  town.syncReefForageVisuals?.(gameState.getReefCollectedMap());
  playerAvatar.setRodStyle(gameState.data.equipment.rodId);
  eventBus.emit('economy:changed', gameplaySystems.economy?.getEcon?.());
  if (saveImportInputEl) saveImportInputEl.value = '';
  saveImportBoxEl?.classList.add('hidden');
  showSaveIoStatus(`✅ 已恢复「${res.islandName}」第 ${res.day} 天存档（${res.coins} 贝币）！`);
  showToast({
    text: `🎉 欢迎回到「${res.islandName}」（第 ${res.day} 天 · ${res.coins} 贝币）！`,
    portrait: 'npc_mayor',
    mood: 'happy',
  });
});

cameraDirector.setMode(cameraDirector.state.mode);
cameraDirector.updateImmediate();

// Pre-compile WebGL shaders & boost 8x anisotropic filtering once all GLBs attach!
loadingCurtain.onReady(() => {
  try {
    const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy?.() || 8);
    applyMaxAnisotropyToScene(scene, maxAniso);
    lightPool.scanScene();
    renderer.compile(scene, camera);
    syncRenderStatsUI();
  } catch (_) {}
});

// v3.0.0 New-Save First-Entry 12s Ghibli Aerial Flyover -> Seamless Morning Postcard Greeting!
const shouldPlayIntroFlyover =
  !gameState.data.introTourSeen &&
  gameState.data.day === 1 &&
  !gameState.data.tutorial?.dismissed;

if (shouldPlayIntroFlyover) {
  loadingCurtain.onReady(() => {
    window.setTimeout(() => {
      if (!isBusyModalOrSeq()) {
        introFlyover.open({
          onComplete: () => {
            if ((gameState.data.lastPostcardDay || 0) < gameState.data.day && !isBusyModalOrSeq()) {
              dayCycleModals.openMorningPostcard();
            }
          },
        });
      }
    }, 360);
  });
} else if ((gameState.data.lastPostcardDay || 0) < gameState.data.day) {
  // Returning calendar day that hasn't shown today's postcard yet -> gently open Morning Postcard
  loadingCurtain.onReady(() => {
    window.setTimeout(() => {
      if (!isBusyModalOrSeq()) {
        dayCycleModals.openMorningPostcard();
      }
    }, 520);
  });
}

// ---------------------------------------------------------------------------
// 8. Resize & Main Render Loop
// ---------------------------------------------------------------------------
function handleResize() {
  applyRenderResolution(activeResolutionKey, false);
}
window.addEventListener('resize', handleResize);

const clock = new THREE.Clock();
const actorPosTmp = new THREE.Vector3();
const flyoverTargetTmp = new THREE.Vector3();
let savePoseTimer = 0;
let oarAudioTimer = 0;
let stepAudioTimer = 0;
let depthHudTimer = 0;
let chunkSyncTimer = 0;
let fpsAccumTime = 0;
let fpsFrameCount = 0;
let dockCargoReceiverRegistered = false;
let lastKnownDiscoveredCount = chunkManager.getDiscoveredIslands().length;

let cinemaState = null;

function renderFrame(dt, elapsed) {
  const isWalking = gameState.data.playerMode === 'walking';
  const fishingActive = fishingSystem.isActive();
  const inputLocked =
    cameraDirector.state.mode === 'aquarium' ||
    fishingSystem.state.phase === 'modal' ||
    dialogueSystem.isOpen() ||
    uiModals.isShopOpen() ||
    dayCycleModals.isOpen() ||
    v1HubModals.isAnyOpen() ||
    farmModal.isOpen() ||
    homeDecorModal.isOpen() ||
    islandMinimap.isOpen() ||
    economyModal.isOpen() ||
    buildModeUI.isOpen() ||
    shipyardUI.isOpen() ||
    craftingModal.isOpen() ||
    photoMode.isOpen() ||
    introFlyover.isOpen() ||
    kitchen.isOpen() ||
    plazaDecor?.isOpen() ||
    sleepSequence.isOpen();

  // 0. Cozy 1Hz Day Clock & Procedural Ambient Soundscape + Ducking
  gameClock.update(dt, inputLocked || fishingActive);
  audioEngine.setDucking(
    dialogueSystem.isOpen() ||
      dayCycleModals.isOpen() ||
      v1HubModals.isAnyOpen() ||
      farmModal.isOpen() ||
      shipyardUI.isOpen() ||
      craftingModal.isOpen() ||
      fishingSystem.state.phase === 'modal'
  );
  const activeVisualSeason = getActiveVisualSeasonId();
  const actorX = isWalking ? playerController.walkerState.pos.x : boat.state.pos.x;
  const actorZ = isWalking ? playerController.walkerState.pos.z : boat.state.pos.z;
  ambientBed.update(dt, {
    weatherKey: atmosphere.state.presetKey,
    insideBuilding: Boolean(gameState.data.insideBuildingId),
    onWater: !isWalking,
    playerX: actorX,
    playerZ: actorZ,
    seasonId: activeVisualSeason,
  });

  underwaterSharedUniforms.uTime.value = elapsed;
  const terrainLerp = 1 - Math.exp(-dt * 3.0);
  underwaterSharedUniforms.uSeasonGrassTint.value.lerp(_terrainGrassTarget, terrainLerp);
  underwaterSharedUniforms.uSeasonGrassMix.value += (_terrainGrassMixTarget - underwaterSharedUniforms.uSeasonGrassMix.value) * terrainLerp;
  underwaterSharedUniforms.uWinterFrost.value += (_terrainFrostTarget - underwaterSharedUniforms.uWinterFrost.value) * terrainLerp;
  underwaterSharedUniforms.uWetness.value += ((atmosphere.state.wetness || 0) - underwaterSharedUniforms.uWetness.value) * terrainLerp;

  // 1. Update Boat (classic rowboat OR M3 modular ship with live wind & Q/R trim), Tow Barge, Walking, Fishing & Dialogue
  boat.update(
    dt,
    elapsed,
    allWaterColliders,
    water.addRipple,
    atmosphere.state.nightGlow,
    !inputLocked && !fishingActive,
    latestEnvSnapshot
  );
  towBarge.update(dt, elapsed, boat.state, water.addRipple, atmosphere.state.nightGlow, allWaterColliders);
  chunkManager.setNightGlow(atmosphere.state.nightGlow);

  // Rhythmic procedural oar-stroke & soft footstep audio triggers (zero allocations!)
  if (!isWalking && !inputLocked && !fishingActive && Math.abs(boat.state.speed) > 0.65) {
    oarAudioTimer -= dt;
    if (oarAudioTimer <= 0) {
      oarAudioTimer = 0.78;
      eventBus.emit('boat:oarStroke', { speed: boat.state.speed });
    }
  } else {
    oarAudioTimer = Math.min(oarAudioTimer, 0.2);
  }

  if (isWalking && !inputLocked && !fishingActive && playerController.walkerState.isMoving) {
    stepAudioTimer -= dt;
    if (stepAudioTimer <= 0) {
      stepAudioTimer = playerController.walkerState.running ? 0.28 : 0.40;
      const wp = playerController.walkerState.pos;
      const onWood = Boolean(gameState.data.insideBuildingId) || town.isWalkableDeck(wp.x, wp.z);
      eventBus.emit('player:step', { surface: onWood ? 'wood' : 'grass' });
    }
  } else {
    stepAudioTimer = Math.min(stepAudioTimer, 0.12);
  }

  const sleepingNow = sleepSequence.update(dt, elapsed);
  if (!sleepingNow) {
    playerController.update(
      dt,
      elapsed,
      cameraDirector.state.yawDeg,
      inputLocked,
      fishingActive,
      townNpcs.npcColliders
    );
  }
  fishingSystem.update(dt, elapsed, water.addRipple);
  dialogueSystem.update(dt);

  // 2 & 3. Distance-Culled Stillwater Bay Simulation (cuts 70%+ CPU/GPU when exploring open sea & outer islands!)
  playerController.getActorWorldPos(actorPosTmp);
  const preWorld = floatingOrigin.toWorld(actorPosTmp.x, actorPosTmp.z);
  const coreNear = Math.hypot(preWorld.x, preWorld.z) < 225;
  if (coreWorldGroup.visible !== coreNear) {
    coreWorldGroup.visible = coreNear;
  }

  let insideBuilding = null;
  if (coreNear) {
    insideBuilding = town.update(
      dt,
      elapsed,
      atmosphere.state.nightGlow,
      isWalking ? playerController.walkerState.pos : null
    );
    const newInsideId = insideBuilding ? insideBuilding.id : null;
    if (newInsideId !== gameState.data.insideBuildingId) {
      gameState.setInsideBuilding(newInsideId);
      const m = cameraDirector.state.mode;
      if (m !== 'aquarium' && m !== 'dialogue' && m !== 'town' && m !== 'fish' && m !== 'dive') {
        cameraDirector.setMode(newInsideId ? 'indoor' : 'walking');
      }
    }
  } else if (gameState.data.insideBuildingId) {
    gameState.setInsideBuilding(null);
  }

  clickToMove.update(dt, elapsed);
  updateToolFxParticles(dt);

  // Auto-complete walk-up chop/mine or walk-up boat boarding cleanly upon arrival!
  if (isWalking && !inputLocked && !fishingActive) {
    const wp = playerController.walkerState.pos;
    if (pendingBoardBoat) {
      const distB = Math.hypot(boat.state.pos.x - wp.x, boat.state.pos.z - wp.z);
      if (distB <= 7.6) {
        boardMooredBoatNow();
      } else if (!playerController.getMoveTarget()) {
        pendingBoardBoat = false;
      }
    } else if (pendingGatherTarget) {
      const nLoc = floatingOrigin.toLocal(pendingGatherTarget.node.x, pendingGatherTarget.node.z);
      const distN = Math.hypot(nLoc.x - wp.x, nLoc.z - wp.z);
      if (distN <= 3.8) {
        const tgt = pendingGatherTarget;
        pendingGatherTarget = null;
        playerController.clearMoveTarget();
        performResourceHarvest(tgt.node, tgt.toolId);
      } else if (!playerController.getMoveTarget()) {
        pendingGatherTarget = null;
      }
    }
  }

  if (coreNear) {
    townNpcs.update(dt, elapsed, actorPosTmp, gameState.data.clock.minuteOfDay);
    plazaDecor?.updateNight(atmosphere.state.nightGlow);
  }

  // Update Amphibious Dog Companion & Underwater/Stillwater Ecosystems (skip distant Stillwater ecosystems offshore!)
  companion.update(dt, elapsed, boat.state, water.addRipple, {
    walking: isWalking,
    playerPos: playerController.walkerState.pos,
    playerYaw: playerController.walkerState.yaw,
    town,
  });
  if (coreNear) {
    environment.update(
      dt,
      elapsed,
      boat.state,
      companion.root.visible && !isWalking ? companion.pos : null,
      atmosphere.state.nightGlow
    );
    coralReef.update(elapsed, atmosphere.state.nightGlow || 0);
    ecosystem.update(dt, elapsed, boat.state, allWaterColliders, water.addRipple);
    livingEcology.update(dt, elapsed, actorPosTmp, boat.state.pos);
  }
  underwaterDive.update(elapsed, boat.state.pos.x, boat.state.pos.z, atmosphere.state.nightGlow || 0);

  // 3B. YOIsland v4.0 Open-Sea Chunk Streaming, 4Hz Contraption Simulation, Dock Cargo Receiver & Build Renderer
  const actorWorld = floatingOrigin.toWorld(actorPosTmp.x, actorPosTmp.z);
  const worldDistFromHome = Math.hypot(actorWorld.x, actorWorld.z);
  if (worldDistFromHome < 220 && (floatingOrigin.originX !== 0 || floatingOrigin.originZ !== 0)) {
    floatingOrigin.rebaseTo(0, 0);
  }

  chunkSyncTimer -= dt;
  // Time-sliced chunk mounting (max 2 closest chunks/frame -> eliminates 300ms burst spikes!)
  chunkManager.flushMountQueue(2, actorWorld.x, actorWorld.z);
  if (chunkSyncTimer <= 0) {
    chunkSyncTimer = 0.25;
    chunkManager.update(actorWorld.x, actorWorld.z, gameState.data.day);
    const curDiscovered = chunkManager.getDiscoveredIslands();
    if (curDiscovered.length > lastKnownDiscoveredCount) {
      for (const isl of curDiscovered) {
        if (gameState.markDiscoveredIsland(isl.id)) {
          showToast({
            text: `🧭 发现新岛屿：【${isl.nameZh}】！已记录至航海图与设置。`,
            portrait: 'npc_lighthouse',
            mood: 'happy',
          });
        }
      }
      lastKnownDiscoveredCount = curDiscovered.length;
      syncWorldSeedAndIslandsUI();
    }
    syncWindTideHud(false);
    syncHandToolBarVisibility();

    // Sync moored boat cargo anchor with M2 itemTransport dock chute receiver
    if (!boat.state.occupied) {
      const localAnchor = boat.getDockCargoAnchor();
      const worldAnchor = floatingOrigin.toWorld(localAnchor.wx, localAnchor.wz);
      simScheduler.itemTransport.registerDockCargoReceiver({
        id: 'player_ship',
        wx: worldAnchor.x,
        wy: localAnchor.wy,
        wz: worldAnchor.z,
        radius: localAnchor.radius,
        onDeposit: (_nx, _ny, _nz, payload) => depositItemToDockedShip(payload),
      });
      dockCargoReceiverRegistered = true;
    } else if (dockCargoReceiverRegistered) {
      simScheduler.itemTransport.unregisterDockCargoReceiver('player_ship');
      dockCargoReceiverRegistered = false;
    }
  }

  // Keep expansive ocean surface following the boat cleanly across 3000m+ voyages
  if (Math.abs(actorPosTmp.x) > 96 || Math.abs(actorPosTmp.z) > 96) {
    water.waterMesh.position.x = Math.round(actorPosTmp.x / 64) * 64;
    water.waterMesh.position.z = Math.round(actorPosTmp.z / 64) * 64;
  } else if (water.waterMesh.position.x !== 0 || water.waterMesh.position.z !== 0) {
    water.waterMesh.position.x = 0;
    water.waterMesh.position.z = 0;
  }

  // Fixed 4Hz water / wind-power / item-transport contraption simulation & InstancedMesh renderer
  simScheduler.setPlayerPosition(actorWorld.x, actorWorld.z);
  simScheduler.update(dt, {
    minuteOfDay: latestEnvSnapshot.minuteOfDay,
    day: latestEnvSnapshot.day,
    weatherKey: latestEnvSnapshot.weatherKey,
    seasonId: latestEnvSnapshot.seasonId,
  });
  buildModeRenderer.update(dt, elapsed, { windSpeed: latestEnvSnapshot.wind.multiplier });
  if (buildModeUI.isOpen()) {
    const bt = cameraDirector.state.buildTarget;
    const btWorld = floatingOrigin.toWorld(bt.x, bt.z);
    buildModeRenderer.setGridFocus(btWorld.x, bt.y, btWorld.z);
  }

  // Live ecological depth zone HUD indicator (4 Hz, zero allocations!)
  depthHudTimer -= dt;
  if (depthHudTimer <= 0 && hudDepthBadgeEl) {
    depthHudTimer = 0.25;
    if (gameState.data.insideBuildingId) {
      hudDepthBadgeEl.classList.add('hidden');
    } else {
      // Sample in WORLD coordinates so FloatingOrigin 512m rebase never misreads Stillwater Bay!
      const sx = isWalking ? actorWorld.x : floatingOrigin.toWorld(boat.state.pos.x, boat.state.pos.z).x;
      const sz = isWalking ? actorWorld.z + 2.8 : floatingOrigin.toWorld(boat.state.pos.x, boat.state.pos.z).z;
      const wInfo = getWaterZoneAt(sx, sz);
      if (wInfo.isWater) {
        hudDepthBadgeEl.classList.remove('hidden');
        if (hudDepthZoneEl) hudDepthZoneEl.textContent = wInfo.zone.nameZh;
        if (hudDepthValEl) hudDepthValEl.textContent = `${wInfo.depth.toFixed(1)}m`;
        hudDepthBadgeEl.className = `depth-pill zone-${wInfo.zoneId}`;
      } else {
        hudDepthBadgeEl.classList.add('hidden');
      }
    }
  }

  savePoseTimer += dt;
  if (savePoseTimer > 2.5 && !isWalking) {
    savePoseTimer = 0;
    const wBoat = floatingOrigin.toWorld(boat.state.pos.x, boat.state.pos.z);
    gameState.updateBoatPose(wBoat.x, wBoat.z, boat.state.yaw);
  }

  // 4. Smart Camera Director (or 12s Ghibli Aerial Flyover / DEV Cinema Orbit), Atmosphere & Wind Meadow
  const cinemaActive = Boolean(import.meta.env.DEV && cinemaState?.active);
  const flyoverActive = !cinemaActive && Boolean(introFlyover.update(dt, flyoverTargetTmp));
  if (cinemaActive) {
    camera.position.copy(cinemaState.pos);
    if (Math.abs(camera.fov - cinemaState.fov) > 0.01) {
      camera.fov = cinemaState.fov;
      camera.updateProjectionMatrix();
    }
    camera.lookAt(cinemaState.target);
  } else if (!flyoverActive) {
    cameraDirector.update(dt, {
      boat,
      town,
      townNpcs,
      ecosystem,
      playerController,
      fishingSystem,
      insideBuilding,
      isWalking,
    });
  }

  atmosphere.update(
    elapsed,
    cinemaActive ? cinemaState.target : flyoverActive ? flyoverTargetTmp : cameraDirector.state.target
  );
  lightPool.update(dt, camera);
  const todayCalCtx = gameClock.getTodayCalendarContext();
  const isFestivalFireworksNight =
    Boolean(todayCalCtx.isFestivalDay) &&
    (atmosphere.state.presetKey === 'night' || atmosphere.state.presetKey === 'sunset');
  seasonalFX.update(elapsed, camera, {
    seasonId: activeVisualSeason,
    rainIntensity: atmosphere.state.rainIntensity || 0,
    snowIntensity:
      atmosphere.state.presetKey === 'snowfall'
        ? 1.0
        : activeVisualSeason === 'winter'
        ? 0.25
        : 0.0,
    insideBuilding: Boolean(gameState.data.insideBuildingId),
    festivalFireworks: isFestivalFireworksNight,
  });
  if (coreNear) {
    meadow.update(elapsed, camera, {
      dt,
      walkerPos: isWalking ? playerController.walkerState.pos : null,
      dogPos: companion.root.visible ? companion.pos : null,
      weatherKey: atmosphere.state.presetKey,
      nightGlow: atmosphere.state.nightGlow,
    });
  }

  // 5. Update World-Anchored [E] Interaction Prompt, Tutorial Progress, Touch HUD & Bite Alert
  const moveStepDist = isWalking ? playerController.walkerState.speed * dt : Math.abs(boat.state.speed) * dt;
  if (moveStepDist > 0.002 && !inputLocked) {
    tutorialGuide.notifyMovement(moveStepDist);
  }
  const hideOverlayWidgets =
    loadingCurtain.isVisible() || cameraDirector.state.mode === 'aquarium' || isBusyModalOrSeq();
  tutorialGuide.setSuppressed(hideOverlayWidgets || fishingActive);
  touchControls.setSuppressed(hideOverlayWidgets);

  if (cameraDirector.state.mode === 'aquarium' || isBusyModalOrSeq()) {
    interactPromptEl?.classList.add('hidden');
  } else {
    interactionSystem.update(
      actorPosTmp,
      { mode: gameState.data.playerMode, insideBuildingId: gameState.data.insideBuildingId },
      camera,
      interactPromptEl,
      interactKeyEl,
      interactTextEl
    );
  }
  touchControls.syncContext();
  islandMinimap.update();

  if (fishingSystem.state.phase === 'bite' && biteAlertEl) {
    const pt = fishingSystem.getBobberScreenPos(camera);
    if (pt) {
      biteAlertEl.style.left = `${clamp(pt.x, 120, window.innerWidth - 120).toFixed(1)}px`;
      biteAlertEl.style.top = `${clamp(pt.y, 88, window.innerHeight - 130).toFixed(1)}px`;
    }
  }

  // 6. Render Optimized Underwater-Only Refraction Pass + Direct Hardware MSAA Final Frame (Crisp 60fps!)
  water.update(elapsed, camera, boat.state);
  water.renderRefractionPass(renderer, scene, camera, refractionHiddenObjects);
  renderer.render(scene, camera);

  // Live 2Hz FPS telemetry (only updates DOM when Settings drawer is open -> 0 gameplay overhead)
  fpsAccumTime += dt;
  fpsFrameCount += 1;
  if (fpsAccumTime >= 0.5) {
    liveFps = Math.max(1, Math.round(fpsFrameCount / fpsAccumTime));
    fpsAccumTime = 0;
    fpsFrameCount = 0;
    if (tweakPanel && !tweakPanel.classList.contains('hidden')) {
      syncRenderStatsUI();
    }
  }
}

// Read-only / QA diagnostic bridge for YOIsland v4.2 integration checks
window.__YOISLAND__ = {
  version: '4.2-beta',
  setResolution: (key) => applyRenderResolution(key, false),
  setQuality: (key) => {
    applyQualityPreset(key, false);
    return activeQualityKey;
  },
  getRenderBufferInfo: () => {
    const sz = new THREE.Vector2();
    renderer.getDrawingBufferSize(sz);
    return {
      width: sz.x,
      height: sz.y,
      preset: activeResolutionKey,
      quality: activeQualityKey,
      shadowSize: atmosphere.sunLight?.shadow?.mapSize?.x || 0,
      hasEnvironment: Boolean(scene.environment),
      envIntensity: Number((scene.environmentIntensity ?? 0).toFixed(3)),
      liveFps,
      fullscreen: Boolean(document.fullscreenElement),
    };
  },
  refreshAnisotropy: () => applyMaxAnisotropyToScene(scene, Math.min(8, renderer.capabilities.getMaxAnisotropy?.() || 8)),
  getChunkStats: () => chunkManager.getStats(),
  getSimStats: () => simScheduler.getStats(),
  getRenderStats: () => buildModeRenderer.getRenderStats(),
  getCoreResources: () => coreResources.getCounts(),
  getTownTreesCount: () => town.trees?.total || 0,
  getHandToolVisual: () => ({
    activeTool: gameState.getActiveTool(),
    avatarTool: playerAvatar.activeHandToolId,
    visible: playerAvatar.isHandToolVisible,
  }),
  swingActiveTool: () => triggerOutdoorToolSwing(),
  toggleDive: () => toggleUnderwaterDive(),
  isDiving: () => underwaterDive.isActive(),
  toggleTowBarge: () => toggleTowBarge(),
  getTowBargeInfo: () => towBarge.getInfo(),
  setWeatherPreview: (key) => {
    if (!WEATHER_PRESETS[key]) return false;
    atmosphere.applyPreset(key);
    syncWeatherUI(key);
    return true;
  },
  getLightPoolStats: () => lightPool.getStats(),
  getRendererInfo: () => ({
    drawCalls: renderer.info.render.calls,
    triangles: renderer.info.render.triangles,
    programs: renderer.info.programs?.length || 0,
  }),
  getActiveOuterDocks: () => chunkManager.getActiveOuterDocks(),
  getMiddleRingLayout: () => chunkManager.layout.islands.map((i) => ({ id: i.id, nameZh: i.nameZh, x: i.x, z: i.z })),
  whenChunksIdle: () => chunkManager.whenIdle(),
  getPlayerPos: () => ({
    mode: gameState.data.playerMode,
    walker: { x: playerController.walkerState.pos.x, y: playerController.walkerState.pos.y, z: playerController.walkerState.pos.z },
    boat: { x: boat.state.pos.x, z: boat.state.pos.z },
  }),
  getShipInfo: () => boat.getModularShipInfo(),
  getShipCargo: () => gameState.getShipCargoSummary(boat.getModularShipInfo().stats?.cargoCapacity || 12),
  getShipyardTier: () => gameState.getShipyardTier(),
  getMaterials: () => gameState.getSandboxMaterials(),
  getCameraMode: () => cameraDirector.state.mode,
  getEnvironment: () => latestEnvSnapshot,
  getWorldSeed: () => gameState.getWorldSeed(),
  getDiscoveredIslands: () => gameState.getDiscoveredIslands(),
  getWaterCollidersSample: () => allWaterColliders.slice(0, 5).map((c) => ({ x: c.x, z: c.z, wx: c._worldX, wz: c._worldZ, r: c.radius })),
  isWalkableLocal: (lx, lz) => isWorldWalkableLocal(lx, lz),
  openBuildMode: () => toggleBuildMode(),
  openShipyard: () => toggleShipyard(),
  openCrafting: (st) => toggleCraftingModal(st || 'workbench'),
  getActiveInteractable: () => interactionSystem.getActive()?.id || null,
  getNearbyResources: (r = 12) => {
    const pos = gameState.data.playerMode === 'walking' ? playerController.walkerState.pos : boat.state.pos;
    const w = floatingOrigin.toWorld(pos.x, pos.z);
    return findNearbyGatherableResources(w.x, w.z, r);
  },
  teleportWalkerWorld: (wx, wz) => {
    chunkManager.update(wx, wz, gameState.data.day);
    const loc = floatingOrigin.toLocal(wx, wz);
    playerController.teleportWalkerTo(loc.x, loc.z, Math.PI);
    return { wx, wz, local: loc, origin: floatingOrigin.getOffset() };
  },
  teleportBoatWorld: (wx, wz) => {
    chunkManager.update(wx, wz, gameState.data.day);
    const loc = floatingOrigin.toLocal(wx, wz);
    playerController.teleportBoatTo(loc.x, loc.z, 0);
    return { wx, wz, local: loc, origin: floatingOrigin.getOffset() };
  },
  triggerPrimaryInteract: () =>
    interactionSystem.trigger({ mode: gameState.data.playerMode, insideBuildingId: gameState.data.insideBuildingId }),
};

if (import.meta.env.DEV) {
  cinemaState = {
    active: false,
    manualStep: false,
    elapsed: 0,
    pos: new THREE.Vector3(),
    target: new THREE.Vector3(),
    fov: 38,
  };
  window.__CINEMA__ = {
    enable(manualStep = true) {
      cinemaState.active = true;
      cinemaState.manualStep = Boolean(manualStep);
      cinemaState.elapsed = clock.elapsedTime;
      let st = document.getElementById('cinema-hide-ui-style');
      if (!st) {
        st = document.createElement('style');
        st.id = 'cinema-hide-ui-style';
        st.textContent =
          '#app > *:not(#scene-canvas), body > *:not(#app) { display: none !important; opacity: 0 !important; pointer-events: none !important; }';
        document.head.appendChild(st);
      }
      applyQualityPreset('high', false);
      // Warm showcase coral reef stage 3 so South Bay lagoon sparkles at peak richness!
      coralReef.setStage?.(3);
      environment.setRestorationStage?.(4);
    },
    setCamera(px, py, pz, tx, ty, tz, fov = 38) {
      cinemaState.pos.set(px, py, pz);
      cinemaState.target.set(tx, ty, tz);
      cinemaState.fov = fov;
    },
    setSeasonAndWeather(seasonId, weatherKey, nightGlowOverride = null) {
      if (gameState.data.world) gameState.data.world.visualSeasonOverride = seasonId;
      syncSeasonVisuals(true);
      atmosphere.applyPreset(weatherKey);
      if (nightGlowOverride !== null) {
        atmosphere.state.nightGlow = nightGlowOverride;
      }
    },
    step(dt = 1 / 30) {
      cinemaState.elapsed += dt;
      renderFrame(dt, cinemaState.elapsed);
    },
    stepAndFlush(dt = 1 / 30) {
      return new Promise((resolve) => {
        requestAnimationFrame(() => {
          cinemaState.elapsed += dt;
          renderFrame(dt, cinemaState.elapsed);
          requestAnimationFrame(() => resolve(true));
        });
      });
    },
  };
}

function animate() {
  requestAnimationFrame(animate);
  if (import.meta.env.DEV && cinemaState?.manualStep) return;
  const dt = Math.min(clock.getDelta(), 0.05);
  renderFrame(dt, clock.elapsedTime);
}

animate();
