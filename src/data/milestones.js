/**
 * Pure Data Tables for v1.0 Cozy Progression:
 *  - Fish Compendium Milestones (3 / 8 / 14 / 20 / 25 species)
 *  - Lagoon Restoration Stages (spending Echo Points for real visible world magic!)
 *  - NPC Friendship Levels & Unlockable Perks
 */

export const DEX_MILESTONES = [
  {
    id: 'dex_3',
    target: 3,
    title: '初识静水',
    desc: '收录 3 种水域生物图鉴',
    rewardCoins: 80,
    rewardBait: { id: 'bait_shrimp', qty: 6, nameZh: '鲜甜虾仁' },
    badge: '🌿 浅滩新手',
  },
  {
    id: 'dex_8',
    target: 8,
    title: '礁石探险家',
    desc: '收录 8 种水域生物图鉴',
    rewardCoins: 180,
    rewardBait: { id: 'bait_lure', qty: 5, nameZh: '彩绘拟饵' },
    badge: '🪨 岩礁行者',
  },
  {
    id: 'dex_14',
    target: 14,
    title: '海湾博物志',
    desc: '收录 14 种水域生物图鉴',
    rewardCoins: 340,
    rewardBait: { id: 'bait_glow', qty: 5, nameZh: '夜光诱饵' },
    badge: '📖 静水博物手',
  },
  {
    id: 'dex_20',
    target: 20,
    title: '远洋寻踪者',
    desc: '收录 20 种水域生物图鉴',
    rewardCoins: 560,
    rewardBait: { id: 'bait_glow', qty: 8, nameZh: '夜光诱饵' },
    badge: '🐋 深海远航家',
  },
  {
    id: 'dex_25',
    target: 25,
    title: '静水泻湖全图鉴',
    desc: '收录 25 种静水泻湖水域生物！',
    rewardCoins: 1200,
    rewardBait: { id: 'bait_lure', qty: 10, nameZh: '彩绘拟饵' },
    badge: '👑 泻湖博物守护者',
  },
  {
    id: 'dex_30',
    target: 30,
    title: '外海三礁博物家',
    desc: '收录 30 种含外海三礁珍稀生物！',
    rewardCoins: 1650,
    rewardBait: { id: 'bait_glow', qty: 12, nameZh: '夜光诱饵' },
    badge: '🏝️ 三礁远航博物家',
  },
  {
    id: 'dex_35',
    target: 35,
    title: '静水群岛全生态大师',
    desc: '集齐全部 35 种四季与外海三礁海洋生物！',
    rewardCoins: 2800,
    rewardBait: { id: 'bait_glow', qty: 18, nameZh: '夜光诱饵' },
    badge: '🌟 群岛海洋传奇',
  },
];

export const RESTORATION_STAGES = [
  {
    level: 1,
    costEcho: 30,
    title: '碧莲初绽',
    icon: '🪷',
    summary: '泻湖浅湾绽放更多粉白睡莲与花朵，浅水鱼群更亲近船边。',
    worldEffectZh: '解锁额外睡莲盛开群落 + 浅水咬钩更快',
  },
  {
    level: 2,
    costEcho: 70,
    title: '萤火漫湾',
    icon: '✨',
    summary: '每逢黄金日落与静谧星夜，渔村草坡与水岸升起漫天柔和暖金萤火虫。',
    worldEffectZh: '解锁黄昏/星夜 64 只动态萤火虫生态粒子',
  },
  {
    level: 3,
    costEcho: 130,
    title: '潮汐丰沛',
    icon: '🌊',
    summary: '静水生机勃勃，大物与稀有「王冠」体型鱼类的现身概率永久提升！',
    worldEffectZh: '大物/王冠体型概率 +25% · 焦散水光更澄澈',
  },
  {
    level: 4,
    costEcho: 220,
    title: '静水守护者',
    icon: '🌟',
    summary: '泻湖铭记你的温柔善意——深海珍稀巨物更愿靠近外湾，授予永久守护徽章。',
    worldEffectZh: '深海大鱼巡游范围扩大 + 萤火更盛 + 守护者称号',
  },
];

export const NPC_PROFILES = {
  npc_market: {
    id: 'npc_market',
    nameZh: '阿莲',
    titleZh: '渔市老板娘',
    portrait: 'npc_market',
    perkByLevel: [
      '熟客起步：每日推荐 2 种 1.5 倍高价鱼',
      'Lv.1 渔市熟面孔：卖鱼额外 +5% 贝币小费',
      'Lv.2 渔市老友：卖鱼额外 +10% 贝币小费',
      'Lv.3 静水知己：卖鱼额外 +15% 贝币小费 + 独家鱼讯',
    ],
    levelThresholds: [0, 30, 80, 150],
  },
  npc_artisan: {
    id: 'npc_artisan',
    nameZh: '老周',
    titleZh: '渔具工匠',
    portrait: 'npc_artisan',
    perkByLevel: [
      '熟客起步：供应 4 种手工鱼竿与特制鱼饵',
      'Lv.1 工坊学徒：购买鱼饵享 9 折优惠',
      'Lv.2 匠心挚友：购买鱼饵享 85 折优惠',
      'Lv.3 传世钓友：鱼饵 8 折 + 老周秘传控线诀窍',
    ],
    levelThresholds: [0, 30, 80, 150],
  },
  npc_lighthouse: {
    id: 'npc_lighthouse',
    nameZh: '海伯',
    titleZh: '灯塔守望者',
    portrait: 'npc_lighthouse',
    perkByLevel: [
      '熟客起步：观潮切时辰 + 深海巨物传说',
      'Lv.1 守塔同路人：解锁每日生态线索科普悬赏加成',
      'Lv.2 潮汐之友：委托奖励额外 +15% 贝币',
      'Lv.3 灯塔传人：委托奖励 +25% 贝币 + 珍藏星海寄语',
    ],
    levelThresholds: [0, 30, 80, 150],
  },
  ...Object.fromEntries([
    ['npc_exchange', '沈伯', '交易所掌柜', '账房麦团饵'],
    ['npc_mayor', '梅姨', '自治议事长', '甜萝卜面饵'],
    ['npc_harbormaster', '雷船长', '东港港务长', '珊瑚红远洋拟饵'],
    ['npc_chef', '小满', '海滨小酒馆主厨', '暖灶萝卜虾饵'],
  ].map(([id, nameZh, titleZh, recipe]) => [id, {
    id, nameZh, titleZh, portrait: id, levelThresholds: [0, 30, 80, 150],
    perkByLevel: ['聊聊行情或领一份送餐委托', `赠送料理可获回礼配方「${recipe}」`, '岛镇老朋友', '静水知己'],
  }])),
};
