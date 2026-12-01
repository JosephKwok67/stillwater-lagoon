import * as THREE from 'three';
import { mulberry32 } from '../noise.js';
import { getWorldElevation } from '../terrain.js';

/**
 * 3D Living Underwater Coral Reef Garden (`src/world/coralReef.js`) for v2.7.0.
 * Grounded on the South Bay shallow seabed (`y < -0.58`), strictly zero clipping above water or into piers!
 * Uses only 3 `THREE.InstancedMesh` Draw Calls total (domes + staghorn fans + golden starfish/pearls)
 * and softly bioluminesces at Stage 3 during sunset & starry night!
 */

const STAGE_COUNTS = [0, 18, 42, 72];
const DOME_COLORS = [0xf28ba8, 0xf6a97a, 0xd8a3e6, 0xffc680, 0x72c9be];
const FAN_COLORS = [0x4cc4b4, 0xf27d9b, 0x86b9f0, 0xf5c86b, 0x99d98c];

export function buildUnderwaterCoralReef(scene) {
  const rng = mulberry32(20270207);
  const group = new THREE.Group();
  group.name = 'Stillwater_Living_Coral_Reef';
  scene.add(group);

  // Sample 72 deterministic shallow seabed spots in South Bay clear of piers (x in [-17, 17], z in [-7.5, 11.5])
  const spots = [];
  for (let tries = 0; tries < 900 && spots.length < 72; tries++) {
    const x = (rng() - 0.5) * 34;
    const z = -7.5 + rng() * 19.0;
    // Stay clear of home pier (x ~ 4.2, z < -8) & market pier (x ~ -6.8, z < -8) & spawn boat area (0, 1.5)
    if (Math.hypot(x - 0, z - 1.5) < 3.6) continue;
    if (z < -7.0 && (Math.abs(x - 4.2) < 2.8 || Math.abs(x + 6.8) < 2.8)) continue;
    const elev = getWorldElevation(x, z);
    if (elev > -0.62 || elev < -2.35) continue;
    if (spots.some((s) => Math.hypot(s.x - x, s.z - z) < 1.25)) continue;
    spots.push({
      x,
      y: elev + 0.04,
      z,
      scale: 0.72 + rng() * 0.58,
      rotY: rng() * Math.PI * 2,
      domeColor: DOME_COLORS[Math.floor(rng() * DOME_COLORS.length)],
      fanColor: FAN_COLORS[Math.floor(rng() * FAN_COLORS.length)],
    });
  }

  const maxN = Math.max(1, spots.length);

  // 1. Rounded gouache coral domes
  const domeGeo = new THREE.IcosahedronGeometry(0.36, 1);
  domeGeo.scale(1.15, 0.72, 1.15);
  const domeMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.78,
    emissive: new THREE.Color(0x5ae2d4),
    emissiveIntensity: 0,
  });
  const domes = new THREE.InstancedMesh(domeGeo, domeMat, maxN);
  domes.name = 'Coral_Domes';
  domes.frustumCulled = false;

  // 2. Branching staghorn coral fans
  const fanGeo = new THREE.ConeGeometry(0.24, 0.64, 6);
  fanGeo.translate(0, 0.28, 0);
  const fanMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.76,
    emissive: new THREE.Color(0x88f0e4),
    emissiveIntensity: 0,
  });
  const fans = new THREE.InstancedMesh(fanGeo, fanMat, maxN);
  fans.name = 'Coral_Staghorns';
  fans.frustumCulled = false;

  // 3. Glowing sea-pearl / starfish accents (visible from Stage 2+)
  const pearlGeo = new THREE.OctahedronGeometry(0.14, 0);
  const pearlMat = new THREE.MeshStandardMaterial({
    color: 0xffdf88,
    roughness: 0.42,
    emissive: new THREE.Color(0xffca66),
    emissiveIntensity: 0.15,
  });
  const pearls = new THREE.InstancedMesh(pearlGeo, pearlMat, maxN);
  pearls.name = 'Coral_Pearls';
  pearls.frustumCulled = false;

  const dummy = new THREE.Object3D();
  const cTmp = new THREE.Color();
  for (let i = 0; i < spots.length; i++) {
    const s = spots[i];
    // Dome
    dummy.position.set(s.x, s.y + 0.08 * s.scale, s.z);
    dummy.rotation.set(0, s.rotY, 0);
    dummy.scale.setScalar(s.scale);
    dummy.updateMatrix();
    domes.setMatrixAt(i, dummy.matrix);
    domes.setColorAt(i, cTmp.setHex(s.domeColor));

    // Staghorn tilted slightly beside dome
    dummy.position.set(s.x + Math.cos(s.rotY) * 0.26, s.y, s.z + Math.sin(s.rotY) * 0.26);
    dummy.rotation.set(0.18, s.rotY + 1.1, -0.14);
    dummy.scale.setScalar(s.scale * 0.92);
    dummy.updateMatrix();
    fans.setMatrixAt(i, dummy.matrix);
    fans.setColorAt(i, cTmp.setHex(s.fanColor));

    // Pearl/starfish nestled on reef edge
    dummy.position.set(s.x - Math.sin(s.rotY) * 0.34, s.y + 0.12, s.z + Math.cos(s.rotY) * 0.34);
    dummy.rotation.set(0.3, s.rotY * 2, 0.2);
    dummy.scale.setScalar(s.scale * 0.85);
    dummy.updateMatrix();
    pearls.setMatrixAt(i, dummy.matrix);
  }

  domes.instanceMatrix.needsUpdate = true;
  if (domes.instanceColor) domes.instanceColor.needsUpdate = true;
  fans.instanceMatrix.needsUpdate = true;
  if (fans.instanceColor) fans.instanceColor.needsUpdate = true;
  pearls.instanceMatrix.needsUpdate = true;

  domes.count = 0;
  fans.count = 0;
  pearls.count = 0;
  group.add(domes, fans, pearls);

  let currentStage = 0;

  function syncStage(stage = 0) {
    currentStage = Math.max(0, Math.min(3, Number(stage) || 0));
    const n = Math.min(spots.length, STAGE_COUNTS[currentStage] || 0);
    domes.count = n;
    fans.count = n;
    pearls.count = currentStage >= 2 ? n : 0;
    group.visible = n > 0;
  }

  function update(elapsed = 0, nightFactor = 0) {
    if (!group.visible) return;
    if (currentStage >= 3) {
      const pulse = 0.65 + 0.35 * Math.sin(elapsed * 1.6);
      const glow = (0.14 + nightFactor * 0.62) * pulse;
      domeMat.emissiveIntensity = glow * 0.65;
      fanMat.emissiveIntensity = glow;
      pearlMat.emissiveIntensity = 0.28 + nightFactor * 0.85 * pulse;
    } else if (currentStage >= 2) {
      domeMat.emissiveIntensity = 0;
      fanMat.emissiveIntensity = 0;
      pearlMat.emissiveIntensity = 0.15 + nightFactor * 0.35;
    } else {
      domeMat.emissiveIntensity = 0;
      fanMat.emissiveIntensity = 0;
      pearlMat.emissiveIntensity = 0;
    }
  }

  syncStage(0);
  return {
    group,
    spotCount: spots.length,
    syncStage,
    update,
  };
}
