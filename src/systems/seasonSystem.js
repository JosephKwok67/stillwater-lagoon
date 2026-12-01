import { mulberry32 } from '../noise.js';

/**
 * Stillwater Archipelago 30-Day Seasonal Calendar, 6-Weather Probability Matrix &
 * Causal System Truth Engine (`src/systems/seasonSystem.js`).
 *
 * Strictly implements the DAG architecture in `docs/SYSTEM_FLOW_ARCHITECTURE.md`:
 *   - 30 days / season, 120 days / full year (Spring -> Summer -> Autumn -> Winter)
 *   - Pure deterministic function of (worldSeed, day) -> immutable CalendarDayContext
 *   - Visual look-dev overrides NEVER mutate CalendarDayContext or gameplay rules
 *   - Zero-wither crop policy + zero-bankruptcy winter safety + exact preservation of
 *     `tools/verify_economy_v2.mjs` baseline calibration tests (Day 1..5)
 */

export const DAYS_PER_SEASON = 30;
export const SEASON_ORDER = ['spring', 'summer', 'autumn', 'winter'];
export const DAYS_PER_YEAR = DAYS_PER_SEASON * SEASON_ORDER.length; // 120

export const WEATHER_CATALOG = {
  sunny: {
    id: 'sunny',
    labelZh: '晴朗微风',
    icon: '☀️',
    isWet: false,
    isSnow: false,
    farmHintZh: '阳光充足：向阳樱桃番茄收获额外 +1；夏季林盐站晒盐 +1',
    tradeHintZh: '海面平顺，常规稳态航运',
    fishHintZh: '全水域鱼群舒心游弋',
  },
  breezy_clear: {
    id: 'breezy_clear',
    labelZh: '顺风朗晴',
    icon: '🌬️',
    isWet: false,
    isSnow: false,
    farmHintZh: '顺风晴好：海风黄金麦收获概率双穗，风车磨坊加工费 -15%',
    tradeHintZh: '顺风省帆：今日启航商船固定运费 -25%！',
    fishHintZh: '远洋大型鱼群乘风活跃 +12%',
  },
  sunshower: {
    id: 'sunshower',
    labelZh: '晴空太阳雨',
    icon: '🌦️',
    isWet: true,
    isSnow: false,
    farmHintZh: '清晨太阳雨已自动浇透全部未成熟菜地（免浇水！）',
    tradeHintZh: '天然冰鲜：今日静水生鲜类（F）出口税全免！',
    fishHintZh: '浅湾与淡水鱼欢跃，咬钩提速 +15%',
  },
  sea_mist: {
    id: 'sea_mist',
    labelZh: '晨海柔雾',
    icon: '🌫️',
    isWet: false,
    isSnow: false,
    farmHintZh: '露水润泽：海盐甜萝卜与星露月光莓收获额外 +1',
    tradeHintZh: '柔雾静航：精品类（L）远港稀缺感微升',
    fishHintZh: '礁石鱼与头足类悄悄靠近浅礁 +15%',
  },
  overcast: {
    id: 'overcast',
    labelZh: '薄云舒阴',
    icon: '☁️',
    isWet: false,
    isSnow: false,
    farmHintZh: '气候温和，全岛作物稳态生长',
    tradeHintZh: '平稳海况，四港报价稳健运行',
    fishHintZh: '中水礁区鱼群平稳活跃',
  },
  snowfall: {
    id: 'snowfall',
    labelZh: '海滨柔雪',
    icon: '❄️',
    isWet: false,
    isSnow: true,
    farmHintZh: '融雪润土：耐寒甜萝卜与月光莓自动微润免浇水，霜甜增产 +1',
    tradeHintZh: '暖舱补贴：发往白崖/王都的食品类（K）运费 -20%！',
    fishHintZh: '深海与夜光珍稀鱼全天微升活跃',
  },
  // Time-of-day display labels (still used for dawn/dusk/night atmosphere)
  morning: { id: 'morning', labelZh: '清晨微光', icon: '🌅', isWet: false, isSnow: false },
  sunset: { id: 'sunset', labelZh: '黄金日落', icon: '🌇', isWet: false, isSnow: false },
  night: { id: 'night', labelZh: '静谧星夜', icon: '🌙', isWet: false, isSnow: false },
};

