/**
 * Central Art & 3D Model Asset Registry synced with Codex's ART_ASSET_MANIFEST.md.
 * Automatically tracks delivered 2D portraits/icons and future Blender .glb models
 * with graceful fallback when an asset is not delivered yet.
 */

export const DELIVERED_FISH_ICONS = new Set([
  'stillwater_koi',
  'yellowfin_tuna',
  'red_sea_bream',
  'seabass',
  'blue_diamond_discus',
  'cutlassfish',
  'bigfin_reef_squid',
  'red_bee_shrimp',
  'yellowtail',
  'kingfish',
  'spanish_mackerel',
  'black_sea_bream',
  'rockfish',
  'chicken_grunt',
  'star_snapper',
  'mackerel',
  'horse_mackerel',
  'anchovy',
  'barracuda',
  'scorpionfish',
  'flathead',
  'cardinal_tetra',
  'red_turquoise_discus',
  'pale_chub',
  'golden_cuttlefish',
  'sakura_sea_bream',
  'ocean_sunfish',
  'giant_manta',
  'golden_autumn_salmon',
  'frost_sea_angel',
  'driftwood_seahorse',
  'quartz_nautilus',
  'pearl_butterflyfish',
  'starlight_jellyfish',
  'imperial_king_crab',
]);

export const FESTIVAL_BADGE_ICONS = {
  festival_spring_sakura: './assets/icons/festivals/festival_spring_sakura.png',
  festival_summer_fireworks: './assets/icons/festivals/festival_summer_fireworks.png',
  festival_autumn_harvest: './assets/icons/festivals/festival_autumn_harvest.png',
  festival_winter_lantern: './assets/icons/festivals/festival_winter_lantern.png',
};

export const MORNING_POSTCARD_ARTS = {
  spring: './assets/ui/postcard_spring.jpg',
  summer: './assets/ui/postcard_summer.jpg',
  autumn: './assets/ui/postcard_autumn.jpg',
  winter: './assets/ui/postcard_winter.jpg',
};

export const ISLAND_MAP_ILLUSTRATION = './assets/ui/stillwater_island_map.jpg';

export const KEY_ART_ASSETS = {
  hero: './assets/ui/key_art/key_art_stillwater_hero.jpg',
  spring: './assets/ui/key_art/paintover_01_spring_lagoon.jpg',
  summer: './assets/ui/key_art/paintover_02_summer_harbor.jpg',
  autumn: './assets/ui/key_art/paintover_03_autumn_windmill.jpg',
  winter: './assets/ui/key_art/paintover_04_winter_panorama.jpg',
};

export const COSMETIC_OUTFITS = [
  {
    id: 'outfit_straw_denim',
    nameZh: '经典草帽背带装',
    seasonHint: 'autumn',
    icon: './assets/icons/cosmetics/outfit_straw_denim.png',
    portrait: './assets/portraits/player/neutral.png',
  },
  {
    id: 'outfit_spring_scarf',
    nameZh: '春风围巾水手装',
    seasonHint: 'spring',
    icon: './assets/icons/cosmetics/outfit_spring_scarf.png',
    portrait: './assets/portraits/player/player_spring_scarf.png',
  },
  {
    id: 'outfit_summer_vest',
    nameZh: '盛夏草编钓手衫',
    seasonHint: 'summer',
    icon: './assets/icons/cosmetics/outfit_summer_vest.png',
    portrait: './assets/portraits/player/player_summer_vest.png',
  },
  {
    id: 'outfit_winter_cloak',
    nameZh: '冬雾暖绒斗篷',
    seasonHint: 'winter',
    icon: './assets/icons/cosmetics/outfit_winter_cloak.png',
    portrait: './assets/portraits/player/player_winter_cloak.png',
  },
];

