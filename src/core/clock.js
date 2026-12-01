import { getDailyForecast, WEATHER_LABELS } from './worldRng.js';
import { getCalendarDayContext, WEATHER_CATALOG } from '../systems/seasonSystem.js';

/**
 * Cozy In-Game Day Clock (1 full game day ≈ 20 real minutes -> 1.2 game-min / real-sec).
 * Phases:
 *   morning : 06:00 - 09:59 (360..599)   -> 'morning' (or wet/snowy morning weather when sunshower/snowfall/sea_mist)
 *   day     : 10:00 - 16:59 (600..1019)  -> authoritative deterministic calendarWeather
 *   sunset  : 17:00 - 19:59 (1020..1199) -> 'sunset'
 *   night   : 20:00 - 05:59 (1200..1439 & 0..359) -> 'night'
 *
 * Dual-Track Isolation (per `docs/SYSTEM_FLOW_ARCHITECTURE.md`):
 *   - `calendarContext`: Authoritative simulation truth derived solely from (worldSeed, day).
 *     Drives farm watering, fish runs, daily requests, workshops, and maritime trade.
 *   - `visualPresetOverride`: Purely visual look-dev preview picked by player in the weather drawer.
 *     NEVER mutates `calendarContext`, NEVER shifts `minuteFloat` across market hours, and
 *     NEVER freezes natural 07:00 / 18:00 economic settlement!
 */
export const PHASE_LABELS = {
  morning: '清晨',
  day: '白昼',
  sunset: '黄昏',
  night: '星夜',
};

export const PHASE_ICONS = {
  morning: '🌅',
  day: '☀️',
  sunset: '🌇',
  night: '🌙',
};

export function getPhaseForMinute(minuteOfDay) {
  const m = ((minuteOfDay % 1440) + 1440) % 1440;
  if (m >= 360 && m < 600) return 'morning';
  if (m >= 600 && m < 1020) return 'day';
  if (m >= 1020 && m < 1200) return 'sunset';
  return 'night';
}

