/**
 * YOIsland (YourOwnIsland) v4.0-alpha — M1 & M2 Data-Driven Part, Tool & Material Registry.
 *
 * Covers:
 *   - 4-way orientation helpers (N / E / S / W aligned to Three.js Y-up right-handed coords)
 *   - Core gathering & contraption materials
 *   - 5 hand tools (`axe`, `pickaxe`, `hoe`, `bucket`, `fishing_rod`)
 *   - 4 free-build structures (`tilled_soil`, `wood_pier_tile`, `stone_foundation`, `shipyard_pad`)
 *   - All 9 M2 contraption parts (`bamboo_channel`, `wood_sluice`, `hand_pump`, `wood_chute`,
 *     `collect_chest`, `windmill`, `drive_shaft`, `wind_pump`, `pusher_paddle`)
 */

export const CHUNK_SIZE = 128;
export const HALF_CHUNK_SIZE = CHUNK_SIZE / 2;
export const CELL_SIZE = 1;

/**
 * 4-way cardinal orientations matching Three.js `Object3D.rotation.y` when local forward is -Z.
 * Rotating (0, 0, -1) around +Y by `yaw`:
 *   x' = -sin(yaw), z' = -cos(yaw)
 */
export const DIRECTIONS = Object.freeze([
  Object.freeze({ dir: 0, name: 'N', labelZh: '北', dx: 0, dz: -1, yaw: 0 }),
  Object.freeze({ dir: 1, name: 'E', labelZh: '东', dx: 1, dz: 0, yaw: -Math.PI / 2 }),
  Object.freeze({ dir: 2, name: 'S', labelZh: '南', dx: 0, dz: 1, yaw: Math.PI }),
  Object.freeze({ dir: 3, name: 'W', labelZh: '西', dx: -1, dz: 0, yaw: Math.PI / 2 }),
]);

export function normalizeOrientation(orientation = 0) {
  const n = Math.trunc(Number(orientation) || 0);
  return ((n % 4) + 4) % 4;
}

export function getDirVector(orientation = 0) {
  return DIRECTIONS[normalizeOrientation(orientation)];
}

export function rotateOrientation(orientation = 0, steps = 1) {
  return normalizeOrientation(normalizeOrientation(orientation) + Math.trunc(Number(steps) || 0));
}

export function oppositeOrientation(orientation = 0) {
  return rotateOrientation(orientation, 2);
}

/**
 * Gathering & crafting material definitions used across M1/M2 contraptions and transport visuals.
 */
