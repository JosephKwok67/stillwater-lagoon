/**
 * Maritime Herald Positive Event Pool & Weekly Shipping Contract Templates
 * (`src/economy/config/heraldEventsConfig.js`).
 * Enforces Day 1..5 absolute silence (`HERALD_MIN_START_DAY = 6`) and positive-only pulses
 * embedded inside the existing `±0.12` daily clamp & `[0.70, 1.45]` price fence.
 */

export const HERALD_MIN_START_DAY = 6;
export const HERALD_COOLDOWN_MIN_DAYS = 5;
export const HERALD_COOLDOWN_MAX_DAYS = 7;
export const HERALD_PREVIEW_LEAD_DAYS = 2;

export const HERALD_EVENTS_POOL = [
  {
    id: 'herald_coral_lantern_banquet',
    titleZh: '珊瑚港海灯茶会',
    portId: 'coral_port',
    goodIds: ['artisan_bread', 'seafood_chowder', 'moonberry_jam'],
    pulse: 0.10,
    durationDays: 3,
    summaryZh: '珊瑚港举办海灯茶会，手工面包、海鲜浓汤与月光莓果酱需求走旺！',
  },
  {
    id: 'herald_whitecliff_shipbuild',
    titleZh: '白崖矿岛船坞检修季',
    portId: 'whitecliff',
    goodIds: ['ship_rigging', 'glass_tools', 'smoked_fish'],
    pulse: 0.11,
    durationDays: 3,
    summaryZh: '白崖岛集中检修矿运船队，帆索组、玻璃工具与耐储烟熏鱼溢价走高！',
  },
  {
    id: 'herald_royal_academy_fair',
    titleZh: '王都学士港博物展',
    portId: 'royal_port',
    goodIds: ['pearl_craft', 'moonberry_jam', 'canned_seafood'],
    pulse: 0.12,
    durationDays: 3,
    summaryZh: '王都港迎来海岛博物展，珍珠工艺品与精品果酱备受学士追捧！',
  },
  {
    id: 'herald_stillwater_harvest_rush',
    titleZh: '静水岛商旅补给潮',
    portId: 'stillwater',
    goodIds: ['coral_spice', 'cliff_ore', 'hemp_fiber'],
    pulse: 0.09,
    durationDays: 3,
    summaryZh: '往来商船在静水东港集中补货，外岛原料与香料迎来短线溢价窗口。',
  },
  {
    id: 'herald_jade_tea_festival',
    titleZh: '南洋琉璃品茗周',
    portId: 'jade_glaze',
    requiresPortUnlocked: true,
    goodIds: ['smoked_fish', 'artisan_bread', 'seafood_chowder'],
    pulse: 0.11,
    durationDays: 3,
    summaryZh: '南洋琉璃群岛举办品茗周，静水招牌暖食与烘培货备受青睐！',
  },
  {
    id: 'herald_frost_winter_feast',
    titleZh: '极光峡湾暖冬灯宴',
    portId: 'frost_fjord',
    requiresPortUnlocked: true,
    goodIds: ['seafood_chowder', 'canned_seafood', 'moonberry_jam'],
    pulse: 0.12,
    durationDays: 3,
    summaryZh: '极光峡湾举办暖冬灯宴，热汤、罐头与果酱报价齐涨！',
  },
];

export const CONTRACT_TEMPLATES = [
  {
    id: 'tpl_whitecliff_rigging',
    titleZh: '白崖港务索具长约',
    portId: 'whitecliff',
    goodId: 'ship_rigging',
    targetQty: 6,
    bonusCoins: 140,
    repExp: 45,
    durationDays: 10,
  },
  {
    id: 'tpl_coral_bread',
    titleZh: '珊瑚港清晨烘焙补给约',
    portId: 'coral_port',
    goodId: 'artisan_bread',
    targetQty: 8,
    bonusCoins: 120,
    repExp: 40,
    durationDays: 10,
  },
  {
    id: 'tpl_royal_pearl',
    titleZh: '王都学士港珍珠典藏约',
    portId: 'royal_port',
    goodId: 'pearl_craft',
    targetQty: 3,
    bonusCoins: 190,
    repExp: 55,
    durationDays: 12,
  },
  {
    id: 'tpl_whitecliff_smoked',
    titleZh: '白崖矿工烟熏海味约',
    portId: 'whitecliff',
    goodId: 'smoked_fish',
    targetQty: 8,
    bonusCoins: 130,
    repExp: 42,
    durationDays: 10,
  },
  {
    id: 'tpl_coral_chowder',
    titleZh: '珊瑚港海风浓汤供货约',
    portId: 'coral_port',
    goodId: 'seafood_chowder',
    targetQty: 6,
    bonusCoins: 150,
    repExp: 48,
    durationDays: 10,
  },
];
