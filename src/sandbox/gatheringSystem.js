import { getMaterialSpec, getToolSpec } from './partRegistry.js';

/**
 * YOIsland (YourOwnIsland) v4.0-alpha — M1 Hands-On Gathering System (`src/sandbox/gatheringSystem.js`).
 *
 * Pure, deterministic harvesting logic for world resource nodes:
 *   - Axe (`axe`): wood, pine, hardwood, bamboo
 *   - Pickaxe (`pickaxe`): stone, copper, tin, quartz, magnetite, clay
 *   - Bucket (`bucket`): freshwater springs/wells & seawater (infinite, non-depleting)
 * Depleted nodes record `regrowDay = currentDay + regrowDays` (default +3 game days) so
 * chunk diffs automatically prune and restore seed defaults once regrown (GDD §4.3 & §14 M1).
 */

export const DEFAULT_REGROW_DAYS = 3;

export const RESOURCE_NODE_SPECS = Object.freeze({
  wood: {
    id: 'wood',
    nameZh: '海岸松木',
    requiredTool: 'axe',
    depletable: true,
    regrowDays: 3,
    drops: [{ itemId: 'wood_log', min: 2, max: 3 }],
  },
  tree: {
    id: 'tree',
    nameZh: '林间树木',
    requiredTool: 'axe',
    depletable: true,
    regrowDays: 3,
    drops: [{ itemId: 'wood_log', min: 2, max: 3 }],
  },
  pine_tree: {
    id: 'pine_tree',
    nameZh: '松涛高松',
    requiredTool: 'axe',
    depletable: true,
    regrowDays: 3,
    drops: [
      { itemId: 'wood_log', min: 2, max: 3 },
      { itemId: 'resin', min: 1, max: 1 },
    ],
  },
  hardwood: {
    id: 'hardwood',
    nameZh: '老松硬木',
    requiredTool: 'axe',
    depletable: true,
    regrowDays: 3,
    drops: [
      { itemId: 'hardwood', min: 2, max: 3 },
      { itemId: 'resin', min: 1, max: 1 },
    ],
  },
  hardwood_tree: {
    id: 'hardwood_tree',
    nameZh: '老松硬木',
    requiredTool: 'axe',
    depletable: true,
    regrowDays: 3,
    drops: [
      { itemId: 'hardwood', min: 2, max: 3 },
      { itemId: 'resin', min: 1, max: 1 },
    ],
  },
  resin_pine: {
    id: 'resin_pine',
    nameZh: '琥珀松脂木',
    requiredTool: 'axe',
    depletable: true,
    regrowDays: 3,
    drops: [
      { itemId: 'resin', min: 2, max: 3 },
      { itemId: 'hardwood', min: 1, max: 2 },
    ],
  },
  coconut_palm: {
    id: 'coconut_palm',
    nameZh: '海岛椰子树',
    requiredTool: 'axe',
    depletable: true,
    regrowDays: 3,
    drops: [
      { itemId: 'coconut', min: 2, max: 3 },
      { itemId: 'wood_log', min: 1, max: 2 },
    ],
  },
  driftwood_pile: {
    id: 'driftwood_pile',
    nameZh: '漂流原木带',
    requiredTool: 'axe',
    depletable: true,
    regrowDays: 2,
    drops: [{ itemId: 'wood_log', min: 2, max: 4 }],
  },
  bamboo: {
    id: 'bamboo',
    nameZh: '静水青竹丛',
    requiredTool: 'axe',
    depletable: true,
    regrowDays: 3,
    drops: [{ itemId: 'bamboo', min: 3, max: 4 }],
  },
  bamboo_grove: {
    id: 'bamboo_grove',
    nameZh: '静水青竹丛',
    requiredTool: 'axe',
    depletable: true,
    regrowDays: 3,
    drops: [{ itemId: 'bamboo', min: 3, max: 4 }],
  },
  stone: {
    id: 'stone',
    nameZh: '海岸石块',
    requiredTool: 'pickaxe',
    depletable: true,
    regrowDays: 3,
    drops: [{ itemId: 'stone', min: 3, max: 4 }],
  },
  rock: {
    id: 'rock',
    nameZh: '花岗岩礁',
    requiredTool: 'pickaxe',
    depletable: true,
    regrowDays: 3,
    drops: [{ itemId: 'stone', min: 3, max: 4 }],
  },
  stone_boulder: {
    id: 'stone_boulder',
    nameZh: '海岸巨石',
    requiredTool: 'pickaxe',
    depletable: true,
    regrowDays: 3,
    drops: [{ itemId: 'stone', min: 3, max: 4 }],
  },
  copper: {
    id: 'copper',
    nameZh: '白崖铜矿脉',
    requiredTool: 'pickaxe',
    depletable: true,
    regrowDays: 3,
    drops: [
      { itemId: 'copper_ore', min: 2, max: 3 },
      { itemId: 'stone', min: 1, max: 1 },
    ],
  },
  copper_vein: {
    id: 'copper_vein',
    nameZh: '白崖铜矿脉',
    requiredTool: 'pickaxe',
    depletable: true,
    regrowDays: 3,
    drops: [
      { itemId: 'copper_ore', min: 2, max: 3 },
      { itemId: 'stone', min: 1, max: 1 },
    ],
  },
  copper_ore: {
    id: 'copper_ore',
    nameZh: '白崖铜矿脉',
    requiredTool: 'pickaxe',
    depletable: true,
    regrowDays: 3,
    drops: [
      { itemId: 'copper_ore', min: 2, max: 3 },
      { itemId: 'stone', min: 1, max: 1 },
    ],
  },
  tin: {
    id: 'tin',
    nameZh: '白崖锡矿脉',
    requiredTool: 'pickaxe',
    depletable: true,
    regrowDays: 3,
    drops: [
      { itemId: 'tin_ore', min: 2, max: 3 },
      { itemId: 'stone', min: 1, max: 1 },
    ],
  },
  tin_vein: {
    id: 'tin_vein',
    nameZh: '白崖锡矿脉',
    requiredTool: 'pickaxe',
    depletable: true,
    regrowDays: 3,
    drops: [
      { itemId: 'tin_ore', min: 2, max: 3 },
      { itemId: 'stone', min: 1, max: 1 },
    ],
  },
  tin_ore: {
    id: 'tin_ore',
    nameZh: '白崖锡矿脉',
    requiredTool: 'pickaxe',
    depletable: true,
    regrowDays: 3,
    drops: [
      { itemId: 'tin_ore', min: 2, max: 3 },
      { itemId: 'stone', min: 1, max: 1 },
    ],
  },
  quartz: {
    id: 'quartz',
    nameZh: '石英晶簇',
    requiredTool: 'pickaxe',
    depletable: true,
    regrowDays: 3,
    drops: [{ itemId: 'quartz', min: 2, max: 3 }],
  },
  quartz_cluster: {
    id: 'quartz_cluster',
    nameZh: '石英晶簇',
    requiredTool: 'pickaxe',
    depletable: true,
    regrowDays: 3,
    drops: [{ itemId: 'quartz', min: 2, max: 3 }],
  },
  magnetite: {
    id: 'magnetite',
    nameZh: '黑磁石矿脉',
    requiredTool: 'pickaxe',
    depletable: true,
    regrowDays: 3,
    drops: [
      { itemId: 'magnetite', min: 1, max: 2 },
      { itemId: 'stone', min: 1, max: 1 },
    ],
  },
  magnetite_vein: {
    id: 'magnetite_vein',
    nameZh: '黑磁石矿脉',
    requiredTool: 'pickaxe',
    depletable: true,
    regrowDays: 3,
    drops: [
      { itemId: 'magnetite', min: 1, max: 2 },
      { itemId: 'stone', min: 1, max: 1 },
    ],
  },
  clay: {
    id: 'clay',
    nameZh: '海湾黏土层',
    requiredTool: 'pickaxe',
    depletable: true,
    regrowDays: 3,
    drops: [{ itemId: 'clay', min: 3, max: 4 }],
  },
  clay_deposit: {
    id: 'clay_deposit',
    nameZh: '海湾黏土层',
    requiredTool: 'pickaxe',
    depletable: true,
    regrowDays: 3,
    drops: [{ itemId: 'clay', min: 3, max: 4 }],
  },
  clay_bank: {
    id: 'clay_bank',
    nameZh: '细腻陶土黏土丘',
    requiredTool: 'pickaxe',
    depletable: true,
    regrowDays: 3,
    drops: [{ itemId: 'clay', min: 3, max: 5 }],
  },
  volcano_obsidian: {
    id: 'volcano_obsidian',
    nameZh: '黑曜耐火岩',
    requiredTool: 'pickaxe',
    depletable: true,
    regrowDays: 4,
    drops: [
      { itemId: 'obsidian', min: 1, max: 2 },
      { itemId: 'fire_clay', min: 2, max: 3 },
    ],
  },
  hemp_patch: {
    id: 'hemp_patch',
    nameZh: '野生海风亚麻丛',
    requiredTool: 'hand',
    depletable: true,
    regrowDays: 2,
    drops: [
      { itemId: 'flax_fiber', min: 2, max: 4 },
      { itemId: 'seed_flax', min: 1, max: 1 },
    ],
  },
  honey_log: {
    id: 'honey_log',
    nameZh: '林间花蜜枯木',
    requiredTool: 'hand',
    depletable: true,
    regrowDays: 3,
    drops: [
      { itemId: 'honey', min: 1, max: 2 },
      { itemId: 'wood_log', min: 1, max: 1 },
    ],
  },
  shell_cluster: {
    id: 'shell_cluster',
    nameZh: '潮间彩纹贝滩',
    requiredTool: 'hand',
    depletable: true,
    regrowDays: 2,
    drops: [{ itemId: 'seashell', min: 2, max: 3 }],
  },
  kelp_cluster: {
    id: 'kelp_cluster',
    nameZh: '苔礁海藻丛',
    requiredTool: 'hand',
    depletable: true,
    regrowDays: 2,
    drops: [{ itemId: 'seaweed', min: 2, max: 4 }],
  },
  salvage_crate: {
    id: 'salvage_crate',
    nameZh: '漂流补给木箱',
    requiredTool: 'hand',
    depletable: true,
    regrowDays: 4,
    drops: [
      { itemId: 'wood_log', min: 2, max: 3 },
      { itemId: 'flax_fiber', min: 1, max: 2 },
    ],
  },
  coral_spice_bush: {
    id: 'coral_spice_bush',
    nameZh: '暖海香料灌木',
    requiredTool: 'hand',
    depletable: true,
    regrowDays: 3,
    drops: [
      { itemId: 'spice_herb', min: 2, max: 3 },
      { itemId: 'glow_float', min: 1, max: 1 },
    ],
  },
  aurora_crystal: {
    id: 'aurora_crystal',
    nameZh: '极光冰晶簇',
    requiredTool: 'pickaxe',
    depletable: true,
    regrowDays: 4,
    drops: [{ itemId: 'ice_crystal', min: 2, max: 3 }],
  },
  relic_pillar: {
    id: 'relic_pillar',
    nameZh: '古群岛遗迹碑石',
    requiredTool: 'pickaxe',
    depletable: true,
    regrowDays: 5,
    drops: [
      { itemId: 'quartz', min: 2, max: 4 },
      { itemId: 'pearl_shell', min: 1, max: 2 },
    ],
  },
  freshwater: {
    id: 'freshwater',
    nameZh: '山间甜泉',
    requiredTool: 'bucket',
    depletable: false,
    regrowDays: 0,
    waterType: 'freshwater',
    drops: [{ itemId: 'water_fresh', min: 1, max: 1 }],
  },
  freshwater_spring: {
    id: 'freshwater_spring',
    nameZh: '山间甜泉',
    requiredTool: 'bucket',
    depletable: false,
    regrowDays: 0,
    waterType: 'freshwater',
    drops: [{ itemId: 'water_fresh', min: 1, max: 1 }],
  },
  spring: {
    id: 'spring',
    nameZh: '山间甜泉',
    requiredTool: 'bucket',
    depletable: false,
    regrowDays: 0,
    waterType: 'freshwater',
    drops: [{ itemId: 'water_fresh', min: 1, max: 1 }],
  },
  seawater: {
    id: 'seawater',
    nameZh: '碧蓝海水',
    requiredTool: 'bucket',
    depletable: false,
    regrowDays: 0,
    waterType: 'seawater',
    drops: [{ itemId: 'water_sea', min: 1, max: 1 }],
  },
  ocean: {
    id: 'ocean',
    nameZh: '碧蓝海水',
    requiredTool: 'bucket',
    depletable: false,
    regrowDays: 0,
    waterType: 'seawater',
    drops: [{ itemId: 'water_sea', min: 1, max: 1 }],
  },
});

