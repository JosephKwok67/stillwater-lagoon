/**
 * 《钓鱼大冒险 · 静水群岛》v3.0.0 — 静水七日初逢手账（7-Day Warm Main Story Arc）
 *
 * Non-blocking, heartwarming 7-day storybook letters introducing each corner of
 * Stillwater Isle (South Bay Cottage -> Market & Tackle -> 12-Plot Garden & West Windmill
 * -> Smokehouse & Cozy Kitchen -> East Harbor Sails -> Seaside Tavern Herald -> Autonomous Charter).
 * Players remain 100% free to explore at their own pace.
 */

export const MAIN_STORY_CHAPTERS = [
  {
    day: 1,
    id: 'story_day1_arrival',
    chapterBadge: '第一章 · 初抵红顶小屋',
    title: '一艘木划艇与静水微风',
    speakerId: 'npc_lighthouse',
    speakerName: '老灯塔守望者 · 海伯',
    mood: 'happy',
    letter:
      '欢迎来到{islandName}！山海之间的红顶小屋已经为你掸去海盐，门前木船和竹竿也擦得发亮。先划到浅湾试试手感，或者把活鱼放回海里听听泻湖的温柔回响吧。',
    gentleHint: '今日随心小记：按 WASD 划船出海，Space 抛竿遛鱼，也可按 M 翻开整岛手绘地图。',
  },
  {
    day: 2,
    id: 'story_day2_market_craft',
    chapterBadge: '第二章 · 南湾渔市与老周手作',
    title: '海盐、鲜鲷与温热茶香',
    speakerId: 'npc_market',
    speakerName: '渔市老板娘 · 阿莲',
    mood: 'happy',
    letter:
      '昨晚海风一吹，清晨栈桥边就飘满新鲜海藻味啦！渔市每天都会挑出两三种高价鲜鱼，卖出的贝币正好去老周工坊换一根趁手的炭纤维竿或夜光饵。',
    gentleHint: '今日随心小记：停靠南湾栈桥上岸（E 键），推门逛逛阿莲渔市与老周渔具坊。',
  },
  {
    day: 3,
    id: 'story_day3_garden_windmill',
    chapterBadge: '第三章 · 向阳菜地与风车麦浪',
    title: '从海面到梯田的慢生活',
    speakerId: 'npc_artisan',
    speakerName: '渔具工匠 · 老周',
    mood: 'happy',
    letter:
      '你小屋旁那十二格木框菜地，阳光晒得暖洋洋的！洒点小麦番茄种子、用海鱼堆一点天然鱼肥，顺路走去西边山坡看看大风车在麦浪里慢慢转，心里一下子就静下来了。',
    gentleHint: '今日随心小记：按 G 打理 12 格向阳菜地，或顺着石板路逛去西谷风车磨坊。',
  },
  {
    day: 4,
    id: 'story_day4_kitchen_hearth',
    chapterBadge: '第四章 · 烟熏鲜香与小满暖灶',
    title: '给邻里端上一碗热鱼汤',
    speakerId: 'npc_chef',
    speakerName: '海滨主厨 · 小满',
    mood: 'happy',
    letter:
      '刚捕上来的海鱼配自家菜地鲜蔬，丢进炖锅里咕嘟咕嘟冒泡的时候，整条街都会被香味勾过来！做一碗暖胃鱼汤送给海伯或阿莲，大家都会把心底的故事讲给你听。',
    gentleHint: '今日随心小记：去海滨料理屋尝尝亲手炖汤，也能在自家小屋按 H 布置阳光房。',
  },
  {
    day: 5,
    id: 'story_day5_east_harbor',
    chapterBadge: '第五章 · 自治帆影首航东港',
    title: '潮汐商船驶向五座远岛',
    speakerId: 'npc_harbormaster',
    speakerName: '东港港务长 · 雷船长',
    mood: 'happy',
    letter:
      '东岸深水港的桅杆旗帜已经升起来了！咱们{islandName}不只是宁静渔村，把烟熏海产、麦粉与鲜果装上双桅商船，还能和珊瑚香料港、白崖矿石岛、霜雾极光峡湾等远海港互通有无呢。',
    gentleHint: '今日随心小记：按 T 打开静水商贸总署，看看晨昏市集行情与东港航线。',
  },
  {
    day: 6,
    id: 'story_day6_tavern_herald',
    chapterBadge: '第六章 · 海风酒馆与商路长约',
    title: '晨报传闻、渔船与远海残片',
    speakerId: 'npc_exchange',
    speakerName: '交易所掌柜 · 沈伯',
    mood: 'happy',
    letter:
      '从今天起，海风酒馆的晨间快讯会陆续捎来外海商机与洄游鱼讯。要是忙不过来，还能在东港建起船坞、雇两位忠实总管照看菜地与商船，自己安心垂钓看海。',
    gentleHint: '今日随心小记：前往商贸总署「酒馆情报与商馆」与「渔船与总管」看看新去处。',
  },
  {
    day: 7,
    id: 'story_day7_charter_horizon',
    chapterBadge: '第七章 · 静水自治港扬帆新章',
    title: '四季长明，属于你的海滨故乡',
    speakerId: 'npc_mayor',
    speakerName: '自治议事长 · 梅姨',
    mood: 'happy',
    letter:
      '不知不觉已经在{islandName}度过整整七个清晨与星夜啦！春夏秋冬四时流转、水下珊瑚礁慢慢复苏、36 枚手账成就静候点亮——愿这片治愈群岛，永远是你想慢下来时的港湾。',
    gentleHint: '终章寄语：按 P 进入 4K 明信片工坊，为你的专属海岛盖上火漆邮戳留念吧！',
  },
];

export function formatStoryText(template, islandName = '静水泻湖') {
  const safeName = typeof islandName === 'string' && islandName.trim() ? islandName.trim() : '静水泻湖';
  return String(template || '').replaceAll('{islandName}', safeName);
}

export function getStoryChapterForDay(day, islandName = '静水泻湖') {
  const d = Math.max(1, Math.floor(Number(day) || 1));
  const raw = MAIN_STORY_CHAPTERS.find((c) => c.day === d);
  if (!raw) return null;
  return {
    ...raw,
    letter: formatStoryText(raw.letter, islandName),
    gentleHint: formatStoryText(raw.gentleHint, islandName),
  };
}

export function getUnlockedStoryChapters(currentDay, islandName = '静水泻湖') {
  const d = Math.max(1, Math.floor(Number(currentDay) || 1));
  return MAIN_STORY_CHAPTERS.filter((c) => c.day <= d).map((raw) => ({
    ...raw,
    letter: formatStoryText(raw.letter, islandName),
    gentleHint: formatStoryText(raw.gentleHint, islandName),
  }));
}
