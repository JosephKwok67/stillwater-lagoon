import * as THREE from 'three';
import { clamp } from '../noise.js';

/**
 * Cozy Mouse Click-to-Move & Click-to-Row Controller (`src/core/clickToMove.js`).
 * - Left-click (or hold & glide left-click) on ground/piers/indoor floor to walk (double-click or far click to jog!)
 * - Left-click (or hold) on lagoon water to row smoothly toward the destination
 * - Uses an O(1) analytical binary-refined raymarch against `town.getWalkableElevation(x, z)`
 *   so clicks pass cleanly beneath overhanging tree canopies & roofs with millimeter accuracy!
 * - Renders a warm animated 3D destination ripple ring on land/pier/water (auto-hides upon arrival).
 */
export function createClickToMoveController({
  scene,
  camera,
  canvas,
  town,
  boat,
  water,
  gameState,
  playerController,
  cameraDirector,
  isBlocked,
  floatingOrigin = null,
  getElevationAt = null,
  isWalkableAt = null,
  getExtraDocks = null,
  onHandToolClick = null,
  onClickMooredBoat = null,
}) {
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const waterPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const indoorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const hitTmp = new THREE.Vector3();
  const rayPtA = new THREE.Vector3();
  const rayPtB = new THREE.Vector3();

  // Animated 3D destination ripple ring (warm cream-gold on land, aqua-foam on water)
  const markerGroup = new THREE.Group();
  markerGroup.name = 'ClickMove_DestinationMarker';
  markerGroup.visible = false;

  const ringMat = new THREE.MeshBasicMaterial({
    color: 0xfff3c4,
    transparent: true,
    opacity: 0.88,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const pulseMat = new THREE.MeshBasicMaterial({
    color: 0xf7c552,
    transparent: true,
    opacity: 0.55,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const dotMat = new THREE.MeshBasicMaterial({
    color: 0xfffdf2,
    transparent: true,
    opacity: 0.92,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  const outerRing = new THREE.Mesh(new THREE.RingGeometry(0.28, 0.39, 32), ringMat);
  outerRing.rotation.x = -Math.PI / 2;
  outerRing.renderOrder = 6;

  const pulseRing = new THREE.Mesh(new THREE.RingGeometry(0.32, 0.41, 32), pulseMat);
  pulseRing.rotation.x = -Math.PI / 2;
  pulseRing.renderOrder = 6;

  const centerDot = new THREE.Mesh(new THREE.CircleGeometry(0.11, 18), dotMat);
  centerDot.rotation.x = -Math.PI / 2;
  centerDot.renderOrder = 6;

  markerGroup.add(outerRing, pulseRing, centerDot);
  scene.add(markerGroup);

  let pointerDown = false;
  let lastClickTime = 0;
  let lastDragDispatch = 0;
  let markerPulseAge = 0;
  let markerMode = 'land'; // 'land' | 'water'

  function sampleWalkableHeight(x, z) {
    if (typeof getElevationAt === 'function') {
      const h = getElevationAt(x, z);
      if (Number.isFinite(h)) return h;
    }
    return town.getWalkableElevation(x, z);
  }

  function raymarchWalkableSurface(ray, out) {
    // Fast analytical raymarch against walkable surface elevation, ignoring trees & roofs!
    const maxT = 135;
    const step = 0.72;
    let prevT = 0.5;
    ray.at(prevT, rayPtA);
    let prevDiff = rayPtA.y - sampleWalkableHeight(rayPtA.x, rayPtA.z);

    for (let t = prevT + step; t <= maxT; t += step) {
      ray.at(t, rayPtB);
      const h = sampleWalkableHeight(rayPtB.x, rayPtB.z);
      const diff = rayPtB.y - h;
      if (diff <= 0 && prevDiff > 0) {
        // 8-iteration binary refinement -> < 3mm vertical accuracy on piers, stairs & slopes
        let lo = prevT;
        let hi = t;
        for (let i = 0; i < 8; i++) {
          const mid = (lo + hi) * 0.5;
          ray.at(mid, out);
          const mh = sampleWalkableHeight(out.x, out.z);
          if (out.y - mh > 0) lo = mid;
          else hi = mid;
        }
        ray.at((lo + hi) * 0.5, out);
        out.y = sampleWalkableHeight(out.x, out.z);
        return true;
      }
      prevT = t;
      prevDiff = diff;
    }
    return false;
  }

  function showMarker(x, y, z, mode = 'land') {
    markerMode = mode;
    markerPulseAge = 0;
    markerGroup.position.set(x, y + 0.065, z);
    markerGroup.visible = true;
    if (mode === 'water') {
      ringMat.color.setHex(0xe8fffb);
      pulseMat.color.setHex(0x63e3d6);
      dotMat.color.setHex(0xffffff);
    } else {
      ringMat.color.setHex(0xfff4c8);
      pulseMat.color.setHex(0xf6be46);
      dotMat.color.setHex(0xfffdf2);
    }
  }

  function handleCanvasClickAt(clientX, clientY, isContinuousHold = false) {
    if (isBlocked && isBlocked()) return;
    const mode = cameraDirector.state.mode;
    if (
      mode === 'aquarium' ||
      mode === 'photo' ||
      mode === 'dialogue' ||
      mode === 'build' ||
      mode === 'shipyard'
    ) {
      return;
    }

    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(ndc, camera);

    const isWalking = gameState.data.playerMode === 'walking';
    // Clicking canvas while inspecting Town / Fish overview smoothly snaps back to gameplay follow mode
    if (mode === 'town' || mode === 'fish') {
      cameraDirector.setMode(
        gameState.data.insideBuildingId ? 'indoor' : isWalking ? 'walking' : 'boat'
      );
    }

    if (isWalking) {
      const insideId = gameState.data.insideBuildingId;
      let hit = false;
      if (insideId) {
        const bldg = town.enterableBuildings?.find((b) => b.id === insideId);
        const fy = bldg ? bldg.floorWorldY ?? playerController.walkerState.pos.y : playerController.walkerState.pos.y;
        indoorPlane.constant = -fy;
        hit = Boolean(raycaster.ray.intersectPlane(indoorPlane, hitTmp));
        if (hit) hitTmp.y = fy;
      } else {
        hit = raymarchWalkableSurface(raycaster.ray, hitTmp);
      }
      if (!hit) return;

      if (!insideId && boat?.state?.pos && !isContinuousHold) {
        // Direct ray proximity to moored boat hull (works on docks AND outer sandy beaches!)
        const boatCenter = rayPtA.set(boat.state.pos.x, 0.45, boat.state.pos.z);
        const rayDistToBoat = raycaster.ray.distanceToPoint(boatCenter);
        const groundDistToBoat = Math.hypot(hitTmp.x - boat.state.pos.x, hitTmp.z - boat.state.pos.z);
        if (rayDistToBoat < 2.25 || groundDistToBoat < 3.4) {
          if (typeof onClickMooredBoat === 'function' && onClickMooredBoat({ localPos: hitTmp })) {
            return;
          }
        }
      }

      // Hands-on outdoor tool action (axe / pickaxe / hoe / bucket) on discrete left-click
      if (!insideId && !isContinuousHold && typeof onHandToolClick === 'function') {
        const handled = onHandToolClick({
          localPos: hitTmp,
          ray: raycaster.ray,
        });
        if (handled) return;
      }

      // Smart convenience: clicking right onto the moored boat walks right to the dock edge beside it!
      if (!insideId && boat?.state?.pos) {
        const dBoat = Math.hypot(hitTmp.x - boat.state.pos.x, hitTmp.z - boat.state.pos.z);
        const walkableHere =
          typeof isWalkableAt === 'function'
            ? isWalkableAt(hitTmp.x, hitTmp.z)
            : town.isWalkableLand(hitTmp.x, hitTmp.z);
        if (dBoat < 3.4 && !walkableHere) {
          let bestDock = null;
          let bestD = Infinity;
          const ox = floatingOrigin?.originX || 0;
          const oz = floatingOrigin?.originZ || 0;
          if (Math.abs(ox) <= 256 && Math.abs(oz) <= 256) {
            for (const dk of town.docks || []) {
              const mx = dk.boatMoorPos.x - ox;
              const mz = dk.boatMoorPos.z - oz;
              const dd = Math.hypot(mx - boat.state.pos.x, mz - boat.state.pos.z);
              if (dd < bestD) {
                bestD = dd;
                bestDock = {
                  disembarkX: dk.disembarkPos.x - ox,
                  disembarkY: dk.disembarkPos.y,
                  disembarkZ: dk.disembarkPos.z - oz,
                };
              }
            }
          }
          for (const dk of (typeof getExtraDocks === 'function' ? getExtraDocks() : null) || []) {
            if (!dk?.boatMoorPos || !dk?.disembarkPos) continue;
            const dd = Math.hypot(dk.boatMoorPos.x - boat.state.pos.x, dk.boatMoorPos.z - boat.state.pos.z);
            if (dd < bestD) {
              bestD = dd;
              bestDock = {
                disembarkX: dk.disembarkPos.x,
                disembarkY: dk.disembarkPos.y,
                disembarkZ: dk.disembarkPos.z,
              };
            }
          }
          if (bestDock && bestD < 5.5) {
            hitTmp.set(bestDock.disembarkX, bestDock.disembarkY, bestDock.disembarkZ);
          }
        }
      }

      const now = performance.now();
      const dist = Math.hypot(
        hitTmp.x - playerController.walkerState.pos.x,
        hitTmp.z - playerController.walkerState.pos.z
      );
      const isDoubleClick = !isContinuousHold && now - lastClickTime < 340;
      if (!isContinuousHold) lastClickTime = now;
      const shouldRun = !insideId && (isDoubleClick || dist > 5.8);

      playerController.setMoveTarget(hitTmp, shouldRun);
      showMarker(hitTmp.x, hitTmp.y, hitTmp.z, 'land');
    } else {
      // Sailing mode: intersect y = 0 water plane directly across the open infinite sea!
      if (!raycaster.ray.intersectPlane(waterPlane, hitTmp)) return;
      // Guard only against extreme horizon grazing clicks relative to current boat position (no 171m world clamp!)
      const relX = hitTmp.x - boat.state.pos.x;
      const relZ = hitTmp.z - boat.state.pos.z;
      const relDist = Math.hypot(relX, relZ);
      const maxClickLeg = 420;
      if (relDist > maxClickLeg) {
        hitTmp.x = boat.state.pos.x + (relX / relDist) * maxClickLeg;
        hitTmp.z = boat.state.pos.z + (relZ / relDist) * maxClickLeg;
      }

      // Smart convenience: clicking near a wooden dock (home or outer island) gently aims for its mooring spot!
      let snappedDock = false;
      const ox = floatingOrigin?.originX || 0;
      const oz = floatingOrigin?.originZ || 0;
      if (Math.abs(ox) <= 256 && Math.abs(oz) <= 256) {
        for (const dk of town.docks || []) {
          const tx = dk.triggerPos.x - ox;
          const tz = dk.triggerPos.z - oz;
          const dd = Math.hypot(hitTmp.x - tx, hitTmp.z - tz);
          if (dd < 4.2 && dk.boatMoorPos) {
            hitTmp.set(dk.boatMoorPos.x - ox, 0, dk.boatMoorPos.z - oz);
            snappedDock = true;
            break;
          }
        }
      }
      if (!snappedDock && typeof getExtraDocks === 'function') {
        for (const dk of getExtraDocks() || []) {
          if (!dk?.triggerPos || !dk?.boatMoorPos) continue;
          const dd = Math.hypot(hitTmp.x - dk.triggerPos.x, hitTmp.z - dk.triggerPos.z);
          if (dd < 5.2) {
            hitTmp.set(dk.boatMoorPos.x, 0, dk.boatMoorPos.z);
            break;
          }
        }
      }

      boat.setSailTarget(hitTmp);
      showMarker(hitTmp.x, 0.02, hitTmp.z, 'water');
      if (!isContinuousHold && water?.addRipple) {
        water.addRipple({
          x: hitTmp.x,
          z: hitTmp.z,
          dirX: 0,
          dirZ: 1,
          mode: 1,
          radiusScale: 0.72,
          intensity: 0.75,
        });
      }
    }
  }

  canvas.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    if (isBlocked && isBlocked()) return;
    const mode = cameraDirector.state.mode;
    if (
      mode === 'aquarium' ||
      mode === 'photo' ||
      mode === 'dialogue' ||
      mode === 'build' ||
      mode === 'shipyard'
    ) {
      return;
    }
    pointerDown = true;
    lastDragDispatch = performance.now();
    handleCanvasClickAt(e.clientX, e.clientY, false);
  });

  window.addEventListener('pointermove', (e) => {
    if (!pointerDown) return;
    const now = performance.now();
    if (now - lastDragDispatch < 65) return;
    lastDragDispatch = now;
    handleCanvasClickAt(e.clientX, e.clientY, true);
  });

  window.addEventListener('pointerup', () => {
    pointerDown = false;
  });

  return {
    update(dt, elapsed) {
      const activeTarget =
        gameState.data.playerMode === 'walking'
          ? playerController.getMoveTarget?.()
          : boat.getSailTarget?.();

      if (!activeTarget) {
        if (markerGroup.visible) {
          markerPulseAge += dt;
          const fade = clamp(1 - markerPulseAge * 3.8, 0, 1);
          ringMat.opacity = 0.85 * fade;
          pulseMat.opacity = 0.55 * fade;
          dotMat.opacity = 0.9 * fade;
          if (fade <= 0.01) markerGroup.visible = false;
        }
        return;
      }

      markerGroup.visible = true;
      markerPulseAge += dt;
      const baseScale = markerMode === 'water' ? 1.45 : 0.92;
      const breath = 1.0 + Math.sin(elapsed * 5.2) * 0.08;
      outerRing.scale.setScalar(baseScale * breath);
      centerDot.scale.setScalar(baseScale * (0.95 + Math.cos(elapsed * 5.2) * 0.12));

      const pulsePhase = (markerPulseAge * 1.45) % 1;
      pulseRing.scale.setScalar(baseScale * (0.85 + pulsePhase * 1.25));
      ringMat.opacity = 0.86;
      dotMat.opacity = 0.92;
      pulseMat.opacity = (1 - pulsePhase) * 0.58;
    },
    shiftOrigin(dx, dz) {
      if (markerGroup.visible) {
        markerGroup.position.x -= dx;
        markerGroup.position.z -= dz;
      }
    },
    hide() {
      markerGroup.visible = false;
    },
  };
}
