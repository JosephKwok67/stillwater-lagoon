/**
 * Stillwater Archipelago v2.1 Economy & Maritime Trade Catalog (`src/data/economyCatalog.js`)
 * 100% calibrated to `docs/ECONOMY_BALANCE_V2.md`:
 * - 18 standard tradable goods across 5 categories (F/R/K/M/L)
 * - 4 archipelago ports with group + per-item supply/demand bias k
 * - 6 bidirectional shipping routes with travel days & fixed freight fees
 * - 6 production buildings with PM1 / PM2 recipes & unlock rules
 * - 4 Stillwater resident groups (SoL 1..10, essential & upgrade baskets)
 * - 4 Autonomous Maritime Charters with category-aware import/export taxes
 */

export const WAREHOUSE_CAPACITY_PER_PORT = 48;
export const FRESH_FISH_PACK_UNIT_VALUE = 32;
export const FRESH_FISH_PACK_DAILY_LIMIT = 8;
export const SHIP_CARGO_SLOTS = 8;
export const AUTO_ROUTE_MIN_NET_PROFIT = 8;
export const BASE_IMPORT_TAX = 0.03;
export const BASE_EXPORT_TAX = 0.02;

export const CATEGORY_LABELS = {
  F: { id: 'F', nameZh: '生鲜农渔', badge: '🌾 生鲜', color: '#4c8e3c' },
  R: { id: 'R', nameZh: '岛屿原料', badge: '🪵 原料', color: '#8a6238' },
  K: { id: 'K', nameZh: '食品加工', badge: '🥖 食品', color: '#c8642c' },
  M: { id: 'M', nameZh: '工艺船材', badge: '⚓ 工艺', color: '#397c88' },
  L: { id: 'L', nameZh: '精品奢侈', badge: '✨ 精品', color: '#8c4c96' },
};

/**
 * All 18 standard goods.
 * `icon`: points to delivered `public/assets/icons/goods/*.png` when ready, or clean fallback icon/badge
 * until Codex's remaining 8 goods icons drop in.
 */
