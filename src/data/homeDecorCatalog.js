/**
 * v2.5.0 Home Tier-2 Glass Sunroom Upgrade Spec, 16 Handcrafted Gouache Furniture Pieces
 * & Strict Interior Red-Zone Protection Table (`src/data/homeDecorCatalog.js`).
 */

export const SUNROOM_UPGRADE_SPEC = {
  id: 'home_tier2_sunroom',
  nameZh: '海景玻璃阳光房（二阶扩建）',
  coins: 480,
  goods: {
    timber: 4,
    glass_tools: 2,
  },
  aquariumCapBase: 6,
  aquariumCapSunroom: 10,
  perksZh: [
    '东翼延展通透木框玻璃花房，室内可漫步与装扮面积扩大 65%',
    '生态鱼缸升级为「珊瑚礁全景水族箱」，活鱼饲养上限 6 → 10 尾',
    '内置 2 只四季恒温花钵，冬季也能无减速培育星露月光莓与樱桃番茄',
  ],
};

export const GRID_STEP = 0.25;

// Local room bounds inside `player_home` (width 5.4 -> halfW 2.7, depth 4.4 -> halfD 2.2)
export const BASE_ROOM_BOUNDS = {
  minX: -2.35,
  maxX: 2.35,
  minZ: -1.85,
  maxZ: 1.85,
};

// Sunroom east wing bounds (local X extends +2.35 -> +4.45 cleanly into the open east lawn!)
export const SUNROOM_WING_BOUNDS = {
  minX: 2.35,
  maxX: 4.45,
  minZ: -1.45,
  maxZ: 1.30,
};

/**
 * Built-in forbidden red zones (doorway swing arc, bed, aquarium front, kitchen counter, cabinet).
 * Furniture cannot overlap any red zone so the player can NEVER soft-lock doors or interactions!
 */
export const HOME_RED_ZONES = [
  { id: 'doorway', labelZh: '正门开合净空区', minX: -1.65, maxX: -0.22, minZ: 0.72, maxZ: 2.25 },
  { id: 'bed', labelZh: '红格小床', minX: -2.35, maxX: -0.78, minZ: -2.10, maxZ: -0.22 },
  { id: 'aquarium', labelZh: '生态大鱼缸观赏区', minX: -0.35, maxX: 2.15, minZ: -2.10, maxZ: -0.95 },
  { id: 'kitchen', labelZh: '窗边料理灶台', minX: 0.22, maxX: 1.35, minZ: 0.90, maxZ: 1.70 },
  { id: 'side_cab', labelZh: '杂物柜', minX: 1.72, maxX: 2.35, minZ: -0.02, maxZ: 0.76 },
];

export const FURNITURE_SETS = {
  woodcraft: { id: 'woodcraft', nameZh: '海风木作组', icon: '🪵' },
  hearth: { id: 'hearth', nameZh: '暖炉织物组', icon: '🔥' },
  nautical: { id: 'nautical', nameZh: '航海博物组', icon: '🧭' },
  conservatory: { id: 'conservatory', nameZh: '阳光花房组', icon: '🌿' },
};

