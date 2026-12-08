import * as THREE from 'three';
import { bakeVertexContactAO, getSharedGhibliTexture } from '../core/bakeVertexAO.js';

/**
 * Physical Tow Cable & Floating 3D Cargo Barge (`src/ships/towBarge.js`).
 *
 * Inspired by tactile maritime hauling: trails a cozy Ghibli timber cargo raft
 * behind the player's boat on a sagging dynamic catenary tow rope, visually stacking
 * up to 12 real 3D logs / crates / ore sacks matching `gameState.data.ships.cargo`
 * (or showing an empty tow raft whenever the player activates tow mode).
 *
 * Zero per-frame heap allocations; full FloatingOrigin `shiftOrigin(dx, dz)` support.
 */
const ROPE_SEGMENTS = 14;
const TETHER_REST_LEN = 4.35;
const MAX_CARGO_VISUALS = 12;

const CARGO_VISUAL_STYLES = {
  wood_log: { color: 0x8f5e36, kind: 'log' },
  hardwood: { color: 0x6b4124, kind: 'log' },
  wood_plank: { color: 0xc99658, kind: 'crate' },
  bamboo: { color: 0x6ba84e, kind: 'log' },
  stone: { color: 0x8b949c, kind: 'ore' },
  copper_ore: { color: 0xc97442, kind: 'ore' },
  tin_ore: { color: 0x9ab0c2, kind: 'ore' },
  iron_ore: { color: 0x6d747d, kind: 'ore' },
  quartz: { color: 0xeaf4f8, kind: 'ore' },
  sea_salt: { color: 0xf7f4ea, kind: 'sack' },
  flax_fiber: { color: 0xd9c27e, kind: 'sack' },
  kelp: { color: 0x3b8f6a, kind: 'sack' },
  pearl: { color: 0xfff5e4, kind: 'crate' },
};

const DECK_SLOTS = [
  [-0.48, -0.58],
  [0.0, -0.58],
  [0.48, -0.58],
  [-0.48, 0.0],
  [0.0, 0.0],
  [0.48, 0.0],
  [-0.48, 0.58],
  [0.0, 0.58],
  [0.48, 0.58],
  [-0.26, -0.26],
  [0.26, -0.26],
  [0.0, 0.30],
];

