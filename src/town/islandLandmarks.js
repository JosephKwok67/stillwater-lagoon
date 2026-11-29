import * as THREE from 'three';
import { getWorldElevation } from '../terrain.js';
import { isIslandDataReady, getIslandLots } from '../world/islandData.js';
import { meadowUniforms } from '../grass.js';
import { buildInstancedSmoke } from './foliageAndProps.js';

/**
 * v2.0 Stillwater Isle Landmarks, Rotating Windmill, Sailing Merchant Schooners,
 * GPU-Instanced Golden Terraced Wheat Waves & Interactive [E] Preview Signposts.
 */

export const LANDMARK_LOT_TO_GLB = {
  grand_market_hall: 'landmark_grand_market',
  town_hall: 'landmark_town_hall',
  seaside_tavern: 'landmark_seaside_tavern',
  windmill_mill: 'landmark_windmill_mill',
  customs_wharf: 'landmark_customs_wharf',
  smokehouse_cannery: 'landmark_smokehouse_cannery',
  shipyard_guild: 'landmark_shipyard_guild',
};

const VACANT_WORKSHOP_3D_META = {
  vacant_east: {
    glbKey: 'workshop_timber_salt',
    scale: 0.97,
    lightOffset: [0.2, 2.3, 2.1],
    lightColor: 0xffcf77,
    lightBase: 1.25,
    smokeOffsets: [],
  },
  vacant_farm: {
    glbKey: 'workshop_artisan_bakery',
    scale: 1.0,
    lightOffset: [2.25, 1.15, 2.05],
    lightColor: 0xff9b42,
    lightBase: 1.45,
    smokeOffsets: [[2.25, 5.08, 0.78]],
  },
  vacant_west: {
    glbKey: 'workshop_glass_pearl',
    scale: 1.0,
    lightOffset: [-2.12, 1.1, 1.95],
    lightColor: 0xff8f3d,
    lightBase: 1.4,
    smokeOffsets: [[-2.12, 4.02, 1.01]],
  },
  vacant_industry: {
    glbKey: 'workshop_provision_depot',
    scale: 1.0,
    lightOffset: [0.1, 2.5, 2.1],
    lightColor: 0xffd47d,
    lightBase: 1.3,
    smokeOffsets: [],
  },
};

