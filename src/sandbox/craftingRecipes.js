import { getMaterialSpec } from './partRegistry.js';

/**
 * YOIsland (YourOwnIsland) v4.0-beta — Legitimate Hands-On Material Processing & Crafting Chain
 * (`src/sandbox/craftingRecipes.js`).
 *
 * Pure deterministic ESM (zero DOM / zero Three.js) closing the entire GDD §2.2 / M1–M4 loop:
 *   - 木工工作台 (`workbench`): wood_log -> wood_plank / wood_pole, hardwood -> wood_plank,
 *     wood_barrel, crop_flax -> flax_fiber, handcrafted glow_float
 *   - 纺车织造 (`loom`): flax_fiber -> hemp_rope / flax_cloth, coconut -> hemp_rope
 *   - 白崖锻造 · 老铜 (`blacksmith`): copper_ore -> copper_nail, copper_ore + tin_ore -> brass_gear (M4!)
 *   - 自由田地种子袋 (`seeds`): buy/exchange crop seeds (`seed_flax`, `seed_wheat`, etc.)
 */

export const CRAFTING_STATIONS = Object.freeze([
  { id: 'workbench', nameZh: '木工工作台', icon: '🪚', descZh: '锯切原木与硬木、打制木桶与船灯浮球' },
  { id: 'loom', nameZh: '海风纺车', icon: '🧵', descZh: '把亚麻纤维与椰壳纤维纺成麻绳和帆布' },
  { id: 'blacksmith', nameZh: '白崖锻造 · 老铜', icon: '⚒️', descZh: '请白崖铁匠老铜熔铸铜钉与黄铜齿轮（M4 核心）' },
  { id: 'seeds', nameZh: '自由田种子袋', icon: '🌱', descZh: '备好海风亚麻与四季农田种子，自由开垦播种' },
]);

