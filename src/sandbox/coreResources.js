import * as THREE from 'three';
import { bakeVertexContactAO, getSharedGhibliTexture } from '../core/bakeVertexAO.js';

/**
 * YOIsland (YourOwnIsland) v4.0-beta — Native Starter-Island Gatherable Resource Nodes
 * (`src/sandbox/coreResources.js`).
 *
 * Populates Stillwater Bay (`3×3` core island skipped by `ChunkManager`) with renewable
 * hands-on gathering nodes aligned 1:1 with `gatheringSystem.js`:
 *   - 海岸松木 (`wood`)        -> `wood_log` (`1 伐木斧`)
 *   - 静水青竹丛 (`bamboo_grove`) -> `bamboo` (`1 伐木斧`)
 *   - 海岸石块 (`stone_boulder`) -> `stone` (`2 采矿镐`)
 *   - 野生海风亚麻丛 (`hemp_patch`) -> `flax_fiber` + `crop_flax` (徒手 / 任意工具可采)
 *
 * Renders in 4 `THREE.InstancedMesh` draw calls inside `coreWorldGroup` (auto-rebased by
 * `FloatingOrigin`), persists depleted `regrowDay` (+3 days) into chunk diff `0,0`, and
 * regrows automatically on `advanceDay(day)`.
 */

export const CORE_RESOURCE_CHUNK_KEY = '0,0';

/**
 * Curated scenic open-clearing & shoreline coordinates across Stillwater Bay (clear of cottages,
 * central promenade, docks & main roads). Y is sampled live from `getElevation(x, z)`.
 */