export const BOAT_PAINTS = [
  {
    id: 'paint_coral_wood',
    nameZh: '经典珊瑚暖木',
    icon: './assets/icons/cosmetics/paint_coral_wood.png',
    hullHex: 0xc84b34,
    trimHex: 0xf1e5ce,
  },
  {
    id: 'paint_mist_indigo',
    nameZh: '海雾群青涂装',
    icon: './assets/icons/cosmetics/paint_mist_indigo.png',
    hullHex: 0x3b6e8c,
    trimHex: 0xeaf4f8,
  },
  {
    id: 'paint_pine_green',
    nameZh: '松影森绿涂装',
    icon: './assets/icons/cosmetics/paint_pine_green.png',
    hullHex: 0x397655,
    trimHex: 0xf3ead0,
  },
  {
    id: 'paint_wheat_cream',
    nameZh: '麦穗奶油涂装',
    icon: './assets/icons/cosmetics/paint_wheat_cream.png',
    hullHex: 0xdca554,
    trimHex: 0xfff8e6,
  },
];

export const STORY_PLATES = {
  story_day1_arrival: './assets/ui/story/story_act1_lighthouse_shadow.jpg',
  story_day2_market_craft: './assets/ui/story/story_act1_copper_map.jpg',
  story_day3_garden_windmill: './assets/ui/story/story_puzzle_eighth_bottle.jpg',
  story_day4_kitchen_hearth: './assets/ui/story/story_act2_harbor_lanterns_finale.jpg',
  story_day5_east_harbor: './assets/ui/story/story_act2_three_reefs_seals.jpg',
  story_day6_tavern_herald: './assets/ui/story/story_act3_archipelago_beacons.jpg',
  story_day7_charter_horizon: './assets/ui/key_art/key_art_stillwater_hero.jpg',
};

export const NPC_KEEPSAKE_ICONS = {
  npc_market: { id: 'keepsake_market_ruler', nameZh: '阿莲的黄铜量鱼尺', icon: './assets/icons/keepsakes/keepsake_market_ruler.png' },
  npc_artisan: { id: 'keepsake_artisan_files', nameZh: '老周的细木锉刀组', icon: './assets/icons/keepsakes/keepsake_artisan_files.png' },
  npc_lighthouse: { id: 'keepsake_lighthouse_lens', nameZh: '海伯的菲涅尔棱镜片', icon: './assets/icons/keepsakes/keepsake_lighthouse_lens.png' },
  npc_exchange: { id: 'keepsake_exchange_coin', nameZh: '沈伯的古静水银贝币', icon: './assets/icons/keepsakes/keepsake_exchange_coin.png' },
  npc_mayor: { id: 'keepsake_mayor_chair', nameZh: '梅姨的藤编微缩摇椅', icon: './assets/icons/keepsakes/keepsake_mayor_chair.png' },
  npc_harbormaster: { id: 'keepsake_captain_ticket', nameZh: '雷船长的远洋首航船票', icon: './assets/icons/keepsakes/keepsake_captain_ticket.png' },
  npc_chef: { id: 'keepsake_chef_spicejars', nameZh: '小满的珊瑚香料瓶组', icon: './assets/icons/keepsakes/keepsake_chef_spicejars.png' },
};

export const RELIC_ICONS = [
  { id: 'relic_copper_rubbing', nameZh: '铜板海图拓片', icon: './assets/icons/keepsakes/relic_copper_rubbing.png' },
  { id: 'relic_eighth_bottle', nameZh: '第八枚漂流瓶', icon: './assets/icons/keepsakes/relic_eighth_bottle.png' },
  { id: 'relic_harbor_lantern', nameZh: '旧港引航铜灯', icon: './assets/icons/keepsakes/relic_harbor_lantern.png' },
  { id: 'relic_lantern_code', nameZh: '灯塔光语手抄本', icon: './assets/icons/keepsakes/relic_lantern_code.png' },
  { id: 'relic_three_reef_crest', nameZh: '三礁同盟印章', icon: './assets/icons/keepsakes/relic_three_reef_crest.png' },
];

