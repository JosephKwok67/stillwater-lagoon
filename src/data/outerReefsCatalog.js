/**
 * Pure Data Catalog for v2.5.0 Outer Three Reefs & Driftwood Bottle Stories
 * (Zero Three.js dependency — shared cleanly by `gameState.js`, `outerReefsAndPorts.js`, and Node tests).
 */

export const OUTER_REEF_SPECS = [
  {
    id: 'driftwood_reef',
    dockId: 'dock_reef_driftwood',
    nameZh: '杉木礁',
    dockNameZh: '杉木礁系船栈桥',
    center: [-135, -46],
    radius: 9.2,
    jettyAngle: 0.42, // faces +X/+Z toward open lagoon
    forageId: 'forage_driftwood_reef',
    forageLabelZh: '拾取潮汐浮木与远方漂流瓶',
    forageKind: 'driftwood',
    rewardNoteZh: '+1 杉木（入静水港仓）· +1 漂流信笺 · +28 贝币',
    accentHex: 0x77c9c2,
  },
  {
    id: 'quartz_reef',
    dockId: 'dock_reef_quartz',
    nameZh: '白石礁',
    dockNameZh: '白石礁系船栈桥',
    center: [132, -113],
    radius: 10.6,
    jettyAngle: 2.38, // faces -X/+Z toward East Harbor
    forageId: 'forage_quartz_reef',
    forageLabelZh: '采集石英潮汐池海盐结晶',
    forageKind: 'quartz',
    rewardNoteZh: '+1 白崖矿贝料 · +1 海盐（入静水港仓）· +32 贝币',
    accentHex: 0xdcebf5,
  },
  {
    id: 'pearl_reef',
    dockId: 'dock_reef_pearl',
    nameZh: '贝珠礁',
    dockNameZh: '贝珠礁系船栈桥',
    center: [58, 65],
    radius: 8.0,
    jettyAngle: -1.62, // faces -Z toward South Bay
    forageId: 'forage_pearl_reef',
    forageLabelZh: '拾取发光珍珠母贝与海岛花种',
    forageKind: 'pearl',
    rewardNoteZh: '+1 星露月光莓种子 · +15 放生回响 · +42 贝币',
    accentHex: 0xf7d8e8,
  },
];

export const DRIFTWOOD_BOTTLE_STORIES = [
  '【漂流瓶 · 其一】“珊瑚港的灯节快到了，我们在岸边放了三十只纸船，不知哪一只会顺着暖流漂到静水泻湖。”',
  '【漂流瓶 · 其二】“白崖岛的石匠爷爷说，清晨退潮时听海螺能听见对面风车转动的声音。”',
  '【漂流瓶 · 其三】“王都学士港的博物学生寄语：听说静水外海住着像云朵一样温柔的鬼蝠鲼，祝你亲眼遇见它！”',
  '【漂流瓶 · 其四】“一位老船长的航海记：顺风朗晴那天挂满白帆出航，连海鸥都会帮你省下两成力气。”',
  '【漂流瓶 · 其五】“小满小时候写下的愿望纸条：长大后要在静水开一家能闻到麦面包和海鲜浓汤香气的小酒馆。”',
  '【漂流瓶 · 其六】“致捡到这只绿玻璃瓶的旅人：无论你今天钓没钓到大鱼，吹过海风的一天就已经很棒啦。”',
  '【漂流瓶 · 其七】“白石礁的鹦鹉螺已经在海里住了五亿年，悄悄把一只还给大海，静水会送你一阵好潮汐。”',
  '【漂流瓶 · 其八】“冬夜暖灯亮起的时候，三座外港的灯塔会在海平线上遥遥相望，守护每一艘晚归的双桅商船。”',
];
