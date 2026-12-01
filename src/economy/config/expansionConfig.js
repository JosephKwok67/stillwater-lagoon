/**
 * Stillwater Archipelago v2.6 Read-Only Expansion Config Registry (`src/economy/config/expansionConfig.js`).
 * Keeps existing 4 ports (`stillwater`, `coral_port`, `whitecliff`, `royal_port`) & 18 goods 100% frozen,
 * while registering the 2 Far-Sea Ports, 8 Expansion Goods (4 PM3 + 4 Far-Sea), 4-Ship Traits,
 * 6 Craftable Ship Mods, 6 Sail Crests, 8 Fishing Zones, and the ~75,000-coin Sink Budget.
 */

export const ECONOMY_EXPANSION_SCHEMA_VERSION = 9;
export const PRICE_HISTORY_MAX_DAYS = 14;
export const FREIGHT_FLOOR_RATIO = 0.55;
export const FRESHNESS_BONUS_CAP = 0.07;
export const SHOCK_RACK_MAX_HEAVY_ITEMS = 2;
export const OVERSEAS_TRANSFER_WAREHOUSE_CAP = 24;

export const PORTS_EXT_CONFIG = {
  stillwater: {
    id: 'stillwater',
    nameZh: '静水东港',
    shortZh: '静水',
    tier: 'home',
    defaultUnlocked: true,
    guildCosts: [],
    lv4ExclusiveGoods: [],
    lv5Reward: null,
  },
  coral_port: {
    id: 'coral_port',
    nameZh: '珊瑚香料港',
    shortZh: '珊瑚港',
    tier: 'near',
    defaultUnlocked: true,
    guildCosts: [0, 480, 960, 1680, 2600, 3800],
    lv4ExclusiveGoods: ['pm3_starlight_liqueur'],
    lv5Reward: { crestId: 'crest_coral_sun', stampId: 'stamp_coral_master', labelZh: '珊瑚暖阳纹章帆' },
  },
  whitecliff: {
    id: 'whitecliff',
    nameZh: '白崖矿石岛',
    shortZh: '白崖岛',
    tier: 'near',
    defaultUnlocked: true,
    guildCosts: [0, 520, 1040, 1800, 2800, 4100],
    lv4ExclusiveGoods: ['pm3_masterwork_rigging'],
    lv5Reward: { crestId: 'crest_whitecliff_anchor', stampId: 'stamp_whitecliff_master', labelZh: '白崖铁锚纹章帆' },
  },
  royal_port: {
    id: 'royal_port',
    nameZh: '王都学士港',
    shortZh: '王都港',
    tier: 'near',
    defaultUnlocked: true,
    guildCosts: [0, 620, 1240, 2100, 3200, 4600],
    lv4ExclusiveGoods: ['pm3_mother_of_pearl_spyglass'],
    lv5Reward: { crestId: 'crest_royal_star', stampId: 'stamp_royal_master', labelZh: '王都星盘纹章帆' },
  },
  jade_glaze: {
    id: 'jade_glaze',
    nameZh: '南洋琉璃群岛',
    shortZh: '琉璃岛',
    tier: 'far',
    defaultUnlocked: false,
    chartExpeditionFee: 1400,
    mapX: 0.16,
    mapY: 0.78,
    color: '#34a89a',
    groupBias: { F: 0.12, R: -0.18, K: 0.22, M: 0.16, L: -0.34 },
    itemBias: { far_jade_porcelain: -0.50, far_orchid_tea: -0.46, smoked_fish: 0.30, artisan_bread: 0.28 },
    guildCosts: [0, 950, 1850, 2900, 4200, 5800],
    lv4ExclusiveGoods: ['far_jade_porcelain'],
    lv5Reward: { crestId: 'crest_sakura_petal', stampId: 'stamp_jade_master', labelZh: '南洋海樱纹章帆' },
  },
  frost_fjord: {
    id: 'frost_fjord',
    nameZh: '霜雾极光峡湾',
    shortZh: '极光湾',
    tier: 'far',
    defaultUnlocked: false,
    chartExpeditionFee: 1600,
    mapX: 0.84,
    mapY: 0.19,
    color: '#6b8cc4',
    groupBias: { F: 0.26, R: -0.22, K: 0.30, M: 0.18, L: -0.30 },
    itemBias: { far_aurora_amber: -0.50, far_glacier_kelp: -0.46, seafood_chowder: 0.36, moonberry_jam: 0.34 },
    guildCosts: [0, 1050, 2000, 3100, 4500, 6200],
    lv4ExclusiveGoods: ['far_aurora_amber'],
    lv5Reward: { crestId: 'crest_aurora_whale', stampId: 'stamp_frost_master', labelZh: '极光蓝鲸纹章帆' },
  },
};

