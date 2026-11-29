/**
 * Coastal 12-Plot Sunny Garden Crop Catalog, Fish Fertilizer & Eco Bait Recipes (v1.1.5).
 * Designed for a cozy, stress-free Animal Crossing × Ghibli fishing-and-farming loop!
 */

export const FERTILIZER_ITEM_ID = 'item_fish_fertilizer';

export const FARM_CROPS = [
  {
    id: 'wheat',
    nameZh: '海风黄金麦',
    seedId: 'seed_wheat',
    cropItemId: 'crop_wheat',
    seedPrice: 15,
    sellPrice: 36,
    growDays: 1,
    yieldMin: 1,
    yieldMax: 2,
    accentHex: '#e6b23e',
    leafHex: 0x7cb342,
    fruitHex: 0xf0c24b,
    desc: '迎着海风一日成穗，清甜麦香是手搓面团香饵与彩绘拟饵的基础原料。',
    iconSvg: `<svg viewBox="0 0 36 36" fill="none"><path d="M18 32V11" stroke="#8a6224" stroke-width="2.4" stroke-linecap="round"/><ellipse cx="13.5" cy="14" rx="3.4" ry="5.2" transform="rotate(-28 13.5 14)" fill="#f2c44c" stroke="#8a6224" stroke-width="1.3"/><ellipse cx="22.5" cy="14" rx="3.4" ry="5.2" transform="rotate(28 22.5 14)" fill="#f2c44c" stroke="#8a6224" stroke-width="1.3"/><ellipse cx="13" cy="21" rx="3.2" ry="4.8" transform="rotate(-32 13 21)" fill="#eab63c" stroke="#8a6224" stroke-width="1.3"/><ellipse cx="23" cy="21" rx="3.2" ry="4.8" transform="rotate(32 23 21)" fill="#eab63c" stroke="#8a6224" stroke-width="1.3"/><ellipse cx="18" cy="8.5" rx="3" ry="5" fill="#f9d86c" stroke="#8a6224" stroke-width="1.3"/></svg>`,
  },
  {
    id: 'radish',
    nameZh: '海盐甜萝卜',
    seedId: 'seed_radish',
    cropItemId: 'crop_radish',
    seedPrice: 22,
    sellPrice: 58,
    growDays: 2,
    yieldMin: 1,
    yieldMax: 2,
    accentHex: '#dc6b67',
    leafHex: 0x5ca449,
    fruitHex: 0xf4ece1,
    desc: '脆嫩多汁的小海盐白萝卜，切丁配少许回响灵气可自制鲜甜虾仁诱饵。',
    iconSvg: `<svg viewBox="0 0 36 36" fill="none"><path d="M18 13C15 7 10 6 9 9C11 11 14 13 18 14Z" fill="#5da649" stroke="#2f5e24" stroke-width="1.3"/><path d="M18 13C21 7 26 6 27 9C25 11 22 13 18 14Z" fill="#6fb854" stroke="#2f5e24" stroke-width="1.3"/><path d="M18 13C17 7 19 4 20 7C20 9 19 12 18 13Z" fill="#7ec960" stroke="#2f5e24" stroke-width="1.2"/><path d="M11 19C11 14.5 14.2 12.5 18 12.5C21.8 12.5 25 14.5 25 19C25 24 20.5 28 18 32C15.5 28 11 24 11 19Z" fill="#f7f1e6" stroke="#8c6d56" stroke-width="1.5"/><path d="M11.6 18.2C12 14.7 14.6 12.8 18 12.8C21.4 12.8 24 14.7 24.4 18.2C22 19.6 14 19.6 11.6 18.2Z" fill="#e56c65"/></svg>`,
  },
  {
    id: 'tomato',
    nameZh: '向阳樱桃番茄',
    seedId: 'seed_tomato',
    cropItemId: 'crop_tomato',
    seedPrice: 26,
    sellPrice: 70,
    growDays: 2,
    yieldMin: 2,
    yieldMax: 3,
    accentHex: '#d94836',
    leafHex: 0x4d943f,
    fruitHex: 0xe34a38,
    desc: '饱吸日光的小红果，色泽艳丽，能与麦穗一起调制远洋大鱼钟爱的彩绘拟饵。',
    iconSvg: `<svg viewBox="0 0 36 36" fill="none"><circle cx="18" cy="21" r="10.5" fill="#e54d39" stroke="#7d251b" stroke-width="1.5"/><ellipse cx="14.2" cy="17.5" rx="2.6" ry="1.8" transform="rotate(-25 14.2 17.5)" fill="#ff9f8e" opacity="0.8"/><path d="M18 11.5L13.5 9.5L16.5 13L12.5 14.5L18 13.5L23.5 14.5L19.5 13L22.5 9.5L18 11.5Z" fill="#5aa144" stroke="#2d5b20" stroke-width="1.1" stroke-linejoin="round"/><path d="M18 11.5V7.5" stroke="#3c6e2c" stroke-width="2" stroke-linecap="round"/></svg>`,
  },
  {
    id: 'moonberry',
    nameZh: '星露月光莓',
    seedId: 'seed_moonberry',
    cropItemId: 'crop_moonberry',
    seedPrice: 48,
    sellPrice: 145,
    growDays: 3,
    yieldMin: 1,
    yieldMax: 2,
    accentHex: '#667ce0',
    leafHex: 0x3f8f7c,
    fruitHex: 0x7089f2,
    desc: '夜里会泛出淡蓝萤光的奇异浆果，融合放生回响即可手作深海夜光诱饵。',
    iconSvg: `<svg viewBox="0 0 36 36" fill="none"><path d="M18 12C14 8 9 9 10 13C12 14 15 14 18 13Z" fill="#4aa08a" stroke="#21594c" stroke-width="1.2"/><path d="M18 12C22 8 27 9 26 13C24 14 21 14 18 13Z" fill="#5cb89f" stroke="#21594c" stroke-width="1.2"/><circle cx="14" cy="21" r="6" fill="#687ee6" stroke="#2e3b82" stroke-width="1.4"/><circle cx="22.5" cy="22" r="5.5" fill="#7c92f5" stroke="#2e3b82" stroke-width="1.4"/><circle cx="18" cy="26.5" r="5.2" fill="#8fa6ff" stroke="#2e3b82" stroke-width="1.4"/><circle cx="13" cy="19.5" r="1.4" fill="#e6f0ff"/><circle cx="21.5" cy="20.5" r="1.3" fill="#e6f0ff"/><circle cx="17.2" cy="25.2" r="1.2" fill="#e6f0ff"/></svg>`,
  },
];

