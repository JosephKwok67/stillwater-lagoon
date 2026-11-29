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

  // Soft perimeter colliders so player walks right up to the front edge cleanly without clipping through posts
  if (addLandCollider) {
    addLandCollider({ x: farmX - plotW * 0.5 - 0.12, z: farmZ - plotD * 0.5 - 0.12, radius: 0.34 });
    addLandCollider({ x: farmX + plotW * 0.5 + 0.16, z: farmZ + plotD * 0.5 + 0.04, radius: 0.34 });
  }

  // Shared crop geometries & materials (super lightweight, zero per-frame allocations!)
  const tileGeo = new THREE.BoxGeometry(0.58, 0.06, 0.58);
  const ridgeGeo = new THREE.BoxGeometry(0.50, 0.032, 0.085);
  const sproutLeafGeo = new THREE.SphereGeometry(0.072, 7, 5);
  const stemGeo = new THREE.CylinderGeometry(0.016, 0.022, 0.22, 6);
  const stalkGeo = new THREE.CylinderGeometry(0.018, 0.024, 0.42, 6);
  const wheatHeadGeo = new THREE.CapsuleGeometry(0.038, 0.14, 4, 7);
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
    if (cropId === 'wheat') {
      const offsets = [
        [-0.14, -0.11, 0.08],
        [0.12, -0.12, -0.09],
        [-0.08, 0.12, -0.06],
        [0.14, 0.11, 0.1],
        [0.0, 0.0, 0.02],
      ];
      for (const [ox, oz, tilt] of offsets) {
        const stalk = new THREE.Mesh(stalkGeo, leaf);
        stalk.position.set(ox, 0.20, oz);
        stalk.rotation.z = tilt;
        const head = new THREE.Mesh(wheatHeadGeo, fruit);
        head.position.set(ox - tilt * 0.18, 0.41, oz);
        head.rotation.z = tilt * 1.4;
        head.castShadow = true;
        g.add(stalk, head);
      }
    } else if (cropId === 'radish') {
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
    } else if (cropId === 'tomato') {
      const bush = new THREE.Mesh(bushGeo, leaf);
      bush.scale.set(1.22, 1.12, 1.18);
      bush.position.y = 0.20;
      bush.castShadow = true;
      g.add(bush);
      for (const [tx, ty, tz] of [
        [-0.17, 0.25, 0.16],
        [0.18, 0.22, 0.14],
        [0.01, 0.37, 0.08],
        [-0.14, 0.21, -0.15],
        [0.15, 0.30, -0.11],
        [0.0, 0.24, 0.21],
      ]) {
        const tom = new THREE.Mesh(fruitSmallGeo, fruit);
        tom.scale.setScalar(1.18);
        tom.position.set(tx, ty, tz);
        tom.castShadow = true;
        g.add(tom);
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
        const rg = new THREE.Mesh(ridgeGeo, tileTilledMat);
        rg.position.set(0, 0.036, rz);
        rg.receiveShadow = true;
        ridgeGroup.add(rg);
      }
      ridgeGroup.visible = false;
      slot.add(ridgeGroup);

      const cropHolder = new THREE.Group();
      cropHolder.position.y = 0.035;
      slot.add(cropHolder);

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
        node.ridgeGroup.children.forEach((m) => (m.material = tileWateredMat));
      } else if (soil === 'tilled') {
        node.tileMesh.material = tileTilledMat;
        node.ridgeGroup.visible = true;
        node.ridgeGroup.children.forEach((m) => (m.material = tileTilledMat));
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
        while (node.cropHolder.children.length > 0) {
          node.cropHolder.remove(node.cropHolder.children[0]);
        }
        if (crop && stage > 0) {
          node.cropHolder.add(buildCropVisual(crop.id, stage));
        }
      }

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
        n.ripeSparkle.position.y = 0.56 + Math.sin(elapsedTime * 3.4 + i) * 0.055;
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
