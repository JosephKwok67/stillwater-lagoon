import { FARM_CROP_MAP } from '../data/farmCatalog.js';
import { getCropSeasonStatus } from '../systems/seasonSystem.js';
import {
  CHUNK_SIZE,
  HALF_CHUNK_SIZE,
  DIRECTIONS,
  getPartSpec,
  getPartRecipe,
  normalizeOrientation,
  rotateOrientation,
} from './partRegistry.js';

/**
 * YOIsland (YourOwnIsland) v4.0-alpha — Sparse 1m × 1m × 1m Island Build Grid (`src/sandbox/buildGrid.js`).
 *
 * Key Format (GDD §5.1): `"cx,cz|x,y,z"` where `cx = floor((wx + 64) / 128)`, `cz = floor((wz + 64) / 128)`
 * (centered 128m chunks aligned 1:1 with `FloatingOrigin.js` & `migrateV9toV10.js`),
 * `x, z ∈ [0, 127]` are chunk-local integer coordinates, and `y = floor(wy)`.
 * Each sparse cell holds at most one `ground` layer part (`tilled_soil`, `wood_pier_tile`,
 * `stone_foundation`, `shipyard_pad`) and one `body` layer part (any of the 9 M2 contraptions).
 */

const EXTRA_SANDBOX_CROPS = new Map([
  [
    'flax',
    {
      id: 'flax',
      nameZh: '海风亚麻',
      seedId: 'seed_flax',
      cropItemId: 'crop_flax',
      seedPrice: 18,
      sellPrice: 40,
      growDays: 2,
      yieldMin: 2,
      yieldMax: 3,
      accentHex: '#b8c978',
      leafHex: 0x8ea85a,
      fruitHex: 0xd9c79e,
    },
  ],
]);

export function getSandboxCropSpec(cropId) {
  return FARM_CROP_MAP.get(cropId) || EXTRA_SANDBOX_CROPS.get(cropId) || null;
}

/**
 * Centered 128m chunk coordinate conversion aligned 1:1 with `FloatingOrigin.js` & `migrateV9toV10.js`:
 *   - Chunk `(0, 0)` spans `wx, wz ∈ [-64, +63]`, so core 3×3 chunks `cx, cz ∈ {-1, 0, 1}`
 *     cover `[-192, +191] × [-192, +191]` (`384m × 384m`) centered on Stillwater Bay origin.
 *   - Local cell indices `lx, lz ∈ [0, 127]` give exact bijection with world `(gx, gy, gz)`.
 */
export function worldToGridCoord(wx, wy, wz) {
  const gx = Math.floor(Number(wx) || 0);
  const gy = Math.floor(Number(wy) || 0);
  const gz = Math.floor(Number(wz) || 0);
  const cx = Math.floor((gx + HALF_CHUNK_SIZE) / CHUNK_SIZE);
  const cz = Math.floor((gz + HALF_CHUNK_SIZE) / CHUNK_SIZE);
  const minX = cx * CHUNK_SIZE - HALF_CHUNK_SIZE;
  const minZ = cz * CHUNK_SIZE - HALF_CHUNK_SIZE;
  const lx = gx - minX;
  const lz = gz - minZ;
  return { gx, gy, gz, cx, cz, lx, ly: gy, lz, chunkKey: `${cx},${cz}` };
}

export function chunkKeyFromWorld(wx, wz) {
  const gx = Math.floor(Number(wx) || 0);
  const gz = Math.floor(Number(wz) || 0);
  const cx = Math.floor((gx + HALF_CHUNK_SIZE) / CHUNK_SIZE);
  const cz = Math.floor((gz + HALF_CHUNK_SIZE) / CHUNK_SIZE);
  return `${cx},${cz}`;
}

export function keyFromWorld(wx, wy, wz) {
  const { cx, cz, lx, ly, lz } = worldToGridCoord(wx, wy, wz);
  return `${cx},${cz}|${lx},${ly},${lz}`;
}