export const CRAFTING_RECIPES = Object.freeze([
  // --- Workbench (S1–S3) ---
  {
    id: 'craft_plank_from_log',
    station: 'workbench',
    nameZh: '锯切木板',
    icon: '🪵',
    stage: 'S1',
    inputs: [{ itemId: 'wood_log', count: 1 }],
    coinCost: 0,
    outputs: [{ itemId: 'wood_plank', count: 2 }],
    descZh: '将 1 根海岸原木锯成 2 块木板，用于栈桥、水闸、滑槽与收集箱。',
  },
  {
    id: 'craft_pole_from_log',
    station: 'workbench',
    nameZh: '削制木杆',
    icon: '🎋',
    stage: 'S1',
    inputs: [{ itemId: 'wood_log', count: 1 }],
    coinCost: 0,
    outputs: [{ itemId: 'wood_pole', count: 2 }],
    descZh: '将 1 根原木刨直成 2 根木杆，用于传动轴、推杆与小帆桅杆。',
  },
  {
    id: 'craft_plank_from_hardwood',
    station: 'workbench',
    nameZh: '精锯硬木板',
    icon: '🌲',
    stage: 'S3',
    inputs: [{ itemId: 'hardwood', count: 1 }],
    coinCost: 0,
    outputs: [{ itemId: 'wood_plank', count: 4 }],
    descZh: '松涛木岛的老松硬木质地紧实，1 根可锯出 4 块优质木板。',
  },
  {
    id: 'craft_wood_barrel',
    station: 'workbench',
    nameZh: '箍制浮力木桶',
    icon: '🛢️',
    stage: 'S2',
    inputs: [
      { itemId: 'wood_plank', count: 4 },
      { itemId: 'hemp_rope', count: 1 },
    ],
    coinCost: 0,
    outputs: [{ itemId: 'wood_barrel', count: 1 }],
    descZh: '用木板与麻绳箍成水密木桶，是造船台「浮筒」模块的核心材料。',
  },
  {
    id: 'craft_fiber_from_crop_flax',
    station: 'workbench',
    nameZh: '沤制亚麻纤维',
    icon: '🌾',
    stage: 'S2',
    inputs: [{ itemId: 'crop_flax', count: 1 }],
    coinCost: 0,
    outputs: [{ itemId: 'flax_fiber', count: 2 }],
    descZh: '将收获的海风亚麻梳理成 2 束亚麻纤维，送去纺车织帆布。',
  },
  {
    id: 'craft_glow_float_handmade',
    station: 'workbench',
    nameZh: '手工夜光浮球',
    icon: '🏮',
    stage: 'S3',
    inputs: [
      { itemId: 'seashell', count: 2 },
      { itemId: 'resin', count: 1 },
    ],
    coinCost: 0,
    outputs: [{ itemId: 'glow_float', count: 1 }],
    descZh: '用潮间彩纹贝壳与松脂封制暖光玻璃浮球，可供造船台安装船头灯。',
  },

  // --- Spinning Wheel / Loom (S2–S3) ---
  {
    id: 'craft_hemp_rope',
    station: 'loom',
    nameZh: '搓制海风麻绳',
    icon: '🪢',
    stage: 'S2',
    inputs: [{ itemId: 'flax_fiber', count: 2 }],
    coinCost: 0,
    outputs: [{ itemId: 'hemp_rope', count: 1 }],
    descZh: '将 2 束亚麻纤维搓成结实麻绳，用于风车、浮筒与造船台基座。',
  },
  {
    id: 'craft_flax_cloth',
    station: 'loom',
    nameZh: '织造船用麻布',
    icon: '🧵',
    stage: 'S2',
    inputs: [{ itemId: 'flax_fiber', count: 3 }],
    coinCost: 0,
    outputs: [{ itemId: 'flax_cloth', count: 1 }],
    descZh: '将 3 束亚麻纤维织成防风帆布，是风车叶轮与小帆桅杆的必备料。',
  },
  {
    id: 'craft_rope_from_coconut',
    station: 'loom',
    nameZh: '椰棕搓绳',
    icon: '🥥',
    stage: 'S3',
    inputs: [{ itemId: 'coconut', count: 2 }],
    coinCost: 0,
    outputs: [{ itemId: 'hemp_rope', count: 2 }],
    descZh: '外圈椰林沙洲的椰壳纤维可编出耐盐水的粗麻绳。',
  },

  // --- Whitecliff Blacksmith Lao Tong (S3 / M4!) ---
  {
    id: 'forge_copper_nail',
    station: 'blacksmith',
    nameZh: '老铜代打 · 铜钉',
    icon: '🔩',
    stage: 'S3',
    inputs: [{ itemId: 'copper_ore', count: 1 }],
    coinCost: 10,
    outputs: [{ itemId: 'copper_nail', count: 4 }],
    descZh: '白崖铁匠老铜把 1 份白崖铜矿锻成 4 枚防锈铜钉（用于风力水泵与 Lv2 船台）。',
  },
  {
    id: 'forge_brass_gear',
    station: 'blacksmith',
    nameZh: '老铜代铸 · 黄铜齿轮',
    icon: '⚙️',
    stage: 'S3',
    inputs: [
      { itemId: 'copper_ore', count: 2 },
      { itemId: 'tin_ore', count: 1 },
    ],
    coinCost: 35,
    outputs: [{ itemId: 'brass_gear', count: 1 }],
    descZh: 'M4 里程碑核心：铜矿×2 + 锡矿×1 经老铜熔铸成精密黄铜齿轮（升级船坞与进阶机械必备）。',
  },

  // --- Free-Farm Seeds (S1–S3) ---
  {
    id: 'buy_seed_flax',
    station: 'seeds',
    nameZh: '海风亚麻种子 ×3',
    icon: '🌿',
    stage: 'S1',
    inputs: [],
    coinCost: 15,
    outputs: [{ itemId: 'seed_flax', count: 3 }],
    descZh: '2 天成熟，收获海风亚麻可沤成纤维织帆布做风车与帆船。',
  },
  {
    id: 'buy_seed_wheat',
    station: 'seeds',
    nameZh: '黄金麦种子 ×3',
    icon: '🌾',
    stage: 'S1',
    inputs: [],
    coinCost: 12,
    outputs: [{ itemId: 'seed_wheat', count: 3 }],
    descZh: '2 天成熟，梯田水冲自动农场最佳作物，收获可售卖或料理。',
  },
  {
    id: 'buy_seed_radish',
    station: 'seeds',
    nameZh: '海盐甜萝卜种子 ×3',
    icon: '🥕',
    stage: 'S1',
    inputs: [],
    coinCost: 10,
    outputs: [{ itemId: 'seed_radish', count: 3 }],
    descZh: '1 天速熟，新手体验自由开垦与竹筒水渠自动浇灌的首选。',
  },
  {
    id: 'buy_seed_tomato',
    station: 'seeds',
    nameZh: '樱桃番茄种子 ×3',
    icon: '🍅',
    stage: 'S2',
    inputs: [],
    coinCost: 20,
    outputs: [{ itemId: 'seed_tomato', count: 3 }],
    descZh: '3 天成熟，高价值海岛果蔬。',
  },
  {
    id: 'buy_seed_moonberry',
    station: 'seeds',
    nameZh: '星露月光莓种子 ×3',
    icon: '🫐',
    stage: 'S2',
    inputs: [],
    coinCost: 28,
    outputs: [{ itemId: 'seed_moonberry', count: 3 }],
    descZh: '3 天成熟，夜光微甜浆果，高价特产。',
  },
]);

