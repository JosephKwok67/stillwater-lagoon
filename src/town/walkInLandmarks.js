import * as THREE from 'three';
import { getWorldElevation } from '../terrain.js';
import { clamp } from '../noise.js';
import { prepareCutawayMaterials } from './cottage.js';

/**
 * v2.5.0 Seamless Walk-In Landmarks:
 *   1. Seaside Tavern (`seaside_tavern` at [13.7, 3.2, -48.4], rotY = -PI/2)
 *   2. Grand Market Exchange (`grand_market_hall` at [-0.2, 3.2, -60.3], rotY = 0)
 *
 * Preserves 100% of the Blender 5.3 Cycles 2048px baked exterior GLB shells when outdoors,
 * then smoothly dissolves the exterior shell in 180ms on entry to unveil warm-lit,
 * rotated-OBB collision-safe walk-in interior halls!
 */

const WALKIN_LANDMARK_SPECS = {
  seaside_tavern: {
    id: 'seaside_tavern',
    nameZh: '海滨小酒馆与料理屋',
    width: 6.0,
    depth: 4.6,
    floorY: 0.24,
    wallHeight: 2.35,
    doorX: 0.0,
    doorW: 1.24,
    doorH: 1.85,
    counterActionLabel: '在小满酒馆吧台打开食谱与点单',
    counterLocal: [0.0, 0.85, -1.15],
  },
  grand_market_hall: {
    id: 'grand_market_hall',
    nameZh: '静水中央市集交易所',
    width: 8.6,
    depth: 6.0,
    floorY: 0.28,
    wallHeight: 2.65,
    doorX: 0.0,
    doorW: 1.48,
    doorH: 2.0,
    counterActionLabel: '在交易所柜台办理四港晨昏买卖',
    counterLocal: [0.0, 0.9, -1.55],
  },
};

export function isWalkInLandmarkId(lotId) {
  return Boolean(WALKIN_LANDMARK_SPECS[lotId]);
}

