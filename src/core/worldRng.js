import { mulberry32 } from '../noise.js';
import { getCalendarDayContext, WEATHER_CATALOG } from '../systems/seasonSystem.js';

/**
 * Stateless deterministic PRNG keyed by (worldSeed, day, channel).
 * Reads `getCalendarDayContext(worldSeed, day)` as Single Source of Truth so
 * 30-day seasonal weather, fish runs, hot market prices, festivals, and tomorrow's
 * forecast stay 100% consistent across page reloads WITHOUT bloating localStorage saves!
 */
export function seededRandom(worldSeed, day, channel = 'default') {
  let h = (Number(worldSeed) || 20261129) ^ Math.imul(Number(day) || 1, 0x9e3779b1);
  const str = String(channel);
  for (let i = 0; i < str.length; i++) {
    h = Math.imul(h ^ str.charCodeAt(i), 0x85ebca6b);
    h = (h ^ (h >>> 13)) >>> 0;
  }
  return mulberry32(h >>> 0);
}

const ZONE_HINTS = {
  大型远洋鱼: '东侧灯塔外海深蓝水沟',
  礁石鱼类: '北岸花岗岩礁石与苔藓小岛周边',
  群游鱼类: '木栈桥外侧阳光浅滩',
  奇特鱼类: '黄昏与星夜下的东海深水区',
  底栖生物: '苔藓小岛西侧缓坡砂底',
  彩绘淡水鱼: '睡莲丛与红顶小屋前清澈内湾',
  头足与虾类: '礁石背阴处与黄昏浅水岩裙',
};

const BAIT_HINTS = {
  大型远洋鱼: '彩绘拟饵',
  礁石鱼类: '鲜甜虾仁',
  群游鱼类: '面团香饵',
  奇特鱼类: '夜光诱饵',
  底栖生物: '鲜甜虾仁',
  彩绘淡水鱼: '面团香饵',
  头足与虾类: '鲜甜虾仁或夜光诱饵',
};

const WEATHER_PREFERRED_CATEGORIES = {
  sunshower: ['彩绘淡水鱼', '群游鱼类'],
  sea_mist: ['礁石鱼类', '头足与虾类'],
  breezy_clear: ['大型远洋鱼', '群游鱼类'],
  snowfall: ['奇特鱼类', '底栖生物', '大型远洋鱼'],
  overcast: ['礁石鱼类', '底栖生物'],
  sunny: null,
};

const NPC_MORNING_QUOTES = [
  {
    speakerId: 'npc_market',
    speakerName: '阿莲',
    mood: 'happy',
    template: (f) => `早安呀小渔夫！今天酒馆点名要「${f.hotNames[0]}」，钓到了来我摊位按 1.5 倍收！`,
  },
  {
    speakerId: 'npc_lighthouse',
    speakerName: '海伯',
    mood: 'mysterious',
    template: (f) =>
      `今天是${f.season.nameZh}的「${f.dayWeatherLabel}」——「${f.featured.nameZh}」正在${f.zoneHint}游得欢呢。`,
  },
  {
    speakerId: 'npc_artisan',
    speakerName: '老周',
    mood: 'happy',
    template: (f) => `刚磨好几副鱼钩——想找「${f.featured.nameZh}」的话，带上${f.baitHint}准没错。`,
  },
  {
    speakerId: 'npc_harbormaster',
    speakerName: '雷船长',
    mood: 'happy',
    template: (f) => `${f.weatherMeta.tradeHintZh} 记得去东港看看今日四港行情！`,
  },
  {
    speakerId: 'dog',
    speakerName: '伴游小狗',
    mood: 'excited',
    template: () => `汪呜！尾巴摇成了小风车，已经等不及跳上小红船去吹海风啦！`,
  },
];

export const WEATHER_LABELS = Object.fromEntries(
  Object.entries(WEATHER_CATALOG).map(([k, v]) => [k, v.labelZh])
);

/**
 * Computes the complete deterministic forecast for any given calendar day.
 */
