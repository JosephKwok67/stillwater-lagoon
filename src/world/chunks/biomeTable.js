/**
 * Biome Definitions, Resource Node Catalog & Distance-Tiered Rarity Table
 * for YOIsland (YourOwnIsland) v4.0-alpha M4 Procedural Archipelago.
 *
 * Pure ESM JS (zero DOM / zero Three.js dependencies) — shared cleanly across
 * chunkGenerator.js, chunkWorker.js, ChunkManager.js, and Node unit tests.
 */

import { hashChunkFloat } from '../worldSeed.js';

/**
 * Outer-ring chunk distribution thresholds (GDD Section 4.2):
 * - 60% Open Sea (driftwood, fish schools)
 * - 25% Procedural Island (coconut_sandbar / mossy_reef_cluster)
 * - 10% Reef / Shipwreck Shoal
 * - 5%  Ocean Wonder (ancient beacon, misty monolith, whale pool)
 */
export const OUTER_CHUNK_WEIGHTS = Object.freeze({
  open_sea: 0.60,
  island: 0.25,
  reef: 0.10,
  wonder: 0.05,
});

/**
 * Distance-tiered progression bands (GDD Section 4.2):
 * Further from Stillwater Bay => richer rarity, rarer fish pools, livelier sea swell.
 */
export const DISTANCE_TIERS = Object.freeze([
  Object.freeze({
    tier: 0,
    id: 'inner_bay',
    nameZh: '静水近湾',
    minDist: 0,
    maxDist: 400,
    rarityMultiplier: 1.0,
    waveScale: 0.65,
    fishRarityBonus: 0.0,
    yieldBonusChance: 0.0,
  }),
  Object.freeze({
    tier: 1,
    id: 'near_archipelago',
    nameZh: '近海群岛',
    minDist: 400,
    maxDist: 1000,
    rarityMultiplier: 1.35,
    waveScale: 0.95,
    fishRarityBonus: 0.15,
    yieldBonusChance: 0.15,
  }),
  Object.freeze({
    tier: 2,
    id: 'middle_frontier',
    nameZh: '中圈航道',
    minDist: 1000,
    maxDist: 1600,
    rarityMultiplier: 1.75,
    waveScale: 1.25,
    fishRarityBonus: 0.30,
    yieldBonusChance: 0.28,
  }),
  Object.freeze({
    tier: 3,
    id: 'outer_isles',
    nameZh: '外圈群屿',
    minDist: 1600,
    maxDist: 3000,
    rarityMultiplier: 2.25,
    waveScale: 1.55,
    fishRarityBonus: 0.50,
    yieldBonusChance: 0.42,
  }),
  Object.freeze({
    tier: 4,
    id: 'endless_deep',
    nameZh: '无垠远洋',
    minDist: 3000,
    maxDist: Infinity,
    rarityMultiplier: 3.0,
    waveScale: 1.9,
    fishRarityBonus: 0.75,
    yieldBonusChance: 0.60,
  }),
]);

/**
 * Returns the distance tier descriptor for a world distance in meters from `(0, 0)`.
 */
export function getDistanceTier(distanceMeters) {
  const d = Math.max(0, Number(distanceMeters) || 0);
  for (const band of DISTANCE_TIERS) {
    if (d < band.maxDist) return band;
  }
  return DISTANCE_TIERS[DISTANCE_TIERS.length - 1];
}

/**
 * Harvestable world resource node catalog.
 * Tool names align with M1 hand tools (`axe`, `pickaxe`, `hand`).
 * Default `regrowDays` = 3 (GDD M1: "砍树 → 3 天后再生").
 */