export const ROD_CATALOG = [
  {
    id: 'rod_bamboo',
    nameZh: '初始竹竿',
    icon: './assets/icons/rods/rod_bamboo.png',
    castRange: 6.4,
    power: 1.0,
    price: 0,
    desc: '轻巧顺手的老竹竿，适合在浅滩和码头慢悠悠甩竿。',
  },
  {
    id: 'rod_maple',
    nameZh: '枫木溪流竿',
    icon: './assets/icons/rods/rod_maple.png',
    castRange: 8.2,
    power: 1.35,
    price: 180,
    desc: '老周打磨的柔韧枫木竿，应对礁石大鲷游刃有余。',
  },
  {
    id: 'rod_ocean',
    nameZh: '远洋海钓竿',
    icon: './assets/icons/rods/rod_ocean.png',
    castRange: 10.6,
    power: 1.85,
    price: 520,
    desc: '深蓝海钓强竿，能稳稳抗住黄鳍金枪鱼的爆发拉扯。',
  },
  {
    id: 'rod_starlight',
    nameZh: '静水秘制竿',
    icon: './assets/icons/rods/rod_starlight.png',
    castRange: 11.4,
    power: 2.1,
    price: 980,
    desc: '嵌着星徽金轮的传说钓竿，提升王冠大鱼与放生回响概率。',
  },
];

export const BAIT_CATALOG = [
  {
    id: 'bait_dough',
    nameZh: '面团香饵',
    icon: './assets/icons/baits/bait_dough.png',
    price: 6,
    targetHint: '淡水鱼 / 锦鲤 / 小型群游鱼',
  },
  {
    id: 'bait_shrimp',
    nameZh: '鲜甜虾仁',
    icon: './assets/icons/baits/bait_shrimp.png',
    price: 14,
    targetHint: '礁石鲷鱼 / 底栖鱼 / 软丝鱿鱼',
  },
  {
    id: 'bait_lure',
    nameZh: '彩绘拟饵',
    icon: './assets/icons/baits/bait_lure.png',
    price: 26,
    targetHint: '远洋掠食鱼 / 海鲈 / 黄鳍金枪鱼',
  },
  {
    id: 'bait_glow',
    nameZh: '夜光诱饵',
    icon: './assets/icons/baits/bait_glow.png',
    price: 34,
    targetHint: '日落深水 / 银带鱼 / 软丝鱿鱼 / 稀有种',
  },
];

export const UI_ICONS = {
  coin: './assets/icons/ui/coin.png',
  echoLeaf: './assets/icons/ui/echo_leaf.png',
  basket: './assets/icons/ui/basket.png',
  bobber: './assets/icons/ui/bobber.png',
};

export const PORTRAITS = {
  player: {
    neutral: './assets/portraits/player/neutral.png',
    happy: './assets/portraits/player/happy.png',
    surprised: './assets/portraits/player/surprised.png',
  },
  dog: {
    happy: './assets/portraits/dog/happy.png',
    excited: './assets/portraits/dog/excited.png',
  },
  npc_market: {
    neutral: './assets/portraits/npc_market/neutral.png',
    happy: './assets/portraits/npc_market/happy.png',
    surprised: './assets/portraits/npc_market/surprised.png',
  },
  npc_artisan: {
    neutral: './assets/portraits/npc_artisan/neutral.png',
    happy: './assets/portraits/npc_artisan/happy.png',
    thinking: './assets/portraits/npc_artisan/thinking.png',
  },
  npc_lighthouse: {
    neutral: './assets/portraits/npc_lighthouse/neutral.png',
    happy: './assets/portraits/npc_lighthouse/happy.png',
    mysterious: './assets/portraits/npc_lighthouse/mysterious.png',
  },
  npc_exchange: {
    neutral: './assets/portraits/npc_exchange/neutral.png',
    happy: './assets/portraits/npc_exchange/happy.png',
    thinking: './assets/portraits/npc_exchange/thinking.png',
    surprised: './assets/portraits/npc_exchange/thinking.png',
  },
  npc_mayor: {
    neutral: './assets/portraits/npc_mayor/neutral.png',
    happy: './assets/portraits/npc_mayor/happy.png',
    surprised: './assets/portraits/npc_mayor/surprised.png',
    thinking: './assets/portraits/npc_mayor/neutral.png',
  },
  npc_harbormaster: {
    neutral: './assets/portraits/npc_harbormaster/neutral.png',
    happy: './assets/portraits/npc_harbormaster/happy.png',
    thinking: './assets/portraits/npc_harbormaster/thinking.png',
    surprised: './assets/portraits/npc_harbormaster/thinking.png',
  },
  npc_chef: {
    neutral: './assets/portraits/npc_chef/neutral.png',
    happy: './assets/portraits/npc_chef/happy.png',
    surprised: './assets/portraits/npc_chef/surprised.png',
    thinking: './assets/portraits/npc_chef/neutral.png',
  },
};

