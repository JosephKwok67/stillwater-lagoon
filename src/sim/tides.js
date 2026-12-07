/**
 * YOIsland (YourOwnIsland) v4.0-alpha — Twice-Daily Tide Cycle & Weather-Linked Wind Physics (`src/sim/tides.js`).
 *
 * Rules (GDD §5.3 R3 & §5.4):
 *   - Smooth twice-daily ±0.6m tide cycle (12 game-hour period = 720 game minutes).
 *   - Weather-linked wind multiplier (`breezy_clear: 1.5`, `sunny/overcast: 1.0`, `sea_mist: 0.5`,
 *     `sunshower: 1.15`, `snowfall: 1.2`) + smooth diurnal wind vector `(vx, vz)` shared by windmills & ships.
 */

export const MINUTES_PER_DAY = 1440;
export const TIDE_PERIOD_MINUTES = 720; // Twice daily (every 12 game hours)
export const TIDE_AMPLITUDE_M = 0.6;

export const WEATHER_WIND_PROFILES = Object.freeze({
  breezy_clear: Object.freeze({
    id: 'breezy_clear',
    labelZh: '顺风朗晴',
    multiplier: 1.5,
    baseSpeed: 1.5,
    baseHeadingDeg: 45,
    gustAmp: 0.14,
  }),
  sunny: Object.freeze({
    id: 'sunny',
    labelZh: '晴朗微风',
    multiplier: 1.0,
    baseSpeed: 1.0,
    baseHeadingDeg: 65,
    gustAmp: 0.08,
  }),
  overcast: Object.freeze({
    id: 'overcast',
    labelZh: '薄云舒阴',
    multiplier: 1.0,
    baseSpeed: 1.0,
    baseHeadingDeg: 95,
    gustAmp: 0.1,
  }),
  sunshower: Object.freeze({
    id: 'sunshower',
    labelZh: '晴空太阳雨',
    multiplier: 1.15,
    baseSpeed: 1.15,
    baseHeadingDeg: 115,
    gustAmp: 0.18,
  }),
  sea_mist: Object.freeze({
    id: 'sea_mist',
    labelZh: '晨海柔雾',
    multiplier: 0.5,
    baseSpeed: 0.5,
    baseHeadingDeg: 145,
    gustAmp: 0.04,
  }),
  snowfall: Object.freeze({
    id: 'snowfall',
    labelZh: '海滨柔雪',
    multiplier: 1.2,
    baseSpeed: 1.2,
    baseHeadingDeg: 330,
    gustAmp: 0.15,
  }),
  morning: Object.freeze({
    id: 'morning',
    labelZh: '清晨微光',
    multiplier: 0.9,
    baseSpeed: 0.9,
    baseHeadingDeg: 55,
    gustAmp: 0.06,
  }),
  sunset: Object.freeze({
    id: 'sunset',
    labelZh: '黄金日落',
    multiplier: 0.95,
    baseSpeed: 0.95,
    baseHeadingDeg: 245,
    gustAmp: 0.08,
  }),
  night: Object.freeze({
    id: 'night',
    labelZh: '静谧星夜',
    multiplier: 0.85,
    baseSpeed: 0.85,
    baseHeadingDeg: 280,
    gustAmp: 0.05,
  }),
});

const SEASON_WIND_FACTORS = Object.freeze({
  spring: 1.0,
  summer: 1.0,
  autumn: 1.08,
  winter: 1.12,
});

const COMPASS_LABELS = ['北风 N', '东北风 NE', '东风 E', '东南风 SE', '南风 S', '西南风 SW', '西风 W', '西北风 NW'];

export function normalizeMinuteOfDay(minuteOfDay = 0) {
  const n = Number(minuteOfDay);
  if (!Number.isFinite(n)) return 0;
  return ((n % MINUTES_PER_DAY) + MINUTES_PER_DAY) % MINUTES_PER_DAY;
}

export function getCompassLabel(directionDeg) {
  const norm = ((directionDeg % 360) + 360) % 360;
  const idx = Math.round(norm / 45) % 8;
  return COMPASS_LABELS[idx];
}