export const RESOURCE_NODE_DEFS = Object.freeze({
  hardwood_tree: Object.freeze({
    nodeKind: 'hardwood_tree',
    resourceType: 'hardwood',
    nameZh: '海风硬木松',
    tool: 'axe',
    maxHp: 3,
    regrowDays: 3,
    visualKind: 'pine_tree',
    colorHex: 0x2f6845,
    drops: Object.freeze([
      { itemId: 'hardwood', min: 2, max: 3 },
      { itemId: 'wood_log', min: 1, max: 2 },
    ]),
  }),
  resin_pine: Object.freeze({
    nodeKind: 'resin_pine',
    resourceType: 'resin',
    nameZh: '琥珀松脂木',
    tool: 'axe',
    maxHp: 3,
    regrowDays: 3,
    visualKind: 'resin_tree',
    colorHex: 0x457d47,
    drops: Object.freeze([
      { itemId: 'resin', min: 2, max: 3 },
      { itemId: 'hardwood', min: 1, max: 2 },
    ]),
  }),
  hemp_patch: Object.freeze({
    nodeKind: 'hemp_patch',
    resourceType: 'hemp',
    nameZh: '野生海风亚麻丛',
    tool: 'hand',
    maxHp: 1,
    regrowDays: 2,
    visualKind: 'hemp_bush',
    colorHex: 0x7cb356,
    drops: Object.freeze([{ itemId: 'flax_fiber', min: 2, max: 4 }]),
  }),
  honey_log: Object.freeze({
    nodeKind: 'honey_log',
    resourceType: 'honey',
    nameZh: '林间花蜜枯木',
    tool: 'hand',
    maxHp: 2,
    regrowDays: 3,
    visualKind: 'honey_stump',
    colorHex: 0xd99b38,
    drops: Object.freeze([
      { itemId: 'honey', min: 1, max: 2 },
      { itemId: 'wood_log', min: 1, max: 1 },
    ]),
  }),
  copper_vein: Object.freeze({
    nodeKind: 'copper_vein',
    resourceType: 'copper_ore',
    nameZh: '白崖赤铜矿脉',
    tool: 'pickaxe',
    maxHp: 3,
    regrowDays: 3,
    visualKind: 'copper_rock',
    colorHex: 0xc97344,
    drops: Object.freeze([
      { itemId: 'copper_ore', min: 2, max: 4 },
      { itemId: 'stone', min: 1, max: 2 },
    ]),
  }),
  tin_vein: Object.freeze({
    nodeKind: 'tin_vein',
    resourceType: 'tin_ore',
    nameZh: '银辉锡矿脉',
    tool: 'pickaxe',
    maxHp: 3,
    regrowDays: 3,
    visualKind: 'tin_rock',
    colorHex: 0x9aa9b8,
    drops: Object.freeze([
      { itemId: 'tin_ore', min: 2, max: 3 },
      { itemId: 'stone', min: 1, max: 2 },
    ]),
  }),
  quartz_cluster: Object.freeze({
    nodeKind: 'quartz_cluster',
    resourceType: 'quartz',
    nameZh: '海崖白石英簇',
    tool: 'pickaxe',
    maxHp: 2,
    regrowDays: 3,
    visualKind: 'quartz_rock',
    colorHex: 0xe6eff5,
    drops: Object.freeze([{ itemId: 'quartz', min: 2, max: 3 }]),
  }),
  magnetite_vein: Object.freeze({
    nodeKind: 'magnetite_vein',
    resourceType: 'magnetite',
    nameZh: '玄黑磁石岩',
    tool: 'pickaxe',
    maxHp: 4,
    regrowDays: 4,
    visualKind: 'magnetite_rock',
    colorHex: 0x454e59,
    drops: Object.freeze([
      { itemId: 'magnetite', min: 1, max: 2 },
      { itemId: 'stone', min: 1, max: 2 },
    ]),
  }),
  clay_bank: Object.freeze({
    nodeKind: 'clay_bank',
    resourceType: 'clay',
    nameZh: '细腻陶土黏土丘',
    tool: 'pickaxe',
    maxHp: 2,
    regrowDays: 3,
    visualKind: 'clay_mound',
    colorHex: 0xb87e5c,
    drops: Object.freeze([{ itemId: 'clay', min: 3, max: 5 }]),
  }),
  stone_boulder: Object.freeze({
    nodeKind: 'stone_boulder',
    resourceType: 'stone',
    nameZh: '海风青石',
    tool: 'pickaxe',
    maxHp: 2,
    regrowDays: 3,
    visualKind: 'stone_rock',
    colorHex: 0x838a8c,
    drops: Object.freeze([{ itemId: 'stone', min: 2, max: 4 }]),
  }),
  coconut_palm: Object.freeze({
    nodeKind: 'coconut_palm',
    resourceType: 'coconut',
    nameZh: '海岛椰子树',
    tool: 'axe',
    maxHp: 2,
    regrowDays: 3,
    visualKind: 'palm_tree',
    colorHex: 0x5ca64c,
    drops: Object.freeze([
      { itemId: 'coconut', min: 2, max: 3 },
      { itemId: 'wood_log', min: 1, max: 2 },
    ]),
  }),
  seashell_bed: Object.freeze({
    nodeKind: 'seashell_bed',
    resourceType: 'seashell',
    nameZh: '潮汐贝壳砂床',
    tool: 'hand',
    maxHp: 1,
    regrowDays: 2,
    visualKind: 'shell_pile',
    colorHex: 0xf4d4c8,
    drops: Object.freeze([{ itemId: 'seashell', min: 2, max: 3 }]),
  }),
  kelp_cluster: Object.freeze({
    nodeKind: 'kelp_cluster',
    resourceType: 'seaweed',
    nameZh: '苔礁海藻丛',
    tool: 'hand',
    maxHp: 1,
    regrowDays: 2,
    visualKind: 'kelp_bush',
    colorHex: 0x2c7864,
    drops: Object.freeze([{ itemId: 'seaweed', min: 2, max: 4 }]),
  }),
  driftwood_pile: Object.freeze({
    nodeKind: 'driftwood_pile',
    resourceType: 'driftwood',
    nameZh: '漂流原木带',
    tool: 'axe',
    maxHp: 1,
    regrowDays: 2,
    visualKind: 'driftwood',
    colorHex: 0x9e744e,
    drops: Object.freeze([{ itemId: 'wood_log', min: 2, max: 4 }]),
  }),
  salvage_crate: Object.freeze({
    nodeKind: 'salvage_crate',
    resourceType: 'salvage',
    nameZh: '漂流补给木箱',
    tool: 'hand',
    maxHp: 1,
    regrowDays: 4,
    visualKind: 'crate',
    colorHex: 0xc28a4b,
    drops: Object.freeze([
      { itemId: 'wood_log', min: 2, max: 3 },
      { itemId: 'flax_fiber', min: 1, max: 2 },
    ]),
  }),
  coral_spice_bush: Object.freeze({
    nodeKind: 'coral_spice_bush',
    resourceType: 'spice_herb',
    nameZh: '暖海香料灌木',
    tool: 'hand',
    maxHp: 1,
    regrowDays: 3,
    visualKind: 'hemp_bush',
    colorHex: 0xe67e55,
    drops: Object.freeze([
      { itemId: 'spice_herb', min: 2, max: 3 },
      { itemId: 'glow_float', min: 1, max: 1 },
    ]),
  }),
  volcano_obsidian: Object.freeze({
    nodeKind: 'volcano_obsidian',
    resourceType: 'obsidian',
    nameZh: '黑曜耐火岩',
    tool: 'pickaxe',
    maxHp: 4,
    regrowDays: 4,
    visualKind: 'magnetite_rock',
    colorHex: 0x3b2f38,
    drops: Object.freeze([
      { itemId: 'obsidian', min: 1, max: 2 },
      { itemId: 'fire_clay', min: 2, max: 3 },
    ]),
  }),
  aurora_crystal: Object.freeze({
    nodeKind: 'aurora_crystal',
    resourceType: 'ice_crystal',
    nameZh: '极光冰晶簇',
    tool: 'pickaxe',
    maxHp: 3,
    regrowDays: 4,
    visualKind: 'quartz_rock',
    colorHex: 0x9de6f5,
    drops: Object.freeze([{ itemId: 'ice_crystal', min: 2, max: 3 }]),
  }),
  bamboo_grove: Object.freeze({
    nodeKind: 'bamboo_grove',
    resourceType: 'bamboo',
    nameZh: '山溪青竹丛',
    tool: 'axe',
    maxHp: 2,
    regrowDays: 3,
    visualKind: 'pine_tree',
    colorHex: 0x62a84b,
    drops: Object.freeze([{ itemId: 'bamboo', min: 3, max: 4 }]),
  }),
  relic_pillar: Object.freeze({
    nodeKind: 'relic_pillar',
    resourceType: 'relic_shard',
    nameZh: '古群岛遗迹碑石',
    tool: 'pickaxe',
    maxHp: 3,
    regrowDays: 5,
    visualKind: 'relic_pillar',
    colorHex: 0x7bc9c2,
    drops: Object.freeze([
      { itemId: 'quartz', min: 2, max: 4 },
      { itemId: 'pearl_shell', min: 1, max: 2 },
    ]),
  }),
});