export const SEASON_SPECS = {
  spring: {
    id: 'spring',
    nameZh: '春 · 海樱季',
    shortZh: '春',
    icon: '🌸',
    festivalDay: 28,
    festivalId: 'festival_spring_sakura',
    festivalNameZh: '海樱开港祭',
    festivalDescZh: '中央广场挂满樱色彩旗，岛民齐聚共庆开港春汛！赠礼好感 ×1.5，领取春祭徽章与装饰章。',
    peakCrops: ['wheat', 'radish'],
    summaryZh: '春雨润土省水，黄金麦丰产、海盐甜萝卜 1 日速熟；珊瑚港春麻平价，适合造帆索扩船队。',
    tradeHeadlineZh: '🌸 春汛商风：王都与静水鲜鱼/萝卜需求升温，珊瑚港麻纤维丰产低价',
    weatherWeights: [
      ['sunny', 0.38],
      ['breezy_clear', 0.14],
      ['sunshower', 0.26],
      ['sea_mist', 0.12],
      ['overcast', 0.10],
    ],
  },
  summer: {
    id: 'summer',
    nameZh: '夏 · 碧海季',
    shortZh: '夏',
    icon: '🌻',
    festivalDay: 28,
    festivalId: 'festival_summer_fireworks',
    festivalNameZh: '星夜流萤花火会',
    festivalDescZh: '夜幕降临后北峰外海绽放吉卜力水粉花火！赠礼好感 ×1.5，点亮夏夜花火徽章。',
    peakCrops: ['tomato'],
    summaryZh: '烈阳顺风多，樱桃番茄连番爆产，晴日林盐站额外晒出 +1 海盐；外海大物与罐头贸易迎来高峰。',
    tradeHeadlineZh: '🌻 碧海商风：白崖与珊瑚港高价收购番茄/海鲜罐头/浓汤，顺风天运费立减 25%',
    weatherWeights: [
      ['sunny', 0.46],
      ['breezy_clear', 0.22],
      ['sunshower', 0.14],
      ['sea_mist', 0.06],
      ['overcast', 0.12],
    ],
  },
  autumn: {
    id: 'autumn',
    nameZh: '秋 · 金穗季',
    shortZh: '秋',
    icon: '🍁',
    festivalDay: 28,
    festivalId: 'festival_autumn_harvest',
    festivalNameZh: '金麦丰收烘焙节',
    festivalDescZh: '麦香与枫叶飘满石板广场，风车与烘焙窑暖意融融！赠礼好感 ×1.5，收获丰收金穗徽章。',
    peakCrops: ['wheat', 'moonberry'],
    summaryZh: '金麦丰产 + 星露月光莓 2 日速熟；王都学士港重金求购麦面包与星露果酱，回程进玻璃工具升级 PM2。',
    tradeHeadlineZh: '🍁 金穗商风：王都与白崖高价囤粮收星露果酱与麦面包，航运黄金季开启',
    weatherWeights: [
      ['sunny', 0.34],
      ['breezy_clear', 0.24],
      ['sunshower', 0.10],
      ['sea_mist', 0.20],
      ['overcast', 0.12],
    ],
  },
  winter: {
    id: 'winter',
    nameZh: '冬 · 暖灯季',
    shortZh: '冬',
    icon: '❄️',
    festivalDay: 28,
    festivalId: 'festival_winter_lantern',
    festivalNameZh: '暖灯归航夜',
    festivalDescZh: '全岛挂起暖金灯笼迎商船归港，小满熬好滚烫海鲜浓汤！赠礼好感 ×1.5，点亮暖灯徽章。',
    peakCrops: ['radish', 'moonberry'],
    summaryZh: '海滨柔雪滋养霜甜萝卜与月光莓（零枯死、黄金麦稳产保底）；热汤/烟熏鱼/果酱在白崖与王都迎来溢价！',
    tradeHeadlineZh: '❄️ 暖冬商风：白崖与王都渴求热汤/烟熏鱼/果酱，柔雪天食品暖舱运费 -20%',
    weatherWeights: [
      ['sunny', 0.26],
      ['breezy_clear', 0.12],
      ['sea_mist', 0.16],
      ['overcast', 0.18],
      ['snowfall', 0.28],
    ],
  },
};

