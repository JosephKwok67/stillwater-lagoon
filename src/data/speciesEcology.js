import { getWorldElevation } from '../terrain.js';

/**
 * Ecological Water-Depth Zoning for Stillwater Lagoon.
 * Grounded in real seabed depth (`-getWorldElevation(x, z)`) so small freshwater/baitfish
 * inhabit shallow coves, medium reef/benthic species hug granite islets, and giant pelagic
 * predators cruise the sapphire deep-sea basin & outer ocean!
 */
export const DEPTH_ZONES = {
  shallow: {
    id: 'shallow',
    nameZh: '浅水内湾',
    shortZh: '浅水',
    icon: '🌿',
    color: '#46c6a2',
    depthLabel: '水深 < 1.65m',
    hintZh: '渔村三座木栈桥、睡莲丛与近岸浅滩，栖息活泼的小型淡水与群游鱼。',
    sampleSpot: { x: -1.8, z: -9.5 },
  },
  reef: {
    id: 'reef',
    nameZh: '礁石中水',
    shortZh: '中水礁区',
    icon: '🪨',
    color: '#5fa8d6',
    depthLabel: '水深 1.65–2.45m',
    hintZh: '泻湖中段苔藓小岛、暗礁岩群与海角外缘，栖息丰富的鲷类、底栖鱼与头足类。',
    sampleSpot: { x: 8.5, z: 3.5 },
  },
  deep: {
    id: 'deep',
    nameZh: '远洋深海',
    shortZh: '深海',
    icon: '🐋',
    color: '#4d6fd6',
    depthLabel: '水深 ≥ 2.45m',
    hintZh: '越过湖心小岛向南划向深蓝外海与远海沟，才能邂逅大型远洋掠食鱼与银色深海奇鱼。',
    sampleSpot: { x: 2.0, z: 24.5 },
  },
};

/**
 * Evaluates real water depth & ecological depth zone at any world coordinate (x, z).
 */
export function getWaterZoneAt(x, z) {
  const elev = getWorldElevation(x, z);
  const depth = Math.max(0, -elev);
  let zoneId = 'shallow';
  if (depth >= 2.45) zoneId = 'deep';
  else if (depth >= 1.65) zoneId = 'reef';
  return {
    zoneId,
    depth,
    zone: DEPTH_ZONES[zoneId],
    isWater: elev < -0.22,
  };
}

/**
 * Complete 25-species marine & freshwater ecology encyclopedia.
 * Powers:
 *  - Authentic shallow / reef / deep catch zoning
 *  - NPC "Feature-Clue Discovery Quests" (guess the fish from real habitat + traits!)
 *  - Collectible Marine Ecology Cards on catch, quest turn-in, and Fish Compendium!
 */