/**
 * Full biome registry for M4 Middle-Ring islands, Outer Random islands, Reefs, Wonders, and Open Sea.
 */
export const BIOME_TABLE = Object.freeze({
  stillwater_bay: Object.freeze({
    id: 'stillwater_bay',
    nameZh: '静水湾',
    nameEn: 'Stillwater Bay',
    ring: 'core',
    palette: Object.freeze({
      seabed: 0x2c687a,
      shallow: 0x6ec7c0,
      sand: 0xe8d5a8,
      grass: 0x6ba854,
      cliff: 0x858d86,
      peak: 0x5c8f4d,
    }),
    resources: Object.freeze(['stone_boulder', 'hemp_patch']),
    fishPool: Object.freeze(['stillwater_koi', 'red_sea_bream', 'mackerel', 'seabass']),
  }),

  pinewave_isle: Object.freeze({
    id: 'pinewave_isle',
    nameZh: '松涛木岛',
    nameEn: 'Pinewave Timber Isle',
    ring: 'middle',
    terrainProfile: 'pine_terraces',
    maxHeight: 9.6,
    palette: Object.freeze({
      seabed: 0x265f73,
      shallow: 0x62bfb6,
      sand: 0xe5cfa0,
      grass: 0x4d8c4f,
      cliff: 0x6e756d,
      peak: 0x386e42,
    }),
    // Guaranteed minimum counts + weighted extras for pinewave_isle
    guaranteedNodes: Object.freeze([
      { nodeKind: 'hardwood_tree', count: 10 },
      { nodeKind: 'resin_pine', count: 6 },
      { nodeKind: 'bamboo_grove', count: 5 },
      { nodeKind: 'hemp_patch', count: 6 },
      { nodeKind: 'honey_log', count: 3 },
      { nodeKind: 'stone_boulder', count: 4 },
    ]),
    resources: Object.freeze(['hardwood_tree', 'resin_pine', 'bamboo_grove', 'hemp_patch', 'honey_log', 'stone_boulder']),
    fishPool: Object.freeze(['seabass', 'yellowtail', 'red_sea_bream', 'golden_autumn_salmon']),
    landmarkKind: 'timber_lodge',
    accentHex: 0x4c9461,
  }),

  whitecliff_isle: Object.freeze({
    id: 'whitecliff_isle',
    nameZh: '白崖矿岛',
    nameEn: 'Whitecliff Quarry Isle',
    ring: 'middle',
    terrainProfile: 'chalk_quarry',
    maxHeight: 11.4,
    palette: Object.freeze({
      seabed: 0x275d75,
      shallow: 0x71c9c6,
      sand: 0xe8dfd0,
      grass: 0x85aa63,
      cliff: 0xdcd6c8,
      peak: 0xeeeae0,
    }),
    guaranteedNodes: Object.freeze([
      { nodeKind: 'copper_vein', count: 7 },
      { nodeKind: 'tin_vein', count: 7 },
      { nodeKind: 'quartz_cluster', count: 5 },
      { nodeKind: 'magnetite_vein', count: 4 },
      { nodeKind: 'clay_bank', count: 6 },
      { nodeKind: 'stone_boulder', count: 4 },
    ]),
    resources: Object.freeze(['copper_vein', 'tin_vein', 'quartz_cluster', 'magnetite_vein', 'clay_bank', 'stone_boulder']),
    fishPool: Object.freeze(['black_sea_bream', 'rockfish', 'kingfish', 'quartz_nautilus']),
    landmarkKind: 'quarry_foundry',
    accentHex: 0xe2d8c5,
  }),

  coral_port: Object.freeze({
    id: 'coral_port',
    nameZh: '珊瑚香料港',
    nameEn: 'Coral Spice Port',
    ring: 'middle',
    terrainProfile: 'coral_atoll',
    maxHeight: 7.4,
    palette: Object.freeze({
      seabed: 0x207285,
      shallow: 0x67dfd4,
      sand: 0xf4e3be,
      grass: 0x70b860,
      cliff: 0xdc937c,
      peak: 0xf0ab8d,
    }),
    guaranteedNodes: Object.freeze([
      { nodeKind: 'coral_spice_bush', count: 8 },
      { nodeKind: 'coconut_palm', count: 6 },
      { nodeKind: 'seashell_bed', count: 6 },
    ]),
    resources: Object.freeze(['coral_spice_bush', 'coconut_palm', 'seashell_bed']),
    fishPool: Object.freeze(['pearl_butterflyfish', 'star_snapper', 'red_sea_bream', 'giant_manta']),
    landmarkKind: 'spice_bazaar',
    accentHex: 0xf08c78,
  }),

  volcano_isle: Object.freeze({
    id: 'volcano_isle',
    nameZh: '火山热泉岛',
    nameEn: 'Volcano Hotspring Isle',
    ring: 'middle',
    terrainProfile: 'caldera_ridge',
    maxHeight: 13.0,
    palette: Object.freeze({
      seabed: 0x24495c,
      shallow: 0x579ea1,
      sand: 0x5a5659,
      grass: 0x6b7d48,
      cliff: 0x4b4447,
      peak: 0x8f4e39,
    }),
    guaranteedNodes: Object.freeze([
      { nodeKind: 'volcano_obsidian', count: 8 },
      { nodeKind: 'clay_bank', count: 6 },
      { nodeKind: 'copper_vein', count: 5 },
    ]),
    resources: Object.freeze(['volcano_obsidian', 'clay_bank', 'copper_vein', 'magnetite_vein']),
    fishPool: Object.freeze(['yellowfin_tuna', 'scorpionfish', 'cutlassfish', 'kingfish']),
    landmarkKind: 'volcano_kiln',
    accentHex: 0xd9663b,
  }),

  aurora_isle: Object.freeze({
    id: 'aurora_isle',
    nameZh: '极光冰岛',
    nameEn: 'Aurora Glacier Isle',
    ring: 'middle',
    terrainProfile: 'glacier_shelf',
    maxHeight: 10.8,
    palette: Object.freeze({
      seabed: 0x1d4b6b,
      shallow: 0x6bbcd1,
      sand: 0xcfe2eb,
      grass: 0x8ab8b0,
      cliff: 0xb6d6e6,
      peak: 0xeef8fc,
    }),
    guaranteedNodes: Object.freeze([
      { nodeKind: 'aurora_crystal', count: 9 },
      { nodeKind: 'hardwood_tree', count: 5 },
      { nodeKind: 'quartz_cluster', count: 5 },
    ]),
    resources: Object.freeze(['aurora_crystal', 'hardwood_tree', 'quartz_cluster']),
    fishPool: Object.freeze(['frost_sea_angel', 'imperial_king_crab', 'yellowfin_tuna', 'starlight_jellyfish']),
    landmarkKind: 'aurora_observatory',
    accentHex: 0x8ce2f0,
  }),

  coconut_sandbar: Object.freeze({
    id: 'coconut_sandbar',
    nameZh: '椰林沙洲',
    nameEn: 'Coconut Sandbar',
    ring: 'outer',
    terrainProfile: 'low_sandbar',
    maxHeight: 2.6,
    palette: Object.freeze({
      seabed: 0x266c82,
      shallow: 0x73dad0,
      sand: 0xf2dfb0,
      grass: 0x7fb559,
      cliff: 0xc9b894,
      peak: 0x8ec263,
    }),
    guaranteedNodes: Object.freeze([
      { nodeKind: 'coconut_palm', count: 5 },
      { nodeKind: 'seashell_bed', count: 4 },
      { nodeKind: 'hemp_patch', count: 2 },
      { nodeKind: 'driftwood_pile', count: 2 },
    ]),
    resources: Object.freeze(['coconut_palm', 'seashell_bed', 'hemp_patch', 'driftwood_pile']),
    fishPool: Object.freeze(['mackerel', 'red_sea_bream', 'pearl_butterflyfish', 'driftwood_seahorse']),
    landmarkKind: null,
    accentHex: 0xf0d693,
  }),

  mossy_reef_cluster: Object.freeze({
    id: 'mossy_reef_cluster',
    nameZh: '苔藓礁丛',
    nameEn: 'Mossy Reef Cluster',
    ring: 'outer',
    terrainProfile: 'reef_stacks',
    maxHeight: 4.5,
    palette: Object.freeze({
      seabed: 0x225a6e,
      shallow: 0x56b8ad,
      sand: 0xc2b99b,
      grass: 0x4f8f5c,
      cliff: 0x6b7570,
      peak: 0x5c9c64,
    }),
    guaranteedNodes: Object.freeze([
      { nodeKind: 'kelp_cluster', count: 5 },
      { nodeKind: 'stone_boulder', count: 4 },
      { nodeKind: 'quartz_cluster', count: 2 },
      { nodeKind: 'seashell_bed', count: 2 },
    ]),
    resources: Object.freeze(['kelp_cluster', 'stone_boulder', 'quartz_cluster', 'seashell_bed']),
    fishPool: Object.freeze(['black_sea_bream', 'rockfish', 'bigfin_reef_squid', 'quartz_nautilus']),
    landmarkKind: null,
    accentHex: 0x5da87a,
  }),

  reef_shoal: Object.freeze({
    id: 'reef_shoal',
    nameZh: '沉船浅滩礁群',
    nameEn: 'Shipwreck Reef Shoal',
    ring: 'outer',
    terrainProfile: 'shoal_ring',
    maxHeight: 2.2,
    palette: Object.freeze({
      seabed: 0x21586c,
      shallow: 0x60bdb5,
      sand: 0xd1c29b,
      grass: 0x588a5b,
      cliff: 0x767a75,
      peak: 0x898c84,
    }),
    guaranteedNodes: Object.freeze([
      { nodeKind: 'salvage_crate', count: 2 },
      { nodeKind: 'driftwood_pile', count: 3 },
      { nodeKind: 'kelp_cluster', count: 3 },
      { nodeKind: 'copper_vein', count: 1 },
    ]),
    resources: Object.freeze(['salvage_crate', 'driftwood_pile', 'kelp_cluster', 'copper_vein']),
    fishPool: Object.freeze(['rockfish', 'bigfin_reef_squid', 'spanish_mackerel', 'driftwood_seahorse']),
    landmarkKind: null,
    accentHex: 0xa68963,
  }),

  sea_wonder: Object.freeze({
    id: 'sea_wonder',
    nameZh: '古海遗迹奇观',
    nameEn: 'Ancient Sea Wonder',
    ring: 'outer',
    terrainProfile: 'wonder_monolith',
    maxHeight: 8.2,
    palette: Object.freeze({
      seabed: 0x1c4b66,
      shallow: 0x62cfc8,
      sand: 0xded9c3,
      grass: 0x5ea37c,
      cliff: 0x91a6a3,
      peak: 0xc2ded8,
    }),
    guaranteedNodes: Object.freeze([
      { nodeKind: 'relic_pillar', count: 3 },
      { nodeKind: 'quartz_cluster', count: 3 },
      { nodeKind: 'seashell_bed', count: 3 },
    ]),
    resources: Object.freeze(['relic_pillar', 'quartz_cluster', 'seashell_bed']),
    fishPool: Object.freeze(['giant_manta', 'ocean_sunfish', 'starlight_jellyfish', 'yellowfin_tuna']),
    landmarkKind: 'ancient_beacon',
    accentHex: 0x7fd6cf,
  }),

  open_sea: Object.freeze({
    id: 'open_sea',
    nameZh: '开阔远海',
    nameEn: 'Open Sea',
    ring: 'outer',
    terrainProfile: 'open_sea',
    maxHeight: -4.4,
    palette: Object.freeze({
      seabed: 0x1d526b,
      shallow: 0x2c6e87,
      sand: 0x417c91,
      grass: 0x417c91,
      cliff: 0x417c91,
      peak: 0x417c91,
    }),
    guaranteedNodes: Object.freeze([]),
    resources: Object.freeze(['driftwood_pile', 'salvage_crate']),
    fishPool: Object.freeze(['yellowfin_tuna', 'seabass', 'yellowtail', 'spanish_mackerel', 'mackerel']),
    landmarkKind: null,
    accentHex: 0x3b86a3,
  }),
});

