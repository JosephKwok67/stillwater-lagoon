import * as THREE from 'three';
import { HOME_FURNITURE_BY_ID } from '../data/homeDecorCatalog.js';
import { getCropSpec } from '../data/farmCatalog.js';
import { prepareCutawayMaterials } from './cottage.js';

/**
 * Builds the Tier-2 Sea-View Glass Sunroom Conservatory Wing (attached seamlessly to
 * `player_home`'s east wall with 0mm doorway drift + synchronized cutaway glass roof!),
 * Coral Reef Panorama Aquarium upgrade, and all 16 handcrafted gouache 3D furniture pieces!
 */

function createSharedDecorMaterials(timberMat, darkTimberMat, stoneMat) {
  return {
    timber: timberMat,
    darkWood: darkTimberMat,
    stone: stoneMat,
    creamWall: new THREE.MeshStandardMaterial({ color: 0xf7eed8, roughness: 0.85 }),
    tealPaint: new THREE.MeshStandardMaterial({ color: 0x4b9499, roughness: 0.78 }),
    terracotta: new THREE.MeshStandardMaterial({ color: 0xc96240, roughness: 0.82 }),
    linenCream: new THREE.MeshStandardMaterial({ color: 0xf5ebd2, roughness: 0.90 }),
    rugOrange: new THREE.MeshStandardMaterial({ color: 0xd96e46, roughness: 0.94 }),
    rugTrim: new THREE.MeshStandardMaterial({ color: 0xf5d698, roughness: 0.92 }),
    rugBlue: new THREE.MeshStandardMaterial({ color: 0x4c9ba3, roughness: 0.94 }),
    brass: new THREE.MeshStandardMaterial({ color: 0xe3b856, roughness: 0.32, metalness: 0.55 }),
    leafGreen: new THREE.MeshStandardMaterial({ color: 0x47944d, roughness: 0.82 }),
    sakuraPink: new THREE.MeshStandardMaterial({ color: 0xf49ab6, roughness: 0.75 }),
    glassClear: new THREE.MeshStandardMaterial({
      color: 0xdaf6f5,
      emissive: 0x4b969c,
      emissiveIntensity: 0.14,
      transparent: true,
      opacity: 0.34,
      roughness: 0.12,
      metalness: 0.08,
      depthWrite: false,
    }),
    warmGlow: new THREE.MeshStandardMaterial({
      color: 0xffe4a0,
      emissive: 0xffb84d,
      emissiveIntensity: 1.15,
      roughness: 0.25,
    }),
    hearthFire: new THREE.MeshStandardMaterial({
      color: 0xff8a3d,
      emissive: 0xff6220,
      emissiveIntensity: 1.5,
      roughness: 0.3,
    }),
    ironDark: new THREE.MeshStandardMaterial({ color: 0x3a3e44, roughness: 0.58, metalness: 0.45 }),
    bookA: new THREE.MeshStandardMaterial({ color: 0xc9523e, roughness: 0.85 }),
    bookB: new THREE.MeshStandardMaterial({ color: 0x3b7f8c, roughness: 0.85 }),
    bookC: new THREE.MeshStandardMaterial({ color: 0xd9a843, roughness: 0.85 }),
    coralPink: new THREE.MeshStandardMaterial({ color: 0xf0858c, roughness: 0.75 }),
    coralGold: new THREE.MeshStandardMaterial({ color: 0xf2be5c, roughness: 0.75 }),
  };
}

