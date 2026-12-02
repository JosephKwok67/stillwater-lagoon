import * as THREE from 'three';
import { getWorldElevation } from '../terrain.js';
import { FARM_PLOT_SPEC } from '../world/layout.js';
import { getCropSpec } from '../data/farmCatalog.js';

/**
 * Live 3D 12-Plot Sunny Wood-Framed Farm Garden (`src/town/farmGarden3d.js`).
 * Upgrades the reserved 4x3 raised garden beside Player Home so every till, water,
 * sprout, leafy mid-stage, ripe crop, fertilizer sparkle & harvest shows LIVE in 3D!
 */
export function buildFarmGarden3d({
  inlandVisualGroup,
  timberMat,
  darkTimberMat,
  addLandCollider,
}) {
  const { x: farmX, z: farmZ, plotW, plotD } = FARM_PLOT_SPEC;
  const farmY = getWorldElevation(farmX, farmZ);
  const farmGroup = new THREE.Group();
  farmGroup.name = 'Sunny_Farm_Garden_12';
  farmGroup.position.set(farmX, farmY, farmZ);

  const soilBorderMat = new THREE.MeshStandardMaterial({ color: 0x8f663a, roughness: 0.88 });
  const soilBedMat = new THREE.MeshStandardMaterial({ color: 0x7c5a3c, roughness: 0.96 });
  const tileGrassMat = new THREE.MeshStandardMaterial({ color: 0x7aa94c, roughness: 0.9 });
  const tileTilledMat = new THREE.MeshStandardMaterial({ color: 0x8a5d3b, roughness: 0.95 });
  const dryRidgeMat = new THREE.MeshStandardMaterial({ color: 0xa4774f, roughness: 0.94 });
  const wetRidgeMat = new THREE.MeshStandardMaterial({ color: 0x67472f, roughness: 0.84 });
  const tileWateredMat = new THREE.MeshStandardMaterial({ color: 0x4f321e, roughness: 0.72 });

  // Outer raised wooden bed frame
  const frameTop = new THREE.Mesh(new THREE.BoxGeometry(plotW + 0.18, 0.12, 0.12), soilBorderMat);
  frameTop.position.set(0, 0.06, -plotD * 0.5);
  const frameBot = frameTop.clone();
  frameBot.position.z = plotD * 0.5;
  const frameLeft = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, plotD + 0.18), soilBorderMat);
  frameLeft.position.set(-plotW * 0.5, 0.06, 0);
  const frameRight = frameLeft.clone();
  frameRight.position.x = plotW * 0.5;
  const soilPad = new THREE.Mesh(new THREE.BoxGeometry(plotW, 0.06, plotD), soilBedMat);
  soilPad.position.y = 0.03;
  soilPad.receiveShadow = true;
  farmGroup.add(frameTop, frameBot, frameLeft, frameRight, soilPad);

  // Wooden fence posts & rails around back/sides (open front facing promenade!)
  const fencePostGeo = new THREE.BoxGeometry(0.09, 0.54, 0.09);
  const sideRailGeo = new THREE.BoxGeometry(0.06, 0.06, plotD + 0.24);
  for (const fx of [-plotW * 0.5 - 0.12, plotW * 0.5 + 0.12]) {
    for (const fz of [-plotD * 0.5 - 0.12, 0, plotD * 0.5 + 0.12]) {
      const fp = new THREE.Mesh(fencePostGeo, darkTimberMat);
      fp.position.set(fx, 0.27, fz);
      fp.castShadow = true;
      farmGroup.add(fp);
    }
    const sideRail = new THREE.Mesh(sideRailGeo, timberMat);
    sideRail.position.set(fx, 0.42, 0);
    farmGroup.add(sideRail);
  }
  const backRail = new THREE.Mesh(new THREE.BoxGeometry(plotW + 0.28, 0.06, 0.06), timberMat);
  backRail.position.set(0, 0.42, -plotD * 0.5 - 0.12);
  farmGroup.add(backRail);

  // Cute wooden garden signpost + cozy turquoise watering can sitting beside the front-right post!
  const signPost = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.048, 0.78, 7), darkTimberMat);
  signPost.position.set(plotW * 0.5 + 0.22, 0.39, plotD * 0.5 + 0.06);
  signPost.castShadow = true;
  const signBoard = new THREE.Mesh(new THREE.BoxGeometry(0.50, 0.28, 0.05), timberMat);
  signBoard.position.set(plotW * 0.5 + 0.22, 0.68, plotD * 0.5 + 0.06);
  signBoard.rotation.y = -0.22;
  signBoard.castShadow = true;
  farmGroup.add(signPost, signBoard);

  // Tiny Ghibli teal watering can prop at front-left corner
  const canMat = new THREE.MeshStandardMaterial({ color: 0x459994, roughness: 0.48, metalness: 0.22 });
  const canGroup = new THREE.Group();
  canGroup.position.set(-plotW * 0.5 - 0.22, 0.11, plotD * 0.5 - 0.08);
  canGroup.rotation.y = 0.45;
  const canBody = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.12, 0.22, 10), canMat);
  canBody.castShadow = true;
  const canSpout = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.04, 0.22, 7), canMat);
  canSpout.position.set(0.14, 0.06, 0);
  canSpout.rotation.z = -0.85;
  const canHandle = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.016, 6, 12, Math.PI * 1.25), canMat);
  canHandle.position.set(-0.07, 0.04, 0);
  canHandle.rotation.z = 1.1;
  canGroup.add(canBody, canSpout, canHandle);
  farmGroup.add(canGroup);

  // An open slatted harvest crate on the garden side of the fence.
  const crate = new THREE.Group();
  crate.name = 'SunnyGarden_HarvestCrate';
  crate.position.set(-plotW * 0.5 + 0.28, 0, plotD * 0.5 + 0.24);
  crate.rotation.y = -0.12;
  const crateBase = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.055, 0.29), darkTimberMat);
  crateBase.position.y = 0.04;
  crate.add(crateBase);
  const crateSlat = new THREE.BoxGeometry(0.43, 0.047, 0.035);
  const crateEnd = new THREE.BoxGeometry(0.035, 0.047, 0.28);
  for (const y of [0.085, 0.15]) {
    for (const sign of [-1, 1]) {
      const slat = new THREE.Mesh(crateSlat, timberMat);
      slat.position.set(0, y, sign * 0.135);
      const end = new THREE.Mesh(crateEnd, timberMat);
      end.position.set(sign * 0.20, y, 0);
      slat.castShadow = end.castShadow = true;
      crate.add(slat, end);
    }
  }
  farmGroup.add(crate);

  // Soft perimeter colliders so player walks right up to the front edge cleanly without clipping through posts
  if (addLandCollider) {
    addLandCollider({ x: farmX - plotW * 0.5 - 0.12, z: farmZ - plotD * 0.5 - 0.12, radius: 0.34 });
    addLandCollider({ x: farmX + plotW * 0.5 + 0.16, z: farmZ + plotD * 0.5 + 0.04, radius: 0.34 });
  }

  // Shared crop geometries & materials (super lightweight, zero per-frame allocations!)
  const tileGeo = new THREE.BoxGeometry(0.58, 0.06, 0.58);
  const ridgeGeo = new THREE.CapsuleGeometry(0.041, 0.41, 3, 6).rotateZ(Math.PI / 2).scale(1, 0.53, 1);
  const sproutLeafGeo = new THREE.SphereGeometry(0.072, 7, 5);
  const stemGeo = new THREE.CylinderGeometry(0.016, 0.022, 0.22, 6);
  const stalkGeo = new THREE.CylinderGeometry(0.008, 0.013, 1, 5);
  const lanceLeafGeo = new THREE.SphereGeometry(1, 7, 4);
  const wheatGrainGeo = new THREE.SphereGeometry(1, 6, 4);
  const wheatStemMat = new THREE.MeshStandardMaterial({ color: 0xb99a46, roughness: 0.9 });
  const leafLightMat = new THREE.MeshStandardMaterial({ color: 0x78a84a, roughness: 0.88 });
  const bambooMat = new THREE.MeshStandardMaterial({ color: 0x9d7548, roughness: 0.92 });
  const bushGeo = new THREE.IcosahedronGeometry(0.18, 1);
  const fruitSmallGeo = new THREE.SphereGeometry(0.056, 8, 6);
  const radishBodyGeo = new THREE.ConeGeometry(0.082, 0.15, 8);
  const sparkleGeo = new THREE.OctahedronGeometry(0.048, 0);

  const sproutMat = new THREE.MeshStandardMaterial({ color: 0x7ec850, roughness: 0.78 });
  const leafMidMat = new THREE.MeshStandardMaterial({ color: 0x5da844, roughness: 0.82 });
  const goldSparkleMat = new THREE.MeshStandardMaterial({
    color: 0xffe884,
    emissive: 0xffc63a,
    emissiveIntensity: 1.35,
    roughness: 0.25,
  });
  const fertSparkleMat = new THREE.MeshStandardMaterial({
    color: 0x8ef2d8,
    emissive: 0x45d6b8,
    emissiveIntensity: 0.95,
    roughness: 0.3,
  });

  const cropMats = new Map();
  function getCropMaterials(cropId) {
    if (cropMats.has(cropId)) return cropMats.get(cropId);
    const spec = getCropSpec(cropId);
    const leaf = new THREE.MeshStandardMaterial({ color: spec ? spec.leafHex : 0x5ca449, roughness: 0.82 });
    const fruit = new THREE.MeshStandardMaterial({
      color: spec ? spec.fruitHex : 0xf0c24b,
      emissive: cropId === 'moonberry' ? 0x4b68e8 : 0x000000,
      emissiveIntensity: cropId === 'moonberry' ? 0.55 : 0,
      roughness: 0.58,
    });
    const entry = { leaf, fruit };
    cropMats.set(cropId, entry);
    return entry;
  }

  // The same small sets of stalks, leaves and fruits are instanced per plot.
  function addInstances(group, geometry, material, poses, castShadow = true) {
    const mesh = new THREE.InstancedMesh(geometry, material, poses.length);
    const transform = new THREE.Object3D();
    poses.forEach(([x, y, z, sx, sy, sz, rx = 0, ry = 0, rz = 0], index) => {
      transform.position.set(x, y, z);
      transform.scale.set(sx, sy, sz);
      transform.rotation.set(rx, ry, rz);
      transform.updateMatrix();
      mesh.setMatrixAt(index, transform.matrix);
    });
    mesh.castShadow = castShadow;
    group.add(mesh);
  }

  function buildWheat(group, grain) {
    const stems = [];
    const leaves = [];
    const grains = [];
    for (const [x, z, height, tilt] of [
      [-0.16, -0.10, 0.36, -0.14], [0.04, -0.15, 0.46, 0.08],
      [0.16, -0.04, 0.39, 0.19], [-0.11, 0.12, 0.43, -0.10],
      [0.12, 0.13, 0.35, 0.10], [-0.01, 0.02, 0.50, -0.04],
    ]) {
      stems.push([x + tilt * height * 0.5, height * 0.5, z, 1, height, 1, 0, 0, -tilt]);
      leaves.push([x + 0.03, height * 0.48, z, 0.013, 0.105, 0.018, 0, x * 8, -0.62]);
      for (let i = 0; i < 3; i++) {
        for (const side of [-1, 1]) {
          grains.push([x + tilt * height + side * 0.021, height + i * 0.031, z,
            0.024, 0.038 - i * 0.004, 0.025, 0, 0, -side * 0.35 - tilt]);
        }
      }
    }
    addInstances(group, stalkGeo, wheatStemMat, stems);
    addInstances(group, lanceLeafGeo, wheatStemMat, leaves, false);
    addInstances(group, wheatGrainGeo, grain, grains);
  }

  function buildTomato(group, stage, leaf, fruit) {
    const height = stage === 3 ? 0.66 : 0.49;
    const stems = [[0, height * 0.48, 0, 1.3, height * 0.96, 1.3]];
    const darkLeaves = [];
    const lightLeaves = [];
    for (let tier = 0; tier < 3; tier++) {
      for (let branch = 0; branch < 4; branch++) {
        const angle = branch * Math.PI / 2 + tier * 0.57;
        const radius = (0.17 - tier * 0.025) * (stage === 3 ? 1 : 0.80);
        const pose = [Math.cos(angle) * radius, height * (0.32 + tier * 0.24), Math.sin(angle) * radius,
          0.115 - tier * 0.012, 0.022, 0.047, 0, -angle, 0.20];
        stems.push([pose[0] * 0.46, pose[1] - 0.022, pose[2] * 0.46,
          0.52, radius, 0.52, Math.sin(angle) * 1.15, 0, -Math.cos(angle) * 1.15]);
        (branch % 2 === 0 ? darkLeaves : lightLeaves).push(pose);
      }
    }
    addInstances(group, stalkGeo, leaf, stems);
    addInstances(group, lanceLeafGeo, leaf, darkLeaves);
    addInstances(group, lanceLeafGeo, leafLightMat, lightLeaves);
    if (stage === 3) {
      addInstances(group, fruitSmallGeo, fruit, [
        [-0.14, 0.26, 0.13, 1.18, 1.05, 1.18], [-0.08, 0.22, 0.15, 0.92, 0.89, 0.92],
        [0.15, 0.37, 0.12, 1.25, 1.12, 1.25], [0.18, 0.31, 0.10, 0.94, 0.92, 0.94],
        [-0.12, 0.48, -0.09, 1.11, 1.00, 1.11], [0.03, 0.52, 0.10, 0.87, 0.86, 0.87],
      ]);
    }
  }

  function buildCropVisual(cropId, stage) {
    const g = new THREE.Group();
    const { leaf, fruit } = getCropMaterials(cropId);

    if (stage <= 1) {
      // Adorable twin baby sprout!
      const st = new THREE.Mesh(stemGeo, sproutMat);
      st.scale.set(1, 0.55, 1);
      st.position.y = 0.055;
      const l1 = new THREE.Mesh(sproutLeafGeo, sproutMat);
      l1.scale.set(1.25, 0.45, 0.75);
      l1.position.set(-0.055, 0.11, 0);
      l1.rotation.z = 0.35;
      const l2 = l1.clone();
      l2.position.x = 0.055;
      l2.rotation.z = -0.35;
      g.add(st, l1, l2);
      return g;
    }

    if (cropId === 'tomato' || (cropId === 'wheat' && stage === 3)) {
      if (cropId === 'tomato') buildTomato(g, stage, leaf, fruit);
      else buildWheat(g, fruit);
      return g;
    }

    if (stage === 2) {
      // Mid-growth lush leafy clump!
      const mainBush = new THREE.Mesh(bushGeo, leaf);
      mainBush.scale.set(1.1, 0.85, 1.05);
      mainBush.position.y = 0.14;
      mainBush.castShadow = true;
      const topLeaf = new THREE.Mesh(bushGeo, sproutMat);
      topLeaf.scale.set(0.68, 0.75, 0.68);
      topLeaf.position.set(0.05, 0.24, -0.03);
      g.add(mainBush, topLeaf);
      return g;
    }

    // Stage 3 — Lush ripe species-distinct 3D crop!
    if (cropId === 'radish') {
      const spots = [
        [-0.11, -0.08],
        [0.12, -0.05],
        [-0.02, 0.12],
      ];
      const redCrownMat = new THREE.MeshStandardMaterial({ color: 0xe2645e, roughness: 0.72 });
      for (const [ox, oz] of spots) {
        const root = new THREE.Mesh(radishBodyGeo, fruit);
        root.rotation.x = Math.PI;
        root.position.set(ox, 0.075, oz);
        const crown = new THREE.Mesh(fruitSmallGeo, redCrownMat);
        crown.scale.set(1.3, 0.85, 1.3);
        crown.position.set(ox, 0.13, oz);
        const foliage = new THREE.Mesh(bushGeo, leaf);
        foliage.scale.set(0.68, 0.75, 0.68);
        foliage.position.set(ox, 0.24, oz);
        foliage.castShadow = true;
        g.add(root, crown, foliage);
      }
    } else {
      // Moonberry: glowing periwinkle berry clusters nestled right on the outer teal foliage!
      const bush = new THREE.Mesh(bushGeo, leaf);
      bush.scale.set(1.18, 1.06, 1.14);
      bush.position.y = 0.18;
      bush.castShadow = true;
      g.add(bush);
      for (const [bx, by, bz] of [
        [-0.17, 0.24, 0.14],
        [0.18, 0.23, 0.12],
        [0.0, 0.36, 0.06],
        [-0.12, 0.26, -0.15],
        [0.14, 0.21, -0.14],
        [0.02, 0.22, 0.20],
      ]) {
        const berry = new THREE.Mesh(fruitSmallGeo, fruit);
        berry.scale.setScalar(1.22);
        berry.position.set(bx, by, bz);
        g.add(berry);
      }
    }

    return g;
  }

  // Create 12 live slot nodes matching the 3 rows x 4 cols layout
  const plotNodes = [];
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 4; c++) {
      const idx = r * 4 + c;
      const slot = new THREE.Group();
      slot.position.set(-0.99 + c * 0.66, 0.075, -0.68 + r * 0.68);

      const tileMesh = new THREE.Mesh(tileGeo, tileGrassMat);
      tileMesh.receiveShadow = true;
      slot.add(tileMesh);

      // Subtle soil ridges (visible when tilled or watered)
      const ridgeGroup = new THREE.Group();
      for (const rz of [-0.15, 0, 0.15]) {
        const rg = new THREE.Mesh(ridgeGeo, dryRidgeMat);
        rg.position.set(0, 0.036, rz);
        rg.rotation.y = (idx % 3 - 1) * 0.065;
        rg.receiveShadow = true;
        ridgeGroup.add(rg);
      }
      ridgeGroup.visible = false;
      slot.add(ridgeGroup);

      const cropHolder = new THREE.Group();
      cropHolder.position.y = 0.035;
      slot.add(cropHolder);

      const support = new THREE.Mesh(stalkGeo, bambooMat);
      support.position.set(0.09, 0.39, -0.10);
      support.scale.set(1.45, 0.72, 1.45);
      support.rotation.z = -0.12;
      support.castShadow = true;
      support.visible = false;
      slot.add(support);

      // Ripe golden harvest sparkle / fertilizer sparkle diamond hovering softly above plot
      const ripeSparkle = new THREE.Mesh(sparkleGeo, goldSparkleMat);
      ripeSparkle.position.set(0, 0.56, 0);
      ripeSparkle.visible = false;
      slot.add(ripeSparkle);

      const fertSparkle = new THREE.Mesh(sparkleGeo, fertSparkleMat);
      fertSparkle.scale.setScalar(0.68);
      fertSparkle.position.set(0.18, 0.34, 0.14);
      fertSparkle.visible = false;
      slot.add(fertSparkle);

      farmGroup.add(slot);
      plotNodes.push({
        idx,
        slot,
        tileMesh,
        ridgeGroup,
        cropHolder,
        support,
        ripeSparkle,
        fertSparkle,
        cachedSig: '',
        isRipe: false,
        isFertilized: false,
      });
    }
  }

  inlandVisualGroup.add(farmGroup);

  const farmPlotAnchor = new THREE.Vector3(farmX, farmY + 0.4, farmZ + plotD * 0.5 + 0.36);

  function syncPlots(plots = []) {
    for (let i = 0; i < plotNodes.length; i++) {
      const node = plotNodes[i];
      const data = plots[i];
      if (!data) continue;

      const soil = data.soilState || 'grass';
      if (soil === 'watered') {
        node.tileMesh.material = tileWateredMat;
        node.ridgeGroup.visible = true;
        node.ridgeGroup.children.forEach((m) => (m.material = wetRidgeMat));
      } else if (soil === 'tilled') {
        node.tileMesh.material = tileTilledMat;
        node.ridgeGroup.visible = true;
        node.ridgeGroup.children.forEach((m) => (m.material = dryRidgeMat));
      } else {
        node.tileMesh.material = tileGrassMat;
        node.ridgeGroup.visible = false;
      }

      const crop = data.cropId ? getCropSpec(data.cropId) : null;
      const stage = crop
        ? (data.growthDays || 0) >= crop.growDays
          ? 3
          : (data.growthDays || 0) > 0 && crop.growDays >= 2
            ? 2
            : 1
        : 0;
      const sig = crop ? `${crop.id}:${stage}` : 'empty';
      if (sig !== node.cachedSig) {
        node.cachedSig = sig;
        node.support.visible = crop?.id === 'tomato' && stage >= 2;
        while (node.cropHolder.children.length > 0) {
          const plant = node.cropHolder.children[0];
          plant.traverse((part) => {
            if (part.isInstancedMesh) part.dispose();
          });
          node.cropHolder.remove(plant);
        }
        if (crop && stage > 0) {
          const plant = buildCropVisual(crop.id, stage);
          plant.rotation.y = (i % 5 - 2) * 0.19;
          plant.scale.setScalar(0.94 + (i % 4) * 0.045);
          node.cropHolder.add(plant);
        }
      }

      node.ripeBaseY = crop?.id === 'tomato' ? 0.81 : crop?.id === 'wheat' ? 0.66 : 0.56;
      node.isRipe = Boolean(crop && stage >= 3);
      node.isFertilized = Boolean(crop && data.fertilized && !node.isRipe);
      node.ripeSparkle.visible = node.isRipe;
      node.fertSparkle.visible = node.isFertilized;
    }
  }

  function update(elapsedTime, nightGlow = 0.25) {
    const mb = cropMats.get('moonberry');
    if (mb) {
      mb.fruit.emissiveIntensity = 0.35 + nightGlow * 1.45;
    }
    for (let i = 0; i < plotNodes.length; i++) {
      const n = plotNodes[i];
      if (n.cropHolder.children.length > 0) {
        n.cropHolder.rotation.z = Math.sin(elapsedTime * 1.9 + i * 0.7) * 0.045;
      }
      if (n.isRipe) {
        n.ripeSparkle.position.y = n.ripeBaseY + Math.sin(elapsedTime * 3.4 + i) * 0.055;
        n.ripeSparkle.rotation.y = elapsedTime * 2.2 + i;
      }
      if (n.isFertilized) {
        n.fertSparkle.position.y = 0.32 + Math.cos(elapsedTime * 2.8 + i * 1.3) * 0.04;
        n.fertSparkle.rotation.y = -elapsedTime * 1.8 + i;
      }
    }
  }

  return {
    farmGroup,
    farmPlotAnchor,
    syncPlots,
    update,
  };
}
