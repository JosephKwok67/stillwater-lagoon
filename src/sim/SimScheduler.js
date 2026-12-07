import { worldToGridCoord } from '../sandbox/buildGrid.js';
import { MINUTES_PER_DAY, getEnvironmentAt, normalizeMinuteOfDay } from './tides.js';
import { createPowerNet } from './powerNet.js';
import { createWaterSim } from './waterSim.js';
import { createItemTransport, depositIntoChest, getChestSummary } from './itemTransport.js';

/**
 * YOIsland (YourOwnIsland) v4.0-alpha — Fixed 4Hz Simulation Scheduler & Game-Clock Sleep Catch-Up
 * (`src/sim/SimScheduler.js`).
 *
 * Implements GDD §5.2, §5.7, §12.2:
 *   - Fixed 4 Hz (250 ms) accumulator decoupled from render FPS.
 *   - Anchored zone rules: Home Island 3×3 core chunks (`|cx| <= 1 && |cz| <= 1`) ALWAYS anchored,
 *     plus up to 3 Outpost Beacon chunks; active 3×3 chunks around player run at 4 Hz, distant
 *     anchored chunks run at 1 Hz (every 4th tick), and unanchored distant chunks sleep at 0 Hz.
 *   - Built-in `< 2 ms / tick` profiler stats.
 *   - Exact game-clock sleep catch-up (`simulateSleepElapsed`) strictly derived from elapsed
 *     in-game minutes/hours between `startMinuteOfDay` and `endMinuteOfDay` (wrapping across
 *     midnight 1440 min when needed), bounded strictly by `collect_chest` capacity — NEVER a
 *     hardcoded constant!
 */

export const TICK_RATE_HZ = 4;
export const TICK_INTERVAL_SEC = 1 / TICK_RATE_HZ; // 0.25s (250ms)
export const MAX_BEACON_ANCHORS = 3;
export const TICK_BUDGET_MS = 2.0;

// Matches `src/core/clock.js`: 1440 game-min / 1200 real-sec = 1.2 game-min / real-sec
export const GAME_MINS_PER_REAL_SEC = 1.2;
export const DEFAULT_SECONDS_PER_GAME_MINUTE = 1 / GAME_MINS_PER_REAL_SEC;
export const DEFAULT_SLEEP_RATE_FACTOR = 0.5;

/**
 * Computes exact elapsed game-clock minutes between sleep start and wake time,
 * wrapping cleanly across midnight (1440 min) whenever `endMinuteOfDay <= startMinuteOfDay`.
 *
 * Examples:
 *   - 21:00 (1260) -> 07:00 (420) = 600 min (10.0 h)
 *   - 01:00 (60)   -> 07:00 (420) = 360 min (6.0 h)
 *   - 23:30 (1410) -> 07:00 (420) = 450 min (7.5 h)
 */
export function computeElapsedSleepMinutes(startMinuteOfDay, endMinuteOfDay = 420, { allowZeroElapsed = false } = {}) {
  const start = normalizeMinuteOfDay(startMinuteOfDay);
  const end = normalizeMinuteOfDay(endMinuteOfDay);
  let diff = end - start;
  if (diff === 0 && allowZeroElapsed) return 0;
  if (diff <= 0) diff += MINUTES_PER_DAY;
  return diff;
}

export function isHomeAnchorChunk(cx, cz) {
  return Math.abs(Math.trunc(cx)) <= 1 && Math.abs(Math.trunc(cz)) <= 1;
}

function nowMs() {
  if (typeof performance !== 'undefined' && typeof performance.now === 'function') {
    return performance.now();
  }
  return Date.now();
}