export const FAR_ROUTES_CONFIG = [
  { from: 'stillwater', to: 'jade_glaze', travelDays: 2, fixedFee: 28 },
  { from: 'coral_port', to: 'jade_glaze', travelDays: 2, fixedFee: 28 },
  { from: 'whitecliff', to: 'jade_glaze', travelDays: 3, fixedFee: 34 },
  { from: 'royal_port', to: 'jade_glaze', travelDays: 3, fixedFee: 36 },
  { from: 'stillwater', to: 'frost_fjord', travelDays: 3, fixedFee: 32 },
  { from: 'whitecliff', to: 'frost_fjord', travelDays: 2, fixedFee: 28 },
  { from: 'royal_port', to: 'frost_fjord', travelDays: 2, fixedFee: 30 },
  { from: 'coral_port', to: 'frost_fjord', travelDays: 3, fixedFee: 36 },
  { from: 'jade_glaze', to: 'frost_fjord', travelDays: 3, fixedFee: 36 },
];

/**
 * 8 Expansion Goods (4 PM3 Artisan Masterworks + 4 Far-Sea Specialties).
 * Strictly isomorphic to `GOODS_CATALOG` and bounded by `[0.70, 1.45]` & `±0.12` daily damping.
 */
export const GOODS_EXT_CONFIG = [
  // ---- 4 PM3 Fine Masterworks ----
  {
    id: 'pm3_truffle_chowder',
    nameZh: '金罐海鲜浓汤礼盒',
    category: 'K',
    basePrice: 185,
    normalFlow: 10,
    cargoSlots: 2,
    tier: 'pm3',
    fallbackEmoji: '🍲',
    desc: '静水料理屋三阶秘制，封存晨捕海鲜与香草浓汁的远洋礼盒。',
  },
  {
    id: 'pm3_starlight_liqueur',
    nameZh: '星露月光莓果酿',
    category: 'L',
    basePrice: 240,
    normalFlow: 8,
    cargoSlots: 4,
    tier: 'pm3',
    fallbackEmoji: '🍾',
    desc: '以星露月光莓与珊瑚香料慢发酵酿成的淡蓝光晕果酿。',
  },
  {
    id: 'pm3_mother_of_pearl_spyglass',
    nameZh: '贝母镶嵌航海镜',
    category: 'L',
    basePrice: 280,
    normalFlow: 8,
    cargoSlots: 4,
    tier: 'pm3',
    fallbackEmoji: '🔭',
    desc: '打磨石英镜片配珍珠母贝镶筒，深受王都学士与远洋船长珍藏。',
  },
  {
    id: 'pm3_masterwork_rigging',
    nameZh: '精编远洋抗风索具',
    category: 'M',
    basePrice: 155,
    normalFlow: 12,
    cargoSlots: 2,
    tier: 'pm3',
    fallbackEmoji: '🪢',
    desc: '双股桐油浸润的精编远洋索具，白崖与极光航线刚需船材。',
  },
  // ---- 4 Far-Sea Specialties ----
  {
    id: 'far_jade_porcelain',
    nameZh: '南洋海青琉璃瓷',
    category: 'L',
    basePrice: 265,
    normalFlow: 10,
    cargoSlots: 4,
    tier: 'far',
    homePortId: 'jade_glaze',
    fallbackEmoji: '🏺',
    desc: '南洋琉璃群岛名窑出产的半透明海青釉瓷器。',
  },
  {
    id: 'far_orchid_tea',
    nameZh: '海雾兰香乌龙茶',
    category: 'K',
    basePrice: 118,
    normalFlow: 14,
    cargoSlots: 1,
    tier: 'far',
    homePortId: 'jade_glaze',
    fallbackEmoji: '🍵',
    desc: '海雾滋养的南洋高山兰香茶，在静水与王都酒馆大受欢迎。',
  },
  {
    id: 'far_aurora_amber',
    nameZh: '极光冰海蜜蜡',
    category: 'L',
    basePrice: 290,
    normalFlow: 8,
    cargoSlots: 4,
    tier: 'far',
    homePortId: 'frost_fjord',
    fallbackEmoji: '💎',
    desc: '霜雾峡湾冰岸淘得的温润金蓝海珀，自带微弱极光折射。',
  },
  {
    id: 'far_glacier_kelp',
    nameZh: '寒潮金边海带干',
    category: 'R',
    basePrice: 64,
    normalFlow: 16,
    cargoSlots: 1,
    tier: 'far',
    homePortId: 'frost_fjord',
    fallbackEmoji: '🌿',
    desc: '高寒清流晒制的厚叶鲜海带，是熬制顶级高汤与料理的珍贵原料。',
  },
];

