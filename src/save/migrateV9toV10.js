/**
 * Pure, Idempotent, Lossless Schema v9 -> v10 Save Migration for YOIsland (YourOwnIsland).
 *
 * Zero DOM / Three.js dependencies so it runs identically in browsers, Web Workers, and Node tests.
 * - Preserves 100% of legacy Stillwater Lagoon (v1..v9) player data:
 *   coins, echoPoints, fishDex, inventory, stacks, equipment, npcs / npcFriendship,
 *   home (sunroom, furniture, greenhousePots), aquariumFish, cooking, festivals,
 *   economy, lagoon, reefs, requests, plazaDecor, stats, clock, settings, and custom islandName.
 * - Upgrades unset / legacy-default island names to 'YOIsland · 静水湾' while keeping custom names intact.
 * - Converts the legacy 12 fixed South Bay farm plots into v10 `sandbox.initialTilledPlots`
 *   at their real South Bay world coordinates (1m build grid, zero overlap, zero crop/growth loss).
 * - Initializes `world` (seed, chunkSize = 128, discoveredIslands = ['stillwater_bay']),
 *   `ships` (0.5m starter raft activeBlueprint, blueprints = []),
 *   and `sandbox` (1m grid, S1/S2 unlockedParts, starter materials pouch on migration).
 * - Guaranteed 100% pure (never mutates input) and 100% idempotent:
 *   deepStrictEqual(migrateSaveV9ToV10(migrateSaveV9ToV10(s)), migrateSaveV9ToV10(s)).
 */

import { STARTER_RAFT_BLUEPRINT as CANONICAL_STARTER_RAFT_BLUEPRINT } from '../ships/shipModules.js';

export const SCHEMA_VERSION_V10 = 10;
export const CHUNK_SIZE = 128;
export const ISLAND_GRID_METERS = 1;
export const SHIPYARD_GRID_METERS = 0.5;

export const DEFAULT_YOISLAND_NAME = 'YOIsland · 静水湾';
export const MAX_ISLAND_NAME_LEN = 16;
export const LEGACY_DEFAULT_ISLAND_NAMES = Object.freeze(['静水泻湖']);
export const STARTER_VILLAGE_ID = 'stillwater_bay';
export const DEFAULT_WORLD_SEED = 20260401;

const VALID_SEASON_OVERRIDES = new Set(['auto', 'spring', 'summer', 'autumn', 'winter']);

/**
 * Authoritative South Bay raised garden anchor matching `FARM_PLOT_SPEC` in `src/world/layout.js`
 * (`x: -2.2, z: -24.0`, flat South Bay village terrace `Y = +1.14m` -> integer grid layer `wy = 1`).
 * Mapped onto 12 strictly distinct 1m cells: wx in [-4..-1], wz in [-25..-23], wy = 1
 * (completely clear of Player Home at x=+3.2 and Artisan Workshop at x=-8.4).
 */
export const SOUTH_BAY_FARM_ANCHOR = Object.freeze({
  centerX: -2.2,
  centerZ: -24.0,
  terraceY: 1.14,
  baseX: -4,
  baseY: 1,
  baseZ: -25,
  cols: 4,
  rows: 3,
});

const LEGACY_CROP_GROW_DAYS = Object.freeze({
  wheat: 1,
  radish: 2,
  tomato: 2,
  moonberry: 3,
});

export const S1_STARTER_TOOLS = Object.freeze([
  'axe',
  'pickaxe',
  'hoe',
  'bucket',
  'fishing_rod',
]);

/**
 * S1 free-build basics + S2 (M2) water/chute/chest contraption parts from GDD Section 6.
 */
export const S1_S2_UNLOCKED_PARTS = Object.freeze([
  'tilled_soil',
  'wood_pier_tile',
  'stone_foundation',
  'bamboo_channel',
  'wood_sluice',
  'hand_pump',
  'wood_chute',
  'collect_chest',
]);

/**
 * Cozy starter pouch granted ONCE when migrating a legacy (< v10) save into YOIsland v4.0.
 * Material IDs match `src/sandbox/partRegistry.js` (`MATERIALS`) 1:1.
 */
export const MIGRATION_STARTER_MATERIALS = Object.freeze({
  wood_log: 12,
  wood_plank: 16,
  bamboo: 16,
  stone: 12,
  seed_flax: 4,
  seed_wheat: 4,
});

/**
 * Re-exported canonical S1 Starter Raft blueprint on the 0.5m Lv1 (4x8) shipyard grid
 * (`src/ships/shipModules.js`): 3x3 lashed raft_plank base + centered oar_seat.
 */