export const GOODS_CATALOG = [
  {
    id: 'crop_wheat',
    nameZh: '海风黄金麦',
    category: 'F',
    basePrice: 36,
    normalFlow: 22,
    cargoSlots: 1,
    farmCropId: 'wheat',
    icon: './assets/icons/goods/crop_wheat.png',
    fallbackEmoji: '🌾',
    desc: '西谷四层梯田与自家菜地出产的金黄麦穗，用于烘焙面包与制作鱼饵。',
  },
  {
    id: 'crop_radish',
    nameZh: '海盐甜萝卜',
    category: 'F',
    basePrice: 58,
    normalFlow: 16,
    cargoSlots: 1,
    farmCropId: 'radish',
    icon: './assets/icons/goods/crop_radish.png',
    fallbackEmoji: '🥕',
    desc: '清脆带海风甘甜的滨海萝卜，是居民日常菜篮与海鲜浓汤的主料。',
  },
  {
    id: 'crop_tomato',
    nameZh: '向阳樱桃番茄',
    category: 'F',
    basePrice: 70,
    normalFlow: 16,
    cargoSlots: 1,
    farmCropId: 'tomato',
    icon: './assets/icons/goods/crop_tomato.png',
    fallbackEmoji: '🍅',
    desc: '阳光晒透的红润小番茄，深受渔农户与学士旅客喜爱。',
  },
  {
    id: 'crop_moonberry',
    nameZh: '星露月光莓',
    category: 'F',
    basePrice: 145,
    normalFlow: 12,
    cargoSlots: 4,
    farmCropId: 'moonberry',
    icon: './assets/icons/goods/crop_moonberry.png',
    fallbackEmoji: '🫐',
    desc: '夜间微发光的珍稀浆果，可熬制顶级星露果酱（每件占 4 舱位）。',
  },
  {
    id: 'fresh_fish',
    nameZh: '标准鲜鱼',
    category: 'F',
    basePrice: 32,
    normalFlow: 22,
    cargoSlots: 1,
    icon: './assets/icons/goods/fresh_fish.png',
    fallbackEmoji: '🐟',
    desc: '冰鲜分装的港口常规渔获，可用随身鱼护活鱼委托分装（每 32 贝币折 1 份）。',
  },
  {
    id: 'timber',
    nameZh: '杉木',
    category: 'R',
    basePrice: 24,
    normalFlow: 18,
    cargoSlots: 1,
    icon: './assets/icons/goods/timber.png',
    hasDeliveredIcon: true,
    fallbackEmoji: '🪵',
    desc: '北部双峰林场采伐的芳香杉木，用于制造玻璃工具与船用帆索。',
  },
  {
    id: 'sea_salt',
    nameZh: '海盐',
    category: 'R',
    basePrice: 16,
    normalFlow: 18,
    cargoSlots: 1,
    icon: './assets/icons/goods/sea_salt.png',
    hasDeliveredIcon: true,
    fallbackEmoji: '🧂',
    desc: '浅湾日晒结晶的洁白海盐，贯穿烘焙、烟熏、罐头与浓汤全部产线。',
  },
  {
    id: 'cliff_ore',
    nameZh: '白崖矿贝料',
    category: 'R',
    basePrice: 28,
    normalFlow: 16,
    cargoSlots: 1,
    icon: './assets/icons/goods/cliff_ore.png',
    fallbackEmoji: '🪨',
    desc: '白崖矿石岛盛产的石英矿砂与厚壳贝料，用于吹制罐头瓶、玻璃工具与珍珠镶座。',
  },
  {
    id: 'hemp_fiber',
    nameZh: '船用麻纤维',
    category: 'R',
    basePrice: 20,
    normalFlow: 14,
    cargoSlots: 1,
    icon: './assets/icons/goods/hemp_fiber.png',
    fallbackEmoji: '🧶',
    desc: '耐海风浸泡的韧性麻纤维，是帆索组与珍珠系带的核心原料。',
  },
  {
    id: 'coral_spice',
    nameZh: '珊瑚香料',
    category: 'L',
    basePrice: 44,
    normalFlow: 12,
    cargoSlots: 4,
    icon: './assets/icons/goods/coral_spice.png',
    fallbackEmoji: '🌶️',
    desc: '珊瑚香料港特产的温润海岛香料，熬制星露果酱与珍珠工艺的灵魂配料。',
  },
  {
    id: 'artisan_bread',
    nameZh: '手作麦面包',
    category: 'K',
    basePrice: 58,
    normalFlow: 18,
    cargoSlots: 1,
    icon: './assets/icons/goods/artisan_bread.png',
    hasDeliveredIcon: true,
    fallbackEmoji: '🥖',
    desc: '向阳风车磨坊石磨麦粉烤制的松软面包，镇区最畅销的日常主食。',
  },
  {
    id: 'smoked_fish',
    nameZh: '烟熏鱼',
    category: 'K',
    basePrice: 60,
    normalFlow: 16,
    cargoSlots: 1,
    icon: './assets/icons/goods/smoked_fish.png',
    hasDeliveredIcon: true,
    fallbackEmoji: '🍖',
    desc: '杉木屑慢熏的咸香鱼干，耐储存且深受岛民与矿工欢迎。',
  },
  {
    id: 'canned_seafood',
    nameZh: '海鲜罐头',
    category: 'K',
    basePrice: 96,
    normalFlow: 14,
    cargoSlots: 2,
    icon: './assets/icons/goods/canned_seafood.png',
    hasDeliveredIcon: true,
    fallbackEmoji: '🥫',
    desc: '玻璃密封的海味鲜罐头，高附加值远航硬通货（每件占 2 舱位）。',
  },
  {
    id: 'seafood_chowder',
    nameZh: '海鲜浓汤',
    category: 'K',
    basePrice: 120,
    normalFlow: 14,
    cargoSlots: 2,
    icon: './assets/icons/goods/seafood_chowder.png',
    hasDeliveredIcon: true,
    fallbackEmoji: '🍲',
    desc: '海滨小酒馆招牌奶香鲜鱼浓汤，热腾腾一口回满海风幸福感（占 2 舱位）。',
  },
  {
    id: 'moonberry_jam',
    nameZh: '星露果酱',
    category: 'L',
    basePrice: 220,
    normalFlow: 10,
    cargoSlots: 4,
    icon: './assets/icons/goods/moonberry_jam.png',
    hasDeliveredIcon: true,
    fallbackEmoji: '🍯',
    desc: '月光莓与珊瑚香料慢熬的微光蜜酱，王都学士港一罐难求（占 4 舱位）。',
  },
  {
    id: 'glass_tools',
    nameZh: '玻璃与工具',
    category: 'M',
    basePrice: 88,
    normalFlow: 12,
    cargoSlots: 2,
    icon: './assets/icons/goods/glass_tools.png',
    hasDeliveredIcon: true,
    fallbackEmoji: '🔧',
    desc: '精工吹制玻璃瓶与黄铜工匠具，开启全岛工坊 PM2 进阶产线的必备物资。',
  },
  {
    id: 'ship_rigging',
    nameZh: '帆索组',
    category: 'M',
    basePrice: 78,
    normalFlow: 12,
    cargoSlots: 2,
    icon: './assets/icons/goods/ship_rigging.png',
    hasDeliveredIcon: true,
    fallbackEmoji: '⛵',
    desc: '造船工坊编织的船帆与粗麻索具，用于解锁更多商船船槽及高价外销白崖。',
  },
  {
    id: 'pearl_craft',
    nameZh: '珍珠工艺',
    category: 'L',
    basePrice: 126,
    normalFlow: 10,
    cargoSlots: 4,
    icon: './assets/icons/goods/pearl_craft.png',
    hasDeliveredIcon: true,
    fallbackEmoji: '🦪',
    desc: '镶嵌贝珠与香料丝线的典雅饰品，滨海客商与王都学士最爱的精品（占 4 舱位）。',
  },
];

export const GOODS_BY_ID = Object.fromEntries(GOODS_CATALOG.map((g) => [g.id, g]));

/**
 * 4 Archipelago Trade Ports (`mapX`/`mapY` are normalized 0..1 coordinates on `archipelago_trade_map.png`).
 */