const CORE_NODE_LAYOUT = Object.freeze([
  // 1. Coastal Pine Trees (`wood` -> wood_log) — west clearing, north ridge, east grove
  { id: 'core_wood_01', nodeKind: 'wood', nameZh: '海岸松木', tool: 'axe', regrowDays: 3, x: -24.5, z: -20.5, scale: 1.05, drops: [{ itemId: 'wood_log', nameZh: '原木', count: 3 }] },
  { id: 'core_wood_02', nodeKind: 'wood', nameZh: '海岸松木', tool: 'axe', regrowDays: 3, x: -28.0, z: -25.0, scale: 1.12, drops: [{ itemId: 'wood_log', nameZh: '原木', count: 3 }] },
  { id: 'core_wood_03', nodeKind: 'wood', nameZh: '海岸松木', tool: 'axe', regrowDays: 3, x: -22.0, z: -31.5, scale: 0.96, drops: [{ itemId: 'wood_log', nameZh: '原木', count: 2 }] },
  { id: 'core_wood_04', nodeKind: 'wood', nameZh: '海岸松木', tool: 'axe', regrowDays: 3, x: -16.5, z: -33.5, scale: 1.08, drops: [{ itemId: 'wood_log', nameZh: '原木', count: 3 }] },
  { id: 'core_wood_05', nodeKind: 'wood', nameZh: '海岸松木', tool: 'axe', regrowDays: 3, x: -32.5, z: -38.0, scale: 1.15, drops: [{ itemId: 'wood_log', nameZh: '原木', count: 3 }] },
  { id: 'core_wood_06', nodeKind: 'wood', nameZh: '海岸松木', tool: 'axe', regrowDays: 3, x: -40.0, z: -32.0, scale: 1.05, drops: [{ itemId: 'wood_log', nameZh: '原木', count: 3 }] },
  { id: 'core_wood_07', nodeKind: 'wood', nameZh: '海岸松木', tool: 'axe', regrowDays: 3, x: 25.5, z: -24.5, scale: 1.04, drops: [{ itemId: 'wood_log', nameZh: '原木', count: 3 }] },
  { id: 'core_wood_08', nodeKind: 'wood', nameZh: '海岸松木', tool: 'axe', regrowDays: 3, x: 31.0, z: -29.0, scale: 1.12, drops: [{ itemId: 'wood_log', nameZh: '原木', count: 3 }] },
  { id: 'core_wood_09', nodeKind: 'wood', nameZh: '海岸松木', tool: 'axe', regrowDays: 3, x: 22.0, z: -35.0, scale: 1.0, drops: [{ itemId: 'wood_log', nameZh: '原木', count: 2 }] },
  { id: 'core_wood_10', nodeKind: 'wood', nameZh: '海岸松木', tool: 'axe', regrowDays: 3, x: 35.0, z: -42.0, scale: 1.16, drops: [{ itemId: 'wood_log', nameZh: '原木', count: 3 }] },
  { id: 'core_wood_11', nodeKind: 'wood', nameZh: '海岸松木', tool: 'axe', regrowDays: 3, x: -8.0, z: -42.5, scale: 1.08, drops: [{ itemId: 'wood_log', nameZh: '原木', count: 3 }] },
  { id: 'core_wood_12', nodeKind: 'wood', nameZh: '海岸松木', tool: 'axe', regrowDays: 3, x: 10.5, z: -41.0, scale: 1.02, drops: [{ itemId: 'wood_log', nameZh: '原木', count: 3 }] },

  // 2. Lush Bamboo Groves (`bamboo_grove` -> bamboo) — near stream slopes & village flanks
  { id: 'core_bamboo_01', nodeKind: 'bamboo_grove', nameZh: '静水青竹丛', tool: 'axe', regrowDays: 3, x: -17.5, z: -17.8, scale: 1.0, drops: [{ itemId: 'bamboo', nameZh: '青竹', count: 4 }] },
  { id: 'core_bamboo_02', nodeKind: 'bamboo_grove', nameZh: '静水青竹丛', tool: 'axe', regrowDays: 3, x: -20.8, z: -22.2, scale: 1.08, drops: [{ itemId: 'bamboo', nameZh: '青竹', count: 4 }] },
  { id: 'core_bamboo_03', nodeKind: 'bamboo_grove', nameZh: '静水青竹丛', tool: 'axe', regrowDays: 3, x: -13.2, z: -28.0, scale: 0.96, drops: [{ itemId: 'bamboo', nameZh: '青竹', count: 3 }] },
  { id: 'core_bamboo_04', nodeKind: 'bamboo_grove', nameZh: '静水青竹丛', tool: 'axe', regrowDays: 3, x: -18.5, z: -27.2, scale: 1.04, drops: [{ itemId: 'bamboo', nameZh: '青竹', count: 4 }] },
  { id: 'core_bamboo_05', nodeKind: 'bamboo_grove', nameZh: '静水青竹丛', tool: 'axe', regrowDays: 3, x: 16.5, z: -22.5, scale: 1.02, drops: [{ itemId: 'bamboo', nameZh: '青竹', count: 4 }] },
  { id: 'core_bamboo_06', nodeKind: 'bamboo_grove', nameZh: '静水青竹丛', tool: 'axe', regrowDays: 3, x: 18.8, z: -26.5, scale: 1.1, drops: [{ itemId: 'bamboo', nameZh: '青竹', count: 4 }] },
  { id: 'core_bamboo_07', nodeKind: 'bamboo_grove', nameZh: '静水青竹丛', tool: 'axe', regrowDays: 3, x: 11.5, z: -32.0, scale: 0.98, drops: [{ itemId: 'bamboo', nameZh: '青竹', count: 3 }] },
  { id: 'core_bamboo_08', nodeKind: 'bamboo_grove', nameZh: '静水青竹丛', tool: 'axe', regrowDays: 3, x: -27.5, z: -33.0, scale: 1.05, drops: [{ itemId: 'bamboo', nameZh: '青竹', count: 4 }] },
  { id: 'core_bamboo_09', nodeKind: 'bamboo_grove', nameZh: '静水青竹丛', tool: 'axe', regrowDays: 3, x: -34.0, z: -25.5, scale: 1.0, drops: [{ itemId: 'bamboo', nameZh: '青竹', count: 4 }] },
  { id: 'core_bamboo_10', nodeKind: 'bamboo_grove', nameZh: '静水青竹丛', tool: 'axe', regrowDays: 3, x: 27.0, z: -33.0, scale: 1.06, drops: [{ itemId: 'bamboo', nameZh: '青竹', count: 4 }] },

  // 3. Coastal Stone Boulders (`stone_boulder` -> stone) — rocky cove edges & headland foot
  { id: 'core_stone_01', nodeKind: 'stone_boulder', nameZh: '海岸石块', tool: 'pickaxe', regrowDays: 3, x: -15.5, z: -15.8, scale: 0.95, drops: [{ itemId: 'stone', nameZh: '石块', count: 3 }] },
  { id: 'core_stone_02', nodeKind: 'stone_boulder', nameZh: '海岸石块', tool: 'pickaxe', regrowDays: 3, x: -23.0, z: -15.6, scale: 1.08, drops: [{ itemId: 'stone', nameZh: '石块', count: 4 }] },
  { id: 'core_stone_03', nodeKind: 'stone_boulder', nameZh: '海岸石块', tool: 'pickaxe', regrowDays: 3, x: 17.5, z: -14.2, scale: 0.96, drops: [{ itemId: 'stone', nameZh: '石块', count: 3 }] },
  { id: 'core_stone_04', nodeKind: 'stone_boulder', nameZh: '海岸石块', tool: 'pickaxe', regrowDays: 3, x: 25.0, z: -18.5, scale: 1.1, drops: [{ itemId: 'stone', nameZh: '石块', count: 4 }] },
  { id: 'core_stone_05', nodeKind: 'stone_boulder', nameZh: '海岸石块', tool: 'pickaxe', regrowDays: 3, x: 28.5, z: -21.5, scale: 1.04, drops: [{ itemId: 'stone', nameZh: '石块', count: 4 }] },
  { id: 'core_stone_06', nodeKind: 'stone_boulder', nameZh: '海岸石块', tool: 'pickaxe', regrowDays: 3, x: -10.5, z: -34.5, scale: 1.0, drops: [{ itemId: 'stone', nameZh: '石块', count: 3 }] },
  { id: 'core_stone_07', nodeKind: 'stone_boulder', nameZh: '海岸石块', tool: 'pickaxe', regrowDays: 3, x: 15.0, z: -36.5, scale: 1.05, drops: [{ itemId: 'stone', nameZh: '石块', count: 4 }] },
  { id: 'core_stone_08', nodeKind: 'stone_boulder', nameZh: '海岸石块', tool: 'pickaxe', regrowDays: 3, x: -30.5, z: -19.5, scale: 1.02, drops: [{ itemId: 'stone', nameZh: '石块', count: 4 }] },

  // 4. Wild Sea-Breeze Flax Patches (`hemp_patch` -> flax_fiber + seed_flax) — sunlit meadows
  { id: 'core_flax_01', nodeKind: 'hemp_patch', nameZh: '野生海风亚麻丛', tool: 'hand', regrowDays: 2, x: -12.8, z: -19.2, scale: 1.0, drops: [{ itemId: 'flax_fiber', nameZh: '亚麻纤维', count: 3 }, { itemId: 'seed_flax', nameZh: '海风亚麻种子', count: 1 }] },
  { id: 'core_flax_02', nodeKind: 'hemp_patch', nameZh: '野生海风亚麻丛', tool: 'hand', regrowDays: 2, x: -15.2, z: -23.5, scale: 1.06, drops: [{ itemId: 'flax_fiber', nameZh: '亚麻纤维', count: 3 }, { itemId: 'seed_flax', nameZh: '海风亚麻种子', count: 1 }] },
  { id: 'core_flax_03', nodeKind: 'hemp_patch', nameZh: '野生海风亚麻丛', tool: 'hand', regrowDays: 2, x: -8.5, z: -26.5, scale: 0.96, drops: [{ itemId: 'flax_fiber', nameZh: '亚麻纤维', count: 3 }, { itemId: 'seed_flax', nameZh: '海风亚麻种子', count: 1 }] },
  { id: 'core_flax_04', nodeKind: 'hemp_patch', nameZh: '野生海风亚麻丛', tool: 'hand', regrowDays: 2, x: 12.2, z: -21.8, scale: 1.02, drops: [{ itemId: 'flax_fiber', nameZh: '亚麻纤维', count: 3 }, { itemId: 'seed_flax', nameZh: '海风亚麻种子', count: 1 }] },
  { id: 'core_flax_05', nodeKind: 'hemp_patch', nameZh: '野生海风亚麻丛', tool: 'hand', regrowDays: 2, x: 15.2, z: -26.0, scale: 1.05, drops: [{ itemId: 'flax_fiber', nameZh: '亚麻纤维', count: 3 }, { itemId: 'seed_flax', nameZh: '海风亚麻种子', count: 1 }] },
  { id: 'core_flax_06', nodeKind: 'hemp_patch', nameZh: '野生海风亚麻丛', tool: 'hand', regrowDays: 2, x: -24.5, z: -28.0, scale: 1.0, drops: [{ itemId: 'flax_fiber', nameZh: '亚麻纤维', count: 4 }, { itemId: 'seed_flax', nameZh: '海风亚麻种子', count: 1 }] },
  { id: 'core_flax_07', nodeKind: 'hemp_patch', nameZh: '野生海风亚麻丛', tool: 'hand', regrowDays: 2, x: 20.5, z: -29.5, scale: 1.04, drops: [{ itemId: 'flax_fiber', nameZh: '亚麻纤维', count: 4 }, { itemId: 'seed_flax', nameZh: '海风亚麻种子', count: 1 }] },
  { id: 'core_flax_08', nodeKind: 'hemp_patch', nameZh: '野生海风亚麻丛', tool: 'hand', regrowDays: 2, x: 4.5, z: -33.0, scale: 0.98, drops: [{ itemId: 'flax_fiber', nameZh: '亚麻纤维', count: 3 }, { itemId: 'seed_flax', nameZh: '海风亚麻种子', count: 1 }] },
]);

