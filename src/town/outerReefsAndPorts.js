import * as THREE from 'three';
import { getWorldElevation } from '../terrain.js';
import { OUTER_REEF_SPECS, DRIFTWOOD_BOTTLE_STORIES } from '../data/outerReefsCatalog.js';

export { OUTER_REEF_SPECS, DRIFTWOOD_BOTTLE_STORIES };

/**
 * v2.5.0 Outer Three Reefs (Mooring Piers + Daily Coastal Foraging Nodes)
 * AND Three Distant Archipelago Trade Port Horizon Silhouettes (`r ≈ 415m`).
 */

export function buildOuterReefsAndHorizonPorts({
  parent,
  inlandVisualGroup,
  docks,
  walkableDecks,
  waterColliders,
  timberMat,
  darkTimberMat,
}) {
  const root = new THREE.Group();
  root.name = 'OuterReefs_And_HorizonPorts';
  parent.add(root);

  const forageNodes = [];
  const lanternMats = [];
  const deckY = 0.46;

  // Shared materials for reef jetties & foraging props
  const postGeo = new THREE.CylinderGeometry(0.08, 0.095, 1.35, 7);
  const plankGeo = new THREE.BoxGeometry(1.95, 0.10, 0.34);
  const bollardGeo = new THREE.CylinderGeometry(0.11, 0.13, 0.42, 8);
  const bottleMat = new THREE.MeshStandardMaterial({
    color: 0x62d6c8,
    emissive: 0x2ba89a,
    emissiveIntensity: 0.42,
    roughness: 0.18,
    transparent: true,
    opacity: 0.88,
  });
  const crystalMat = new THREE.MeshStandardMaterial({
    color: 0xebf6ff,
    emissive: 0x9ed4f5,
    emissiveIntensity: 0.36,
    roughness: 0.22,
  });
  const pearlShellMat = new THREE.MeshStandardMaterial({
    color: 0xf7e3ed,
    emissive: 0xe69ec6,
    emissiveIntensity: 0.32,
    roughness: 0.34,
  });
  const glowRingMat = new THREE.MeshBasicMaterial({
    color: 0xfff0a8,
    transparent: true,
    opacity: 0.65,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  for (const spec of OUTER_REEF_SPECS) {
    const [cx, cz] = spec.center;
    const dirX = Math.cos(spec.jettyAngle);
    const dirZ = Math.sin(spec.jettyAngle);
    const sideX = -dirZ;
    const sideZ = dirX;

    // Find shoreline edge where reef elevation drops near 0.25m along jetty direction
    let shoreDist = spec.radius * 0.72;
    for (let r = spec.radius * 0.45; r <= spec.radius + 4.5; r += 0.45) {
      const e = getWorldElevation(cx + dirX * r, cz + dirZ * r);
      if (e <= 0.28) {
        shoreDist = Math.max(spec.radius * 0.45, r - 0.6);
        break;
      }
    }

    const jettyLen = 4.6;
    const jettyW = 2.05;
    const startDist = shoreDist - 0.9;
    const endDist = startDist + jettyLen;
    const midDist = (startDist + endDist) * 0.5;
    const jx = cx + dirX * midDist;
    const jz = cz + dirZ * midDist;
    // Rotate local +Z along jetty direction (dirX, dirZ)
    const jettyRotY = Math.atan2(dirX, dirZ);

    const jettyGroup = new THREE.Group();
    jettyGroup.name = `ReefJetty_${spec.id}`;
    jettyGroup.position.set(jx, 0, jz);
    jettyGroup.rotation.y = jettyRotY;

    // Pilings
    for (const lz of [-jettyLen * 0.42, 0, jettyLen * 0.42]) {
      for (const lx of [-0.78, 0.78]) {
        const post = new THREE.Mesh(postGeo, darkTimberMat);
        post.position.set(lx, deckY - 0.42, lz);
        post.castShadow = true;
        jettyGroup.add(post);
      }
    }
    // Planks
    const plankCount = 11;
    for (let i = 0; i < plankCount; i++) {
      const lz = -jettyLen * 0.48 + (i / (plankCount - 1)) * (jettyLen * 0.96);
      const plank = new THREE.Mesh(plankGeo, timberMat);
      plank.position.set(0, deckY - 0.04, lz);
      plank.castShadow = true;
      plank.receiveShadow = true;
      jettyGroup.add(plank);
    }
    // Mooring bollard + cozy coastal harbor lantern on jetty tip
    const bollard = new THREE.Mesh(bollardGeo, darkTimberMat);
    bollard.position.set(-0.75, deckY + 0.21, jettyLen * 0.42);
    jettyGroup.add(bollard);

    const lampPost = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 1.85, 6), darkTimberMat);
    lampPost.position.set(0.78, deckY + 0.92, jettyLen * 0.36);
    jettyGroup.add(lampPost);
    const lampGlassMat = new THREE.MeshStandardMaterial({
      color: 0xffe4a0,
      emissive: 0xffbc58,
      emissiveIntensity: 0.75,
      roughness: 0.25,
    });
    lanternMats.push(lampGlassMat);
    const lampHead = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 7), lampGlassMat);
    lampHead.position.set(0.78, deckY + 1.86, jettyLen * 0.36);
    jettyGroup.add(lampHead);
    const pt = new THREE.PointLight(0xffcb66, 1.15, 11, 1.6);
    pt.position.set(0.78, deckY + 1.86, jettyLen * 0.36);
    jettyGroup.add(pt);

    root.add(jettyGroup);

    // Register rotated walkable deck for jetty + smooth ramp onto reef beach
    const cosJ = Math.cos(jettyRotY);
    const sinJ = Math.sin(jettyRotY);
    walkableDecks.push({
      isPier: true,
      contains: (px, pz) => {
        const dx = px - jx;
        const dz = pz - jz;
        const lx = dx * cosJ - dz * sinJ;
        const lz = dx * sinJ + dz * cosJ;
        return Math.abs(lx) <= jettyW * 0.56 && lz >= -jettyLen * 0.62 && lz <= jettyLen * 0.54;
      },
      getY: (px, pz) => {
        const dx = px - jx;
        const dz = pz - jz;
        const lz = dx * sinJ + dz * cosJ;
        if (lz < -jettyLen * 0.42) {
          const groundY = getWorldElevation(px, pz);
          return Math.max(deckY, groundY);
        }
        return deckY + 0.02;
      },
    });

    // Register reef dock in `docks` so player can moor boat & step directly onto the reef jetty!
    const tipX = cx + dirX * (endDist - 0.55);
    const tipZ = cz + dirZ * (endDist - 0.55);
    const moorX = cx + dirX * (endDist + 1.35) + sideX * 1.45;
    const moorZ = cz + dirZ * (endDist + 1.35) + sideZ * 1.45;
    docks.push({
      id: spec.dockId,
      nameZh: spec.dockNameZh,
      isOuterReef: true,
      reefId: spec.id,
      triggerPos: new THREE.Vector3(tipX, deckY + 0.25, tipZ),
      boatMoorPos: new THREE.Vector3(moorX, 0, moorZ),
      boatMoorYaw: jettyRotY + Math.PI * 0.5,
      disembarkPos: new THREE.Vector3(tipX, deckY + 0.04, tipZ),
    });

    // Water collider for the jetty so boat glides smoothly along it without clipping inside
    waterColliders.push({ x: jx, z: jz, radius: 1.55 });

    // Place a vivid daily foraging treasure right on the gentle reef clearing near the jetty landing!
    const fDist = Math.max(1.2, startDist - 1.85);
    const fx = cx + dirX * fDist + sideX * 0.9;
    const fz = cz + dirZ * fDist + sideZ * 0.9;
    const fy = Math.max(0.35, getWorldElevation(fx, fz));

    const forageGroup = new THREE.Group();
    forageGroup.name = `ReefForage_${spec.id}`;
    forageGroup.position.set(fx, fy, fz);

    if (spec.forageKind === 'driftwood') {
      const log = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.17, 1.35, 7), timberMat);
      log.rotation.z = Math.PI * 0.47;
      log.rotation.y = 0.45;
      log.position.set(0, 0.12, 0);
      log.castShadow = true;
      const bottle = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 0.42, 8), bottleMat);
      bottle.position.set(0.28, 0.24, 0.18);
      bottle.rotation.z = -0.32;
      forageGroup.add(log, bottle);
    } else if (spec.forageKind === 'quartz') {
      for (let k = 0; k < 4; k++) {
        const ang = (k / 4) * Math.PI * 2 + 0.3;
        const spire = new THREE.Mesh(new THREE.ConeGeometry(0.14 + (k % 2) * 0.05, 0.55 + k * 0.12, 6), crystalMat);
        spire.position.set(Math.cos(ang) * 0.22, 0.26, Math.sin(ang) * 0.22);
        spire.rotation.z = (k - 1.5) * 0.18;
        spire.castShadow = true;
        forageGroup.add(spire);
      }
    } else {
      const shellBot = new THREE.Mesh(new THREE.SphereGeometry(0.34, 10, 8, 0, Math.PI * 2, Math.PI * 0.5, Math.PI * 0.5), pearlShellMat);
      shellBot.position.set(0, 0.18, 0);
      const shellTop = new THREE.Mesh(new THREE.SphereGeometry(0.34, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.5), pearlShellMat);
      shellTop.position.set(0, 0.24, -0.14);
      shellTop.rotation.x = -0.78;
      const pearl = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), crystalMat);
      pearl.position.set(0, 0.22, 0.02);
      forageGroup.add(shellBot, shellTop, pearl);
    }

    const halo = new THREE.Mesh(new THREE.RingGeometry(0.45, 0.62, 20), glowRingMat.clone());
    halo.rotation.x = -Math.PI * 0.5;
    halo.position.y = 0.06;
    forageGroup.add(halo);
    inlandVisualGroup.add(forageGroup);

    forageNodes.push({
      ...spec,
      group: forageGroup,
      halo,
      pos: new THREE.Vector3(fx, fy + 0.35, fz),
      collected: false,
    });
  }

  // =========================================================================
  // 2. THREE DISTANT ARCHIPELAGO TRADE PORT HORIZON SILHOUETTES (r ≈ 410m)
  //    Makes dispatched schooners visibly sail toward real distant islands!
  // =========================================================================
  const horizonGroup = new THREE.Group();
  horizonGroup.name = 'Distant_TradePort_Silhouettes';
  const portSilSpecs = [
    {
      id: 'coral_port',
      pos: [18, -1.0, 405],
      rotY: 0.2,
      hillCol: 0x9b8892,
      spireCol: 0xd98c78,
      peakR: 44,
      peakH: 26,
      towerX: -12,
      towerH: 15,
    },
    {
      id: 'whitecliff',
      pos: [408, -1.0, -45],
      rotY: -1.4,
      hillCol: 0xc2cfd6,
      spireCol: 0xe6edf2,
      peakR: 48,
      peakH: 34,
      towerX: 8,
      towerH: 18,
    },
    {
      id: 'royal_port',
      pos: [32, -1.0, -408],
      rotY: Math.PI,
      hillCol: 0x7e8fb0,
      spireCol: 0xc7c3db,
      peakR: 54,
      peakH: 36,
      towerX: 0,
      towerH: 22,
    },
  ];

  for (const ps of portSilSpecs) {
    const g = new THREE.Group();
    g.position.set(ps.pos[0], ps.pos[1], ps.pos[2]);
    g.rotation.y = ps.rotY;

    const hillMat = new THREE.MeshStandardMaterial({
      color: ps.hillCol,
      roughness: 0.96,
      metalness: 0.0,
    });
    const spireMat = new THREE.MeshStandardMaterial({
      color: ps.spireCol,
      roughness: 0.88,
      metalness: 0.0,
    });
    const mainPeak = new THREE.Mesh(new THREE.ConeGeometry(ps.peakR, ps.peakH, 9), hillMat);
    mainPeak.position.set(0, ps.peakH * 0.45, 0);
    mainPeak.scale.set(1.5, 1.0, 0.85);
    const sidePeak = new THREE.Mesh(new THREE.ConeGeometry(ps.peakR * 0.72, ps.peakH * 0.68, 8), hillMat);
    sidePeak.position.set(ps.peakR * 0.82, ps.peakH * 0.30, 8);
    sidePeak.scale.set(1.3, 1.0, 0.8);
    const tower = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 3.2, ps.towerH, 7), spireMat);
    tower.position.set(ps.towerX, ps.peakH * 0.42 + ps.towerH * 0.35, -14);
    const beaconMat = new THREE.MeshStandardMaterial({
      color: 0xffdfa0,
      emissive: 0xffc660,
      emissiveIntensity: 0.85,
      roughness: 0.25,
    });
    lanternMats.push(beaconMat);
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(2.4, 8, 6), beaconMat);
    beacon.position.set(ps.towerX, ps.peakH * 0.42 + ps.towerH * 0.85, -14);

    g.add(mainPeak, sidePeak, tower, beacon);
    horizonGroup.add(g);
  }
  inlandVisualGroup.add(horizonGroup);

  function syncForageVisuals(collectedMap = {}) {
    for (const node of forageNodes) {
      const done = Boolean(collectedMap[node.forageId] || collectedMap[node.id]);
      node.collected = done;
      node.group.visible = !done;
    }
  }

  function update(elapsed, nightGlow = 0) {
    const glow = 0.35 + nightGlow * 1.4;
    for (let i = 0; i < lanternMats.length; i++) {
      lanternMats[i].emissiveIntensity = glow;
    }
    for (let i = 0; i < forageNodes.length; i++) {
      const n = forageNodes[i];
      if (!n.group.visible) continue;
      const pulse = 0.92 + Math.sin(elapsed * 2.6 + i * 1.9) * 0.14;
      n.halo.scale.setScalar(pulse);
      n.halo.material.opacity = 0.45 + Math.sin(elapsed * 2.6 + i * 1.9) * 0.22;
    }
  }

  return {
    root,
    forageNodes,
    syncForageVisuals,
    update,
  };
}