export const MATERIALS = Object.freeze([
  { id: 'wood_log', nameZh: '原木', category: 'wood', colorHex: 0x8d5a34, mass: 1.0, origin: 'stillwater_bay' },
  { id: 'wood_plank', nameZh: '木板', category: 'wood', colorHex: 0xc28a52, mass: 0.6, origin: 'stillwater_bay' },
  { id: 'wood_pole', nameZh: '木杆', category: 'wood', colorHex: 0xa67340, mass: 0.5, origin: 'stillwater_bay' },
  { id: 'hardwood', nameZh: '硬木', category: 'wood', colorHex: 0x6b4226, mass: 1.4, origin: 'pinewave_isle' },
  { id: 'bamboo', nameZh: '青竹', category: 'wood', colorHex: 0x6ea854, mass: 0.5, origin: 'stillwater_bay' },
  { id: 'resin', nameZh: '松脂', category: 'wood', colorHex: 0xd99b38, mass: 0.4, origin: 'pinewave_isle' },
  { id: 'flax_fiber', nameZh: '亚麻纤维', category: 'fiber', colorHex: 0xd9c79e, mass: 0.3, origin: 'stillwater_bay' },
  { id: 'flax_cloth', nameZh: '麻布', category: 'fiber', colorHex: 0xf1e6cc, mass: 0.4, origin: 'stillwater_bay' },
  { id: 'hemp_rope', nameZh: '麻绳', category: 'fiber', colorHex: 0xc8ab77, mass: 0.4, origin: 'stillwater_bay' },
  { id: 'stone', nameZh: '石块', category: 'mineral', colorHex: 0x939ba1, mass: 1.5, origin: 'stillwater_bay' },
  { id: 'clay', nameZh: '黏土', category: 'mineral', colorHex: 0xb87a56, mass: 1.0, origin: 'whitecliff_isle' },
  { id: 'copper_ore', nameZh: '铜矿石', category: 'mineral', colorHex: 0xc87444, mass: 1.6, origin: 'whitecliff_isle' },
  { id: 'copper_nail', nameZh: '铜钉', category: 'metal', colorHex: 0xd9844e, mass: 0.5, origin: 'whitecliff_isle' },
  { id: 'tin_ore', nameZh: '锡矿石', category: 'mineral', colorHex: 0xaab4bd, mass: 1.5, origin: 'whitecliff_isle' },
  { id: 'brass_gear', nameZh: '黄铜齿轮', category: 'metal', colorHex: 0xe0b34c, mass: 0.9, origin: 'whitecliff_isle' },
  { id: 'quartz', nameZh: '石英', category: 'mineral', colorHex: 0xe6edf2, mass: 1.1, origin: 'whitecliff_isle' },
  { id: 'magnetite', nameZh: '磁石', category: 'mineral', colorHex: 0x4b5563, mass: 1.8, origin: 'whitecliff_isle' },
  { id: 'obsidian', nameZh: '黑曜石', category: 'mineral', colorHex: 0x3b2f38, mass: 2.0, origin: 'volcano_isle' },
  { id: 'fire_clay', nameZh: '耐火黏土', category: 'mineral', colorHex: 0xa65d43, mass: 1.2, origin: 'volcano_isle' },
  { id: 'wood_barrel', nameZh: '木桶', category: 'craft', colorHex: 0xa86f3c, mass: 1.0, origin: 'stillwater_bay' },
  { id: 'glow_float', nameZh: '发光浮球', category: 'craft', colorHex: 0xffe482, mass: 0.6, origin: 'coral_port' },
  { id: 'honey', nameZh: '林间花蜜', category: 'food', colorHex: 0xe6a832, mass: 0.4, origin: 'pinewave_isle' },
  { id: 'coconut', nameZh: '海岛椰子', category: 'food', colorHex: 0x7c5432, mass: 0.7, origin: 'coconut_sandbar' },
  { id: 'seashell', nameZh: '彩纹贝壳', category: 'forage', colorHex: 0xf4d4c8, mass: 0.2, origin: 'coconut_sandbar' },
  { id: 'seaweed', nameZh: '苔礁海藻', category: 'forage', colorHex: 0x2c7864, mass: 0.2, origin: 'mossy_reef_cluster' },
  { id: 'kelp', nameZh: '鲜海带', category: 'forage', colorHex: 0x2e8f68, mass: 0.25, origin: 'stillwater_bay' },
  { id: 'pearl', nameZh: '海湾珍珠', category: 'forage', colorHex: 0xfff3de, mass: 0.15, origin: 'stillwater_bay' },
  { id: 'spice_herb', nameZh: '暖海香料', category: 'forage', colorHex: 0xe67e55, mass: 0.3, origin: 'coral_port' },
  { id: 'water_fresh', nameZh: '淡水桶', category: 'liquid', colorHex: 0x5cc4e8, mass: 1.0, origin: 'spring' },
  { id: 'water_sea', nameZh: '海水桶', category: 'liquid', colorHex: 0x2f7ea6, mass: 1.0, origin: 'ocean' },
  { id: 'crop_wheat', nameZh: '海风黄金麦', category: 'crop', colorHex: 0xf0c24b, mass: 0.3, origin: 'farm' },
  { id: 'crop_radish', nameZh: '海盐甜萝卜', category: 'crop', colorHex: 0xf4ece1, mass: 0.4, origin: 'farm' },
  { id: 'crop_tomato', nameZh: '向阳樱桃番茄', category: 'crop', colorHex: 0xe34a38, mass: 0.3, origin: 'farm' },
  { id: 'crop_moonberry', nameZh: '星露月光莓', category: 'crop', colorHex: 0x7089f2, mass: 0.3, origin: 'farm' },
  { id: 'crop_flax', nameZh: '海风亚麻', category: 'crop', colorHex: 0xb8c978, mass: 0.3, origin: 'farm' },
  { id: 'seed_flax', nameZh: '海风亚麻种子', category: 'seed', colorHex: 0xc2d67c, mass: 0.05, origin: 'stillwater_bay' },
  { id: 'seed_wheat', nameZh: '黄金麦种子', category: 'seed', colorHex: 0xe8c456, mass: 0.05, origin: 'stillwater_bay' },
  { id: 'seed_radish', nameZh: '甜萝卜种子', category: 'seed', colorHex: 0xf0ddd2, mass: 0.05, origin: 'stillwater_bay' },
  { id: 'seed_tomato', nameZh: '樱桃番茄种子', category: 'seed', colorHex: 0xe36252, mass: 0.05, origin: 'stillwater_bay' },
  { id: 'seed_moonberry', nameZh: '月光莓种子', category: 'seed', colorHex: 0x8fa3f7, mass: 0.05, origin: 'stillwater_bay' },
]);