function createBambooClusterGeometry() {
  // Stylized 3-culm bamboo cluster merged into a single BufferGeometry
  const positions = [];
  const normals = [];
  const indices = [];
  let vOff = 0;
  const culms = [
    { ox: -0.14, oz: -0.06, h: 2.35, r: 0.065, lean: 0.07 },
    { ox: 0.12, oz: 0.08, h: 2.75, r: 0.072, lean: -0.06 },
    { ox: 0.02, oz: -0.14, h: 1.95, r: 0.058, lean: 0.05 },
  ];
  for (const c of culms) {
    const g = new THREE.CylinderGeometry(c.r * 0.85, c.r, c.h, 6);
    g.rotateZ(c.lean);
    g.translate(c.ox, c.h * 0.5, c.oz);
    const p = g.attributes.position;
    const n = g.attributes.normal;
    for (let i = 0; i < p.count; i++) {
      positions.push(p.getX(i), p.getY(i), p.getZ(i));
      normals.push(n.getX(i), n.getY(i), n.getZ(i));
    }
    const idx = g.index;
    for (let i = 0; i < idx.count; i++) {
      indices.push(idx.getX(i) + vOff);
    }
    vOff += p.count;
    g.dispose();
  }
  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  merged.setIndex(indices);
  return merged;
}

