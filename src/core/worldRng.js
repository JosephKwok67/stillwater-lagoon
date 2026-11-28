import { mulberry32 } from '../noise.js';

/**
 * Stateless deterministic PRNG keyed by (worldSeed, day, channel).
 * Keeps daily weather, fish runs, hot market prices, and tomorrow's forecast
 * 100% consistent across page reloads WITHOUT bloating localStorage saves!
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
    template: (f) => `清晨巡海时看见水波发亮，今天「${f.featured.nameZh}」大概在${f.zoneHint}游得欢呢。`,
  },
  {
    speakerId: 'npc_artisan',
    speakerName: '老周',
    mood: 'happy',
    template: (f) => `刚磨好几副鱼钩——想找「${f.featured.nameZh}」的话，带上${f.baitHint}准没错。`,
  },
  {
    speakerId: 'dog',
    speakerName: '伴游小狗',
    mood: 'excited',
    template: () => `汪呜！尾巴摇成了小风车，已经等不及跳上小红船去吹海风啦！`,
  },
];

export const WEATHER_LABELS = {
  morning: '清晨微光',
  sunny: '晴朗午后',
  sunset: '黄金日落',
  night: '静谧星夜',
  overcast: '薄雾微阴',
};

/**
 * Computes the complete deterministic forecast for any given calendar day.
 */
export function getDailyForecast(worldSeed, day, speciesCatalog = []) {
  const rngWeather = seededRandom(worldSeed, day, 'weather');
  const rngFish = seededRandom(worldSeed, day, 'fish_run');
  const rngQuote = seededRandom(worldSeed, day, 'quote');

  // Day 1 always opens with cozy sunny weather; subsequent days roll 72% sunny / 28% misty overcast
  const dayWeather = day <= 1 ? 'sunny' : rngWeather() < 0.72 ? 'sunny' : 'overcast';
  const dayWeatherLabel = WEATHER_LABELS[dayWeather];

  const list = speciesCatalog && speciesCatalog.length ? speciesCatalog : [];
  let hotIds = [];
  let hotNames = [];
  let featured = { id: 'stillwater_koi', nameZh: '静水锦鲤', category: '彩绘淡水鱼' };

  if (list.length > 0) {
    const i1 = Math.floor(rngFish() * list.length);
    let i2 = Math.floor(rngFish() * list.length);
    if (i2 === i1) i2 = (i1 + 1) % list.length;
    const fIdx = Math.floor(rngFish() * list.length);

    hotIds = [list[i1].id, list[i2].id];
    hotNames = [list[i1].nameZh, list[i2].nameZh];
    featured = list[fIdx];
  }

  const zoneHint = ZONE_HINTS[featured.category] || '静水泻湖开阔水域';
  const baitHint = BAIT_HINTS[featured.category] || '面团香饵';

  const quoteSpec = NPC_MORNING_QUOTES[Math.floor(rngQuote() * NPC_MORNING_QUOTES.length)];
  const quotePayload = {
    speakerId: quoteSpec.speakerId,
    speakerName: quoteSpec.speakerName,
    mood: quoteSpec.mood,
    text: quoteSpec.template({ hotNames, featured, zoneHint, baitHint }),
  };

  const tomorrowLine =
    dayWeather === 'overcast'
      ? `明天预计是「${dayWeatherLabel}」，微风柔雾里「${featured.nameZh}」会悄悄靠近${zoneHint}。`
      : `明天预计是「${dayWeatherLabel}」，阿莲会高价收购「${hotNames[0] || featured.nameZh}」，${zoneHint}值得去甩两竿！`;

  return {
    day,
    dayWeather,
    dayWeatherLabel,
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