const LANDMARK_META = {
  grand_market_hall: {
    nameZh: '静水中央市集交易所',
    portrait: 'npc_exchange',
    mood: 'happy',
    previewZh:
      '「静水中央市集交易所」已落成！红白篷下每日晨昏挂牌 18 种岛屿货品行情，静水经济体系上线后即可在此低买高卖、签约供货。',
    lightOffset: [0, 3.3, 2.4],
    lightColor: 0xffd27d,
    lightBase: 1.5,
    lightDist: 14,
    smokeOffsets: [],
    signLocalOffset: [2.75, 4.05],
  },
  town_hall: {
    nameZh: '岛屿自治议事堂',
    portrait: 'npc_mayor',
    mood: 'happy',
    previewZh:
      '「岛屿自治议事堂」庄严落成！青蓝瓦顶与海锚蓝旗下将受理静水宪章、自由港法令与四处待建工坊的兴建审批。',
    lightOffset: [0, 3.0, 2.1],
    lightColor: 0xffd68a,
    lightBase: 1.3,
    lightDist: 12,
    smokeOffsets: [[-1.85, 5.45, -1.03]],
    signLocalOffset: [0, 3.7],
  },
  seaside_tavern: {
    nameZh: '海滨小酒馆与料理屋',
    portrait: 'npc_chef',
    mood: 'happy',
    previewZh:
      '「海滨小酒馆与料理屋」飘出淡淡鱼汤香！后续将用本岛鲜鱼、黄金麦与樱桃番茄烹制招牌海鲜浓汤与旅人套餐。',
    lightOffset: [0.2, 2.6, 2.1],
    lightColor: 0xffc86b,
    lightBase: 1.35,
    lightDist: 12,
    smokeOffsets: [[1.86, 4.45, -1.34]],
    signLocalOffset: [0, 3.35],
  },
  windmill_mill: {
    nameZh: '向阳风车磨坊',
    portrait: 'npc_artisan',
    mood: 'happy',
    previewZh:
      '「向阳风车磨坊」正迎着西谷海风缓缓转动！四层向阳梯田的黄金麦收获后，将送入这里磨成面粉并烘焙手工海风面包。',
    lightOffset: [0, 2.8, 2.1],
    lightColor: 0xffd888,
    lightBase: 1.2,
    lightDist: 11,
    smokeOffsets: [],
    signLocalOffset: [1.45, 2.55],
  },
  customs_wharf: {
    nameZh: '东港海关货栈与吊臂码头',
    portrait: 'npc_harbormaster',
    mood: 'happy',
    previewZh:
      '「东港海关货栈与吊臂码头」已就位！深水泊位可停靠远洋双桅贸易商船，后续将在此清关装卸、开启群岛跨海商路。',
    lightOffset: [0.3, 2.8, 2.2],
    lightColor: 0xffcf77,
    lightBase: 1.45,
    lightDist: 15,
    smokeOffsets: [
      [-1.7, 4.82, -0.5],
      [0.65, 4.82, -0.5],
    ],
    signLocalOffset: [-4.1, -0.4],
  },
  smokehouse_cannery: {
    nameZh: '海盐烟熏与罐头工坊',
    portrait: 'npc_market',
    mood: 'neutral',
    previewZh:
      '「海盐烟熏与罐头工坊」红砖炉膛暖意融融！今后能将富余海鱼加工成高价耐储存的烟熏鱼与海鲜玻璃罐头出口外岛。',
    lightOffset: [0.95, 1.0, 1.55],
    lightColor: 0xff8f3d,
    lightBase: 1.4,
    lightDist: 10,
    smokeOffsets: [[0.97, 4.28, 1.08]],
    signLocalOffset: [-0.8, 2.95],
  },
  shipyard_guild: {
    nameZh: '造船与绳索工坊',
    portrait: 'npc_artisan',
    mood: 'happy',
    previewZh:
      '「造船与绳索工坊」的木架船肋已搭好！未来可利用北峰杉木与亚麻缆绳，打造载货更稳、航速更快的海岛商船与远洋渔船。',
    lightOffset: [-0.8, 2.6, 2.2],
    lightColor: 0xffd27a,
    lightBase: 1.25,
    lightDist: 12,
    smokeOffsets: [],
    signLocalOffset: [-0.9, 3.25],
  },
};

/**
 * Builds a single low-poly organic golden wheat cluster (3 arched blades + plump golden wheat ears)
 * so all 4 sunlit West Valley terraces render as ONE single GPU-instanced draw call with rolling wind waves!
 */