export const PORTS_CATALOG = [
  {
    id: 'stillwater',
    nameZh: '静水东港',
    shortZh: '静水',
    roleZh: '本岛核心：产出本地加工食品、帆索与海产，承接四海贸易',
    emblem: './assets/icons/ports/stillwater.png',
    isHome: true,
    mapX: 0.48,
    mapY: 0.50,
    color: '#2e8b80',
    groupBias: { F: -0.12, R: 0.05, K: -0.16, M: -0.24, L: 0.20 },
    itemBias: { smoked_fish: -0.08, moonberry_jam: -0.05, pearl_craft: 0.04 },
  },
  {
    id: 'coral_port',
    nameZh: '珊瑚香料港',
    shortZh: '珊瑚港',
    roleZh: '暖海香料集散地：盛产平价海盐、麻纤维与珊瑚香料，渴求加工食品',
    emblem: './assets/icons/ports/coral_port.png',
    isHome: false,
    mapX: 0.49,
    mapY: 0.80,
    color: '#d95b43',
    groupBias: { F: 0.04, R: -0.35, K: 0.17, M: 0.13, L: -0.30 },
    itemBias: { sea_salt: -0.45, hemp_fiber: -0.48, coral_spice: -0.52 },
  },
  {
    id: 'whitecliff',
    nameZh: '白崖矿石岛',
    shortZh: '白崖岛',
    roleZh: '高崖矿业岛：盛产廉价白崖矿贝料，高价收购帆索、工具、面包与烟熏鱼',
    emblem: './assets/icons/ports/whitecliff.png',
    isHome: false,
    mapX: 0.81,
    mapY: 0.50,
    color: '#6b7e8c',
    groupBias: { F: 0.27, R: -0.30, K: 0.24, M: 0.25, L: 0.03 },
    itemBias: { cliff_ore: -0.52 },
  },
  {
    id: 'royal_port',
    nameZh: '王都学士港',
    shortZh: '王都港',
    roleZh: '繁华文化都港：高价渴求星露果酱、珍珠工艺与原料，稳定供应玻璃工具',
    emblem: './assets/icons/ports/royal_port.png',
    isHome: false,
    mapX: 0.49,
    mapY: 0.17,
    color: '#5a62a8',
    groupBias: { F: 0.16, R: 0.35, K: 0.10, M: -0.04, L: 0.30 },
    itemBias: { glass_tools: -0.28, pearl_craft: 0.45 },
  },
];

export const PORTS_BY_ID = Object.fromEntries(PORTS_CATALOG.map((p) => [p.id, p]));

export function getPortItemBias(portId, goodId) {
  const port = PORTS_BY_ID[portId];
  const good = GOODS_BY_ID[goodId];
  if (!port || !good) return 0;
  if (port.itemBias && typeof port.itemBias[goodId] === 'number') {
    return port.itemBias[goodId];
  }
  return port.groupBias[good.category] ?? 0;
}

/**
 * 6 Bidirectional Archipelago Shipping Routes (exact travelDays & fixedFee from Section 6).
 */
export const ROUTES_CATALOG = [
  { from: 'stillwater', to: 'coral_port', travelDays: 1, fixedFee: 18 },
  { from: 'stillwater', to: 'whitecliff', travelDays: 1, fixedFee: 18 },
  { from: 'stillwater', to: 'royal_port', travelDays: 2, fixedFee: 27 },
  { from: 'coral_port', to: 'whitecliff', travelDays: 2, fixedFee: 25 },
  { from: 'coral_port', to: 'royal_port', travelDays: 2, fixedFee: 27 },
  { from: 'whitecliff', to: 'royal_port', travelDays: 1, fixedFee: 20 },
];

export function getRouteSpec(portA, portB) {
  if (!portA || !portB || portA === portB) return null;
  return (
    ROUTES_CATALOG.find(
      (r) => (r.from === portA && r.to === portB) || (r.from === portB && r.to === portA)
    ) || null
  );
}

/**
 * 6 Stillwater Production Buildings with PM1 / PM2 methods (Section 4).
 */