export function createTowBarge(scene) {
  const root = new THREE.Group();
  root.name = 'YOIsland_TowCargoBarge';
  root.visible = false;
  scene.add(root);

  // ---- Floating Timber Cargo Raft Body ----
  const bargeGroup = new THREE.Group();
  root.add(bargeGroup);

  const timberTex = getSharedGhibliTexture('tex_timber_pier.jpg', { repeatX: 1.5, repeatY: 1.5 });
  const trimTex = getSharedGhibliTexture('tex_wood_trim_warm.jpg', { repeatX: 1, repeatY: 1 });
  const barkTex = getSharedGhibliTexture('tex_bark_warm.jpg', { repeatX: 1, repeatY: 1 });

  const plankMat = new THREE.MeshStandardMaterial({
    color: timberTex ? 0xf2dfbe : 0xb98249,
    map: timberTex,
    vertexColors: true,
    roughness: 0.80,
    metalness: 0.04,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: barkTex ? 0xc89e74 : 0x7a4e2a,
    map: barkTex,
    vertexColors: true,
    roughness: 0.84,
    metalness: 0.05,
  });
  const barrelMat = new THREE.MeshStandardMaterial({
    color: trimTex ? 0xe5b786 : 0xc8743c,
    map: trimTex,
    roughness: 0.74,
  });
  const lanternGlowMat = new THREE.MeshStandardMaterial({
    color: 0xffe48b,
    emissive: 0xffb338,
    emissiveIntensity: 1.5,
    roughness: 0.25,
  });

  // Main raft deck & side pontoon logs (with baked Contact AO!)
  const deckGeo = bakeVertexContactAO(new THREE.BoxGeometry(1.75, 0.14, 2.05), { bottomShade: 0.66, topLift: 1.05 });
  const deck = new THREE.Mesh(deckGeo, plankMat);
  deck.position.y = 0.08;
  deck.castShadow = true;
  deck.receiveShadow = true;
  bargeGroup.add(deck);

  const pontoonGeo = bakeVertexContactAO(new THREE.CylinderGeometry(0.17, 0.17, 2.28, 10), { bottomShade: 0.62, topLift: 1.04 });
  for (const sx of [-0.88, 0.88]) {
    const pontoon = new THREE.Mesh(pontoonGeo, trimMat);
    pontoon.rotation.x = Math.PI / 2;
    pontoon.position.set(sx, 0.0, 0);
    pontoon.castShadow = true;
    bargeGroup.add(pontoon);
  }
  const crossBeamGeo = bakeVertexContactAO(new THREE.BoxGeometry(1.94, 0.12, 0.14), { bottomShade: 0.72, topLift: 1.05 });
  for (const sz of [-0.94, 0.94]) {
    const crossBeam = new THREE.Mesh(crossBeamGeo, trimMat);
    crossBeam.position.set(0, 0.15, sz);
    bargeGroup.add(crossBeam);
  }

  // Four corner mooring bollards + warm stern lantern for night hauling
  const postGeo = bakeVertexContactAO(new THREE.CylinderGeometry(0.055, 0.065, 0.34, 8), { bottomShade: 0.65, topLift: 1.06 });
  for (const sx of [-0.74, 0.74]) {
    for (const sz of [-0.86, 0.86]) {
      const post = new THREE.Mesh(postGeo, trimMat);
      post.position.set(sx, 0.25, sz);
      bargeGroup.add(post);
    }
  }
  const towCleat = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 0.18, 8), barrelMat);
  towCleat.position.set(0, 0.22, 0.94);
  bargeGroup.add(towCleat);

  const sternLantern = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), lanternGlowMat);
  sternLantern.position.set(0, 0.44, -0.92);
  const sternPost = new THREE.Mesh(bakeVertexContactAO(new THREE.CylinderGeometry(0.03, 0.035, 0.42, 6)), trimMat);
  sternPost.position.set(0, 0.24, -0.92);
  bargeGroup.add(sternPost, sternLantern);

  // ---- Dynamic 3D Stacked Cargo Meshes (12 reusable slots with baked Contact AO & wood/stone PBR!) ----
  const crateGeo = bakeVertexContactAO(new THREE.BoxGeometry(0.42, 0.34, 0.42), { bottomShade: 0.70, topLift: 1.06 });
  const logGeo = new THREE.CylinderGeometry(0.10, 0.11, 0.56, 8);
  logGeo.rotateZ(Math.PI / 2);
  bakeVertexContactAO(logGeo, { bottomShade: 0.68, topLift: 1.05 });
  const oreGeo = bakeVertexContactAO(new THREE.DodecahedronGeometry(0.22, 1), { bottomShade: 0.64, topLift: 1.08 });

  const cargoSlots = [];
  for (let i = 0; i < MAX_CARGO_VISUALS; i++) {
    const mat = new THREE.MeshStandardMaterial({
      color: 0xc99658,
      map: trimTex,
      vertexColors: true,
      roughness: 0.78,
    });
    const mesh = new THREE.Mesh(crateGeo, mat);
    const [sx, sz] = DECK_SLOTS[i];
    const layerY = i >= 9 ? 0.56 : 0.32;
    mesh.position.set(sx, layerY, sz);
    mesh.rotation.y = ((i * 1.17) % 1 - 0.5) * 0.32;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.visible = false;
    bargeGroup.add(mesh);
    cargoSlots.push({ mesh, mat, baseY: layerY });
  }

  // ---- Dynamic Sagging Catenary Tow Rope (pre-allocated Float32Array) ----
  const ropePositions = new Float32Array((ROPE_SEGMENTS + 1) * 3);
  const ropeGeo = new THREE.BufferGeometry();
  ropeGeo.setAttribute('position', new THREE.BufferAttribute(ropePositions, 3));
  const ropeMat = new THREE.LineBasicMaterial({ color: 0xe8d2a0, linewidth: 2 });
  const ropeLine = new THREE.Line(ropeGeo, ropeMat);
  ropeLine.frustumCulled = false;
  root.add(ropeLine);

  // Subtle rope bead knots along the tow cable so the curved cable reads boldly in 2.5D telephoto view!
  const beadGeo = new THREE.SphereGeometry(0.042, 6, 5);
  const beadMat = new THREE.MeshStandardMaterial({ color: 0xd9b87a, roughness: 0.88 });
  const beadInst = new THREE.InstancedMesh(beadGeo, beadMat, ROPE_SEGMENTS - 1);
  beadInst.frustumCulled = false;
  root.add(beadInst);
  const beadDummy = new THREE.Object3D();

  // ---- Physics State ----
  const state = {
    enabled: false,
    manualToggle: false,
    cargoItemCount: 0,
    visibleCrateCount: 0,
    pos: new THREE.Vector3(-4.5, 0, 2.2),
    vel: new THREE.Vector3(),
    yaw: 0,
    rippleTimer: 0,
  };

  function snapBehindBoat(boatState) {
    if (!boatState?.pos) return;
    const fwdX = Math.cos(boatState.yaw);
    const fwdZ = -Math.sin(boatState.yaw);
    state.pos.set(
      boatState.pos.x - fwdX * (TETHER_REST_LEN + 1.2),
      0,
      boatState.pos.z - fwdZ * (TETHER_REST_LEN + 1.2)
    );
    state.vel.set(0, 0, 0);
    state.yaw = Math.atan2(fwdX, fwdZ);
    bargeGroup.position.copy(state.pos);
    bargeGroup.rotation.set(0, state.yaw, 0);
  }

  /**
   * Syncs visible 3D crates/logs/ores on the floating barge from `gameState.data.ships.cargo`.
   * Automatically shows the barge whenever real cargo is loaded OR manual tow mode is enabled!
   */
  function syncCargo(cargoMap = {}, boatState = null) {
    const visualItems = [];
    let totalItems = 0;
    for (const [itemId, rawQty] of Object.entries(cargoMap || {})) {
      const qty = Math.max(0, Math.floor(Number(rawQty) || 0));
      if (qty <= 0) continue;
      totalItems += qty;
      const units = Math.min(4, Math.max(1, Math.ceil(qty / 4)));
      for (let u = 0; u < units && visualItems.length < MAX_CARGO_VISUALS; u++) {
        visualItems.push(itemId);
      }
    }
    state.cargoItemCount = totalItems;
    state.visibleCrateCount = visualItems.length;

    const shouldShow = totalItems > 0 || state.manualToggle;
    const wasHidden = !state.enabled;
    state.enabled = shouldShow;
    root.visible = shouldShow;

    for (let i = 0; i < MAX_CARGO_VISUALS; i++) {
      const slot = cargoSlots[i];
      if (i < visualItems.length) {
        const style = CARGO_VISUAL_STYLES[visualItems[i]] || { color: 0xc99658, kind: 'crate' };
        slot.mesh.geometry = style.kind === 'log' ? logGeo : style.kind === 'ore' ? oreGeo : crateGeo;
        slot.mat.color.setHex(style.color);
        slot.mesh.position.y = slot.baseY;
        slot.mesh.visible = true;
      } else {
        slot.mesh.visible = false;
      }
    }

    if (shouldShow && wasHidden && boatState) {
      snapBehindBoat(boatState);
    }
    return { enabled: state.enabled, cargoItems: totalItems, visibleCrates: visualItems.length };
  }

  function setManualToggle(active, boatState = null) {
    state.manualToggle = Boolean(active);
    const shouldShow = state.cargoItemCount > 0 || state.manualToggle;
    const wasHidden = !state.enabled;
    state.enabled = shouldShow;
    root.visible = shouldShow;
    if (shouldShow && wasHidden && boatState) {
      snapBehindBoat(boatState);
    }
    return state.enabled;
  }

  function shiftOrigin(dx, dz) {
    state.pos.x -= dx;
    state.pos.z -= dz;
    bargeGroup.position.x -= dx;
    bargeGroup.position.z -= dz;
  }

  function update(dt, elapsedTime, boatState, addRipple = null, nightGlow = 0, waterColliders = null) {
    if (!state.enabled || !boatState?.pos) return;
    const cdt = Math.min(dt, 0.05);

    const fwdX = Math.cos(boatState.yaw);
    const fwdZ = -Math.sin(boatState.yaw);
    // Boat stern hitch point
    const hitchX = boatState.pos.x - fwdX * 1.48;
    const hitchZ = boatState.pos.z - fwdZ * 1.48;

    // Spring-tether physics with gentle slack + realistic hydrodynamic water drag!
    const dx = hitchX - state.pos.x;
    const dz = hitchZ - state.pos.z;
    const dist = Math.hypot(dx, dz) || 0.001;

    if (dist > 18.0) {
      // Clean snap after teleport / home-dock warp
      snapBehindBoat(boatState);
    } else {
      const stretch = dist - TETHER_REST_LEN;
      if (stretch > 0) {
        const pull = Math.min(stretch * 9.5, 22.0);
        state.vel.x += (dx / dist) * pull * cdt;
        state.vel.z += (dz / dist) * pull * cdt;
      } else if (dist < 2.15) {
        // Gentle bumper separation so barge never clips into boat stern when reversing!
        const push = (2.15 - dist) * 5.2;
        state.vel.x -= (dx / dist) * push * cdt;
        state.vel.z -= (dz / dist) * push * cdt;
      }

      const damp = Math.exp(-2.85 * cdt);
      state.vel.x *= damp;
      state.vel.z *= damp;
      state.pos.x += state.vel.x * cdt;
      state.pos.z += state.vel.z * cdt;

      // Soft slide-around collision against lagoon islets & dock pilings so the towed raft never clips rocks!
      if (waterColliders) {
        for (let i = 0; i < waterColliders.length; i++) {
          const c = waterColliders[i];
          const rdx = state.pos.x - c.x;
          const rdz = state.pos.z - c.z;
          const minR = c.radius + 1.05;
          const d2 = rdx * rdx + rdz * rdz;
          if (d2 < minR * minR && d2 > 0.0001) {
            const rd = Math.sqrt(d2);
            state.pos.x = c.x + (rdx / rd) * minR;
            state.pos.z = c.z + (rdz / rd) * minR;
          }
        }
      }

      // Smoothly orient barge bow toward the boat stern hitch
      const targetYaw = Math.atan2(dx, dz);
      let yawDiff = targetYaw - state.yaw;
      while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
      while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
      state.yaw += yawDiff * Math.min(1, cdt * 4.5);
    }

    const loadSink = Math.min(0.11, state.visibleCrateCount * 0.009);
    const bobY =
      -loadSink +
      Math.sin(elapsedTime * 1.9 + state.pos.x * 0.35) * 0.032 +
      Math.cos(elapsedTime * 1.45 + state.pos.z * 0.35) * 0.02;
    const speed = Math.hypot(state.vel.x, state.vel.z);

    bargeGroup.position.set(state.pos.x, bobY, state.pos.z);
    bargeGroup.rotation.set(
      Math.sin(elapsedTime * 1.7 + 0.5) * 0.035 - speed * 0.012,
      state.yaw,
      Math.cos(elapsedTime * 1.5) * 0.042
    );
    lanternGlowMat.emissiveIntensity = 0.65 + nightGlow * 2.2;

    // Update sagging catenary tow rope + braided beads
    const newBargeFwdX = Math.sin(state.yaw);
    const newBargeFwdZ = Math.cos(state.yaw);
    const startX = hitchX;
    const startY = 0.38;
    const startZ = hitchZ;
    const endX = state.pos.x + newBargeFwdX * 0.94;
    const endY = bobY + 0.24;
    const endZ = state.pos.z + newBargeFwdZ * 0.94;

    const cableDist = Math.hypot(endX - startX, endZ - startZ);
    const slack = Math.max(0.08, Math.min(0.62, (TETHER_REST_LEN - cableDist * 0.72) * 0.38));

    for (let i = 0; i <= ROPE_SEGMENTS; i++) {
      const t = i / ROPE_SEGMENTS;
      const sag = Math.sin(t * Math.PI) * slack;
      const rx = startX + (endX - startX) * t;
      const ry = Math.max(0.03, startY + (endY - startY) * t - sag);
      const rz = startZ + (endZ - startZ) * t;
      const idx = i * 3;
      ropePositions[idx] = rx;
      ropePositions[idx + 1] = ry;
      ropePositions[idx + 2] = rz;
      if (i > 0 && i < ROPE_SEGMENTS) {
        beadDummy.position.set(rx, ry, rz);
        beadDummy.scale.setScalar(1);
        beadDummy.updateMatrix();
        beadInst.setMatrixAt(i - 1, beadDummy.matrix);
      }
    }
    ropeGeo.attributes.position.needsUpdate = true;
    beadInst.instanceMatrix.needsUpdate = true;

    // Emit gentle water wake ripples behind moving cargo raft
    if (addRipple && speed > 0.55) {
      state.rippleTimer -= cdt;
      if (state.rippleTimer <= 0) {
        state.rippleTimer = 0.28;
        addRipple({
          x: state.pos.x - newBargeFwdX * 0.9,
          z: state.pos.z - newBargeFwdZ * 0.9,
          dirX: newBargeFwdX,
          dirZ: newBargeFwdZ,
          mode: 1,
          radiusScale: 0.72,
          intensity: Math.min(0.75, speed * 0.25),
        });
      }
    }
  }

  return {
    root,
    state,
    syncCargo,
    setManualToggle,
    snapBehindBoat,
    shiftOrigin,
    update,
    getInfo: () => ({
      enabled: state.enabled,
      manualToggle: state.manualToggle,
      cargoItemCount: state.cargoItemCount,
      visibleCrateCount: state.visibleCrateCount,
      x: Number(state.pos.x.toFixed(2)),
      z: Number(state.pos.z.toFixed(2)),
    }),
  };
}