function buildInteriorHall(spec, { timberMat, darkTimberMat, stoneMat }) {
  const group = new THREE.Group();
  group.name = `WalkInHall_${spec.id}`;
  const { width, depth, floorY, wallHeight } = spec;

  const floorMat = new THREE.MeshStandardMaterial({
    color: spec.id === 'seaside_tavern' ? 0xc28a52 : 0xd6c7ab,
    roughness: 0.84,
  });
  const wallMat = new THREE.MeshStandardMaterial({
    color: spec.id === 'seaside_tavern' ? 0xf3e4c9 : 0xf7efe0,
    roughness: 0.88,
  });
  const brickMat = new THREE.MeshStandardMaterial({ color: 0xb8583e, roughness: 0.88 });
  const slateMat = new THREE.MeshStandardMaterial({ color: 0x324148, roughness: 0.82 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xe6be5c, roughness: 0.34, metalness: 0.55 });
  const candleGlow = new THREE.MeshStandardMaterial({
    color: 0xffdf8c,
    emissive: 0xffb242,
    emissiveIntensity: 1.4,
    roughness: 0.25,
  });

  // Interior floor + low cutaway interior wainscot walls (keeps camera view 100% unobstructed!)
  const floor = new THREE.Mesh(new THREE.BoxGeometry(width - 0.2, 0.08, depth - 0.2), floorMat);
  floor.position.y = floorY + 0.02;
  floor.receiveShadow = true;
  group.add(floor);

  const lowH = 1.05;
  const backW = new THREE.Mesh(new THREE.BoxGeometry(width - 0.14, wallHeight * 0.72, 0.16), wallMat);
  backW.position.set(0, floorY + wallHeight * 0.36, -depth * 0.5 + 0.08);
  backW.receiveShadow = true;
  const leftW = new THREE.Mesh(new THREE.BoxGeometry(0.16, lowH, depth - 0.14), wallMat);
  leftW.position.set(-width * 0.5 + 0.08, floorY + lowH * 0.5, 0);
  const rightW = new THREE.Mesh(new THREE.BoxGeometry(0.16, lowH, depth - 0.14), wallMat);
  rightW.position.set(width * 0.5 - 0.08, floorY + lowH * 0.5, 0);
  group.add(backW, leftW, rightW);

  // Warm overhead interior light
  const intLight = new THREE.PointLight(0xffd68c, 1.75, 11.5, 1.5);
  intLight.position.set(0, floorY + wallHeight * 0.82, 0);
  group.add(intLight);

  const solidBoxes = [];

  if (spec.id === 'seaside_tavern') {
    // Brick cooking bar + glowing stew cauldron + hanging wine barrels + menu chalkboard
    const bar = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.92, 0.72), brickMat);
    bar.position.set(0, floorY + 0.46, -1.55);
    bar.castShadow = true;
    bar.receiveShadow = true;
    const barTop = new THREE.Mesh(new THREE.BoxGeometry(3.36, 0.08, 0.84), timberMat);
    barTop.position.set(0, floorY + 0.95, -1.55);
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.17, 0.22, 12), slateMat);
    pot.position.set(-0.75, floorY + 1.10, -1.55);
    const soupGlow = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.04, 12), candleGlow);
    soupGlow.position.set(-0.75, floorY + 1.21, -1.55);
    const menuBoard = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.88, 0.07), slateMat);
    menuBoard.position.set(0, floorY + 1.55, -depth * 0.5 + 0.20);
    const chalkMat = new THREE.MeshStandardMaterial({ color: 0xf7ecd2, emissive: 0xffe4a0, emissiveIntensity: 0.35, roughness: 0.7 });
    for (let r = 0; r < 3; r++) {
      const line = new THREE.Mesh(new THREE.BoxGeometry(1.18 - r * 0.14, 0.06, 0.03), chalkMat);
      line.position.set(-0.08, floorY + 1.74 - r * 0.20, -depth * 0.5 + 0.24);
      group.add(line);
    }
    const runner = new THREE.Mesh(
      new THREE.BoxGeometry(1.35, 0.02, 2.35),
      new THREE.MeshStandardMaterial({ color: 0xc95e40, roughness: 0.94 })
    );
    runner.position.set(0, floorY + 0.065, 0.55);
    runner.receiveShadow = true;
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.62, 12), darkTimberMat);
    barrel.rotation.z = Math.PI * 0.5;
    barrel.position.set(1.95, floorY + 0.42, -1.65);
    group.add(bar, barTop, pot, soupGlow, menuBoard, runner, barrel);
    solidBoxes.push({ minX: -1.75, maxX: 2.35, minZ: -2.05, maxZ: -1.10 });

    // 2 Cozy candlelit oak dining tables on left & right wings (clear central aisle!)
    for (const [tx, tz] of [
      [-1.75, 0.65],
      [1.75, 0.65],
    ]) {
      const top = new THREE.Mesh(new THREE.CylinderGeometry(0.54, 0.54, 0.07, 14), timberMat);
      top.position.set(tx, floorY + 0.62, tz);
      top.castShadow = true;
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 0.60, 8), darkTimberMat);
      leg.position.set(tx, floorY + 0.30, tz);
      const candle = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.12, 8), candleGlow);
      candle.position.set(tx, floorY + 0.72, tz);
      group.add(top, leg, candle);
      solidBoxes.push({ minX: tx - 0.60, maxX: tx + 0.60, minZ: tz - 0.60, maxZ: tz + 0.60 });
    }
  } else {
    // Grand Market Exchange Hall: Uncle Shen's long oak trading counter + 4-Port live wooden rate board + cargo crates!
    const counter = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.96, 0.82), darkTimberMat);
    counter.position.set(0, floorY + 0.48, -1.95);
    counter.castShadow = true;
    const top = new THREE.Mesh(new THREE.BoxGeometry(4.76, 0.08, 0.92), timberMat);
    top.position.set(0, floorY + 1.0, -1.95);
    // Brass scale / abacus centerpiece
    const scaleBase = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 0.28, 10), brassMat);
    scaleBase.position.set(0, floorY + 1.18, -1.92);
    const scaleBar = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.04, 0.04), brassMat);
    scaleBar.position.set(0, floorY + 1.32, -1.92);
    // 4-Port Quote Board mounted on back wall with 4 port-color strips
    const boardFrame = new THREE.Mesh(new THREE.BoxGeometry(4.2, 1.15, 0.08), slateMat);
    boardFrame.position.set(0, floorY + 1.72, -depth * 0.5 + 0.20);
    const portCols = [0x2e8b80, 0xd95b43, 0x6b7e8c, 0x5a62a8];
    const chalkRowMat = new THREE.MeshStandardMaterial({ color: 0xf7ecd2, emissive: 0xffe4a0, emissiveIntensity: 0.35, roughness: 0.7 });
    for (let i = 0; i < 4; i++) {
      const strip = new THREE.Mesh(
        new THREE.BoxGeometry(0.84, 0.18, 0.04),
        new THREE.MeshStandardMaterial({ color: portCols[i], roughness: 0.7 })
      );
      strip.position.set(-1.44 + i * 0.96, floorY + 2.08, -depth * 0.5 + 0.25);
      group.add(strip);
      for (let r = 0; r < 2; r++) {
        const barLine = new THREE.Mesh(new THREE.BoxGeometry(0.66 - r * 0.12, 0.06, 0.03), chalkRowMat);
        barLine.position.set(-1.44 + i * 0.96, floorY + 1.76 - r * 0.22, -depth * 0.5 + 0.25);
        group.add(barLine);
      }
    }
    const marketRunner = new THREE.Mesh(
      new THREE.BoxGeometry(2.15, 0.02, 3.15),
      new THREE.MeshStandardMaterial({ color: 0x3b8a84, roughness: 0.94 })
    );
    marketRunner.position.set(0, floorY + 0.065, 0.55);
    marketRunner.receiveShadow = true;
    const marketRunnerTrim = new THREE.Mesh(
      new THREE.BoxGeometry(1.85, 0.024, 2.85),
      new THREE.MeshStandardMaterial({ color: 0xf2d99b, roughness: 0.92 })
    );
    marketRunnerTrim.position.set(0, floorY + 0.066, 0.55);
    group.add(counter, top, scaleBase, scaleBar, boardFrame, marketRunner, marketRunnerTrim);
    solidBoxes.push({ minX: -2.45, maxX: 2.45, minZ: -2.48, maxZ: -1.45 });

    // Side sample display racks (left & right walls, wide central promenade)
    for (const sx of [-3.35, 3.35]) {
      const rack = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.78, 2.2), timberMat);
      rack.position.set(sx, floorY + 0.39, 0.35);
      rack.castShadow = true;
      const crate = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.42, 0.52), stoneMat);
      crate.position.set(sx, floorY + 0.98, 0.0);
      group.add(rack, crate);
      solidBoxes.push({ minX: sx - 0.44, maxX: sx + 0.44, minZ: -0.85, maxZ: 1.55 });
    }
  }

  // Real openable wooden entrance door hinged at front opening (`z = +depth * 0.5`)
  const doorPivot = new THREE.Group();
  doorPivot.position.set(spec.doorX - spec.doorW * 0.5, floorY, depth * 0.5);
  const doorLeaf = new THREE.Mesh(
    new THREE.BoxGeometry(spec.doorW, spec.doorH, 0.09),
    new THREE.MeshStandardMaterial({ color: 0x8f5830, roughness: 0.76 })
  );
  doorLeaf.position.set(spec.doorW * 0.5, spec.doorH * 0.5, 0);
  doorLeaf.castShadow = true;
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), brassMat);
  knob.position.set(spec.doorW - 0.14, spec.doorH * 0.48, 0.06);
  doorPivot.add(doorLeaf, knob);
  group.add(doorPivot);

  return { group, doorPivot, solidBoxes, intLight };
}