export const STARTER_RAFT_BLUEPRINT = CANONICAL_STARTER_RAFT_BLUEPRINT;

function deepClone(value) {
  if (value === null || typeof value !== 'object') return value;
  if (typeof structuredClone === 'function') {
    try {
      return structuredClone(value);
    } catch {
      // Fallback for non-cloneable edge objects
    }
  }
  if (Array.isArray(value)) return value.map((item) => deepClone(item));
  const out = {};
  for (const [k, v] of Object.entries(value)) {
    if (typeof v !== 'function' && v !== undefined) {
      out[k] = deepClone(v);
    }
  }
  return out;
}

/**
 * Centered 128m chunk coordinate helper aligning with the 3x3 Stillwater Bay core
 * (`cx, cz in {-1, 0, 1}` spanning `[-192, +192)` = `384m x 384m` around origin).
 */
export function worldToChunkCoords(wx, wz, chunkSize = CHUNK_SIZE) {
  const half = chunkSize / 2;
  return {
    cx: Math.floor((wx + half) / chunkSize),
    cz: Math.floor((wz + half) / chunkSize),
  };
}

/**
 * Maps legacy 12-plot South Bay garden index (0..11, 3 rows x 4 cols) to its exact,
 * non-overlapping 1m world grid coordinate `(wx, wy, wz)` and core chunk `(chunkX, chunkZ)`.
 */
export function getLegacyFarmPlotWorldCoord(index) {
  const safeIdx = Math.max(0, Math.trunc(Number(index) || 0));
  const col = safeIdx % SOUTH_BAY_FARM_ANCHOR.cols;
  const row = Math.floor(safeIdx / SOUTH_BAY_FARM_ANCHOR.cols);
  const wx = SOUTH_BAY_FARM_ANCHOR.baseX + col;
  const wy = SOUTH_BAY_FARM_ANCHOR.baseY;
  const wz = SOUTH_BAY_FARM_ANCHOR.baseZ + row;
  const { cx: chunkX, cz: chunkZ } = worldToChunkCoords(wx, wz);
  return { wx, wy, wz, chunkX, chunkZ };
}

