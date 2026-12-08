import * as THREE from 'three';
import { mulberry32, clamp } from './noise.js';
import { getWorldElevation, getShoreZ, getTerrainSlope } from './terrain.js';
import { isIslandDataReady, getIslandLots } from './world/islandData.js';
import {
  createWoodPlankTexture,
  createStuccoTexture,
  createRoofTileTexture,
  createCobbleTexture,
} from './textures.js';
import {
  HOME_SPEC,
  FARM_PLOT_SPEC,
  MARKET_STALL_SPEC,
  LIGHTHOUSE_SPEC,
  QUAY_SPEC,
  PROMENADE_SPEC,
  PIER_SPECS,
  VILLAGE_HOUSE_SPECS,
  getLanternPostSpots,
} from './world/layout.js';
import { SpatialHash2D } from './world/spatialHash.js';
import { createCottage } from './town/cottage.js';
import { buildWoodenPier } from './town/pier.js';
import { buildFarmGarden3d } from './town/farmGarden3d.js';
import { buildIslandLandmarksSystem } from './town/islandLandmarks.js';
import { attachHomeSunroomAndDecor } from './town/homeSunroomAndDecor.js';
import { buildOuterReefsAndHorizonPorts } from './town/outerReefsAndPorts.js';
import { registerWalkInLandmarks } from './town/walkInLandmarks.js';
import {
  buildInstancedQuayAndBoulders,
  buildInstancedFlagstones,
  buildInstancedTreesAndBushes,
  buildInstancedSmoke,
} from './town/foliageAndProps.js';

/**
 * Builds the entire Lakeside Town with:
 * - Seamless Walk-In Open-Door Cottages (Player's Home w/ Live 3D Aquarium, Artisan Workshop, East Cabin)
 * - 3 Walkable Wooden Piers (Home Pier, Fish Market Pier, Lighthouse Jetty)
 * - Reserved Sunny Garden Farm Plot beside Player's Home
 * - Fish Market Stall, Eastern Lighthouse, GPU-Instanced Trees/Bushes/Quay/Rocks/Smoke
 * - SpatialHash2D O(1) land collision lookups & inland/shoreline group split for water refraction culling
 */