export function formatClockTime(minuteOfDay) {
  const m = Math.floor(((minuteOfDay % 1440) + 1440) % 1440);
  const hh = String(Math.floor(m / 60)).padStart(2, '0');
  const mm = String(m % 60).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function createGameClock({ gameState, eventBus, speciesCatalog = [] }) {
  // 1440 game mins / 1200 real secs (20 min/day) = 1.2 game-minutes per real second
  const GAME_MINS_PER_SEC = 1.2;

  let minuteFloat = Number(gameState.data.clock?.minuteOfDay);
  if (!Number.isFinite(minuteFloat)) minuteFloat = 420; // 07:00 AM
  let visualPresetOverride = null; // pure visual look-dev override (never alters gameplay truth!)
  let currentPhase = getPhaseForMinute(minuteFloat);
  let tickAccum = 0;
  let saveAccum = 0;

  function getTodayCalendarContext() {
    return getCalendarDayContext(gameState.data.worldSeed, gameState.data.day);
  }

  function getTodayForecast() {
    return getDailyForecast(gameState.data.worldSeed, gameState.data.day, speciesCatalog);
  }

  function getTomorrowForecast() {
    return getDailyForecast(gameState.data.worldSeed, gameState.data.day + 1, speciesCatalog);
  }

  function getPresetForPhase(phase, ctx = getTodayCalendarContext()) {
    const cw = ctx.calendarWeather || 'sunny';
    if (phase === 'night') return 'night';
    if (phase === 'sunset') return 'sunset';
    if (phase === 'morning') {
      // Distinctive seasonal morning phenomena show right at dawn so players feel the weather immediately!
      if (cw === 'sunshower' || cw === 'sea_mist' || cw === 'snowfall') return cw;
      return 'morning';
    }
    return cw;
  }

  function buildPayload() {
    const ctx = getTodayCalendarContext();
    const min = Math.floor(((minuteFloat % 1440) + 1440) % 1440);
    const phase = getPhaseForMinute(min);
    const autoWeather = getPresetForPhase(phase, ctx);
    const activeVisualWeather = visualPresetOverride || autoWeather;
    const cwMeta = WEATHER_CATALOG[ctx.calendarWeather] || WEATHER_CATALOG.sunny;
    return {
      day: gameState.data.day,
      minuteOfDay: min,
      timeText: formatClockTime(min),
      phase,
      phaseLabel: PHASE_LABELS[phase],
      phaseIcon: phase === 'day' ? cwMeta.icon : PHASE_ICONS[phase],
      autoWeather,
      activeVisualWeather,
      calendarWeather: ctx.calendarWeather,
      calendarWeatherLabel: ctx.calendarWeatherLabel,
      calendarContext: ctx,
      season: ctx.season,
      weatherLabel: WEATHER_LABELS[activeVisualWeather] || ctx.calendarWeatherLabel,
      autoAdvance: gameState.data.clock?.autoAdvance !== false,
      manualLocked: Boolean(visualPresetOverride),
      visualOverride: visualPresetOverride,
    };
  }

  function syncMinuteToState(save = false) {
    const min = Math.floor(((minuteFloat % 1440) + 1440) % 1440);
    gameState.setClockMinute(min, save);
  }

  /**
   * Pure visual weather preview pick (drawer or photo mood preview).
   * STRICT DUAL-TRACK ISOLATION: never alters `calendarContext`, never jumps clock across
   * 18:00 market close, and never triggers rain watering or market changes!
   */
  function notifyManualWeatherPick(presetKey) {
    visualPresetOverride = presetKey || null;
    eventBus.emit('clock:tick', buildPayload());
  }

  function clearVisualWeatherPreview() {
    if (!visualPresetOverride) return;
    visualPresetOverride = null;
    const payload = buildPayload();
    eventBus.emit('clock:tick', payload);
    eventBus.emit('clock:phaseChanged', {
      prevPhase: currentPhase,
      nextPhase: payload.phase,
      weatherPreset: payload.autoWeather,
      day: payload.day,
      calendarContext: payload.calendarContext,
    });
  }

  function setAutoAdvance(enabled) {
    gameState.setClockAutoAdvance(Boolean(enabled));
    if (enabled) visualPresetOverride = null;
    eventBus.emit('clock:tick', buildPayload());
  }

  /**
   * Advances peacefully to Day+1 at 07:00 AM (called during bed sleep transition).
   * Emits `day:ended` for previous day and `day:started` for the new morning!
   */
  function advanceToNextMorning() {
    const endedSummary = gameState.getDailySummarySnapshot();
    eventBus.emit('day:ended', endedSummary);

    visualPresetOverride = null;
    minuteFloat = 420; // 07:00 AM
    currentPhase = 'morning';
    const nextDay = gameState.data.day + 1;
    const forecast = getDailyForecast(gameState.data.worldSeed, nextDay, speciesCatalog);
    const morningPreset = getPresetForPhase('morning', forecast.calendarContext);

    gameState.advanceCalendarDay(morningPreset, 420);
    const payload = buildPayload();
    eventBus.emit('clock:tick', payload);
    eventBus.emit('day:started', {
      day: nextDay,
      forecast,
      calendarContext: forecast.calendarContext,
      weather: morningPreset,
      fromSleep: true,
    });
    return { day: nextDay, forecast, weather: morningPreset };
  }

  function update(dt, paused = false) {
    if (paused) return;
    if (gameState.data.clock?.autoAdvance === false) return;

    minuteFloat += Math.min(dt, 0.05) * GAME_MINS_PER_SEC;
    if (minuteFloat >= 1440) {
      // BUG #4 FIX: Always close yesterday's evening settlement cleanly BEFORE rolling into Day+1!
      const endedSummary = gameState.getDailySummarySnapshot();
      eventBus.emit('day:ended', endedSummary);

      minuteFloat -= 1440;
      visualPresetOverride = null;
      const nextDay = gameState.data.day + 1;
      const forecast = getDailyForecast(gameState.data.worldSeed, nextDay, speciesCatalog);
      gameState.advanceCalendarDay(gameState.data.weather, Math.floor(minuteFloat));
      eventBus.emit('day:started', {
        day: nextDay,
        forecast,
        calendarContext: forecast.calendarContext,
        weather: gameState.data.weather,
        fromSleep: false,
      });
    }

    tickAccum += dt;
    saveAccum += dt;
    if (tickAccum >= 1.0) {
      tickAccum = 0;
      const nextPhase = getPhaseForMinute(minuteFloat);
      syncMinuteToState(saveAccum >= 15.0);
      if (saveAccum >= 15.0) saveAccum = 0;

      const payload = buildPayload();
      eventBus.emit('clock:tick', payload);

      if (nextPhase !== currentPhase) {
        const prevPhase = currentPhase;
        currentPhase = nextPhase;
        if (!visualPresetOverride) {
          eventBus.emit('clock:phaseChanged', {
            prevPhase,
            nextPhase,
            weatherPreset: payload.autoWeather,
            day: payload.day,
            calendarContext: payload.calendarContext,
          });
        }
      }
    }
  }

  /**
   * Advances clock cleanly to 07:00 AM of the CURRENT day when awake past midnight (00:00..06:59)
   * without skipping an extra calendar day.
   */
  function advanceToMorningToday() {
    visualPresetOverride = null;
    minuteFloat = 420;
    currentPhase = 'morning';
    const ctx = getTodayCalendarContext();
    const morningPreset = getPresetForPhase('morning', ctx);
    gameState.setWeather(morningPreset, false);
    syncMinuteToState(true);
    const payload = buildPayload();
    eventBus.emit('clock:tick', payload);
    eventBus.emit('clock:phaseChanged', {
      prevPhase: 'night',
      nextPhase: 'morning',
      weatherPreset: morningPreset,
      day: payload.day,
      calendarContext: ctx,
    });
    return payload;
  }

  /**
   * Advances clock cleanly to 18:00 (sunset / evening market close) of the current day
   * so trading players can settle today's orders & launch ships immediately when ready.
   */
  function advanceToEvening() {
    visualPresetOverride = null;
    minuteFloat = 1080;
    const prev = currentPhase;
    currentPhase = 'sunset';
    gameState.setWeather('sunset', false);
    syncMinuteToState(true);
    const payload = buildPayload();
    eventBus.emit('clock:tick', payload);
    eventBus.emit('clock:phaseChanged', {
      prevPhase: prev,
      nextPhase: 'sunset',
      weatherPreset: 'sunset',
      day: payload.day,
      calendarContext: payload.calendarContext,
    });
    return payload;
  }

  return {
    update,
    getState: buildPayload,
    getTodayCalendarContext,
    getTodayForecast,
    getTomorrowForecast,
    notifyManualWeatherPick,
    clearVisualWeatherPreview,
    setAutoAdvance,
    advanceToNextMorning,
    advanceToMorningToday,
    advanceToEvening,
  };
}