function createWheatClusterGeometry() {
  const positions = [];
  const normals = [];
  const colors = [];
  const indices = [];

  const rootCol = new THREE.Color(0x989e36);
  const stalkCol = new THREE.Color(0xe0aa32);
  const earCol = new THREE.Color(0xf9d558);
  const tipCol = new THREE.Color(0xfff1a6);

  const stalkSpecs = [
    { ox: -0.07, oz: -0.04, leanX: -0.09, leanZ: 0.05, h: 0.64, yaw: 0.25 },
    { ox: 0.06, oz: -0.05, leanX: 0.08, leanZ: -0.04, h: 0.74, yaw: 2.15 },
    { ox: 0.01, oz: 0.07, leanX: 0.05, leanZ: 0.09, h: 0.69, yaw: 4.18 },
  ];

  let vBase = 0;
  for (const s of stalkSpecs) {
    const ca = Math.cos(s.yaw);
    const sa = Math.sin(s.yaw);
    // 4 vertical tiers: root -> mid stalk -> plump wheat head -> golden tip
    const tiers = [
      { t: 0.0, w: 0.042, col: rootCol },
      { t: 0.56, w: 0.036, col: stalkCol },
      { t: 0.80, w: 0.072, col: earCol },
      { t: 1.0, w: 0.012, col: tipCol },
    ];
    for (let k = 0; k < tiers.length; k++) {
      const tr = tiers[k];
      const y = tr.t * s.h;
      const bend = tr.t * tr.t;
      const cx = s.ox + s.leanX * bend;
      const cz = s.oz + s.leanZ * bend;
      const dx = ca * tr.w;
      const dz = sa * tr.w;

      positions.push(cx - dx, y, cz - dz);
      positions.push(cx + dx, y, cz + dz);
      normals.push(-sa * 0.25, 0.94, ca * 0.25);
      normals.push(-sa * 0.25, 0.94, ca * 0.25);
      colors.push(tr.col.r, tr.col.g, tr.col.b);
      colors.push(tr.col.r, tr.col.g, tr.col.b);
    }

    for (let seg = 0; seg < 3; seg++) {
      const i0 = vBase + seg * 2;
      const i1 = i0 + 1;
      const i2 = i0 + 2;
      const i3 = i0 + 3;
      indices.push(i0, i1, i2, i1, i3, i2);
    }
    vBase += 8;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeBoundingSphere();
  return geo;
}

/**
 * Populates all 4 western farmland terraces (`terrace_01`..`terrace_04`) with a single
 * lush GPU-instanced wave of sunlit golden wheat swaying smoothly with the island breeze!
 */
function buildTerracedWheatWaves(inlandVisualGroup, islandLots, rng) {
  const terraces = islandLots?.farmlandTerraces;
  if (!Array.isArray(terraces) || !terraces.length) return null;

  const vacantFarm = islandLots?.buildingLots?.find((b) => b.id === 'vacant_farm');
  const vfX = vacantFarm ? vacantFarm.position[0] : -51;
  const vfZ = vacantFarm ? vacantFarm.position[2] : -56;

  const spots = [];
  for (const t of terraces) {
    const [cx, , cz] = t.position;
    const rot = t.rotY || 0;
    const cosR = Math.cos(rot);
    const sinR = Math.sin(rot);
    const halfW = Math.max(1.2, (t.size[0] || 16) * 0.5 - 0.65);
    const halfD = Math.max(1.0, (t.size[1] || 5.6) * 0.5 - 0.55);

    const stepX = 0.56;
    const stepZ = 0.52;
    for (let lx = -halfW; lx <= halfW; lx += stepX) {
      for (let lz = -halfD; lz <= halfD; lz += stepZ) {
        const jx = lx + (rng() - 0.5) * 0.36;
        const jz = lz + (rng() - 0.5) * 0.32;
        const wx = cx + jx * cosR + jz * sinR;
        const wz = cz - jx * sinR + jz * cosR;
        // Keep clean margin around the vacant farm construction lot
        if (Math.hypot(wx - vfX, wz - vfZ) < 5.0) continue;
        const wy = getWorldElevation(wx, wz);
        if (wy < 1.2) continue;
        spots.push({
          x: wx,
          y: wy - 0.03,
          z: wz,
          rotY: rng() * Math.PI * 2,
          scale: 0.92 + rng() * 0.34,
          tint: 0.94 + rng() * 0.14,
        });
      }
    }
  }
  if (!spots.length) return null;

  const wheatGeo = createWheatClusterGeometry();
  const wheatMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.88,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });

  wheatMat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = meadowUniforms.uTime;
    shader.uniforms.uWindDir = meadowUniforms.uWindDir;
    shader.uniforms.uWindStrength = meadowUniforms.uWindStrength;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uTime;
        uniform vec2 uWindDir;
        uniform float uWindStrength;
        varying float vWheatGust;
        `
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        {
          float hW = clamp(position.y / 0.74, 0.0, 1.0);
          vec2 wp = vec2(0.0);
          #ifdef USE_INSTANCING
            wp = vec2(instanceMatrix[3][0], instanceMatrix[3][2]);
          #endif
          float gustWave = sin(dot(wp, vec2(0.24, 0.18)) - uTime * 2.05) * 0.5 + 0.5;
          float flutter = sin(uTime * 3.2 + wp.x * 1.1 + wp.y * 0.9) * 0.32;
          float lean = (0.09 + gustWave * 0.14 + flutter * 0.05) * uWindStrength * hW * hW;
          transformed.x += uWindDir.x * lean;
          transformed.z += uWindDir.y * lean;
          transformed.y -= abs(lean) * 0.24 * hW;
          vWheatGust = gustWave * hW;
        }
        `
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vWheatGust;')
      .replace(
        '#include <normal_fragment_begin>',
        `#include <normal_fragment_begin>
        // Keep back-facing wheat blades softly sky-lit (translucent Ghibli wheat, zero black backface flip!)
        normal = normalize(vNormal);
        `
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        // Rolling golden sun-crest shimmer as wind sweeps across the terraced wheat!
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.16, 1.11, 0.92), vWheatGust * 0.58);
        `
      );
  };
  wheatMat.customProgramCacheKey = () => 'golden_terraced_wheat_v2';

  const inst = new THREE.InstancedMesh(wheatGeo, wheatMat, spots.length);
  inst.name = 'WestValley_GoldenWheat';
  inst.castShadow = false;
  inst.receiveShadow = true;

  const dummy = new THREE.Object3D();
  const cTmp = new THREE.Color();
  for (let i = 0; i < spots.length; i++) {
    const p = spots[i];
    dummy.position.set(p.x, p.y, p.z);
    dummy.rotation.set(0, p.rotY, 0);
    dummy.scale.set(p.scale, p.scale * (0.94 + (i % 5) * 0.03), p.scale);
    dummy.updateMatrix();
    inst.setMatrixAt(i, dummy.matrix);
    cTmp.setRGB(p.tint, p.tint * 0.99, p.tint * 0.94);
    inst.setColorAt(i, cTmp);
  }
  inst.instanceMatrix.needsUpdate = true;
  if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
  inlandVisualGroup.add(inst);
  return inst;
}

/**
 * Helper to create a compact wooden preview signpost in front of each v2.0 landmark.
 */
function buildLandmarkSignpost(darkTimberMat, timberMat) {
  const grp = new THREE.Group();
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.062, 1.22, 7), darkTimberMat);
  post.position.y = 0.61;
  post.castShadow = true;
  const board = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.44, 0.08), timberMat);
  board.position.y = 1.06;
  board.castShadow = true;
  const cap = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.07, 0.14), darkTimberMat);
  cap.position.y = 1.3;
  cap.castShadow = true;
  grp.add(post, board, cap);
  return grp;
}

export function buildIslandLandmarksSystem({
  inlandVisualGroup,
  shoreWaterGroup,
  darkTimberMat,
  timberMat,
  addLandCollider,
  warmLights,
  extraWindowMats,
  vacantLotPads = {},
  rng,
}) {
  const useFullIsland = isIslandDataReady();
  const islandLots = useFullIsland ? getIslandLots() : null;

  const landmarkGroup = new THREE.Group();
  landmarkGroup.name = 'IslandV2_Landmarks';
  inlandVisualGroup.add(landmarkGroup);

  const schoonerGroup = new THREE.Group();
  schoonerGroup.name = 'EastHarbor_MerchantSchooners';
  shoreWaterGroup.add(schoonerGroup);

  const landmarkAnchors = [];
  const schoonerWaterColliders = [];
  const animatedWindmills = [];
  const schoonerEntries = [];
  let landmarkSmokeSystem = null;
  let workshopGlbCache = {};
  let pendingBuiltWorkshops = {};
  const spawnedWorkshops = {};
  const workshopSmokeSystems = [];
  const popInAnims = [];

  if (!useFullIsland || !islandLots) {
    return {
      landmarkAnchors,
      schoonerWaterColliders,
      attachIslandLandmarkGlbs() {
        return false;
      },
      attachVacantWorkshopGlbs() {
        return false;
      },
      syncBuiltWorkshops() {
        return false;
      },
      attachMerchantSchoonerGlb() {
        return false;
      },
      update() {},
    };
  }

  // 1. Immediately spawn lush GPU-instanced Golden Wheat Waves on all 4 West Valley terraces!
  buildTerracedWheatWaves(inlandVisualGroup, islandLots, rng);

  // 2. Pre-register building footprints (colliders) & cozy [E] preview signposts for all 7 landmarks
  const landmarkLots = (islandLots.buildingLots || []).filter((lot) => lot.state === 'landmark');
  const lotSmokeSources = [];

  for (const lot of landmarkLots) {
    const [lx, , lz] = lot.position;
    const ly = getWorldElevation(lx, lz);
    const rot = lot.rotY || 0;
    const [lw, ld] = lot.size || [6, 5];
    const meta = LANDMARK_META[lot.id];

    // Multi-circle solid building collider along rotated footprint so player & dog never clip walls!
    const cosR = Math.cos(rot);
    const sinR = Math.sin(rot);
    if (lw > ld * 1.25) {
      const r = ld * 0.48;
      const dx = Math.max(0.4, lw * 0.5 - r * 0.72);
      for (const sx of [-dx, 0, dx]) {
        addLandCollider({ x: lx + sx * cosR, z: lz - sx * sinR, radius: r });
      }
    } else {
      addLandCollider({ x: lx, z: lz, radius: Math.max(lw, ld) * 0.46 });
    }

    // Cozy [E] preview signpost offset neatly in front of each landmark entrance (local +Z, auto-kept on dry ground)
    if (meta) {
      const [sox, soz] = meta.signLocalOffset;
      let sx = lx + sox * cosR + soz * sinR;
      let sz = lz - sox * sinR + soz * cosR;
      let sy = getWorldElevation(sx, sz);
      if (sy < 0.55) {
        sx = lx + sox * cosR - soz * sinR;
        sz = lz - sox * sinR - soz * cosR;
        sy = getWorldElevation(sx, sz);
      }

      const sign = buildLandmarkSignpost(darkTimberMat, timberMat);
      sign.position.set(sx, sy, sz);
      sign.rotation.y = rot;
      inlandVisualGroup.add(sign);
      addLandCollider({ x: sx, z: sz, radius: 0.32 });

      landmarkAnchors.push({
        id: lot.id,
        nameZh: meta.nameZh,
        portrait: meta.portrait,
        mood: meta.mood,
        previewZh: meta.previewZh,
        pos: new THREE.Vector3(sx, sy + 0.95, sz),
      });

      // Collect chimney smoke world positions (transformed by building rotation!)
      for (const [cx, cy, cz] of meta.smokeOffsets || []) {
        lotSmokeSources.push(
          new THREE.Vector3(lx + cx * cosR + cz * sinR, ly + cy, lz - cx * sinR + cz * cosR)
        );
      }

      // Register warm dusk/night architectural accent light
      if (meta.lightOffset) {
        const [ox, oy, oz] = meta.lightOffset;
        const pt = new THREE.PointLight(meta.lightColor, meta.lightBase, meta.lightDist, 1.6);
        pt.position.set(lx + ox * cosR + oz * sinR, ly + oy, lz - ox * sinR + oz * cosR);
        inlandVisualGroup.add(pt);
        warmLights.push({ light: pt, base: meta.lightBase, essential: false });
      }
    }
  }

  // Single-draw-call GPU instanced chimney smoke for Town Hall, Tavern, Customs Wharf & Smokehouse!
  if (lotSmokeSources.length) {
    landmarkSmokeSystem = buildInstancedSmoke({
      inlandVisualGroup,
      smokeSources: lotSmokeSources,
      rng,
    });
  }

  function attachIslandLandmarkGlbs(landmarkMap) {
    if (!landmarkMap) return false;
    let placed = 0;

    for (const lot of landmarkLots) {
      const glbKey = LANDMARK_LOT_TO_GLB[lot.id];
      const asset = glbKey ? landmarkMap[glbKey] : null;
      if (!asset?.model) continue;

      const [lx, , lz] = lot.position;
      const ly = getWorldElevation(lx, lz);
      const rot = lot.rotY || 0;

      const inst = asset.model.clone();
      inst.name = `Landmark_${lot.id}`;
      inst.position.set(lx, ly, lz);
      inst.rotation.y = rot;
      landmarkGroup.add(inst);

      if (asset.windowMat && !extraWindowMats.includes(asset.windowMat)) {
        extraWindowMats.push(asset.windowMat);
      }

      // Hook up rotating Windmill_Blades pivot cleanly on the cloned instance!
      if (lot.id === 'windmill_mill') {
        let bladesNode = null;
        inst.traverse((ch) => {
          if (ch.isMesh && /windmill_blades/i.test(ch.name || '')) {
            bladesNode = ch;
          }
        });
        if (bladesNode) {
          animatedWindmills.push({ node: bladesNode, speed: 0.44 });
        }
      }
      placed++;
    }
    return placed > 0;
  }

  function syncBuiltWorkshops(builtMap = {}, { instant = false } = {}) {
    pendingBuiltWorkshops = builtMap || {};
    let placed = 0;

    for (const [lotId, meta] of Object.entries(VACANT_WORKSHOP_3D_META)) {
      if (!pendingBuiltWorkshops[lotId]) continue;
      if (spawnedWorkshops[lotId]) continue;

      const asset = workshopGlbCache[meta.glbKey];
      const padRec = vacantLotPads[lotId];
      if (!asset?.model || !padRec) continue;

      // Permanently replace the wooden-fenced dirt pad with the live baked 3D workshop!
      if (padRec.padGroup) padRec.padGroup.visible = false;

      const { x: lx, y: ly, z: lz, rot, size } = padRec;
      const inst = asset.model.clone();
      inst.name = `BuiltWorkshop_${lotId}`;
      inst.position.set(lx, ly, lz);
      inst.rotation.y = rot;
      const targetScale = meta.scale || 1.0;
      inst.scale.setScalar(instant ? targetScale : 0.08);
      landmarkGroup.add(inst);
      spawnedWorkshops[lotId] = inst;

      if (!instant) {
        popInAnims.push({ node: inst, targetScale, elapsed: 0, dur: 0.62 });
      }

      if (asset.windowMat && !extraWindowMats.includes(asset.windowMat)) {
        extraWindowMats.push(asset.windowMat);
      }

      // Add solid multi-circle land collider along the workshop footprint
      const cosR = Math.cos(rot);
      const sinR = Math.sin(rot);
      const [lw, ld] = size || [7.2, 5.8];
      const r = ld * 0.44;
      const dx = Math.max(0.4, lw * 0.44 - r * 0.65);
      for (const sx of [-dx, 0, dx]) {
        addLandCollider({ x: lx + sx * cosR, z: lz - sx * sinR, radius: r });
      }

      // Add warm hearth / lantern point light for dusk & Starry Night glow
      if (meta.lightOffset) {
        const [ox, oy, oz] = meta.lightOffset;
        const pt = new THREE.PointLight(meta.lightColor || 0xffcf77, meta.lightBase || 1.3, 12, 1.6);
        pt.position.set(lx + ox * cosR + oz * sinR, ly + oy, lz - ox * sinR + oz * cosR);
        inlandVisualGroup.add(pt);
        warmLights.push({ light: pt, base: meta.lightBase || 1.3, essential: false });
      }

      // Spawn cozy rising chimney / kiln smoke plume if workshop has a chimney
      if (meta.smokeOffsets?.length) {
        const sources = meta.smokeOffsets.map(
          ([cx, cy, cz]) => new THREE.Vector3(lx + cx * cosR + cz * sinR, ly + cy, lz - cx * sinR + cz * cosR)
        );
        workshopSmokeSystems.push(buildInstancedSmoke({ inlandVisualGroup, smokeSources: sources, rng }));
      }
      placed++;
    }
    return placed > 0;
  }

  function attachVacantWorkshopGlbs(workshopMap) {
    if (!workshopMap) return false;
    workshopGlbCache = { ...workshopGlbCache, ...workshopMap };
    for (const asset of Object.values(workshopGlbCache)) {
      if (asset?.windowMat && !extraWindowMats.includes(asset.windowMat)) {
        extraWindowMats.push(asset.windowMat);
      }
    }
    syncBuiltWorkshops(pendingBuiltWorkshops, { instant: true });
    return true;
  }

  function attachMerchantSchoonerGlb(asset) {
    if (!asset?.model) return false;
    while (schoonerGroup.children.length > 0) {
      schoonerGroup.remove(schoonerGroup.children[0]);
    }
    schoonerEntries.length = 0;
    schoonerWaterColliders.length = 0;

    if (asset.windowMat && !extraWindowMats.includes(asset.windowMat)) {
      extraWindowMats.push(asset.windowMat);
    }

    const berths = islandLots.merchantBerths || [];

    // Helper to extract cloned Ship_Sails & add cozy masthead lantern
    const spawnSchooner = (name, x, z, yaw, isMoored) => {
      const root = new THREE.Group();
      root.name = name;
      const model = asset.model.clone();
      root.add(model);

      let sailsNode = null;
      model.traverse((ch) => {
        if (ch.isMesh && /ship_sails/i.test(ch.name || '')) {
          sailsNode = ch;
        }
      });

      // Warm nautical lantern on foremast/cabin for magical Starry Night harbor reflection
      const lan = new THREE.PointLight(0xffcb66, 1.35, 13, 1.5);
      lan.position.set(-1.6, 2.25, 0);
      root.add(lan);
      warmLights.push({ light: lan, base: 1.35, essential: false });

      root.position.set(x, 0.04, z);
      root.rotation.y = yaw;
      schoonerGroup.add(root);

      if (isMoored) {
        // Two hull water colliders so player's rowboat glides cleanly around the moored schooner
        const c = Math.cos(yaw);
        const s = Math.sin(yaw);
        schoonerWaterColliders.push(
          { x: x + 1.55 * c, z: z - 1.55 * s, radius: 1.75 },
          { x: x - 1.55 * c, z: z + 1.55 * s, radius: 1.75 }
        );
      }
      return { root, sailsNode };
    };

    // 1. Moored Trade Schooner ("海风贸易号") gently bobbing alongside Customs Wharf Berth 01
    if (berths[0]) {
      const b0 = berths[0];
      const [bx, , bz] = b0.position;
      // Bow points +X locally; yaw = +PI/2 points bow North along the wharf face
      const yaw = Math.PI * 0.52;
      const { root, sailsNode } = spawnSchooner('Schooner_Berth01_Moored', bx, bz, yaw, true);
      if (sailsNode) {
        // Neatly semi-furled while loading crates under the Customs Wharf crane
        sailsNode.scale.set(0.96, 0.34, 0.85);
      }
      schoonerEntries.push({
        kind: 'moored',
        root,
        sailsNode,
        baseX: bx,
        baseZ: bz,
        baseYaw: yaw,
        phase: 0.4,
      });
    }

    // 2. Actively Sailing & Docking Schooner ("曙光远航号") gliding along Berth 02 approachWaypoints!
    if (berths[1] && Array.isArray(berths[1].approachWaypoints) && berths[1].approachWaypoints.length >= 2) {
      const pts = berths[1].approachWaypoints.map(([wx, , wz]) => new THREE.Vector3(wx, 0, wz));
      const curve = new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.45);
      // Start gracefully mid-approach entering East Deepwater Harbor so players spot her immediately!
      const startPt = curve.getPoint(0.76);
      const startTan = curve.getTangent(0.76);
      const startYaw = Math.atan2(-startTan.z, startTan.x);
      const { root, sailsNode } = spawnSchooner(
        'Schooner_Berth02_Sailing',
        startPt.x,
        startPt.z,
        startYaw,
        false
      );
      schoonerEntries.push({
        kind: 'route',
        root,
        sailsNode,
        curve,
        cycleSec: 96.0,
        startOffsetSec: 26.0, // Starts already cruising gracefully inside East Harbor view!
        phase: 2.1,
      });
    }

    return true;
  }

  const ptTmp = new THREE.Vector3();
  const tanTmp = new THREE.Vector3();

  return {
    landmarkAnchors,
    schoonerWaterColliders,
    attachIslandLandmarkGlbs,
    attachVacantWorkshopGlbs,
    syncBuiltWorkshops,
    attachMerchantSchoonerGlb,

    update(dt, elapsedTime) {
      // 0. Smooth joyful pop-in rise animation for newly constructed 3D vacant-lot workshops
      for (let i = popInAnims.length - 1; i >= 0; i--) {
        const a = popInAnims[i];
        a.elapsed += dt;
        const t = Math.min(1, a.elapsed / a.dur);
        const c1 = 1.70158;
        const c3 = c1 + 1;
        const ease = 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
        a.node.scale.setScalar(Math.max(0.05, a.targetScale * ease));
        if (t >= 1) {
          a.node.scale.setScalar(a.targetScale);
          popInAnims.splice(i, 1);
        }
      }

      // 1. Rotate Sunny Windmill canvas sails smoothly in the coastal breeze
      for (const wm of animatedWindmills) {
        const breeze = 1.0 + Math.sin(elapsedTime * 0.45) * 0.22;
        wm.node.rotation.z -= dt * wm.speed * breeze;
      }

      // 2. Rise cozy chimney smoke plumes
      if (landmarkSmokeSystem) {
        landmarkSmokeSystem.update(elapsedTime);
      }
      for (const ws of workshopSmokeSystems) {
        ws.update(elapsedTime);
      }

      // 3. Animate moored & actively sailing Merchant Schooners in East Deepwater Harbor
      for (const sc of schoonerEntries) {
        const bob = Math.sin(elapsedTime * 1.35 + sc.phase) * 0.055;
        const roll = Math.sin(elapsedTime * 1.15 + sc.phase * 1.7) * 0.036;
        const pitch = Math.cos(elapsedTime * 0.95 + sc.phase) * 0.022;

        if (sc.kind === 'moored') {
          sc.root.position.y = 0.04 + bob;
          sc.root.rotation.set(roll, sc.baseYaw + Math.sin(elapsedTime * 0.45) * 0.025, pitch);
          if (sc.sailsNode) {
            sc.sailsNode.scale.z = 0.84 + Math.sin(elapsedTime * 1.8 + sc.phase) * 0.06;
          }
        } else if (sc.kind === 'route') {
          // Smooth 96s harbour voyage cycle:
          //   0..36s: glide inward from open sea -> East Harbor Berth 02 (full sails!)
          //  36..54s: rest docked at Berth 02 loading cargo (sails gracefully furl down!)
          //  54..90s: unfurl sails and cruise smoothly back out toward open archipelago
          //  90..96s: wide offshore turnaround
          const cyc = (elapsedTime + sc.startOffsetSec) % sc.cycleSec;
          let u = 0;
          let forward = true;
          let sailOpen = 1.0;

          if (cyc < 36.0) {
            const p = cyc / 36.0;
            // Smooth ease-out arrival into berth
            u = 1.0 - Math.pow(1.0 - p, 1.35);
            forward = true;
            sailOpen = p > 0.85 ? 1.0 - ((p - 0.85) / 0.15) * 0.62 : 1.0;
          } else if (cyc < 54.0) {
            u = 1.0;
            forward = true;
            sailOpen = 0.36;
          } else if (cyc < 90.0) {
            const p = (cyc - 54.0) / 36.0;
            // Smooth ease-in departure from berth
            u = 1.0 - Math.pow(p, 1.35);
            forward = false;
            sailOpen = p < 0.14 ? 0.36 + (p / 0.14) * 0.64 : 1.0;
          } else {
            u = 0.0;
            forward = true;
            sailOpen = 0.95;
          }

          sc.curve.getPoint(Math.max(0.001, Math.min(0.999, u)), ptTmp);
          sc.curve.getTangent(Math.max(0.001, Math.min(0.999, u)), tanTmp);
          if (!forward) tanTmp.negate();

          const targetYaw = Math.atan2(-tanTmp.z, tanTmp.x);
          // Smooth shortest-angle yaw interpolation so berth departure turn is silky!
          let dYaw = targetYaw - sc.root.rotation.y;
          while (dYaw > Math.PI) dYaw -= Math.PI * 2;
          while (dYaw < -Math.PI) dYaw += Math.PI * 2;
          sc.root.rotation.y += dYaw * Math.min(1, dt * 1.8);

          sc.root.position.set(ptTmp.x, 0.05 + bob, ptTmp.z);
          sc.root.rotation.x = roll * (0.8 + sailOpen * 0.5);
          sc.root.rotation.z = pitch * (0.8 + sailOpen * 0.5);

          if (sc.sailsNode) {
            const billow = 0.96 + Math.sin(elapsedTime * 2.1 + sc.phase) * 0.08 * sailOpen;
            sc.sailsNode.scale.set(1.0, sailOpen, billow);
          }
        }
      }
    },
  };
}
