import { getDirVector, oppositeOrientation } from '../sandbox/partRegistry.js';
import { keyFromWorld, worldToGridCoord } from '../sandbox/buildGrid.js';

/**
 * YOIsland (YourOwnIsland) v4.0-alpha — M2 Cellular & Directional Water Simulation (`src/sim/waterSim.js`).
 *
 * Implements GDD §5.3 R1, §6 #1–#3 & #8, and §7.1:
 *   - 0–8 water levels, capped at <= 4000 active water cells with dirty-queue scheduling.
 *   - Directional ZERO-DECAY flow along `bamboo_channel` (horizontal or downward only; upward requires pump).
 *   - Manual `wood_sluice` open/close gating (blocks flow when closed; releases strong flush flow when open).
 *   - `hand_pump` (30s active level 8 source, up to +2 lift) and `wind_pump` (powered level 8 source, up to +4 lift).
 *   - Freshwater auto-waters adjacent `tilled_soil` (SEAWATER NEVER waters crops!).
 *   - Minecraft-style strong-flow flushing: open freshwater `level >= 6` crossing ripe `tilled_soil`
 *     pops the ripe crop into a floating item entity via `onCropFlushed`!
 */

export const MAX_WATER_LEVEL = 8;
export const MAX_ACTIVE_WATER_CELLS = 4000;
export const STRONG_FLUSH_MIN_LEVEL = 6;

const HORIZONTAL_4 = Object.freeze([
  { dir: 0, dx: 0, dz: -1 },
  { dir: 1, dx: 1, dz: 0 },
  { dir: 2, dx: 0, dz: 1 },
  { dir: 3, dx: -1, dz: 0 },
]);

function clampInt(val, min, max) {
  return Math.max(min, Math.min(max, Math.trunc(Number(val) || 0)));
}