/**
 * Future Blender .glb drop-in paths. When Codex exports any of these files,
 * CharacterAvatar & Town builders can seamlessly hot-swap procedural meshes.
 */
export const MODEL_PATHS = {
  characters: {
    player: './assets/models/characters/player.glb',
    dog: './assets/models/characters/dog.glb',
    npc_market: './assets/models/characters/npc_market.glb',
    npc_artisan: './assets/models/characters/npc_artisan.glb',
    npc_lighthouse: './assets/models/characters/npc_lighthouse.glb',
    npc_exchange: './assets/models/characters/npc_exchange.glb',
    npc_mayor: './assets/models/characters/npc_mayor.glb',
    npc_harbormaster: './assets/models/characters/npc_harbormaster.glb',
    npc_chef: './assets/models/characters/npc_chef.glb',
  },
  buildings: {
    player_home: './assets/models/environment/house_player.glb',
    artisan_workshop: './assets/models/environment/house_artisan.glb',
    neighbor_east: './assets/models/environment/house_neighbor_east.glb',
    market_stall: './assets/models/environment/market_stall_v2.glb',
    lighthouse: './assets/models/environment/lighthouse_v2.glb',
  },
  environment: {
    tree_pine: './assets/models/environment/tree_pine.glb',
    tree_fir: './assets/models/environment/tree_fir.glb',
    tree_alder: './assets/models/environment/tree_alder.glb',
    backdrop_mountain: './assets/models/environment/backdrop_mountain.glb',
    rock_shore_wide: './assets/models/environment/rock_shore_wide.glb',
    rock_cliff_crag: './assets/models/environment/rock_cliff_crag.glb',
    islet_plateau: './assets/models/environment/islet_plateau.glb',
    islet_peak: './assets/models/environment/islet_peak.glb',
    house_hillside_dormer: './assets/models/environment/house_hillside_dormer.glb',
    house_hillside_stonebase: './assets/models/environment/house_hillside_stonebase.glb',
    landmark_grand_market: './assets/models/environment/landmark_grand_market.glb',
    landmark_town_hall: './assets/models/environment/landmark_town_hall.glb',
    landmark_seaside_tavern: './assets/models/environment/landmark_seaside_tavern.glb',
    landmark_windmill_mill: './assets/models/environment/landmark_windmill_mill.glb',
    landmark_customs_wharf: './assets/models/environment/landmark_customs_wharf.glb',
    landmark_smokehouse_cannery: './assets/models/environment/landmark_smokehouse_cannery.glb',
    landmark_shipyard_guild: './assets/models/environment/landmark_shipyard_guild.glb',
    workshop_timber_salt: './assets/models/environment/workshop_timber_salt.glb',
    workshop_artisan_bakery: './assets/models/environment/workshop_artisan_bakery.glb',
    workshop_glass_pearl: './assets/models/environment/workshop_glass_pearl.glb',
    workshop_provision_depot: './assets/models/environment/workshop_provision_depot.glb',
    prop_east_drydock: './assets/models/environment/prop_east_drydock.glb',
    prop_fishing_trawler: './assets/models/environment/prop_fishing_trawler.glb',
    prop_fishing_coldchain: './assets/models/environment/prop_fishing_coldchain.glb',
  },
  props: {
    rowboat_v1: './assets/models/props/rowboat_v1.glb',
    prop_hydrangea_bush: './assets/models/props/prop_hydrangea_bush.glb',
    prop_coastal_shrub: './assets/models/props/prop_coastal_shrub.glb',
    prop_pier_crate: './assets/models/props/prop_pier_crate.glb',
    prop_dock_barrel: './assets/models/props/prop_dock_barrel.glb',
    prop_harbor_lantern: './assets/models/props/prop_harbor_lantern.glb',
    prop_promenade_bench: './assets/models/props/prop_promenade_bench.glb',
    prop_merchant_schooner: './assets/models/props/prop_merchant_schooner.glb',
    decor_archway: './assets/models/props/decor_archway.glb',
    decor_fountain: './assets/models/props/decor_fountain.glb',
    decor_bunting: './assets/models/props/decor_bunting.glb',
    decor_clock_planter: './assets/models/props/decor_clock_planter.glb',
    decor_blossom_tree: './assets/models/props/decor_blossom_tree.glb',
    decor_gazebo: './assets/models/props/decor_gazebo.glb',
    prop_market_front_props: './assets/models/props/prop_market_front_props.glb',
  },
  wildlife: {
    obs_green_turtle: './assets/models/wildlife/obs_green_turtle.glb',
    obs_gull: './assets/models/wildlife/obs_gull.glb',
    obs_island_cat: './assets/models/wildlife/obs_island_cat.glb',
    obs_fiddler_crab: './assets/models/wildlife/obs_fiddler_crab.glb',
    obs_horizon_whale: './assets/models/wildlife/obs_horizon_whale.glb',
    obs_dolphin: './assets/models/wildlife/obs_dolphin.glb',
    obs_whale_shark: './assets/models/wildlife/obs_whale_shark.glb',
    obs_reef_octopus: './assets/models/wildlife/obs_reef_octopus.glb',
    obs_tide_star: './assets/models/wildlife/obs_tide_star.glb',
    obs_anemone: './assets/models/wildlife/obs_anemone.glb',
    obs_egret: './assets/models/wildlife/obs_egret.glb',
    obs_duck: './assets/models/wildlife/obs_duck.glb',
    obs_butterfly: './assets/models/wildlife/obs_butterfly.glb',
    obs_hen: './assets/models/wildlife/obs_hen.glb',
    obs_sheep: './assets/models/wildlife/obs_sheep.glb',
    obs_rabbit: './assets/models/wildlife/obs_rabbit.glb',
    obs_fox: './assets/models/wildlife/obs_fox.glb',
    obs_frog: './assets/models/wildlife/obs_frog.glb',
  },
};

