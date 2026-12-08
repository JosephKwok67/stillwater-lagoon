import * as THREE from 'three';
import { getWorldElevation, getShoreZ, getTerrainSlope } from '../terrain.js';
import {
  isIslandDataReady,
  getIslandLots,
  sampleIslandSplat,
  getDistanceToIslandRoad,
  isPointNearIslandStructure,
} from '../world/islandData.js';
import {
  QUAY_SPEC,
  SHORE_BOULDERS,
  CLIFF_ROCKS,
  LANE_POINTS,
  CURATED_TREE_SPOTS,
} from '../world/layout.js';

const LEAF_PALETTE = [0x588d43, 0x6ea049, 0x477d48, 0x7eaa52].map((hex) => new THREE.Color(hex));
const BUSH_FLOWER_PALETTE = [0xf5a8b8, 0xfbe285, 0xf7f2e7].map((hex) => new THREE.Color(hex));

/**
 * Builds the curved stone retaining quay wall (28 segments -> 2 InstancedMeshes),
 * shoreline waterline boulders (1 InstancedMesh), and Lighthouse cliff boulders (1 InstancedMesh).
 */
export function buildInstancedQuayAndBoulders({
  shoreWaterGroup,
  inlandVisualGroup,
  quayWallMat,
  quayCapMat,
  quayRockMat,
  addLandCollider,
}) {
  const dummy = new THREE.Object3D();

  // 1. Curved Stone Retaining Quay Wall + Limestone Coping Cap (56 meshes -> 2 draw calls!)
  const { startX, endX, segs } = QUAY_SPEC;
  const wallGeo = new THREE.BoxGeometry(1, 1.56, 0.72);
  const capGeo = new THREE.BoxGeometry(1, 0.13, 0.62);
  const wallInst = new THREE.InstancedMesh(wallGeo, quayWallMat, segs);
  const capInst = new THREE.InstancedMesh(capGeo, quayCapMat, segs);
  wallInst.castShadow = true;
  wallInst.receiveShadow = true;
  capInst.castShadow = true;
  capInst.receiveShadow = true;

  for (let i = 0; i < segs; i++) {
    const x0 = startX + (i / segs) * (endX - startX);
    const x1 = startX + ((i + 1) / segs) * (endX - startX);
    const z0 = getShoreZ(x0);
    const z1 = getShoreZ(x1);
    const xm = (x0 + x1) * 0.5;
    const zm = (z0 + z1) * 0.5;
    const len = Math.hypot(x1 - x0, z1 - z0) + 0.14;
    const ang = -Math.atan2(z1 - z0, x1 - x0);

    dummy.position.set(xm, 0.34, zm - 0.18);
    dummy.rotation.set(0, ang, 0);
    dummy.scale.set(len, 1, 1);
    dummy.updateMatrix();
    wallInst.setMatrixAt(i, dummy.matrix);

    dummy.position.set(xm, 1.1, zm - 0.14);
    dummy.scale.set(len + 0.02, 1, 1);
    dummy.updateMatrix();
    capInst.setMatrixAt(i, dummy.matrix);
  }
  wallInst.instanceMatrix.needsUpdate = true;
  capInst.instanceMatrix.needsUpdate = true;
  shoreWaterGroup.add(wallInst, capInst);

  // 2. Waterline Coastal Boulders (procedural fallback, hot-swaps to sculpted `rock_shore_wide.glb`!)
  const rockGeo = new THREE.DodecahedronGeometry(1, 1);
  const shoreRockInst = new THREE.InstancedMesh(rockGeo, quayRockMat, SHORE_BOULDERS.length);
  shoreRockInst.castShadow = true;
  shoreRockInst.receiveShadow = true;
  for (let i = 0; i < SHORE_BOULDERS.length; i++) {
    const [bx, zOff, br] = SHORE_BOULDERS[i];
    const bz = getShoreZ(bx) + zOff;
    dummy.position.set(bx, 0.14 + (i % 3) * 0.08, bz);
    dummy.rotation.set(i * 0.6, i * 1.1, 0.2);
    dummy.scale.set(br * 1.25, br * 0.68, br * 1.05);
    dummy.updateMatrix();
    shoreRockInst.setMatrixAt(i, dummy.matrix);
    addLandCollider({ x: bx, z: bz, radius: br * 0.92 });
  }
  shoreRockInst.instanceMatrix.needsUpdate = true;
  shoreWaterGroup.add(shoreRockInst);

  // 3. Lighthouse Headland Cliff Boulders (procedural fallback, hot-swaps to sculpted `rock_cliff_crag.glb`!)
  const cliffRockInst = new THREE.InstancedMesh(rockGeo, quayRockMat, CLIFF_ROCKS.length);
  cliffRockInst.castShadow = true;
  cliffRockInst.receiveShadow = true;
  for (let i = 0; i < CLIFF_ROCKS.length; i++) {
    const [rx, rz, rr] = CLIFF_ROCKS[i];
    const ry = getWorldElevation(rx, rz);
    dummy.position.set(rx, Math.max(-0.15, ry - rr * 0.22), rz);
    dummy.rotation.set(i * 0.45, i * 0.9, 0.18);
    dummy.scale.set(rr * 1.22, rr * 0.85, rr * 1.12);
    dummy.updateMatrix();
    cliffRockInst.setMatrixAt(i, dummy.matrix);
    addLandCollider({ x: rx, z: rz, radius: rr * 0.95 });
  }
  cliffRockInst.instanceMatrix.needsUpdate = true;
  inlandVisualGroup.add(cliffRockInst);

  // GPU-Instanced Sculpted Coastal Rocks GLB hot-swap container (in shoreWaterGroup so waterline
  // tidal notches & submerged skirts refract seamlessly through the clear turquoise lagoon!)
  const glbRockGroup = new THREE.Group();
  glbRockGroup.name = 'Town_CoastalRocksGLB';
  shoreWaterGroup.add(glbRockGroup);

  function attachRockGlbs(rockMap) {
    if (!rockMap) return false;
    while (glbRockGroup.children.length > 0) {
      glbRockGroup.remove(glbRockGroup.children[0]);
    }
    const tintCol = new THREE.Color();
    let swapped = false;

    if (rockMap.rock_shore_wide?.geo && rockMap.rock_shore_wide?.mat) {
      const inst = new THREE.InstancedMesh(
        rockMap.rock_shore_wide.geo,
        rockMap.rock_shore_wide.mat,
        SHORE_BOULDERS.length
      );
      inst.castShadow = true;
      inst.receiveShadow = true;
      for (let i = 0; i < SHORE_BOULDERS.length; i++) {
        const [bx, zOff, br] = SHORE_BOULDERS[i];
        const bz = getShoreZ(bx) + zOff + 0.08;
        // Origin of rock_shore_wide.glb is exactly at waterline (y=0) with -0.65m reef skirt!
        dummy.position.set(bx, -0.02 + (i % 3) * 0.04, bz);
        dummy.rotation.set(
          Math.sin(i * 2.1) * 0.05,
          i * 1.37 + 0.42,
          Math.cos(i * 1.7) * 0.05
        );
        dummy.scale.set(br * 0.94, br * 0.86, br * 0.92);
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);
        const w = 0.94 + ((i * 37) % 11) * 0.01;
        tintCol.setRGB(w * 1.02, w * 1.0, w * 0.97);
        inst.setColorAt(i, tintCol);
      }
      inst.instanceMatrix.needsUpdate = true;
      if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
      glbRockGroup.add(inst);
      shoreRockInst.visible = false;
      swapped = true;
    }

    if (rockMap.rock_cliff_crag?.geo && rockMap.rock_cliff_crag?.mat) {
      const inst = new THREE.InstancedMesh(
        rockMap.rock_cliff_crag.geo,
        rockMap.rock_cliff_crag.mat,
        CLIFF_ROCKS.length
      );
      inst.castShadow = true;
      inst.receiveShadow = true;
      for (let i = 0; i < CLIFF_ROCKS.length; i++) {
        const [rx, rz, rr] = CLIFF_ROCKS[i];
        const ry = getWorldElevation(rx, rz);
        // Grounded cleanly into cliff slope & shoreline with -0.85m deep skirt!
        dummy.position.set(rx, Math.max(-0.08, ry - 0.24), rz);
        dummy.rotation.set(
          Math.sin(i * 1.9) * 0.06,
          i * 1.18 + 0.35,
          Math.cos(i * 1.4) * 0.06
        );
        dummy.scale.set(rr * 0.90, rr * 0.86, rr * 0.88);
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);
        const w = 0.94 + ((i * 29) % 10) * 0.011;
        tintCol.setRGB(w * 1.02, w * 0.99, w * 0.96);
        inst.setColorAt(i, tintCol);
      }
      inst.instanceMatrix.needsUpdate = true;
      if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
      glbRockGroup.add(inst);
      cliffRockInst.visible = false;
      swapped = true;
    }

    return swapped;
  }

  const mineableRocks = [];
  const mineableRocksById = new Map();
  const rockHarvestedMap = new Map();
  for (let i = 0; i < SHORE_BOULDERS.length; i++) {
    const [bx, zOff, br] = SHORE_BOULDERS[i];
    const bz = getShoreZ(bx) + zOff;
    const rec = {
      id: `town_shore_rock_${i}`,
      nodeKind: 'stone_boulder',
      nameZh: '静水海岸礁石',
      tool: 'pickaxe',
      regrowDays: 2,
      x: bx,
      y: 0.35,
      z: bz,
      radius: br,
      isTownRock: true,
      drops: [{ itemId: 'stone', nameZh: '石块', count: 3 }],
    };
    mineableRocks.push(rec);
    mineableRocksById.set(rec.id, rec);
  }
  for (let i = 0; i < CLIFF_ROCKS.length; i++) {
    const [rx, rz, rr] = CLIFF_ROCKS[i];
    const ry = getWorldElevation(rx, rz);
    const rec = {
      id: `town_cliff_rock_${i}`,
      nodeKind: 'stone_boulder',
      nameZh: '灯塔崖矿岩',
      tool: 'pickaxe',
      regrowDays: 2,
      x: rx,
      y: Math.max(0.25, ry),
      z: rz,
      radius: rr,
      isTownRock: true,
      drops: [
        { itemId: 'stone', nameZh: '石块', count: 3 },
        { itemId: 'iron_ore', nameZh: '粗铁矿', count: 1 },
      ],
    };
    mineableRocks.push(rec);
    mineableRocksById.set(rec.id, rec);
  }

  function getNearbyRocks(wx, wz, radius = 5.5, checkDay = 1) {
    const r2 = radius * radius;
    const out = [];
    for (const r of mineableRocks) {
      const rec = rockHarvestedMap.get(r.id);
      if (rec && Number.isFinite(rec.regrowDay) && checkDay < rec.regrowDay) continue;
      const dx = r.x - wx;
      const dz = r.z - wz;
      const d2 = dx * dx + dz * dz;
      if (d2 <= r2) {
        out.push({ ...r, distance: Math.round(Math.sqrt(d2) * 1000) / 1000 });
      }
    }
    out.sort((a, b) => a.distance - b.distance);
    return out;
  }

  function mineRock(rockId, checkDay = 1) {
    const rock = mineableRocksById.get(rockId);
    if (!rock) return { ok: false, reason: 'node_not_found' };
    const existing = rockHarvestedMap.get(rockId);
    if (existing && Number.isFinite(existing.regrowDay) && checkDay < existing.regrowDay) {
      return { ok: false, reason: 'already_harvested', regrowDay: existing.regrowDay };
    }
    const regrowDay = checkDay + (rock.regrowDays || 2);
    rockHarvestedMap.set(rockId, { harvestedDay: checkDay, regrowDay });
    return {
      ok: true,
      nodeId: rockId,
      nameZh: rock.nameZh,
      tool: 'pickaxe',
      drops: rock.drops.map((d) => ({ ...d })),
      regrowDay,
    };
  }

  function advanceRockDay(newDay) {
    for (const [id, rec] of [...rockHarvestedMap.entries()]) {
      if (!Number.isFinite(rec?.regrowDay) || newDay >= rec.regrowDay) {
        rockHarvestedMap.delete(id);
      }
    }
  }

  return {
    attachRockGlbs,
    rocks: {
      getNearbyRocks,
      mineRock,
      advanceDay: advanceRockDay,
      exportHarvestedMap: () => Object.fromEntries(rockHarvestedMap.entries()),
      hydrateHarvestedMap: (obj = {}, checkDay = 1) => {
        rockHarvestedMap.clear();
        for (const [id, rec] of Object.entries(obj || {})) {
          if (mineableRocksById.has(id) && Number.isFinite(rec?.regrowDay) && checkDay < rec.regrowDay) {
            rockHarvestedMap.set(id, { ...rec });
          }
        }
      },
    },
  };
}