/**
 * Classifies a uniform roll in [0, 1) according to GDD 4.2 exact outer-chunk weights:
 * 60% open_sea, 25% island, 10% reef, 5% wonder.
 */
export function classifyOuterChunkRoll(roll) {
  if (roll < 0.60) return 'open_sea';
  if (roll < 0.85) return 'island';
  if (roll < 0.95) return 'reef';
  return 'wonder';
}

/**
 * Deterministically picks the outer chunk category and biomeId from `(worldSeed, cx, cz)`.
 */
export function resolveOuterChunkBiome(worldSeed, cx, cz, distanceMeters = 1500) {
  const catRoll = hashChunkFloat(worldSeed, cx, cz, 101);
  const category = classifyOuterChunkRoll(catRoll);
  const subRoll = hashChunkFloat(worldSeed, cx, cz, 202);
  const distanceTier = getDistanceTier(distanceMeters);

  let biomeId = 'open_sea';
  if (category === 'island') {
    // M4 outer random island biomes: coconut_sandbar & mossy_reef_cluster
    biomeId = subRoll < 0.55 ? 'coconut_sandbar' : 'mossy_reef_cluster';
  } else if (category === 'reef') {
    biomeId = subRoll < 0.5 ? 'mossy_reef_cluster' : 'reef_shoal';
  } else if (category === 'wonder') {
    biomeId = 'sea_wonder';
  }

  return {
    category,
    biomeId,
    biome: BIOME_TABLE[biomeId],
    distanceTier,
  };
}

/**
 * Looks up a biome definition cleanly with safe fallback to `open_sea`.
 */
export function getBiomeDef(biomeId) {
  return BIOME_TABLE[biomeId] || BIOME_TABLE.open_sea;
}

/**
 * Looks up a resource node definition cleanly.
 */
export function getResourceNodeDef(nodeKind) {
  return RESOURCE_NODE_DEFS[nodeKind] || RESOURCE_NODE_DEFS.stone_boulder;
}