export const GOODS_EXT_BY_ID = Object.fromEntries(GOODS_EXT_CONFIG.map((g) => [g.id, g]));

/**
 * Natural Ship Hull Traits (`slot 1` is intentionally zero-bonus baseline so Test 1 math stays exact!)
 * + 6 Craftable Ship Mods (3 Sail + 3 Hold) + 6 Watercolor Sail Crests.
 */
export const SHIP_SPECS_MODS = {
  hullTraits: {
    1: {
      slot: 1,
      titleZh: '标准均衡商船',
      freightDiscount: 0,
      freshBonusRate: 0,
      souvenirDrop: false,
      descZh: '稳妥轻便的初始自治商船（零偏置标准基准）。',
    },
    2: {
      slot: 2,
      titleZh: '顺风快桅商船',
      freightDiscount: 0.08,
      freshBonusRate: 0.02,
      souvenirDrop: false,
      descZh: '流线双桅省力 8% 航费，生鲜食品抵港享 +2% 鲜度口碑津贴。',
    },
    3: {
      slot: 3,
      titleZh: '稳波宽舱货船',
      freightDiscount: 0.12,
      freshBonusRate: 0,
      heavyFreightCut: 2,
      souvenirDrop: false,
      descZh: '宽体压舱省力 12% 航费，装运 4 舱大件额外缓震省费。',
    },
    4: {
      slot: 4,
      titleZh: '星海礼航旗舰',
      freightDiscount: 0.15,
      freshBonusRate: 0.03,
      souvenirDrop: true,
      descZh: '旗舰减费 15%、生鲜 +3% 鲜度津贴，每次盈利抵港带回传闻碎片。',
    },
  },
  mods: [
    // ---- Sail Slot (3) ----
    {
      id: 'sail_linen_spinnaker',
      slot: 'sail',
      nameZh: '亚麻顺风球帆',
      coins: 420,
      goods: { ship_rigging: 2 },
      freightDiscount: 0.12,
      descZh: '固定航费 -12%（叠加所有减免后仍遵守 ≥ 55% 硬下限）。',
    },
    {
      id: 'sail_trimmed_gaff',
      slot: 'sail',
      nameZh: '精工斜桁主帆',
      coins: 960,
      goods: { ship_rigging: 3, glass_tools: 1 },
      freightDiscount: 0.20,
      descZh: '固定航费 -20%，逆风长航亦稳健省力。',
    },
    {
      id: 'sail_starlight_silk',
      slot: 'sail',
      nameZh: '星海丝绸翼帆',
      coins: 1850,
      goods: { ship_rigging: 4, pearl_craft: 2 },
      freightDiscount: 0.28,
      descZh: '顶级远洋翼帆，固定航费 -28%（受 55% 运费硬下限约束）。',
    },
    // ---- Hold Slot (3) ----
    {
      id: 'hold_ice_box',
      slot: 'hold',
      nameZh: '碎冰保鲜货舱',
      coins: 520,
      goods: { timber: 2, sea_salt: 2 },
      freshBonusRate: 0.05,
      descZh: '跨港实售生鲜(F)/食品(K) 享 +5% 鲜度津贴（全船上限 ≤ +7%）。',
    },
    {
      id: 'hold_shock_rack',
      slot: 'hold',
      nameZh: '减震稳重货架',
      coins: 880,
      goods: { timber: 3, glass_tools: 2 },
      heavyFreightCutPerItem: 4,
      maxHeavyItems: SHOCK_RACK_MAX_HEAVY_ITEMS,
      descZh: '每件 4 舱精品/大件减免 4 贝币装卸损耗（单船最多生效 2 件）。',
    },
    {
      id: 'hold_wake_net',
      slot: 'hold',
      nameZh: '尾流轻曳拖网',
      coins: 760,
      goods: { hemp_fiber: 2, ship_rigging: 2 },
      wakeFishYield: 1,
      descZh: '每次货运抵港顺带收获 +1 份标准鲜鱼入目的港仓。',
    },
  ],
  crests: [
    { id: 'crest_stillwater_wave', nameZh: '静水碧波徽', primary: '#2e8b80', accent: '#f6d888', starter: true },
    { id: 'crest_sakura_petal', nameZh: '海樱落瓣徽', primary: '#e882a2', accent: '#fff5f8', starter: false },
    { id: 'crest_coral_sun', nameZh: '珊瑚暖阳徽', primary: '#d95b43', accent: '#fbe285', starter: false },
    { id: 'crest_whitecliff_anchor', nameZh: '白崖铁锚徽', primary: '#4f6b82', accent: '#e8eff5', starter: false },
    { id: 'crest_royal_star', nameZh: '王都星盘徽', primary: '#5a62a8', accent: '#f7d97e', starter: false },
    { id: 'crest_aurora_whale', nameZh: '极光蓝鲸徽', primary: '#3978a8', accent: '#9ef2e4', starter: false },
  ],
};