const fallbackFishCardCache = new Map();

/**
 * Generates a crisp, cozy painted Canvas 2D fish illustration (facing LEFT just like Codex's watercolor cards!)
 * for any of the remaining 17 species whose hand-painted PNG is still in production by Codex.
 * Guarantees players NEVER see an empty colored dot when catching any of the 25 species!
 */
function buildPaintedFishFallback(spec) {
  if (!spec) return null;
  if (fallbackFishCardCache.has(spec.id)) return fallbackFishCardCache.get(spec.id);

  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 192;
  const ctx = c.getContext('2d');
  const rawPal = spec.palette || {};
  const pal = {
    dorsal: rawPal.back || rawPal.dorsal || spec.swatch || '#3d7a8a',
    flank: rawPal.flank || spec.swatch || '#7ec4cf',
    belly: rawPal.belly || '#f2eadc',
    fin: rawPal.fin || rawPal.flank || spec.swatch || '#e8a86b',
    accent: rawPal.accent || rawPal.back || '#c84b34',
  };

  ctx.save();
  ctx.translate(128, 96);

  // Subtle soft gouache drop shadow
  ctx.shadowColor = 'rgba(12, 46, 58, 0.22)';
  ctx.shadowBlur = 10;
  ctx.shadowOffsetY = 5;

  const arch = spec.archetype || 'torpedo';

  if (arch === 'squid') {
    // Tentacles on left (-X), mantle & undulating skirt fins on right (+X)
    ctx.strokeStyle = pal.fin || pal.flank;
    ctx.lineCap = 'round';
    for (let t = -3; t <= 3; t++) {
      ctx.lineWidth = Math.abs(t) === 3 ? 4.5 : 5.5;
      ctx.beginPath();
      ctx.moveTo(-26, t * 5);
      ctx.quadraticCurveTo(-62, t * 9 + Math.sin(t) * 8, -96 + Math.abs(t) * 6, t * 7);
      ctx.stroke();
    }
    // Fin skirt
    ctx.fillStyle = pal.fin || pal.flank;
    ctx.beginPath();
    ctx.ellipse(38, 0, 56, 36, 0, 0, Math.PI * 2);
    ctx.fill();
    // Mantle body
    const g = ctx.createLinearGradient(0, -24, 0, 24);
    g.addColorStop(0, pal.dorsal);
    g.addColorStop(0.55, pal.flank);
    g.addColorStop(1, pal.belly);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(-36, 0);
    ctx.quadraticCurveTo(18, -32, 92, 0);
    ctx.quadraticCurveTo(18, 32, -36, 0);
    ctx.closePath();
    ctx.fill();
    // Eye
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#fff8ea';
    ctx.beginPath();
    ctx.arc(-28, -4, 9.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#201814';
    ctx.beginPath();
    ctx.arc(-30, -4, 5.2, 0, Math.PI * 2);
    ctx.fill();
  } else if (arch === 'shrimp') {
    // Antennae on left
    ctx.strokeStyle = pal.accent || '#e25138';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-64, -6);
    ctx.quadraticCurveTo(-96, -42, -32, -52);
    ctx.moveTo(-66, 0);
    ctx.quadraticCurveTo(-104, -18, -72, -38);
    ctx.stroke();
    // Segmented body
    for (let i = 0; i < 6; i++) {
      ctx.fillStyle = i % 2 === 0 ? pal.accent || '#d94832' : '#fff8ee';
      ctx.beginPath();
      ctx.ellipse(-44 + i * 21, Math.sin(i * 0.45) * 6, 15, 19 - i * 1.4, 0.15, 0, Math.PI * 2);
      ctx.fill();
    }
    // Tail fan
    ctx.fillStyle = pal.accent || '#d94832';
    ctx.beginPath();
    ctx.moveTo(64, 8);
    ctx.lineTo(96, -8);
    ctx.lineTo(92, 22);
    ctx.closePath();
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#1b1614';
    ctx.beginPath();
    ctx.arc(-56, -6, 3.8, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // Classic fish silhouette tailored by archetype (discus / bream / ribbon / flat / torpedo / baitfish)
    const rx = arch === 'discus' ? 62 : arch === 'bream' ? 68 : arch === 'ribbon' ? 92 : 76;
    const ry = arch === 'discus' ? 58 : arch === 'bream' ? 44 : arch === 'ribbon' ? 17 : arch === 'flat' ? 24 : 30;

    // Tail fin (right side, +X, since head faces LEFT!)
    ctx.fillStyle = pal.fin || pal.dorsal;
    ctx.beginPath();
    if (arch === 'ribbon') {
      ctx.moveTo(rx - 14, -10);
      ctx.lineTo(rx + 24, 0);
      ctx.lineTo(rx - 14, 10);
    } else {
      ctx.moveTo(rx - 16, 0);
      ctx.quadraticCurveTo(rx + 18, -ry * 0.95, rx + 34, -ry * 0.78);
      ctx.quadraticCurveTo(rx + 12, 0, rx + 34, ry * 0.78);
      ctx.quadraticCurveTo(rx + 18, ry * 0.95, rx - 16, 0);
    }
    ctx.closePath();
    ctx.fill();

    // Dorsal & Ventral fins
    ctx.beginPath();
    ctx.moveTo(-rx * 0.25, -ry * 0.8);
    ctx.quadraticCurveTo(rx * 0.15, -ry * 1.45, rx * 0.52, -ry * 0.62);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(0, ry * 0.72);
    ctx.quadraticCurveTo(rx * 0.25, ry * 1.25, rx * 0.48, ry * 0.55);
    ctx.closePath();
    ctx.fill();

    // Main body gradient (dorsal -> flank -> warm cream belly)
    const grad = ctx.createLinearGradient(0, -ry, 0, ry);
    grad.addColorStop(0, pal.dorsal);
    grad.addColorStop(0.52, pal.flank);
    grad.addColorStop(1, pal.belly);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(-rx, 2);
    ctx.quadraticCurveTo(-rx * 0.25, -ry * 1.25, rx * 0.92, -ry * 0.16);
    ctx.lineTo(rx * 0.92, ry * 0.16);
    ctx.quadraticCurveTo(-rx * 0.25, ry * 1.25, -rx, 2);
    ctx.closePath();
    ctx.fill();

    // Decorative species markings (stripes / neon / bars / mackerel waves / spots)
    ctx.save();
    ctx.clip();
    ctx.shadowBlur = 0;
    const pat = String(spec.pattern || '');
    if (pat.includes('neon') || pat.includes('stripe_h') || pat.includes('yellow')) {
      ctx.fillStyle = pal.accent;
      ctx.fillRect(-rx, -6, rx * 2, 10);
      if (pat.includes('neon') || spec.id === 'cardinal_tetra') {
        ctx.fillStyle = '#e83a30';
        ctx.fillRect(-rx * 0.1, 4, rx * 1.1, 14);
      }
    } else if (pat.includes('stripe') || pat.includes('bar') || pat.includes('mackerel') || pat.includes('wave')) {
      ctx.strokeStyle = pal.accent || pal.dorsal;
      ctx.lineWidth = 6;
      ctx.globalAlpha = 0.52;
      for (let bx = -rx * 0.55; bx < rx * 0.65; bx += 18) {
        ctx.beginPath();
        ctx.moveTo(bx, -ry);
        ctx.quadraticCurveTo(bx + 6, -ry * 0.2, bx - 4, ry * 0.35);
        ctx.stroke();
      }
    } else if (pat.includes('spot') || pat.includes('koi') || pat.includes('mottle')) {
      ctx.fillStyle = pal.accent || '#fff5e4';
      ctx.globalAlpha = 0.72;
      for (const [sx, sy, sr] of [
        [-22, -8, 13],
        [8, -12, 15],
        [32, -4, 11],
        [-4, 6, 10],
      ]) {
        ctx.beginPath();
        ctx.arc(sx, sy, sr, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();

    // Pectoral side fin
    ctx.shadowBlur = 0;
    ctx.fillStyle = pal.fin || pal.flank;
    ctx.globalAlpha = 0.85;
    ctx.beginPath();
    ctx.ellipse(-rx * 0.26, ry * 0.24, 17, 9, 0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;

    // Bright expressive eye on LEFT head end
    const eyeX = -rx * 0.68;
    const eyeY = -ry * 0.14;
    ctx.fillStyle = '#fff9ee';
    ctx.beginPath();
    ctx.arc(eyeX, eyeY, 8.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1e1916';
    ctx.beginPath();
    ctx.arc(eyeX - 1.5, eyeY, 4.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(eyeX - 3, eyeY - 2, 1.8, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
  const dataUrl = c.toDataURL('image/png');
  fallbackFishCardCache.set(spec.id, dataUrl);
  return dataUrl;
}

export function syncDeliveredFishIcons(ids) {
  if (!Array.isArray(ids)) return;
  for (const id of ids) {
    if (typeof id === 'string' && id) {
      DELIVERED_FISH_ICONS.add(id);
    }
  }
}

export function getFishIconUrl(speciesId, spec = null) {
  if (DELIVERED_FISH_ICONS.has(speciesId)) {
    return `./assets/icons/fish/${speciesId}.png`;
  }
  if (spec) {
    return buildPaintedFishFallback(spec);
  }
  return null;
}

export function getRodSpec(rodId) {
  return ROD_CATALOG.find((r) => r.id === rodId) || ROD_CATALOG[0];
}

export function getBaitSpec(baitId) {
  return BAIT_CATALOG.find((b) => b.id === baitId) || BAIT_CATALOG[0];
}