export function getResourceSpec(resourceType) {
  return RESOURCE_NODE_SPECS[resourceType] || null;
}

export function validateToolForResource(toolId, resourceType) {
  const spec = getResourceSpec(resourceType);
  if (!spec) {
    return { ok: false, reason: 'unknown_resource', requiredTool: null };
  }
  // Hand-forageable resources (`hemp_patch`, `honey_log`, `shell_cluster`, etc.) can be picked up with ANY held tool or bare hands!
  if (spec.requiredTool === 'hand') {
    const tool = getToolSpec(toolId) || { id: 'hand', nameZh: '徒手采摘' };
    return { ok: true, tool, spec, requiredTool: 'hand' };
  }
  const tool = getToolSpec(toolId);
  if (!tool) {
    return { ok: false, reason: 'unknown_tool', requiredTool: spec.requiredTool };
  }
  if (tool.id !== spec.requiredTool) {
    return {
      ok: false,
      reason: 'wrong_tool',
      toolId: tool.id,
      requiredTool: spec.requiredTool,
      requiredToolNameZh: getToolSpec(spec.requiredTool)?.nameZh || spec.requiredTool,
    };
  }
  return { ok: true, tool, spec, requiredTool: spec.requiredTool };
}

export function isNodeAvailable(node, currentDay = 1) {
  if (!node) return false;
  if (!node.depleted) return true;
  if (Number.isFinite(node.regrowDay) && currentDay >= node.regrowDay) {
    return true;
  }
  return false;
}