export const BUILDINGS_CATALOG = [
  {
    id: 'farm_coop',
    nameZh: '向阳菜地合作社',
    landmarkId: 'sunny_farm_garden',
    popGroupId: 'fisher_farmers',
    isFarmCoop: true,
    unlockHintZh: '第 1 天即开放（联动自家 12 格向阳菜地）',
    unlockRule: { day: 1 },
    pm2Upgrade: { coins: 180, goods: {}, minHarvestedTotal: 12, descZh: '180 贝币 + 累计收获 12 件作物' },
    pm1DescZh: '从 12 格菜地一键选取最多 4 格集中翻土、播种与浇水',
    pm2DescZh: '同样 4 格集中排种浇水，并自动为其中 2 格施用天然鱼肥（双倍成长+增产）',
    recipes: [],
  },
  {
    id: 'timber_salt_station',
    nameZh: '林盐资源站',
    landmarkId: 'vacant_industry',
    popGroupId: 'fisher_farmers',
    unlockHintZh: '第 3 天或累计出售 6 件基础作物自动开放经营许可',
    unlockRule: { day: 3, soldCrops: 6 },
    pm2Upgrade: { coins: 280, goods: { glass_tools: 1 }, descZh: '280 贝币 + 1 份玻璃与工具' },
    recipes: [
      {
        id: 'timber_salt_pm1',
        tier: 1,
        nameZh: 'PM1 · 滨海伐木晒盐',
        fee: 60,
        inputs: {},
        outputs: { timber: 3, sea_salt: 2 },
      },
      {
        id: 'timber_salt_pm2',
        tier: 2,
        nameZh: 'PM2 · 综合采集站',
        fee: 105,
        inputs: {},
        outputs: { timber: 2, sea_salt: 2, cliff_ore: 2, hemp_fiber: 2 },
      },
    ],
  },
  {
    id: 'windmill_mill',
    nameZh: '向阳风车磨坊',
    landmarkId: 'windmill_mill',
    popGroupId: 'artisans',
    unlockHintZh: '第 3 天或累计收获 6 份海风黄金麦自动开放',
    unlockRule: { day: 3, harvestedWheat: 6 },
    pm2Upgrade: { coins: 320, goods: { glass_tools: 1 }, descZh: '320 贝币 + 1 份玻璃与工具' },
    recipes: [
      {
        id: 'mill_pm1',
        tier: 1,
        nameZh: 'PM1 · 石磨风车烘焙',
        fee: 11,
        inputs: { crop_wheat: 2 },
        outputs: { artisan_bread: 2 },
      },
      {
        id: 'mill_pm2',
        tier: 2,
        nameZh: 'PM2 · 海盐精焙窑炉',
        fee: 25,
        inputs: { crop_wheat: 3, sea_salt: 1 },
        outputs: { artisan_bread: 4 },
      },
    ],
  },
  {
    id: 'smokehouse_cannery',
    nameZh: '海盐烟熏与罐头工坊',
    landmarkId: 'smokehouse_cannery',
    popGroupId: 'artisans',
    unlockHintZh: '第 4 天或原渔市累计售出 6 尾活鱼自动开放',
    unlockRule: { day: 4, soldOldMarketFish: 6 },
    pm2Upgrade: { coins: 360, goods: { glass_tools: 1 }, descZh: '360 贝币 + 1 份玻璃与工具' },
    recipes: [
      {
        id: 'smoke_pm1',
        tier: 1,
        nameZh: 'PM1 · 杉木烟熏鲜鱼',
        fee: 12,
        inputs: { fresh_fish: 2, sea_salt: 1 },
        outputs: { smoked_fish: 2 },
      },
      {
        id: 'smoke_pm2',
        tier: 2,
        nameZh: 'PM2 · 玻璃密封海鲜罐头',
        fee: 22,
        inputs: { fresh_fish: 2, sea_salt: 1, cliff_ore: 1 },
        outputs: { canned_seafood: 2 },
      },
    ],
  },
  {
    id: 'seaside_tavern',
    nameZh: '海滨小酒馆与料理屋',
    landmarkId: 'seaside_tavern',
    popGroupId: 'scholars_visitors',
    unlockHintZh: '第 5 天或完成 3 次渔村委托自动开放',
    unlockRule: { day: 5, completedRequests: 3 },
    pm2Upgrade: { coins: 380, goods: { glass_tools: 1 }, descZh: '380 贝币 + 1 份玻璃与工具' },
    recipes: [
      {
        id: 'tavern_pm1',
        tier: 1,
        nameZh: 'PM1 · 招牌海鲜浓汤',
        fee: 21,
        inputs: { fresh_fish: 2, crop_radish: 1, sea_salt: 1 },
        outputs: { seafood_chowder: 2 },
      },
      {
        id: 'tavern_pm2',
        tier: 2,
        nameZh: 'PM2 · 星露月光果酱',
        fee: 25,
        inputs: { crop_moonberry: 2, coral_spice: 1 },
        outputs: { moonberry_jam: 2 },
      },
    ],
  },
  {
    id: 'shipyard_guild',
    nameZh: '造船与绳索工坊',
    landmarkId: 'shipyard_guild',
    popGroupId: 'harbor_traders',
    unlockHintZh: '第 6 天或首次商船到访白崖矿石岛自动开放',
    unlockRule: { day: 6, visitedWhitecliff: true },
    pm2Upgrade: { coins: 420, goods: { glass_tools: 1 }, descZh: '420 贝币 + 1 份玻璃与工具' },
    recipes: [
      {
        id: 'shipyard_pm1',
        tier: 1,
        nameZh: 'PM1 · 远洋帆索编织',
        fee: 28,
        inputs: { timber: 2, hemp_fiber: 1 },
        outputs: { ship_rigging: 2 },
      },
      {
        id: 'shipyard_pm2_glass',
        tier: 2,
        nameZh: 'PM2 · 吹制玻璃与工具',
        fee: 20,
        inputs: { cliff_ore: 2, timber: 1, sea_salt: 1 },
        outputs: { glass_tools: 2 },
      },
      {
        id: 'shipyard_pm2_pearl',
        tier: 2,
        nameZh: 'PM2 · 贝珠香料工艺品',
        fee: 36,
        inputs: { cliff_ore: 2, hemp_fiber: 1, coral_spice: 1 },
        outputs: { pearl_craft: 2 },
      },
    ],
  },
];