export const SPECIES_ECOLOGY = {
  // ---- SHALLOW COVE (8 small / colorful / baitfish species) ----
  stillwater_koi: {
    depthZone: 'shallow',
    realDepthZh: '自然淡/汽水浅湾 0.5–2m',
    activeTimeZh: '清晨与晴朗午后',
    preferredBait: '面团香饵',
    traitClue: '身披橘红与奶油白锦绣斑纹、悠闲游弋在睡莲浅滩与木栈桥下的观赏鱼',
    scienceFact: '锦鲤是鲤鱼经百年人工选育出的观赏变种，对水温与水质极为敏感，常在静水浅湾结群巡游，寿命可达数十年。',
  },
  cardinal_tetra: {
    depthZone: 'shallow',
    realDepthZh: '热带浅水草丛 0.3–1.5m',
    activeTimeZh: '全天（阳光下最耀眼）',
    preferredBait: '面团香饵',
    traitClue: '体型迷你却闪着电光蓝与霓虹红双色纵带、爱躲在睡莲叶下成群穿梭的小精灵',
    scienceFact: '宝莲灯鱼的红色腹带从鳃后一直延伸到尾柄，蓝色荧光来自表皮鸟嘌呤晶体对阳光的折射，结群游动可迷惑掠食者。',
  },
  blue_diamond_discus: {
    depthZone: 'shallow',
    realDepthZh: '平静暖水浅湾 0.5–2m',
    activeTimeZh: '清晨与午后静水时段',
    preferredBait: '面团香饵',
    traitClue: '身形圆扁如一枚通体晶莹的蓝宝石圆盘、偏爱在浅滩水草边优雅滑行',
    scienceFact: '七彩神仙鱼素有“热带鱼之王”之称，繁殖期亲鱼体表会分泌营养黏液供幼鱼啄食，是非常顾家的鱼类。',
  },
  red_turquoise_discus: {
    depthZone: 'shallow',
    realDepthZh: '平静暖水浅湾 0.5–2m',
    activeTimeZh: '晴朗午后与黄昏',
    preferredBait: '面团香饵',
    traitClue: '圆盘状身躯绘着橘红与松石青交织的水波纹路、行动从容优雅的中型彩鱼',
    scienceFact: '红松石七彩神仙鱼侧扁的圆盘体型让它能轻松钻入水下树根与睡莲茎干之间躲避大鱼，色彩会随情绪微微变化。',
  },
  pale_chub: {
    depthZone: 'shallow',
    realDepthZh: '清澈溪口与内湾浅滩 0.4–1.8m',
    activeTimeZh: '清晨与晴日',
    preferredBait: '面团香饵',
    traitClue: '背部泛着青绿光泽、腹部染上温柔粉橘婚姻色、在近岸浅水敏捷穿梭的小溪鱼',
    scienceFact: '雄性宽鳍鱲在春夏季会换上绚丽的蓝红“婚姻色”并长出追星，是检验溪流与内湾水质清澈度的重要指示鱼种。',
  },
  red_bee_shrimp: {
    depthZone: 'shallow',
    realDepthZh: '水草与砂石浅底 0.3–1.5m',
    activeTimeZh: '全天（贴近水底浅滩）',
    preferredBait: '面团香饵或鲜甜虾仁',
    traitClue: '红白相间像小小糖果条纹、贴着浅滩水草与鹅卵石细细爬行的迷你甲壳精灵',
    scienceFact: '水晶红白虾属于匙指虾科，是勤劳的水底清道夫，专门啃食水草与岩石上的微藻和有机碎屑，帮浅滩维持清澈。',
  },
  anchovy: {
    depthZone: 'shallow',
    realDepthZh: '近海表层与浅湾 0.5–5m',
    activeTimeZh: '全天（表层闪银成群）',
    preferredBait: '面团香饵',
    traitClue: '身长不足掌心、银蓝发亮、总爱排成紧密闪亮鱼群在栈桥外浅水巡游的小鱼',
    scienceFact: '银鳀是海洋食物链最关键的基础鱼群之一，成千上万尾同步转向形成“鱼球”，以此分散金枪鱼与海鸟的注意力。',
  },
  horse_mackerel: {
    depthZone: 'shallow',
    realDepthZh: '港湾栈桥与浅海 1–8m',
    activeTimeZh: '清晨与黄昏',
    preferredBait: '面团香饵',
    traitClue: '体侧带一条清晰的盾鳞棱线、背呈青绿尾泛淡黄、常绕着木栈桥柱子成群游动',
    scienceFact: '竹荚鱼体侧有一列锯齿状“棱鳞”能减少水流阻力，清晨和傍晚常涌入平静港湾栈桥下捕食浮游小虾。',
  },

  // ---- REEF & MID-WATER (10 reef / benthic / cephalopod species) ----
  red_sea_bream: {
    depthZone: 'reef',
    realDepthZh: '海岸岩礁与砂砾带 10–60m（本湾中水礁区）',
    activeTimeZh: '清晨与晴朗午后',
    preferredBait: '鲜甜虾仁',
    traitClue: '通体樱花粉红、体背点缀细碎亮蓝星斑、栖息在礁石与小岛斜坡的喜庆名鱼',
    scienceFact: '真鲷被誉为“百鱼之王”，强壮的臼齿专门咬碎礁石上的贝类与螃蟹，鲜亮的粉红色泽来自食物中的天然虾青素。',
  },
  black_sea_bream: {
    depthZone: 'reef',
    realDepthZh: '岩礁港湾与防波堤 5–30m（本湾中水礁区）',
    activeTimeZh: '微阴、黄昏与涨潮时段',
    preferredBait: '鲜甜虾仁',
    traitClue: '披着银灰铠甲并带数道深色竖纹、机警狡猾、常贴着海岸礁石缝隙巡游的鲷鱼',
    scienceFact: '黑鲷是极具智慧的“性反转”鱼类——年轻时多为雄性，长到三四岁后部分个体会自然转变为雌性以维持种群繁衍。',
  },
  rockfish: {
    depthZone: 'reef',
    realDepthZh: '暗礁石缝与海藻丛 3–25m（本湾中水礁区）',
    activeTimeZh: '黄昏与静谧星夜',
    preferredBait: '鲜甜虾仁',
    traitClue: '眼睛又大又亮、体色呈暖褐带深色斑带、喜欢守在苔藓礁岛暗影边伏击小虾',
    scienceFact: '眼张鱼拥有极佳的弱光视力，且与大多数产卵鱼不同，它是“卵胎生”鱼类，直接诞下能够独立游动的小鱼苗。',
  },
  chicken_grunt: {
    depthZone: 'reef',
    realDepthZh: '外礁斜坡中水层 5–35m（本湾中水礁区）',
    activeTimeZh: '晴朗午后与黄昏',
    preferredBait: '鲜甜虾仁',
    traitClue: '橄榄金绿色的流线身躯带着柔和纵纹、在礁石外缘中层结群巡游的中型海鱼',
    scienceFact: '伊佐木受惊或出水时能靠咽齿摩擦鱼鳔发出像小鸡咯咯般的共鸣声，因此英文名叫 Chicken Grunt，夏季最为肥美。',
  },
  star_snapper: {
    depthZone: 'reef',
    realDepthZh: '珊瑚暗礁与岩坡 10–45m（本湾中水礁区）',
    activeTimeZh: '晴日与星夜',
    preferredBait: '鲜甜虾仁',
    traitClue: '赤铜红褐色鱼身上点缀着醒目的奶白星斑、常独自巡守在深色岩礁边缘',
    scienceFact: '星笛鲷属于笛鲷科肉食鱼，白昼常藏身礁洞避光，傍晚到夜晚会走出暗礁捕食小鱼与甲壳类，星斑是极佳的礁影伪装。',
  },
  mackerel: {
    depthZone: 'reef',
    realDepthZh: '沿岸中上层海域 5–30m（本湾中水礁区）',
    activeTimeZh: '清晨与晴日',
    preferredBait: '面团香饵或鲜甜虾仁',
    traitClue: '背部印满如水墨海浪般的深青色波纹、游速迅捷、常成群掠过小岛外缘',
    scienceFact: '青花鲭鱼没有鱼鳔，因此一生几乎不能停下游动，背部水波纹从空中看融入海浪、银白腹部从水下看融入天光，是双面伪装大师。',
  },
  scorpionfish: {
    depthZone: 'reef',
    realDepthZh: '岩礁缝隙水底 5–40m（本湾中水礁底）',
    activeTimeZh: '全天（贴底伏击）',
    preferredBait: '鲜甜虾仁',
    traitClue: '赤橙与赭石斑驳伪装、扁宽大嘴、一动不动趴在礁石水底守株待兔的底栖鱼',
    scienceFact: '石狗公（褐菖鲉）是礁石底层的伏击高手，斑驳花纹与海藻岩面融为一体，背鳍硬棘具有防御微毒，捕食时瞬间张嘴吸入猎物。',
  },
  flathead: {
    depthZone: 'reef',
    realDepthZh: '礁边砂泥水底 3–30m（本湾中水砂底）',
    activeTimeZh: '晴日与微阴',
    preferredBait: '鲜甜虾仁',
    traitClue: '头部像小铲子一样扁平、沙褐色斑纹几乎与海底细沙融为一体的贴底大嘴鱼',
    scienceFact: '沙鲬常把整个身体浅埋进海床细沙中，只露出头顶一对警惕的眼睛，待小虾游过头顶便以闪电速度跃起捕食。',
  },
  bigfin_reef_squid: {
    depthZone: 'reef',
    realDepthZh: '海藻岩礁沿岸 3–25m（本湾中水礁区）',
    activeTimeZh: '黄昏、微阴与星夜',
    preferredBait: '鲜甜虾仁或夜光诱饵',
    traitClue: '身体两侧披着半透明波浪状大肉鳍、能前后悬浮滑行、遇光微泛暖褐斑纹的软体生物',
    scienceFact: '软丝鱿鱼皮肤布满数百万个色素细胞，能在毫秒间随海底礁石改变体色与花纹，靠漏斗喷水推进，被海钓人视作梦幻目标。',
  },
  golden_cuttlefish: {
    depthZone: 'reef',
    realDepthZh: '砂礁交界底层 8–35m（本湾中水礁区）',
    activeTimeZh: '薄雾微阴与星夜',
    preferredBait: '鲜甜虾仁或夜光诱饵',
    traitClue: '宽圆饱满带金褐云纹、围着身体一圈波浪裙鳍优雅慢游的温和头足类',
    scienceFact: '金乌贼体内藏有一块多孔石灰质“海螵蛸”充当天然潜艇压载舱，能精准调节体内气体比例，在水底上方毫厘不差地悬停。',
  },

  // ---- DEEP OPEN SEA (7 giant pelagic & deepwater predators) ----
  yellowfin_tuna: {
    depthZone: 'deep',
    realDepthZh: '远洋深海表层至 250m（本湾深蓝水沟与外海）',
    activeTimeZh: '晴朗午后与清晨',
    preferredBait: '彩绘拟饵',
    traitClue: '体型硕大如鱼雷、背鳍与臀鳍镶着耀眼金黄镰刀长鳍、只巡游在深海蓝水沟的巨物',
    scienceFact: '黄鳍金枪鱼是海洋里的超级马拉松健将，拥有罕见的局部恒温血管网，冲刺时速可突破 70 公里，必须划到深海才能与它相遇。',
  },
  seabass: {
    depthZone: 'deep',
    realDepthZh: '海角深槽与外海潮流带 10–60m（深海区）',
    activeTimeZh: '清晨、黄昏与星夜',
    preferredBait: '彩绘拟饵',
    traitClue: '修长银亮、下颌微翘、力量强劲、喜欢在海角深水洋流中追击鱼群的大型掠食鱼',
    scienceFact: '海鲈鱼（花鲈）耐盐度极广，上钩后常跃出水面剧烈甩头“洗鳃”试图甩掉鱼钩，是考验钓手控线卸力技巧的经典大鱼。',
  },
  yellowtail: {
    depthZone: 'deep',
    realDepthZh: '外海深水洋流带 15–100m（深海区）',
    activeTimeZh: '清晨与晴日',
    preferredBait: '彩绘拟饵',
    traitClue: '青绿背部配明黄体侧纵带、体格厚实有力、成群巡航在外海深水区的洄游大鱼',
    scienceFact: '鰤鱼是著名的“出世鱼”，随体长增长在不同成长阶段拥有不同名字，游动爆发力惊人，喜爱追逐外海深处的银鳀鱼群。',
  },
  kingfish: {
    depthZone: 'deep',
    realDepthZh: '深海海角与外礁峭壁 15–120m（深海区）',
    activeTimeZh: '晴朗午后',
    preferredBait: '彩绘拟饵',
    traitClue: '与鰤鱼近亲但身形更修长、尾鳍鲜黄夺目、只在深蓝外海高速巡猎的强悍掠食者',
    scienceFact: '黄尾鰤（平政）爆发力比普通鰤鱼更胜一筹，一旦咬钩会拼命往深海暗礁方向潜逃，因此深受远洋海钓爱好者敬畏。',
  },
  spanish_mackerel: {
    depthZone: 'deep',
    realDepthZh: '外海开阔中上层 10–70m（深海区）',
    activeTimeZh: '清晨与晴朗午后',
    preferredBait: '彩绘拟饵',
    traitClue: '银蓝细长身躯缀满深蓝斑点、流线如梭、在外海深水高速穿梭的疾风大鱼',
    scienceFact: '马鲛鱼（蓝点马鲛）天生流线体型与锋利牙齿让它成为外海高速追击手，春秋洄游季常在灯塔外侧深水区掀起追逐浪花。',
  },
  cutlassfish: {
    depthZone: 'deep',
    realDepthZh: '深海中下层 30–250m（夜晚上浮深海区）',
    activeTimeZh: '黄昏与静谧星夜',
    preferredBait: '夜光诱饵',
    traitClue: '通体如镜面纯银锻造的长缎带、没有鳞片、偏爱在暮色与星夜的深海幽幽起伏',
    scienceFact: '银带鱼表面那层闪耀金属光的“银膜”其实是不含鱼鳞的鸟嘌呤结晶，白天沉伏深海，夜晚常竖直悬浮在深蓝水沟等待夜光猎物。',
  },
  barracuda: {
    depthZone: 'deep',
    realDepthZh: '外海峭壁与深水边缘 10–80m（深海区）',
    activeTimeZh: '晴日与黄昏',
    preferredBait: '彩绘拟饵或夜光诱饵',
    traitClue: '长着尖锐长嘴与深色虎斑短纹、常在深水静止悬停片刻后瞬间疾射的细长猎手',
    scienceFact: '尖嘴梭鱼擅长“静默悬停 + 闪电加速”伏击术，启动瞬间加速度极高，在阳光斜射的深海表层显得既神秘又威风。',
  },
};

export function getSpeciesEcology(speciesId) {
  const eco = SPECIES_ECOLOGY[speciesId] || {
    depthZone: 'shallow',
    realDepthZh: '静水泻湖沿岸 0.5–3m',
    activeTimeZh: '全天',
    preferredBait: '面团香饵',
    traitClue: '栖息在静水泻湖清澈水体中的可爱鱼儿',
    scienceFact: '静水泻湖清澈的水质与丰沛水草，为各种淡水与近海鱼类提供了温柔家园。',
  };
  return {
    ...eco,
    zoneInfo: DEPTH_ZONES[eco.depthZone] || DEPTH_ZONES.shallow,
  };
}