/**
 * Pure hands-on harvest evaluation for a single resource node.
 */
export function harvestResourceNode(
  node,
  { toolId, currentDay = 1, regrowDays = null, rng = null, deterministic = false } = {}
) {
  if (!node || typeof node !== 'object') {
    return { ok: false, reason: 'invalid_node', drops: [] };
  }

  const resourceType = node.nodeKind || node.resourceType || node.type || node.kind;
  const spec = getResourceSpec(resourceType);
  if (!spec) {
    return { ok: false, reason: 'unknown_resource', resourceType, drops: [] };
  }

  if (!isNodeAvailable(node, currentDay)) {
    return {
      ok: false,
      reason: 'node_depleted',
      regrowDay: node.regrowDay,
      daysRemaining: Math.max(0, node.regrowDay - currentDay),
      drops: [],
    };
  }

  const check = validateToolForResource(toolId, resourceType);
  if (!check.ok) {
    return { ...check, drops: [] };
  }

  const randFn = typeof rng === 'function' ? rng : deterministic ? () => 0 : Math.random;
  const drops = spec.drops.map((d) => {
    const span = Math.max(0, d.max - d.min);
    const count = d.min + Math.floor(randFn() * (span + 1));
    const mat = getMaterialSpec(d.itemId);
    return {
      itemId: d.itemId,
      count,
      nameZh: mat?.nameZh || d.itemId,
    };
  });

  const effectiveRegrowDays = spec.depletable
    ? Math.max(1, Math.trunc(regrowDays ?? node.regrowDays ?? spec.regrowDays ?? DEFAULT_REGROW_DAYS))
    : 0;
  const regrowDay = spec.depletable ? currentDay + effectiveRegrowDays : null;

  const nextNodeState = spec.depletable
    ? {
        ...node,
        depleted: true,
        harvestedDay: currentDay,
        regrowDay,
      }
    : { ...node, depleted: false, regrowDay: null };

  return {
    ok: true,
    nodeId: node.id ?? null,
    resourceType,
    toolId,
    drops,
    waterType: spec.waterType || null,
    depleted: spec.depletable,
    regrowDay,
    nextNodeState,
  };
}