export const MATERIAL_MAP = new Map(MATERIALS.map((m) => [m.id, m]));

export function getMaterialSpec(itemId) {
  return MATERIAL_MAP.get(itemId) || null;
}

/**
 * 5 Hand Tools for M1 Hands-On Living & Gathering.
 */
export const HAND_TOOLS = Object.freeze([
  {
    id: 'axe',
    nameZh: '伐木斧',
    category: 'tool',
    hotkey: 1,
    unlockStage: 'S1',
    targets: ['wood', 'tree', 'pine_tree', 'hardwood', 'hardwood_tree', 'bamboo', 'bamboo_grove'],
    colorHex: 0x8c5a32,
    accentHex: 0xb8c0c8,
    icon: '🪓',
    descZh: '亲手砍伐树木、硬木与青竹，砍完的资源点 3 天后自然再生。',
  },
  {
    id: 'pickaxe',
    nameZh: '采矿镐',
    category: 'tool',
    hotkey: 2,
    unlockStage: 'S1',
    targets: [
      'stone',
      'rock',
      'stone_boulder',
      'copper',
      'copper_vein',
      'tin',
      'tin_vein',
      'quartz',
      'quartz_cluster',
      'magnetite',
      'magnetite_vein',
      'clay',
      'clay_deposit',
    ],
    colorHex: 0x7d5838,
    accentHex: 0x9aa4ae,
    icon: '⛏️',
    descZh: '开采石块、铜矿、锡矿、石英、磁石与黏土，矿点 3 天后自然再生。',
  },
  {
    id: 'hoe',
    nameZh: '开垦锄',
    category: 'tool',
    hotkey: 3,
    unlockStage: 'S1',
    targets: ['soil', 'grass', 'dirt'],
    colorHex: 0x9c6b3b,
    accentHex: 0x7e8790,
    icon: '🌾',
    descZh: '在任意可耕平地自由开垦田地，不再受 12 格菜园限制。',
  },
  {
    id: 'bucket',
    nameZh: '木水桶',
    category: 'tool',
    hotkey: 4,
    unlockStage: 'S1',
    targets: ['freshwater', 'spring', 'freshwater_spring', 'well', 'seawater', 'ocean', 'coast_water'],
    colorHex: 0xb57c45,
    accentHex: 0x5cc4e8,
    icon: '🪣',
    descZh: '从山泉或水井盛取淡水浇灌农田，或从海边盛取海水（海水不可浇田）。',
  },
  {
    id: 'fishing_rod',
    nameZh: '海钓竿',
    category: 'tool',
    hotkey: 5,
    unlockStage: 'S1',
    targets: ['water', 'fish_spot', 'ocean'],
    colorHex: 0xa66b38,
    accentHex: 0xe6b85c,
    icon: '🎣',
    descZh: '完整保留六段式手感海钓；珍稀王冠大鱼只能亲手钓起。',
  },
]);

export const HAND_TOOL_MAP = new Map(HAND_TOOLS.map((t) => [t.id, t]));

export function getToolSpec(toolId) {
  return HAND_TOOL_MAP.get(toolId) || null;
}