export const HOME_FURNITURE_CATALOG = [
  // ---- Set 1: 海风木作组 ----
  {
    id: 'furn_oak_table',
    set: 'woodcraft',
    nameZh: '橡木圆茶桌',
    price: 75,
    starterQty: 1,
    size: [0.85, 0.85],
    walkable: false,
    icon: '🪵',
    accentHex: '#c98e4e',
    desc: '蜂蜜色实木圆桌，摆上刚烤好的麦面包与红茶刚刚好。',
  },
  {
    id: 'furn_rattan_chair',
    set: 'woodcraft',
    nameZh: '藤编海风椅',
    price: 55,
    starterQty: 1,
    size: [0.58, 0.58],
    walkable: false,
    icon: '🪑',
    accentHex: '#d9a662',
    desc: '手工海草编织靠背扶手椅，配亚麻软垫。',
  },
  {
    id: 'furn_tea_cabinet',
    set: 'woodcraft',
    nameZh: '海蓝餐边柜',
    price: 110,
    starterQty: 0,
    size: [1.05, 0.48],
    walkable: false,
    icon: '🗄️',
    accentHex: '#4f9499',
    desc: '海松青漆木柜，陈列着陶瓷杯碟与果酱罐。',
  },
  {
    id: 'furn_stool_pair',
    set: 'woodcraft',
    nameZh: '原木矮圆凳',
    price: 40,
    starterQty: 0,
    size: [0.46, 0.46],
    walkable: false,
    icon: '🪵',
    accentHex: '#b87d44',
    desc: '小巧敦实的松木圆凳，随时给来串门的邻居落座。',
  },

  // ---- Set 2: 暖炉织物组 ----
  {
    id: 'furn_woven_rug',
    set: 'hearth',
    nameZh: '暖橙织花圆毯',
    price: 65,
    starterQty: 1,
    size: [1.55, 1.55],
    walkable: true,
    icon: '🧶',
    accentHex: '#d96b45',
    desc: '柔软厚实的手编花毯（可踩踏，可叠放在桌椅下方）。',
  },
  {
    id: 'furn_sea_rug',
    set: 'hearth',
    nameZh: '海雾蓝编织长毯',
    price: 85,
    starterQty: 0,
    size: [1.85, 1.05],
    walkable: true,
    icon: '🌊',
    accentHex: '#4c9ba3',
    desc: '波浪纹亚麻织毯，铺在鱼缸或阳光房地面宛如浅湾（可踩踏）。',
  },
  {
    id: 'furn_hearth_stove',
    set: 'hearth',
    nameZh: '红砖迷你暖炉',
    price: 185,
    starterQty: 0,
    size: [0.82, 0.68],
    walkable: false,
    emissive: true,
    icon: '🔥',
    accentHex: '#d45836',
    desc: '噼啪跳动着温暖橙火的欧式铸铁砖炉，冬夜幸福感拉满。',
  },
  {
    id: 'furn_plush_sofa',
    set: 'hearth',
    nameZh: '奶油格纹双人沙发',
    price: 160,
    starterQty: 0,
    size: [1.36, 0.68],
    walkable: false,
    icon: '🛋️',
    accentHex: '#e6be82',
    desc: '松软奶油织布配红格抱枕，小狗最爱蜷在旁边的角落。',
  },

  // ---- Set 3: 航海博物组 ----
  {
    id: 'furn_bookshelf',
    set: 'nautical',
    nameZh: '原木博物书架',
    price: 130,
    starterQty: 0,
    size: [1.08, 0.44],
    walkable: false,
    icon: '📚',
    accentHex: '#8d5b34',
    desc: '塞满海洋生态图册、航海日志与贝壳标本的橡木高书架。',
  },
  {
    id: 'furn_astrolabe_desk',
    set: 'nautical',
    nameZh: '航海星盘书桌',
    price: 155,
    starterQty: 0,
    size: [1.18, 0.62],
    walkable: false,
    icon: '🧭',
    accentHex: '#b37a3e',
    desc: '铺着羊皮纸海图与黄铜罗盘的手账写字台。',
  },
  {
    id: 'furn_ship_bottle',
    set: 'nautical',
    nameZh: '瓶中双桅船展架',
    price: 120,
    starterQty: 0,
    size: [0.62, 0.44],
    walkable: false,
    icon: '⛵',
    accentHex: '#3f8a94',
    desc: '玻璃瓶里微缩着一艘扬满珊瑚红风帆的静水商船。',
  },
  {
    id: 'furn_globe_stand',
    set: 'nautical',
    nameZh: '群岛黄铜地球仪',
    price: 140,
    starterQty: 0,
    size: [0.56, 0.56],
    walkable: false,
    icon: '🌐',
    accentHex: '#d4a648',
    desc: '复古羊皮纸涂装仪球，轻轻一转便能望见群岛航道。',
  },

  // ---- Set 4: 阳光花房组 ----
  {
    id: 'furn_shell_lamp',
    set: 'conservatory',
    nameZh: '贝壳暖光落地灯',
    price: 115,
    starterQty: 0,
    size: [0.48, 0.48],
    walkable: false,
    emissive: true,
    icon: '🐚',
    accentHex: '#f5d284',
    desc: '扇贝灯罩透出柔润蜂蜜光，傍晚自动温柔点亮。',
  },
  {
    id: 'furn_monstera_pot',
    set: 'conservatory',
    nameZh: '龟背竹陶盆栽',
    price: 60,
    starterQty: 1,
    size: [0.54, 0.54],
    walkable: false,
    icon: '🪴',
    accentHex: '#4f9c54',
    desc: '红陶花盆里舒展着油亮青翠的龟背竹叶片。',
  },
  {
    id: 'furn_sakura_bonsai',
    set: 'conservatory',
    nameZh: '海樱盆景木座',
    price: 135,
    starterQty: 0,
    size: [0.58, 0.52],
    walkable: false,
    icon: '🌸',
    accentHex: '#ef92b0',
    desc: '常年绽放淡粉小花的迷你海樱盆景，自带春日微香。',
  },
  {
    id: 'furn_tea_trolley',
    set: 'conservatory',
    nameZh: '海风下午茶推车',
    price: 125,
    starterQty: 0,
    size: [0.84, 0.52],
    walkable: false,
    icon: '🫖',
    accentHex: '#d68952',
    desc: '双层铜轮木推车，摆着鲜果塔与手冲花茶壶。',
  },
];

export const HOME_FURNITURE_BY_ID = Object.fromEntries(
  HOME_FURNITURE_CATALOG.map((item) => {
    item.iconUrl = `./assets/icons/furniture/${item.id}.png`;
    return [item.id, item];
  })
);

export function renderFurnitureIcon(spec, className = 'hd-furn-img') {
  if (!spec) return '';
  if (spec.iconUrl) {
    return `<img class="${className}" src="${spec.iconUrl}" alt="${spec.nameZh}" loading="lazy" />`;
  }
  return `<span>${spec.icon || '🪑'}</span>`;
}

export function createDefaultHomeState() {
  const owned = {};
  for (const item of HOME_FURNITURE_CATALOG) {
    if (item.starterQty > 0) owned[item.id] = item.starterQty;
  }
  return {
    sunroomBuilt: false,
    sunroomBuiltDay: null,
    ownedFurniture: owned,
    placedFurniture: [
      { uid: 'starter_pot_1', itemId: 'furn_monstera_pot', x: -2.0, z: 0.5, rot: 0 },
      { uid: 'starter_chair_1', itemId: 'furn_rattan_chair', x: 1.25, z: -0.5, rot: 3 },
    ],
    greenhousePots: [
      { slot: 0, cropId: null, growthDays: 0, watered: false },
      { slot: 1, cropId: null, growthDays: 0, watered: false },
    ],
  };
}