/**
 * Stateful tracker for harvested resource nodes across chunks, with automatic regrowth pruning
 * when `currentDay >= regrowDay` so chunk diffs stay lean (GDD §4.3).
 */
export function createGatheringTracker() {
  /** @type {Map<string, Map<string, { harvestedDay: number, regrowDay: number, resourceType: string }>>} */
  const chunkHarvests = new Map();

  function getEntry(chunkKey, nodeId) {
    return chunkHarvests.get(chunkKey)?.get(nodeId) || null;
  }

  function isDepleted(chunkKey, nodeId, currentDay = 1) {
    const entry = getEntry(chunkKey, nodeId);
    if (!entry) return false;
    if (currentDay >= entry.regrowDay) {
      chunkHarvests.get(chunkKey)?.delete(nodeId);
      if (chunkHarvests.get(chunkKey)?.size === 0) {
        chunkHarvests.delete(chunkKey);
      }
      return false;
    }
    return true;
  }

  function harvest(chunkKey, node, options = {}) {
    const currentDay = options.currentDay ?? 1;
    const nodeId = node?.id;
    const existing = nodeId != null ? getEntry(chunkKey, nodeId) : null;
    const mergedNode = existing
      ? { ...node, depleted: true, harvestedDay: existing.harvestedDay, regrowDay: existing.regrowDay }
      : { ...node, depleted: Boolean(node?.depleted) };

    const result = harvestResourceNode(mergedNode, options);
    if (result.ok && result.depleted && nodeId != null) {
      let map = chunkHarvests.get(chunkKey);
      if (!map) {
        map = new Map();
        chunkHarvests.set(chunkKey, map);
      }
      map.set(nodeId, {
        harvestedDay: currentDay,
        regrowDay: result.regrowDay,
        resourceType: result.resourceType,
      });
    }
    return result;
  }

  function pruneRegrown(currentDay = 1) {
    let regrownCount = 0;
    for (const [chunkKey, map] of chunkHarvests.entries()) {
      for (const [nodeId, entry] of map.entries()) {
        if (currentDay >= entry.regrowDay) {
          map.delete(nodeId);
          regrownCount += 1;
        }
      }
      if (map.size === 0) {
        chunkHarvests.delete(chunkKey);
      }
    }
    return regrownCount;
  }

  function exportChunkHarvests(chunkKey) {
    const map = chunkHarvests.get(chunkKey);
    if (!map) return [];
    return Array.from(map.entries()).map(([nodeId, entry]) => ({ nodeId, ...entry }));
  }

  function importChunkHarvests(chunkKey, entries = [], currentDay = 1) {
    chunkHarvests.delete(chunkKey);
    if (!Array.isArray(entries) || entries.length === 0) return 0;
    const map = new Map();
    for (const e of entries) {
      if (!e || e.nodeId == null) continue;
      if (Number.isFinite(e.regrowDay) && currentDay >= e.regrowDay) continue;
      map.set(e.nodeId, {
        harvestedDay: e.harvestedDay ?? 1,
        regrowDay: e.regrowDay,
        resourceType: e.resourceType || 'wood',
      });
    }
    if (map.size > 0) chunkHarvests.set(chunkKey, map);
    return map.size;
  }

  return {
    getEntry,
    isDepleted,
    harvest,
    pruneRegrown,
    exportChunkHarvests,
    importChunkHarvests,
  };
}