function createDriftwoodLogPileGeometry() {
  // Cozy 3-log stacked coastal timber pile (blends organically with Stillwater Bay's Blender Ghibli trees!)
  const positions = [];
  const normals = [];
  const indices = [];
  let vOff = 0;
  const logs = [
    { ox: 0, oy: 0.16, oz: -0.17, len: 1.48, r: 0.16, rotY: 0.08 },
    { ox: 0.04, oy: 0.16, oz: 0.17, len: 1.42, r: 0.15, rotY: -0.06 },
    { ox: -0.02, oy: 0.40, oz: 0.0, len: 1.36, r: 0.145, rotY: 0.03 },
  ];
  for (const lg of logs) {
    const g = new THREE.CylinderGeometry(lg.r * 0.92, lg.r, lg.len, 8);
    g.rotateZ(Math.PI / 2);
    g.rotateY(lg.rotY);
    g.translate(lg.ox, lg.oy, lg.oz);
    const p = g.attributes.position;
    const n = g.attributes.normal;
    for (let i = 0; i < p.count; i++) {
      positions.push(p.getX(i), p.getY(i), p.getZ(i));
      normals.push(n.getX(i), n.getY(i), n.getZ(i));
    }
    const idx = g.index;
    for (let i = 0; i < idx.count; i++) {
      indices.push(idx.getX(i) + vOff);
    }
    vOff += p.count;
    g.dispose();
  }
  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  merged.setIndex(indices);
  return merged;
}