export const CRAFTING_RECIPE_MAP = new Map(CRAFTING_RECIPES.map((r) => [r.id, r]));

export const SANDBOX_SEED_TO_CROP = Object.freeze({
  seed_flax: 'flax',
  seed_wheat: 'wheat',
  seed_radish: 'radish',
  seed_tomato: 'tomato',
  seed_moonberry: 'moonberry',
});

export const SANDBOX_CROP_TO_SEED = Object.freeze({
  flax: 'seed_flax',
  wheat: 'seed_wheat',
  radish: 'seed_radish',
  tomato: 'seed_tomato',
  moonberry: 'seed_moonberry',
});

export const SHIPYARD_UPGRADE_COSTS = Object.freeze({
  2: Object.freeze({
    tier: 2,
    nameZh: '铜钉造船台（6×12 格）',
    coins: 200,
    materials: [
      { itemId: 'hardwood', count: 8 },
      { itemId: 'copper_nail', count: 8 },
      { itemId: 'hemp_rope', count: 4 },
    ],
  }),
  3: Object.freeze({
    tier: 3,
    nameZh: '大型船坞（8×20 格）',
    coins: 450,
    materials: [
      { itemId: 'hardwood', count: 16 },
      { itemId: 'brass_gear', count: 3 },
      { itemId: 'flax_cloth', count: 8 },
    ],
  }),
});

export function getRecipeById(recipeId) {
  return CRAFTING_RECIPE_MAP.get(recipeId) || null;
}

export function getRecipesByStation(stationId) {
  if (!stationId || stationId === 'all') return CRAFTING_RECIPES;
  return CRAFTING_RECIPES.filter((r) => r.station === stationId);
}

/**
 * Checks whether player has enough materials and coins to craft `times` batches of `recipeId`.
 */
export function canCraftRecipe(recipeId, { materials = {}, coins = 0, times = 1 } = {}) {
  const recipe = getRecipeById(recipeId);
  if (!recipe) return { ok: false, reason: 'unknown_recipe', missing: [] };
  const n = Math.max(1, Math.trunc(Number(times) || 1));
  const missing = [];

  const totalCoins = (recipe.coinCost || 0) * n;
  if (totalCoins > (Number(coins) || 0)) {
    missing.push({ itemId: 'coins', nameZh: '贝币', need: totalCoins, owned: Number(coins) || 0 });
  }

  for (const inp of recipe.inputs || []) {
    const need = inp.count * n;
    const owned = Number(materials[inp.itemId]) || 0;
    if (owned < need) {
      missing.push({
        itemId: inp.itemId,
        nameZh: getMaterialSpec(inp.itemId)?.nameZh || inp.itemId,
        need,
        owned,
      });
    }
  }

  return {
    ok: missing.length === 0,
    reason: missing.length === 0 ? null : 'insufficient_resources',
    recipe,
    times: n,
    totalCoins,
    missing,
  };
}

/**
 * Pure execution helper against a `gameState`-like object (`getSandboxMaterials`, `consumeSandboxMaterials`,
 * `refundSandboxMaterials`, `data.coins`, `spendCoins` / direct coin update).
 */
export function executeCraftRecipe(recipeId, { gameState, times = 1 } = {}) {
  if (!gameState) return { ok: false, reason: 'missing_game_state' };
  const materials = gameState.getSandboxMaterials?.() || {};
  const coins = Number(gameState.data?.coins) || 0;
  const check = canCraftRecipe(recipeId, { materials, coins, times });
  if (!check.ok) return check;

  const { recipe, times: n, totalCoins } = check;
  const inputBatch = (recipe.inputs || []).map((i) => ({ itemId: i.itemId, count: i.count * n }));
  if (inputBatch.length > 0 && !gameState.consumeSandboxMaterials(inputBatch)) {
    return { ok: false, reason: 'consume_failed' };
  }
  if (totalCoins > 0) {
    if (typeof gameState.spendCoins === 'function') {
      if (!gameState.spendCoins(totalCoins)) {
        if (inputBatch.length > 0) gameState.refundSandboxMaterials(inputBatch);
        return { ok: false, reason: 'insufficient_coins' };
      }
    } else if (typeof gameState.addCoins === 'function') {
      gameState.addCoins(-totalCoins);
    }
  }

  const outputBatch = (recipe.outputs || []).map((o) => ({ itemId: o.itemId, count: o.count * n }));
  gameState.refundSandboxMaterials(outputBatch);

  return {
    ok: true,
    recipe,
    times: n,
    spentCoins: totalCoins,
    outputs: outputBatch.map((o) => ({
      ...o,
      nameZh: getMaterialSpec(o.itemId)?.nameZh || o.itemId,
    })),
  };
}