function hashSeed(worldSeed, day, salt) {
  let h = (Number(worldSeed) || 20261129) ^ Math.imul(Number(day) || 1, 0x9e3779b1);
  const s = String(salt);
  for (let i = 0; i < s.length; i++) {
    h = Math.imul(h ^ s.charCodeAt(i), 0x85ebca6b);
    h = (h ^ (h >>> 13)) >>> 0;
  }
  return mulberry32(h >>> 0);
}

/**
 * Pure 30-day Stardew-style seasonal calendar lookup.
 */
export function getSeasonInfo(day = 1) {
  const safeDay = Math.max(1, Math.floor(Number(day) || 1));
  const zeroIdx = safeDay - 1;
  const year = Math.floor(zeroIdx / DAYS_PER_YEAR) + 1;
  const dayOfYear = (zeroIdx % DAYS_PER_YEAR) + 1;
  const seasonIndex = Math.floor((dayOfYear - 1) / DAYS_PER_SEASON);
  const seasonId = SEASON_ORDER[seasonIndex] || 'spring';
  const dayOfSeason = ((dayOfYear - 1) % DAYS_PER_SEASON) + 1;
  const spec = SEASON_SPECS[seasonId];
  const nextSeasonId = SEASON_ORDER[(seasonIndex + 1) % SEASON_ORDER.length];
  const nextSpec = SEASON_SPECS[nextSeasonId];

  return {
    day: safeDay,
    year,
    dayOfYear,
    seasonIndex,
    seasonId,
    nameZh: spec.nameZh,
    shortZh: spec.shortZh,
    icon: spec.icon,
    dayOfSeason,
    daysPerSeason: DAYS_PER_SEASON,
    daysUntilNextSeason: DAYS_PER_SEASON - dayOfSeason,
    nextSeasonId,
    nextSeasonNameZh: nextSpec.nameZh,
    isSeasonStart: dayOfSeason === 1,
    isMidSeasonMarket: dayOfSeason === 14,
    isFestivalDay: dayOfSeason === spec.festivalDay,
    isPreTransition: dayOfSeason >= DAYS_PER_SEASON - 1,
    dateBadgeZh: `第${year}年 · ${spec.shortZh}${dayOfSeason}日`,
    spec,
  };
}

function rollRawSeasonWeather(worldSeed, day) {
  const info = getSeasonInfo(day);
  // Day 1 welcome morning, Day 5 maiden schooner voyage, and every Festival Day (D28) stay clear & sunny!
  if (info.day === 1 || info.day === 5 || info.isFestivalDay) return 'sunny';

  const rng = hashSeed(worldSeed, info.day, 'season_weather_v2');
  const roll = rng();
  let acc = 0;
  const weights = info.spec.weatherWeights;
  for (let i = 0; i < weights.length; i++) {
    acc += weights[i][1];
    if (roll <= acc) return weights[i][0];
  }
  return weights[0][0];
}

function isGloomyWeather(w) {
  return w === 'sunshower' || w === 'sea_mist' || w === 'overcast' || w === 'snowfall';
}

/**
 * Deterministic calendar weather with Anti-Streak Guard (never >3 consecutive rain/mist/snow/overcast days).
 */
export function getCalendarWeather(worldSeed, day = 1) {
  const safeDay = Math.max(1, Math.floor(Number(day) || 1));
  const raw = rollRawSeasonWeather(worldSeed, safeDay);
  if (!isGloomyWeather(raw) || safeDay <= 3) return raw;

  // Check if the previous 3 consecutive days were all gloomy; if so, gift a sunny/breezy break!
  if (
    isGloomyWeather(rollRawSeasonWeather(worldSeed, safeDay - 1)) &&
    isGloomyWeather(rollRawSeasonWeather(worldSeed, safeDay - 2)) &&
    isGloomyWeather(rollRawSeasonWeather(worldSeed, safeDay - 3))
  ) {
    return safeDay % 2 === 0 ? 'breezy_clear' : 'sunny';
  }
  return raw;
}

/**
 * Single immutable source of truth for any calendar day (worldSeed, day).
 */