function buildFurnitureMesh(itemId, m) {
  const g = new THREE.Group();
  g.name = `HomeFurn_${itemId}`;

  const add = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0, cast = true) => {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    if (rx || ry || rz) mesh.rotation.set(rx, ry, rz);
    mesh.castShadow = cast;
    mesh.receiveShadow = true;
    g.add(mesh);
    return mesh;
  };

  switch (itemId) {
    case 'furn_oak_table': {
      add(new THREE.CylinderGeometry(0.40, 0.40, 0.06, 16), m.timber, 0, 0.50, 0);
      add(new THREE.CylinderGeometry(0.06, 0.09, 0.48, 10), m.darkWood, 0, 0.24, 0);
      add(new THREE.CylinderGeometry(0.24, 0.26, 0.05, 12), m.darkWood, 0, 0.025, 0);
      add(new THREE.CylinderGeometry(0.07, 0.06, 0.08, 10), m.linenCream, -0.11, 0.57, 0.06);
      add(new THREE.SphereGeometry(0.09, 10, 8), m.terracotta, 0.12, 0.58, -0.05);
      break;
    }
    case 'furn_rattan_chair': {
      add(new THREE.BoxGeometry(0.44, 0.07, 0.42), m.timber, 0, 0.34, 0);
      add(new THREE.BoxGeometry(0.38, 0.06, 0.36), m.linenCream, 0, 0.40, 0.01);
      add(new THREE.BoxGeometry(0.44, 0.44, 0.06), m.timber, 0, 0.56, -0.19);
      for (const sx of [-0.18, 0.18]) {
        for (const sz of [-0.17, 0.17]) {
          add(new THREE.CylinderGeometry(0.026, 0.022, 0.34, 6), m.darkWood, sx, 0.17, sz);
        }
      }
      break;
    }
    case 'furn_tea_cabinet': {
      add(new THREE.BoxGeometry(0.96, 0.72, 0.40), m.tealPaint, 0, 0.38, 0);
      add(new THREE.BoxGeometry(1.02, 0.06, 0.44), m.timber, 0, 0.76, 0);
      add(new THREE.SphereGeometry(0.03, 6, 6), m.brass, -0.08, 0.42, 0.21);
      add(new THREE.SphereGeometry(0.03, 6, 6), m.brass, 0.08, 0.42, 0.21);
      add(new THREE.CylinderGeometry(0.08, 0.07, 0.12, 10), m.terracotta, -0.26, 0.85, 0);
      add(new THREE.CylinderGeometry(0.06, 0.06, 0.10, 10), m.linenCream, 0.22, 0.84, 0.02);
      break;
    }
    case 'furn_stool_pair': {
      add(new THREE.CylinderGeometry(0.19, 0.19, 0.055, 14), m.timber, 0, 0.34, 0);
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2;
        add(new THREE.CylinderGeometry(0.024, 0.02, 0.34, 6), m.darkWood, Math.cos(a) * 0.11, 0.17, Math.sin(a) * 0.11);
      }
      break;
    }
    case 'furn_woven_rug': {
      add(new THREE.CylinderGeometry(0.74, 0.74, 0.018, 24), m.rugOrange, 0, 0.01, 0, 0, 0, 0, false);
      add(new THREE.CylinderGeometry(0.54, 0.54, 0.022, 24), m.rugTrim, 0, 0.012, 0, 0, 0, 0, false);
      add(new THREE.CylinderGeometry(0.32, 0.32, 0.025, 20), m.rugOrange, 0, 0.014, 0, 0, 0, 0, false);
      break;
    }
    case 'furn_sea_rug': {
      add(new THREE.BoxGeometry(1.76, 0.018, 0.96), m.rugBlue, 0, 0.01, 0, 0, 0, 0, false);
      add(new THREE.BoxGeometry(1.54, 0.022, 0.76), m.linenCream, 0, 0.012, 0, 0, 0, 0, false);
      add(new THREE.BoxGeometry(1.32, 0.024, 0.56), m.rugBlue, 0, 0.014, 0, 0, 0, 0, false);
      break;
    }
    case 'furn_hearth_stove': {
      add(new THREE.BoxGeometry(0.74, 0.78, 0.56), m.terracotta, 0, 0.39, 0);
      add(new THREE.BoxGeometry(0.80, 0.08, 0.62), m.stone, 0, 0.81, 0);
      add(new THREE.BoxGeometry(0.38, 0.34, 0.08), m.ironDark, 0, 0.32, 0.26);
      add(new THREE.SphereGeometry(0.14, 8, 8), m.hearthFire, 0, 0.30, 0.25, 0, 0, 0, false);
      add(new THREE.CylinderGeometry(0.09, 0.10, 0.78, 8), m.ironDark, 0, 1.22, -0.06);
      const pt = new THREE.PointLight(0xff8e3c, 1.15, 5.2, 1.8);
      pt.position.set(0, 0.52, 0.48);
      g.add(pt);
      break;
    }
    case 'furn_plush_sofa': {
      add(new THREE.BoxGeometry(1.26, 0.26, 0.58), m.linenCream, 0, 0.22, 0);
      add(new THREE.BoxGeometry(1.26, 0.42, 0.16), m.linenCream, 0, 0.52, -0.22);
      add(new THREE.BoxGeometry(0.16, 0.36, 0.58), m.timber, -0.58, 0.34, 0);
      add(new THREE.BoxGeometry(0.16, 0.36, 0.58), m.timber, 0.58, 0.34, 0);
      add(new THREE.BoxGeometry(0.24, 0.22, 0.12), m.rugOrange, -0.34, 0.44, -0.08, 0, 0.18, 0.1);
      add(new THREE.BoxGeometry(0.24, 0.22, 0.12), m.tealPaint, 0.34, 0.44, -0.08, 0, -0.18, -0.1);
      break;
    }
    case 'furn_bookshelf': {
      add(new THREE.BoxGeometry(0.98, 1.28, 0.36), m.darkWood, 0, 0.64, 0);
      add(new THREE.BoxGeometry(1.04, 0.06, 0.40), m.timber, 0, 1.30, 0);
      const bookMats = [m.bookA, m.bookB, m.bookC];
      for (let row = 0; row < 3; row++) {
        const ry = 0.32 + row * 0.34;
        add(new THREE.BoxGeometry(0.90, 0.03, 0.32), m.timber, 0, ry - 0.10, 0.02);
        for (let b = 0; b < 6; b++) {
          add(new THREE.BoxGeometry(0.10, 0.20, 0.22), bookMats[(row + b) % 3], -0.34 + b * 0.135, ry, 0.04);
        }
      }
      break;
    }
    case 'furn_astrolabe_desk': {
      add(new THREE.BoxGeometry(1.10, 0.07, 0.56), m.timber, 0, 0.64, 0);
      for (const sx of [-0.48, 0.48]) {
        for (const sz of [-0.22, 0.22]) {
          add(new THREE.BoxGeometry(0.07, 0.62, 0.07), m.darkWood, sx, 0.31, sz);
        }
      }
      add(new THREE.BoxGeometry(0.42, 0.015, 0.30), m.linenCream, -0.16, 0.685, 0.02, 0, 0.08, 0);
      add(new THREE.TorusGeometry(0.11, 0.016, 8, 18), m.brass, 0.28, 0.82, -0.06);
      add(new THREE.CylinderGeometry(0.07, 0.09, 0.06, 10), m.brass, 0.28, 0.70, -0.06);
      break;
    }
    case 'furn_ship_bottle': {
      add(new THREE.BoxGeometry(0.54, 0.68, 0.36), m.darkWood, 0, 0.34, 0);
      add(new THREE.BoxGeometry(0.58, 0.05, 0.40), m.timber, 0, 0.70, 0);
      add(new THREE.CylinderGeometry(0.11, 0.11, 0.38, 12), m.glassClear, 0, 0.84, 0, 0, 0, Math.PI * 0.5, false);
      add(new THREE.BoxGeometry(0.18, 0.07, 0.07), m.terracotta, 0, 0.81, 0);
      add(new THREE.BoxGeometry(0.02, 0.12, 0.08), m.linenCream, 0.02, 0.88, 0);
      break;
    }
    case 'furn_globe_stand': {
      add(new THREE.CylinderGeometry(0.16, 0.20, 0.06, 12), m.darkWood, 0, 0.03, 0);
      add(new THREE.CylinderGeometry(0.035, 0.045, 0.52, 8), m.darkWood, 0, 0.30, 0);
      add(new THREE.TorusGeometry(0.22, 0.018, 8, 20), m.brass, 0, 0.76, 0, 0, 0, 0.35);
      add(new THREE.SphereGeometry(0.19, 14, 12), m.tealPaint, 0, 0.76, 0);
      break;
    }
    case 'furn_shell_lamp': {
      add(new THREE.CylinderGeometry(0.15, 0.18, 0.05, 12), m.brass, 0, 0.025, 0);
      add(new THREE.CylinderGeometry(0.024, 0.032, 1.08, 8), m.brass, 0, 0.56, 0);
      add(new THREE.ConeGeometry(0.20, 0.24, 12, 1, true), m.warmGlow, 0, 1.12, 0, Math.PI, 0, 0, false);
      const pt = new THREE.PointLight(0xffd788, 1.0, 5.5, 1.7);
      pt.position.set(0, 1.08, 0);
      g.add(pt);
      break;
    }
    case 'furn_monstera_pot': {
      add(new THREE.CylinderGeometry(0.18, 0.13, 0.30, 10), m.terracotta, 0, 0.15, 0);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        add(new THREE.SphereGeometry(0.14, 8, 6), m.leafGreen, Math.cos(a) * 0.15, 0.42 + (i % 2) * 0.10, Math.sin(a) * 0.15);
      }
      break;
    }
    case 'furn_sakura_bonsai': {
      add(new THREE.BoxGeometry(0.46, 0.42, 0.36), m.darkWood, 0, 0.21, 0);
      add(new THREE.CylinderGeometry(0.16, 0.12, 0.12, 10), m.tealPaint, 0, 0.48, 0);
      add(new THREE.CylinderGeometry(0.03, 0.05, 0.32, 7), m.darkWood, -0.02, 0.66, 0, 0, 0, -0.25);
      add(new THREE.SphereGeometry(0.17, 10, 8), m.sakuraPink, 0.04, 0.86, 0);
      add(new THREE.SphereGeometry(0.13, 8, 8), m.sakuraPink, -0.11, 0.78, 0.06);
      break;
    }
    case 'furn_tea_trolley': {
      add(new THREE.BoxGeometry(0.74, 0.05, 0.44), m.timber, 0, 0.62, 0);
      add(new THREE.BoxGeometry(0.70, 0.04, 0.40), m.timber, 0, 0.26, 0);
      for (const sx of [-0.32, 0.32]) {
        for (const sz of [-0.18, 0.18]) {
          add(new THREE.CylinderGeometry(0.02, 0.02, 0.62, 6), m.brass, sx, 0.31, sz);
        }
      }
      add(new THREE.SphereGeometry(0.09, 10, 8), m.tealPaint, -0.14, 0.72, 0);
      add(new THREE.CylinderGeometry(0.11, 0.11, 0.06, 12), m.rugTrim, 0.16, 0.68, 0.02);
      break;
    }
    default:
      add(new THREE.BoxGeometry(0.5, 0.5, 0.5), m.timber, 0, 0.25, 0);
  }
  return g;
}