/**
 * Computes smooth twice-daily tide height in [-0.6, +0.6] meters and tidal flow phase.
 * High tides peak at 03:00 (180m) & 15:00 (900m); low tides trough at 09:00 (540m) & 21:00 (1260m).
 */
export function getTideState(minuteOfDay = 420, day = 1, { lunarShiftPerDay = 0 } = {}) {
  const m = normalizeMinuteOfDay(minuteOfDay);
  const shift = ((Math.max(1, Math.floor(Number(day) || 1)) - 1) * (Number(lunarShiftPerDay) || 0)) % TIDE_PERIOD_MINUTES;
  const shiftedMin = (m - shift + MINUTES_PER_DAY) % TIDE_PERIOD_MINUTES;
  const phaseRad = (2 * Math.PI * shiftedMin) / TIDE_PERIOD_MINUTES;

  const tideHeight = TIDE_AMPLITUDE_M * Math.sin(phaseRad);
  const tideSlope = Math.cos(phaseRad); // > 0 rising, < 0 falling
  const flowStrength = Math.abs(tideSlope);

  let phase = 'high_slack';
  if (tideSlope > 0.15) phase = 'rising';
  else if (tideSlope < -0.15) phase = 'falling';
  else if (tideHeight < 0) phase = 'low_slack';

  const highTideTargets = [(180 + shift) % MINUTES_PER_DAY, (900 + shift) % MINUTES_PER_DAY];
  const lowTideTargets = [(540 + shift) % MINUTES_PER_DAY, (1260 + shift) % MINUTES_PER_DAY];

  const findNext = (targets) => {
    let bestDelta = MINUTES_PER_DAY + 1;
    let bestTarget = targets[0];
    for (const t of targets) {
      let delta = t - m;
      if (delta <= 0) delta += MINUTES_PER_DAY;
      if (delta < bestDelta) {
        bestDelta = delta;
        bestTarget = t;
      }
    }
    return bestTarget;
  };

  return {
    minuteOfDay: m,
    tideHeight,
    amplitude: TIDE_AMPLITUDE_M,
    phaseRad,
    tideSlope,
    flowStrength,
    phase,
    isHighTide: tideHeight >= 0.35,
    isLowTide: tideHeight <= -0.35,
    intertidalExposed: tideHeight <= -0.25,
    nextHighTideMinute: findNext(highTideTargets),
    nextLowTideMinute: findNext(lowTideTargets),
  };
}

/**
 * Computes weather-linked wind multiplier, speed, and smooth 2D wind direction vector.
 */
export function getWindState(weatherKey = 'sunny', minuteOfDay = 420, seasonId = null) {
  const m = normalizeMinuteOfDay(minuteOfDay);
  const profile = WEATHER_WIND_PROFILES[weatherKey] || WEATHER_WIND_PROFILES.sunny;
  const seasonFactor = seasonId && SEASON_WIND_FACTORS[seasonId] ? SEASON_WIND_FACTORS[seasonId] : 1.0;

  const multiplier = Number((profile.multiplier * seasonFactor).toFixed(4));
  const diurnalDriftDeg = 18 * Math.sin((2 * Math.PI * m) / MINUTES_PER_DAY);
  const directionDeg = (((profile.baseHeadingDeg + diurnalDriftDeg) % 360) + 360) % 360;
  const directionRad = (directionDeg * Math.PI) / 180;
  const speed = multiplier;
  const vx = Math.sin(directionRad) * speed;
  const vz = -Math.cos(directionRad) * speed;

  return {
    weatherKey: profile.id,
    weatherLabelZh: profile.labelZh,
    multiplier,
    speed,
    seasonFactor,
    directionDeg,
    directionRad,
    vx,
    vz,
    compassLabel: getCompassLabel(directionDeg),
  };
}

export function getEnvironmentAt({ minuteOfDay = 420, day = 1, weatherKey = 'sunny', seasonId = null } = {}) {
  const m = normalizeMinuteOfDay(minuteOfDay);
  return {
    minuteOfDay: m,
    day: Math.max(1, Math.floor(Number(day) || 1)),
    weatherKey,
    seasonId,
    tide: getTideState(m, day),
    wind: getWindState(weatherKey, m, seasonId),
  };
}