export function getCalendarDayContext(worldSeed, day = 1) {
  const season = getSeasonInfo(day);
  const calendarWeather = getCalendarWeather(worldSeed, season.day);
  const weatherMeta = WEATHER_CATALOG[calendarWeather] || WEATHER_CATALOG.sunny;

  return Object.freeze({
    day: season.day,
    worldSeed: Number(worldSeed) || 20261129,
    season,
    seasonId: season.seasonId,
    calendarWeather,
    calendarWeatherLabel: weatherMeta.labelZh,
    weatherIcon: weatherMeta.icon,
    weatherMeta,
    isFestivalDay: season.isFestivalDay,
    festival: season.isFestivalDay
      ? {
          id: season.spec.festivalId,
          nameZh: season.spec.festivalNameZh,
          descZh: season.spec.festivalDescZh,
          seasonId: season.seasonId,
          year: season.year,
        }
      : null,
  });
}

/**
 * Crop seasonal & weather behavior (Zero-Wither Cozy Guarantee!).
 */
export function getCropSeasonStatus(cropId, seasonId = 'spring', calendarWeather = 'sunny') {
  let tier = 'normal';
  let labelZh = '常态生长';
  let growDaysDelta = 0;
  let harvestBonus = 0;
  let weatherBonus = 0;
  let weatherNote = '';

  if (cropId === 'wheat') {
    if (seasonId === 'spring' || seasonId === 'autumn') {
      tier = 'peak';
      labelZh = '当季旺产 (+1)';
      harvestBonus = 1;
    } else {
      labelZh = '四季稳产';
    }
    if (calendarWeather === 'breezy_clear') {
      weatherBonus = 1;
      weatherNote = '顺风双穗 +1';
    }
  } else if (cropId === 'radish') {
    if (seasonId === 'spring') {
      tier = 'peak';
      labelZh = '春季速熟 (1天)';
      growDaysDelta = -1;
    } else if (seasonId === 'winter') {
      tier = 'peak';
      labelZh = '冬霜甘甜 (+1)';
      harvestBonus = 1;
    }
    if (calendarWeather === 'sea_mist' || calendarWeather === 'snowfall') {
      weatherBonus = 1;
      weatherNote = calendarWeather === 'snowfall' ? '霜雪增甜 +1' : '海雾润脆 +1';
    }
  } else if (cropId === 'tomato') {
    if (seasonId === 'summer') {
      tier = 'peak';
      labelZh = '盛夏爆产 (+1)';
      harvestBonus = 1;
    } else if (seasonId === 'winter') {
      tier = 'cool';
      labelZh = '冬日慢熟 (+1天, 不枯死)';
      growDaysDelta = 1;
    }
    if (calendarWeather === 'sunny' || calendarWeather === 'breezy_clear') {
      weatherBonus = 1;
      weatherNote = '暖阳丰果 +1';
    }
  } else if (cropId === 'moonberry') {
    if (seasonId === 'autumn' || seasonId === 'winter') {
      tier = 'peak';
      labelZh = '露霜速熟 (2天)';
      growDaysDelta = -1;
    }
    if (calendarWeather === 'sea_mist' || calendarWeather === 'snowfall') {
      weatherBonus = 1;
      weatherNote = calendarWeather === 'snowfall' ? '星雪凝露 +1' : '晨雾丰浆 +1';
    }
  }

  const rainAutoWater = calendarWeather === 'sunshower';
  const snowAutoMoist = calendarWeather === 'snowfall' && (cropId === 'radish' || cropId === 'moonberry');

  return {
    cropId,
    seasonId,
    tier,
    labelZh,
    growDaysDelta,
    harvestBonus,
    weatherBonus,
    weatherNote,
    rainAutoWater,
    snowAutoMoist,
  };
}

/**
 * Seasonal 4-port demand/supply pulse table (`deltaD` positive = higher demand/price, negative = richer supply/cheaper).
 * Strictly preserves `tools/verify_economy_v2.mjs` Test 1 (`ship_rigging`) & Test 2 (`coral_port.crop_wheat`) in Spring!
 * Every pulse flows inside `economyEngine.js`'s ±0.12 daily damping & [0.70, 1.45] bounds.
 */