export const BUILDINGS_BY_ID = Object.fromEntries(BUILDINGS_CATALOG.map((b) => [b.id, b]));

/**
 * 4 Stillwater Resident Pop Groups (Section 5: daily budgets & baskets are per whole group!).
 */
export const POP_GROUPS_CATALOG = [
  {
    id: 'fisher_farmers',
    nameZh: '渔农户',
    households: 10,
    fixedBudget: 276,
    bonusSourceZh: '菜地合作社与林盐资源站开工',
    essential: [
      { goodId: 'crop_wheat', qty: 2 },
      { goodId: 'fresh_fish', qty: 2 },
      { goodId: 'crop_radish', qty: 1 },
    ],
    upgrade: [
      { goodId: 'smoked_fish', qty: 1 },
      { goodId: 'crop_tomato', qty: 1 },
    ],
  },
  {
    id: 'artisans',
    nameZh: '手工业户',
    households: 8,
    fixedBudget: 305,
    bonusSourceZh: '风车磨坊与烟熏罐头坊开工',
    essential: [
      { goodId: 'artisan_bread', qty: 2 },
      { goodId: 'fresh_fish', qty: 1 },
      { goodId: 'crop_radish', qty: 1 },
    ],
    upgrade: [
      { goodId: 'glass_tools', qty: 1 },
      { goodId: 'canned_seafood', qty: 1 },
    ],
  },
  {
    id: 'harbor_traders',
    nameZh: '港工商户',
    households: 6,
    fixedBudget: 290,
    bonusSourceZh: '造船工坊与东港到港销货',
    essential: [
      { goodId: 'artisan_bread', qty: 2 },
      { goodId: 'smoked_fish', qty: 1 },
    ],
    upgrade: [
      { goodId: 'seafood_chowder', qty: 1 },
      { goodId: 'ship_rigging', qty: 1 },
    ],
  },
  {
    id: 'scholars_visitors',
    nameZh: '学士旅客',
    households: 4,
    fixedBudget: 396,
    bonusSourceZh: '海滨小酒馆料理屋开工',
    essential: [
      { goodId: 'artisan_bread', qty: 1 },
      { goodId: 'fresh_fish', qty: 1 },
      { goodId: 'crop_tomato', qty: 1 },
    ],
    upgrade: [
      { goodId: 'moonberry_jam', qty: 1 },
      { goodId: 'pearl_craft', qty: 1 },
    ],
  },
];

export const POP_GROUPS_BY_ID = Object.fromEntries(POP_GROUPS_CATALOG.map((p) => [p.id, p]));

/**
 * 4 Autonomous Maritime Charters (Section 6).
 */
export const CHARTERS_CATALOG = [
  {
    id: 'neutral',
    nameZh: '中立港约',
    badge: '⚖️ 均衡常态',
    seal: './assets/icons/charters/neutral.png',
    importDescZh: '全品 3%',
    exportDescZh: '全品 2%',
    summaryZh: '进出口税率维持温和均衡，适合稳健探索各类商品价差。',
    getImportTax: () => 0.03,
    getExportTax: () => 0.02,
  },
  {
    id: 'open_trade',
    nameZh: '开港互市',
    badge: '⛵ 鼓励进口',
    seal: './assets/icons/charters/open_trade.png',
    importDescZh: '全品 1%',
    exportDescZh: '全品 4%',
    summaryZh: '大幅降低海外矿石、香料与工具进口成本，本岛外销税略高。',
    getImportTax: () => 0.01,
    getExportTax: () => 0.04,
  },
  {
    id: 'guild_industry',
    nameZh: '工坊共业',
    badge: '🏭 零税出口',
    seal: './assets/icons/charters/guild_industry.png',
    importDescZh: '全品 5%',
    exportDescZh: '全品 0%',
    summaryZh: '本岛加工帆索、罐头、烟熏鱼与果酱免出口税，最适合外销赚差价。',
    getImportTax: () => 0.05,
    getExportTax: () => 0.0,
  },
  {
    id: 'civic_livelihood',
    nameZh: '民生优先',
    badge: '🌾 惠民护食',
    seal: './assets/icons/charters/civic_livelihood.png',
    importDescZh: '生鲜/食品 1%，其余 5%',
    exportDescZh: '生鲜/食品 4%，其余 0%',
    summaryZh: '鼓励生鲜主食输入、保障岛民生活水准，同时免税鼓励帆索/工具/工艺品外销。',
    getImportTax: (category) => (category === 'F' || category === 'K' ? 0.01 : 0.05),
    getExportTax: (category) => (category === 'F' || category === 'K' ? 0.04 : 0.0),
  },
];

export const CHARTERS_BY_ID = Object.fromEntries(CHARTERS_CATALOG.map((c) => [c.id, c]));

/**
 * 1-4 Merchant Schooner Fleet Unlock Specs (Section 6).
 */