export function registerWalkInLandmarks({
  lots,
  inlandVisualGroup,
  enterableBuildings,
  walkableDecks,
  timberMat,
  darkTimberMat,
  stoneMat,
}) {
  const recordsById = {};

  for (const lot of lots || []) {
    const spec = WALKIN_LANDMARK_SPECS[lot.id];
    if (!spec) continue;

    const [wx, , wz] = lot.position;
    const wy = getWorldElevation(wx, wz);
    const rotY = lot.rotY || 0;
    const cosR = Math.cos(rotY);
    const sinR = Math.sin(rotY);

    const { group, doorPivot, solidBoxes } = buildInteriorHall(spec, {
      timberMat,
      darkTimberMat,
      stoneMat,
    });
    group.position.set(wx, wy, wz);
    group.rotation.y = rotY;
    // Start hidden until player steps near/inside so exterior GLB renders 100% cleanly!
    group.visible = false;
    inlandVisualGroup.add(group);

    // Exterior shell holder (Cycles GLB attaches here so it dissolves smoothly on walk-in!)
    const roofCutawayGroup = new THREE.Group();
    roofCutawayGroup.name = `WalkInExterior_${spec.id}`;
    roofCutawayGroup.position.set(wx, wy, wz);
    roofCutawayGroup.rotation.y = rotY;
    inlandVisualGroup.add(roofCutawayGroup);

    const toLocal = (px, pz) => {
      const dx = px - wx;
      const dz = pz - wz;
      return {
        lx: dx * cosR - dz * sinR,
        lz: dx * sinR + dz * cosR,
      };
    };
    const toWorld = (lx, ly, lz) =>
      new THREE.Vector3(wx + lx * cosR + lz * sinR, wy + ly, wz - lx * sinR + lz * cosR);

    const { width, depth, floorY, doorX, doorW } = spec;
    const wallT = 0.24;
    const doorWorldPos = toWorld(doorX, floorY + 0.85, depth * 0.5 + 0.15);
    const interiorCenterWorld = toWorld(0, floorY + 0.65, 0);
    const counterWorldPos = toWorld(spec.counterLocal[0], floorY + spec.counterLocal[1], spec.counterLocal[2]);

    walkableDecks.push({
      contains: (px, pz) => {
        const { lx, lz } = toLocal(px, pz);
        return Math.abs(lx) <= width * 0.5 + 0.2 && lz >= -depth * 0.5 && lz <= depth * 0.5 + 0.85;
      },
      getY: (px, pz) => {
        const { lz } = toLocal(px, pz);
        if (lz <= depth * 0.5 + 0.2) return wy + floorY + 0.05;
        const t = clamp((lz - (depth * 0.5 + 0.2)) / 0.65, 0, 1);
        return THREE.MathUtils.lerp(wy + floorY + 0.05, getWorldElevation(px, pz), t);
      },
    });

    const record = {
      id: spec.id,
      nameZh: spec.nameZh,
      isWalkInLandmark: true,
      group,
      interiorGroup: group,
      roofCutawayGroup,
      roofBaseY: wy,
      cutawayMaterials: [],
      doorPivot,
      aquarium: null,
      dims: { width, depth, floorY, wallT, doorX, doorW, wallHeight: spec.wallHeight },
      worldPos: new THREE.Vector3(wx, wy, wz),
      rotY,
      doorWorldPos,
      interiorCenterWorld,
      worldAnchors: {
        counter: counterWorldPos,
      },
      counterActionLabel: spec.counterActionLabel,
      isDoorOpen: false,
      doorOpenAmount: 0,
      roofFade: 0,
      playerInside: false,
      toLocal,
      toWorld,
      toggleDoor() {
        record.isDoorOpen = !record.isDoorOpen;
        return record.isDoorOpen;
      },
      setDoorOpen(open) {
        record.isDoorOpen = Boolean(open);
      },
      attachExteriorGlb(modelClone) {
        while (roofCutawayGroup.children.length > 0) {
          roofCutawayGroup.remove(roofCutawayGroup.children[0]);
        }
        roofCutawayGroup.add(modelClone);
        record.cutawayMaterials = prepareCutawayMaterials(roofCutawayGroup);
      },
      isPointInside(px, pz, margin = 0.12) {
        const { lx, lz } = toLocal(px, pz);
        return Math.abs(lx) < width * 0.5 - margin && Math.abs(lz) < depth * 0.5 - margin;
      },
      resolveCollision(pos, r = 0.28) {
        const { lx, lz } = toLocal(pos.x, pos.z);
        const halfW = width * 0.5;
        const halfD = depth * 0.5;
        if (Math.abs(lx) > halfW + 1.4 || Math.abs(lz) > halfD + 1.4) return;

        let nlx = lx;
        let nlz = lz;
        const pushBox = (minX, maxX, minZ, maxZ) => {
          const cx = clamp(nlx, minX, maxX);
          const cz = clamp(nlz, minZ, maxZ);
          const dx = nlx - cx;
          const dz = nlz - cz;
          const d2 = dx * dx + dz * dz;
          if (d2 >= r * r) return;
          if (d2 > 1e-8) {
            const d = Math.sqrt(d2);
            nlx += (dx / d) * (r - d);
            nlz += (dz / d) * (r - d);
          } else {
            const penL = Math.abs(nlx - minX);
            const penR = Math.abs(maxX - nlx);
            const penB = Math.abs(nlz - minZ);
            const penF = Math.abs(maxZ - nlz);
            const mPen = Math.min(penL, penR, penB, penF);
            if (mPen === penL) nlx = minX - r;
            else if (mPen === penR) nlx = maxX + r;
            else if (mPen === penB) nlz = minZ - r;
            else nlz = maxZ + r;
          }
        };

        // 4 Perimeter walls with doorway opening when door is open!
        pushBox(-halfW, halfW, -halfD, -halfD + wallT);
        pushBox(-halfW, -halfW + wallT, -halfD, halfD);
        pushBox(halfW - wallT, halfW, -halfD, halfD);

        const doorLeft = doorX - doorW * 0.5;
        const doorRight = doorX + doorW * 0.5;
        pushBox(-halfW, doorLeft, halfD - wallT, halfD);
        pushBox(doorRight, halfW, halfD - wallT, halfD);
        if (!record.isDoorOpen || record.doorOpenAmount < 0.65) {
          pushBox(doorLeft, doorRight, halfD - wallT, halfD);
        }

        // Interior counters & tables
        for (const box of solidBoxes) {
          pushBox(box.minX, box.maxX, box.minZ, box.maxZ);
        }

        if (nlx !== lx || nlz !== lz) {
          const w = toWorld(nlx, 0, nlz);
          pos.x = w.x;
          pos.z = w.z;
        }
      },
    };

    enterableBuildings.push(record);
    recordsById[spec.id] = record;
  }

  return recordsById;
}