export function attachHomeSunroomAndDecor({ playerHome, timberMat, darkTimberMat, stoneMat }) {
  const m = createSharedDecorMaterials(timberMat, darkTimberMat, stoneMat);
  const floorY = playerHome.dims.floorY;

  // =========================================================================
  // 1. TIER-2 SEA-VIEW GLASS SUNROOM CONSERVATORY WING (Local X: +2.65..+4.75)
  // =========================================================================
  const sunroomShell = new THREE.Group();
  sunroomShell.name = 'Home_Tier2_Sunroom';
  sunroomShell.visible = false;
  playerHome.group.add(sunroomShell);

  const srW = 2.15;
  const srD = 3.20;
  const srCX = 2.66 + srW * 0.5; // +3.735
  const srCZ = -0.08;
  const srWallH = 2.02;

  // Open timber transition archway connecting main cottage east wall (x=+2.66) seamlessly into the glass sunroom!
  const archLintel = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.26, srD + 0.12), darkTimberMat);
  archLintel.position.set(2.68, floorY + srWallH - 0.13, srCZ);
  archLintel.castShadow = true;
  const archPierN = new THREE.Mesh(new THREE.BoxGeometry(0.24, srWallH, 0.55), m.creamWall);
  archPierN.position.set(2.68, floorY + srWallH * 0.5, -1.86);
  const archPierS = new THREE.Mesh(new THREE.BoxGeometry(0.24, srWallH, 0.62), m.creamWall);
  archPierS.position.set(2.68, floorY + srWallH * 0.5, 1.82);
  sunroomShell.add(archLintel, archPierN, archPierS);

  // Anti-floating weathered stone foundation skirt (-0.75m deep)
  const srBase = new THREE.Mesh(new THREE.BoxGeometry(srW + 0.16, 1.5, srD + 0.16), stoneMat);
  srBase.position.set(srCX, floorY - 0.75, srCZ);
  srBase.castShadow = true;
  srBase.receiveShadow = true;
  sunroomShell.add(srBase);

  // Warm honey-oak conservatory deck floor (100% flush with main house floor)
  const srFloor = new THREE.Mesh(new THREE.BoxGeometry(srW, 0.08, srD), timberMat);
  srFloor.position.set(srCX, floorY + 0.02, srCZ);
  srFloor.receiveShadow = true;
  sunroomShell.add(srFloor);

  // Low knee-wall wainscot around the 3 glazed sides (East, North, South)
  const kneeH = 0.58;
  const eastKnee = new THREE.Mesh(new THREE.BoxGeometry(0.14, kneeH, srD), m.creamWall);
  eastKnee.position.set(srCX + srW * 0.5 - 0.06, floorY + kneeH * 0.5, srCZ);
  const northKnee = new THREE.Mesh(new THREE.BoxGeometry(srW, kneeH, 0.14), m.creamWall);
  northKnee.position.set(srCX, floorY + kneeH * 0.5, srCZ - srD * 0.5 + 0.06);
  const southKnee = new THREE.Mesh(new THREE.BoxGeometry(srW, kneeH, 0.14), m.creamWall);
  southKnee.position.set(srCX, floorY + kneeH * 0.5, srCZ + srD * 0.5 - 0.06);
  for (const w of [eastKnee, northKnee, southKnee]) {
    w.castShadow = true;
    w.receiveShadow = true;
    sunroomShell.add(w);
  }

  // Timber mullions & translucent sea-glass conservatory panes
  const glassH = srWallH - kneeH;
  const glassY = floorY + kneeH + glassH * 0.5;
  const eastGlass = new THREE.Mesh(new THREE.BoxGeometry(0.04, glassH, srD - 0.18), m.glassClear);
  eastGlass.position.set(srCX + srW * 0.5 - 0.06, glassY, srCZ);
  const northGlass = new THREE.Mesh(new THREE.BoxGeometry(srW - 0.16, glassH, 0.04), m.glassClear);
  northGlass.position.set(srCX, glassY, srCZ - srD * 0.5 + 0.06);
  const southGlass = new THREE.Mesh(new THREE.BoxGeometry(srW - 0.16, glassH, 0.04), m.glassClear);
  southGlass.position.set(srCX, glassY, srCZ + srD * 0.5 - 0.06);
  sunroomShell.add(eastGlass, northGlass, southGlass);

  // Corner & intermediate honey-wood conservatory posts
  const postGeo = new THREE.BoxGeometry(0.11, srWallH, 0.11);
  const postCoords = [
    [srCX + srW * 0.5 - 0.06, srCZ - srD * 0.5 + 0.06],
    [srCX + srW * 0.5 - 0.06, srCZ],
    [srCX + srW * 0.5 - 0.06, srCZ + srD * 0.5 - 0.06],
    [srCX - srW * 0.5 + 0.04, srCZ - srD * 0.5 + 0.06],
    [srCX - srW * 0.5 + 0.04, srCZ + srD * 0.5 - 0.06],
  ];
  for (const [px, pz] of postCoords) {
    const p = new THREE.Mesh(postGeo, darkTimberMat);
    p.position.set(px, floorY + srWallH * 0.5, pz);
    p.castShadow = true;
    sunroomShell.add(p);
  }

  // Cutaway Glass Sloped Roof (dissolves synchronously with playerHome.roofCutawayGroup!)
  const srRoofGroup = new THREE.Group();
  srRoofGroup.name = 'Home_Tier2_Sunroom_Roof';
  srRoofGroup.visible = false;
  const roofFrame = new THREE.Mesh(new THREE.BoxGeometry(srW + 0.28, 0.10, srD + 0.28), darkTimberMat);
  roofFrame.position.set(srCX + 0.04, floorY + srWallH + 0.04, srCZ);
  const roofGlass = new THREE.Mesh(new THREE.BoxGeometry(srW + 0.16, 0.06, srD + 0.16), m.glassClear);
  roofGlass.position.set(srCX + 0.06, floorY + srWallH + 0.24, srCZ);
  roofGlass.rotation.z = -0.18;
  srRoofGroup.add(roofFrame, roofGlass);
  const srRoofMats = prepareCutawayMaterials(srRoofGroup);
  playerHome.roofCutawayGroup.add(srRoofGroup);
  playerHome.cutawayMaterials.push(...srRoofMats);

  // Warm Hanging Brass Conservatory Lantern
  const srLamp = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 8), m.warmGlow);
  srLamp.position.set(srCX, floorY + srWallH - 0.22, srCZ);
  sunroomShell.add(srLamp);
  const srLight = new THREE.PointLight(0xffdc8c, 1.35, 7.5, 1.6);
  srLight.position.set(srCX, floorY + srWallH - 0.30, srCZ);
  sunroomShell.add(srLight);

  // 2 Built-in Cedar Indoor Greenhouse Planter Pots along East Glass Wall!
  const ghPotNodes = [];
  for (const [idx, pz] of [
    [0, -0.78],
    [1, 0.62],
  ]) {
    const potGroup = new THREE.Group();
    potGroup.position.set(srCX + srW * 0.5 - 0.42, floorY + 0.06, pz);
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.36, 0.64), darkTimberMat);
    box.position.y = 0.18;
    box.castShadow = true;
    const soil = new THREE.Mesh(
      new THREE.BoxGeometry(0.46, 0.06, 0.56),
      new THREE.MeshStandardMaterial({ color: 0x5c3c22, roughness: 0.96 })
    );
    soil.position.y = 0.35;
    const plantMesh = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 7), m.leafGreen.clone());
    plantMesh.position.y = 0.52;
    plantMesh.visible = false;
    potGroup.add(box, soil, plantMesh);
    sunroomShell.add(potGroup);
    ghPotNodes.push({ idx, group: potGroup, plantMesh });
  }

  // Coral Reef Panorama Aquarium Upgrades (visible inside aquarium once Sunroom is built!)
  let coralGroup = null;
  if (playerHome.aquarium?.group) {
    coralGroup = new THREE.Group();
    coralGroup.name = 'Aquarium_CoralReef_Upgrade';
    coralGroup.visible = false;
    const c1 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.13, 0), m.coralPink);
    c1.position.set(-0.36, 0.70, -0.10);
    c1.scale.set(1.1, 1.4, 0.9);
    const c2 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.11, 0), m.coralGold);
    c2.position.set(0.36, 0.68, -0.06);
    c2.scale.set(1.2, 1.3, 0.85);
    const reefBar = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.03, 0.08), m.warmGlow);
    reefBar.position.set(0, 1.44, 0.12);
    coralGroup.add(c1, c2, reefBar);
    playerHome.aquarium.group.add(coralGroup);
  }

  // =========================================================================
  // 2. LIVE 16-PIECE FURNITURE RENDERER INSIDE `player_home`
  // =========================================================================
  const decorRoot = new THREE.Group();
  decorRoot.name = 'Home_PlacedFurniture';
  playerHome.group.add(decorRoot);

  let activeSunroom = false;
  let solidBoxes = [];
  let glbEastWallNodes = [];

  function syncEastWallVisibility() {
    for (const node of glbEastWallNodes) {
      node.visible = !activeSunroom;
    }
  }

  function onPlayerHomeGlbAttached(glbModel, roofNode, cutawayMaterials) {
    // Move glass sunroom roof into the live GLB Roof_Cutaway node so both roofs fade seamlessly together!
    if (roofNode && srRoofGroup.parent !== roofNode) {
      roofNode.add(srRoofGroup);
    }
    if (Array.isArray(cutawayMaterials)) {
      for (const mat of srRoofMats) {
        if (!cutawayMaterials.includes(mat)) cutawayMaterials.push(mat);
      }
    }
    glbEastWallNodes = [];
    if (glbModel) {
      glbModel.traverse((obj) => {
        if (/^(Wall_Right|Win_Right|Dado_Right|DadoRail_Right)$/i.test(obj.name || '')) {
          glbEastWallNodes.push(obj);
        }
      });
    }
    syncEastWallVisibility();
  }

  function syncHomeVisuals(homeState) {
    if (!homeState) return;
    activeSunroom = Boolean(homeState.sunroomBuilt);
    sunroomShell.visible = activeSunroom;
    srRoofGroup.visible = activeSunroom;
    if (coralGroup) coralGroup.visible = activeSunroom;
    playerHome.sunroomBuilt = activeSunroom;
    syncEastWallVisibility();

    // Sync 2 greenhouse planter pots
    for (const pn of ghPotNodes) {
      const st = homeState.greenhousePots?.[pn.idx];
      if (st?.cropId) {
        const crop = getCropSpec(st.cropId);
        pn.plantMesh.visible = true;
        const ripe = crop && (st.growthDays || 0) >= crop.growDays;
        pn.plantMesh.material.color.setHex(ripe ? crop.fruitHex : crop.leafHex);
        pn.plantMesh.scale.setScalar(ripe ? 1.25 : 0.72 + Math.min(0.4, (st.growthDays || 0) * 0.22));
      } else {
        pn.plantMesh.visible = false;
      }
    }

    // Rebuild placed furniture meshes cleanly
    while (decorRoot.children.length > 0) {
      decorRoot.remove(decorRoot.children[0]);
    }
    const nextBoxes = [];
    for (const rec of homeState.placedFurniture || []) {
      const spec = HOME_FURNITURE_BY_ID[rec.itemId];
      if (!spec) continue;
      const mesh = buildFurnitureMesh(rec.itemId, m);
      mesh.position.set(rec.x, floorY + 0.06, rec.z);
      mesh.rotation.y = ((rec.rot || 0) % 4) * (Math.PI * 0.5);
      decorRoot.add(mesh);
      if (!spec.walkable) {
        const swapped = (rec.rot || 0) % 2 === 1;
        const w = swapped ? spec.size[1] : spec.size[0];
        const d = swapped ? spec.size[0] : spec.size[1];
        nextBoxes.push({
          minX: rec.x - w * 0.5,
          maxX: rec.x + w * 0.5,
          minZ: rec.z - d * 0.5,
          maxZ: rec.z + d * 0.5,
        });
      }
    }
    solidBoxes = nextBoxes;
    playerHome.customDecorBoxes = solidBoxes;
  }

  return {
    sunroomShell,
    decorRoot,
    syncHomeVisuals,
    onPlayerHomeGlbAttached,
    getSolidBoxes: () => solidBoxes,
    isSunroomBuilt: () => activeSunroom,
  };
}