function createCoreNodeGeometries() {
  const wood = bakeVertexContactAO(createDriftwoodLogPileGeometry(), { bottomShade: 0.62, topLift: 1.06 });

  const bamboo_grove = bakeVertexContactAO(createBambooClusterGeometry(), { bottomShade: 0.68, topLift: 1.08 });

  const stone_boulder = new THREE.DodecahedronGeometry(0.62, 1);
  stone_boulder.scale(1.18, 0.72, 1.05);
  stone_boulder.translate(0, 0.34, 0);
  bakeVertexContactAO(stone_boulder, { bottomShade: 0.64, topLift: 1.06 });

  const hemp_patch = new THREE.DodecahedronGeometry(0.42, 1);
  hemp_patch.scale(1.22, 0.85, 1.22);
  hemp_patch.translate(0, 0.30, 0);
  bakeVertexContactAO(hemp_patch, { bottomShade: 0.68, topLift: 1.08 });

  return { wood, bamboo_grove, stone_boulder, hemp_patch };
}

const KIND_COLORS = Object.freeze({
  wood: 0xc49c74,
  bamboo_grove: 0x62a84b,
  stone_boulder: 0xc2c8cc,
  hemp_patch: 0xb7cc6b,
});

/**
 * Creates the native Stillwater Bay renewable resource manager & 4-draw-call InstancedMesh visuals.
 */