export const SHIP_UNLOCK_SPECS = [
  {
    slot: 1,
    nameZh: '海风贸易号（1号船）',
    unlockDay: 5,
    minProfitableVoyages: 0,
    coins: 0,
    rigging: 0,
    descZh: '第 5 天起由自治议事堂免费拨付的无押金委托双桅船',
  },
  {
    slot: 2,
    nameZh: '曙光远航号（2号船）',
    unlockDay: 5,
    minProfitableVoyages: 4,
    coins: 420,
    rigging: 1,
    descZh: '累计 4 个盈利航次 + 420 贝币 + 1 组帆索（停靠东港 2 号泊位）',
  },
  {
    slot: 3,
    nameZh: '白鸥快帆号（3号船）',
    unlockDay: 5,
    minProfitableVoyages: 10,
    coins: 760,
    rigging: 2,
    descZh: '累计 10 个盈利航次 + 760 贝币 + 2 组帆索（外海待泊）',
  },
  {
    slot: 4,
    nameZh: '星潮旗舰号（4号船）',
    unlockDay: 5,
    minProfitableVoyages: 18,
    coins: 1200,
    rigging: 3,
    descZh: '累计 18 个盈利航次 + 1,200 贝币 + 3 组帆索（外海待泊）',
  },
];

/**
 * Helper: total baseline essential basket quantity H0 for each good across all 4 Stillwater pop groups.
 */
export const STILLWATER_H0_BY_GOOD = (() => {
  const map = {};
  for (const g of GOODS_CATALOG) map[g.id] = 0;
  for (const pop of POP_GROUPS_CATALOG) {
    for (const item of pop.essential) {
      map[item.goodId] = (map[item.goodId] || 0) + item.qty;
    }
  }
  return map;
})();

export function getPortTaxRates(portId, charterId, category) {
  if (portId !== 'stillwater') {
    return { importTax: BASE_IMPORT_TAX, exportTax: BASE_EXPORT_TAX };
  }
  const ch = CHARTERS_BY_ID[charterId] || CHARTERS_BY_ID.neutral;
  return {
    importTax: ch.getImportTax(category),
    exportTax: ch.getExportTax(category),
  };
}

export const DELIVERED_GOODS_ICONS = new Set([
  'crop_wheat',
  'crop_radish',
  'crop_tomato',
  'crop_moonberry',
  'fresh_fish',
  'timber',
  'sea_salt',
  'cliff_ore',
  'hemp_fiber',
  'coral_spice',
  'artisan_bread',
  'smoked_fish',
  'canned_seafood',
  'seafood_chowder',
  'moonberry_jam',
  'glass_tools',
  'ship_rigging',
  'pearl_craft',
  'far_jade_porcelain',
  'far_orchid_tea',
  'far_aurora_amber',
  'far_glacier_kelp',
  'pm3_truffle_chowder',
  'pm3_starlight_liqueur',
  'pm3_mother_of_pearl_spyglass',
  'pm3_masterwork_rigging',
]);

const FAR_GOODS_ICON_MAP = {
  far_jade_porcelain: { icon: './assets/icons/goods/jade_porcelain.png', nameZh: '南洋海青琉璃瓷' },
  far_orchid_tea: { icon: './assets/icons/goods/oolong_tea.png', nameZh: '海雾兰香乌龙茶' },
  far_aurora_amber: { icon: './assets/icons/goods/aurora_amber.png', nameZh: '极光冰海蜜蜡' },
  far_glacier_kelp: { icon: './assets/icons/goods/kelp_gold.png', nameZh: '寒潮金边海带干' },
  pm3_truffle_chowder: { icon: './assets/icons/goods/pm3_truffle_chowder.png', nameZh: '金罐海鲜浓汤礼盒' },
  pm3_starlight_liqueur: { icon: './assets/icons/goods/pm3_starlight_liqueur.png', nameZh: '星露月光莓果酿' },
  pm3_mother_of_pearl_spyglass: { icon: './assets/icons/goods/pm3_mother_of_pearl_spyglass.png', nameZh: '贝母镶嵌航海镜' },
  pm3_masterwork_rigging: { icon: './assets/icons/goods/pm3_masterwork_rigging.png', nameZh: '精编远洋抗风索具' },
};

/**
 * 4 New Town Civic & Harbor NPC Advisors for the v2.2 Economy Hub Tabs & Toasts.
 */