/**
 * 4 Free-Build Structures (ground layer tiles & shipyard pad).
 */
export const FREE_BUILD_STRUCTURES = Object.freeze([
  {
    id: 'tilled_soil',
    nameZh: '自由田地',
    category: 'structure',
    layer: 'ground',
    unlockStage: 'S1',
    rotatable: false,
    recipe: [], // Free to till with hoe!
    powerProduce: 0,
    powerConsume: 0,
    acceptsItems: false,
    waterRole: 'soil',
    powerRole: null,
    itemRole: null,
    defaultState: {
      soilState: 'tilled',
      cropId: null,
      growthDays: 0,
      growthStage: 0,
      plantedDay: null,
      lastWateredDay: null,
      fertilized: false,
    },
    visual: {
      shape: 'soil_tile',
      colorHex: 0x8f623e,
      wetColorHex: 0x543620,
      accentHex: 0x7cb342,
      size: [0.96, 0.14, 0.96],
    },
    descZh: '由开垦锄在岛上任意平地翻松而成的田格，可接山泉水渠自动润田。',
  },
  {
    id: 'wood_pier_tile',
    nameZh: '木栈桥板',
    category: 'structure',
    layer: 'ground',
    unlockStage: 'S1',
    rotatable: true,
    canPlaceOnWater: true,
    recipe: [{ itemId: 'wood_plank', count: 2 }],
    powerProduce: 0,
    powerConsume: 0,
    acceptsItems: false,
    waterRole: 'none',
    powerRole: null,
    itemRole: null,
    defaultState: {},
    visual: {
      shape: 'pier_tile',
      colorHex: 0xba854d,
      accentHex: 0x7c532c,
      size: [0.98, 0.2, 0.98],
    },
    descZh: '可伸向海面的手绘木栈桥，支撑码头滑槽直装停泊船只。',
  },
  {
    id: 'stone_foundation',
    nameZh: '石基方砖',
    category: 'structure',
    layer: 'ground',
    unlockStage: 'S1',
    rotatable: false,
    recipe: [{ itemId: 'stone', count: 2 }],
    powerProduce: 0,
    powerConsume: 0,
    acceptsItems: false,
    waterRole: 'none',
    powerRole: null,
    itemRole: null,
    defaultState: {},
    visual: {
      shape: 'foundation',
      colorHex: 0x9ca4aa,
      accentHex: 0x757f86,
      size: [0.98, 0.24, 0.98],
    },
    descZh: '平整稳固的石板地基，可用于垫高机关、修路与建设街区广场。',
  },
  {
    id: 'shipyard_pad',
    nameZh: '造船台基座',
    category: 'structure',
    layer: 'ground',
    unlockStage: 'S3',
    rotatable: true,
    canPlaceOnWater: true,
    footprint: { w: 2, d: 2 },
    recipe: [
      { itemId: 'wood_plank', count: 12 },
      { itemId: 'hemp_rope', count: 4 },
    ],
    powerProduce: 0,
    powerConsume: 0,
    acceptsItems: false,
    waterRole: 'none',
    powerRole: null,
    itemRole: null,
    defaultState: { level: 1 },
    visual: {
      shape: 'shipyard_pad',
      colorHex: 0xc48b4f,
      accentHex: 0xd96b4e,
      size: [1.0, 0.28, 1.0],
    },
    descZh: '码头边的造船台，按 E 进入 0.5m 模块化造船模式。',
  },
]);

/**
 * All 9 M2 Contraption Parts (GDD Section 6, #1–#9).
 */
