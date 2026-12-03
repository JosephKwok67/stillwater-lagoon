/**
 * Unified 36-Achievement Cozy Archipelago Compendium (`src/data/achievementsCatalog.js`) for v2.7.0.
 * Pure deterministic evaluation straight from `gameState.data` (ZERO extra save fields, 100% live truth!).
 * Organized into 6 chapters × 6 achievements = 36 achievements total.
 */

export const ACHIEVEMENT_CHAPTERS = [
  { id: 'fishing', titleZh: '垂钓与图鉴', iconUrl: './assets/icons/achievements/chap_fishing.png', color: '#2b8a80' },
  { id: 'life', titleZh: '菜地、料理与家园', iconUrl: './assets/icons/achievements/chap_life.png', color: '#5c913b' },
  { id: 'industry', titleZh: '工坊、干船坞与三礁', iconUrl: './assets/icons/achievements/chap_industry.png', color: '#c86a2c' },
  { id: 'maritime', titleZh: '舰队、改装与远洋', iconUrl: './assets/icons/achievements/chap_maritime.png', color: '#3b6ea5' },
  { id: 'guilds', titleZh: '酒馆、商馆与总管', iconUrl: './assets/icons/achievements/chap_guilds.png', color: '#8a529c' },
  { id: 'community', titleZh: '邻里、四季与传奇', iconUrl: './assets/icons/achievements/chap_community.png', color: '#d45542' },
];

function num(v) {
  return Math.max(0, Number(v) || 0);
}

function dexCount(s) {
  return Object.keys(s?.fishDex || {}).length;
}

function crownCount(s) {
  return Object.values(s?.fishDex || {}).filter((e) => (e?.crownCount || 0) > 0).length;
}

function cookedUniqueCount(s) {
  return Object.keys(s?.cooking?.cookedCounts || {}).filter((k) => (s.cooking.cookedCounts[k] || 0) > 0).length;
}

function builtWorkshopCount(s) {
  return Object.keys(s?.economy?.builtWorkshops || {}).length;
}

function unlockedShipsCount(s) {
  return (s?.economy?.fleet?.ships || []).filter((sh) => sh?.unlocked).length;
}

function maxGuildLevel(s) {
  return Math.max(
    0,
    ...Object.values(s?.economy?.portsExt || {}).map((p) => Number(p?.guildLevel) || 0)
  );
}

function placedDecorCount(s) {
  return Object.values(s?.plazaDecor || {}).filter(Boolean).length;
}

function maxNpcFriend(s) {
  return Math.max(0, ...Object.values(s?.npcFriendship || {}).map((v) => Number(v) || 0));
}

function metNpcCount(s) {
  return Object.values(s?.npcFriendship || {}).filter((v) => (Number(v) || 0) > 0).length;
}

function stakedZoneCount(s) {
  return Object.values(s?.economy?.fishery?.stakedZones || {}).filter((z) => z?.staked).length;
}