export const ECONOMY_ADVISORS = {
  market: {
    portraitKey: 'npc_exchange',
    nameZh: '交易所掌柜 · 沈伯',
    titleZh: '静水中央市集交易所',
    lineZh: '今晨四港 18 项货品已挂牌定盘，低吸高抛、留足周转贝币最稳妥。',
  },
  industry: {
    portraitKey: 'npc_chef',
    nameZh: '料理屋主厨 · 小满',
    titleZh: '海滨小酒馆与岛屿工坊联络员',
    lineZh: '六大工坊与四处待建空地连成一体，扩建砖窑、玻璃坊与货栈就能永久增产扩容！',
  },
  trade: {
    portraitKey: 'npc_harbormaster',
    nameZh: '东港港务长 · 雷船长',
    titleZh: '东港海关货栈与远洋泊位',
    lineZh: '海风顺畅、潮位刚好！挑准四港徽记上的高价差航线，满载 8 舱扬帆出海吧！',
  },
  tavern: {
    portraitKey: 'npc_chef',
    nameZh: '料理屋主厨 · 小满',
    titleZh: '海风酒馆晨报与五港商馆联络站',
    lineZh: '来杯暖茶听听外港风声吧！海风晨报全是正向商机，海运长约逾期也绝无半点罚金。',
  },
  fishery: {
    portraitKey: 'npc_harbormaster',
    nameZh: '东港港务长 · 雷船长',
    titleZh: '东港干船坞、双渔船与总管调度室',
    lineZh: '先亲手垂钓定标渔场，再派拖网艇与冷链船出海！两位总管严守工钱罐铁律，罐空自动歇业。',
  },
  civic: {
    portraitKey: 'npc_mayor',
    nameZh: '自治议事长 · 梅姨',
    titleZh: '静水岛屿自治议事堂',
    lineZh: '静水镇永远零人头税、零惩罚；选好自治火漆宪章、照顾乡邻菜篮，街区会越来越美！',
  },
  ledger: {
    portraitKey: 'npc_exchange',
    nameZh: '交易所掌柜 · 沈伯',
    titleZh: '晨昏商报与总账房',
    lineZh: '旧渔市分账与大宗商贸清清楚楚，每笔升级与工坊兴建都会载入静水镇志。',
  },
};

/**
 * 4 Real 3D Buildable Vacant-Lot Workshops (`v2.2.0`) replacing the wooden-fenced dirt pads on Stillwater Isle!
 */
export const VACANT_WORKSHOPS_CATALOG = [
  {
    lotId: 'vacant_east',
    glbKey: 'workshop_timber_salt',
    nameZh: '林盐资源扩建站',
    lotNameZh: '市集东翼空地',
    buildingId: 'timber_salt_station',
    scale: 0.97,
    coins: 220,
    goods: {},
    perkSummaryZh: '林盐资源站加工费永久 -15 贝币，每批额外增产 +1 份海盐',
    perk: { buildingId: 'timber_salt_station', feeDiscount: 15, bonusOutputs: { sea_salt: 1 } },
    lightOffset: [0.2, 2.3, 2.1],
    lightColor: 0xffcf77,
    smokeOffsets: [],
  },
  {
    lotId: 'vacant_farm',
    glbKey: 'workshop_artisan_bakery',
    nameZh: '西谷海风烘焙坊',
    lotNameZh: '风车梯田农谷空地',
    buildingId: 'windmill_mill',
    scale: 1.0,
    coins: 260,
    goods: { timber: 2 },
    perkSummaryZh: '向阳风车磨坊每批额外烘出 +1 份手作麦面包，并点亮西谷砖窑炉火',
    perk: { buildingId: 'windmill_mill', feeDiscount: 0, bonusOutputs: { artisan_bread: 1 } },
    lightOffset: [2.25, 1.15, 2.05],
    lightColor: 0xff9b42,
    smokeOffsets: [[2.25, 5.08, 0.78]],
  },
  {
    lotId: 'vacant_west',
    glbKey: 'workshop_glass_pearl',
    nameZh: '玻璃与珍珠工坊',
    lotNameZh: '议事堂西翼空地',
    buildingId: 'shipyard_guild',
    scale: 1.0,
    coins: 340,
    goods: { cliff_ore: 2 },
    perkSummaryZh: '造船与工艺工坊加工费永久 -12 贝币，落成即赠 +1 份玻璃与工具',
    perk: {
      buildingId: 'shipyard_guild',
      feeDiscount: 12,
      bonusOutputs: {},
      grantOnBuild: { glass_tools: 1 },
    },
    lightOffset: [-2.12, 1.1, 1.95],
    lightColor: 0xff8f3d,
    smokeOffsets: [[-2.12, 4.02, 1.01]],
  },
  {
    lotId: 'vacant_industry',
    glbKey: 'workshop_provision_depot',
    nameZh: '东港香料仓储栈',
    lotNameZh: '东港工业区空地',
    buildingId: 'smokehouse_cannery',
    scale: 1.0,
    coins: 300,
    goods: { timber: 2 },
    perkSummaryZh: '静水东港玩家仓库容量永久扩容 +24 货位（48 → 72 货位）',
    perk: { stillwaterCapacityBonus: 24 },
    lightOffset: [0.1, 2.5, 2.1],
    lightColor: 0xffd47d,
    smokeOffsets: [],
  },
];

export const VACANT_WORKSHOPS_BY_LOT = Object.fromEntries(
  VACANT_WORKSHOPS_CATALOG.map((w) => [w.lotId, w])
);

export function syncDeliveredGoodsIcons(list) {
  if (!Array.isArray(list)) return;
  for (const id of list) DELIVERED_GOODS_ICONS.add(id);
}

export function getGoodIconMarkup(goodId, sizeClass = 'eco-good-icon', fallbackSpec = null) {
  const g = GOODS_BY_ID[goodId] || fallbackSpec || FAR_GOODS_ICON_MAP[goodId];
  if (!g) return '';
  if (DELIVERED_GOODS_ICONS.has(goodId) && g.icon) {
    return `<img class="${sizeClass}" src="${g.icon}" alt="${g.nameZh}" loading="lazy" />`;
  }
  return `<span class="${sizeClass}-fallback" title="${g.nameZh}">${g.fallbackEmoji || '📦'}</span>`;
}