/**
 * Builds the east stepping-stone flagstone lane climbing up to the Lighthouse Cliff (1 InstancedMesh).
 */
export function buildInstancedFlagstones({ inlandVisualGroup, cobbleMat, rng }) {
  const spots = [];
  let stoneIdx = 0;
  for (let i = 6; i < LANE_POINTS.length - 1; i++) {
    const [x0, z0] = LANE_POINTS[i];
    const [x1, z1] = LANE_POINTS[i + 1];
    const steps = 4;
    for (let s = 0; s < steps; s++) {
      const t = s / steps;
      const sx = x0 + (x1 - x0) * t;
      const sz = z0 + (z1 - z0) * t;
      const sy = getWorldElevation(sx, sz);
      if (sy < 0.35) continue;
      const yStagger = (stoneIdx % 5) * 0.005;
      stoneIdx += 1;
      spots.push({ x: sx, y: sy - 0.015 + yStagger, z: sz, rot: rng() * Math.PI });
    }
  }
  if (!spots.length) return;
  const stoneGeo = new THREE.CylinderGeometry(0.52, 0.58, 0.14, 9);
  const inst = new THREE.InstancedMesh(stoneGeo, cobbleMat, spots.length);
  inst.receiveShadow = true;
  const dummy = new THREE.Object3D();
  spots.forEach((p, idx) => {
    dummy.position.set(p.x, p.y, p.z);
    dummy.rotation.set(0, p.rot, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    inst.setMatrixAt(idx, dummy.matrix);
  });
  inst.instanceMatrix.needsUpdate = true;
  inlandVisualGroup.add(inst);
}

/**
 * Builds all Ghibli coastal trees (procedural instanced blob fallback that hot-swaps seamlessly
 * to GPU-instanced Codex+Blender `tree_pine` / `tree_fir` / `tree_alder` GLBs in just 6 draw calls!)
 * and flowering bushes (2 InstancedMeshes, zero per-flower material allocations).
 */
export function buildInstancedTreesAndBushes({
  inlandVisualGroup,
  darkTimberMat,
  rng,
  houseExclusion,
  addLandCollider,
}) {
  const useFullIsland = isIslandDataReady();
  const islandLots = useFullIsland ? getIslandLots() : null;
  const splatTmp = { road: 0, grass: 1, sandRock: 0, farm: 0 };

  const treeSpots = CURATED_TREE_SPOTS.map((p) => [p[0], p[1]]);
  for (let i = 0; i < 64; i++) {
    treeSpots.push([-30 + rng() * 60, -15 - rng() * 24]);
  }
  if (!useFullIsland) {
    // Legacy northern ridge treeline belt
    for (let i = 0; i < 26; i++) {
      const tx = -36 + (i / 25) * 72 + (rng() - 0.5) * 2.4;
      const tz = -35.5 - rng() * 9.5;
      treeSpots.push([tx, tz]);
    }
    for (let i = 0; i < 16; i++) {
      const a = rng() * Math.PI * 2;
      const r = rng() * 4.2;
      treeSpots.push([34 + Math.cos(a) * r, 14 + Math.sin(a) * r]);
      treeSpots.push([-34 + Math.cos(a) * r, 12 + Math.sin(a) * r]);
    }
  } else {
    // v2.0 Full 360m Island Woodland Scattering (~380-430 GPU-instanced trees in just 6 draw calls!)
    // 1. Mid-island rolling hills, town fringes, West Valley edges & East Harbor bluffs
    for (let i = 0; i < 360; i++) {
      const tx = -112 + rng() * 224;
      const tz = -164 + rng() * 150;
      treeSpots.push([tx, tz]);
    }
    // 2. Dense Twin Peaks Alpine Conifer Woodland across the northern mountain ridge (z ∈ [-158, -82])
    for (let i = 0; i < 240; i++) {
      const tx = -88 + rng() * 176;
      const tz = -158 + rng() * 76;
      treeSpots.push([tx, tz]);
    }
    // 3. Scenic coastal pine crowns on the 3 outer resource reefs (杉木礁 / 白石礁 / 贝珠礁)
    if (Array.isArray(islandLots?.outerIslets)) {
      for (const isl of islandLots.outerIslets) {
        const [ix, , iz] = isl.center;
        const rad = (isl.radius || 8) * 0.55;
        for (let k = 0; k < 5; k++) {
          const a = (k / 5) * Math.PI * 2 + rng() * 0.6;
          const r = rng() * rad;
          treeSpots.push([ix + Math.cos(a) * r, iz + Math.sin(a) * r]);
        }
      }
    }
  }

  const placedTrees = [];
  const trunks = [];
  const puffs = [];
  const clusterSpecs = [
    { x: 0, yOff: 0.42, z: 0, r: 0.78 },
    { x: 0.45, yOff: 0.18, z: 0.22, r: 0.58 },
    { x: -0.44, yOff: 0.22, z: -0.18, r: 0.6 },
    { x: 0.1, yOff: 0.2, z: -0.44, r: 0.55 },
    { x: -0.18, yOff: 0.68, z: 0.16, r: 0.52 },
  ];

  for (const [tx, tz] of treeSpots) {
    const ty = getWorldElevation(tx, tz);
    if (ty < 0.78) continue;
    if (useFullIsland) {
      if (getTerrainSlope(tx, tz) > 0.72) continue;
      sampleIslandSplat(tx, tz, splatTmp);
      if (splatTmp.road > 0.16 || splatTmp.farm > 0.16 || splatTmp.sandRock > 0.58) continue;
      if (isPointNearIslandStructure(tx, tz, 5.6)) continue;
      if (getDistanceToIslandRoad(tx, tz) < 2.5) continue;
    }
    if (houseExclusion.some((ex) => Math.hypot(tx - ex.x, tz - ex.z) < ex.r + 1.15)) continue;
    if (LANE_POINTS.some(([lx, lz]) => Math.hypot(tx - lx, tz - lz) < 2.1)) continue;
    // Prevent overlapping tree trunks (keep wider spacing on the big island so canopy rhythm looks lush & airy!)
    const minSpacing = useFullIsland && tz < -40 ? 4.4 : 2.35;
    if (placedTrees.some((pt) => Math.hypot(tx - pt.x, tz - pt.z) < minSpacing)) continue;
    if (placedTrees.length >= (useFullIsland ? 430 : 120)) break;

    const scale = 0.82 + rng() * 0.58;
    const trunkH = 1.25 * scale;
    const leanZ = (rng() - 0.5) * 0.12;
    const color = LEAF_PALETTE[Math.floor(rng() * LEAF_PALETTE.length)];
    const treeRot = rng() * Math.PI * 2;
    const cosR = Math.cos(treeRot);
    const sinR = Math.sin(treeRot);
    const baseY = ty - 0.12;

    // Natural ecological species zoning matching lagoon_tree_studies.png & stillwater_island_v2_mastermap.png
    const rSpec = rng();
    let species = 'tree_alder';
    if (tz < -78.0 || ty > 6.5 || (!useFullIsland && (tz < -28.0 || ty > 2.55))) {
      species = rSpec < 0.68 ? 'tree_fir' : rSpec < 0.88 ? 'tree_pine' : 'tree_alder';
    } else if (Math.abs(tx) > 55.0 || ty < 2.1 || Math.hypot(tx, tz + 68) > 85) {
      species = rSpec < 0.66 ? 'tree_pine' : rSpec < 0.90 ? 'tree_alder' : 'tree_fir';
    } else {
      species = rSpec < 0.56 ? 'tree_alder' : rSpec < 0.88 ? 'tree_pine' : 'tree_fir';
    }

    const treeIdx = placedTrees.length;
    placedTrees.push({
      id: `town_tree_${treeIdx}`,
      x: tx,
      y: ty - 0.08,
      z: tz,
      rotY: treeRot,
      scale,
      species,
      tintR: 0.92 + rng() * 0.14,
      tintG: 0.94 + rng() * 0.12,
      tintB: 0.90 + rng() * 0.14,
    });

    trunks.push({ x: tx, y: baseY + trunkH * 0.42, z: tz, rotY: treeRot, leanZ, scale });

    for (const c of clusterSpecs) {
      const lx = c.x * scale;
      const lz = c.z * scale;
      const wx = tx + lx * cosR + lz * sinR;
      const wz = tz - lx * sinR + lz * cosR;
      puffs.push({
        x: wx,
        y: baseY + trunkH + c.yOff * scale,
        z: wz,
        r: c.r * scale,
        rx: rng() * 2,
        ry: rng() * 2,
        rz: rng() * 2,
        color,
      });
    }

    addLandCollider({ x: tx, z: tz, radius: 0.42 });
  }

  const dummy = new THREE.Object3D();
  const leafInstMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.87 });

  const procTreeGroup = new THREE.Group();
  procTreeGroup.name = 'Town_ProceduralTrees';
  inlandVisualGroup.add(procTreeGroup);

  if (trunks.length) {
    const trunkGeo = new THREE.CylinderGeometry(0.11, 0.19, 1.25, 7);
    const trunkInst = new THREE.InstancedMesh(trunkGeo, darkTimberMat, trunks.length);
    trunkInst.castShadow = true;
    trunkInst.receiveShadow = true;
    trunks.forEach((tr, i) => {
      dummy.position.set(tr.x, tr.y, tr.z);
      dummy.rotation.set(0, tr.rotY, tr.leanZ);
      dummy.scale.setScalar(tr.scale);
      dummy.updateMatrix();
      trunkInst.setMatrixAt(i, dummy.matrix);
    });
    trunkInst.instanceMatrix.needsUpdate = true;
    procTreeGroup.add(trunkInst);
  }

  if (puffs.length) {
    const puffGeo = new THREE.IcosahedronGeometry(1, 2);
    const canopyInst = new THREE.InstancedMesh(puffGeo, leafInstMat, puffs.length);
    canopyInst.castShadow = true;
    canopyInst.receiveShadow = true;
    puffs.forEach((p, i) => {
      dummy.position.set(p.x, p.y, p.z);
      dummy.rotation.set(p.rx, p.ry, p.rz);
      dummy.scale.set(p.r * 1.08, p.r * 0.84, p.r * 1.05);
      dummy.updateMatrix();
      canopyInst.setMatrixAt(i, dummy.matrix);
      canopyInst.setColorAt(i, p.color);
    });
    canopyInst.instanceMatrix.needsUpdate = true;
    if (canopyInst.instanceColor) canopyInst.instanceColor.needsUpdate = true;
    procTreeGroup.add(canopyInst);
  }

  // Hot-swap handler: replaces procedural blob trees with GPU-instanced Blender Coastal Trees!
  const glbTreeGroup = new THREE.Group();
  glbTreeGroup.name = 'Town_CoastalTreeGLBs';
  inlandVisualGroup.add(glbTreeGroup);

  const treeById = new Map();
  for (const pt of placedTrees) treeById.set(pt.id, pt);
  const harvestedTrees = new Map();
  /** @type {Map<string, { wInst?: THREE.InstancedMesh, fInst?: THREE.InstancedMesh, index: number, spScale: number, pt: object }>} */
  const glbTreeInstanceMap = new Map();

  function applyTreeVisualState(treeId, chopped) {
    const ref = glbTreeInstanceMap.get(treeId);
    if (!ref) return;
    const { wInst, fInst, index, spScale, pt } = ref;
    const s = pt.scale * spScale;
    if (wInst) {
      dummy.position.set(pt.x, pt.y, pt.z);
      dummy.rotation.set(0, pt.rotY, 0);
      // Leave a cozy low wooden tree stump when chopped instead of vanishing abruptly!
      dummy.scale.set(s, chopped ? s * 0.16 : s, s);
      dummy.updateMatrix();
      wInst.setMatrixAt(index, dummy.matrix);
      wInst.instanceMatrix.needsUpdate = true;
    }
    if (fInst) {
      dummy.position.set(pt.x, chopped ? -200 : pt.y, pt.z);
      dummy.rotation.set(0, pt.rotY, 0);
      dummy.scale.setScalar(chopped ? 0.0001 : s);
      dummy.updateMatrix();
      fInst.setMatrixAt(index, dummy.matrix);
      fInst.instanceMatrix.needsUpdate = true;
    }
  }

  function attachTreeGlbs(speciesMap) {
    if (!speciesMap || !Object.keys(speciesMap).length) return false;
    while (glbTreeGroup.children.length > 0) {
      glbTreeGroup.remove(glbTreeGroup.children[0]);
    }
    glbTreeInstanceMap.clear();
    const availKeys = Object.keys(speciesMap);
    const buckets = new Map();
    for (const k of availKeys) buckets.set(k, []);
    for (const pt of placedTrees) {
      const k = buckets.has(pt.species) ? pt.species : availKeys[0];
      buckets.get(k).push(pt);
    }

    const tintCol = new THREE.Color();
    for (const [k, items] of buckets.entries()) {
      const asset = speciesMap[k];
      if (!asset || !items.length) continue;

      // Subtle per-species world scale tuning so trees harmonize with enlarged v2.1 cottages!
      const spScale = k === 'tree_fir' ? 1.12 : k === 'tree_pine' ? 1.05 : 1.02;
      let wInst = null;
      let fInst = null;

      if (asset.woodGeo && asset.woodMat) {
        wInst = new THREE.InstancedMesh(asset.woodGeo, asset.woodMat, items.length);
        wInst.castShadow = true;
        wInst.receiveShadow = true;
        wInst.frustumCulled = false;
        items.forEach((pt, i) => {
          const isChopped = harvestedTrees.has(pt.id);
          const s = pt.scale * spScale;
          dummy.position.set(pt.x, pt.y, pt.z);
          dummy.rotation.set(0, pt.rotY, 0);
          dummy.scale.set(s, isChopped ? s * 0.16 : s, s);
          dummy.updateMatrix();
          wInst.setMatrixAt(i, dummy.matrix);
        });
        wInst.instanceMatrix.needsUpdate = true;
        glbTreeGroup.add(wInst);
      }

      if (asset.foliageGeo && asset.foliageMat) {
        fInst = new THREE.InstancedMesh(asset.foliageGeo, asset.foliageMat, items.length);
        fInst.castShadow = true;
        fInst.receiveShadow = true;
        fInst.frustumCulled = false;
        items.forEach((pt, i) => {
          const isChopped = harvestedTrees.has(pt.id);
          const s = pt.scale * spScale;
          dummy.position.set(pt.x, isChopped ? -200 : pt.y, pt.z);
          dummy.rotation.set(0, pt.rotY, 0);
          dummy.scale.setScalar(isChopped ? 0.0001 : s);
          dummy.updateMatrix();
          fInst.setMatrixAt(i, dummy.matrix);
          tintCol.setRGB(pt.tintR, pt.tintG, pt.tintB);
          fInst.setColorAt(i, tintCol);
        });
        fInst.instanceMatrix.needsUpdate = true;
        if (fInst.instanceColor) fInst.instanceColor.needsUpdate = true;
        glbTreeGroup.add(fInst);
      }

      items.forEach((pt, i) => {
        glbTreeInstanceMap.set(pt.id, { wInst, fInst, index: i, spScale, pt });
      });
    }

    procTreeGroup.visible = false;
    return true;
  }

  const TREE_SPECIES_ZH = {
    tree_pine: '海滨松木',
    tree_fir: '北峰冷杉',
    tree_alder: '静水阔叶树',
  };

  function getNearbyTrees(wx, wz, radius = 5.5, checkDay = 1) {
    const r2 = radius * radius;
    const out = [];
    for (const pt of placedTrees) {
      const rec = harvestedTrees.get(pt.id);
      if (rec && Number.isFinite(rec.regrowDay) && checkDay < rec.regrowDay) continue;
      const dx = pt.x - wx;
      const dz = pt.z - wz;
      const d2 = dx * dx + dz * dz;
      if (d2 <= r2) {
        out.push({
          id: pt.id,
          nodeKind: 'wood',
          nameZh: TREE_SPECIES_ZH[pt.species] || '海滨树木',
          tool: 'axe',
          regrowDays: 3,
          x: pt.x,
          y: pt.y + 0.85,
          z: pt.z,
          isTownTree: true,
          drops:
            pt.species === 'tree_fir'
              ? [
                  { itemId: 'wood_log', nameZh: '原木', count: 3 },
                  { itemId: 'hardwood', nameZh: '硬木', count: 1 },
                ]
              : [{ itemId: 'wood_log', nameZh: '原木', count: 3 }],
          distance: Math.round(Math.sqrt(d2) * 1000) / 1000,
        });
      }
    }
    out.sort((a, b) => a.distance - b.distance);
    return out;
  }

  function chopTree(treeId, checkDay = 1) {
    const pt = treeById.get(treeId);
    if (!pt) return { ok: false, reason: 'node_not_found' };
    const rec = harvestedTrees.get(treeId);
    if (rec && Number.isFinite(rec.regrowDay) && checkDay < rec.regrowDay) {
      return { ok: false, reason: 'already_harvested', regrowDay: rec.regrowDay };
    }
    const regrowDay = checkDay + 3;
    harvestedTrees.set(treeId, { harvestedDay: checkDay, regrowDay });
    applyTreeVisualState(treeId, true);
    return {
      ok: true,
      nodeId: treeId,
      nameZh: TREE_SPECIES_ZH[pt.species] || '海滨树木',
      tool: 'axe',
      drops:
        pt.species === 'tree_fir'
          ? [
              { itemId: 'wood_log', nameZh: '原木', count: 3 },
              { itemId: 'hardwood', nameZh: '硬木', count: 1 },
            ]
          : [{ itemId: 'wood_log', nameZh: '原木', count: 3 }],
      regrowDay,
    };
  }

  function advanceTreeDay(newDay) {
    for (const [id, rec] of [...harvestedTrees.entries()]) {
      if (!Number.isFinite(rec?.regrowDay) || newDay >= rec.regrowDay) {
        harvestedTrees.delete(id);
        applyTreeVisualState(id, false);
      }
    }
  }

  // Flowering Bushes (procedural fallback, hot-swaps to GPU-instanced Hydrangea & Coastal Shrub GLBs!)
  const bushes = [];
  const flowers = [];
  const placedBushes = [];

  // Curated hero hydrangea spots framing cottages, garden corners & harbor promenade!
  const curatedHydrangeas = [
    [-0.1, -24.8, 0.88, 0.35],
    [6.85, -27.3, 0.88, -0.45],
    [-4.35, -23.9, 0.84, 0.8],
    [-11.2, -22.2, 0.96, 0.25],
    [13.4, -22.4, 0.92, -0.6],
    [17.2, -16.8, 0.88, 1.1],
    [-13.2, -17.8, 0.95, 0.55],
    [7.0, -20.9, 0.78, -0.2],
  ];
  for (const [hx, hz, hs, hrot] of curatedHydrangeas) {
    const hy = getWorldElevation(hx, hz);
    if (hy < 0.55) continue;
    placedBushes.push({ x: hx, y: hy, z: hz, s: hs, rotY: hrot, kind: 'prop_hydrangea_bush' });
  }

  // Extra curated hydrangea clusters framing Market Square & East Harbor on v2.0 Full Island!
  if (useFullIsland) {
    const v2Hydrangeas = [
      [-9.2, -41.5, 0.95, 0.3],
      [9.4, -41.8, 0.92, -0.5],
      [-10.5, -57.2, 0.98, 0.7],
      [10.2, -56.8, 0.96, -0.4],
      [-5.6, -37.2, 0.88, 0.2],
      [5.8, -37.4, 0.90, -0.3],
      [44.2, -55.8, 0.94, 0.6],
      [52.8, -51.4, 0.92, -0.8],
      [-55.2, -66.5, 0.96, 0.4],
      [-32.5, -45.2, 0.90, 1.1],
    ];
    for (const [hx, hz, hs, hrot] of v2Hydrangeas) {
      const hy = getWorldElevation(hx, hz);
      if (hy < 0.55) continue;
      placedBushes.push({ x: hx, y: hy, z: hz, s: hs, rotY: hrot, kind: 'prop_hydrangea_bush' });
    }
  }

  const randomBushAttempts = useFullIsland ? 95 : 34;
  for (let i = 0; i < randomBushAttempts; i++) {
    const bx = i < 34 ? -20 + rng() * 44 : -78 + rng() * 168;
    const bz = i < 34 ? -16.5 - rng() * 14 : -92 + rng() * 68;
    const by = getWorldElevation(bx, bz);
    if (by < 0.55) continue;
    if (useFullIsland) {
      sampleIslandSplat(bx, bz, splatTmp);
      if (splatTmp.road > 0.18 || splatTmp.farm > 0.18 || splatTmp.sandRock > 0.48) continue;
      if (isPointNearIslandStructure(bx, bz, 1.4)) continue;
      if (getDistanceToIslandRoad(bx, bz) < 1.1) continue;
    }
    if (houseExclusion.some((ex) => Math.hypot(bx - ex.x, bz - ex.z) < ex.r * 0.85)) continue;
    if (LANE_POINTS.some(([lx, lz]) => Math.hypot(bx - lx, bz - lz) < 1.5)) continue;

    const color = LEAF_PALETTE[Math.floor(rng() * LEAF_PALETTE.length)];
    const s = 0.65 + rng() * 0.62;
    bushes.push({ x: bx, y: by + 0.16 * s, z: bz, s, color });
    placedBushes.push({
      x: bx,
      y: by,
      z: bz,
      s: 0.72 + rng() * 0.36,
      rotY: rng() * Math.PI * 2,
      kind: rng() < 0.48 ? 'prop_hydrangea_bush' : 'prop_coastal_shrub',
    });

    if (rng() < 0.55) {
      flowers.push({
        x: bx + 0.14,
        y: by + 0.34 * s,
        z: bz + 0.12,
        color: BUSH_FLOWER_PALETTE[Math.floor(rng() * BUSH_FLOWER_PALETTE.length)],
      });
    }
  }

  const procBushGroup = new THREE.Group();
  procBushGroup.name = 'Town_ProceduralBushes';
  inlandVisualGroup.add(procBushGroup);

  if (bushes.length) {
    const bushGeo = new THREE.IcosahedronGeometry(0.42, 1);
    const bushInst = new THREE.InstancedMesh(bushGeo, leafInstMat, bushes.length);
    bushInst.castShadow = true;
    bushes.forEach((b, i) => {
      dummy.position.set(b.x, b.y, b.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(b.s * 1.15, b.s * 0.75, b.s);
      dummy.updateMatrix();
      bushInst.setMatrixAt(i, dummy.matrix);
      bushInst.setColorAt(i, b.color);
    });
    bushInst.instanceMatrix.needsUpdate = true;
    if (bushInst.instanceColor) bushInst.instanceColor.needsUpdate = true;
    procBushGroup.add(bushInst);
  }

  if (flowers.length) {
    const flowerGeo = new THREE.SphereGeometry(0.085, 6, 5);
    const flowerMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.7 });
    const flowerInst = new THREE.InstancedMesh(flowerGeo, flowerMat, flowers.length);
    flowers.forEach((f, i) => {
      dummy.position.set(f.x, f.y, f.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      flowerInst.setMatrixAt(i, dummy.matrix);
      flowerInst.setColorAt(i, f.color);
    });
    flowerInst.instanceMatrix.needsUpdate = true;
    if (flowerInst.instanceColor) flowerInst.instanceColor.needsUpdate = true;
    procBushGroup.add(flowerInst);
  }

  const glbBushGroup = new THREE.Group();
  glbBushGroup.name = 'Town_BushGLBs';
  inlandVisualGroup.add(glbBushGroup);

  function attachBushGlbs(propMap) {
    if (!propMap || (!propMap.prop_hydrangea_bush && !propMap.prop_coastal_shrub)) return false;
    while (glbBushGroup.children.length > 0) {
      glbBushGroup.remove(glbBushGroup.children[0]);
    }
    const tintCol = new THREE.Color();
    for (const kind of ['prop_hydrangea_bush', 'prop_coastal_shrub']) {
      const asset = propMap[kind];
      if (!asset?.geo || !asset?.mat) continue;
      const items = placedBushes.filter((b) => b.kind === kind);
      if (!items.length) continue;
      const inst = new THREE.InstancedMesh(asset.geo, asset.mat, items.length);
      inst.castShadow = true;
      inst.receiveShadow = true;
      items.forEach((b, i) => {
        dummy.position.set(b.x, b.y - 0.03, b.z);
        dummy.rotation.set(0, b.rotY, 0);
        dummy.scale.setScalar(b.s);
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);
        const w = 0.94 + ((i * 23) % 9) * 0.014;
        tintCol.setRGB(w, w * 1.01, w * 0.99);
        inst.setColorAt(i, tintCol);
      });
      inst.instanceMatrix.needsUpdate = true;
      if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
      glbBushGroup.add(inst);
    }
    procBushGroup.visible = false;
    return true;
  }

  return {
    attachTreeGlbs,
    attachBushGlbs,
    trees: {
      total: placedTrees.length,
      getNearbyTrees,
      chopTree,
      advanceDay: advanceTreeDay,
      exportHarvestedMap: () => Object.fromEntries(harvestedTrees.entries()),
      hydrateHarvestedMap: (obj = {}, checkDay = 1) => {
        harvestedTrees.clear();
        for (const pt of placedTrees) applyTreeVisualState(pt.id, false);
        for (const [id, rec] of Object.entries(obj || {})) {
          if (treeById.has(id) && Number.isFinite(rec?.regrowDay) && checkDay < rec.regrowDay) {
            harvestedTrees.set(id, { ...rec });
            applyTreeVisualState(id, true);
          }
        }
      },
    },
  };
}