export function getDailyForecast(worldSeed, day, speciesCatalog = []) {
  const ctx = getCalendarDayContext(worldSeed, day);
  const rngFish = seededRandom(worldSeed, ctx.day, 'fish_run');
  const rngQuote = seededRandom(worldSeed, ctx.day, 'quote');

  const dayWeather = ctx.calendarWeather;
  const dayWeatherLabel = ctx.calendarWeatherLabel;

  const list = speciesCatalog && speciesCatalog.length ? speciesCatalog : [];
  let hotIds = [];
  let hotNames = [];
  let featured = { id: 'stillwater_koi', nameZh: '静水锦鲤', category: '彩绘淡水鱼' };

  if (list.length > 0) {
    const i1 = Math.floor(rngFish() * list.length);
    let i2 = Math.floor(rngFish() * list.length);
    if (i2 === i1) i2 = (i1 + 1) % list.length;

    const preferredCats = WEATHER_PREFERRED_CATEGORIES[dayWeather];
    const weightedList =
      preferredCats && list.some((sp) => preferredCats.includes(sp.category))
        ? list.filter((sp) => preferredCats.includes(sp.category))
        : list;
    const fIdx = Math.floor(rngFish() * weightedList.length);

    hotIds = [list[i1].id, list[i2].id];
    hotNames = [list[i1].nameZh, list[i2].nameZh];
    featured = weightedList[fIdx] || list[0];
  }

  const zoneHint = ZONE_HINTS[featured.category] || '静水泻湖开阔水域';
  const baitHint = BAIT_HINTS[featured.category] || '面团香饵';

  let quotePayload;
  if (ctx.isFestivalDay && ctx.festival) {
    quotePayload = {
      speakerId: 'npc_mayor',
      speakerName: '梅姨',
      mood: 'happy',
      text: `🎉 今天是${ctx.season.nameZh}盛典「${ctx.festival.nameZh}」！${ctx.festival.descZh}`,
    };
  } else if (ctx.season.isPreTransition) {
    quotePayload = {
      speakerId: 'npc_exchange',
      speakerName: '沈伯',
      mood: 'happy',
      text: `再过 ${ctx.season.daysUntilNextSeason + 1} 天就要步入「${ctx.season.nextSeasonNameZh}」了，菜地作物不会枯死，放心趁早备货吧！`,
    };
  } else {
    const quoteSpec = NPC_MORNING_QUOTES[Math.floor(rngQuote() * NPC_MORNING_QUOTES.length)];
    quotePayload = {
      speakerId: quoteSpec.speakerId,
      speakerName: quoteSpec.speakerName,
      mood: quoteSpec.mood,
      text: quoteSpec.template({
        hotNames,
        featured,
        zoneHint,
        baitHint,
        season: ctx.season,
        dayWeatherLabel,
        weatherMeta: ctx.weatherMeta,
      }),
    };
  }

  let tomorrowLine = `明天是 ${ctx.season.dateBadgeZh}「${dayWeatherLabel}」：${ctx.weatherMeta.farmHintZh}。`;
  if (ctx.isFestivalDay && ctx.festival) {
    tomorrowLine = `明天是全岛盛典「${ctx.festival.nameZh}」（晴朗好天气）！去中央广场与岛民同庆可领限定庆典徽章！`;
  } else if (dayWeather === 'sunshower') {
    tomorrowLine = `明天预计有「${dayWeatherLabel}」🌦️，菜园会自动喝饱雨水免浇水，静水生鲜出口免税！`;
  } else if (dayWeather === 'breezy_clear') {
    tomorrowLine = `明天预计是「${dayWeatherLabel}」🌬️，商船启航固定运费立减 25%，适合装满大船出海！`;
  } else if (dayWeather === 'snowfall') {
    tomorrowLine = `明天预计飘起「${dayWeatherLabel}」❄️，霜甜萝卜与月光莓自然滋润，热食北运运费 -20%！`;
  } else if (dayWeather === 'sea_mist') {
    tomorrowLine = `明天预计是「${dayWeatherLabel}」🌫️，甜萝卜与月光莓露水丰产，「${featured.nameZh}」也会悄悄靠近${zoneHint}。`;
  } else {
    tomorrowLine = `明天预计是「${dayWeatherLabel}」，阿莲高价收「${hotNames[0] || featured.nameZh}」，${ctx.weatherMeta.farmHintZh}。`;
  }

  return {
    day: ctx.day,
    calendarContext: ctx,
    season: ctx.season,
    seasonId: ctx.seasonId,
    dayWeather,
    dayWeatherLabel,
    weatherIcon: ctx.weatherIcon,
    weatherMeta: ctx.weatherMeta,
    isFestivalDay: ctx.isFestivalDay,
    festival: ctx.festival,
    hotSpeciesIds: new Set(hotIds),
    hotIds,
    hotNames,
    featured,
    zoneHint,
    baitHint,
    quote: quotePayload,
    tomorrowLine,
  };
}