function sanitizeName(raw) {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/[<>&"'`\r\n\t]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_ISLAND_NAME_LEN);
}

function resolveIslandName(rawName, isAlreadyV10) {
  const cleaned = sanitizeName(rawName);
  if (!cleaned) return DEFAULT_YOISLAND_NAME;
  if (!isAlreadyV10 && LEGACY_DEFAULT_ISLAND_NAMES.includes(cleaned)) {
    return DEFAULT_YOISLAND_NAME;
  }
  return cleaned;
}

function resolveWorldSeed(rawSave) {
  const topSeed = Number(rawSave.worldSeed);
  if (Number.isFinite(topSeed)) return Math.trunc(topSeed);
  const nestedSeed = Number(rawSave.world?.seed);
  if (Number.isFinite(nestedSeed)) return Math.trunc(nestedSeed);
  return DEFAULT_WORLD_SEED;
}

function normalizeTilledPlotRecord(entry, fallbackIndex = 0) {
  const legacyIndex = Number.isInteger(entry.legacyIndex)
    ? entry.legacyIndex
    : Number.isInteger(entry.index)
      ? entry.index
      : fallbackIndex;

  const hasCoords =
    Number.isFinite(Number(entry.wx)) &&
    Number.isFinite(Number(entry.wy)) &&
    Number.isFinite(Number(entry.wz));
  const coords = hasCoords
    ? {
        wx: Math.trunc(Number(entry.wx)),
        wy: Math.trunc(Number(entry.wy)),
        wz: Math.trunc(Number(entry.wz)),
      }
    : getLegacyFarmPlotWorldCoord(legacyIndex);

  const { cx: chunkX, cz: chunkZ } = worldToChunkCoords(coords.wx, coords.wz);
  const cropId = typeof entry.cropId === 'string' && entry.cropId.trim() ? entry.cropId.trim() : null;
  const isWatered = entry.soilState === 'watered' || entry.watered === true;
  const soilState = isWatered ? 'watered' : 'tilled';
  const growthDays = cropId ? Math.max(0, Number(entry.growthDays) || 0) : 0;

  const rawStage = Number(entry.growthStage);
  const reqDays = cropId ? LEGACY_CROP_GROW_DAYS[cropId] || 1 : 0;
  let growthStage = 0;
  if (cropId) {
    if (Number.isFinite(rawStage) && rawStage > 0) {
      growthStage = Math.min(3, Math.max(1, Math.trunc(rawStage)));
    } else if (growthDays >= reqDays) {
      growthStage = 3;
    } else if (growthDays > 0 && reqDays >= 2) {
      growthStage = 2;
    } else {
      growthStage = 1;
    }
  }

  const ripe = cropId
    ? entry.ripe === true ||
      (Number.isFinite(rawStage) && rawStage > 0 ? growthStage >= 3 : growthDays >= reqDays)
    : false;

  return {
    legacyIndex,
    wx: coords.wx,
    wy: coords.wy,
    wz: coords.wz,
    chunkX,
    chunkZ,
    soilState,
    watered: soilState === 'watered',
    cropId,
    growthDays,
    growthStage,
    plantedDay:
      entry.plantedDay !== null && entry.plantedDay !== undefined && Number.isFinite(Number(entry.plantedDay))
        ? Math.trunc(Number(entry.plantedDay))
        : null,
    lastWateredDay:
      entry.lastWateredDay !== null &&
      entry.lastWateredDay !== undefined &&
      Number.isFinite(Number(entry.lastWateredDay))
        ? Math.trunc(Number(entry.lastWateredDay))
        : null,
    fertilized: Boolean(entry.fertilized),
    ripe,
  };
}

function convertLegacyFarmPlots(rawSave) {
  const sourcePlots = Array.isArray(rawSave.farmPlots)
    ? rawSave.farmPlots
    : Array.isArray(rawSave.farm?.plots)
      ? rawSave.farm.plots
      : [];

  const converted = [];
  const usedCoordKeys = new Set();

  for (let i = 0; i < sourcePlots.length; i++) {
    const plot = sourcePlots[i];
    if (!plot || typeof plot !== 'object') continue;

    const hasCrop = typeof plot.cropId === 'string' && plot.cropId.trim().length > 0;
    const isTilledOrWatered =
      plot.soilState === 'tilled' || plot.soilState === 'watered' || plot.watered === true;
    if (!hasCrop && !isTilledOrWatered) continue;

    let slotIdx = Number.isInteger(plot.index) && plot.index >= 0 ? plot.index : i;
    let coords = getLegacyFarmPlotWorldCoord(slotIdx);
    let coordKey = `${coords.wx},${coords.wy},${coords.wz}`;
    if (usedCoordKeys.has(coordKey)) {
      slotIdx = i;
      coords = getLegacyFarmPlotWorldCoord(slotIdx);
      coordKey = `${coords.wx},${coords.wy},${coords.wz}`;
      while (usedCoordKeys.has(coordKey)) {
        slotIdx += 1;
        coords = getLegacyFarmPlotWorldCoord(slotIdx);
        coordKey = `${coords.wx},${coords.wy},${coords.wz}`;
      }
    }
    usedCoordKeys.add(coordKey);

    converted.push(
      normalizeTilledPlotRecord(
        {
          ...plot,
          legacyIndex: Number.isInteger(plot.index) ? plot.index : i,
          wx: coords.wx,
          wy: coords.wy,
          wz: coords.wz,
        },
        i
      )
    );
  }

  return converted;
}

function dedupeStringArray(list, fallbackList) {
  const src = Array.isArray(list) ? list : fallbackList;
  const out = [];
  const seen = new Set();
  for (const item of src) {
    if (typeof item !== 'string' || !item) continue;
    if (seen.has(item)) continue;
    seen.add(item);
    out.push(item);
  }
  return out;
}

function normalizeMaterials(rawMaterials, isAlreadyV10) {
  const hasRawObj = Boolean(rawMaterials && typeof rawMaterials === 'object' && !Array.isArray(rawMaterials));
  if (isAlreadyV10 && hasRawObj) {
    const out = {};
    for (const [matId, qty] of Object.entries(rawMaterials)) {
      const n = Number(qty);
      if (Number.isFinite(n) && n >= 0) out[matId] = Math.trunc(n);
    }
    return out;
  }

  const out = {};
  if (hasRawObj) {
    for (const [matId, qty] of Object.entries(rawMaterials)) {
      const n = Number(qty);
      if (Number.isFinite(n) && n >= 0) out[matId] = Math.trunc(n);
    }
  }
  // Grant starter wood/bamboo/stone pouch on v9 -> v10 migration for any missing basic material
  if (!isAlreadyV10) {
    for (const [matId, qty] of Object.entries(MIGRATION_STARTER_MATERIALS)) {
      if (!(matId in out)) {
        out[matId] = qty;
      }
    }
  }
  return out;
}

/**
 * Pure, idempotent, lossless Schema v9 -> v10 migration.
 * Never mutates `rawSave`. Safe on v1..v9 saves, already-v10 saves, and minimal/partial objects.
 */
export function migrateSaveV9ToV10(rawSave) {
  const src = rawSave && typeof rawSave === 'object' && !Array.isArray(rawSave) ? rawSave : {};
  const rawVersion = Number.isFinite(Number(src.version)) ? Math.trunc(Number(src.version)) : 0;
  const isAlreadyV10 = rawVersion >= SCHEMA_VERSION_V10;

  // Deep-clone preserves 100% of legacy fields verbatim (coins, echoPoints, fishDex, inventory,
  // stacks, equipment, npcs / npcFriendship, home, aquariumFish, cooking, festivals, economy, etc.)
  const next = deepClone(src);

  next.version = Math.max(SCHEMA_VERSION_V10, rawVersion);
  next.islandName = resolveIslandName(src.islandName, isAlreadyV10);

  // World slice (preserving legacy worldSeed & visualSeasonOverride while initializing v10 open sea)
  const resolvedSeed = resolveWorldSeed(src);
  next.worldSeed = resolvedSeed;

  const existingWorld =
    next.world && typeof next.world === 'object' && !Array.isArray(next.world) ? next.world : {};
  const seasonOverride = VALID_SEASON_OVERRIDES.has(existingWorld.visualSeasonOverride)
    ? existingWorld.visualSeasonOverride
    : 'auto';

  const existingDiscovered = Array.isArray(existingWorld.discoveredIslands)
    ? dedupeStringArray(existingWorld.discoveredIslands, [STARTER_VILLAGE_ID])
    : [];
  const discoveredIslands = existingDiscovered.includes(STARTER_VILLAGE_ID)
    ? existingDiscovered
    : [STARTER_VILLAGE_ID, ...existingDiscovered];

  next.world = {
    ...existingWorld,
    visualSeasonOverride: seasonOverride,
    seed: resolvedSeed,
    chunkSize: CHUNK_SIZE,
    starterVillage: existingWorld.starterVillage || STARTER_VILLAGE_ID,
    discoveredIslands,
  };

  // Ships slice (0.5m modular shipyard + balanced starter raft)
  const existingShips =
    next.ships && typeof next.ships === 'object' && !Array.isArray(next.ships) ? next.ships : {};
  const activeBlueprint =
    existingShips.activeBlueprint && typeof existingShips.activeBlueprint === 'object'
      ? deepClone(existingShips.activeBlueprint)
      : deepClone(STARTER_RAFT_BLUEPRINT);
  const blueprints = Array.isArray(existingShips.blueprints) ? deepClone(existingShips.blueprints) : [];
  const shipyardTier =
    Number.isFinite(Number(existingShips.shipyardTier)) && Number(existingShips.shipyardTier) >= 1
      ? Math.trunc(Number(existingShips.shipyardTier))
      : 1;

  next.ships = {
    ...existingShips,
    activeBlueprint,
    blueprints,
    shipyardTier,
  };

  // Sandbox slice (1m island build grid, lossless farm plot migration, S1/S2 unlocked parts & starter pouch)
  const existingSandbox =
    next.sandbox && typeof next.sandbox === 'object' && !Array.isArray(next.sandbox) ? next.sandbox : {};

  const initialTilledPlots =
    isAlreadyV10 && Array.isArray(existingSandbox.initialTilledPlots)
      ? existingSandbox.initialTilledPlots.map((p, idx) => normalizeTilledPlotRecord(p, idx))
      : convertLegacyFarmPlots(src);

  const unlockedParts = isAlreadyV10 && Array.isArray(existingSandbox.unlockedParts)
    ? dedupeStringArray(existingSandbox.unlockedParts, S1_S2_UNLOCKED_PARTS)
    : dedupeStringArray(
        [...(Array.isArray(existingSandbox.unlockedParts) ? existingSandbox.unlockedParts : []), ...S1_S2_UNLOCKED_PARTS],
        S1_S2_UNLOCKED_PARTS
      );

  const unlockedTools = isAlreadyV10 && Array.isArray(existingSandbox.unlockedTools)
    ? dedupeStringArray(existingSandbox.unlockedTools, S1_STARTER_TOOLS)
    : dedupeStringArray(
        [...(Array.isArray(existingSandbox.unlockedTools) ? existingSandbox.unlockedTools : []), ...S1_STARTER_TOOLS],
        S1_STARTER_TOOLS
      );

  const materials = normalizeMaterials(existingSandbox.materials, isAlreadyV10);

  next.sandbox = {
    ...existingSandbox,
    gridGranularity: ISLAND_GRID_METERS,
    initialTilledPlots,
    unlockedTools,
    unlockedParts,
    materials,
  };

  return next;
}