const SEASON_PORT_PULSES = {
  spring: {
    stillwater: { crop_radish: 0.12, fresh_fish: 0.10 },
    coral_port: { hemp_fiber: -0.18, fresh_fish: 0.14, crop_radish: 0.12 },
    whitecliff: { timber: 0.12 },
    royal_port: { crop_radish: 0.16, pearl_craft: 0.14, artisan_bread: 0.10 },
  },
  summer: {
    stillwater: { sea_salt: -0.14, crop_tomato: -0.12 },
    coral_port: { crop_tomato: 0.20, canned_seafood: 0.18, coral_spice: -0.14 },
    whitecliff: { crop_tomato: 0.18, seafood_chowder: 0.16, canned_seafood: 0.18 },
    royal_port: { pearl_craft: 0.16, seafood_chowder: 0.14 },
  },
  autumn: {
    stillwater: { crop_wheat: -0.12, crop_moonberry: -0.12 },
    coral_port: { artisan_bread: 0.16, timber: 0.12 },
    whitecliff: { artisan_bread: 0.20, smoked_fish: 0.14, timber: 0.16 },
    royal_port: { moonberry_jam: 0.24, artisan_bread: 0.18, glass_tools: -0.14 },
  },
  winter: {
    stillwater: { seafood_chowder: 0.16, smoked_fish: 0.14 },
    coral_port: { crop_radish: 0.22, glass_tools: 0.14, coral_spice: -0.14 },
    whitecliff: { smoked_fish: 0.22, seafood_chowder: 0.22, moonberry_jam: 0.16 },
    royal_port: { moonberry_jam: 0.24, seafood_chowder: 0.20, coral_spice: 0.18 },
  },
};

export function getSeasonalPortPulse(seasonId, portId, goodId, calendarWeather = 'sunny', goodCategory = null) {
  let delta = SEASON_PORT_PULSES[seasonId]?.[portId]?.[goodId] || 0;
  // Gentle misty luxury scarcity in non-home ports
  if (calendarWeather === 'sea_mist' && portId !== 'stillwater' && goodCategory === 'L') {
    delta += 0.08;
  }
  return delta;
}

/**
 * Weather-driven maritime shipping perks (purely positive, transparent in voyage estimator!).
 */
export function getWeatherVoyageModifiers(calendarWeather, fromPort, toPort, items = [], goodsById = {}) {
  let freightMultiplier = 1.0;
  let exemptFreshExportTax = false;
  const labels = [];

  if (calendarWeather === 'breezy_clear') {
    freightMultiplier *= 0.75;
    labels.push('顺风朗晴：固定运费 -25%');
  }

  if (calendarWeather === 'sunshower' && fromPort === 'stillwater') {
    const hasFresh = items.some((it) => goodsById[it.goodId]?.category === 'F');
    if (hasFresh) {
      exemptFreshExportTax = true;
      labels.push('太阳雨冰鲜：静水生鲜出口税 0%');
    }
  }

  if (calendarWeather === 'snowfall' && (toPort === 'whitecliff' || toPort === 'royal_port')) {
    const hasFood = items.some((it) => goodsById[it.goodId]?.category === 'K');
    if (hasFood) {
      freightMultiplier *= 0.80;
      labels.push('柔雪暖舱：热食北运运费 -20%');
    }
  }

  return {
    freightMultiplier,
    exemptFreshExportTax,
    labels,
    summaryZh: labels.join(' · '),
  };
}

/**
 * Seasonal + weather workshop perk (non-destructive positive bonus).
 */
export function getSeasonalWorkshopBonus(buildingId, seasonId, calendarWeather) {
  let feeMultiplier = 1.0;
  const bonusOutputs = {};
  const notes = [];

  if (buildingId === 'timber_salt_station' && seasonId === 'summer' && (calendarWeather === 'sunny' || calendarWeather === 'breezy_clear')) {
    bonusOutputs.sea_salt = 1;
    notes.push('盛夏晴晒：额外 +1 海盐');
  }
  if (buildingId === 'windmill_mill' && calendarWeather === 'breezy_clear') {
    feeMultiplier = 0.85;
    notes.push('顺风满帆：加工费 -15%');
  }

  return { feeMultiplier, bonusOutputs, noteZh: notes.join(' · ') };
}
