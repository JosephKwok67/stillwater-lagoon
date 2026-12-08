/**
 * Infinite Seeded Chunk Manager for YOIsland (YourOwnIsland) v4.0-alpha.
 *
 * Responsibilities:
 * - Maintains an active 5x5 chunk window around the player/boat (radius = 2, <= 25 chunks).
 * - NEVER overwrites the 3x3 core Stillwater Bay starter chunks (`|cx| <= 1 && |cz| <= 1`).
 * - Dispatches chunk generation to `chunkWorker.js` in the browser, with automatic synchronous
 *   fallback in Node.js / worker-less environments.
 * - Spawns & cleanly disposes Three.js terrain meshes (vertex-colored Ghibli palette),
 *   per-kind `THREE.InstancedMesh` resource nodes (minimal draw calls, direct hardware MSAA),
 *   stylized timber dock anchors, and island landmarks.
 * - Integrates double-precision `FloatingOrigin` (repositioning every active chunk on rebase).
 * - Applies persisted chunk diffs (`idbStore`) & daily resource regrowth (`regrowDay`), pruning
 *   regrown entries so saves stay small.
 * - Exposes `getWorldElevationAt(wx, wz)`, `getNearbyResources(wx, wz, radius)`,
 *   `harvestResourceNode(chunkKey, nodeId, currentDay)`, and `getDiscoveredIslands()`.
 */

import * as THREE from 'three';
import { getWorldElevation as defaultCoreElevation } from '../../terrain.js';
import {
  CHUNK_SIZE,
  CORE_ISLAND_SPEC,
  normalizeWorldSeed,
  chunkKey,
  isCoreChunk,
  getMiddleRingLayout,
} from '../worldSeed.js';
import { FloatingOrigin, worldToChunk } from '../FloatingOrigin.js';
import { getBiomeDef } from './biomeTable.js';
import {
  DEFAULT_GRID_RES,
  DEEP_SEA_ELEVATION,
  generateChunk,
  sampleChunkHeight,
} from './chunkGenerator.js';
import { bakeVertexContactAO, getSharedGhibliTexture } from '../../core/bakeVertexAO.js';

const DEFAULT_WINDOW_RADIUS = 2; // 5x5 active chunk window
const DEFAULT_DISCOVERY_RADIUS = 185; // meters

/**
 * Lightweight pure-Three.js geometry merger with per-part vertex color baking.
 * Allows multi-tone Ghibli trees/rocks/landmarks to render in a SINGLE InstancedMesh draw call!
 */