export function createCoreResources({
  parent = null,
  getElevation = () => 1.14,
  currentDay = 1,
} = {}) {
  let day = Math.max(1, Number(currentDay) || 1);
  /** @type {Map<string, { harvestedDay: number, regrowDay: number, nodeKind: string }>} */
  const harvestedMap = new Map();

  // Ground each node onto live Stillwater Bay elevation (skip only if submerged)
  const nodes = [];
  const nodesById = new Map();
  for (const spec of CORE_NODE_LAYOUT) {
    const y = Number(getElevation(spec.x, spec.z));
    if (!Number.isFinite(y) || y < 0.18) continue;
    const node = {
      ...spec,
      y,
      chunkKey: CORE_RESOURCE_CHUNK_KEY,
      isCoreResource: true,
    };
    nodes.push(node);
    nodesById.set(node.id, node);
  }

  const root = new THREE.Group();
  root.name = 'Stillwater_CoreGatherableResources';

  const geometries = createCoreNodeGeometries();
  const materials = {};
  const meshes = new Map();
  const nodeVisualRef = new Map();
  const dummy = new THREE.Object3D();

  const byKind = new Map();
  for (const n of nodes) {
    if (!byKind.has(n.nodeKind)) byKind.set(n.nodeKind, []);
    byKind.get(n.nodeKind).push(n);
  }

  const barkTex = getSharedGhibliTexture('tex_bark_warm.jpg', { repeatX: 1.5, repeatY: 1.5 });
  const rockTex = getSharedGhibliTexture('tex_cliff_rock_soft.jpg', { repeatX: 1.5, repeatY: 1.5 });

  for (const [kind, list] of byKind.entries()) {
    const tex = kind === 'wood' ? barkTex : kind === 'stone_boulder' ? rockTex : null;
    const mat = new THREE.MeshStandardMaterial({
      color: KIND_COLORS[kind] ?? 0x7cb356,
      map: tex,
      vertexColors: true,
      roughness: kind === 'stone_boulder' ? 0.86 : 0.78,
      metalness: 0.04,
    });
    materials[kind] = mat;
    const inst = new THREE.InstancedMesh(geometries[kind], mat, Math.max(1, list.length));
    inst.name = `CoreRes_${kind}`;
    inst.castShadow = true;
    inst.receiveShadow = true;

    for (let i = 0; i < list.length; i++) {
      const n = list[i];
      const rotY = ((i * 1.6180339) % 1) * Math.PI * 2;
      dummy.position.set(n.x, n.y - 0.04, n.z);
      dummy.rotation.set(0, rotY, 0);
      dummy.scale.setScalar(n.scale || 1);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
      nodeVisualRef.set(n.id, { mesh: inst, index: i, node: n, rotY });
    }
    inst.instanceMatrix.needsUpdate = true;
    meshes.set(kind, inst);
    root.add(inst);
  }

  if (parent && typeof parent.add === 'function') {
    parent.add(root);
  }

  function syncNodeVisual(nodeId, visible) {
    const ref = nodeVisualRef.get(nodeId);
    if (!ref) return;
    const { mesh, index, node, rotY } = ref;
    dummy.position.set(node.x, visible ? node.y - 0.04 : -200, node.z);
    dummy.rotation.set(0, rotY, 0);
    dummy.scale.setScalar(visible ? node.scale || 1 : 0.0001);
    dummy.updateMatrix();
    mesh.setMatrixAt(index, dummy.matrix);
    mesh.instanceMatrix.needsUpdate = true;
  }

  function isDepleted(nodeId, checkDay = day) {
    const rec = harvestedMap.get(nodeId);
    return Boolean(rec && Number.isFinite(rec.regrowDay) && checkDay < rec.regrowDay);
  }

  function getNearbyResources(wx, wz, radius = 6, checkDay = day) {
    const r = Math.max(0, Number(radius) || 0);
    const r2 = r * r;
    const out = [];
    for (const node of nodes) {
      if (isDepleted(node.id, checkDay)) continue;
      const dx = node.x - wx;
      const dz = node.z - wz;
      const d2 = dx * dx + dz * dz;
      if (d2 <= r2) {
        out.push({
          ...node,
          distance: Math.round(Math.sqrt(d2) * 1000) / 1000,
          regrowDay: null,
        });
      }
    }
    out.sort((a, b) => a.distance - b.distance);
    return out;
  }

  function harvestResourceNode(nodeId, checkDay = day) {
    const node = nodesById.get(nodeId);
    if (!node) return { ok: false, reason: 'node_not_found', nodeId };
    if (isDepleted(nodeId, checkDay)) {
      const rec = harvestedMap.get(nodeId);
      return { ok: false, reason: 'already_harvested', nodeId, regrowDay: rec.regrowDay };
    }
    const regrowDay = checkDay + (node.regrowDays || 3);
    harvestedMap.set(nodeId, {
      harvestedDay: checkDay,
      regrowDay,
      nodeKind: node.nodeKind,
    });
    syncNodeVisual(nodeId, false);
    return {
      ok: true,
      chunkKey: CORE_RESOURCE_CHUNK_KEY,
      nodeId,
      nodeKind: node.nodeKind,
      nameZh: node.nameZh,
      tool: node.tool,
      drops: node.drops.map((d) => ({ ...d })),
      harvestedDay: checkDay,
      regrowDay,
    };
  }

  function advanceDay(newDay) {
    day = Math.max(1, Number(newDay) || day);
    let regrownCount = 0;
    for (const [nodeId, rec] of [...harvestedMap.entries()]) {
      if (!Number.isFinite(rec?.regrowDay) || day >= rec.regrowDay) {
        harvestedMap.delete(nodeId);
        syncNodeVisual(nodeId, true);
        regrownCount += 1;
      }
    }
    return { day, regrownCount };
  }

  function hydrateHarvestedMap(rawObj = {}, checkDay = day) {
    day = Math.max(1, Number(checkDay) || day);
    harvestedMap.clear();
    for (const n of nodes) syncNodeVisual(n.id, true);
    for (const [nodeId, rec] of Object.entries(rawObj || {})) {
      if (!nodesById.has(nodeId)) continue;
      if (Number.isFinite(rec?.regrowDay) && day < rec.regrowDay) {
        harvestedMap.set(nodeId, { ...rec });
        syncNodeVisual(nodeId, false);
      }
    }
  }

  function exportHarvestedMap() {
    const out = {};
    for (const [nodeId, rec] of harvestedMap.entries()) {
      out[nodeId] = { ...rec };
    }
    return out;
  }

  function dispose() {
    if (root.parent) root.parent.remove(root);
    for (const g of Object.values(geometries)) g.dispose();
    for (const m of Object.values(materials)) m.dispose();
  }

  return {
    root,
    nodes,
    getNearbyResources,
    harvestResourceNode,
    advanceDay,
    hydrateHarvestedMap,
    exportHarvestedMap,
    getCounts: () => ({
      total: nodes.length,
      depleted: harvestedMap.size,
      available: nodes.length - harvestedMap.size,
    }),
    dispose,
  };
}