export function worldFromKey(key) {
  const pipeIdx = key.indexOf('|');
  if (pipeIdx < 0) throw new Error(`Invalid buildGrid cell key: ${key}`);
  const chunkPart = key.slice(0, pipeIdx);
  const localPart = key.slice(pipeIdx + 1);
  const [cxStr, czStr] = chunkPart.split(',');
  const [lxStr, lyStr, lzStr] = localPart.split(',');
  const cx = Number(cxStr);
  const cz = Number(czStr);
  const lx = Number(lxStr);
  const ly = Number(lyStr);
  const lz = Number(lzStr);
  return {
    key,
    chunkKey: `${cx},${cz}`,
    cx,
    cz,
    lx,
    ly,
    lz,
    wx: cx * CHUNK_SIZE - HALF_CHUNK_SIZE + lx,
    wy: ly,
    wz: cz * CHUNK_SIZE - HALF_CHUNK_SIZE + lz,
  };
}

function clonePlain(obj) {
  if (obj === null || typeof obj !== 'object') return obj;
  if (Array.isArray(obj)) return obj.map(clonePlain);
  const out = {};
  for (const [k, v] of Object.entries(obj)) {
    out[k] = clonePlain(v);
  }
  return out;
}

export function computeEffectiveGrowDays(crop, seasonId = 'spring') {
  if (!crop) return 1;
  const st = getCropSeasonStatus(crop.id, seasonId);
  return Math.max(1, crop.growDays + (st.growDaysDelta || 0));
}

export function computeCropStage(crop, growthDays = 0, seasonId = 'spring') {
  if (!crop) return 0;
  const reqDays = computeEffectiveGrowDays(crop, seasonId);
  if (growthDays >= reqDays) return 3;
  if (growthDays > 0 && reqDays >= 2) return 2;
  return 1;
}