export const FARM_CROP_MAP = new Map(FARM_CROPS.map((c) => [c.id, c]));

export const BAIT_CRAFT_RECIPES = [
  {
    id: 'craft_dough',
    baitId: 'bait_dough',
    nameZh: '手作面团香饵 ×6',
    outCount: 6,
    ingredients: [{ itemId: 'crop_wheat', label: '海风黄金麦', count: 1 }],
    echoCost: 0,
    note: '新鲜现磨麦香，轻松吸引浅滩锦鲤、灯鱼与小鱼群。',
  },
  {
    id: 'craft_shrimp',
    baitId: 'bait_shrimp',
    nameZh: '生态鲜甜虾仁 ×5',
    outCount: 5,
    ingredients: [{ itemId: 'crop_radish', label: '海盐甜萝卜', count: 1 }],
    echoCost: 1,
    note: '清脆海盐提鲜，主攻中段苔藓小岛礁石鱼、鲷鱼与乌贼。',
  },
  {
    id: 'craft_lure',
    baitId: 'bait_lure',
    nameZh: '果香彩绘拟饵 ×4',
    outCount: 4,
    ingredients: [
      { itemId: 'crop_tomato', label: '向阳樱桃番茄', count: 1 },
      { itemId: 'crop_wheat', label: '海风黄金麦', count: 1 },
    ],
    echoCost: 0,
    note: '艳红果皮染色配重，专为深蓝外海金枪鱼与鰤鱼打造。',
  },
  {
    id: 'craft_glow',
    baitId: 'bait_glow',
    nameZh: '星露夜光诱饵 ×4',
    outCount: 4,
    ingredients: [{ itemId: 'crop_moonberry', label: '星露月光莓', count: 1 }],
    echoCost: 2,
    note: '自带月光莓天然微光，黄昏与星夜深海银带鱼和巨物克星！',
  },
];

export function getCropSpec(cropId) {
  return FARM_CROP_MAP.get(cropId) || null;
}