export const CONTRAPTION_PARTS = Object.freeze([
  {
    id: 'bamboo_channel',
    nameZh: '竹筒水渠',
    category: 'contraption',
    subCategory: 'water',
    layer: 'body',
    unlockStage: 'S2',
    rotatable: true,
    recipe: [{ itemId: 'bamboo', count: 2 }],
    powerProduce: 0,
    powerConsume: 0,
    waterRole: 'channel',
    powerRole: null,
    itemRole: 'water_carry',
    acceptsItems: true,
    defaultState: { variant: 'straight' },
    visual: {
      shape: 'channel',
      colorHex: 0x6ea854,
      accentHex: 0x9ed478,
      size: [0.64, 0.32, 0.98],
    },
    descZh: '有向青竹水槽：沿管道水平或向下无衰减输水，也能漂送原木与作物；向上需接水泵。',
  },
  {
    id: 'wood_sluice',
    nameZh: '木水闸',
    category: 'contraption',
    subCategory: 'water',
    layer: 'body',
    unlockStage: 'S2',
    rotatable: true,
    recipe: [
      { itemId: 'wood_plank', count: 2 },
      { itemId: 'bamboo', count: 2 },
    ],
    powerProduce: 0,
    powerConsume: 0,
    waterRole: 'sluice',
    powerRole: null,
    itemRole: 'gate',
    acceptsItems: true,
    defaultState: { open: false },
    visual: {
      shape: 'sluice',
      colorHex: 0xa67442,
      accentHex: 0xd96b4e,
      size: [0.84, 0.68, 0.44],
    },
    descZh: '手拉木栓小闸门：关闭截流，拉开释放强水流冲收梯田成熟作物。',
  },
  {
    id: 'hand_pump',
    nameZh: '手摇水泵',
    category: 'contraption',
    subCategory: 'water',
    layer: 'body',
    unlockStage: 'S2',
    rotatable: true,
    recipe: [
      { itemId: 'wood_plank', count: 4 },
      { itemId: 'bamboo', count: 2 },
    ],
    powerProduce: 0,
    powerConsume: 0,
    waterRole: 'source',
    powerRole: null,
    itemRole: null,
    acceptsItems: false,
    crankDurationSec: 10,
    pumpDurationSec: 30,
    maxLiftLayers: 2,
    defaultState: { activeSec: 0, waterType: 'freshwater', liftLayers: 0 },
    visual: {
      shape: 'hand_pump',
      colorHex: 0xb07240,
      accentHex: 0x5c8ab5,
      size: [0.76, 0.88, 0.76],
    },
    descZh: '手摇 10 秒输出 8 级水源 30 秒，可向上提水 2 层（海水不能浇田）。',
  },
  {
    id: 'wood_chute',
    nameZh: '木滑槽',
    category: 'contraption',
    subCategory: 'transport',
    layer: 'body',
    unlockStage: 'S2',
    rotatable: true,
    recipe: [{ itemId: 'wood_plank', count: 2 }],
    powerProduce: 0,
    powerConsume: 0,
    waterRole: 'none',
    powerRole: null,
    itemRole: 'chute',
    acceptsItems: true,
    defaultState: { slope: 'down' },
    visual: {
      shape: 'chute',
      colorHex: 0xc58d52,
      accentHex: 0x8e5d2c,
      size: [0.72, 0.34, 0.98],
    },
    descZh: '浅木滑槽：物品沿斜坡滚动，末端可自动装入收集木箱或码头停泊船只货箱。',
  },
  {
    id: 'collect_chest',
    nameZh: '收集木箱',
    category: 'contraption',
    subCategory: 'transport',
    layer: 'body',
    unlockStage: 'S2',
    rotatable: true,
    recipe: [{ itemId: 'wood_plank', count: 6 }],
    powerProduce: 0,
    powerConsume: 0,
    waterRole: 'none',
    powerRole: null,
    itemRole: 'chest',
    acceptsItems: true,
    capacitySlots: 48,
    stackLimitPerSlot: 64,
    defaultState: { slots: [], maxSlots: 48, stackLimit: 64 },
    visual: {
      shape: 'chest',
      colorHex: 0xa06738,
      accentHex: 0x5e656d,
      size: [0.86, 0.72, 0.82],
    },
    descZh: '带铁箍的木箱：接收滑槽与水流送来的物品，容量 48 格。',
  },
  {
    id: 'windmill',
    nameZh: '风车叶轮',
    category: 'contraption',
    subCategory: 'power',
    layer: 'body',
    unlockStage: 'S3',
    rotatable: true,
    recipe: [
      { itemId: 'wood_plank', count: 8 },
      { itemId: 'flax_cloth', count: 4 },
      { itemId: 'hemp_rope', count: 2 },
    ],
    powerProduce: 4,
    powerConsume: 0,
    minElevation: 3,
    waterRole: 'none',
    powerRole: 'generator',
    itemRole: null,
    acceptsItems: false,
    defaultState: { hasMastClearance: false, mastHeight: 0 },
    visual: {
      shape: 'windmill',
      colorHex: 0xf4ebd6,
      accentHex: 0x9b683b,
      size: [0.92, 1.9, 0.92],
    },
    descZh: '麻布四叶风车：需离地 ≥ 3 格或配风车立柱，产生转力 4 × 天气风力系数。',
  },
  {
    id: 'drive_shaft',
    nameZh: '传动轴',
    category: 'contraption',
    subCategory: 'power',
    layer: 'body',
    unlockStage: 'S3',
    rotatable: true,
    recipe: [{ itemId: 'wood_pole', count: 1 }],
    powerProduce: 0,
    powerConsume: 0,
    maxSegmentLength: 12,
    waterRole: 'none',
    powerRole: 'shaft',
    itemRole: null,
    acceptsItems: false,
    defaultState: {},
    visual: {
      shape: 'shaft',
      colorHex: 0x8d5e35,
      accentHex: 0xd9c29c,
      size: [0.26, 0.26, 0.98],
    },
    descZh: '麻绳缠绕木轴：连通风车与机器传递转力，单段直线最长 12 格，可转角或上下连接。',
  },
  {
    id: 'wind_pump',
    nameZh: '风力水泵',
    category: 'contraption',
    subCategory: 'water',
    layer: 'body',
    unlockStage: 'S3',
    rotatable: true,
    recipe: [
      { itemId: 'wood_plank', count: 6 },
      { itemId: 'copper_nail', count: 2 },
    ],
    powerProduce: 0,
    powerConsume: 2,
    maxLiftLayers: 4,
    waterRole: 'source',
    powerRole: 'consumer',
    itemRole: null,
    acceptsItems: false,
    defaultState: { waterType: 'freshwater', liftLayers: 0 },
    visual: {
      shape: 'wind_pump',
      colorHex: 0x9e673b,
      accentHex: 0xc97b42,
      size: [0.84, 1.04, 0.84],
    },
    descZh: '消耗转力 2 持续输出 8 级水源，最多可将水抽上 4 层高台。',
  },
  {
    id: 'pusher_paddle',
    nameZh: '推杆拨板',
    category: 'contraption',
    subCategory: 'transport',
    layer: 'body',
    unlockStage: 'S3',
    rotatable: true,
    recipe: [
      { itemId: 'wood_plank', count: 3 },
      { itemId: 'wood_pole', count: 1 },
    ],
    powerProduce: 0,
    powerConsume: 1,
    waterRole: 'none',
    powerRole: 'consumer',
    itemRole: 'pusher',
    acceptsItems: true,
    defaultState: { pushPhase: 0 },
    visual: {
      shape: 'pusher',
      colorHex: 0xc9965b,
      accentHex: 0x734b25,
      size: [0.84, 0.52, 0.84],
    },
    descZh: '消耗转力 1，周期拨动平地上的掉落物推入前方木滑槽或水渠。',
  },
]);

export const ALL_PARTS = Object.freeze([...FREE_BUILD_STRUCTURES, ...CONTRAPTION_PARTS]);
export const PART_MAP = new Map(ALL_PARTS.map((p) => [p.id, p]));

export function getPartSpec(partId) {
  return PART_MAP.get(partId) || null;
}

export function getPartRecipe(partId) {
  const spec = PART_MAP.get(partId);
  if (!spec || !Array.isArray(spec.recipe)) return [];
  return spec.recipe.map((item) => ({ itemId: item.itemId, count: item.count }));
}

export function getPartsByCategory(category) {
  return ALL_PARTS.filter((p) => p.category === category);
}

export function isContraptionPart(partId) {
  return PART_MAP.get(partId)?.category === 'contraption';
}

export function isStructurePart(partId) {
  return PART_MAP.get(partId)?.category === 'structure';
}