export const SHIP_MODS_BY_ID = Object.fromEntries(SHIP_SPECS_MODS.mods.map((m) => [m.id, m]));
export const SHIP_CRESTS_BY_ID = Object.fromEntries(SHIP_SPECS_MODS.crests.map((c) => [c.id, c]));

export const FISHING_ZONES_CONFIG = [
  {
    id: 'near_shallows',
    nameZh: '静水南湾浅海渔场',
    tier: 'near',
    travelDays: 1,
    requiredSpeciesCount: 3,
    stakeCost: 180,
    supplyFee: 18,
    baseFreshFishYield: 4,
    ecoEchoReward: 18,
  },
  {
    id: 'reef_driftwood',
    nameZh: '西外海 · 杉木礁渔场',
    tier: 'near',
    travelDays: 1,
    requiredSpeciesCount: 3,
    stakeCost: 260,
    supplyFee: 24,
    baseFreshFishYield: 5,
    ecoEchoReward: 24,
  },
  {
    id: 'reef_quartz',
    nameZh: '东北外海 · 白石礁渔场',
    tier: 'near',
    travelDays: 1,
    requiredSpeciesCount: 3,
    stakeCost: 300,
    supplyFee: 26,
    baseFreshFishYield: 6,
    ecoEchoReward: 26,
  },
  {
    id: 'reef_pearl',
    nameZh: '东南外海 · 贝珠礁渔场',
    tier: 'near',
    travelDays: 1,
    requiredSpeciesCount: 3,
    stakeCost: 340,
    supplyFee: 28,
    baseFreshFishYield: 6,
    ecoEchoReward: 28,
  },
  {
    id: 'jade_lagoon',
    nameZh: '南洋琉璃珊瑚带',
    tier: 'far',
    requiredPortId: 'jade_glaze',
    travelDays: 2,
    requiredSpeciesCount: 3,
    stakeCost: 620,
    supplyFee: 42,
    baseFreshFishYield: 9,
    ecoEchoReward: 40,
  },
  {
    id: 'jade_trench',
    nameZh: '南洋碧海深流沟',
    tier: 'far',
    requiredPortId: 'jade_glaze',
    travelDays: 3,
    requiredSpeciesCount: 3,
    stakeCost: 780,
    supplyFee: 52,
    baseFreshFishYield: 12,
    ecoEchoReward: 50,
  },
  {
    id: 'frost_shelf',
    nameZh: '霜雾冷流大陆架',
    tier: 'far',
    requiredPortId: 'frost_fjord',
    travelDays: 2,
    requiredSpeciesCount: 3,
    stakeCost: 680,
    supplyFee: 46,
    baseFreshFishYield: 10,
    ecoEchoReward: 44,
  },
  {
    id: 'frost_abyss',
    nameZh: '极光冰渊大渔场',
    tier: 'far',
    requiredPortId: 'frost_fjord',
    travelDays: 3,
    requiredSpeciesCount: 3,
    stakeCost: 860,
    supplyFee: 56,
    baseFreshFishYield: 13,
    ecoEchoReward: 56,
  },
];

export const FISHING_ZONES_BY_ID = Object.fromEntries(FISHING_ZONES_CONFIG.map((z) => [z.id, z]));

export const SINK_BUDGET_CONFIG = {
  targetTotalCoins: 75000,
  layers: {
    L1_foundation: { labelZh: '基础工坊与 4 船舰队', budgetCoins: 7100 },
    L2_craftAndHome: { labelZh: '阳光房家具与工坊精建', budgetCoins: 16000 },
    L3_drydockAndMods: { labelZh: '干船坞 / 2 渔船 / 6 改装件 / 2 总管雇佣', budgetCoins: 20000 },
    L4_guildsAndCharts: { labelZh: '五外港商馆 Lv.1–5 与远洋海图', budgetCoins: 32000 },
  },
  drydockCost: 3000,
  fishingVessels: {
    f1_trawler: { id: 'f1_trawler', nameZh: '浅湾拖网艇', coins: 2400, goods: { timber: 4, ship_rigging: 2 }, maxTier: 'near' },
    f2_coldchain: { id: 'f2_coldchain', nameZh: '远洋冷链船', coins: 5800, goods: { timber: 6, glass_tools: 3, ship_rigging: 3 }, maxTier: 'far' },
  },
  stewardUnlockCosts: {
    farmCraft: { id: 'farmCraft', nameZh: '田园工坊总管', coins: 1600, dailyWage: 30 },
    maritime: { id: 'maritime', nameZh: '海务大副', coins: 2200, dailyWage: 35 },
  },
};