export function buildLakesideTown(scene) {
  const rng = mulberry32(20261201);
  const townGroup = new THREE.Group();
  townGroup.name = 'LakesideTown';
  scene.add(townGroup);

  // Split into shoreline/water-contact structures (visible in water refraction depth pass)
  // vs strictly inland structures (skipped during off-screen water refraction pass -> major P0 GPU savings!)
  const shoreWaterGroup = new THREE.Group();
  shoreWaterGroup.name = 'Town_ShoreWater';
  const inlandVisualGroup = new THREE.Group();
  inlandVisualGroup.name = 'Town_InlandVisual';
  townGroup.add(shoreWaterGroup, inlandVisualGroup);

  const woodTex = createWoodPlankTexture();
  const cobbleTex = createCobbleTexture();

  // Codex Ghibli Lookdev Seamless Textures (warm cream plaster, sunlit terracotta shingles, honey wood trim)
  const ghibliTexLoader = typeof document !== 'undefined' ? new THREE.TextureLoader() : null;
  const loadGhibliSeamless = (path, rx = 2, ry = 2) => {
    if (!ghibliTexLoader) return null;
    const t = ghibliTexLoader.load(path);
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(rx, ry);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };
  const ghibliPlasterTex = loadGhibliSeamless('assets/textures/ghibli/tex_plaster_warm_cream.jpg', 2, 2);
  const ghibliRoofTex = loadGhibliSeamless('assets/textures/ghibli/tex_roof_shingles_warm.jpg', 2.4, 2.4);
  const ghibliRoofTerracottaTex = loadGhibliSeamless('assets/textures/ghibli/tex_roof_terracotta.jpg', 2.4, 2.4);
  const ghibliWoodTrimTex = loadGhibliSeamless('assets/textures/ghibli/tex_wood_trim_warm.jpg', 1.6, 1.6);
  const ghibliTimberPierTex = loadGhibliSeamless('assets/textures/ghibli/tex_timber_pier.jpg', 1.0, 1.0);
  const ghibliCobblePlazaTex = loadGhibliSeamless('assets/textures/ghibli/tex_cobble_plaza.jpg', 3.2, 3.2);
  const ghibliStoneWallTex = loadGhibliSeamless('assets/textures/ghibli/tex_stone_wall.jpg', 2.2, 1.4);

  const wallMats = {
    cream: new THREE.MeshStandardMaterial({ map: ghibliPlasterTex || createStuccoTexture('#faf2e3'), color: 0xfffaf0, roughness: 0.86 }),
    ochre: new THREE.MeshStandardMaterial({ map: ghibliPlasterTex || createStuccoTexture('#f5dfaf'), color: 0xf7e3b8, roughness: 0.86 }),
    peach: new THREE.MeshStandardMaterial({ map: ghibliPlasterTex || createStuccoTexture('#f7d5c5'), color: 0xfadbd0, roughness: 0.86 }),
    sage: new THREE.MeshStandardMaterial({ map: ghibliPlasterTex || createStuccoTexture('#e1ebd9'), color: 0xe6f0df, roughness: 0.86 }),
  };

  const roofMats = {
    red: new THREE.MeshStandardMaterial({ map: ghibliRoofTex || createRoofTileTexture('#d95b42', '#9c3a28', '#ee7c61'), color: 0xfff0e8, roughness: 0.78 }),
    terracotta: new THREE.MeshStandardMaterial({ map: ghibliRoofTerracottaTex || ghibliRoofTex || createRoofTileTexture('#e07e4e', '#a85630', '#f09b6e'), color: 0xffe8d6, roughness: 0.78 }),
    slate: new THREE.MeshStandardMaterial({ map: ghibliRoofTex || createRoofTileTexture('#5a7c8f', '#3d5869', '#779cb0'), color: 0x8cb8cf, roughness: 0.76 }),
  };

  const shutterMats = {
    teal: new THREE.MeshStandardMaterial({ color: 0x4c9194, roughness: 0.78 }),
    blue: new THREE.MeshStandardMaterial({ color: 0x5f85ab, roughness: 0.78 }),
    green: new THREE.MeshStandardMaterial({ color: 0x679962, roughness: 0.78 }),
  };

  const timberMat = new THREE.MeshStandardMaterial({ map: ghibliTimberPierTex || ghibliWoodTrimTex || woodTex, color: 0xf2d9b8, roughness: 0.80 });
  const darkTimberMat = new THREE.MeshStandardMaterial({ map: ghibliWoodTrimTex || ghibliTimberPierTex || undefined, color: 0xb38252, roughness: 0.84 });
  const stoneMat = new THREE.MeshStandardMaterial({ map: ghibliStoneWallTex || undefined, color: 0xd6d0c2, roughness: 0.90 });
  const cobbleMat = new THREE.MeshStandardMaterial({
    map: ghibliCobblePlazaTex || cobbleTex,
    color: 0xf4eee0,
    roughness: 0.92,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -2,
  });

  const windowMat = new THREE.MeshStandardMaterial({
    color: 0xffe4a1,
    emissive: 0xffb74d,
    emissiveIntensity: 0.45,
    roughness: 0.25,
  });
  const lanternGlassMat = new THREE.MeshStandardMaterial({
    color: 0xfff0b2,
    emissive: 0xffc04d,
    emissiveIntensity: 1.5,
    roughness: 0.2,
  });
  const ironMat = new THREE.MeshStandardMaterial({ color: 0x36312d, roughness: 0.5, metalness: 0.45 });

  const townColliders = [];
  const landCircleColliders = [];
  const landColliderGrid = new SpatialHash2D(4.0);
  const walkableDecks = [];
  const docks = [];
  const enterableBuildings = [];
  const warmLights = [];
  const smokeSources = [];

  function addLandCollider(circle) {
    landCircleColliders.push(circle);
    landColliderGrid.insert(circle);
  }

  // Shared lantern geometries
  const lanternArmGeo = new THREE.BoxGeometry(0.28, 0.04, 0.04);
  const lanternBulbGeo = new THREE.CylinderGeometry(0.07, 0.06, 0.16, 8);
  const lanternCapGeo = new THREE.ConeGeometry(0.11, 0.08, 8);
  const lanternPostRecords = [];
  const hillsideCottageRecords = [];
  const extraWindowMats = [];
  const extraLanternGlassMats = [];

  const addLanternPost = (x, y, z, height = 1.65, addPointLight = false, parent = inlandVisualGroup, rotY = 0) => {
    const post = new THREE.Group();
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.06, height, 7), ironMat);
    pole.position.y = height * 0.5;
    pole.castShadow = true;
    const arm = new THREE.Mesh(lanternArmGeo, ironMat);
    arm.position.set(0.12, height - 0.04, 0);
    const bulb = new THREE.Mesh(lanternBulbGeo, lanternGlassMat);
    bulb.position.set(0.24, height - 0.16, 0);
    const cap = new THREE.Mesh(lanternCapGeo, ironMat);
    cap.position.set(0.24, height - 0.05, 0);
    post.add(pole, arm, bulb, cap);

    if (addPointLight) {
      const pt = new THREE.PointLight(0xffcb66, 1.05, 8.2, 1.75);
      pt.position.set(Math.sin(rotY) * 0.42, height - 0.28, Math.cos(rotY) * 0.42);
      post.add(pt);
      warmLights.push({ light: pt, base: 1.05, essential: false });
    }
    post.position.set(x, y, z);
    parent.add(post);
    lanternPostRecords.push({
      x,
      y,
      z,
      height,
      rotY,
      parent,
      procMeshes: [pole, arm, bulb, cap],
    });
  };

  /**
   * Registers an enterable walk-in building with local-space OBB doorway collision,
   * openable hinged door state, and smooth roof cutaway transition!
   */
  function registerEnterableBuilding(cottage, wx, wy, wz, rotY, hasPorch = false) {
    cottage.group.position.set(wx, wy, wz);
    cottage.group.rotation.y = rotY;
    cottage.group.updateMatrixWorld(true);
    inlandVisualGroup.add(cottage.group);

    if (cottage.chimneyTopLocal) {
      const wp = cottage.chimneyTopLocal.clone().applyMatrix4(cottage.group.matrixWorld);
      smokeSources.push(wp);
    }
    if (cottage.interiorLight) {
      warmLights.push({ light: cottage.interiorLight, base: 1.35, essential: true });
    }

    const cosR = Math.cos(rotY);
    const sinR = Math.sin(rotY);
    const { width, depth, floorY, wallT, doorX, doorW, porchD = 1.22 } = cottage.dims;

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

    const doorWorldPos = toWorld(doorX, floorY + 0.65, depth * 0.5);
    const interiorCenterWorld = toWorld(0, floorY + 0.5, 0);

    const porchExtraZ = hasPorch ? porchD + 0.68 : 0.35;
    walkableDecks.push({
      contains: (px, pz) => {
        const { lx, lz } = toLocal(px, pz);
        if (
          record.id === 'player_home' &&
          record.sunroomBuilt &&
          lx >= width * 0.5 - 0.15 &&
          lx <= 4.84 &&
          lz >= -1.72 &&
          lz <= 1.56
        ) {
          return true;
        }
        return (
          Math.abs(lx) <= width * 0.5 + 0.22 &&
          lz >= -depth * 0.5 + 0.05 &&
          lz <= depth * 0.5 + porchExtraZ
        );
      },
      getY: (px, pz) => {
        const { lx, lz } = toLocal(px, pz);
        if (record.id === 'player_home' && record.sunroomBuilt && lx >= width * 0.5 - 0.15) {
          return wy + floorY + 0.05;
        }
        if (lz <= depth * 0.5 + (hasPorch ? porchD : 0.15)) {
          return wy + floorY + 0.05;
        }
        const t = clamp((lz - (depth * 0.5 + porchD)) / 0.68, 0, 1);
        const groundY = getWorldElevation(px, pz);
        return THREE.MathUtils.lerp(wy + floorY + 0.05, groundY, t);
      },
    });

    const worldAnchors = {};
    for (const [k, v] of Object.entries(cottage.interiorAnchors)) {
      worldAnchors[k] = toWorld(v.x, v.y, v.z);
    }

    const record = {
      id: cottage.id,
      nameZh: cottage.nameZh,
      group: cottage.group,
      roofCutawayGroup: cottage.roofCutawayGroup,
      cutawayMaterials: cottage.cutawayMaterials,
      doorPivot: cottage.doorPivot,
      aquarium: cottage.aquarium,
      dims: cottage.dims,
      worldPos: new THREE.Vector3(wx, wy, wz),
      rotY,
      doorWorldPos,
      interiorCenterWorld,
      worldAnchors,
      isDoorOpen: false,
      doorOpenAmount: 0,
      roofFade: 0,
      playerInside: false,
      sunroomBuilt: false,
      customDecorBoxes: [],
      toLocal,
      toWorld,
      toggleDoor() {
        record.isDoorOpen = !record.isDoorOpen;
        return record.isDoorOpen;
      },
      setDoorOpen(open) {
        record.isDoorOpen = Boolean(open);
      },
      isPointInside(px, pz, margin = 0.08) {
        const { lx, lz } = toLocal(px, pz);
        if (
          record.id === 'player_home' &&
          record.sunroomBuilt &&
          lx >= width * 0.5 - 0.28 &&
          lx < 4.78 - margin &&
          lz > -1.62 + margin &&
          lz < 1.48 - margin
        ) {
          return true;
        }
        return Math.abs(lx) < width * 0.5 - margin && Math.abs(lz) < depth * 0.5 - margin;
      },
      resolveCollision(pos, actorRadius = 0.28) {
        const { lx, lz } = toLocal(pos.x, pos.z);
        const halfW = width * 0.5;
        const halfD = depth * 0.5;
        const pad = actorRadius + wallT * 0.5;

        const maxExtentX = record.id === 'player_home' && record.sunroomBuilt ? halfW + pad + 2.65 : halfW + pad + 1.55;
        if (Math.abs(lx) > maxExtentX || lz < -halfD - pad - 0.35 || lz > halfD + porchD + 0.55) return;

        let nlx = lx;
        let nlz = lz;
        const doorPassable = record.isDoorOpen && record.doorOpenAmount > 0.35;
        const inDoorSpan = Math.abs(nlx - doorX) < doorW * 0.5 - actorRadius * 0.55;

        const pushBox = (minX, maxX, minZ, maxZ) => {
          const cx = clamp(nlx, minX, maxX);
          const cz = clamp(nlz, minZ, maxZ);
          const dx = nlx - cx;
          const dz = nlz - cz;
          const d2 = dx * dx + dz * dz;
          if (d2 < actorRadius * actorRadius) {
            if (d2 > 1e-6) {
              const d = Math.sqrt(d2);
              const push = actorRadius - d;
              nlx += (dx / d) * push;
              nlz += (dz / d) * push;
            } else {
              const dl = Math.abs(nlx - minX);
              const dr = Math.abs(maxX - nlx);
              const db = Math.abs(nlz - minZ);
              const df = Math.abs(maxZ - nlz);
              const m = Math.min(dl, dr, db, df);
              if (m === df) nlz = maxZ + actorRadius;
              else if (m === db) nlz = minZ - actorRadius;
              else if (m === dl) nlx = minX - actorRadius;
              else nlx = maxX + actorRadius;
            }
          }
        };

        pushBox(-halfW, halfW, -halfD, -halfD + wallT);
        pushBox(-halfW, -halfW + wallT, -halfD, halfD);
        if (record.id === 'player_home' && record.sunroomBuilt) {
          pushBox(halfW - wallT, halfW, -halfD, -1.32);
          pushBox(halfW - wallT, halfW, 1.18, halfD);
          // Tier-2 Sea-View Glass Sunroom Conservatory perimeter walls & 2 built-in greenhouse planters
          pushBox(4.68, 4.86, -1.72, 1.56);
          pushBox(halfW - 0.04, 4.86, -1.72, -1.56);
          pushBox(halfW - 0.04, 4.86, 1.40, 1.56);
          pushBox(4.06, 4.68, -1.14, -0.42);
          pushBox(4.06, 4.68, 0.26, 0.98);
        } else {
          pushBox(halfW - wallT, halfW, -halfD, halfD);
        }

        const fMinZ = halfD - wallT;
        const fMaxZ = halfD;
        if (!doorPassable) {
          pushBox(-halfW, halfW, fMinZ, fMaxZ);
        } else {
          const doorL = doorX - doorW * 0.5;
          const doorR = doorX + doorW * 0.5;
          if (doorL > -halfW + 0.02) pushBox(-halfW, doorL, fMinZ, fMaxZ);
          if (doorR < halfW - 0.02) pushBox(doorR, halfW, fMinZ, fMaxZ);
          if (!inDoorSpan && nlz > fMinZ - actorRadius && nlz < fMaxZ + actorRadius) {
            pushBox(-halfW, doorL, fMinZ, fMaxZ);
            pushBox(doorR, halfW, fMinZ, fMaxZ);
          }
        }

        if (record.id === 'player_home') {
          const railZ = halfD + porchD - 0.12;
          pushBox(-0.08, halfW * 0.94, railZ - 0.08, railZ + 0.08);
          pushBox(0.72, 2.04, halfD + 0.18, halfD + 0.66);
          pushBox(-0.22, 2.04, -halfD + 0.14, -halfD + 0.94);
          pushBox(-2.2, -0.84, -halfD + 0.18, -halfD + 1.88);
          pushBox(1.8, 2.46, 0.04, 0.68);
          // Front-right sunlit window kitchen counter (completely clear of front door x=[-1.15,-0.21] and broom prop x≈1.35!)
          pushBox(0.34, 1.22, 1.02, 1.48);
          for (const fb of record.customDecorBoxes || []) {
            pushBox(fb.minX, fb.maxX, fb.minZ, fb.maxZ);
          }
        } else if (record.id === 'artisan_workshop') {
          pushBox(halfW - 0.05, halfW + 1.38, -1.56, 0.66);
          pushBox(-1.9, -0.4, halfD + 0.22, halfD + 0.84);
          pushBox(-1.4, 1.4, -halfD + 0.14, -halfD + 0.92);
          pushBox(-halfW + 0.14, -halfW + 0.6, -0.78, 0.72);
        } else if (record.id === 'neighbor_east') {
          pushBox(-0.08, 0.22, halfD + porchD - 0.08, halfD + porchD + 0.68);
          pushBox(-0.18, 1.02, -0.58, 0.64);
          pushBox(-1.58, -0.06, -halfD + 0.14, -halfD + 0.68);
        }

        if (nlx !== lx || nlz !== lz) {
          const w = toWorld(nlx, 0, nlz);
          pos.x = w.x;
          pos.z = w.z;
        }
      },
    };

    enterableBuildings.push(record);
    return record;
  }

  // =========================================================================
  // 1. PLAYER HERO HOME + CURVED STONE QUAY + PROMENADE + GARDEN + 3 PIERS
  // =========================================================================
  const homeY = getWorldElevation(HOME_SPEC.x, HOME_SPEC.z);
  const playerHomeCottage = createCottage({
    ...HOME_SPEC,
    wallMat: wallMats.cream,
    roofMat: roofMats.red,
    trimMat: timberMat,
    darkTimberMat,
    shutterMat: shutterMats.teal,
    windowMat,
    stoneMat,
    hasPorch: true,
    hasDormer: true,
    hasChimney: true,
    isPlayerHome: true,
    enterable: true,
    interiorTheme: 'player_home',
  });
  const playerHome = registerEnterableBuilding(
    playerHomeCottage,
    HOME_SPEC.x,
    homeY,
    HOME_SPEC.z,
    HOME_SPEC.rotY,
    true
  );

  // Cozy sunlit front-right home kitchen counter (100% clear of front doorway, door swing & corner broom!)
  const kitchen = new THREE.Group();
  kitchen.name = 'Home_CookingStation';
  kitchen.position.set(0.78, playerHome.dims.floorY + 0.05, 1.24);
  const kitchenCounter = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.62, 0.44), timberMat);
  kitchenCounter.position.y = 0.31;
  kitchenCounter.castShadow = true;
  kitchenCounter.receiveShadow = true;
  const slab = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.07, 0.48), stoneMat);
  slab.position.y = 0.65;
  slab.castShadow = true;
  const stove = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.16, 0.08, 12), ironMat);
  stove.position.set(-0.2, 0.72, 0.0);
  const stewPot = new THREE.Mesh(
    new THREE.CylinderGeometry(0.13, 0.11, 0.14, 12),
    new THREE.MeshStandardMaterial({ color: 0xc85236, roughness: 0.72 })
  );
  stewPot.position.set(-0.2, 0.81, 0.0);
  stewPot.castShadow = true;
  const cutBoard = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.03, 0.22), darkTimberMat);
  cutBoard.position.set(0.2, 0.7, 0.02);
  kitchen.add(kitchenCounter, slab, stove, stewPot, cutBoard);
  playerHome.group.add(kitchen);
  playerHome.worldAnchors.kitchen = playerHome.toWorld(kitchen.position.x, kitchen.position.y + 0.65, kitchen.position.z - 0.18);
  playerHome.worldAnchors.decor = playerHome.toWorld(-1.95, playerHome.dims.floorY + 0.72, 0.95);

  const homeSunroomDecor = attachHomeSunroomAndDecor({
    playerHome,
    timberMat,
    darkTimberMat,
    stoneMat,
  });

  const homeLight = new THREE.PointLight(0xffcb6e, 1.15, 9.2, 1.7);
  homeLight.position.set(HOME_SPEC.x - 0.1, homeY + 1.95, HOME_SPEC.z + 3.6);
  inlandVisualGroup.add(homeLight);
  warmLights.push({ light: homeLight, base: 1.15, essential: true });

  // Curved Stone Retaining Quay Wall + Waterline & Cliff Boulders (GPU Instanced!)
  const quayCapMat = new THREE.MeshStandardMaterial({ color: 0xc9c0ae, roughness: 0.88 });
  const quayWallMat = new THREE.MeshStandardMaterial({ color: 0x918a7b, roughness: 0.92 });
  const quayRockMat = new THREE.MeshStandardMaterial({ color: 0x969184, roughness: 0.92, flatShading: true });
  const rockSystem = buildInstancedQuayAndBoulders({
    shoreWaterGroup,
    inlandVisualGroup,
    quayWallMat,
    quayCapMat,
    quayRockMat,
    addLandCollider,
  });

  // Continuous Smooth Curved Cobblestone Promenade Ribbon
  const { startX: promStartX, endX: promEndX, width: promW, frontOffset, pts: promPts, y: promY } = PROMENADE_SPEC;
  const promPos = [];
  const promUV = [];
  const promIdx = [];
  for (let i = 0; i <= promPts; i++) {
    const t = i / promPts;
    const px = promStartX + t * (promEndX - promStartX);
    const zFront = getShoreZ(px) - frontOffset;
    const zBack = zFront - promW;
    promPos.push(px, promY, zFront, px, promY, zBack);
    promUV.push(t * 14.0, 0, t * 14.0, 1.35);
    if (i < promPts) {
      const a = i * 2;
      promIdx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
    }
  }
  const promGeo = new THREE.BufferGeometry();
  promGeo.setAttribute('position', new THREE.Float32BufferAttribute(promPos, 3));
  promGeo.setAttribute('uv', new THREE.Float32BufferAttribute(promUV, 2));
  promGeo.setIndex(promIdx);
  promGeo.computeVertexNormals();
  const promMesh = new THREE.Mesh(promGeo, cobbleMat);
  promMesh.receiveShadow = true;
  inlandVisualGroup.add(promMesh);

  walkableDecks.push({
    contains: (px, pz) => {
      if (px < promStartX - 0.2 || px > promEndX + 0.2) return false;
      const zS = getShoreZ(px);
      return pz <= zS - 0.15 && pz >= zS - promW - 0.45;
    },
    getY: () => 1.16,
  });

  // Live 3D 12-Plot Sunny Wood-Framed Farm Garden (v1.1.5!)
  const { x: farmX, z: farmZ } = FARM_PLOT_SPEC;
  const farmGarden = buildFarmGarden3d({
    inlandVisualGroup,
    timberMat,
    darkTimberMat,
    addLandCollider,
  });
  const farmPlotAnchor = farmGarden.farmPlotAnchor;

  // 3 Tiered Wooden Piers (in shoreWaterGroup so underwater pilings refract cleanly!)
  for (const ps of PIER_SPECS) {
    shoreWaterGroup.add(
      buildWoodenPier({
        id: ps.id,
        nameZh: ps.nameZh,
        pierX: ps.pierX,
        pierStartZ: getShoreZ(ps.pierX) + ps.shoreZOffset,
        pierEndZ: ps.pierEndZ,
        pierY: ps.pierY,
        quayY: ps.quayY,
        pierW: ps.pierW,
        timberMat,
        darkTimberMat,
        rng,
        addLanternPost,
        townColliders,
        walkableDecks,
        docks,
        decorations: ps.decorations,
      })
    );
  }

  // =========================================================================
  // 2. NEIGHBOR COTTAGES, STAGGERED HILLSIDE BACK ROW & v2.0 TOWN NEIGHBORHOOD
  // =========================================================================
  const useFullIsland = isIslandDataReady();
  const islandLots = useFullIsland ? getIslandLots() : null;

  // 10 curated extra residential cottages framing Market Square & Sunny Terrace Valley (v2.0!)
  const v2ExtraTownHouses = useFullIsland
    ? [
        { x: 23.0, z: -44.0, rot: -0.35, w: 3.9, d: 3.1, h: 2.0, rh: 1.3, wallKey: 'peach', roofKey: 'red', shutterKey: 'teal' },
        { x: -19.0, z: -68.0, rot: 0.25, w: 3.8, d: 3.0, h: 1.98, rh: 1.26, wallKey: 'cream', roofKey: 'slate', shutterKey: 'blue' },
        { x: 14.0, z: -67.0, rot: -0.22, w: 4.0, d: 3.1, h: 2.04, rh: 1.32, wallKey: 'ochre', roofKey: 'terracotta', shutterKey: 'green' },
        { x: 32.0, z: -46.0, rot: -0.26, w: 3.7, d: 2.9, h: 1.94, rh: 1.24, wallKey: 'sage', roofKey: 'slate', shutterKey: 'teal' },
        { x: -34.0, z: -40.0, rot: 0.22, w: 4.0, d: 3.1, h: 2.02, rh: 1.3, wallKey: 'peach', roofKey: 'red', shutterKey: 'green' },
        { x: -41.0, z: -67.0, rot: 0.16, w: 3.8, d: 3.0, h: 1.96, rh: 1.26, wallKey: 'cream', roofKey: 'terracotta', shutterKey: 'teal' },
        { x: 38.0, z: -50.0, rot: -0.18, w: 3.7, d: 2.9, h: 1.94, rh: 1.24, wallKey: 'ochre', roofKey: 'slate', shutterKey: 'blue' },
        { x: -21.0, z: -39.0, rot: 0.34, w: 3.7, d: 2.9, h: 1.92, rh: 1.24, wallKey: 'sage', roofKey: 'terracotta', shutterKey: 'green' },
        { x: 13.0, z: -38.0, rot: -0.24, w: 3.8, d: 3.0, h: 1.98, rh: 1.28, wallKey: 'cream', roofKey: 'red', shutterKey: 'teal' },
        { x: -31.5, z: -61.5, rot: 0.28, w: 3.8, d: 3.0, h: 1.96, rh: 1.26, wallKey: 'peach', roofKey: 'slate', shutterKey: 'blue' },
      ]
    : [];

  const allHouseSpecs = [...VILLAGE_HOUSE_SPECS, ...v2ExtraTownHouses];

  for (const vh of allHouseSpecs) {
    const vy = getWorldElevation(vh.x, vh.z);
    const house = createCottage({
      id: vh.id || '',
      nameZh: vh.nameZh || '小镇小屋',
      width: vh.w,
      depth: vh.d,
      wallHeight: vh.h,
      roofHeight: vh.rh,
      floorY: vh.floorY ?? 0.14,
      doorX: vh.doorX ?? null,
      doorW: vh.doorW ?? null,
      doorH: vh.doorH ?? null,
      porchD: vh.porchD ?? 1.22,
      wallMat: wallMats[vh.wallKey] || wallMats.cream,
      roofMat: roofMats[vh.roofKey] || roofMats.red,
      trimMat: timberMat,
      darkTimberMat,
      shutterMat: shutterMats[vh.shutterKey] || shutterMats.teal,
      windowMat,
      stoneMat,
      hasPorch: vh.porch,
      hasDormer: vh.dormer,
      hasChimney: true,
      isPlayerHome: false,
      enterable: Boolean(vh.enterable),
      interiorTheme: vh.interiorTheme || 'none',
    });

    if (vh.enterable) {
      registerEnterableBuilding(house, vh.x, vy, vh.z, vh.rot, vh.porch);
    } else {
      house.group.position.set(vh.x, vy, vh.z);
      house.group.rotation.y = vh.rot;
      inlandVisualGroup.add(house.group);
      addLandCollider({ x: vh.x, z: vh.z, radius: Math.min(vh.w, vh.d) * 0.45 + 0.08 });
      hillsideCottageRecords.push({ spec: vh, y: vy, procGroup: house.group });

      if (house.chimneyTopLocal && rng() < 0.6) {
        house.group.updateMatrixWorld(true);
        const wp = house.chimneyTopLocal.clone().applyMatrix4(house.group.matrixWorld);
        smokeSources.push(wp);
      }
    }
  }

  // =========================================================================
  // 3. FISH MARKET STALL (GLB HOT-SWAPPABLE) & STEPPING STONES
  // =========================================================================
  const landmarks = {};
  const { x: stallX, z: stallZ, rotY: stallRot } = MARKET_STALL_SPEC;
  const stallY = getWorldElevation(stallX, stallZ);
  const stall = new THREE.Group();

  const counter = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.7, 0.76), timberMat);
  counter.position.set(0, 0.35, 0);
  counter.castShadow = true;
  counter.receiveShadow = true;
  stall.add(counter);

  const stallPostGeo = new THREE.CylinderGeometry(0.05, 0.055, 2.0, 6);
  for (const px of [-1.25, 1.25]) {
    for (const pz of [-0.36, 0.36]) {
      const p = new THREE.Mesh(stallPostGeo, darkTimberMat);
      p.position.set(px, 1.0, pz);
      stall.add(p);
    }
  }
  const stripeRed = new THREE.MeshStandardMaterial({ color: 0xd14f38, roughness: 0.85 });
  const stripeCream = new THREE.MeshStandardMaterial({ color: 0xf7eedc, roughness: 0.85 });
  const stripGeo = new THREE.BoxGeometry(0.48, 0.06, 1.6);
  for (let s = 0; s < 6; s++) {
    const strip = new THREE.Mesh(stripGeo, s % 2 === 0 ? stripeRed : stripeCream);
    strip.position.set(-1.2 + s * 0.48, 2.06, 0.08);
    strip.rotation.x = 0.22;
    strip.castShadow = true;
    stall.add(strip);
  }
  stall.position.set(stallX, stallY, stallZ);
  stall.rotation.y = stallRot;
  inlandVisualGroup.add(stall);
  landmarks.market_stall = stall;
  addLandCollider({ x: stallX, z: stallZ, radius: MARKET_STALL_SPEC.colliderRadius });
  addLandCollider({ x: MARKET_STALL_SPEC.rackX, z: MARKET_STALL_SPEC.rackZ, radius: MARKET_STALL_SPEC.rackRadius });

  // Handcrafted 3D Village Quest Noticeboard right beside Ah Lian's Fish Market!
  const nbX = -5.55;
  const nbZ = -19.05;
  const nbY = getWorldElevation(nbX, nbZ);
  const noticeboard = new THREE.Group();
  noticeboard.name = 'Village_Noticeboard';
  const nbPostGeo = new THREE.BoxGeometry(0.11, 1.68, 0.11);
  for (const sx of [-0.54, 0.54]) {
    const post = new THREE.Mesh(nbPostGeo, darkTimberMat);
    post.position.set(sx, 0.84, 0);
    post.castShadow = true;
    noticeboard.add(post);
  }
  const nbBoard = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.82, 0.08), timberMat);
  nbBoard.position.set(0, 1.18, 0);
  nbBoard.castShadow = true;
  nbBoard.receiveShadow = true;
  noticeboard.add(nbBoard);
  const nbCork = new THREE.Mesh(
    new THREE.BoxGeometry(1.04, 0.68, 0.025),
    new THREE.MeshStandardMaterial({ color: 0xd6b788, roughness: 0.92 })
  );
  nbCork.position.set(0, 1.18, 0.045);
  noticeboard.add(nbCork);
  // Small peaked wooden rain canopy over the noticeboard
  const nbRoof = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.08, 0.42), roofMats.terracotta);
  nbRoof.position.set(0, 1.66, 0.04);
  nbRoof.rotation.x = 0.22;
  nbRoof.castShadow = true;
  noticeboard.add(nbRoof);
  // 3 colorful pinned quest parchments!
  const noteColors = [0xfff8e6, 0xe8f7f3, 0xffefd6];
  for (let i = 0; i < 3; i++) {
    const note = new THREE.Mesh(
      new THREE.PlaneGeometry(0.26, 0.32),
      new THREE.MeshStandardMaterial({ color: noteColors[i], roughness: 0.88 })
    );
    note.position.set(-0.32 + i * 0.32, 1.2 + (i % 2 === 0 ? 0.04 : -0.05), 0.062);
    note.rotation.z = (i - 1) * 0.08;
    noticeboard.add(note);
  }
  noticeboard.position.set(nbX, nbY, nbZ);
  noticeboard.rotation.y = 0.14;
  inlandVisualGroup.add(noticeboard);
  addLandCollider({ x: nbX, z: nbZ, radius: 0.46 });
  const noticeboardAnchor = new THREE.Vector3(nbX, nbY + 1.05, nbZ + 0.25);

  buildInstancedFlagstones({ inlandVisualGroup, cobbleMat, rng });

  // v2.0 Vacant Future Workshop Lots (wooden corner posts, rope rails & permanent front signpost!)
  const vacantLotAnchors = [];
  const vacantLotPads = {};
  if (useFullIsland && Array.isArray(islandLots?.buildingLots)) {
    const vacantRopeMat = new THREE.MeshStandardMaterial({ color: 0xc9af7d, roughness: 0.92 });
    const postGeo = new THREE.BoxGeometry(0.14, 0.76, 0.14);
    for (const lot of islandLots.buildingLots) {
      if (lot.state !== 'vacant') continue;
      const [lx, , lz] = lot.position;
      const ly = getWorldElevation(lx, lz);
      const rot = lot.rotY || 0;
      const rawW = lot.size?.[0] || 7.2;
      const rawD = lot.size?.[1] || 6.0;
      const lw = rawW * 0.92;
      const ld = rawD * 0.92;

      const lotGroup = new THREE.Group();
      lotGroup.name = `VacantLot_${lot.id}`;
      lotGroup.position.set(lx, ly, lz);
      lotGroup.rotation.y = rot;

      // Cozy Animal-Crossing style compacted ochre earth pad + grounded stone skirt + timber perimeter border
      const padW = lw * 0.86;
      const padD = ld * 0.86;
      const skirt = new THREE.Mesh(
        new THREE.BoxGeometry(padW + 0.18, 0.56, padD + 0.18),
        stoneMat
      );
      skirt.position.y = -0.25;
      skirt.receiveShadow = true;
      lotGroup.add(skirt);

      const pad = new THREE.Mesh(
        new THREE.BoxGeometry(padW, 0.08, padD),
        new THREE.MeshStandardMaterial({ color: 0xb99b70, roughness: 0.96 })
      );
      pad.position.y = 0.04;
      pad.receiveShadow = true;
      lotGroup.add(pad);

      for (const sx of [-padW * 0.5, padW * 0.5]) {
        for (const sz of [-padD * 0.5, padD * 0.5]) {
          const p = new THREE.Mesh(postGeo, darkTimberMat);
          p.position.set(sx, 0.36, sz);
          p.castShadow = true;
          lotGroup.add(p);
        }
      }
      const railFront = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, padW, 6), vacantRopeMat);
      railFront.rotation.z = Math.PI / 2;
      railFront.position.set(0, 0.55, -padD * 0.5);
      const railLeft = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, padD, 6), vacantRopeMat);
      railLeft.rotation.x = Math.PI / 2;
      railLeft.position.set(-padW * 0.5, 0.55, 0);
      const railRight = railLeft.clone();
      railRight.position.x = padW * 0.5;
      lotGroup.add(railFront, railLeft, railRight);
      inlandVisualGroup.add(lotGroup);

      // Cute front wooden signpost placed cleanly outside the full workshop footprint (never clips once built!)
      const signDist = Math.max(3.38, rawD * 0.5 + 0.38);
      const signX = lx + Math.sin(rot) * signDist;
      const signZ = lz + Math.cos(rot) * signDist;
      const signY = getWorldElevation(signX, signZ);
      const signGroup = new THREE.Group();
      signGroup.name = `VacantLotSign_${lot.id}`;
      signGroup.position.set(signX, signY, signZ);
      signGroup.rotation.y = rot;
      const spPost = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 1.15, 7), darkTimberMat);
      spPost.position.set(0, 0.57, 0);
      const spBoard = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.42, 0.07), timberMat);
      spBoard.position.set(0, 1.02, 0);
      spBoard.castShadow = true;
      signGroup.add(spPost, spBoard);
      inlandVisualGroup.add(signGroup);
      addLandCollider({ x: signX, z: signZ, radius: 0.3 });

      vacantLotPads[lot.id] = {
        id: lot.id,
        padGroup: lotGroup,
        signGroup,
        x: lx,
        y: ly,
        z: lz,
        rot,
        size: lot.size || [7.2, 6.0],
      };

      vacantLotAnchors.push({
        id: lot.id,
        nameZh: lot.name || '待建工坊地块',
        pos: new THREE.Vector3(signX, signY + 0.9, signZ),
      });
    }
  }

  for (const [lx, lz] of getLanternPostSpots()) {
    addLanternPost(lx, getWorldElevation(lx, lz), lz, 1.82, false, inlandVisualGroup, -Math.PI * 0.5);
  }
  // Extra cozy lantern posts around Market Square, South-to-Plaza slope & East Harbor on v2.0 Full Island!
  if (useFullIsland) {
    const v2Lanterns = [
      [-1.8, -32.2, 0.1],
      [2.8, -37.2, -0.2],
      [-9.8, -44.2, 0.65],
      [9.8, -44.2, -0.65],
      [-10.2, -54.5, 2.25],
      [10.2, -54.5, -2.25],
      [-4.6, -59.5, 0.0],
      [4.6, -59.5, 0.0],
      [19.5, -52.8, -1.55],
      [35.5, -54.2, -1.55],
      [48.5, -53.2, -1.55],
      [57.8, -51.2, 1.4],
      [-19.5, -47.2, 1.4],
      [-44.5, -58.5, 0.8],
    ];
    for (const [lx, lz, rot] of v2Lanterns) {
      addLanternPost(lx, getWorldElevation(lx, lz), lz, 1.92, false, inlandVisualGroup, rot);
    }
  }

  // =========================================================================
  // 4. 7.8m COASTAL LIGHTHOUSE (GLB HOT-SWAPPABLE)
  // =========================================================================
  const { x: lhX, z: lhZ } = LIGHTHOUSE_SPEC;
  const lhY = getWorldElevation(lhX, lhZ);
  const lighthouse = new THREE.Group();

  const lhPlinth = new THREE.Mesh(new THREE.CylinderGeometry(1.36, 1.68, 1.6, 14), stoneMat);
  lhPlinth.position.y = -0.3;
  lhPlinth.castShadow = true;
  lhPlinth.receiveShadow = true;
  const seg1 = new THREE.Mesh(new THREE.CylinderGeometry(1.06, 1.16, 1.3, 14), wallMats.cream);
  seg1.position.y = 1.25;
  const seg2 = new THREE.Mesh(new THREE.CylinderGeometry(0.96, 1.06, 1.2, 14), roofMats.red);
  seg2.position.y = 2.48;
  const seg3 = new THREE.Mesh(new THREE.CylinderGeometry(0.86, 0.96, 1.2, 14), wallMats.cream);
  seg3.position.y = 3.65;
  const seg4 = new THREE.Mesh(new THREE.CylinderGeometry(0.78, 0.86, 1.12, 14), roofMats.red);
  seg4.position.y = 4.78;
  const gallery = new THREE.Mesh(new THREE.CylinderGeometry(1.06, 0.92, 0.22, 14), ironMat);
  gallery.position.y = 5.44;
  const beaconGlass = new THREE.Mesh(new THREE.CylinderGeometry(0.66, 0.66, 0.96, 12), lanternGlassMat);
  beaconGlass.position.y = 6.02;
  const cupola = new THREE.Mesh(new THREE.ConeGeometry(0.92, 1.0, 14), roofMats.red);
  cupola.position.y = 7.0;

  const beaconPivot = new THREE.Group();
  beaconPivot.name = 'Lighthouse_BeaconPivot';
  beaconPivot.position.y = 6.02;
  const lhLight = new THREE.PointLight(0xffd782, 1.6, 16, 1.5);
  beaconPivot.add(lhLight);
  warmLights.push({ light: lhLight, base: 1.6, essential: false });

  // Volumetric sweeping lighthouse light beam cones (2 opposed beams, 1 lightweight additive shader!)
  const beamUniforms = {
    uOpacity: { value: 0.08 },
    uColor: { value: new THREE.Color(0xffe194) },
  };
  const beamMat = new THREE.ShaderMaterial({
    uniforms: beamUniforms,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewDir;
      void main() {
        vUv = uv;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vNormalView = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uOpacity;
      uniform vec3 uColor;
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewDir;
      void main() {
        float axial = smoothstep(0.0, 0.88, vUv.y) * smoothstep(1.0, 0.90, vUv.y);
        float edge = pow(abs(dot(normalize(vNormalView), normalize(vViewDir))), 1.35);
        float alpha = axial * edge * uOpacity;
        gl_FragColor = vec4(uColor, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  const beamGeo = new THREE.ConeGeometry(4.8, 34.0, 18, 1, true);
  beamGeo.translate(0, -17.0, 0);
  beamGeo.rotateX(Math.PI * 0.5);
  for (const dirSign of [1, -1]) {
    const beamMesh = new THREE.Mesh(beamGeo, beamMat);
    beamMesh.position.set(0, 0.08, 0);
    beamMesh.rotation.y = dirSign > 0 ? 0 : Math.PI;
    beamMesh.rotation.x = 0.09; // gently dips toward moonlit lagoon water
    beamMesh.renderOrder = 14;
    beaconPivot.add(beamMesh);
  }

  lighthouse.add(lhPlinth, seg1, seg2, seg3, seg4, gallery, beaconGlass, cupola, beaconPivot);
  lighthouse.position.set(lhX, lhY, lhZ);
  inlandVisualGroup.add(lighthouse);
  landmarks.lighthouse = lighthouse;
  addLandCollider({ x: lhX, z: lhZ, radius: LIGHTHOUSE_SPEC.colliderRadius });
  addLandCollider({ x: LIGHTHOUSE_SPEC.shedX, z: LIGHTHOUSE_SPEC.shedZ, radius: LIGHTHOUSE_SPEC.shedColliderRadius });

  // =========================================================================
  // 5. GPU-INSTANCED TREES, FLOWERING BUSHES & CHIMNEY SMOKE
  // =========================================================================
  const houseExclusion = [
    { x: HOME_SPEC.x, z: HOME_SPEC.z, r: 5.2 },
    { x: HOME_SPEC.x + 3.8, z: HOME_SPEC.z, r: 2.4 },
    { x: 4.2, z: -17.5, r: 2.8 },
    { x: farmX, z: farmZ, r: 3.1 },
    { x: -6.8, z: -17.0, r: 2.7 },
    { x: 14.2, z: -14.8, r: 2.6 },
    { x: stallX, z: stallZ, r: 3.2 },
    { x: stallX - 2.2, z: stallZ, r: 2.2 },
    { x: lhX, z: lhZ, r: 4.2 },
    { x: 19.65, z: -14.35, r: 2.4 },
    ...allHouseSpecs.map((h) => ({
      x: h.x,
      z: h.z,
      // Generous canopy clearance so wide fir/pine boughs NEVER clip any hillside cottage roof, porch or chimney!
      r: h.enterable ? Math.max(h.w, h.d) * 0.92 + 1.55 : Math.max(h.w, h.d) * 0.95 + 2.35,
    })),
  ];

  const foliageSystem = buildInstancedTreesAndBushes({
    inlandVisualGroup,
    darkTimberMat,
    rng,
    houseExclusion,
    addLandCollider,
  });

  const smokeSystem = buildInstancedSmoke({ inlandVisualGroup, smokeSources, rng });
  let backdropMountainNode = null;

  // =========================================================================
  // 6. WALKABLE ELEVATION & O(1) SPATIAL-HASHED COLLISION RESOLUTION
  // =========================================================================
  let extraWalkableSampler = null;

  function setExtraWalkableSampler(sampler) {
    extraWalkableSampler = sampler || null;
  }

  function isPlayerBuiltDeck(x, z) {
    return Boolean(extraWalkableSampler?.isWalkable?.(x, z));
  }

  function getPlayerBuiltDeckY(x, z) {
    const y = extraWalkableSampler?.getElevation?.(x, z);
    return Number.isFinite(y) ? y : null;
  }

  function isWalkablePier(x, z) {
    if (isPlayerBuiltDeck(x, z)) return true;
    for (const deck of walkableDecks) {
      if (!deck.isPier) continue;
      if (deck.contains) {
        if (deck.contains(x, z)) return true;
      } else if (x >= deck.minX && x <= deck.maxX && z >= deck.minZ && z <= deck.maxZ) {
        return true;
      }
    }
    return false;
  }

  function isWalkableDeck(x, z) {
    if (isPlayerBuiltDeck(x, z)) return true;
    for (const deck of walkableDecks) {
      if (deck.contains) {
        if (deck.contains(x, z)) return true;
      } else if (x >= deck.minX && x <= deck.maxX && z >= deck.minZ && z <= deck.maxZ) {
        return true;
      }
    }
    return false;
  }

  function isInsideQuayWallForbiddenZone(x, z, pad = 0) {
    if (x < QUAY_SPEC.startX - 0.52 || x > QUAY_SPEC.endX + 0.52) return false;
    if (isWalkablePier(x, z)) return false;
    // Stone retaining quay wall & coping cap drop-off edge: block stepping/sinking into the masonry wall!
    return z > getShoreZ(x) - 0.52 - pad;
  }

  function getWalkableElevation(x, z) {
    let bestDeckY = getPlayerBuiltDeckY(x, z);
    for (const deck of walkableDecks) {
      const hit = deck.contains
        ? deck.contains(x, z)
        : x >= deck.minX && x <= deck.maxX && z >= deck.minZ && z <= deck.maxZ;
      if (hit) {
        const y = deck.getY(x, z);
        if (bestDeckY === null || y > bestDeckY) bestDeckY = y;
      }
    }
    const groundY = getWorldElevation(x, z);
    if (bestDeckY !== null) return Math.max(bestDeckY, groundY);
    return groundY;
  }

  function isWalkableLand(x, z) {
    if (isWalkablePier(x, z)) return true;
    if (isInsideQuayWallForbiddenZone(x, z, 0)) return false;
    if (isWalkableDeck(x, z)) return true;
    const elev = getWorldElevation(x, z);
    const maxElev = useFullIsland ? 20.5 : 5.5;
    if (elev < 0.04 || elev > maxElev) return false;
    if (useFullIsland && elev > 2.4 && getTerrainSlope(x, z) > 1.55) return false;
    return true;
  }

  function resolveLandCollisions(pos, actorRadius = 0.28, extraCircles = null) {
    for (const b of enterableBuildings) {
      b.resolveCollision(pos, actorRadius);
    }
    const nearby = landColliderGrid.query(pos.x, pos.z, actorRadius + 2.6);
    for (let i = 0; i < nearby.length; i++) {
      const c = nearby[i];
      const dx = pos.x - c.x;
      const dz = pos.z - c.z;
      const d = Math.hypot(dx, dz);
      const minD = c.radius + actorRadius;
      if (d < minD && d > 1e-5) {
        pos.x = c.x + (dx / d) * minD;
        pos.z = c.z + (dz / d) * minD;
      }
    }
    if (extraCircles) {
      for (const c of extraCircles) {
        const dx = pos.x - c.x;
        const dz = pos.z - c.z;
        const d = Math.hypot(dx, dz);
        const minD = c.radius + actorRadius;
        if (d < minD && d > 1e-5) {
          pos.x = c.x + (dx / d) * minD;
          pos.z = c.z + (dz / d) * minD;
        }
      }
    }
    // Enforce curved stone quay wall barrier after circle push-outs so neither player nor dog can ever embed inside the wall!
    if (isInsideQuayWallForbiddenZone(pos.x, pos.z, actorRadius * 0.35)) {
      const sz = getShoreZ(pos.x);
      if (pos.z > sz + 0.25) {
        // Out on a pier deck and nudged sideways: gently keep inside nearest pier deck width
        let nearestPier = null;
        let bestDist = Infinity;
        for (const deck of walkableDecks) {
          if (!deck.isPier) continue;
          const cx = (deck.minX + deck.maxX) * 0.5;
          const d = Math.abs(pos.x - cx);
          if (d < bestDist) {
            bestDist = d;
            nearestPier = deck;
          }
        }
        if (nearestPier && bestDist < 2.2) {
          pos.x = clamp(pos.x, nearestPier.minX + 0.08, nearestPier.maxX - 0.08);
        } else {
          pos.z = Math.min(pos.z, sz - 0.52 - actorRadius * 0.35);
        }
      } else {
        pos.z = Math.min(pos.z, sz - 0.52 - actorRadius * 0.35);
      }
    }
  }

  let qualityLevel = 'high';

  const walkInLandmarks = useFullIsland
    ? registerWalkInLandmarks({
        lots: islandLots?.buildingLots,
        inlandVisualGroup,
        enterableBuildings,
        walkableDecks,
        timberMat,
        darkTimberMat,
        stoneMat,
      })
    : {};

  const islandLandmarks = buildIslandLandmarksSystem({
    inlandVisualGroup,
    shoreWaterGroup,
    darkTimberMat,
    timberMat,
    addLandCollider,
    warmLights,
    extraWindowMats,
    vacantLotPads,
    walkInLandmarks,
    rng,
  });

  const outerReefs = useFullIsland
    ? buildOuterReefsAndHorizonPorts({
        parent: shoreWaterGroup,
        inlandVisualGroup,
        docks,
        walkableDecks,
        waterColliders: townColliders,
        timberMat,
        darkTimberMat,
      })
    : null;

  return {
    townGroup,
    shoreWaterGroup,
    inlandVisualGroup,
    townColliders,
    docks,
    enterableBuildings,
    playerHome,
    homeSunroomDecor,
    walkInLandmarks,
    outerReefs,
    farmPlotAnchor,
    noticeboardAnchor,
    vacantLotAnchors,
    landmarkAnchors: islandLandmarks.landmarkAnchors,
    schoonerWaterColliders: islandLandmarks.schoonerWaterColliders,
    homeViewTarget: new THREE.Vector3(2.0, 5.2, -20.5),
    pierDockSpot: docks[0].boatMoorPos,
    isWalkableDeck,
    isWalkableLand,
    setExtraWalkableSampler,
    getWalkableElevation,
    resolveLandCollisions,
    addLandCollider,

    syncHomeVisuals(homeState) {
      homeSunroomDecor.syncHomeVisuals(homeState);
    },

    syncReefForageVisuals(collectedMap) {
      outerReefs?.syncForageVisuals(collectedMap);
    },

    attachIslandLandmarkGlbs(landmarkMap) {
      return islandLandmarks.attachIslandLandmarkGlbs(landmarkMap);
    },

    attachVacantWorkshopGlbs(workshopMap) {
      return islandLandmarks.attachVacantWorkshopGlbs(workshopMap);
    },

    syncBuiltWorkshops(builtMap, opts) {
      return islandLandmarks.syncBuiltWorkshops(builtMap, opts);
    },

    attachMerchantSchoonerGlb(schoonerAsset) {
      return islandLandmarks.attachMerchantSchoonerGlb(schoonerAsset);
    },
    attachFisheryGlbs(fisheryAssets) {
      return islandLandmarks.attachFisheryGlbs?.(fisheryAssets) || false;
    },
    syncFleetVisuals(...args) {
      islandLandmarks.syncFleetVisuals?.(...args);
    },

    setQuality(level = 'high') {
      qualityLevel = level;
      const enableNonEssential = level !== 'low';
      for (const wl of warmLights) {
        if (!wl.essential) {
          wl.light.visible = enableNonEssential;
        }
      }
    },

    attachTreeGlbs(speciesMap) {
      return foliageSystem.attachTreeGlbs(speciesMap);
    },

    trees: foliageSystem.trees,
    rocks: rockSystem.rocks,

    attachRockGlbs(rockMap) {
      return rockSystem.attachRockGlbs(rockMap);
    },

    /**
     * Hot-swaps all 6 handcrafted Village Props & Flowering Bushes via GPU Instancing:
     *   - Hydrangea Bush + Coastal Shrub replace procedural bush blobs (2 draw calls)
     *   - Braced Harbor Timber Lantern Post replaces all 9 iron lamp posts (2 draw calls)
     *   - Pier Crate + Wicker Creel, Oak Barrel + 3-Layer Rope, Promenade Bench + Planter (3 draw calls)
     */
    attachPropGlbs(propMap) {
      if (!propMap) return false;
      let swapped = false;

      if (foliageSystem.attachBushGlbs && (propMap.prop_hydrangea_bush || propMap.prop_coastal_shrub)) {
        if (foliageSystem.attachBushGlbs(propMap)) swapped = true;
      }

      const dummy = new THREE.Object3D();

      // 1. Replace all 9 procedural iron stick lantern posts with handcrafted Harbor Lantern Post GLBs!
      const lanternAsset = propMap.prop_harbor_lantern;
      if (lanternAsset?.geo && lanternAsset?.mat && lanternPostRecords.length) {
        const postInst = new THREE.InstancedMesh(lanternAsset.geo, lanternAsset.mat, lanternPostRecords.length);
        postInst.castShadow = true;
        postInst.receiveShadow = true;
        const glassInst =
          lanternAsset.glassGeo && lanternAsset.glassMat
            ? new THREE.InstancedMesh(lanternAsset.glassGeo, lanternAsset.glassMat, lanternPostRecords.length)
            : null;
        if (lanternAsset.glassMat) extraLanternGlassMats.push(lanternAsset.glassMat);

        lanternPostRecords.forEach((rec, i) => {
          const s = rec.height / 1.95;
          dummy.position.set(rec.x, rec.y, rec.z);
          dummy.rotation.set(0, rec.rotY, 0);
          dummy.scale.setScalar(s);
          dummy.updateMatrix();
          postInst.setMatrixAt(i, dummy.matrix);
          if (glassInst) glassInst.setMatrixAt(i, dummy.matrix);
          for (const pm of rec.procMeshes) pm.visible = false;
        });
        postInst.instanceMatrix.needsUpdate = true;
        inlandVisualGroup.add(postInst);
        if (glassInst) {
          glassInst.instanceMatrix.needsUpdate = true;
          inlandVisualGroup.add(glassInst);
        }
        swapped = true;
      }

      // Hide old placeholder box+torus decor on Home Pier before placing sculpted pier props
      if (propMap.prop_pier_crate || propMap.prop_dock_barrel) {
        shoreWaterGroup.traverse((o) => {
          if (o.name === 'Pier_ProcDecor') o.visible = false;
        });
      }

      // 2. Curated Pier Crates & Wicker Creels (tucked neatly at deck edges & Fish Market!)
      const crateAsset = propMap.prop_pier_crate;
      if (crateAsset?.geo && crateAsset?.mat) {
        const crateSpots = [
          { x: 4.88, y: 0.49, z: -13.35, rot: -0.25, s: 0.84 }, // Home pier east deck edge
          { x: -7.42, y: 0.49, z: -13.15, rot: 0.32, s: 0.82 }, // Market pier west deck edge
          { x: -6.48, y: getWorldElevation(-6.48, -20.15), z: -20.15, rot: 0.18, s: 0.96 }, // Beside Fish Market stall
          { x: 14.78, y: 0.49, z: -11.2, rot: -0.42, s: 0.80 }, // Lighthouse pier edge
        ];
        const inst = new THREE.InstancedMesh(crateAsset.geo, crateAsset.mat, crateSpots.length);
        inst.castShadow = true;
        inst.receiveShadow = true;
        crateSpots.forEach((p, i) => {
          dummy.position.set(p.x, p.y, p.z);
          dummy.rotation.set(0, p.rot, 0);
          dummy.scale.setScalar(p.s);
          dummy.updateMatrix();
          inst.setMatrixAt(i, dummy.matrix);
        });
        inst.instanceMatrix.needsUpdate = true;
        inlandVisualGroup.add(inst);
        swapped = true;
      }

      // 3. Curated Oak Barrels & 3-Layer Coiled Ropes
      const barrelAsset = propMap.prop_dock_barrel;
      if (barrelAsset?.geo && barrelAsset?.mat) {
        const barrelSpots = [
          { x: 3.56, y: 0.49, z: -12.45, rot: 0.6, s: 0.82 }, // Home pier near bollard
          { x: -6.22, y: 0.49, z: -14.1, rot: -0.45, s: 0.80 }, // Market pier east edge
          { x: -9.65, y: getWorldElevation(-9.65, -19.55), z: -19.55, rot: 0.3, s: 0.98 }, // Fish Market west corner
          { x: 19.3, y: getWorldElevation(19.3, -16.25), z: -16.25, rot: -0.7, s: 0.96 }, // Lighthouse keeper shed
        ];
        const inst = new THREE.InstancedMesh(barrelAsset.geo, barrelAsset.mat, barrelSpots.length);
        inst.castShadow = true;
        inst.receiveShadow = true;
        barrelSpots.forEach((p, i) => {
          dummy.position.set(p.x, p.y, p.z);
          dummy.rotation.set(0, p.rot, 0);
          dummy.scale.setScalar(p.s);
          dummy.updateMatrix();
          inst.setMatrixAt(i, dummy.matrix);
        });
        inst.instanceMatrix.needsUpdate = true;
        inlandVisualGroup.add(inst);
        swapped = true;
      }

      // 4. Curated Scenic Promenade, Market Square & East Harbor Benches (facing the square/lagoon!)
      const benchAsset = propMap.prop_promenade_bench;
      if (benchAsset?.geo && benchAsset?.mat) {
        const benchSpots = [
          { x: -1.7, y: 1.15, z: getShoreZ(-1.7) - 2.45, rot: 0.04, s: 0.96 }, // Garden overlook
          { x: 7.7, y: 1.15, z: getShoreZ(7.7) - 2.45, rot: -0.14, s: 0.96 }, // East promenade overlook
          { x: 20.6, y: getWorldElevation(20.6, -13.35), z: -13.35, rot: -0.58, s: 0.94 }, // Lighthouse cliff scenic seat
        ];
        if (useFullIsland) {
          const extraBenches = [
            [-6.4, -42.5, 0.45],
            [6.6, -42.6, -0.45],
            [-6.8, -55.2, 2.5],
            [6.8, -55.2, -2.5],
            [52.6, -49.2, 0.85],
          ];
          for (const [bx, bz, brot] of extraBenches) {
            benchSpots.push({ x: bx, y: getWorldElevation(bx, bz), z: bz, rot: brot, s: 0.96 });
          }
        }
        const inst = new THREE.InstancedMesh(benchAsset.geo, benchAsset.mat, benchSpots.length);
        inst.castShadow = true;
        inst.receiveShadow = true;
        benchSpots.forEach((p, i) => {
          dummy.position.set(p.x, p.y, p.z);
          dummy.rotation.set(0, p.rot, 0);
          dummy.scale.setScalar(p.s);
          dummy.updateMatrix();
          inst.setMatrixAt(i, dummy.matrix);
        });
        inst.instanceMatrix.needsUpdate = true;
        inlandVisualGroup.add(inst);
        swapped = true;
      }

      return swapped;
    },

    /**
     * Replaces all 5 procedural hillside & west-flank background cottages with our
     * baked Ghibli `house_hillside_dormer.glb` & `house_hillside_stonebase.glb` (deep -0.75m stone bases!).
     */
    attachHillsideCottageGlbs(cottageMap) {
      if (!cottageMap || (!cottageMap.house_hillside_dormer && !cottageMap.house_hillside_stonebase)) return false;
      if (cottageMap.house_hillside_dormer?.windowMat) extraWindowMats.push(cottageMap.house_hillside_dormer.windowMat);
      if (cottageMap.house_hillside_stonebase?.windowMat) extraWindowMats.push(cottageMap.house_hillside_stonebase.windowMat);

      for (const rec of hillsideCottageRecords) {
        const useSlate = rec.spec.roofKey === 'slate';
        const key =
          useSlate && cottageMap.house_hillside_stonebase
            ? 'house_hillside_stonebase'
            : cottageMap.house_hillside_dormer
              ? 'house_hillside_dormer'
              : 'house_hillside_stonebase';
        const asset = cottageMap[key];
        if (!asset?.model) continue;

        const clone = asset.model.clone();
        const baseW = key === 'house_hillside_dormer' ? 4.0 : 3.7;
        const baseD = key === 'house_hillside_dormer' ? 3.1 : 2.9;
        const sx = rec.spec.w / baseW;
        const sz = rec.spec.d / baseD;
        const sy = (sx + sz) * 0.5;
        clone.position.set(rec.spec.x, rec.y, rec.spec.z);
        clone.rotation.y = rec.spec.rot;
        clone.scale.set(sx, sy, sz);
        inlandVisualGroup.add(clone);
        rec.procGroup.visible = false;
      }
      return true;
    },

    /**
     * Places Codex + Blender's hand-painted Ghibli Backdrop Mountain cleanly behind
     * the existing northern village hills with ZERO terrain alteration and zero water refraction cost!
     */
    attachBackdropMountainGlb(envData) {
      // On the v2.0 360m Full Island, the real walkable Twin Peaks mountain ridge replaces the old backdrop mesh!
      if (useFullIsland) return false;
      if (!envData || !envData.model) return false;
      if (backdropMountainNode) {
        inlandVisualGroup.remove(backdropMountainNode);
      }
      backdropMountainNode = envData.model;
      backdropMountainNode.name = 'BackdropMountain_GLB';
      // Sits cleanly behind the northern grass ridge (front toe z ≈ -52m, zero overlap with foreground
      // meadow!), framing the entire crescent bay, fir treeline & cottages with full skyline summits!
      backdropMountainNode.position.set(2.0, -1.5, -74.5);
      backdropMountainNode.scale.set(1.06, 0.82, 0.92);
      inlandVisualGroup.add(backdropMountainNode);
      return true;
    },

    attachLandmarkGlb(landmarkId, glbData) {
      const target = landmarks[landmarkId];
      if (!target || !glbData || !glbData.model) return false;
      for (const ch of target.children) {
        if (ch.name === 'Lighthouse_BeaconPivot' || ch.name === 'Market_FrontProps_GLB' || ch.isLight) continue;
        ch.visible = false;
      }
      target.add(glbData.model);
      return true;
    },

    attachMarketFrontPropsGlb(glbData) {
      const stall = landmarks.market_stall;
      if (!stall || !glbData || !glbData.model) return false;
      const existing = stall.getObjectByName('Market_FrontProps_GLB');
      if (existing) stall.remove(existing);
      glbData.model.name = 'Market_FrontProps_GLB';
      stall.add(glbData.model);
      return true;
    },

    syncHomeAquarium(fishList) {
      if (playerHome && playerHome.aquarium) {
        playerHome.aquarium.syncFishList(fishList);
      }
    },

    syncFarmPlots(plots) {
      if (farmGarden && farmGarden.syncPlots) {
        farmGarden.syncPlots(plots);
      }
    },

    attachBuildingGlb(buildingId, glbData) {
      const b = enterableBuildings.find((item) => item.id === buildingId);
      if (!b || !glbData || !glbData.model) return false;

      for (const child of b.group.children) {
        if (
          child === b.aquarium?.group ||
          child.isLight ||
          child.name === 'Home_CookingStation' ||
          child.name === 'Home_Tier2_Sunroom' ||
          child.name === 'Home_PlacedFurniture'
        ) {
          continue;
        }
        child.visible = false;
      }

      b.group.add(glbData.model);
      if (glbData.roofNode) {
        b.roofCutawayGroup = glbData.roofNode;
        b.cutawayMaterials = glbData.cutawayMaterials || [];
      }
      if (buildingId === 'player_home') {
        homeSunroomDecor.onPlayerHomeGlbAttached(glbData.model, b.roofCutawayGroup, b.cutawayMaterials);
      }
      if (glbData.doorHinge) {
        b.doorPivot = glbData.doorHinge;
      }

      b.group.updateMatrixWorld(true);
      if (glbData.anchors?.aquarium) {
        const aqPos = new THREE.Vector3();
        glbData.anchors.aquarium.getWorldPosition(aqPos);
        b.worldAnchors.aquarium = aqPos.clone().add(new THREE.Vector3(0, 1.0, 0));
        if (b.aquarium) {
          b.aquarium.group.position.copy(glbData.anchors.aquarium.position);
          let hasBlenderTank = false;
          glbData.model.traverse((obj) => {
            if (/aq_cabinet|aq_waterglow/i.test(obj.name || '')) hasBlenderTank = true;
          });
          if (hasBlenderTank) {
            for (const ch of b.aquarium.group.children) {
              if (ch.name === 'Aquarium_FishLayer' || ch.isLight) continue;
              ch.visible = false;
            }
          }
        }
      }
      if (glbData.anchors?.bed) {
        const bedPos = new THREE.Vector3();
        glbData.anchors.bed.getWorldPosition(bedPos);
        b.worldAnchors.bed = bedPos;
        b.worldAnchors.bedLie = bedPos.clone();
      }
      if (glbData.anchors?.workbench) {
        const wbPos = new THREE.Vector3();
        glbData.anchors.workbench.getWorldPosition(wbPos);
        b.worldAnchors.workbench = wbPos;
      }
      return true;
    },

    update(dt, elapsedTime, nightGlow = 0.25, walkerPos = null) {
      const winEmissive = 0.3 + nightGlow * 1.45;
      const lanEmissive = 1.25 + nightGlow * 2.45;
      windowMat.emissiveIntensity = winEmissive;
      lanternGlassMat.emissiveIntensity = lanEmissive;
      for (const wm of extraWindowMats) wm.emissiveIntensity = winEmissive;
      for (const lm of extraLanternGlassMats) lm.emissiveIntensity = lanEmissive;
      for (const wl of warmLights) {
        if (!wl.light.visible) continue;
        wl.light.intensity = wl.base * (0.45 + nightGlow * 1.25);
      }

      let activeInsideBuilding = null;
      for (const b of enterableBuildings) {
        const targetDoor = b.isDoorOpen ? 1 : 0;
        b.doorOpenAmount = THREE.MathUtils.lerp(b.doorOpenAmount, targetDoor, clamp(dt * 7.5, 0, 1));
        if (b.doorPivot) {
          b.doorPivot.rotation.y = -b.doorOpenAmount * Math.PI * 0.51;
        }

        const isInside = walkerPos ? b.isPointInside(walkerPos.x, walkerPos.z, 0.04) : false;
        b.playerInside = isInside;
        if (isInside) activeInsideBuilding = b;

        const targetFade = isInside ? 1.0 : 0.0;
        b.roofFade = THREE.MathUtils.lerp(b.roofFade, targetFade, clamp(dt * 6.5, 0, 1));
        if (b.isWalkInLandmark && b.interiorGroup) {
          b.interiorGroup.visible = b.roofFade > 0.02 || b.doorOpenAmount > 0.05;
        }

        const baseRoofY = b.roofBaseY ?? 0;
        // Zero-recompile roof cutaway: smoothly lift & hide the roof group WITHOUT ever toggling
        // `m.transparent` or `m.needsUpdate = true` (eliminating building-entry shader stutter!)
        if (b.roofFade < 0.015) {
          b.roofCutawayGroup.visible = true;
          b.roofCutawayGroup.position.y = baseRoofY;
          b.roofCutawayGroup.scale.setScalar(1);
        } else if (b.roofFade > 0.42) {
          b.roofCutawayGroup.visible = false;
        } else {
          b.roofCutawayGroup.visible = true;
          const liftT = b.roofFade / 0.42;
          b.roofCutawayGroup.position.y = baseRoofY + liftT * 0.55;
          b.roofCutawayGroup.scale.setScalar(1 - liftT * 0.08);
        }

        if (b.aquarium) {
          b.aquarium.update(dt, elapsedTime);
        }
      }

      smokeSystem.update(elapsedTime);
      islandLandmarks.update(dt, elapsedTime);
      outerReefs?.update(elapsedTime, nightGlow);
      if (farmGarden && farmGarden.update) {
        farmGarden.update(elapsedTime, nightGlow);
      }
      beaconPivot.rotation.y = elapsedTime * 0.72;
      beamUniforms.uOpacity.value = 0.025 + nightGlow * 0.28;
      return activeInsideBuilding;
    },
  };
}
