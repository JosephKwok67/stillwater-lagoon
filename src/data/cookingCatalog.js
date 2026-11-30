/** Island recipes use basket fish, harvested backpack crops and unreserved home-port stock. */
export const MEAL_BUFFS = {
  cast: { value: 0.15, label: '抛竿距离 +15%' },
  stamina: { value: -0.20, label: '拉线张力增长 −20%' },
  crown: { value: 0.12, label: '有 12% 机会优先吸引同水域附近的王冠鱼' },
  walk: { value: 0.15, label: '户外步速 +15%' },
};

const fish = (id, label) => ({ source: 'fish', id, label, qty: 1 });
const crop = (id, label, qty = 1) => ({ source: 'crop', id, label, qty });
const stock = (id, label) => ({ source: 'port', id, label, qty: 1 });
const fillet = fish('finfish', '任意鲜鱼');
const wheat = crop('crop_wheat', '海风黄金麦');
const tomato = crop('crop_tomato', '樱桃番茄');
const radish = crop('crop_radish', '海盐甜萝卜');
const salt = stock('sea_salt', '海盐');
const spice = stock('coral_spice', '珊瑚香料');
const squid = fish('bigfin_reef_squid', '软丝鱿鱼');
const shrimp = fish('red_bee_shrimp', '水晶虾');

function recipe(id, name, buff, unlockAfter, ingredients, note) {
  return { id, name, buff, unlockAfter, ingredients, note, icon: `./assets/icons/dishes/${id}.png` };
}

export const COOKING_RECIPES = [
  recipe('dish_seafood_chowder', '奶香海鲜浓汤', 'stamina', 0, [fillet, wheat, salt], '鱼汤慢慢收浓，撒一撮现磨麦粉，搅出一圈奶白的旋涡。'),
  recipe('dish_grilled_bream', '海盐炭烤红鲷', 'cast', 0, [fish('red_sea_bream', '红鲷'), salt], '整尾红鲷擦上粗海盐。等鱼皮烤得微微翘起，就可以上桌了。'),
  recipe('dish_wheat_fish_sandwich', '海风麦香鱼排三明治', 'walk', 0, [fillet, wheat], '把两面焦黄的鱼排夹进热麦饼，带去栈桥边慢慢吃。'),
  recipe('dish_tomato_carpaccio', '樱桃番茄鲜鱼脍', 'crown', 1, [fillet, tomato], '透亮的薄鱼片绕盘排开，切半的小番茄压出清甜汁水。'),
  recipe('dish_radish_fish_stew', '海盐甜萝卜炖鱼锅', 'stamina', 0, [fillet, radish], '白萝卜炖到边缘透亮，汤底留着一丝菜畦里的甜。'),
  recipe('dish_smoked_fish_platter', '杉木烟熏鱼拼盘', 'cast', 2, [stock('smoked_fish', '烟熏鱼'), tomato], '切一盘薄薄的杉木烟熏鱼，配上新摘的酸甜番茄。'),
  recipe('dish_moonberry_tart', '星露月光莓果挞', 'crown', 3, [crop('crop_moonberry', '星露月光莓'), wheat], '莓汁沿着烤盘咕嘟冒泡，酥壳中央盛着一小片紫色夜空。'),
  recipe('dish_squid_skewer', '炭烤软丝鱿鱼串', 'walk', 4, [squid, salt], '将软丝鱿鱼穿上木签，轻撒海盐，烤到边缘卷起。'),
  recipe('dish_shrimp_bisque', '水晶虾仁浓汤', 'stamina', 5, [shrimp, radish], '先炙出小虾的鲜香，再与萝卜泥一起熬成柔滑浓汤。'),
  recipe('dish_tuna_steak', '金枪鱼厚切排', 'cast', 6, [fish('yellowfin_tuna', '黄鳍金枪鱼'), salt], '厚切的外海金枪鱼留着粉嫩的鱼心，一面只煎一次。'),
  recipe('dish_spiced_cannery_toast', '珊瑚香料罐头厚吐司', 'walk', 7, [stock('canned_seafood', '海鲜罐头'), spice, wheat], '开一罐海味，拌入红香料，堆在刚出炉的厚吐司上。'),
  recipe('dish_harbor_feast', '静水东港海味大拼盘', 'crown', 8, [fillet, squid, shrimp, spice], '三样鲜货围着香料碟摆好，东港的伙伴们都能分上一口。'),
];

export const RECIPE_BY_ID = new Map(COOKING_RECIPES.map((entry) => [entry.id, entry]));
export const STARTER_RECIPES = COOKING_RECIPES.filter((entry) => entry.unlockAfter === 0).map((entry) => entry.id);

// Each neighbor teaches a usable bait recipe at 30 friendship upon receiving a meal.
function resident(id, name, favorites, port, good, commission, baitName, ingredient, baitId, qty) {
  return { id, name, favorites, port, good, commission, baitRecipe: { name: baitName, ingredient, baitId, qty } };
}

export const COOKING_RESIDENTS = [
  resident('npc_market', '阿莲', ['dish_grilled_bream', 'dish_tomato_carpaccio'], 'stillwater', 'fresh_fish',
    '鱼市早摊', '番茄虾香饵', tomato, 'bait_shrimp', 5),
  resident('npc_artisan', '老周', ['dish_wheat_fish_sandwich', 'dish_smoked_fish_platter'], 'whitecliff', 'cliff_ore',
    '工坊的午歇', '焙麦浮水拟饵', wheat, 'bait_lure', 4),
  resident('npc_lighthouse', '海伯', ['dish_radish_fish_stew', 'dish_shrimp_bisque'], 'whitecliff', 'sea_salt',
    '灯塔守夜饭', '灯下月莓饵', crop('crop_moonberry', '星露月光莓'), 'bait_glow', 5),
  resident('npc_exchange', '沈伯', ['dish_wheat_fish_sandwich', 'dish_spiced_cannery_toast'], 'stillwater', 'crop_wheat',
    '账房的便当', '账房麦团饵', wheat, 'bait_dough', 8),
  resident('npc_mayor', '梅姨', ['dish_radish_fish_stew', 'dish_moonberry_tart'], 'royal_port', 'pearl_craft',
    '议事堂茶歇', '甜萝卜面饵', radish, 'bait_dough', 8),
  resident('npc_harbormaster', '雷船长', ['dish_grilled_bream', 'dish_tuna_steak'], 'coral_port', 'coral_spice',
    '出航前的一餐', '珊瑚红远洋拟饵', tomato, 'bait_lure', 5),
  resident('npc_chef', '小满', ['dish_seafood_chowder', 'dish_harbor_feast'], 'stillwater', 'sea_salt',
    '酒馆试菜', '暖灶萝卜虾饵', radish, 'bait_shrimp', 6),
];

export const RESIDENT_BY_ID = new Map(COOKING_RESIDENTS.map((entry) => [entry.id, entry]));