function clampVal(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

/**
 * Creates a clean initial v2.1 Economy State slice (Schema v5) matching
 * every default specified in `docs/ECONOMY_BALANCE_V2.md`.
 */
export function createDefaultEconomyState(startDay = 1) {
  const ports = {};
  for (const p of PORTS_CATALOG) {
    const quotes = {};
    for (const g of GOODS_CATALOG) {
      const k = getPortItemBias(p.id, g.id);
      const m = clampVal(1 + 0.6 * k, 0.7, 1.45);
      const price = g.basePrice * m;
      const ask = Math.ceil(price * 1.05 - 1e-9);
      const bid = Math.floor(price * 0.95 + 1e-9);
      const s0 = g.normalFlow * (1 - k * 0.5);
      const d0 = g.normalFlow * (1 + k * 0.5);
      const h0 = p.id === 'stillwater' ? STILLWATER_H0_BY_GOOD[g.id] || 0 : 0;
      quotes[g.id] = {
        m: Number(m.toFixed(6)),
        prevM: Number(m.toFixed(6)),
        price: Number(price.toFixed(4)),
        ask,
        bid,
        prevAsk: ask,
        prevBid: bid,
        nextPressure: 0,
        publicReserve: Math.floor(0.5 * g.normalFlow),
        npcSupplyLeft: Math.floor(s0),
        npcDemandLeft: Math.floor(Math.max(0, d0 - h0)),
        playerBuyLeft: g.normalFlow,
        playerSellLeft: g.normalFlow,
        dayTradePulseS: 0,
        dayTradePulseD: 0,
        carrySupply: 0,
        carryDemand: 0,
        lastArrivedSupply: 0,
        lastCompletedSupply: 0,
      };
    }
    ports[p.id] = {
      quotes,
      // { [goodId]: { qty, avgCost, bondedQty } }
      warehouse: {},
    };
  }

  const buildings = {};
  for (const b of BUILDINGS_CATALOG) {
    const defaultRecipe = b.recipes[0]?.id || null;
    buildings[b.id] = {
      unlocked: b.id === 'farm_coop',
      pmLevel: 1,
      activeRecipeId: defaultRecipe,
      pendingRecipeId: null,
      autoSchedule: false,
      scheduledBatch: null, // { orderId, recipeId, allowLoss, feeReserved, inputsReserved }
      overnightQueue: [], // [{ orderId, recipeId, outputs, unitCostMap }]
    };
  }

  const pops = {};
  for (const pg of POP_GROUPS_CATALOG) {
    pops[pg.id] = {
      sol: 5.0,
      lastE: 1.0,
      lastU: 0.0,
      lastA: 1.0,
      lastTarget: 5.0,
      upgradeRemainders: [0.0, 0.5], // Per Section 5: initial two upgrade remainders 0 and 0.5
      prevHadUpgradeTarget: false,
      prevUpgradeRatio: 0.0,
      jobBonusNextMorning: 0,
      highSolStreak: 0,
      boughtUpgradeStreakDays: 0,
      missingEssentials: [],
    };
  }

  return {
    initializedDay: startDay,
    lastFarmGrowthDay: startDay,
    processedPhases: {}, // { 'D1_morning': true, 'D1_evening': true, ... }
    marketOpen: true, // true between 07:00..18:00 (accepting orders)
    nextOrderSeq: 1,
    charter: {
      activeId: 'neutral',
      pendingId: null,
      lastScheduledDay: 0,
    },
    ports,
    // Pending daytime buy/sell orders settled atomically at 18:00
    orders: [],
    buildings,
    builtWorkshops: {}, // { [lotId]: { id, builtDay } } — v2.2 3D buildable vacant-lot workshops
    pops,
    decorationBadges: 0,
    fleet: {
      ships: SHIP_UNLOCK_SPECS.map((s) => ({
        slot: s.slot,
        nameZh: s.nameZh,
        unlocked: false,
        portId: 'stillwater',
        status: 'docked', // 'docked' | 'scheduled' | 'sailing'
        voyage: null,
      })),
      profitableVoyages: 0,
      visitedPorts: ['stillwater'],
      freeRepositionUsedDay: 0,
      completedVoyageIds: [],
    },
    dailyCounters: {
      day: startDay,
      freshFishPacked: 0,
      directionGoodSlots: {}, // { `${from}_${to}_${goodId}`: slotsUsedToday }
    },
    milestones: {
      soldCrops: 0,
      harvestedTotal: 0,
      harvestedWheat: 0,
      soldOldMarketFish: 0,
      completedRequests: 0,
    },
    relief: {
      lastClaimDay: -99,
      activeSeeds: 0,
      pots: [
        { active: false, watered: false, ripe: false },
        { active: false, watered: false, ripe: false },
      ],
      rationUnitsRemaining: 0,
    },
    ledger: {
      today: {
        day: startDay,
        operatingNet: 0,
        inventoryDelta: 0,
        upgradeSpent: 0,
        oldFishMarketRevenue: 0,
        taxPaid: 0,
        freightPaid: 0,
      },
      history: [],
      gazette: [], // Recent concise morning/evening events (newest first, capped at 24)
    },
  };
}