export const ACHIEVEMENTS_CATALOG = [
  // ---- Chapter 1: 🎣 垂钓与图鉴 (6) ----
  {
    id: 'ach_first_catch',
    chapter: 'fishing',
    icon: '🎣',
    titleZh: '静水第一竿',
    descZh: '亲手在静水泻湖钓起第 1 尾鱼',
    target: 1,
    progress: (s) => num(s?.stats?.caughtTotal),
  },
  {
    id: 'ach_dex_10',
    chapter: 'fishing',
    icon: '🐟',
    titleZh: '浅礁博物起步',
    descZh: '《海洋生态图鉴》收录达 10 种水域生物',
    target: 10,
    progress: (s) => dexCount(s),
  },
  {
    id: 'ach_dex_25',
    chapter: 'fishing',
    icon: '🐋',
    titleZh: '静水全湾博物家',
    descZh: '《海洋生态图鉴》收录达 25 种水域生物',
    target: 25,
    progress: (s) => dexCount(s),
  },
  {
    id: 'ach_dex_35',
    chapter: 'fishing',
    icon: '🌟',
    titleZh: '35 鱼全生态传奇',
    descZh: '集齐全部 35 种四季与外海三礁海洋生物',
    target: 35,
    progress: (s) => dexCount(s),
  },
  {
    id: 'ach_crown_5',
    chapter: 'fishing',
    icon: '👑',
    titleZh: '王冠巨物猎手',
    descZh: '亲手钓获 5 种不同鱼类的王冠大物纪录',
    target: 5,
    progress: (s) => crownCount(s),
  },
  {
    id: 'ach_coral_sanctuary',
    chapter: 'fishing',
    icon: '🪸',
    titleZh: '星夜珊瑚圣殿',
    descZh: '用放生回响将南湾 3D 活体珊瑚礁培育至满级 Stage 3',
    target: 3,
    progress: (s) => num(s?.economy?.longTermProgression?.coralReefStage),
  },

  // ---- Chapter 2: 🌾 菜地、料理与家园 (6) ----
  {
    id: 'ach_farm_harvest_1',
    chapter: 'life',
    icon: '🌱',
    titleZh: '向阳菜园初收',
    descZh: '在自家 12 格向阳菜地收获首批海滨鲜蔬',
    target: 1,
    progress: (s) => num(s?.economy?.milestones?.harvestedTotal),
  },
  {
    id: 'ach_farm_harvest_30',
    chapter: 'life',
    icon: '🌾',
    titleZh: '风车金穗农夫',
    descZh: '累计收获 30 件向阳菜地作物',
    target: 30,
    progress: (s) => num(s?.economy?.milestones?.harvestedTotal),
  },
  {
    id: 'ach_cook_4',
    chapter: 'life',
    icon: '🍲',
    titleZh: '海风暖灶厨师',
    descZh: '亲手烹制 4 道不同种类的海岛治愈料理',
    target: 4,
    progress: (s) => cookedUniqueCount(s),
  },
  {
    id: 'ach_cook_12',
    chapter: 'life',
    icon: '👨‍🍳',
    titleZh: '静水食谱大满贯',
    descZh: '亲手烹制全部 12 道海滨绘本料理',
    target: 12,
    progress: (s) => cookedUniqueCount(s),
  },
  {
    id: 'ach_sunroom_built',
    chapter: 'life',
    icon: '🏡',
    titleZh: '海景玻璃阳光房',
    descZh: '扩建自家东翼二阶海景玻璃阳光房与 10 尾珊瑚水族箱',
    target: 1,
    progress: (s) => (s?.home?.sunroomBuilt ? 1 : 0),
  },
  {
    id: 'ach_home_furniture_6',
    chapter: 'life',
    icon: '🛋️',
    titleZh: '暖木软装设计师',
    descZh: '在自家小屋与阳光房内摆放 ≥ 6 件手作家具',
    target: 6,
    progress: (s) => (s?.home?.placedFurniture || []).length,
  },

  // ---- Chapter 3: 🏭 工坊、干船坞与三礁 (6) ----
  {
    id: 'ach_workshop_first',
    chapter: 'industry',
    icon: '🏗️',
    titleZh: '静水实景建坊',
    descZh: '在待建空地实景落成第 1 座 3D 工坊建筑',
    target: 1,
    progress: (s) => builtWorkshopCount(s),
  },
  {
    id: 'ach_workshop_all4',
    chapter: 'industry',
    icon: '🏭',
    titleZh: '四大空地全盛',
    descZh: '将全岛 4 处木围栏空地全部建成永久工坊',
    target: 4,
    progress: (s) => builtWorkshopCount(s),
  },
  {
    id: 'ach_pm2_any',
    chapter: 'industry',
    icon: '⚙️',
    titleZh: 'PM2 进阶匠艺',
    descZh: '将任意 2 座岛屿生产工坊升级至 PM2 产线',
    target: 2,
    progress: (s) => Object.values(s?.economy?.buildings || {}).filter((b) => (b?.pmLevel || 1) >= 2).length,
  },
  {
    id: 'ach_drydock_built',
    chapter: 'industry',
    icon: '⚓',
    titleZh: '东港干船坞落成',
    descZh: '在东港内湾实景建成木构干船坞与泊位',
    target: 1,
    progress: (s) => (s?.economy?.fishery?.drydockBuilt ? 1 : 0),
  },
  {
    id: 'ach_two_trawlers',
    chapter: 'industry',
    icon: '🚢',
    titleZh: '双渔船齐下水',
    descZh: '打造拥有「浅湾拖网艇」与「远洋冷链船」2 艘作业渔船',
    target: 2,
    progress: (s) =>
      ['f1_trawler', 'f2_coldchain'].filter((id) => s?.economy?.fishery?.vessels?.[id]?.owned).length,
  },
  {
    id: 'ach_outer_bottles_4',
    chapter: 'industry',
    icon: '🍾',
    titleZh: '外海三礁拾瓶人',
    descZh: '登临外海三礁累计收集 4 枚漂流瓶故事',
    target: 4,
    progress: (s) => (s?.outerReefs?.discoveredBottles || []).length,
  },

  // ---- Chapter 4: ⛵ 商贸与远洋 (6) ----
  {
    id: 'ach_first_profit_voyage',
    chapter: 'maritime',
    icon: '⛵',
    titleZh: '首次跨海盈利',
    descZh: '完成第 1 个盈利的跨港商船航次',
    target: 1,
    progress: (s) => num(s?.economy?.fleet?.profitableVoyages),
  },
  {
    id: 'ach_fleet_all4',
    chapter: 'maritime',
    icon: '🧭',
    titleZh: '四桅商队满编',
    descZh: '解锁全部 4 艘静水自治双桅商船',
    target: 4,
    progress: (s) => unlockedShipsCount(s),
  },
  {
    id: 'ach_autoroute_on',
    chapter: 'maritime',
    icon: '🔄',
    titleZh: '海路自动往返',
    descZh: '为至少 1 艘商船开启每日昏市自动往返托管',
    target: 1,
    progress: (s) =>
      Object.values(s?.economy?.merchantFleetExt || {}).filter((sh) => sh?.autoRoute?.enabled).length,
  },
  {
    id: 'ach_ship_mods_3',
    chapter: 'maritime',
    icon: '🛠️',
    titleZh: '造船厂改装行家',
    descZh: '累计打造 3 件主帆或货舱改装件',
    target: 3,
    progress: (s) => (s?.economy?.unlockedMods || []).length,
  },
  {
    id: 'ach_far_jade',
    chapter: 'maritime',
    icon: '🏺',
    titleZh: '南洋琉璃通航',
    descZh: '拼齐四源海图并正式通航「南洋琉璃群岛」',
    target: 1,
    progress: (s) => (s?.economy?.portsExt?.jade_glaze?.unlocked ? 1 : 0),
  },
  {
    id: 'ach_far_frost',
    chapter: 'maritime',
    icon: '🌌',
    titleZh: '极光冰湾远征',
    descZh: '拼齐四源海图并正式通航「霜雾极光峡湾」',
    target: 1,
    progress: (s) => (s?.economy?.portsExt?.frost_fjord?.unlocked ? 1 : 0),
  },

  // ---- Chapter 5: 🏛️ 酒馆、商馆与总管 (6) ----
  {
    id: 'ach_tavern_tea_3',
    chapter: 'guilds',
    icon: '🍵',
    titleZh: '海风茶客常驻',
    descZh: '在海风酒馆累计请往来船客喝海茶 3 次',
    target: 3,
    progress: (s) => num(s?.economy?.tavern?.teaTreatsCount),
  },
  {
    id: 'ach_contract_first',
    chapter: 'guilds',
    icon: '📜',
    titleZh: '海运长约首单',
    descZh: '圆满交割第 1 份海风酒馆每周长期契约',
    target: 1,
    progress: (s) => num(s?.economy?.tavern?.contracts?.completedCount),
  },
  {
    id: 'ach_contract_5',
    chapter: 'guilds',
    icon: '🎖️',
    titleZh: '群岛信誉船长',
    descZh: '累计完成 5 份海运长期契约',
    target: 5,
    progress: (s) => num(s?.economy?.tavern?.contracts?.completedCount),
  },
  {
    id: 'ach_guild_lv3',
    chapter: 'guilds',
    icon: '📦',
    titleZh: '海外中转仓启幕',
    descZh: '将任意外港商馆升至 Lv.3 开启 24 格海外中转仓',
    target: 3,
    progress: (s) => maxGuildLevel(s),
  },
  {
    id: 'ach_guild_lv5',
    chapter: 'guilds',
    icon: '🏛️',
    titleZh: '海洋商馆总舵',
    descZh: '将任意外港商馆晋升至满级 Lv.5 并解锁专属主帆纹章',
    target: 5,
    progress: (s) => maxGuildLevel(s),
  },
  {
    id: 'ach_both_stewards',
    chapter: 'guilds',
    icon: '🎩',
    titleZh: '双总管辅佐全岛',
    descZh: '聘请田园工坊总管与海务大副共同登岛',
    target: 2,
    progress: (s) =>
      ['farmCraft', 'maritime'].filter((id) => s?.economy?.stewards?.[id]?.unlocked).length,
  },

  // ---- Chapter 6: ❤️ 邻里、四季与传奇 (6) ----
  {
    id: 'ach_meet_all7',
    chapter: 'community',
    icon: '👋',
    titleZh: '静水七邻相识',
    descZh: '与全岛 7 位小镇居民均建立羁绊好感',
    target: 7,
    progress: (s) => metNpcCount(s),
  },
  {
    id: 'ach_best_friend',
    chapter: 'community',
    icon: '❤️',
    titleZh: '静水知己满心',
    descZh: '与任意一位小镇居民好感度达到 150（Lv.3 知己）',
    target: 150,
    progress: (s) => maxNpcFriend(s),
  },
  {
    id: 'ach_festival_1',
    chapter: 'community',
    icon: '🎆',
    titleZh: '海岛盛会见证者',
    descZh: '参与任意一季第 28 天盛大庆典并领取釉面徽章',
    target: 1,
    progress: (s) => (s?.festivals?.claimedBadges || []).length,
  },
  {
    id: 'ach_plaza_decor_4',
    chapter: 'community',
    icon: '🎀',
    titleZh: '花街广场美化师',
    descZh: '用街区装饰章永久建成 ≥ 4 处公共美化摆件',
    target: 4,
    progress: (s) => placedDecorCount(s),
  },
  {
    id: 'ach_staked_zones_4',
    chapter: 'community',
    icon: '🚩',
    titleZh: '四海定标导航家',
    descZh: '手钓并完成 4 处渔场的海图定标',
    target: 4,
    progress: (s) => stakedZoneCount(s),
  },
  {
    id: 'ach_stillwater_tycoon',
    chapter: 'community',
    icon: '💰',
    titleZh: '静水群岛繁华大亨',
    descZh: '随身可用贝币突破 10,000（或累计拥有繁盛商港资产）',
    target: 10000,
    progress: (s) => num(s?.coins),
  },
];

export function evaluateAchievements(gameStateData) {
  const items = ACHIEVEMENTS_CATALOG.map((spec) => {
    const cur = Math.max(0, Math.floor(Number(spec.progress(gameStateData)) || 0));
    const unlocked = cur >= spec.target;
    const pct = Math.min(100, Math.round((cur / Math.max(1, spec.target)) * 100));
    return {
      ...spec,
      current: Math.min(cur, spec.target),
      rawCurrent: cur,
      unlocked,
      pct,
    };
  });
  const unlockedCount = items.filter((i) => i.unlocked).length;
  return {
    items,
    totalCount: items.length,
    unlockedCount,
    completionPct: Math.round((unlockedCount / Math.max(1, items.length)) * 100),
  };
}