export function createBuildGrid({ onCellChanged = null } = {}) {
  /** @type {Map<string, any>} */
  const cells = new Map();
  /** @type {Map<string, Set<string>>} */
  const chunkIndex = new Map();
  /** @type {Set<string>} */
  const dirtyChunks = new Set();
  /** @type {Set<Function>} */
  const listeners = new Set();
  if (typeof onCellChanged === 'function') {
    listeners.add(onCellChanged);
  }

  let version = 0;

  function emitChange(event) {
    version += 1;
    dirtyChunks.add(event.chunkKey);
    for (const fn of listeners) {
      fn(event);
    }
  }

  function addListener(fn) {
    if (typeof fn === 'function') listeners.add(fn);
    return () => listeners.delete(fn);
  }

  function ensureCell(wx, wy, wz) {
    const coord = worldToGridCoord(wx, wy, wz);
    const key = `${coord.chunkKey}|${coord.lx},${coord.ly},${coord.lz}`;
    let cell = cells.get(key);
    if (!cell) {
      cell = {
        key,
        chunkKey: coord.chunkKey,
        wx: coord.gx,
        wy: coord.gy,
        wz: coord.gz,
        cx: coord.cx,
        cz: coord.cz,
        lx: coord.lx,
        ly: coord.ly,
        lz: coord.lz,
        ground: null,
        body: null,
      };
      cells.set(key, cell);
      let set = chunkIndex.get(coord.chunkKey);
      if (!set) {
        set = new Set();
        chunkIndex.set(coord.chunkKey, set);
      }
      set.add(key);
    }
    return cell;
  }

  function cleanupCellIfEmpty(cell) {
    if (!cell || cell.ground || cell.body) return;
    cells.delete(cell.key);
    const set = chunkIndex.get(cell.chunkKey);
    if (set) {
      set.delete(cell.key);
      if (set.size === 0) chunkIndex.delete(cell.chunkKey);
    }
  }

  function getCell(wx, wy, wz) {
    return cells.get(keyFromWorld(wx, wy, wz)) || null;
  }

  function getCellByKey(key) {
    return cells.get(key) || null;
  }

  function getPart(wx, wy, wz, layer = null) {
    const cell = getCell(wx, wy, wz);
    if (!cell) return null;
    if (layer === 'ground') return cell.ground;
    if (layer === 'body') return cell.body;
    return cell.body || cell.ground || null;
  }

  function placePart(wx, wy, wz, partId, options = {}) {
    const spec = getPartSpec(partId);
    if (!spec) {
      return { ok: false, reason: 'unknown_part', partId };
    }
    const layer = spec.layer === 'ground' ? 'ground' : 'body';
    const orientation = spec.rotatable === false ? 0 : normalizeOrientation(options.orientation ?? 0);
    const cell = ensureCell(wx, wy, wz);

    if (cell[layer] && !options.replace) {
      return {
        ok: false,
        reason: 'cell_occupied',
        layer,
        key: cell.key,
        existing: cell[layer],
      };
    }

    const baseState = clonePlain(spec.defaultState || {});
    const mergedState = options.state ? { ...baseState, ...clonePlain(options.state) } : baseState;
    const part = {
      partId: spec.id,
      layer,
      orientation,
      state: mergedState,
      placedAt: options.placedAt ?? Date.now(),
    };

    const previous = cell[layer];
    cell[layer] = part;

    emitChange({
      type: 'place',
      key: cell.key,
      chunkKey: cell.chunkKey,
      wx: cell.wx,
      wy: cell.wy,
      wz: cell.wz,
      layer,
      part,
      previous,
    });

    return { ok: true, key: cell.key, chunkKey: cell.chunkKey, cell, part, layer };
  }

  function rotatePart(wx, wy, wz, steps = 1, layer = null) {
    const cell = getCell(wx, wy, wz);
    if (!cell) return { ok: false, reason: 'empty_cell' };
    const targetLayer = layer || (cell.body ? 'body' : 'ground');
    const part = cell[targetLayer];
    if (!part) return { ok: false, reason: 'empty_layer', layer: targetLayer };

    const spec = getPartSpec(part.partId);
    if (spec && spec.rotatable === false) {
      return { ok: false, reason: 'not_rotatable', partId: part.partId };
    }

    const prevOrientation = part.orientation;
    part.orientation = rotateOrientation(part.orientation, steps);

    emitChange({
      type: 'rotate',
      key: cell.key,
      chunkKey: cell.chunkKey,
      wx: cell.wx,
      wy: cell.wy,
      wz: cell.wz,
      layer: targetLayer,
      part,
      prevOrientation,
    });

    return { ok: true, key: cell.key, orientation: part.orientation, part, layer: targetLayer };
  }

  function removePart(wx, wy, wz, layer = null) {
    const cell = getCell(wx, wy, wz);
    if (!cell) return { ok: false, reason: 'empty_cell', refund: [] };
    const targetLayer = layer || (cell.body ? 'body' : 'ground');
    const removed = cell[targetLayer];
    if (!removed) return { ok: false, reason: 'empty_layer', layer: targetLayer, refund: [] };

    // 100% material refund per GDD §11.1 & M1 acceptance criteria
    const refund = getPartRecipe(removed.partId);
    const chestContents =
      removed.partId === 'collect_chest' && Array.isArray(removed.state?.slots)
        ? clonePlain(removed.state.slots)
        : [];

    cell[targetLayer] = null;
    cleanupCellIfEmpty(cell);

    emitChange({
      type: 'remove',
      key: cell.key,
      chunkKey: cell.chunkKey,
      wx: cell.wx,
      wy: cell.wy,
      wz: cell.wz,
      layer: targetLayer,
      removed,
    });

    return {
      ok: true,
      key: cell.key,
      chunkKey: cell.chunkKey,
      layer: targetLayer,
      removed,
      refund,
      chestContents,
    };
  }

  function updatePartState(wx, wy, wz, patch, layer = null) {
    const cell = getCell(wx, wy, wz);
    if (!cell) return { ok: false, reason: 'empty_cell' };
    const targetLayer = layer || (cell.body ? 'body' : 'ground');
    const part = cell[targetLayer];
    if (!part) return { ok: false, reason: 'empty_layer' };
    Object.assign(part.state, patch);
    emitChange({
      type: 'state',
      key: cell.key,
      chunkKey: cell.chunkKey,
      wx: cell.wx,
      wy: cell.wy,
      wz: cell.wz,
      layer: targetLayer,
      part,
    });
    return { ok: true, part };
  }

  function getNeighbors(wx, wy, wz, { includeVertical = false } = {}) {
    const gx = Math.floor(Number(wx) || 0);
    const gy = Math.floor(Number(wy) || 0);
    const gz = Math.floor(Number(wz) || 0);
    const out = [];
    for (const d of DIRECTIONS) {
      const nwx = gx + d.dx;
      const nwy = gy;
      const nwz = gz + d.dz;
      const key = keyFromWorld(nwx, nwy, nwz);
      const cell = cells.get(key) || null;
      out.push({
        dir: d.dir,
        name: d.name,
        dx: d.dx,
        dy: 0,
        dz: d.dz,
        wx: nwx,
        wy: nwy,
        wz: nwz,
        key,
        cell,
        part: cell ? cell.body || cell.ground || null : null,
      });
    }
    if (includeVertical) {
      for (const [name, dy] of [
        ['UP', 1],
        ['DOWN', -1],
      ]) {
        const nwy = gy + dy;
        const key = keyFromWorld(gx, nwy, gz);
        const cell = cells.get(key) || null;
        out.push({
          dir: dy > 0 ? 4 : 5,
          name,
          dx: 0,
          dy,
          dz: 0,
          wx: gx,
          wy: nwy,
          wz: gz,
          key,
          cell,
          part: cell ? cell.body || cell.ground || null : null,
        });
      }
    }
    return out;
  }

  // ---- Unlimited Free Farming Plots (M1) ----

  function tillSoil(wx, wy, wz) {
    const existing = getPart(wx, wy, wz, 'ground');
    if (existing) {
      if (existing.partId === 'tilled_soil') {
        return { ok: true, alreadyTilled: true, key: keyFromWorld(wx, wy, wz), plot: existing.state };
      }
      return { ok: false, reason: 'ground_blocked', existingPartId: existing.partId };
    }
    const res = placePart(wx, wy, wz, 'tilled_soil');
    if (!res.ok) return res;
    return { ok: true, alreadyTilled: false, key: res.key, plot: res.part.state, part: res.part };
  }

  function plantCrop(wx, wy, wz, cropId, { day = 1, seasonId = 'spring', weather = 'sunny' } = {}) {
    const ground = getPart(wx, wy, wz, 'ground');
    if (!ground || ground.partId !== 'tilled_soil') {
      return { ok: false, reason: 'not_tilled' };
    }
    if (ground.state.cropId) {
      return { ok: false, reason: 'already_planted', cropId: ground.state.cropId };
    }
    const crop = getSandboxCropSpec(cropId);
    if (!crop) {
      return { ok: false, reason: 'unknown_crop', cropId };
    }

    ground.state.cropId = crop.id;
    ground.state.growthDays = 0;
    ground.state.growthStage = 1;
    ground.state.plantedDay = day;
    ground.state.fertilized = false;
    if (weather === 'sunshower') {
      ground.state.soilState = 'watered';
      ground.state.lastWateredDay = day;
    }

    const cell = getCell(wx, wy, wz);
    emitChange({
      type: 'crop_plant',
      key: cell.key,
      chunkKey: cell.chunkKey,
      wx: cell.wx,
      wy: cell.wy,
      wz: cell.wz,
      layer: 'ground',
      part: ground,
    });

    return { ok: true, key: cell.key, crop, plot: ground.state, effectiveGrowDays: computeEffectiveGrowDays(crop, seasonId) };
  }

  function waterSoil(wx, wy, wz, { waterType = 'freshwater', day = 1 } = {}) {
    if (waterType !== 'freshwater') {
      return { ok: false, reason: 'seawater_cannot_water', waterType };
    }
    const ground = getPart(wx, wy, wz, 'ground');
    if (!ground || ground.partId !== 'tilled_soil') {
      return { ok: false, reason: 'not_tilled' };
    }
    const changed = ground.state.soilState !== 'watered';
    ground.state.soilState = 'watered';
    ground.state.lastWateredDay = day;

    if (changed) {
      const cell = getCell(wx, wy, wz);
      emitChange({
        type: 'soil_water',
        key: cell.key,
        chunkKey: cell.chunkKey,
        wx: cell.wx,
        wy: cell.wy,
        wz: cell.wz,
        layer: 'ground',
        part: ground,
      });
    }
    return { ok: true, changed, key: keyFromWorld(wx, wy, wz), plot: ground.state };
  }

  function isCropRipe(wx, wy, wz, { seasonId = 'spring' } = {}) {
    const ground = getPart(wx, wy, wz, 'ground');
    if (!ground || ground.partId !== 'tilled_soil' || !ground.state.cropId) return false;
    const crop = getSandboxCropSpec(ground.state.cropId);
    if (!crop) return false;
    const reqDays = computeEffectiveGrowDays(crop, seasonId);
    return (ground.state.growthDays || 0) >= reqDays;
  }

  function harvestCropAt(wx, wy, wz, { seasonId = 'spring', calendarWeather = 'sunny', deterministic = false } = {}) {
    const ground = getPart(wx, wy, wz, 'ground');
    if (!ground || ground.partId !== 'tilled_soil' || !ground.state.cropId) {
      return { ok: false, reason: 'no_crop' };
    }
    const crop = getSandboxCropSpec(ground.state.cropId);
    if (!crop) return { ok: false, reason: 'unknown_crop' };
    const reqDays = computeEffectiveGrowDays(crop, seasonId);
    if ((ground.state.growthDays || 0) < reqDays) {
      return { ok: false, reason: 'not_ripe', daysLeft: reqDays - (ground.state.growthDays || 0) };
    }

    const baseYield = deterministic
      ? crop.yieldMin
      : crop.yieldMin + Math.floor(Math.random() * (crop.yieldMax - crop.yieldMin + 1));
    const fertBonus = ground.state.fertilized ? 1 : 0;
    const st = getCropSeasonStatus(crop.id, seasonId, calendarWeather);
    const totalYield = Math.max(1, baseYield + fertBonus + (st.harvestBonus || 0) + (st.weatherBonus || 0));

    ground.state.cropId = null;
    ground.state.growthDays = 0;
    ground.state.growthStage = 0;
    ground.state.plantedDay = null;
    ground.state.fertilized = false;
    ground.state.soilState = 'tilled';

    const cell = getCell(wx, wy, wz);
    emitChange({
      type: 'crop_harvest',
      key: cell.key,
      chunkKey: cell.chunkKey,
      wx: cell.wx,
      wy: cell.wy,
      wz: cell.wz,
      layer: 'ground',
      part: ground,
    });

    return {
      ok: true,
      key: cell.key,
      cropId: crop.id,
      cropItemId: crop.cropItemId,
      nameZh: crop.nameZh,
      qty: totalYield,
    };
  }

  function advanceCropDay({ day = 1, seasonId = 'spring', calendarWeather = 'sunny' } = {}) {
    let totalPlots = 0;
    let grewCount = 0;
    let newlyRipe = 0;
    let autoWateredCount = 0;

    for (const cell of cells.values()) {
      const ground = cell.ground;
      if (!ground || ground.partId !== 'tilled_soil') continue;
      totalPlots += 1;
      const plot = ground.state;
      const crop = plot.cropId ? getSandboxCropSpec(plot.cropId) : null;

      if (crop) {
        const reqDays = computeEffectiveGrowDays(crop, seasonId);
        const wasRipe = (plot.growthDays || 0) >= reqDays;
        if (plot.soilState === 'watered' && !wasRipe) {
          const step = plot.fertilized ? 2 : 1;
          plot.growthDays = Math.min(reqDays, (plot.growthDays || 0) + step);
          plot.growthStage = computeCropStage(crop, plot.growthDays, seasonId);
          grewCount += 1;
          if (plot.growthDays >= reqDays) newlyRipe += 1;
        } else {
          plot.growthStage = computeCropStage(crop, plot.growthDays || 0, seasonId);
        }

        // Morning sun dries yesterday's manual/irrigated moisture back to tilled
        if (plot.soilState === 'watered') {
          plot.soilState = 'tilled';
        }

        // Weather auto-hydration (zero-wither cozy guarantee)
        if ((plot.growthDays || 0) < reqDays) {
          const st = getCropSeasonStatus(crop.id, seasonId, calendarWeather);
          if (st.rainAutoWater || st.snowAutoMoist) {
            plot.soilState = 'watered';
            plot.lastWateredDay = day;
            autoWateredCount += 1;
          }
        }
      } else if (plot.soilState === 'watered') {
        plot.soilState = 'tilled';
      }
      dirtyChunks.add(cell.chunkKey);
    }

    version += 1;
    return { totalPlots, grewCount, newlyRipe, autoWateredCount };
  }

  function getTilledPlots() {
    const out = [];
    for (const cell of cells.values()) {
      if (cell.ground && cell.ground.partId === 'tilled_soil') {
        out.push({
          key: cell.key,
          wx: cell.wx,
          wy: cell.wy,
          wz: cell.wz,
          plot: cell.ground.state,
        });
      }
    }
    return out;
  }

  function getCellsInChunk(cx, cz) {
    const chunkKey = `${Math.trunc(cx)},${Math.trunc(cz)}`;
    const keys = chunkIndex.get(chunkKey);
    if (!keys) return [];
    const out = [];
    for (const k of keys) {
      const c = cells.get(k);
      if (c) out.push(c);
    }
    return out;
  }

  function getCellsByPartId(partId) {
    const out = [];
    for (const cell of cells.values()) {
      if (cell.body && cell.body.partId === partId) {
        out.push({ cell, part: cell.body, layer: 'body' });
      }
      if (cell.ground && cell.ground.partId === partId) {
        out.push({ cell, part: cell.ground, layer: 'ground' });
      }
    }
    return out;
  }

  // ---- Chunk Diff Serialization (IndexedDB-ready) ----

  function serializeChunkDiff(cx, cz) {
    const cxi = Math.trunc(cx);
    const czi = Math.trunc(cz);
    const chunkKey = `${cxi},${czi}`;
    const list = getCellsInChunk(cxi, czi);
    return {
      version: 1,
      chunkKey,
      cx: cxi,
      cz: czi,
      cells: list.map((cell) => ({
        lx: cell.lx,
        wy: cell.wy,
        lz: cell.lz,
        ground: cell.ground ? clonePlain(cell.ground) : null,
        body: cell.body ? clonePlain(cell.body) : null,
      })),
    };
  }

  function loadChunkDiff(cx, cz, diff) {
    const cxi = Math.trunc(cx);
    const czi = Math.trunc(cz);
    const chunkKey = `${cxi},${czi}`;

    // Clear existing cells in this chunk
    const existingKeys = chunkIndex.get(chunkKey);
    if (existingKeys) {
      for (const k of existingKeys) {
        cells.delete(k);
      }
      chunkIndex.delete(chunkKey);
    }

    if (!diff || !Array.isArray(diff.cells)) {
      version += 1;
      return { ok: true, loadedCount: 0, chunkKey };
    }

    let loadedCount = 0;
    for (const entry of diff.cells) {
      const wx = cxi * CHUNK_SIZE - HALF_CHUNK_SIZE + Number(entry.lx || 0);
      const wy = Math.trunc(Number(entry.wy || 0));
      const wz = czi * CHUNK_SIZE - HALF_CHUNK_SIZE + Number(entry.lz || 0);
      const cell = ensureCell(wx, wy, wz);
      if (entry.ground && getPartSpec(entry.ground.partId)) {
        cell.ground = clonePlain(entry.ground);
      }
      if (entry.body && getPartSpec(entry.body.partId)) {
        cell.body = clonePlain(entry.body);
      }
      if (cell.ground || cell.body) {
        loadedCount += 1;
        emitChange({
          type: 'load',
          key: cell.key,
          chunkKey: cell.chunkKey,
          wx: cell.wx,
          wy: cell.wy,
          wz: cell.wz,
          layer: cell.body ? 'body' : 'ground',
          part: cell.body || cell.ground,
        });
      } else {
        cleanupCellIfEmpty(cell);
      }
    }

    dirtyChunks.delete(chunkKey);
    return { ok: true, loadedCount, chunkKey };
  }

  function serializeAllChunks() {
    const out = {};
    for (const chunkKey of chunkIndex.keys()) {
      const [cxStr, czStr] = chunkKey.split(',');
      out[chunkKey] = serializeChunkDiff(Number(cxStr), Number(czStr));
    }
    return out;
  }

  function loadAllChunks(diffRecord = {}) {
    cells.clear();
    chunkIndex.clear();
    dirtyChunks.clear();
    let total = 0;
    for (const diff of Object.values(diffRecord || {})) {
      if (!diff) continue;
      const res = loadChunkDiff(diff.cx, diff.cz, diff);
      total += res.loadedCount;
    }
    return { ok: true, loadedCount: total };
  }

  const WALKABLE_GROUND_PARTS = new Set(['wood_pier_tile', 'stone_foundation', 'shipyard_pad', 'tilled_soil']);
  const INTERACTIVE_BODY_PARTS = new Set(['collect_chest', 'wood_sluice', 'hand_pump', 'wind_pump']);

  /**
   * Returns walkable deck elevation (top surface Y) if player built a pier/foundation/pad at world (wx, wz).
   */
  function getWalkableDeckElevationAt(wx, wz) {
    const gx = Math.floor(Number(wx) || 0);
    const gz = Math.floor(Number(wz) || 0);
    let bestY = null;
    for (let gy = 0; gy <= 6; gy++) {
      const cell = getCell(gx, gy, gz);
      if (!cell?.ground) continue;
      const pid = cell.ground.partId;
      if (!WALKABLE_GROUND_PARTS.has(pid)) continue;
      if (pid === 'tilled_soil') continue; // tilled soil uses underlying terrain height
      const topY =
        pid === 'wood_pier_tile'
          ? Math.max(0.46, gy + 0.44)
          : pid === 'shipyard_pad'
            ? Math.max(0.42, gy + 0.36)
            : gy + 0.32;
      if (bestY === null || topY > bestY) bestY = topY;
    }
    return bestY;
  }

  /**
   * Finds nearest interactive contraption / chest / sluice / pump / shipyard / tilled_soil within radius.
   */
  function findNearestInteractiveCell(wx, wz, radius = 2.8) {
    const cx0 = Number(wx) || 0;
    const cz0 = Number(wz) || 0;
    const r = Math.max(0.5, Number(radius) || 2.8);
    const minX = Math.floor(cx0 - r);
    const maxX = Math.ceil(cx0 + r);
    const minZ = Math.floor(cz0 - r);
    const maxZ = Math.ceil(cz0 + r);
    let best = null;
    let bestScore = Infinity;

    for (let gx = minX; gx <= maxX; gx++) {
      for (let gz = minZ; gz <= maxZ; gz++) {
        const dist = Math.hypot(gx + 0.5 - cx0, gz + 0.5 - cz0);
        if (dist > r) continue;
        for (let gy = 0; gy <= 6; gy++) {
          const cell = getCell(gx, gy, gz);
          if (!cell) continue;
          if (cell.body && INTERACTIVE_BODY_PARTS.has(cell.body.partId)) {
            const score = dist; // Body contraptions take priority over ground
            if (score < bestScore) {
              bestScore = score;
              best = { cell, layer: 'body', part: cell.body, dist };
            }
          } else if (cell.ground && (cell.ground.partId === 'shipyard_pad' || cell.ground.partId === 'tilled_soil')) {
            const score = dist + (cell.ground.partId === 'tilled_soil' ? 0.45 : 0.15);
            if (score < bestScore) {
              bestScore = score;
              best = { cell, layer: 'ground', part: cell.ground, dist };
            }
          }
        }
      }
    }
    return best;
  }

  return {
    CHUNK_SIZE,
    keyFromWorld,
    worldFromKey,
    chunkKeyFromWorld,
    worldToGridCoord,
    cells,
    chunkIndex,
    addListener,
    getVersion: () => version,
    getSize: () => cells.size,
    getDirtyChunks: () => Array.from(dirtyChunks),
    clearDirtyChunks: () => dirtyChunks.clear(),
    getCell,
    getCellByKey,
    getPart,
    placePart,
    rotatePart,
    removePart,
    updatePartState,
    getNeighbors,
    tillSoil,
    plantCrop,
    waterSoil,
    isCropRipe,
    harvestCropAt,
    advanceCropDay,
    getTilledPlots,
    getCellsInChunk,
    getCellsByPartId,
    getWalkableDeckElevationAt,
    findNearestInteractiveCell,
    serializeChunkDiff,
    loadChunkDiff,
    serializeAllChunks,
    loadAllChunks,
  };
}