function mergeColoredGeometries(parts) {
  let totalVerts = 0;

  const prepared = parts.map(({ geometry, colorHex, offset, rotation, scale }) => {
    const g = geometry.clone();
    if (scale) g.scale(scale[0], scale[1], scale[2]);
    if (rotation) {
      if (rotation[0]) g.rotateX(rotation[0]);
      if (rotation[1]) g.rotateY(rotation[1]);
      if (rotation[2]) g.rotateZ(rotation[2]);
    }
    if (offset) g.translate(offset[0], offset[1], offset[2]);
    const nonIdx = g.index ? g.toNonIndexed() : g;
    if (!nonIdx.attributes.normal) nonIdx.computeVertexNormals();
    const count = nonIdx.attributes.position.count;
    totalVerts += count;
    const c = new THREE.Color(colorHex);
    return { geo: nonIdx, count, color: c };
  });

  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const colors = new Float32Array(totalVerts * 3);

  let vOff = 0;
  for (const p of prepared) {
    const posArr = p.geo.attributes.position.array;
    const normArr = p.geo.attributes.normal.array;
    positions.set(posArr, vOff * 3);
    normals.set(normArr, vOff * 3);
    for (let i = 0; i < p.count; i++) {
      const ci = (vOff + i) * 3;
      colors[ci] = p.color.r;
      colors[ci + 1] = p.color.g;
      colors[ci + 2] = p.color.b;
    }
    vOff += p.count;
    p.geo.dispose();
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  merged.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  bakeVertexContactAO(merged, { bottomShade: 0.72, topLift: 1.06 });
  merged.computeBoundingSphere();
  return merged;
}

/**
 * Builds shared cozy Ghibli stylized geometries for every instanced resource node `visualKind`.
 */
function createSharedNodeGeometries() {
  const trunk = new THREE.CylinderGeometry(0.24, 0.36, 1.8, 7);
  const coneLow = new THREE.ConeGeometry(1.45, 2.2, 7);
  const coneMid = new THREE.ConeGeometry(1.15, 1.9, 7);
  const coneTop = new THREE.ConeGeometry(0.78, 1.5, 7);

  const pineTree = mergeColoredGeometries([
    { geometry: trunk, colorHex: 0x7c5539, offset: [0, 0.9, 0] },
    { geometry: coneLow, colorHex: 0x2f6845, offset: [0, 2.2, 0] },
    { geometry: coneMid, colorHex: 0x3b7b51, offset: [0, 3.4, 0] },
    { geometry: coneTop, colorHex: 0x4f9460, offset: [0, 4.4, 0] },
  ]);

  const resinTree = mergeColoredGeometries([
    { geometry: trunk, colorHex: 0x8d5b34, offset: [0, 0.9, 0] },
    { geometry: new THREE.CylinderGeometry(0.32, 0.35, 0.45, 7), colorHex: 0xe6a135, offset: [0, 1.05, 0] },
    { geometry: coneLow, colorHex: 0x3d7a47, offset: [0, 2.25, 0] },
    { geometry: coneMid, colorHex: 0x529152, offset: [0, 3.45, 0] },
  ]);

  const palmFrond = new THREE.BoxGeometry(1.9, 0.14, 0.48);
  const palmTree = mergeColoredGeometries([
    { geometry: new THREE.CylinderGeometry(0.2, 0.34, 3.6, 7), colorHex: 0x9c764e, offset: [0, 1.8, 0], rotation: [0, 0, 0.1] },
    { geometry: palmFrond, colorHex: 0x5da84e, offset: [0.85, 3.55, 0], rotation: [0, 0, -0.35] },
    { geometry: palmFrond, colorHex: 0x5da84e, offset: [-0.85, 3.55, 0], rotation: [0, 0, 0.35] },
    { geometry: palmFrond, colorHex: 0x6ab858, offset: [0, 3.55, 0.85], rotation: [0.35, Math.PI / 2, 0] },
    { geometry: palmFrond, colorHex: 0x6ab858, offset: [0, 3.55, -0.85], rotation: [-0.35, Math.PI / 2, 0] },
    { geometry: new THREE.SphereGeometry(0.22, 6, 5), colorHex: 0x6d4b2d, offset: [0.22, 3.2, 0.15] },
    { geometry: new THREE.SphereGeometry(0.22, 6, 5), colorHex: 0x6d4b2d, offset: [-0.2, 3.2, -0.15] },
  ]);

  const baseRock = new THREE.DodecahedronGeometry(0.95, 1);
  const crystal = new THREE.OctahedronGeometry(0.45, 0);

  const makeOreRock = (baseHex, veinHex) =>
    mergeColoredGeometries([
      { geometry: baseRock, colorHex: baseHex, offset: [0, 0.55, 0], scale: [1.15, 0.78, 1.0] },
      { geometry: crystal, colorHex: veinHex, offset: [0.45, 0.95, 0.25], rotation: [0.3, 0.4, -0.2] },
      { geometry: crystal, colorHex: veinHex, offset: [-0.38, 0.85, -0.2], scale: [0.85, 1.15, 0.85], rotation: [-0.2, 0.8, 0.2] },
    ]);

  const hempBush = mergeColoredGeometries([
    { geometry: new THREE.DodecahedronGeometry(0.68, 1), colorHex: 0x6ea84d, offset: [0, 0.48, 0], scale: [1.2, 0.85, 1.2] },
    { geometry: new THREE.DodecahedronGeometry(0.48, 1), colorHex: 0x8cc263, offset: [0.38, 0.65, 0.22] },
    { geometry: new THREE.DodecahedronGeometry(0.42, 1), colorHex: 0x99cc6e, offset: [-0.35, 0.6, -0.2] },
  ]);

  const honeyStump = mergeColoredGeometries([
    { geometry: new THREE.CylinderGeometry(0.55, 0.68, 1.0, 7), colorHex: 0x7a5436, offset: [0, 0.5, 0] },
    { geometry: new THREE.SphereGeometry(0.42, 7, 6), colorHex: 0xe6a832, offset: [0.32, 0.82, 0.18], scale: [1.0, 1.15, 1.0] },
  ]);

  const clayMound = mergeColoredGeometries([
    { geometry: new THREE.SphereGeometry(0.92, 8, 6), colorHex: 0xb87e5c, offset: [0, 0.32, 0], scale: [1.35, 0.55, 1.15] },
    { geometry: new THREE.SphereGeometry(0.58, 7, 5), colorHex: 0xc98f6b, offset: [0.42, 0.46, 0.25], scale: [1.1, 0.52, 1.0] },
  ]);

  const shellPile = mergeColoredGeometries([
    { geometry: new THREE.SphereGeometry(0.45, 7, 5), colorHex: 0xf4d4c8, offset: [0, 0.22, 0], scale: [1.2, 0.55, 1.1] },
    { geometry: new THREE.SphereGeometry(0.32, 6, 5), colorHex: 0xfbe9dc, offset: [0.35, 0.18, 0.22], scale: [1.1, 0.5, 1.0] },
  ]);

  const kelpBush = mergeColoredGeometries([
    { geometry: new THREE.ConeGeometry(0.52, 1.25, 6), colorHex: 0x2c7864, offset: [0, 0.55, 0] },
    { geometry: new THREE.ConeGeometry(0.42, 1.0, 6), colorHex: 0x3f967c, offset: [0.38, 0.45, 0.2], rotation: [0, 0, -0.2] },
  ]);

  const driftwood = mergeColoredGeometries([
    { geometry: new THREE.CylinderGeometry(0.22, 0.28, 2.4, 7), colorHex: 0x9b714b, offset: [0, 0.18, 0], rotation: [0, 0.25, Math.PI / 2] },
    { geometry: new THREE.CylinderGeometry(0.16, 0.2, 1.5, 6), colorHex: 0x87603e, offset: [0.2, 0.24, 0.45], rotation: [0, -0.5, Math.PI / 2] },
  ]);

  const crate = mergeColoredGeometries([
    { geometry: new THREE.BoxGeometry(1.15, 0.85, 1.15), colorHex: 0xc28a4b, offset: [0, 0.32, 0] },
    { geometry: new THREE.BoxGeometry(1.22, 0.16, 1.22), colorHex: 0x875c32, offset: [0, 0.62, 0] },
  ]);

  const relicPillar = mergeColoredGeometries([
    { geometry: new THREE.BoxGeometry(0.95, 2.8, 0.95), colorHex: 0x8fa8a6, offset: [0, 1.4, 0] },
    { geometry: new THREE.OctahedronGeometry(0.46, 0), colorHex: 0x7fe6dc, offset: [0, 3.15, 0] },
  ]);

  trunk.dispose();
  coneLow.dispose();
  coneMid.dispose();
  coneTop.dispose();
  palmFrond.dispose();
  baseRock.dispose();
  crystal.dispose();

  return {
    pine_tree: pineTree,
    resin_tree: resinTree,
    palm_tree: palmTree,
    copper_rock: makeOreRock(0xb9b4a8, 0xc97344),
    tin_rock: makeOreRock(0xbdb9ae, 0x93a8ba),
    quartz_rock: makeOreRock(0xc4c4be, 0xedf6fa),
    magnetite_rock: makeOreRock(0x7c7f82, 0x3b444f),
    stone_rock: makeOreRock(0x888f8f, 0x6f7878),
    hemp_bush: hempBush,
    honey_stump: honeyStump,
    clay_mound: clayMound,
    shell_pile: shellPile,
    kelp_bush: kelpBush,
    driftwood,
    crate,
    relic_pillar: relicPillar,
  };
}

/**
 * Builds a stylized timber dock mesh positioned at `dockAnchor` (local to chunk center).
 */
function buildDockGroup(dockAnchor, chunkData, sharedMat) {
  const group = new THREE.Group();
  group.name = `Dock_${dockAnchor.id}`;
  group.position.set(
    dockAnchor.x - chunkData.worldOriginX,
    dockAnchor.y,
    dockAnchor.z - chunkData.worldOriginZ
  );
  group.rotation.y = dockAnchor.rotY || 0;

  const deckGeo = mergeColoredGeometries([
    // Main cedar plank jetty extending seaward (+Z in dock local space)
    { geometry: new THREE.BoxGeometry(3.4, 0.28, 7.6), colorHex: 0xb6814c, offset: [0, 0.08, 2.2] },
    // 4 timber support pilings
    { geometry: new THREE.CylinderGeometry(0.18, 0.22, 2.8, 6), colorHex: 0x734e30, offset: [-1.4, -1.1, 0.0] },
    { geometry: new THREE.CylinderGeometry(0.18, 0.22, 2.8, 6), colorHex: 0x734e30, offset: [1.4, -1.1, 0.0] },
    { geometry: new THREE.CylinderGeometry(0.18, 0.22, 3.2, 6), colorHex: 0x734e30, offset: [-1.4, -1.3, 5.2] },
    { geometry: new THREE.CylinderGeometry(0.18, 0.22, 3.2, 6), colorHex: 0x734e30, offset: [1.4, -1.3, 5.2] },
    // Mooring lantern post at pier end
    { geometry: new THREE.CylinderGeometry(0.1, 0.12, 2.4, 6), colorHex: 0x63442a, offset: [1.4, 1.2, 5.2] },
    { geometry: new THREE.SphereGeometry(0.28, 7, 6), colorHex: 0xf7d372, offset: [1.4, 2.45, 5.2] },
  ]);

  const mesh = new THREE.Mesh(deckGeo, sharedMat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);

  // Warm glowing harbor lantern orb + subtle seaward harbor light cone so outer docks shine at night!
  const lanternGeo = new THREE.SphereGeometry(0.32, 8, 6);
  const lantern = new THREE.Mesh(lanternGeo, buildDockGroup._lampMat);
  lantern.position.set(1.4, 2.48, 5.2);
  group.add(lantern);

  const beaconGeo = new THREE.ConeGeometry(2.6, 15.0, 12, 1, true);
  beaconGeo.translate(0, -7.5, 0);
  beaconGeo.rotateX(Math.PI * 0.5);
  const beacon = new THREE.Mesh(beaconGeo, buildDockGroup._beaconMat);
  beacon.position.set(1.4, 2.48, 5.2);
  beacon.rotation.x = 0.14;
  group.add(beacon);

  return { group, geometries: [deckGeo, lanternGeo, beaconGeo] };
}
buildDockGroup._lampMat = new THREE.MeshStandardMaterial({
  color: 0xfff2b8,
  emissive: 0xffb940,
  emissiveIntensity: 1.45,
  roughness: 0.25,
});
buildDockGroup._beaconMat = new THREE.MeshBasicMaterial({
  color: 0xffe296,
  transparent: true,
  opacity: 0.0,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
  side: THREE.DoubleSide,
});

/**
 * Builds a stylized Ghibli landmark silhouette at `landmarkSpec` (local to chunk center).
 */
function buildLandmarkGroup(landmarkSpec, chunkData, sharedMat) {
  const group = new THREE.Group();
  group.name = `Landmark_${landmarkSpec.id}`;
  group.position.set(
    landmarkSpec.x - chunkData.worldOriginX,
    landmarkSpec.y,
    landmarkSpec.z - chunkData.worldOriginZ
  );
  group.rotation.y = landmarkSpec.rotY || 0;

  const accent = landmarkSpec.accentHex || 0xd98a5b;
  let geo;

  if (landmarkSpec.kind === 'timber_lodge') {
    // Pinewave Timber Lodge: warm log cabin + steep cedar A-frame roof + stone chimney + log stack
    geo = mergeColoredGeometries([
      { geometry: new THREE.BoxGeometry(6.2, 3.0, 5.0), colorHex: 0xc99660, offset: [0, 1.5, 0] },
      { geometry: new THREE.ConeGeometry(4.9, 3.4, 4), colorHex: 0x3b6e4c, offset: [0, 4.6, 0], rotation: [0, Math.PI / 4, 0] },
      { geometry: new THREE.BoxGeometry(1.1, 4.8, 1.1), colorHex: 0x8c877d, offset: [2.2, 3.2, -1.2] },
      { geometry: new THREE.CylinderGeometry(0.35, 0.35, 2.8, 7), colorHex: 0x875c37, offset: [-3.9, 0.4, 0.5], rotation: [Math.PI / 2, 0, 0] },
      { geometry: new THREE.CylinderGeometry(0.35, 0.35, 2.8, 7), colorHex: 0x9b6d43, offset: [-4.5, 0.4, 0.5], rotation: [Math.PI / 2, 0, 0] },
    ]);
  } else if (landmarkSpec.kind === 'quarry_foundry') {
    // Whitecliff Quarry Foundry: chalk stone kiln arch + brick chimney + copper roof shed
    geo = mergeColoredGeometries([
      { geometry: new THREE.BoxGeometry(6.8, 3.2, 5.2), colorHex: 0xe3ddd0, offset: [0, 1.6, 0] },
      { geometry: new THREE.BoxGeometry(7.2, 0.7, 5.6), colorHex: 0xb86646, offset: [0, 3.45, 0] },
      { geometry: new THREE.CylinderGeometry(0.75, 1.05, 6.2, 8), colorHex: 0xa65c42, offset: [2.4, 3.1, -1.6] },
      { geometry: new THREE.BoxGeometry(2.2, 1.6, 1.8), colorHex: 0xc97344, offset: [-3.8, 0.8, 1.0] },
    ]);
  } else if (landmarkSpec.kind === 'ancient_beacon') {
    // Ancient Sea Wonder Lighthouse Ruin
    geo = mergeColoredGeometries([
      { geometry: new THREE.CylinderGeometry(1.4, 2.4, 7.6, 8), colorHex: 0x9db0ad, offset: [0, 3.8, 0] },
      { geometry: new THREE.CylinderGeometry(1.75, 1.75, 0.55, 8), colorHex: 0xd4dfd9, offset: [0, 7.75, 0] },
      { geometry: new THREE.OctahedronGeometry(1.1, 0), colorHex: 0x86f2e8, offset: [0, 9.1, 0] },
    ]);
  } else {
    // Stylized pavilion landmark for coral_port / volcano_isle / aurora_isle
    geo = mergeColoredGeometries([
      { geometry: new THREE.BoxGeometry(5.6, 2.8, 4.6), colorHex: 0xeae0ce, offset: [0, 1.4, 0] },
      { geometry: new THREE.ConeGeometry(4.4, 2.8, 4), colorHex: accent, offset: [0, 4.1, 0], rotation: [0, Math.PI / 4, 0] },
    ]);
  }

  const mesh = new THREE.Mesh(geo, sharedMat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);
  return { group, geometries: [geo] };
}

/**
 * Builds the displaced vertex-colored Three.js terrain Mesh for a chunk.
 */
function buildTerrainMesh(chunkData, sharedTerrainMat) {
  const { gridRes, heightField, biomeId } = chunkData;
  const biome = getBiomeDef(biomeId);
  const pal = biome.palette;

  const cSeabed = new THREE.Color(pal.seabed);
  const cShallow = new THREE.Color(pal.shallow);
  const cSand = new THREE.Color(pal.sand);
  const cGrass = new THREE.Color(pal.grass);
  const cCliff = new THREE.Color(pal.cliff);
  const cPeak = new THREE.Color(pal.peak);
  const tmpColor = new THREE.Color();

  const geo = new THREE.PlaneGeometry(CHUNK_SIZE, CHUNK_SIZE, gridRes - 1, gridRes - 1);
  geo.rotateX(-Math.PI / 2);

  const pos = geo.attributes.position;
  const count = pos.count;
  const colors = new Float32Array(count * 3);

  for (let i = 0; i < count; i++) {
    const y = heightField[i];
    pos.setY(i, y);

    if (y < -2.2) {
      tmpColor.copy(cSeabed);
    } else if (y < -0.15) {
      const t = (y + 2.2) / 2.05;
      tmpColor.copy(cSeabed).lerp(cShallow, t);
    } else if (y < 0.95) {
      const t = (y + 0.15) / 1.1;
      tmpColor.copy(cShallow).lerp(cSand, Math.min(1, t * 1.4));
    } else if (y < 3.6) {
      const t = (y - 0.95) / 2.65;
      tmpColor.copy(cSand).lerp(cGrass, Math.min(1, t * 1.35));
    } else if (y < 7.2) {
      const t = (y - 3.6) / 3.6;
      tmpColor.copy(cGrass).lerp(cCliff, t);
    } else {
      const t = Math.min(1, (y - 7.2) / 4.5);
      tmpColor.copy(cCliff).lerp(cPeak, t);
    }

    const ci = i * 3;
    colors[ci] = tmpColor.r;
    colors[ci + 1] = tmpColor.g;
    colors[ci + 2] = tmpColor.b;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();

  const mesh = new THREE.Mesh(geo, sharedTerrainMat);
  mesh.name = `Terrain_${chunkData.chunkKey}`;
  mesh.receiveShadow = true;
  return mesh;
}

export class ChunkManager {
  /**
   * @param {object} [options]
   * @param {THREE.Object3D|null} [options.scene=null] Scene or parent Group to attach procedural chunks
   * @param {number|string} [options.worldSeed]
   * @param {FloatingOrigin} [options.floatingOrigin]
   * @param {import('../../save/idbStore.js').IdbStore|null} [options.idbStore=null]
   * @param {(wx:number, wz:number)=>number} [options.coreElevationSampler]
   * @param {number} [options.windowRadius=2] 2 => 5x5 active chunk window
   * @param {number} [options.gridRes=41]
   * @param {boolean} [options.useWorker] Defaults to true when Web Workers are available
   * @param {boolean} [options.autoRebase=true]
   * @param {number} [options.currentDay=1]
   * @param {number} [options.discoveryRadius=185]
   * @param {Array<string|object>} [options.initialDiscovered]
   */
  constructor({
    scene = null,
    worldSeed,
    floatingOrigin = null,
    idbStore = null,
    coreElevationSampler = defaultCoreElevation,
    windowRadius = DEFAULT_WINDOW_RADIUS,
    gridRes = DEFAULT_GRID_RES,
    useWorker = undefined,
    autoRebase = true,
    currentDay = 1,
    discoveryRadius = DEFAULT_DISCOVERY_RADIUS,
    initialDiscovered = null,
  } = {}) {
    this.worldSeed = normalizeWorldSeed(worldSeed);
    this.layout = getMiddleRingLayout(this.worldSeed);
    this.floatingOrigin = floatingOrigin || new FloatingOrigin();
    this.idbStore = idbStore;
    this.coreElevationSampler = coreElevationSampler;
    this.windowRadius = Math.max(1, Math.min(4, Number(windowRadius) || DEFAULT_WINDOW_RADIUS));
    this.gridRes = gridRes;
    this.autoRebase = Boolean(autoRebase);
    this.currentDay = Math.max(1, Number(currentDay) || 1);
    this.discoveryRadius = Number(discoveryRadius) || DEFAULT_DISCOVERY_RADIUS;

    this.scene = scene;
    this.root = new THREE.Group();
    this.root.name = 'YOIslandProceduralChunks';
    if (this.scene && typeof this.scene.add === 'function') {
      this.scene.add(this.root);
    }

    // Shared GPU resources (disposed once in manager.dispose())
    const terrainGrainBump = getSharedGhibliTexture('tex_plaster_warm_cream.jpg', {
      repeatX: 16,
      repeatY: 16,
      anisotropy: 8,
    });
    this._terrainMaterial = new THREE.MeshStandardMaterial({
      vertexColors: true,
      bumpMap: terrainGrainBump || null,
      bumpScale: 0.14,
      roughness: 0.88,
      metalness: 0.0,
      envMapIntensity: 0.72,
    });
    this._nodeMaterial = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.74,
      metalness: 0.06,
      envMapIntensity: 0.92,
    });
    this._nodeGeometries = createSharedNodeGeometries();
    // Optional shared Blender 5.3 Ghibli tree GLB assets (reuses Stillwater Bay GPU buffers with ZERO extra download!)
    this._sharedGhibliTrees = null;

    /** @type {Map<string, object>} key -> loaded chunk entry */
    this._chunks = new Map();
    /** @type {Map<string, object>} key -> worker-generated chunk awaiting time-sliced mount */
    this._mountQueue = new Map();
    /** @type {Map<string, object>} key -> sparse chunk diff */
    this._chunkDiffs = new Map();
    /** @type {Set<string>} currently desired chunk keys in 5x5 window */
    this._desiredKeys = new Set();
    /** @type {Map<string, object>} islandId -> discovered record */
    this._discoveredIslands = new Map();

    // Always start with Stillwater Bay discovered
    this._discoveredIslands.set(CORE_ISLAND_SPEC.id, {
      id: CORE_ISLAND_SPEC.id,
      nameZh: CORE_ISLAND_SPEC.nameZh,
      nameEn: CORE_ISLAND_SPEC.nameEn,
      biomeId: CORE_ISLAND_SPEC.biomeId,
      ring: 'core',
      cx: 0,
      cz: 0,
      x: 0,
      z: 0,
      discoveredDay: 1,
    });

    if (Array.isArray(initialDiscovered)) {
      for (const item of initialDiscovered) {
        if (typeof item === 'string') {
          const mid = this.layout.islandById.get(item);
          if (mid) this.markIslandDiscovered(mid, 1, { persist: false });
        } else if (item && item.id) {
          this._discoveredIslands.set(item.id, { ...item });
        }
      }
    }

    // Worker setup (browser only, safe sync fallback in Node)
    const workerAvailable = typeof Worker !== 'undefined';
    this.useWorker = useWorker === undefined ? workerAvailable : Boolean(useWorker && workerAvailable);
    this._worker = null;
    this._workerSeq = 0;
    this._pendingWorkerRequests = new Map();
    this._pendingAsyncTasks = new Set();

    if (this.useWorker) {
      this._initWorker();
    }

    // Reposition all mounted chunk meshes cleanly on FloatingOrigin rebase
    this._unsubRebase = this.floatingOrigin.onRebase(() => {
      this._syncAllChunkGroupPositions();
    });

    this._lastCenterKey = null;
    this._stats = {
      generatedCount: 0,
      disposedCount: 0,
      lastGenMs: 0,
    };
  }

  _initWorker() {
    try {
      this._worker = new Worker(new URL('./chunkWorker.js', import.meta.url), { type: 'module' });
      this._worker.addEventListener('message', (event) => {
        const msg = event.data;
        if (!msg || !msg.requestId) return;
        const pending = this._pendingWorkerRequests.get(msg.requestId);
        if (!pending) return;
        this._pendingWorkerRequests.delete(msg.requestId);

        if (msg.type === 'generated' && msg.chunk) {
          this._stats.lastGenMs = Number(msg.durationMs) || 0;
          const ck = msg.chunk.chunkKey;
          if (this._desiredKeys.has(ck) && !this._chunks.has(ck)) {
            // Queue for smooth time-sliced mounting (max 2 chunks/frame) to prevent 300ms burst spikes!
            this._mountQueue.set(ck, msg.chunk);
          }
          pending.resolve(msg.chunk);
        } else {
          pending.reject(new Error(msg.message || 'Chunk worker error'));
        }
      });
      this._worker.addEventListener('error', () => {
        // Gracefully fall back to synchronous generation if Worker fails at runtime
        this.useWorker = false;
        this._worker?.terminate();
        this._worker = null;
      });
    } catch {
      this.useWorker = false;
      this._worker = null;
    }
  }

  _trackAsync(promise) {
    this._pendingAsyncTasks.add(promise);
    promise.finally(() => this._pendingAsyncTasks.delete(promise));
    return promise;
  }

  /**
   * Time-sliced chunk mounting (default max 2 chunks/frame, closest chunks first)
   * so sailing across chunk boundaries or rebasing never causes synchronous frame spikes.
   */
  flushMountQueue(maxPerFrame = 2, focusWx = null, focusWz = null) {
    if (this._mountQueue.size === 0) return 0;
    const cap = Number.isFinite(maxPerFrame) ? Math.max(1, Math.floor(maxPerFrame)) : Infinity;
    let keys = [...this._mountQueue.keys()];
    if (Number.isFinite(focusWx) && Number.isFinite(focusWz) && keys.length > 1) {
      keys.sort((ka, kb) => {
        const da = this._mountQueue.get(ka);
        const db = this._mountQueue.get(kb);
        const distA = Math.hypot((da?.worldOriginX ?? 0) - focusWx, (da?.worldOriginZ ?? 0) - focusWz);
        const distB = Math.hypot((db?.worldOriginX ?? 0) - focusWx, (db?.worldOriginZ ?? 0) - focusWz);
        return distA - distB;
      });
    }
    let mounted = 0;
    for (const key of keys) {
      if (mounted >= cap) break;
      const data = this._mountQueue.get(key);
      this._mountQueue.delete(key);
      if (!data || !this._desiredKeys.has(key) || this._chunks.has(key)) continue;
      this._mountChunk(data);
      mounted += 1;
    }
    return mounted;
  }

  /**
   * Awaits all in-flight worker chunk generations and idbStore persistence ops,
   * then flushes any queued chunk mounts deterministically.
   */
  async whenIdle() {
    while (this._pendingAsyncTasks.size > 0) {
      await Promise.allSettled([...this._pendingAsyncTasks]);
    }
    this.flushMountQueue(Infinity);
    while (this._pendingAsyncTasks.size > 0) {
      await Promise.allSettled([...this._pendingAsyncTasks]);
    }
  }

  /**
   * Hydrates persisted chunk diffs & discovered islands from `idbStore`.
   */
  async hydrateFromStore() {
    if (!this.idbStore) return { diffCount: 0, discoveredCount: this._discoveredIslands.size };
    const diffs = await this.idbStore.loadAllChunkDiffs();
    for (const diff of diffs) {
      if (diff?.chunkKey) {
        this._chunkDiffs.set(diff.chunkKey, diff);
        if (this._chunks.has(diff.chunkKey)) {
          this._applyDiffToMountedChunk(diff.chunkKey, this.currentDay);
        }
      }
    }
    const savedDiscovered = await this.idbStore.getMetaValue('discoveredIslands', null);
    if (Array.isArray(savedDiscovered)) {
      for (const rec of savedDiscovered) {
        if (rec?.id) this._discoveredIslands.set(rec.id, rec);
      }
    }
    return { diffCount: diffs.length, discoveredCount: this._discoveredIslands.size };
  }

  /**
   * Updates the 5x5 active chunk window around player/boat world position `(wx, wz)`.
   * Automatically skips the 3x3 core Stillwater Bay chunks (`|cx| <= 1 && |cz| <= 1`).
   */
  update(wx, wz, currentDay = this.currentDay) {
    if (Number.isFinite(Number(currentDay)) && currentDay !== this.currentDay) {
      this.advanceDay(currentDay);
    }

    let rebaseEvt = { rebased: false, dx: 0, dz: 0 };
    if (this.autoRebase) {
      rebaseEvt = this.floatingOrigin.update(wx, wz);
    }

    const center = worldToChunk(wx, wz);
    const nextDesired = new Set();
    for (let dz = -this.windowRadius; dz <= this.windowRadius; dz++) {
      for (let dx = -this.windowRadius; dx <= this.windowRadius; dx++) {
        const cx = center.cx + dx;
        const cz = center.cz + dz;
        if (isCoreChunk(cx, cz)) continue; // Protect 3x3 core Stillwater Bay!
        nextDesired.add(chunkKey(cx, cz));
      }
    }

    this._desiredKeys = nextDesired;

    // 1. Unload & dispose chunks outside the active 5x5 window (also prune stale mountQueue entries)
    for (const qKey of [...this._mountQueue.keys()]) {
      if (!nextDesired.has(qKey)) this._mountQueue.delete(qKey);
    }
    let unloadedCount = 0;
    for (const existingKey of [...this._chunks.keys()]) {
      if (!nextDesired.has(existingKey)) {
        this._unmountChunk(existingKey);
        unloadedCount += 1;
      }
    }

    // 2. Load missing chunks inside the active 5x5 window
    let loadedCount = 0;
    for (const key of nextDesired) {
      if (this._chunks.has(key) || this._mountQueue.has(key)) continue;
      const [sx, sz] = key.split(',');
      const cx = Number(sx);
      const cz = Number(sz);
      if (this.useWorker && this._worker) {
        this._requestChunkFromWorker(cx, cz);
      } else {
        const t0 = typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now();
        const data = generateChunk(this.worldSeed, cx, cz, { gridRes: this.gridRes });
        const t1 = typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now();
        this._stats.lastGenMs = t1 - t0;
        this._mountChunk(data);
        loadedCount += 1;
      }
    }

    // 3. Check proximity discovery for Middle-Ring & loaded outer islands
    this._checkIslandDiscovery(wx, wz);
    this._lastCenterKey = center.chunkKey;

    return {
      centerChunk: center,
      activeCount: this._chunks.size,
      loadedCount,
      unloadedCount,
      rebased: rebaseEvt.rebased,
    };
  }

  /**
   * Async update that ensures any pending store diffs & worker chunks have fully settled.
   */
  async updateAsync(wx, wz, currentDay = this.currentDay) {
    const res = this.update(wx, wz, currentDay);
    await this.whenIdle();
    return { ...res, activeCount: this._chunks.size };
  }

  _requestChunkFromWorker(cx, cz) {
    const key = chunkKey(cx, cz);
    for (const pending of this._pendingWorkerRequests.values()) {
      if (pending.key === key) return pending.promise;
    }

    const requestId = ++this._workerSeq;
    let resolveFn;
    let rejectFn;
    const promise = new Promise((resolve, reject) => {
      resolveFn = resolve;
      rejectFn = reject;
    });

    this._pendingWorkerRequests.set(requestId, {
      key,
      promise,
      resolve: resolveFn,
      reject: rejectFn,
    });
    this._trackAsync(promise);

    this._worker.postMessage({
      type: 'generate',
      requestId,
      worldSeed: this.worldSeed,
      cx,
      cz,
      options: { gridRes: this.gridRes },
    });

    return promise;
  }

  /**
   * Injects already-loaded Stillwater Bay Blender 5.3 Ghibli tree geometries & materials
   * (`tree_pine` / `tree_alder` / `tree_fir`) so outer procedural islands automatically
   * render with handcrafted Ghibli foliage at ZERO extra download or texture memory cost!
   */
  setSharedGhibliAssets({ trees = null } = {}) {
    if (!trees || typeof trees !== 'object') return;
    this._sharedGhibliTrees = trees;
    // Upgrade any already-mounted outer chunks seamlessly
    for (const key of [...this._chunks.keys()]) {
      const data = this._chunks.get(key)?.data;
      if (!data || !data.resources?.length) continue;
      this._unmountChunk(key);
      this._mountChunk(data);
    }
  }

  setNightGlow(nightGlow = 0) {
    const ng = Math.max(0, Math.min(1, Number(nightGlow) || 0));
    buildDockGroup._beaconMat.opacity = ng * 0.22;
    buildDockGroup._lampMat.emissiveIntensity = 0.55 + ng * 1.65;
  }

  _mountChunk(chunkData) {
    if (chunkData.isCore || isCoreChunk(chunkData.cx, chunkData.cz)) return;
    const key = chunkData.chunkKey;
    if (this._chunks.has(key)) return;

    const group = new THREE.Group();
    group.name = `Chunk_${key}`;
    const localPos = this.floatingOrigin.toLocal(chunkData.worldOriginX, chunkData.worldOriginZ);
    group.position.set(localPos.x, 0, localPos.z);

    const uniqueGeometries = [];

    // 1. Terrain mesh (build for any land/reef/shoal chunk; skip deep flat open sea to save draw calls)
    let terrainMesh = null;
    if (chunkData.hasLand || chunkData.maxElevation > -4.0) {
      terrainMesh = buildTerrainMesh(chunkData, this._terrainMaterial);
      uniqueGeometries.push(terrainMesh.geometry);
      group.add(terrainMesh);
    }

    // 2. Dock anchor visual
    let dockGroup = null;
    if (chunkData.dockAnchor) {
      const built = buildDockGroup(chunkData.dockAnchor, chunkData, this._nodeMaterial);
      dockGroup = built.group;
      uniqueGeometries.push(...built.geometries);
      group.add(dockGroup);
    }

    // 3. Landmark visual
    let landmarkGroup = null;
    if (chunkData.landmarkSpec) {
      const built = buildLandmarkGroup(chunkData.landmarkSpec, chunkData, this._nodeMaterial);
      landmarkGroup = built.group;
      uniqueGeometries.push(...built.geometries);
      group.add(landmarkGroup);
    }

    // 4. InstancedMesh per resource `visualKind` (1 draw call per kind!)
    const nodesById = new Map();
    const nodesByVisualKind = new Map();
    for (const node of chunkData.resources) {
      nodesById.set(node.id, node);
      if (!nodesByVisualKind.has(node.visualKind)) {
        nodesByVisualKind.set(node.visualKind, []);
      }
      nodesByVisualKind.get(node.visualKind).push(node);
    }

    const instancedByKind = new Map();
    const nodeInstanceLookup = new Map(); // nodeId -> { mesh, index, node }
    const dummy = new THREE.Object3D();

    for (const [visualKind, list] of nodesByVisualKind.entries()) {
      const ghibliTreeAsset =
        this._sharedGhibliTrees &&
        (visualKind === 'pine_tree' || visualKind === 'resin_tree')
          ? this._sharedGhibliTrees[visualKind === 'resin_tree' ? 'tree_fir' : 'tree_pine'] ||
            this._sharedGhibliTrees.tree_pine ||
            this._sharedGhibliTrees.tree_alder
          : null;

      if (ghibliTreeAsset?.woodGeo && ghibliTreeAsset?.foliageGeo) {
        // Real sculpted Blender 5.3 Ghibli tree wood + fluffy spherical-normal foliage!
        const spScale = visualKind === 'resin_tree' ? 1.28 : 1.18;
        const wInst = new THREE.InstancedMesh(ghibliTreeAsset.woodGeo, ghibliTreeAsset.woodMat, list.length);
        const fInst = new THREE.InstancedMesh(ghibliTreeAsset.foliageGeo, ghibliTreeAsset.foliageMat, list.length);
        wInst.name = `Nodes_${key}_${visualKind}_wood`;
        fInst.name = `Nodes_${key}_${visualKind}_foliage`;
        wInst.castShadow = true;
        wInst.receiveShadow = true;
        fInst.castShadow = true;
        fInst.receiveShadow = true;

        const tintCol = new THREE.Color();
        for (let i = 0; i < list.length; i++) {
          const node = list[i];
          dummy.position.set(
            node.x - chunkData.worldOriginX,
            node.y - 0.12,
            node.z - chunkData.worldOriginZ
          );
          dummy.rotation.set(0, node.rotY || 0, 0);
          const s = (node.scale || 1) * spScale;
          dummy.scale.set(s, s, s);
          dummy.updateMatrix();
          wInst.setMatrixAt(i, dummy.matrix);
          fInst.setMatrixAt(i, dummy.matrix);
          if (visualKind === 'resin_tree') {
            tintCol.setRGB(0.86, 0.94, 0.80);
          } else {
            tintCol.setRGB(0.92, 0.98, 0.90);
          }
          fInst.setColorAt(i, tintCol);
          nodeInstanceLookup.set(node.id, { mesh: wInst, foliageMesh: fInst, index: i, node, spScale });
        }
        wInst.instanceMatrix.needsUpdate = true;
        fInst.instanceMatrix.needsUpdate = true;
        if (fInst.instanceColor) fInst.instanceColor.needsUpdate = true;
        instancedByKind.set(`${visualKind}_wood`, wInst);
        instancedByKind.set(`${visualKind}_foliage`, fInst);
        group.add(wInst, fInst);
        continue;
      }

      const geo = this._nodeGeometries[visualKind] || this._nodeGeometries.stone_rock;
      const instMesh = new THREE.InstancedMesh(geo, this._nodeMaterial, list.length);
      instMesh.name = `Nodes_${key}_${visualKind}`;
      instMesh.castShadow = true;
      instMesh.receiveShadow = true;

      for (let i = 0; i < list.length; i++) {
        const node = list[i];
        dummy.position.set(
          node.x - chunkData.worldOriginX,
          node.y,
          node.z - chunkData.worldOriginZ
        );
        dummy.rotation.set(0, node.rotY || 0, 0);
        const s = node.scale || 1;
        dummy.scale.set(s, s, s);
        dummy.updateMatrix();
        instMesh.setMatrixAt(i, dummy.matrix);
        nodeInstanceLookup.set(node.id, { mesh: instMesh, index: i, node });
      }
      instMesh.instanceMatrix.needsUpdate = true;
      instancedByKind.set(visualKind, instMesh);
      group.add(instMesh);
    }

    this.root.add(group);
    this._stats.generatedCount += 1;

    this._chunks.set(key, {
      key,
      data: chunkData,
      group,
      terrainMesh,
      dockGroup,
      landmarkGroup,
      uniqueGeometries,
      nodesById,
      instancedByKind,
      nodeInstanceLookup,
    });

    // Apply cached diff immediately if present; also pull from idbStore if attached and not yet cached
    if (this._chunkDiffs.has(key)) {
      this._applyDiffToMountedChunk(key, this.currentDay);
    } else if (this.idbStore) {
      const p = this.idbStore.loadChunkDiff(key).then((saved) => {
        if (saved && this._chunks.has(key)) {
          const existing = this._chunkDiffs.get(key);
          const merged = existing
            ? {
                ...saved,
                ...existing,
                harvestedNodes: {
                  ...(saved.harvestedNodes || {}),
                  ...(existing.harvestedNodes || {}),
                },
              }
            : saved;
          this._chunkDiffs.set(key, merged);
          this._applyDiffToMountedChunk(key, this.currentDay);
        }
      });
      this._trackAsync(p);
    }
  }

  _unmountChunk(key) {
    const entry = this._chunks.get(key);
    if (!entry) return;

    this.root.remove(entry.group);
    for (const geo of entry.uniqueGeometries) {
      geo.dispose();
    }
    for (const inst of entry.instancedByKind.values()) {
      if (typeof inst.dispose === 'function') inst.dispose();
    }

    this._chunks.delete(key);
    this._stats.disposedCount += 1;
  }

  _syncAllChunkGroupPositions() {
    for (const entry of this._chunks.values()) {
      const localPos = this.floatingOrigin.toLocal(entry.data.worldOriginX, entry.data.worldOriginZ);
      entry.group.position.set(localPos.x, 0, localPos.z);
    }
  }

  _setNodeVisualVisible(entry, nodeId, visible) {
    const info = entry.nodeInstanceLookup.get(nodeId);
    if (!info) return;
    const dummy = new THREE.Object3D();
    const { node, foliageMesh, spScale } = info;
    const scaleMul = spScale || 1;
    dummy.position.set(
      node.x - entry.data.worldOriginX,
      foliageMesh ? node.y - 0.12 : node.y,
      node.z - entry.data.worldOriginZ
    );
    dummy.rotation.set(0, node.rotY || 0, 0);
    const s = visible ? (node.scale || 1) * scaleMul : 0;
    if (foliageMesh) {
      // Leave a cozy stump on the wood mesh when chopped, hide foliage completely!
      dummy.scale.set(
        (node.scale || 1) * scaleMul,
        visible ? (node.scale || 1) * scaleMul : (node.scale || 1) * scaleMul * 0.16,
        (node.scale || 1) * scaleMul
      );
      dummy.updateMatrix();
      info.mesh.setMatrixAt(info.index, dummy.matrix);
      info.mesh.instanceMatrix.needsUpdate = true;

      dummy.position.y = visible ? node.y - 0.12 : -200;
      dummy.scale.setScalar(visible ? (node.scale || 1) * scaleMul : 0.0001);
      dummy.updateMatrix();
      foliageMesh.setMatrixAt(info.index, dummy.matrix);
      foliageMesh.instanceMatrix.needsUpdate = true;
      return;
    }
    dummy.scale.set(s, s, s);
    dummy.updateMatrix();
    info.mesh.setMatrixAt(info.index, dummy.matrix);
    info.mesh.instanceMatrix.needsUpdate = true;
  }

  _applyDiffToMountedChunk(key, currentDay) {
    const entry = this._chunks.get(key);
    if (!entry) return { regrownNodes: [] };
    const diff = this._chunkDiffs.get(key);
    if (!diff || !diff.harvestedNodes) return { regrownNodes: [] };

    const regrownNodes = [];
    let diffMutated = false;

    for (const [nodeId, state] of Object.entries(diff.harvestedNodes)) {
      const regrowDay = Number(state?.regrowDay);
      if (Number.isFinite(regrowDay) && currentDay >= regrowDay) {
        delete diff.harvestedNodes[nodeId];
        this._setNodeVisualVisible(entry, nodeId, true);
        regrownNodes.push({ chunkKey: key, nodeId, regrowDay });
        diffMutated = true;
      } else {
        this._setNodeVisualVisible(entry, nodeId, false);
      }
    }

    if (diffMutated) {
      this._persistDiff(key, diff);
    }
    return { regrownNodes };
  }

  _persistDiff(key, diff) {
    const harvestedEmpty = !diff.harvestedNodes || Object.keys(diff.harvestedNodes).length === 0;
    const buildEmpty = !diff.buildCells || Object.keys(diff.buildCells).length === 0;
    const terraEmpty = !diff.terraforming || Object.keys(diff.terraforming).length === 0;

    if (harvestedEmpty && buildEmpty && terraEmpty) {
      this._chunkDiffs.delete(key);
      if (this.idbStore) {
        this._trackAsync(this.idbStore.deleteChunkDiff(key));
      }
      return;
    }

    this._chunkDiffs.set(key, diff);
    if (this.idbStore) {
      this._trackAsync(this.idbStore.saveChunkDiff(key, diff));
    }
  }

  _checkIslandDiscovery(wx, wz) {
    // Check all 5 Middle-Ring islands
    for (const isl of this.layout.islands) {
      if (this._discoveredIslands.has(isl.id)) continue;
      if (Math.hypot(wx - isl.x, wz - isl.z) <= this.discoveryRadius) {
        this.markIslandDiscovered(isl, this.currentDay);
      }
    }

    // Check loaded stepping-stone & outer islands
    for (const entry of this._chunks.values()) {
      const d = entry.data;
      if (!d.islandId || !d.hasLand || this._discoveredIslands.has(d.islandId)) continue;
      if (Math.hypot(wx - d.worldOriginX, wz - d.worldOriginZ) <= this.discoveryRadius * 0.75) {
        this.markIslandDiscovered(
          {
            id: d.islandId,
            nameZh: d.islandNameZh || getBiomeDef(d.biomeId).nameZh,
            nameEn: getBiomeDef(d.biomeId).nameEn,
            biomeId: d.biomeId,
            ring: d.category,
            cx: d.cx,
            cz: d.cz,
            x: d.worldOriginX,
            z: d.worldOriginZ,
          },
          this.currentDay
        );
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Public Query & Gameplay API
  // ---------------------------------------------------------------------------

  /**
   * Unified world elevation sampler at double-precision `(wx, wz)`:
   * - Inside 3x3 core Stillwater Bay chunks: delegates to core Stillwater Bay terrain (`terrain.js`).
   * - Outside core chunks: bilinearly samples the loaded procedural chunk heightField.
   */
  getWorldElevationAt(wx, wz) {
    const { cx, cz, chunkKey: key } = worldToChunk(wx, wz);
    if (isCoreChunk(cx, cz)) {
      return this.coreElevationSampler(wx, wz);
    }
    const entry = this._chunks.get(key);
    if (entry) {
      return sampleChunkHeight(entry.data, wx, wz);
    }
    return DEEP_SEA_ELEVATION;
  }

  /**
   * Checks whether world `(wx, wz)` stands on a mounted outer-island wooden dock jetty,
   * returning the dock top surface elevation (or `null` if not on a dock).
   */
  getOuterDockElevationAt(wx, wz) {
    for (const entry of this._chunks.values()) {
      const da = entry.data?.dockAnchor;
      if (!da) continue;
      const dx = wx - da.x;
      const dz = wz - da.z;
      if (dx * dx + dz * dz > 81) continue; // fast 9m reject
      const rotY = da.rotY || 0;
      const cosR = Math.cos(rotY);
      const sinR = Math.sin(rotY);
      // Transform world offset into dock local frame (Three.js rotation.y: x' = x cos + z sin, z' = -x sin + z cos -> inverse)
      const lx = dx * cosR - dz * sinR;
      const lz = dx * sinR + dz * cosR;
      if (Math.abs(lx) <= 1.85 && lz >= -2.1 && lz <= 6.2) {
        return (da.y ?? 0.4) + 0.24;
      }
    }
    return null;
  }

  /**
   * Returns walkable elevation on loaded outer chunks (dock deck OR terrain height).
   */
  getOuterWalkableElevationAt(wx, wz) {
    const dockY = this.getOuterDockElevationAt(wx, wz);
    const groundY = this.getWorldElevationAt(wx, wz);
    return dockY !== null ? Math.max(dockY, groundY) : groundY;
  }

  /**
   * Returns true if world `(wx, wz)` outside the 3×3 core Stillwater Bay is walkable land or an outer dock.
   */
  isOuterWalkableAt(wx, wz) {
    if (this.getOuterDockElevationAt(wx, wz) !== null) return true;
    const elev = this.getWorldElevationAt(wx, wz);
    if (!Number.isFinite(elev) || elev < 0.04 || elev > 22.0) return false;
    const eps = 0.75;
    const hx = (this.getWorldElevationAt(wx + eps, wz) - this.getWorldElevationAt(wx - eps, wz)) / (eps * 2);
    const hz = (this.getWorldElevationAt(wx, wz + eps) - this.getWorldElevationAt(wx, wz - eps)) / (eps * 2);
    return Math.hypot(hx, hz) < 1.65;
  }

  /**
   * Returns all mounted outer/middle-ring island docks in current local scene coordinates
   * so `interactionSystem`, `clickToMove`, and `playerController.disembarkAtDock` work seamlessly.
   */
  getActiveOuterDocks() {
    const out = [];
    for (const entry of this._chunks.values()) {
      const da = entry.data?.dockAnchor;
      if (!da) continue;
      const rotY = da.rotY || 0;
      // Local +Z seaward axis under Three.js rotation.y = (sin(rotY), cos(rotY))
      const seaX = Math.sin(rotY);
      const seaZ = Math.cos(rotY);
      const deckY = (da.y ?? 0.42) + 0.24;

      const trigWorldX = da.x + seaX * 5.0;
      const trigWorldZ = da.z + seaZ * 5.0;
      const moorWorldX = da.x + seaX * 7.4;
      const moorWorldZ = da.z + seaZ * 7.4;
      const landWorldX = da.x + seaX * 1.4;
      const landWorldZ = da.z + seaZ * 1.4;

      const trigLocal = this.floatingOrigin.toLocal(trigWorldX, trigWorldZ);
      const moorLocal = this.floatingOrigin.toLocal(moorWorldX, moorWorldZ);
      const landLocal = this.floatingOrigin.toLocal(landWorldX, landWorldZ);

      const islandId = entry.data.middleIslandId || entry.data.biomeId || entry.key;
      const islandName =
        entry.data.middleIslandNameZh ||
        entry.data.landmarkSpec?.nameZh ||
        getBiomeDef(entry.data.biomeId)?.nameZh ||
        '外海小岛';

      out.push({
        id: `outer_dock_${da.id || entry.key}`,
        islandId,
        nameZh: `${islandName}码头`,
        islandNameZh: islandName,
        isLocal: true,
        isOuterIsland: true,
        triggerPos: new THREE.Vector3(trigLocal.x, deckY, trigLocal.z),
        boatMoorPos: new THREE.Vector3(moorLocal.x, 0, moorLocal.z),
        boatMoorYaw: Math.atan2(-seaZ, seaX),
        disembarkPos: new THREE.Vector3(landLocal.x, Math.max(deckY, this.getWorldElevationAt(landWorldX, landWorldZ)), landLocal.z),
        landmarkSpec: entry.data.landmarkSpec || null,
      });
    }
    return out;
  }

  /**
   * Finds the nearest dry outer-island beach landing spot around boat world `(wx, wz)`
   * so players can anchor & disembark onto ANY outer island (coconut sandbars, mossy reefs, etc.)!
   */
  findNearestBeachLanding(wx, wz, searchRadius = 8.5) {
    const { cx, cz } = worldToChunk(wx, wz);
    if (isCoreChunk(cx, cz)) return null;

    let best = null;
    let bestDist = Infinity;
    const dirs = 12;
    for (let step = 2.0; step <= searchRadius; step += 1.6) {
      for (let i = 0; i < dirs; i++) {
        const ang = (i / dirs) * Math.PI * 2;
        const tx = wx + Math.cos(ang) * step;
        const tz = wz + Math.sin(ang) * step;
        const tc = worldToChunk(tx, tz);
        if (isCoreChunk(tc.cx, tc.cz)) continue;
        const elev = this.getWorldElevationAt(tx, tz);
        if (elev >= 0.24 && elev <= 4.5 && this.isOuterWalkableAt(tx, tz)) {
          if (step < bestDist) {
            bestDist = step;
            const chunkEntry = this._chunks.get(tc.chunkKey);
            const islandName =
              chunkEntry?.data?.middleIslandNameZh ||
              getBiomeDef(chunkEntry?.data?.biomeId)?.nameZh ||
              '远海无人岛';
            const landLocal = this.floatingOrigin.toLocal(tx, tz);
            // Moor neatly in the shallow surf 2.2m–3.4m seaward of the dry beach spot so re-boarding is ALWAYS effortless!
            const outLen = Math.hypot(wx - tx, wz - tz) || 1;
            const seaDirX = (wx - tx) / outLen;
            const seaDirZ = (wz - tz) / outLen;
            let moorWorldX = tx + seaDirX * 2.6;
            let moorWorldZ = tz + seaDirZ * 2.6;
            for (let mStep = 1.8; mStep <= 3.6; mStep += 0.45) {
              const candX = tx + seaDirX * mStep;
              const candZ = tz + seaDirZ * mStep;
              if (this.getWorldElevationAt(candX, candZ) <= -0.16) {
                moorWorldX = candX;
                moorWorldZ = candZ;
                break;
              }
            }
            const boatLocal = this.floatingOrigin.toLocal(moorWorldX, moorWorldZ);
            best = {
              id: `outer_beach_${tc.chunkKey}`,
              islandId: chunkEntry?.data?.middleIslandId || chunkEntry?.data?.biomeId || tc.chunkKey,
              nameZh: `${islandName}浅滩`,
              islandNameZh: islandName,
              isLocal: true,
              isOuterIsland: true,
              triggerPos: new THREE.Vector3(landLocal.x, elev + 0.3, landLocal.z),
              boatMoorPos: new THREE.Vector3(boatLocal.x, 0, boatLocal.z),
              boatMoorYaw: Math.atan2(-(tz - wz), tx - wx),
              disembarkPos: new THREE.Vector3(landLocal.x, elev + 0.05, landLocal.z),
              distance: step,
            };
          }
        }
      }
      if (best) break;
    }
    return best;
  }

  /**
   * Returns all currently mounted Whitecliff / Middle-Ring landmarks in local coords
   * (used for blacksmith Lao Tong foundry `[E]` interaction on Whitecliff Quarry Isle!).
   */
  getActiveOuterLandmarks() {
    const out = [];
    for (const entry of this._chunks.values()) {
      const lm = entry.data?.landmarkSpec;
      if (!lm) continue;
      const local = this.floatingOrigin.toLocal(lm.x, lm.z);
      out.push({
        ...lm,
        chunkKey: entry.key,
        islandId: entry.data.middleIslandId || entry.data.biomeId,
        islandNameZh: entry.data.middleIslandNameZh || getBiomeDef(entry.data.biomeId)?.nameZh || lm.nameZh,
        localPos: new THREE.Vector3(local.x, lm.y ?? 1.2, local.z),
      });
    }
    return out;
  }

  /**
   * Returns all currently harvestable (non-depleted or regrown) resource nodes within `radius`
   * of world `(wx, wz)`, sorted from nearest to farthest.
   */
  getNearbyResources(wx, wz, radius = 12, currentDay = this.currentDay) {
    const r = Math.max(0, Number(radius) || 0);
    const r2 = r * r;
    const results = [];

    for (const entry of this._chunks.values()) {
      const { data } = entry;
      // Quick chunk AABB reject
      if (
        wx + r < data.minX ||
        wx - r > data.minX + CHUNK_SIZE ||
        wz + r < data.minZ ||
        wz - r > data.minZ + CHUNK_SIZE
      ) {
        continue;
      }

      const diff = this._chunkDiffs.get(entry.key);
      const harvestedMap = diff?.harvestedNodes || null;

      for (const node of data.resources) {
        if (harvestedMap && harvestedMap[node.id]) {
          const regrowDay = Number(harvestedMap[node.id].regrowDay);
          if (Number.isFinite(regrowDay) && currentDay < regrowDay) {
            continue;
          }
        }
        const dx = node.x - wx;
        const dz = node.z - wz;
        const dist2 = dx * dx + dz * dz;
        if (dist2 <= r2) {
          results.push({
            ...node,
            chunkKey: entry.key,
            distance: Math.round(Math.sqrt(dist2) * 1000) / 1000,
            regrowDay: null,
          });
        }
      }
    }

    results.sort((a, b) => a.distance - b.distance);
    return results;
  }

  /**
   * Harvests a world resource node, records its `regrowDay` in the sparse chunk diff,
   * updates the InstancedMesh visual, and persists to `idbStore` (if attached).
   */
  harvestResourceNode(key, nodeId, currentDay = this.currentDay) {
    const ck = String(key);
    const entry = this._chunks.get(ck);
    if (!entry) {
      return { ok: false, reason: 'chunk_not_loaded', chunkKey: ck, nodeId };
    }
    const node = entry.nodesById.get(nodeId);
    if (!node) {
      return { ok: false, reason: 'node_not_found', chunkKey: ck, nodeId };
    }

    let diff = this._chunkDiffs.get(ck);
    if (!diff) {
      diff = {
        chunkKey: ck,
        cx: entry.data.cx,
        cz: entry.data.cz,
        harvestedNodes: {},
      };
    }
    if (!diff.harvestedNodes) diff.harvestedNodes = {};

    const existing = diff.harvestedNodes[nodeId];
    if (existing && currentDay < existing.regrowDay) {
      return {
        ok: false,
        reason: 'already_harvested',
        chunkKey: ck,
        nodeId,
        regrowDay: existing.regrowDay,
      };
    }

    const regrowDays = Number.isFinite(node.regrowDays) ? node.regrowDays : 3;
    const regrowDay = currentDay + regrowDays;

    diff.harvestedNodes[nodeId] = {
      harvestedDay: currentDay,
      regrowDay,
      nodeKind: node.nodeKind,
    };

    this._setNodeVisualVisible(entry, nodeId, false);
    this._persistDiff(ck, diff);

    return {
      ok: true,
      chunkKey: ck,
      nodeId,
      nodeKind: node.nodeKind,
      resourceType: node.resourceType,
      nameZh: node.nameZh,
      tool: node.tool,
      drops: node.drops.map((d) => ({ ...d })),
      harvestedDay: currentDay,
      regrowDay,
    };
  }

  /**
   * Advances the manager's game day, regrowing all harvested nodes whose `regrowDay <= newDay`
   * and pruning expired entries from chunk diffs (shrinking persistence size cleanly).
   */
  advanceDay(newDay) {
    this.currentDay = Math.max(1, Number(newDay) || this.currentDay);
    const regrownNodes = [];

    // Update mounted chunks (restores visuals + cleans diffs)
    for (const key of this._chunks.keys()) {
      const res = this._applyDiffToMountedChunk(key, this.currentDay);
      if (res.regrownNodes.length) {
        regrownNodes.push(...res.regrownNodes);
      }
    }

    // Also prune expired regrowth entries from currently unloaded cached diffs
    for (const [key, diff] of [...this._chunkDiffs.entries()]) {
      if (this._chunks.has(key) || !diff?.harvestedNodes) continue;
      let mutated = false;
      for (const [nodeId, state] of Object.entries(diff.harvestedNodes)) {
        if (Number.isFinite(state?.regrowDay) && this.currentDay >= state.regrowDay) {
          delete diff.harvestedNodes[nodeId];
          regrownNodes.push({ chunkKey: key, nodeId, regrowDay: state.regrowDay });
          mutated = true;
        }
      }
      if (mutated) {
        this._persistDiff(key, diff);
      }
    }

    return {
      day: this.currentDay,
      regrownCount: regrownNodes.length,
      regrownNodes,
    };
  }

  /**
   * Applies an external or loaded chunk diff onto `chunkKey`.
   */
  applyChunkDiff(key, diff, currentDay = this.currentDay) {
    const ck = String(key);
    if (!diff || typeof diff !== 'object') return;
    this._chunkDiffs.set(ck, {
      ...diff,
      chunkKey: ck,
      harvestedNodes: { ...(diff.harvestedNodes || {}) },
    });
    if (this._chunks.has(ck)) {
      this._applyDiffToMountedChunk(ck, currentDay);
    }
  }

  getChunkDiff(key) {
    return this._chunkDiffs.get(String(key)) || null;
  }

  /**
   * Marks an island discovered and persists the discovery list if `idbStore` is attached.
   */
  markIslandDiscovered(islandMeta, day = this.currentDay, { persist = true } = {}) {
    if (!islandMeta || !islandMeta.id) return null;
    if (this._discoveredIslands.has(islandMeta.id)) {
      return this._discoveredIslands.get(islandMeta.id);
    }
    const record = {
      id: islandMeta.id,
      nameZh: islandMeta.nameZh || islandMeta.id,
      nameEn: islandMeta.nameEn || islandMeta.id,
      biomeId: islandMeta.biomeId || islandMeta.id,
      ring: islandMeta.ring || 'outer',
      cx: islandMeta.cx ?? 0,
      cz: islandMeta.cz ?? 0,
      x: islandMeta.x ?? 0,
      z: islandMeta.z ?? 0,
      discoveredDay: day,
    };
    this._discoveredIslands.set(record.id, record);
    if (persist && this.idbStore) {
      this._trackAsync(
        this.idbStore.setMetaValue('discoveredIslands', this.getDiscoveredIslands())
      );
    }
    return record;
  }

  /**
   * Returns all discovered islands (always starting with Stillwater Bay).
   */
  getDiscoveredIslands() {
    return [...this._discoveredIslands.values()];
  }

  getChunk(cx, cz) {
    return this._chunks.get(chunkKey(cx, cz)) || null;
  }

  getChunkByKey(key) {
    return this._chunks.get(String(key)) || null;
  }

  getLoadedChunkKeys() {
    return [...this._chunks.keys()];
  }

  getStats() {
    return {
      worldSeed: this.worldSeed,
      activeChunks: this._chunks.size,
      windowRadius: this.windowRadius,
      cachedDiffs: this._chunkDiffs.size,
      discoveredIslands: this._discoveredIslands.size,
      origin: this.floatingOrigin.getOffset(),
      ...this._stats,
    };
  }

  /**
   * Disposes all mounted chunks, shared geometries/materials, worker thread, and rebase hook.
   */
  dispose() {
    if (this._unsubRebase) {
      this._unsubRebase();
      this._unsubRebase = null;
    }
    if (this._worker) {
      this._worker.terminate();
      this._worker = null;
    }
    for (const key of [...this._chunks.keys()]) {
      this._unmountChunk(key);
    }
    for (const geo of Object.values(this._nodeGeometries)) {
      geo.dispose();
    }
    this._terrainMaterial.dispose();
    this._nodeMaterial.dispose();
    if (this.scene && typeof this.scene.remove === 'function') {
      this.scene.remove(this.root);
    }
  }
}

export function createChunkManager(options = {}) {
  return new ChunkManager(options);
}

export default ChunkManager;