export function createSimScheduler({
  buildGrid,
  powerNet: existingPowerNet = null,
  waterSim: existingWaterSim = null,
  itemTransport: existingItemTransport = null,
  getGroundHeight = null,
  onDockCargoDeposit = null,
  deterministic = false,
} = {}) {
  if (!buildGrid) throw new Error('createSimScheduler requires buildGrid');

  const powerNet = existingPowerNet || createPowerNet({ buildGrid, getGroundHeight });

  // Late-bound flush handler connects waterSim's ripe-crop flushes straight into itemTransport!
  let itemTransport = existingItemTransport || null;
  const handleCropFlushed = (ev) => {
    if (!itemTransport) return;
    itemTransport.spawnItem(ev.wx, ev.wy, ev.wz, ev.cropItemId, ev.qty, {
      dir: ev.flowDir ?? 1,
      t: 0.25,
    });
  };

  const waterSim =
    existingWaterSim ||
    createWaterSim({
      buildGrid,
      powerNet,
      onCropFlushed: handleCropFlushed,
    });

  if (!itemTransport) {
    itemTransport = createItemTransport({
      buildGrid,
      waterSim,
      powerNet,
      onDockCargoDeposit,
    });
  } else if (typeof onDockCargoDeposit === 'function') {
    itemTransport.setDockCargoCallback(onDockCargoDeposit);
  }

  /** @type {Set<string>} */
  const beaconAnchors = new Set();
  /** @type {Map<string, any>} */
  const anchoredProducers = new Map();
  /** @type {Set<Function>} */
  const sleepHooks = new Set();

  let playerChunkX = 0;
  let playerChunkZ = 0;
  let accumulator = 0;
  let tickCount = 0;

  // Profiling metrics
  let lastTickMs = 0;
  let avgTickMs = 0;
  let maxTickMs = 0;
  let overBudgetTicks = 0;

  function setPlayerPosition(wx, wz) {
    const coord = worldToGridCoord(wx, 0, wz);
    playerChunkX = coord.cx;
    playerChunkZ = coord.cz;
    return { cx: playerChunkX, cz: playerChunkZ };
  }

  function addBeaconAnchor(cx, cz) {
    const key = `${Math.trunc(cx)},${Math.trunc(cz)}`;
    if (isHomeAnchorChunk(cx, cz)) {
      return { ok: true, alreadyHome: true, chunkKey: key };
    }
    if (beaconAnchors.has(key)) {
      return { ok: true, alreadyAnchored: true, chunkKey: key };
    }
    if (beaconAnchors.size >= MAX_BEACON_ANCHORS) {
      return { ok: false, reason: 'max_beacons_reached', max: MAX_BEACON_ANCHORS };
    }
    beaconAnchors.add(key);
    return { ok: true, chunkKey: key, count: beaconAnchors.size };
  }

  function removeBeaconAnchor(cx, cz) {
    const key = `${Math.trunc(cx)},${Math.trunc(cz)}`;
    return beaconAnchors.delete(key);
  }

  function isChunkAnchored(cx, cz) {
    if (isHomeAnchorChunk(cx, cz)) return true;
    return beaconAnchors.has(`${Math.trunc(cx)},${Math.trunc(cz)}`);
  }

  function getChunkSimFrequency(cx, cz) {
    const cxi = Math.trunc(cx);
    const czi = Math.trunc(cz);
    if (Math.abs(cxi - playerChunkX) <= 1 && Math.abs(czi - playerChunkZ) <= 1) {
      return TICK_RATE_HZ; // 4 Hz local window
    }
    if (isChunkAnchored(cxi, czi)) {
      return 1; // 1 Hz anchored distant zone (Home or Beacon)
    }
    return 0; // Paused outside 3×3 & non-anchored
  }

  function isChunkActiveOnTick(cx, cz, tickNum = tickCount) {
    const freq = getChunkSimFrequency(cx, cz);
    if (freq === TICK_RATE_HZ) return true;
    if (freq === 1) return tickNum % TICK_RATE_HZ === 0;
    return false;
  }

  /**
   * Registers a continuous anchored contraption producer (e.g. wind-pumped harvester/collector line)
   * whose overnight sleep catch-up scales strictly with elapsed in-game clock hours and is capped
   * by its target `collect_chest` capacity.
   */
  function registerAnchoredProducer({
    id,
    wx,
    wy,
    wz,
    chestWx,
    chestWy,
    chestWz,
    itemId,
    itemsPerGameHour = 1,
    requiresPower = false,
    requiresWater = false,
  }) {
    if (!id || !itemId) return { ok: false, reason: 'invalid_producer' };
    const coord = worldToGridCoord(wx, wy, wz);
    anchoredProducers.set(id, {
      id,
      wx: coord.gx,
      wy: coord.gy,
      wz: coord.gz,
      cx: coord.cx,
      cz: coord.cz,
      chestWx: Math.floor(Number(chestWx) || 0),
      chestWy: Math.floor(Number(chestWy) || 0),
      chestWz: Math.floor(Number(chestWz) || 0),
      itemId,
      itemsPerGameHour: Math.max(0, Number(itemsPerGameHour) || 0),
      requiresPower: Boolean(requiresPower),
      requiresWater: Boolean(requiresWater),
      fractionalBuffer: 0,
    });
    return { ok: true, id };
  }

  function unregisterAnchoredProducer(id) {
    return anchoredProducers.delete(id);
  }

  function addSleepHook(fn) {
    if (typeof fn === 'function') sleepHooks.add(fn);
    return () => sleepHooks.delete(fn);
  }

  /**
   * Executes one authoritative 4Hz simulation tick (powerNet -> waterSim -> itemTransport).
   */
  function stepTick({
    minuteOfDay = 420,
    day = 1,
    weatherKey = 'sunny',
    seasonId = null,
    windMultiplier = null,
    isChunkActiveOverride = null,
  } = {}) {
    const t0 = nowMs();
    tickCount += 1;

    const env = getEnvironmentAt({ minuteOfDay, day, weatherKey, seasonId });
    const effectiveWind =
      windMultiplier !== null && windMultiplier !== undefined ? Number(windMultiplier) : env.wind.multiplier;

    const chunkFilter =
      typeof isChunkActiveOverride === 'function'
        ? isChunkActiveOverride
        : (cx, cz) => isChunkActiveOnTick(cx, cz, tickCount);

    powerNet.step(effectiveWind);
    const waterResult = waterSim.step(TICK_INTERVAL_SEC, {
      currentDay: day,
      seasonId: seasonId || 'spring',
      calendarWeather: weatherKey,
      isChunkActive: chunkFilter,
      deterministic,
      onCropFlushedOverride: handleCropFlushed,
    });
    const itemResult = itemTransport.step(TICK_INTERVAL_SEC, {
      isChunkActive: chunkFilter,
    });

    const elapsedMs = nowMs() - t0;
    lastTickMs = elapsedMs;
    avgTickMs = tickCount === 1 ? elapsedMs : avgTickMs * 0.9 + elapsedMs * 0.1;
    if (elapsedMs > maxTickMs) maxTickMs = elapsedMs;
    if (elapsedMs > TICK_BUDGET_MS) overBudgetTicks += 1;

    return {
      tickCount,
      elapsedMs,
      env,
      water: waterResult,
      items: itemResult,
      power: powerNet.getStats(),
    };
  }

  /**
   * Frame update helper using fixed 4Hz (250ms) accumulator (capped at 4 ticks/frame).
   */
  function update(dt, env = {}) {
    const safeDt = Math.max(0, Math.min(Number(dt) || 0, 1.0));
    accumulator += safeDt;
    let ticksRan = 0;
    let lastResult = null;
    while (accumulator >= TICK_INTERVAL_SEC && ticksRan < 4) {
      accumulator -= TICK_INTERVAL_SEC;
      lastResult = stepTick(env);
      ticksRan += 1;
    }
    return { ticksRan, accumulator, lastResult };
  }

  /**
   * Game-Clock Driven Sleep Catch-Up Simulation.
   *
   * Strictly calculates elapsed in-game time between `startMinuteOfDay` and `endMinuteOfDay`
   * (wrapping across midnight 1440 min when needed; optionally reading directly from `gameClock`),
   * steps anchored zones across the true clock arc, and strictly bounds all chest deposits by
   * each `collect_chest`'s slot/stack capacity. NEVER uses a hardcoded sleep-hours constant!
   */
  function simulateSleepElapsed({
    startMinuteOfDay,
    endMinuteOfDay = 420,
    weatherKey = null,
    seasonId = null,
    day = null,
    secondsPerGameMinute = DEFAULT_SECONDS_PER_GAME_MINUTE,
    sleepRateFactor = DEFAULT_SLEEP_RATE_FACTOR,
    gameClock = null,
    sliceMinutes = 15,
    allowZeroElapsed = false,
    onSleepSlice = null,
  } = {}) {
    let resolvedStart = startMinuteOfDay;
    let resolvedWeather = weatherKey;
    let resolvedDay = day;
    let resolvedSeason = seasonId;

    if (gameClock && typeof gameClock.getState === 'function') {
      const clockState = gameClock.getState();
      if (resolvedStart === undefined || resolvedStart === null) {
        resolvedStart = clockState.minuteOfDay;
      }
      if ((resolvedWeather === null || resolvedWeather === undefined) && clockState.calendarWeather) {
        resolvedWeather = clockState.calendarWeather;
      }
      if ((resolvedSeason === null || resolvedSeason === undefined) && clockState.season?.seasonId) {
        resolvedSeason = clockState.season.seasonId;
      }
      if ((resolvedDay === null || resolvedDay === undefined) && clockState.day) {
        resolvedDay = clockState.day;
      }
    }

    resolvedWeather = resolvedWeather || 'sunny';
    resolvedDay = resolvedDay ?? 1;

    const normStart = normalizeMinuteOfDay(resolvedStart ?? 1260);
    const normEnd = normalizeMinuteOfDay(endMinuteOfDay);
    const elapsedGameMinutes = computeElapsedSleepMinutes(normStart, normEnd, { allowZeroElapsed });
    const elapsedGameHours = elapsedGameMinutes / 60;
    const secPerGameMin = Math.max(0.001, Number(secondsPerGameMinute) || DEFAULT_SECONDS_PER_GAME_MINUTE);
    const rateFactor = Math.max(0, Number(sleepRateFactor ?? DEFAULT_SLEEP_RATE_FACTOR));
    const elapsedRealSeconds = elapsedGameMinutes * secPerGameMin;
    const effectiveSimSeconds = elapsedRealSeconds * rateFactor;

    const producedByItem = {};
    const depositedByItem = {};
    let totalProduced = 0;
    let totalDeposited = 0;
    let droppedDueToChestCap = 0;
    let cappedByChest = false;
    let slicesSimulated = 0;
    let ticksSimulated = 0;

    // Reset fractional accumulators for clean proportional sleep calculation
    for (const prod of anchoredProducers.values()) {
      prod.fractionalBuffer = 0;
    }

    const safeSliceMin = Math.max(1, Math.min(60, Number(sliceMinutes) || 15));
    let remainingMins = elapsedGameMinutes;
    let cursorMin = normStart;

    while (remainingMins > 1e-6) {
      const stepMins = Math.min(safeSliceMin, remainingMins);
      const stepHours = stepMins / 60;
      const midMinute = normalizeMinuteOfDay(cursorMin + stepMins * 0.5);
      const env = getEnvironmentAt({
        minuteOfDay: midMinute,
        day: resolvedDay,
        weatherKey: resolvedWeather,
        seasonId: resolvedSeason,
      });

      // Step anchored zones cleanly along the true clock arc
      powerNet.step(env.wind.multiplier);
      waterSim.step(TICK_INTERVAL_SEC, {
        currentDay: resolvedDay,
        seasonId: resolvedSeason || 'spring',
        calendarWeather: resolvedWeather,
        isChunkActive: isChunkAnchored,
        deterministic: true,
        onCropFlushedOverride: handleCropFlushed,
      });

      // Advance in-transit items proportionally to this slice's effective sim duration (bounded ticks)
      const sliceSimSecs = stepMins * secPerGameMin * rateFactor;
      const itemTicksThisSlice = Math.max(1, Math.min(8, Math.round(sliceSimSecs * TICK_RATE_HZ)));
      for (let t = 0; t < itemTicksThisSlice; t++) {
        const res = itemTransport.step(TICK_INTERVAL_SEC, { isChunkActive: isChunkAnchored });
        ticksSimulated += 1;
        if (res.activeItems === 0) break;
      }

      // Evaluate anchored contraption producers strictly proportional to sliceHours & bounded by chest cap
      for (const prod of anchoredProducers.values()) {
        if (!isChunkAnchored(prod.cx, prod.cz)) continue;

        let efficiency = 1.0;
        if (prod.requiresPower) {
          efficiency *= powerNet.getSatisfactionAt(prod.wx, prod.wy, prod.wz);
        }
        if (prod.requiresWater) {
          const w = waterSim.getWaterAt(prod.wx, prod.wy, prod.wz);
          if (!w || w.level <= 0) efficiency = 0;
        }
        if (efficiency <= 0) continue;

        prod.fractionalBuffer += prod.itemsPerGameHour * stepHours * rateFactor * efficiency;
        const whole = Math.floor(prod.fractionalBuffer + 1e-9);
        if (whole <= 0) continue;
        prod.fractionalBuffer = Math.max(0, prod.fractionalBuffer - whole);

        producedByItem[prod.itemId] = (producedByItem[prod.itemId] || 0) + whole;
        totalProduced += whole;

        const chestCell = buildGrid.getCell(prod.chestWx, prod.chestWy, prod.chestWz);
        if (chestCell?.body?.partId === 'collect_chest') {
          const dep = depositIntoChest(chestCell, prod.itemId, whole);
          if (dep.deposited > 0) {
            depositedByItem[prod.itemId] = (depositedByItem[prod.itemId] || 0) + dep.deposited;
            totalDeposited += dep.deposited;
          }
          if (dep.remaining > 0) {
            droppedDueToChestCap += dep.remaining;
            cappedByChest = true;
          }
        } else {
          droppedDueToChestCap += whole;
          cappedByChest = true;
        }
      }

      // Invoke registered sleep hooks and per-call onSleepSlice callback
      const sliceCtx = {
        minuteOfDay: midMinute,
        sliceGameMinutes: stepMins,
        sliceGameHours: stepHours,
        sleepRateFactor: rateFactor,
        env,
        powerNet,
        waterSim,
        itemTransport,
        isChunkAnchored,
      };
      for (const hook of sleepHooks) {
        hook(sliceCtx);
      }
      if (typeof onSleepSlice === 'function') {
        onSleepSlice(sliceCtx);
      }

      cursorMin = normalizeMinuteOfDay(cursorMin + stepMins);
      remainingMins -= stepMins;
      slicesSimulated += 1;
    }

    // Collect post-sleep chest summaries for all anchored chests
    const chestSummaries = [];
    for (const { cell } of buildGrid.getCellsByPartId('collect_chest')) {
      if (!isChunkAnchored(cell.cx, cell.cz)) continue;
      const summary = getChestSummary(cell);
      if (summary) {
        chestSummaries.push({
          key: cell.key,
          wx: cell.wx,
          wy: cell.wy,
          wz: cell.wz,
          ...summary,
        });
      }
    }

    return {
      startMinuteOfDay: normStart,
      endMinuteOfDay: normEnd,
      day: resolvedDay,
      weatherKey: resolvedWeather,
      seasonId: resolvedSeason,
      elapsedGameMinutes,
      elapsedGameHours,
      elapsedRealSeconds,
      effectiveSimSeconds,
      secondsPerGameMinute: secPerGameMin,
      sleepRateFactor: rateFactor,
      slicesSimulated,
      ticksSimulated,
      producedByItem,
      depositedByItem,
      totalProduced,
      totalDeposited,
      droppedDueToChestCap,
      cappedByChest,
      chestSummaries,
    };
  }

  function getStats() {
    return {
      tickRateHz: TICK_RATE_HZ,
      tickCount,
      lastTickMs,
      avgTickMs,
      maxTickMs,
      overBudgetTicks,
      budgetMs: TICK_BUDGET_MS,
      playerChunk: { cx: playerChunkX, cz: playerChunkZ },
      beaconAnchors: Array.from(beaconAnchors),
      maxBeaconAnchors: MAX_BEACON_ANCHORS,
      water: waterSim.getStats(),
      power: powerNet.getStats(),
      items: itemTransport.getStats(),
    };
  }

  return {
    TICK_RATE_HZ,
    TICK_INTERVAL_SEC,
    MAX_BEACON_ANCHORS,
    buildGrid,
    powerNet,
    waterSim,
    itemTransport,
    setPlayerPosition,
    addBeaconAnchor,
    removeBeaconAnchor,
    getBeaconAnchors: () => Array.from(beaconAnchors),
    isChunkAnchored,
    getChunkSimFrequency,
    isChunkActiveOnTick,
    registerAnchoredProducer,
    unregisterAnchoredProducer,
    addSleepHook,
    stepTick,
    update,
    simulateSleepElapsed,
    getStats,
  };
}