/**
 * Builds ALL chimney smoke puffs as ONE single InstancedMesh with per-instance `aOpacity`
 * attribute (eliminating 35+ material clones & draw calls!).
 */
export function buildInstancedSmoke({ inlandVisualGroup, smokeSources, rng }) {
  const puffs = [];
  for (const src of smokeSources) {
    for (let k = 0; k < 5; k++) {
      puffs.push({
        origin: src.clone(),
        phase: k / 5 + rng() * 0.15,
        speed: 0.16 + rng() * 0.04,
      });
    }
  }
  if (!puffs.length) return { update() {} };

  const smokeGeo = new THREE.IcosahedronGeometry(0.22, 1);
  const opacities = new Float32Array(puffs.length);
  const opacityAttr = new THREE.InstancedBufferAttribute(opacities, 1);
  smokeGeo.setAttribute('aOpacity', opacityAttr);

  const smokeMat = new THREE.MeshStandardMaterial({
    color: 0xf7f8f6,
    transparent: true,
    opacity: 1.0,
    roughness: 1.0,
    depthWrite: false,
  });
  smokeMat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aOpacity;\nvarying float vSmokeOpacity;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSmokeOpacity = aOpacity;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vSmokeOpacity;')
      .replace(
        '#include <opaque_fragment>',
        'diffuseColor.a *= vSmokeOpacity;\n#include <opaque_fragment>'
      );
  };
  smokeMat.customProgramCacheKey = () => 'instanced_smoke_v1';

  const smokeInst = new THREE.InstancedMesh(smokeGeo, smokeMat, puffs.length);
  smokeInst.frustumCulled = false;
  inlandVisualGroup.add(smokeInst);

  const dummy = new THREE.Object3D();
  return {
    update(elapsedTime) {
      for (let i = 0; i < puffs.length; i++) {
        const sp = puffs[i];
        const t = (elapsedTime * sp.speed + sp.phase) % 1.0;
        dummy.position.set(
          sp.origin.x + Math.sin(elapsedTime * 0.9 + sp.phase * 6.0) * 0.22 * t + t * 0.45,
          sp.origin.y + t * 2.4,
          sp.origin.z + Math.cos(elapsedTime * 0.7 + sp.phase * 5.0) * 0.14 * t - t * 0.2
        );
        dummy.rotation.set(0, 0, 0);
        dummy.scale.setScalar(0.55 + t * 1.45);
        dummy.updateMatrix();
        smokeInst.setMatrixAt(i, dummy.matrix);
        opacities[i] = Math.sin(t * Math.PI) * 0.48;
      }
      smokeInst.instanceMatrix.needsUpdate = true;
      opacityAttr.needsUpdate = true;
    },
  };
}
