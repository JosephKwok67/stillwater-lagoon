import { getDailyForecast, WEATHER_LABELS } from './worldRng.js';

/**
 * Cozy In-Game Day Clock (1 full game day ≈ 20 real minutes -> 1.2 game-min / real-sec).
 * Phases:
 *   morning : 06:00 - 09:59 (360..599)   -> 'morning'
 *   day     : 10:00 - 16:59 (600..1019)  -> deterministic daily weather ('sunny' | 'overcast')
 *   sunset  : 17:00 - 19:59 (1020..1199) -> 'sunset'
 *   night   : 20:00 - 05:59 (1200..1439 & 0..359) -> 'night'
 *
 * Emits `clock:tick` at ~1 Hz (zero per-frame GC) and `clock:phaseChanged` on phase transitions.
 * Respects manual weather overrides so players can always freely experiment with look-dev presets!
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
  let manualWeatherLock = false;
  let currentPhase = getPhaseForMinute(minuteFloat);
  let tickAccum = 0;
  let saveAccum = 0;

  function getTodayForecast() {
    return getDailyForecast(gameState.data.worldSeed, gameState.data.day, speciesCatalog);
  }

  function getTomorrowForecast() {
    return getDailyForecast(gameState.data.worldSeed, gameState.data.day + 1, speciesCatalog);
  }

  function getPresetForPhase(phase, forecast = getTodayForecast()) {
    if (phase === 'morning') return 'morning';
    if (phase === 'sunset') return 'sunset';
    if (phase === 'night') return 'night';
    return forecast.dayWeather || 'sunny';
  }

  function buildPayload() {
    const forecast = getTodayForecast();
    const min = Math.floor(((minuteFloat % 1440) + 1440) % 1440);
    const phase = getPhaseForMinute(min);
    const autoWeather = getPresetForPhase(phase, forecast);
    return {
      day: gameState.data.day,
      minuteOfDay: min,
      timeText: formatClockTime(min),
      phase,
      phaseLabel: PHASE_LABELS[phase],
      phaseIcon: phase === 'day' && forecast.dayWeather === 'overcast' ? '☁️' : PHASE_ICONS[phase],
      autoWeather,
      weatherLabel: WEATHER_LABELS[gameState.data.weather] || WEATHER_LABELS[autoWeather],
      autoAdvance: gameState.data.clock?.autoAdvance !== false,
      manualLocked: manualWeatherLock,
    };
  }

  function syncMinuteToState(save = false) {
    const min = Math.floor(((minuteFloat % 1440) + 1440) % 1440);
    gameState.setClockMinute(min, save);
  }

  /**
   * Called when player manually picks a weather preset (panel or Captain Haibo).
   * Temporarily locks auto-weather transition until next morning or auto-clock re-enable.
   */
  function notifyManualWeatherPick(presetKey) {
    manualWeatherLock = true;
    // Align displayed clock smoothly to match chosen atmosphere so HUD feels cohesive
    if (presetKey === 'morning') minuteFloat = 450; // 07:30
    else if (presetKey === 'sunny' || presetKey === 'overcast') minuteFloat = 780; // 13:00
    else if (presetKey === 'sunset') minuteFloat = 1080; // 18:00
    else if (presetKey === 'night') minuteFloat = 1290; // 21:30
    currentPhase = getPhaseForMinute(minuteFloat);
    syncMinuteToState(true);
    eventBus.emit('clock:tick', buildPayload());
  }

  function setAutoAdvance(enabled) {
    gameState.setClockAutoAdvance(Boolean(enabled));
    if (enabled) manualWeatherLock = false;
    eventBus.emit('clock:tick', buildPayload());
  }

  /**
   * Advances peacefully to Day+1 at 07:00 AM (called during bed sleep transition).
   * Emits `day:ended` for previous day and `day:started` for the new morning!
   */
  function advanceToNextMorning() {
    const endedSummary = gameState.getDailySummarySnapshot();
    eventBus.emit('day:ended', endedSummary);

    manualWeatherLock = false;
    minuteFloat = 420; // 07:00 AM
    currentPhase = 'morning';
    const nextDay = gameState.data.day + 1;
    const forecast = getDailyForecast(gameState.data.worldSeed, nextDay, speciesCatalog);
    const morningPreset = 'morning';

    gameState.advanceCalendarDay(morningPreset, 420);
    const payload = buildPayload();
    eventBus.emit('clock:tick', payload);
    eventBus.emit('day:started', {
      day: nextDay,
      forecast,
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
      minuteFloat -= 1440;
      // Gentle midnight rollover without jolting player out of their cozy night session
      manualWeatherLock = false;
      const nextDay = gameState.data.day + 1;
      const forecast = getDailyForecast(gameState.data.worldSeed, nextDay, speciesCatalog);
      gameState.advanceCalendarDay(gameState.data.weather, Math.floor(minuteFloat));
      eventBus.emit('day:started', {
        day: nextDay,
        forecast,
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
        if (!manualWeatherLock) {
          eventBus.emit('clock:phaseChanged', {
            prevPhase,
            nextPhase,
            weatherPreset: payload.autoWeather,
            day: payload.day,
          });
        }
      }
    }
  }

  /**
   * Advances clock cleanly to 07:00 AM of the CURRENT day when the player is awake past midnight (00:00..06:59)
   * without skipping an extra calendar day.
   */
  function advanceToMorningToday() {
    manualWeatherLock = false;
    minuteFloat = 420;
    currentPhase = 'morning';
    gameState.setWeather('morning', false);
    syncMinuteToState(true);
    const payload = buildPayload();
    eventBus.emit('clock:tick', payload);
    eventBus.emit('clock:phaseChanged', {
      prevPhase: 'night',
      nextPhase: 'morning',
      weatherPreset: 'morning',
      day: payload.day,
    });
    return payload;
  }

  /**
   * Advances clock cleanly to 18:00 (sunset / evening market close) of the current day
   * so trading players can settle today's orders & launch ships immediately when ready.
   */
  function advanceToEvening() {
    manualWeatherLock = false;
    minuteFloat = 1080;
    const prev = currentPhase;
    currentPhase = 'sunset';
    gameState.setWeather('sunset', false);
    syncMinuteToState(true);
    const payload = buildPayload();
    eventBus.emit('clock:tick', payload);
    if (prev !== 'sunset') {
      eventBus.emit('clock:phaseChanged', {
        prevPhase: prev,
        nextPhase: 'sunset',
        weatherPreset: 'sunset',
        day: payload.day,
      });
    }
    return payload;
  }

  return {
    update,
    getState: buildPayload,
    getTodayForecast,
    getTomorrowForecast,
    notifyManualWeatherPick,
    setAutoAdvance,
    advanceToNextMorning,
    advanceToMorningToday,
    advanceToEvening,
  };
}