export function createWaterSim({ buildGrid, powerNet = null, onCropFlushed = null } = {}) {
  if (!buildGrid) throw new Error('createWaterSim requires buildGrid');

  /** @type {Map<string, { key: string, wx: number, wy: number, wz: number, cx: number, cz: number, waterType: string, level: number, outputDir: number|null }>} */
  const naturalSources = new Map();
  /** @type {Map<string, { key: string, wx: number, wy: number, wz: number, cx: number, cz: number, level: number, waterType: string, flowDir: number|null, inChannel: boolean, fromSluice: boolean, isSource: boolean }>} */
  const waterCells = new Map();
  /** @type {Set<string>} */
  const dirtyQueue = new Set();

  let needsFlowRecompute = false;
  let lastPowerSignature = '';
  let flushedCountTotal = 0;

  function markCellDirty(key) {
    dirtyQueue.add(key);
    needsFlowRecompute = true;
  }

  buildGrid.addListener((ev) => {
    if (ev.type === 'load') {
      needsFlowRecompute = true;
      dirtyQueue.add(ev.key);
      return;
    }
    const p = ev.part || ev.removed || ev.previous;
    const pid = p?.partId;
    if (
      pid === 'bamboo_channel' ||
      pid === 'wood_sluice' ||
      pid === 'hand_pump' ||
      pid === 'wind_pump' ||
      pid === 'tilled_soil' ||
      pid === 'wood_chute' ||
      pid === 'collect_chest' ||
      pid === 'stone_foundation' ||
      pid === 'wood_pier_tile'
    ) {
      markCellDirty(ev.key);
    }
  });

  function addWaterSource(wx, wy, wz, { waterType = 'freshwater', level = MAX_WATER_LEVEL, outputDir = null } = {}) {
    const coord = worldToGridCoord(wx, wy, wz);
    const key = keyFromWorld(coord.gx, coord.gy, coord.gz);
    naturalSources.set(key, {
      key,
      wx: coord.gx,
      wy: coord.gy,
      wz: coord.gz,
      cx: coord.cx,
      cz: coord.cz,
      waterType: waterType === 'seawater' ? 'seawater' : 'freshwater',
      level: clampInt(level, 1, MAX_WATER_LEVEL),
      outputDir: outputDir === null || outputDir === undefined ? null : ((outputDir % 4) + 4) % 4,
    });
    markCellDirty(key);
    return { ok: true, key };
  }

  function removeWaterSource(wx, wy, wz) {
    const key = keyFromWorld(wx, wy, wz);
    const removed = naturalSources.delete(key);
    if (removed) markCellDirty(key);
    return { ok: removed, key };
  }

  function setSluiceOpen(wx, wy, wz, open) {
    const part = buildGrid.getPart(wx, wy, wz, 'body');
    if (!part || part.partId !== 'wood_sluice') {
      return { ok: false, reason: 'not_sluice' };
    }
    const nextOpen = Boolean(open);
    if (part.state.open !== nextOpen) {
      part.state.open = nextOpen;
      markCellDirty(keyFromWorld(wx, wy, wz));
    }
    return { ok: true, open: nextOpen };
  }

  function toggleSluice(wx, wy, wz) {
    const part = buildGrid.getPart(wx, wy, wz, 'body');
    if (!part || part.partId !== 'wood_sluice') {
      return { ok: false, reason: 'not_sluice' };
    }
    return setSluiceOpen(wx, wy, wz, !part.state.open);
  }

  function crankHandPump(wx, wy, wz, durationSec = 30) {
    const part = buildGrid.getPart(wx, wy, wz, 'body');
    if (!part || part.partId !== 'hand_pump') {
      return { ok: false, reason: 'not_hand_pump' };
    }
    part.state.activeSec = Math.max(0, Number(durationSec) || 30);
    markCellDirty(keyFromWorld(wx, wy, wz));
    return { ok: true, activeSec: part.state.activeSec };
  }

  function setPumpLift(wx, wy, wz, liftLayers) {
    const part = buildGrid.getPart(wx, wy, wz, 'body');
    if (!part || (part.partId !== 'hand_pump' && part.partId !== 'wind_pump')) {
      return { ok: false, reason: 'not_pump' };
    }
    const maxLift = part.partId === 'wind_pump' ? 4 : 2;
    const nextLift = clampInt(liftLayers, 0, maxLift);
    part.state.liftLayers = nextLift;
    markCellDirty(keyFromWorld(wx, wy, wz));
    return { ok: true, liftLayers: nextLift, maxLift };
  }

  function setPumpWaterType(wx, wy, wz, waterType) {
    const part = buildGrid.getPart(wx, wy, wz, 'body');
    if (!part || (part.partId !== 'hand_pump' && part.partId !== 'wind_pump')) {
      return { ok: false, reason: 'not_pump' };
    }
    const nextType = waterType === 'seawater' ? 'seawater' : 'freshwater';
    part.state.waterType = nextType;
    markCellDirty(keyFromWorld(wx, wy, wz));
    return { ok: true, waterType: nextType };
  }

  function exportWaterSources() {
    return Array.from(naturalSources.values()).map((s) => ({
      wx: s.wx,
      wy: s.wy,
      wz: s.wz,
      waterType: s.waterType,
      level: s.level,
      outputDir: s.outputDir,
    }));
  }

  function loadWaterSources(list = []) {
    if (!Array.isArray(list)) return 0;
    let added = 0;
    for (const s of list) {
      if (!s || !Number.isFinite(s.wx) || !Number.isFinite(s.wz)) continue;
      addWaterSource(s.wx, Number.isFinite(s.wy) ? s.wy : 1, s.wz, {
        waterType: s.waterType,
        level: s.level,
        outputDir: s.outputDir,
      });
      added += 1;
    }
    return added;
  }

  function getWaterAt(wx, wy, wz) {
    return waterCells.get(keyFromWorld(wx, wy, wz)) || null;
  }

  function isCellWaterBlocked(cell) {
    if (!cell?.body) return false;
    const pid = cell.body.partId;
    if (pid === 'wood_sluice') return !cell.body.state?.open;
    if (pid === 'collect_chest' || pid === 'windmill' || pid === 'hand_pump' || pid === 'wind_pump') {
      return true;
    }
    return false;
  }

  function hasWalkableSupport(wx, wy, wz) {
    const cell = buildGrid.getCell(wx, wy, wz);
    if (cell && (cell.ground || cell.body)) return true;
    return false;
  }

  function collectActiveSeeds(dt, isChunkActive) {
    const seeds = [];
    let powerSigParts = [];
    let hasActiveCountdownPump = false;

    // 1. Natural springs / water sources
    for (const src of naturalSources.values()) {
      if (isChunkActive && !isChunkActive(src.cx, src.cz)) continue;
      seeds.push({
        key: src.key,
        wx: src.wx,
        wy: src.wy,
        wz: src.wz,
        cx: src.cx,
        cz: src.cz,
        level: src.level,
        waterType: src.waterType,
        flowDir: src.outputDir,
        inChannel: false,
        fromSluice: false,
        isSource: true,
      });
    }

    // 2. Hand pumps & Wind pumps placed in buildGrid
    for (const cell of buildGrid.cells.values()) {
      const body = cell.body;
      if (!body) continue;
      if (isChunkActive && !isChunkActive(cell.cx, cell.cz)) continue;

      if (body.partId === 'hand_pump') {
        const prevSec = Number(body.state?.activeSec) || 0;
        if (prevSec > 0) {
          hasActiveCountdownPump = true;
          const nextSec = Math.max(0, prevSec - dt);
          body.state.activeSec = nextSec;
          if (nextSec === 0) needsFlowRecompute = true;

          const vec = getDirVector(body.orientation);
          const lift = clampInt(body.state.liftLayers ?? 0, 0, 2);
          const tx = cell.wx + vec.dx;
          const ty = cell.wy + lift;
          const tz = cell.wz + vec.dz;
          const targetCell = buildGrid.getCell(tx, ty, tz);
          if (!isCellWaterBlocked(targetCell)) {
            const coord = worldToGridCoord(tx, ty, tz);
            const tKey = keyFromWorld(tx, ty, tz);
            const inChan = targetCell?.body?.partId === 'bamboo_channel' || targetCell?.body?.partId === 'wood_sluice';
            seeds.push({
              key: tKey,
              wx: tx,
              wy: ty,
              wz: tz,
              cx: coord.cx,
              cz: coord.cz,
              level: MAX_WATER_LEVEL,
              waterType: body.state.waterType === 'seawater' ? 'seawater' : 'freshwater',
              flowDir: inChan ? targetCell.body.orientation : body.orientation,
              inChannel: inChan,
              fromSluice: targetCell?.body?.partId === 'wood_sluice' && Boolean(targetCell.body.state?.open),
              isSource: true,
            });
          }
        }
      } else if (body.partId === 'wind_pump') {
        const sat = powerNet ? powerNet.getSatisfactionAt(cell.wx, cell.wy, cell.wz) : 0;
        const level = sat <= 0 ? 0 : sat >= 0.5 ? MAX_WATER_LEVEL : Math.max(4, Math.round(MAX_WATER_LEVEL * sat * 1.5));
        powerSigParts.push(`${cell.key}:${level}`);
        if (level > 0) {
          const vec = getDirVector(body.orientation);
          const lift = clampInt(body.state.liftLayers ?? 0, 0, 4);
          const tx = cell.wx + vec.dx;
          const ty = cell.wy + lift;
          const tz = cell.wz + vec.dz;
          const targetCell = buildGrid.getCell(tx, ty, tz);
          if (!isCellWaterBlocked(targetCell)) {
            const coord = worldToGridCoord(tx, ty, tz);
            const tKey = keyFromWorld(tx, ty, tz);
            const inChan = targetCell?.body?.partId === 'bamboo_channel' || targetCell?.body?.partId === 'wood_sluice';
            seeds.push({
              key: tKey,
              wx: tx,
              wy: ty,
              wz: tz,
              cx: coord.cx,
              cz: coord.cz,
              level,
              waterType: body.state.waterType === 'seawater' ? 'seawater' : 'freshwater',
              flowDir: inChan ? targetCell.body.orientation : body.orientation,
              inChannel: inChan,
              fromSluice: targetCell?.body?.partId === 'wood_sluice' && Boolean(targetCell.body.state?.open),
              isSource: true,
            });
          }
        }
      }
    }

    const powerSig = powerSigParts.join('|');
    if (powerSig !== lastPowerSignature) {
      lastPowerSignature = powerSig;
      needsFlowRecompute = true;
    }

    return { seeds, hasActiveCountdownPump };
  }

  /**
   * Computes exact target steady-state water network reachable from all active sources,
   * strictly bounded by MAX_ACTIVE_WATER_CELLS (4000).
   */
  function computeTargetWaterField(seeds) {
    /** @type {Map<string, any>} */
    const target = new Map();
    const queue = [];

    function pushCandidate(cand) {
      if (cand.level <= 0) return;
      const existing = target.get(cand.key);
      if (existing) {
        // Keep higher level (or upgrade fromSluice / channel flow)
        const betterLevel = cand.level > existing.level;
        const upgradeSluice = cand.level === existing.level && cand.fromSluice && !existing.fromSluice;
        if (!betterLevel && !upgradeSluice) return;
        existing.level = cand.level;
        existing.waterType = cand.waterType;
        existing.flowDir = cand.flowDir;
        existing.inChannel = cand.inChannel;
        existing.fromSluice = cand.fromSluice || existing.fromSluice;
        existing.isSource = existing.isSource || cand.isSource;
        queue.push(existing);
        return;
      }
      if (target.size >= MAX_ACTIVE_WATER_CELLS) return;
      target.set(cand.key, cand);
      queue.push(cand);
    }

    for (const s of seeds) {
      pushCandidate({ ...s });
    }

    let head = 0;
    while (head < queue.length) {
      const cur = queue[head++];
      const curCell = buildGrid.getCellByKey(cur.key);
      const curBody = curCell?.body || null;
      const curPid = curBody?.partId || null;

      // Case A: Inside a bamboo_channel or OPEN wood_sluice -> directional zero-decay pipe!
      if (curPid === 'bamboo_channel' || (curPid === 'wood_sluice' && curBody.state?.open)) {
        const dir = curBody.orientation;
        const vec = getDirVector(dir);
        const isSluice = curPid === 'wood_sluice';
        const passFromSluice = isSluice || cur.fromSluice;

        // 1) Forward output (same elevation, ZERO DECAY!)
        const fx = cur.wx + vec.dx;
        const fy = cur.wy;
        const fz = cur.wz + vec.dz;
        const fCell = buildGrid.getCell(fx, fy, fz);
        const fBody = fCell?.body || null;
        const fPid = fBody?.partId || null;

        if (!isCellWaterBlocked(fCell)) {
          const fCoord = worldToGridCoord(fx, fy, fz);
          const fKey = keyFromWorld(fx, fy, fz);

          if (fPid === 'bamboo_channel' || (fPid === 'wood_sluice' && fBody.state?.open)) {
            pushCandidate({
              key: fKey,
              wx: fx,
              wy: fy,
              wz: fz,
              cx: fCoord.cx,
              cz: fCoord.cz,
              level: cur.level, // Zero decay!
              waterType: cur.waterType,
              flowDir: fBody.orientation,
              inChannel: true,
              fromSluice: passFromSluice || fPid === 'wood_sluice',
              isSource: false,
            });
          } else if (hasWalkableSupport(fx, fy, fz)) {
            // Spills forward out of channel/sluice onto soil/ground/chute at full strength!
            pushCandidate({
              key: fKey,
              wx: fx,
              wy: fy,
              wz: fz,
              cx: fCoord.cx,
              cz: fCoord.cz,
              level: cur.level,
              waterType: cur.waterType,
              flowDir: dir,
              inChannel: false,
              fromSluice: passFromSluice,
              isSource: false,
            });
          } else {
            // Check step-down waterfall at (fx, fy - 1, fz) (terrace drop at ZERO DECAY!)
            const dy = fy - 1;
            const dCell = buildGrid.getCell(fx, dy, fz);
            if (!isCellWaterBlocked(dCell) && hasWalkableSupport(fx, dy, fz)) {
              const dBody = dCell?.body || null;
              const dPid = dBody?.partId || null;
              const dInChan = dPid === 'bamboo_channel' || (dPid === 'wood_sluice' && dBody.state?.open);
              const dKey = keyFromWorld(fx, dy, fz);
              pushCandidate({
                key: dKey,
                wx: fx,
                wy: dy,
                wz: fz,
                cx: fCoord.cx,
                cz: fCoord.cz,
                level: cur.level, // Zero decay downward!
                waterType: cur.waterType,
                flowDir: dInChan ? dBody.orientation : dir,
                inChannel: dInChan,
                fromSluice: passFromSluice || dPid === 'wood_sluice',
                isSource: false,
              });
            } else if (cur.level > 1) {
              // Open-air end spill
              pushCandidate({
                key: fKey,
                wx: fx,
                wy: fy,
                wz: fz,
                cx: fCoord.cx,
                cz: fCoord.cz,
                level: cur.level - 1,
                waterType: cur.waterType,
                flowDir: dir,
                inChannel: false,
                fromSluice: passFromSluice,
                isSource: false,
              });
            }
          }
        }

        // 2) T-junction side branches: adjacent bamboo_channel / open wood_sluice tapping off this channel
        //    (must not point directly back into this cell; never leaks sideways into soil!)
        if (curPid === 'bamboo_channel') {
          for (const h of HORIZONTAL_4) {
            if (h.dir === dir) continue; // already handled forward
            const nx = cur.wx + h.dx;
            const ny = cur.wy;
            const nz = cur.wz + h.dz;
            const nCell = buildGrid.getCell(nx, ny, nz);
            const nBody = nCell?.body || null;
            const nPid = nBody?.partId || null;
            if (nPid !== 'bamboo_channel' && !(nPid === 'wood_sluice' && nBody.state?.open)) continue;
            // Don't feed a channel pointing straight back at us
            if (nBody.orientation === oppositeOrientation(h.dir)) continue;
            const nCoord = worldToGridCoord(nx, ny, nz);
            const nKey = keyFromWorld(nx, ny, nz);
            pushCandidate({
              key: nKey,
              wx: nx,
              wy: ny,
              wz: nz,
              cx: nCoord.cx,
              cz: nCoord.cz,
              level: cur.level, // Zero-decay bamboo branch
              waterType: cur.waterType,
              flowDir: nBody.orientation,
              inChannel: true,
              fromSluice: cur.fromSluice || nPid === 'wood_sluice',
              isSource: false,
            });
          }
        }
        continue;
      }

      // Case B: Water resting on a wood_chute acts as a collection drain — stops flooding past it
      if (curPid === 'wood_chute') {
        continue;
      }

      // Case C: Natural source or open surface water cell
      if (cur.isSource) {
        // Natural source feeds adjacent bamboo_channels / open sluices at full zero-decay level!
        const dirsToCheck =
          cur.flowDir !== null && cur.flowDir !== undefined
            ? [HORIZONTAL_4[cur.flowDir]]
            : HORIZONTAL_4;

        for (const h of dirsToCheck) {
          const nx = cur.wx + h.dx;
          const ny = cur.wy;
          const nz = cur.wz + h.dz;
          const nCell = buildGrid.getCell(nx, ny, nz);
          if (isCellWaterBlocked(nCell)) continue;
          const nBody = nCell?.body || null;
          const nPid = nBody?.partId || null;
          const nCoord = worldToGridCoord(nx, ny, nz);
          const nKey = keyFromWorld(nx, ny, nz);

          if (nPid === 'bamboo_channel' || (nPid === 'wood_sluice' && nBody.state?.open)) {
            pushCandidate({
              key: nKey,
              wx: nx,
              wy: ny,
              wz: nz,
              cx: nCoord.cx,
              cz: nCoord.cz,
              level: cur.level,
              waterType: cur.waterType,
              flowDir: nBody.orientation,
              inChannel: true,
              fromSluice: nPid === 'wood_sluice',
              isSource: false,
            });
          } else if (cur.level > 1 && hasWalkableSupport(nx, ny, nz)) {
            pushCandidate({
              key: nKey,
              wx: nx,
              wy: ny,
              wz: nz,
              cx: nCoord.cx,
              cz: nCoord.cz,
              level: cur.level - 1,
              waterType: cur.waterType,
              flowDir: h.dir,
              inChannel: false,
              fromSluice: false,
              isSource: false,
            });
          }
        }
        continue;
      }

      // Open surface water (e.g. spilled from a sluice or channel across tilled_soil terraces)
      if (cur.level <= 1) continue;

      if (cur.fromSluice && cur.flowDir !== null && cur.flowDir !== undefined) {
        // Directed sluice flush flows cleanly forward across the terrace and steps down into lower terraces/chutes
        const vec = getDirVector(cur.flowDir);
        const fx = cur.wx + vec.dx;
        const fy = cur.wy;
        const fz = cur.wz + vec.dz;
        const fCell = buildGrid.getCell(fx, fy, fz);
        const fCoord = worldToGridCoord(fx, fy, fz);

        if (!isCellWaterBlocked(fCell) && hasWalkableSupport(fx, fy, fz)) {
          const fBody = fCell?.body || null;
          const fPid = fBody?.partId || null;
          const fInChan = fPid === 'bamboo_channel' || (fPid === 'wood_sluice' && fBody.state?.open);
          pushCandidate({
            key: keyFromWorld(fx, fy, fz),
            wx: fx,
            wy: fy,
            wz: fz,
            cx: fCoord.cx,
            cz: fCoord.cz,
            level: fInChan ? cur.level : cur.level - 1,
            waterType: cur.waterType,
            flowDir: fInChan ? fBody.orientation : cur.flowDir,
            inChannel: fInChan,
            fromSluice: true,
            isSource: false,
          });
        } else {
          // Step down a terrace level (Minecraft-style level reset to 8 on waterfall drop!)
          const dy = fy - 1;
          const dCell = buildGrid.getCell(fx, dy, fz);
          if (!isCellWaterBlocked(dCell) && hasWalkableSupport(fx, dy, fz)) {
            const dBody = dCell?.body || null;
            const dPid = dBody?.partId || null;
            const dInChan = dPid === 'bamboo_channel' || (dPid === 'wood_sluice' && dBody.state?.open);
            pushCandidate({
              key: keyFromWorld(fx, dy, fz),
              wx: fx,
              wy: dy,
              wz: fz,
              cx: fCoord.cx,
              cz: fCoord.cz,
              level: MAX_WATER_LEVEL, // Falling down a terrace refreshes full flush strength!
              waterType: cur.waterType,
              flowDir: dInChan ? dBody.orientation : cur.flowDir,
              inChannel: dInChan,
              fromSluice: true,
              isSource: false,
            });
          }
        }
      } else {
        // Non-sluice open spill spreads horizontally with -1 decay per cell (only onto supported cells)
        for (const h of HORIZONTAL_4) {
          const nx = cur.wx + h.dx;
          const ny = cur.wy;
          const nz = cur.wz + h.dz;
          const nCell = buildGrid.getCell(nx, ny, nz);
          if (isCellWaterBlocked(nCell)) continue;
          if (!hasWalkableSupport(nx, ny, nz)) continue;
          const nBody = nCell?.body || null;
          const nPid = nBody?.partId || null;
          const nInChan = nPid === 'bamboo_channel' || (nPid === 'wood_sluice' && nBody.state?.open);
          const nCoord = worldToGridCoord(nx, ny, nz);
          pushCandidate({
            key: keyFromWorld(nx, ny, nz),
            wx: nx,
            wy: ny,
            wz: nz,
            cx: nCoord.cx,
            cz: nCoord.cz,
            level: nInChan ? cur.level : cur.level - 1,
            waterType: cur.waterType,
            flowDir: nInChan ? nBody.orientation : h.dir,
            inChannel: nInChan,
            fromSluice: false,
            isSource: false,
          });
        }
      }
    }

    return target;
  }

  /**
   * Advances cellular water levels smoothly toward target field, auto-waters adjacent soil
   * with freshwater ONLY, and flushes ripe crops under strong open freshwater (level >= 6).
   */
  function step(
    dt = 0.25,
    {
      currentDay = 1,
      seasonId = 'spring',
      calendarWeather = 'sunny',
      isChunkActive = null,
      deterministic = false,
      onCropFlushedOverride = null,
    } = {}
  ) {
    const { seeds, hasActiveCountdownPump } = collectActiveSeeds(dt, isChunkActive);
    let transitions = 0;

    if (needsFlowRecompute || dirtyQueue.size > 0 || hasActiveCountdownPump) {
      const target = computeTargetWaterField(seeds);
      let stillTransitioning = false;

      // Update/fill cells present in target
      for (const [key, tCell] of target.entries()) {
        const existing = waterCells.get(key);
        if (!existing) {
          if (waterCells.size < MAX_ACTIVE_WATER_CELLS) {
            waterCells.set(key, { ...tCell });
            transitions += 1;
          }
        } else {
          if (
            existing.level !== tCell.level ||
            existing.waterType !== tCell.waterType ||
            existing.flowDir !== tCell.flowDir ||
            existing.inChannel !== tCell.inChannel ||
            existing.fromSluice !== tCell.fromSluice
          ) {
            // Smooth rise or decay (-2/tick when draining)
            if (tCell.level < existing.level) {
              existing.level = Math.max(tCell.level, existing.level - 2);
              if (existing.level > tCell.level) stillTransitioning = true;
            } else {
              existing.level = tCell.level;
            }
            existing.waterType = tCell.waterType;
            existing.flowDir = tCell.flowDir;
            existing.inChannel = tCell.inChannel;
            existing.fromSluice = tCell.fromSluice;
            existing.isSource = tCell.isSource;
            transitions += 1;
          }
        }
      }

      // Smoothly drain cells no longer supported by any upstream source (e.g. after closing a sluice)
      for (const [key, existing] of waterCells.entries()) {
        if (target.has(key)) continue;
        if (isChunkActive && !isChunkActive(existing.cx, existing.cz)) continue;
        const nextLevel = existing.level - 2;
        if (nextLevel <= 0) {
          waterCells.delete(key);
        } else {
          existing.level = nextLevel;
          stillTransitioning = true;
        }
        transitions += 1;
      }

      dirtyQueue.clear();
      needsFlowRecompute = stillTransitioning || hasActiveCountdownPump;
    }

    // Freshwater auto-irrigation + Minecraft-style strong-flow sluice flushing
    let wateredCount = 0;
    const flushedEvents = [];
    const flushCb = onCropFlushedOverride || onCropFlushed;

    for (const w of waterCells.values()) {
      if (w.level <= 0) continue;
      if (isChunkActive && !isChunkActive(w.cx, w.cz)) continue;

      // CRITICAL RULE: Seawater NEVER waters crops and NEVER flushes farmland!
      if (w.waterType !== 'freshwater') continue;

      // 1) Auto-water same cell, 4 adjacent cells, and 1 layer below (terrace edge)
      const soilCheckOffsets = [
        [0, 0, 0],
        [1, 0, 0],
        [-1, 0, 0],
        [0, 0, 1],
        [0, 0, -1],
        [0, -1, 0],
        [1, -1, 0],
        [-1, -1, 0],
        [0, -1, 1],
        [0, -1, -1],
      ];

      for (const [ox, oy, oz] of soilCheckOffsets) {
        const sx = w.wx + ox;
        const sy = w.wy + oy;
        const sz = w.wz + oz;
        const ground = buildGrid.getPart(sx, sy, sz, 'ground');
        if (ground && ground.partId === 'tilled_soil' && ground.state.soilState !== 'watered') {
          const res = buildGrid.waterSoil(sx, sy, sz, { waterType: 'freshwater', day: currentDay });
          if (res.ok && res.changed) wateredCount += 1;
        }
      }

      // 2) Strong open surface freshwater (level >= 6) crossing ripe tilled_soil pops ripe crops!
      if (!w.inChannel && w.level >= STRONG_FLUSH_MIN_LEVEL) {
        if (buildGrid.isCropRipe(w.wx, w.wy, w.wz, { seasonId })) {
          const harvested = buildGrid.harvestCropAt(w.wx, w.wy, w.wz, {
            seasonId,
            calendarWeather,
            deterministic,
          });
          if (harvested.ok) {
            const ev = {
              wx: w.wx,
              wy: w.wy,
              wz: w.wz,
              cropId: harvested.cropId,
              cropItemId: harvested.cropItemId,
              nameZh: harvested.nameZh,
              qty: harvested.qty,
              flowDir: w.flowDir ?? 1,
              level: w.level,
            };
            flushedCountTotal += 1;
            flushedEvents.push(ev);
            if (typeof flushCb === 'function') {
              flushCb(ev);
            }
          }
        }
      }
    }

    return {
      activeCells: waterCells.size,
      transitions,
      wateredCount,
      flushedEvents,
    };
  }

  function getStats() {
    return {
      activeCells: waterCells.size,
      maxActiveCells: MAX_ACTIVE_WATER_CELLS,
      sourceCount: naturalSources.size,
      dirtyCount: dirtyQueue.size,
      flushedCountTotal,
    };
  }

  return {
    MAX_WATER_LEVEL,
    MAX_ACTIVE_WATER_CELLS,
    STRONG_FLUSH_MIN_LEVEL,
    waterCells,
    naturalSources,
    addWaterSource,
    removeWaterSource,
    setSluiceOpen,
    toggleSluice,
    crankHandPump,
    setPumpLift,
    setPumpWaterType,
    exportWaterSources,
    loadWaterSources,
    markCellDirty,
    getWaterAt,
    getActiveCells: () => Array.from(waterCells.values()),
    step,
    getStats,
  };
}
