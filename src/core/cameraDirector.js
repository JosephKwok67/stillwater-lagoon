import * as THREE from 'three';
import { clamp } from '../noise.js';

/**
 * Smart Camera Director: manages smooth target tracking, telephoto 2.5D diagonal diorama lens,
 * distance/pitch/yaw/fov transitions, right-drag orbit & scroll zoom controls,
 * and mode switching (boat / walking / indoor / town / fish / aquarium / dialogue).
 */
export const DEFAULT_DIORAMA_YAW_DEG = 38;
export const DEFAULT_DIORAMA_FOV = 23;

export function createCameraDirector({
  camera,
  canvas,
  playerAvatar,
  initialMode = 'boat',
  btnTown,
  pitchSlider,
  onSpeciesHighlight,
  onFishingActionDown,
  getFishingPhase,
}) {
  const camState = {
    mode: initialMode,
    watchSpeciesId: null,
    focusNpcId: null,
    target: new THREE.Vector3(-0.35, 0, 0.1),
    buildTarget: new THREE.Vector3(0, 0, 0),
    shipyardTarget: null,
    distance: initialMode === 'walking' ? 22.8 : 32.5,
    targetDistance: initialMode === 'walking' ? 22.8 : 32.5,
    pitchDeg: initialMode === 'walking' ? 48 : 50,
    targetPitchDeg: initialMode === 'walking' ? 48 : 50,
    yawDeg: DEFAULT_DIORAMA_YAW_DEG,
    targetYawDeg: DEFAULT_DIORAMA_YAW_DEG,
    fov: DEFAULT_DIORAMA_FOV,
    targetFov: DEFAULT_DIORAMA_FOV,
    dragging: false,
    lastX: 0,
    lastY: 0,
  };

  const buildPanKeys = { w: false, s: false, a: false, d: false };
  const onBuildPanKey = (down) => (e) => {
    if (e.target?.tagName === 'INPUT' || e.target?.tagName === 'TEXTAREA') return;
    if (e.code === 'KeyW' || e.code === 'ArrowUp') buildPanKeys.w = down;
    if (e.code === 'KeyS' || e.code === 'ArrowDown') buildPanKeys.s = down;
    if (e.code === 'KeyA' || e.code === 'ArrowLeft') buildPanKeys.a = down;
    if (e.code === 'KeyD' || e.code === 'ArrowRight') buildPanKeys.d = down;
  };
  if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
    window.addEventListener('keydown', onBuildPanKey(true));
    window.addEventListener('keyup', onBuildPanKey(false));
  }

  function updateImmediate() {
    if (Math.abs(camera.fov - camState.fov) > 0.01) {
      camera.fov = camState.fov;
      camera.updateProjectionMatrix();
    }
    const pitch = THREE.MathUtils.degToRad(camState.pitchDeg);
    const yaw = THREE.MathUtils.degToRad(camState.yawDeg);
    const horiz = Math.cos(pitch) * camState.distance;
    const vert = Math.sin(pitch) * camState.distance;
    const minY = camState.mode === 'dive' ? -2.6 : 1.1;
    const maxY = camState.mode === 'dive' ? -0.35 : 999.0;
    camera.position.set(
      camState.target.x + Math.sin(yaw) * horiz,
      clamp(camState.target.y + vert, minY, maxY),
      camState.target.z + Math.cos(yaw) * horiz
    );
    camera.lookAt(camState.target);
  }

  function setMode(mode, extraId = null) {
    camState.mode = mode;
    camState.watchSpeciesId = mode === 'fish' ? extraId : null;
    camState.focusNpcId = mode === 'dialogue' ? extraId : null;
    if (onSpeciesHighlight) onSpeciesHighlight(camState.watchSpeciesId);

    playerAvatar.root.visible = mode !== 'aquarium';

    const setTownLabel = (label) => {
      if (!btnTown) return;
      const lbl = btnTown.querySelector('.hud-btn-label');
      if (lbl) lbl.textContent = label;
      else btnTown.textContent = label;
    };

    if (mode === 'build') {
      camState.targetDistance = 26.0;
      camState.targetPitchDeg = 60;
      camState.targetFov = 24;
      if (extraId && typeof extraId === 'object' && Number.isFinite(extraId.x)) {
        camState.buildTarget.set(extraId.x, extraId.y ?? 0, extraId.z ?? 0);
      } else {
        camState.buildTarget.copy(camState.target);
      }
      setTownLabel('看岸边小镇');
    } else if (mode === 'shipyard') {
      camState.targetDistance = 22.0;
      camState.targetPitchDeg = 60;
      camState.targetFov = 26;
      camState.shipyardTarget =
        extraId && typeof extraId === 'object' && Number.isFinite(extraId.x)
          ? new THREE.Vector3(extraId.x, extraId.y ?? 0, extraId.z ?? 0)
          : null;
      setTownLabel('看岸边小镇');
    } else if (mode === 'town') {
      camState.targetDistance = 56.0;
      camState.targetPitchDeg = 18;
      camState.targetYawDeg = 22;
      camState.targetFov = 24;
      setTownLabel('回到主角');
    } else if (mode === 'fish') {
      camState.targetDistance = 18.8;
      camState.targetPitchDeg = 54;
      camState.targetFov = DEFAULT_DIORAMA_FOV;
      setTownLabel('回到主角');
    } else if (mode === 'dive') {
      camState.targetDistance = 8.4;
      camState.targetPitchDeg = 8;
      camState.targetFov = 46;
      setTownLabel('看岸边小镇');
    } else if (mode === 'aquarium') {
      camState.targetDistance = 2.68;
      camState.targetPitchDeg = 8;
      camState.targetYawDeg = 0;
      camState.targetFov = 35;
      setTownLabel('看岸边小镇');
    } else if (mode === 'dialogue') {
      camState.targetDistance = 14.2;
      camState.targetPitchDeg = 36;
      camState.targetFov = DEFAULT_DIORAMA_FOV;
      setTownLabel('看岸边小镇');
    } else if (mode === 'indoor') {
      camState.targetDistance = 16.4;
      camState.targetPitchDeg = 50;
      camState.targetFov = DEFAULT_DIORAMA_FOV;
      setTownLabel('看岸边小镇');
    } else if (mode === 'walking') {
      camState.targetDistance = 22.8;
      camState.targetPitchDeg = 48;
      camState.targetFov = DEFAULT_DIORAMA_FOV;
      setTownLabel('看岸边小镇');
    } else {
      camState.targetDistance = 32.5;
      camState.targetPitchDeg = 50;
      camState.targetFov = DEFAULT_DIORAMA_FOV;
      setTownLabel('看岸边小镇');
    }
    if (pitchSlider) pitchSlider.value = String(Math.round(camState.targetPitchDeg));
  }

  // Pointer orbit (Right/Middle drag, or Left drag inside photo/aquarium mode) & scroll zoom controls on canvas
  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      const minDist =
        camState.mode === 'aquarium'
          ? 1.85
          : camState.mode === 'dive'
            ? 4.2
            : camState.mode === 'indoor'
              ? 9.5
              : camState.mode === 'build' || camState.mode === 'shipyard'
                ? 10.0
                : 12.0;
      const maxDist =
        camState.mode === 'dive'
          ? 15.5
          : camState.mode === 'photo'
            ? 78.0
            : camState.mode === 'build'
              ? 64.0
              : 58.0;
      camState.targetDistance = clamp(camState.targetDistance + e.deltaY * 0.022, minDist, maxDist);
    },
    { passive: false }
  );

  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('pointerdown', (e) => {
    const phase = getFishingPhase ? getFishingPhase() : 'idle';
    if (e.button === 0 && (phase === 'bite' || phase === 'fighting')) {
      if (onFishingActionDown) onFishingActionDown();
      return;
    }
    // Left-click is dedicated to Click-to-Move / Click-to-Row in normal gameplay;
    // Right-drag / Middle-drag (and Left-drag in photo/aquarium/town mode) smoothly orbits camera!
    const allowLeftOrbit =
      camState.mode === 'photo' ||
      camState.mode === 'aquarium' ||
      camState.mode === 'town' ||
      camState.mode === 'dive';
    if (e.button === 2 || e.button === 1 || (e.button === 0 && allowLeftOrbit)) {
      camState.dragging = true;
      camState.lastX = e.clientX;
      camState.lastY = e.clientY;
    }
  });

  window.addEventListener('pointerup', () => {
    camState.dragging = false;
  });

  window.addEventListener('pointermove', (e) => {
    if (!camState.dragging) return;
    const dx = e.clientX - camState.lastX;
    const dy = e.clientY - camState.lastY;
    camState.lastX = e.clientX;
    camState.lastY = e.clientY;

    camState.targetYawDeg = clamp(camState.targetYawDeg - dx * 0.25, -180, 180);
    const minPitch = camState.mode === 'dive' ? -8 : 10;
    const maxPitch = camState.mode === 'dive' ? 22 : 76;
    camState.targetPitchDeg = clamp(camState.targetPitchDeg + dy * 0.18, minPitch, maxPitch);
    if (pitchSlider) pitchSlider.value = String(Math.round(camState.targetPitchDeg));
  });

  function update(dt, { boat, town, townNpcs, ecosystem, playerController, fishingSystem, insideBuilding, isWalking }) {
    let desiredTargetX = boat.state.pos.x + 0.8;
    let desiredTargetY = 0.0;
    let desiredTargetZ = boat.state.pos.z - 0.65;

    if (camState.mode === 'photo' && camState.photoTarget) {
      desiredTargetX = camState.photoTarget.x;
      desiredTargetY = camState.photoTarget.y;
      desiredTargetZ = camState.photoTarget.z;
    } else if (camState.mode === 'build') {
      const panForward = (buildPanKeys.w ? 1 : 0) - (buildPanKeys.s ? 1 : 0);
      const panRight = (buildPanKeys.d ? 1 : 0) - (buildPanKeys.a ? 1 : 0);
      if (panForward !== 0 || panRight !== 0) {
        const yawRad = THREE.MathUtils.degToRad(camState.yawDeg);
        const fwdX = -Math.sin(yawRad);
        const fwdZ = -Math.cos(yawRad);
        const rightX = Math.cos(yawRad);
        const rightZ = -Math.sin(yawRad);
        const panSpeed = clamp(camState.distance * 0.65, 10, 28) * dt;
        const len = Math.hypot(panForward, panRight) || 1;
        camState.buildTarget.x += ((fwdX * panForward + rightX * panRight) / len) * panSpeed;
        camState.buildTarget.z += ((fwdZ * panForward + rightZ * panRight) / len) * panSpeed;
      }
      desiredTargetX = camState.buildTarget.x;
      desiredTargetY = camState.buildTarget.y;
      desiredTargetZ = camState.buildTarget.z;
    } else if (camState.mode === 'shipyard') {
      if (camState.shipyardTarget) {
        desiredTargetX = camState.shipyardTarget.x;
        desiredTargetY = camState.shipyardTarget.y;
        desiredTargetZ = camState.shipyardTarget.z;
      } else {
        desiredTargetX = boat.state.pos.x;
        desiredTargetY = 0.25;
        desiredTargetZ = boat.state.pos.z;
      }
    } else if (camState.mode === 'dive') {
      desiredTargetX = boat.state.pos.x;
      desiredTargetY = -1.65;
      desiredTargetZ = boat.state.pos.z + 2.2;
    } else if (camState.mode === 'town') {
      desiredTargetX = town.homeViewTarget.x;
      desiredTargetY = town.homeViewTarget.y;
      desiredTargetZ = town.homeViewTarget.z;
    } else if (camState.mode === 'fish' && camState.watchSpeciesId) {
      const fishPos = ecosystem.getSpeciesFocusPosition(camState.watchSpeciesId, 0);
      if (fishPos) {
        desiredTargetX = fishPos.x;
        desiredTargetY = -0.2;
        desiredTargetZ = fishPos.z;
      }
    } else if (camState.mode === 'aquarium' && town.playerHome?.worldAnchors?.aquarium) {
      const aq = town.playerHome.worldAnchors.aquarium;
      desiredTargetX = aq.x + 0.28;
      desiredTargetY = aq.y;
      desiredTargetZ = aq.z;
    } else if (camState.mode === 'dialogue' && camState.focusNpcId) {
      const npc = townNpcs.getById(camState.focusNpcId);
      if (npc) {
        desiredTargetX = THREE.MathUtils.lerp(npc.pos.x, playerController.walkerState.pos.x, 0.35);
        desiredTargetY = npc.pos.y + 0.82;
        desiredTargetZ = THREE.MathUtils.lerp(npc.pos.z, playerController.walkerState.pos.z, 0.35);
      }
    } else if (camState.mode === 'indoor' && insideBuilding) {
      desiredTargetX = THREE.MathUtils.lerp(
        insideBuilding.interiorCenterWorld.x,
        playerController.walkerState.pos.x,
        0.38
      );
      desiredTargetY = insideBuilding.interiorCenterWorld.y + 0.25;
      desiredTargetZ = THREE.MathUtils.lerp(
        insideBuilding.interiorCenterWorld.z,
        playerController.walkerState.pos.z,
        0.38
      );
    } else if (isWalking) {
      desiredTargetX = playerController.walkerState.pos.x;
      desiredTargetY = playerController.walkerState.pos.y + 0.65;
      desiredTargetZ = playerController.walkerState.pos.z;
    }

    const fishingActive = fishingSystem.isActive();
    if (
      fishingActive &&
      camState.mode !== 'town' &&
      camState.mode !== 'fish' &&
      camState.mode !== 'aquarium' &&
      camState.mode !== 'build' &&
      camState.mode !== 'shipyard' &&
      ['charging', 'casting', 'waiting', 'bite', 'fighting'].includes(fishingSystem.state.phase)
    ) {
      const focusPt =
        fishingSystem.state.phase === 'fighting'
          ? fishingSystem.state.fightPos
          : fishingSystem.state.phase === 'charging'
            ? fishingSystem.state.targetPos
            : fishingSystem.state.bobberPos;
      desiredTargetX = THREE.MathUtils.lerp(desiredTargetX, focusPt.x, 0.36);
      desiredTargetZ = THREE.MathUtils.lerp(desiredTargetZ, focusPt.z, 0.36);
    }

    const posLerp = camState.mode === 'photo' ? clamp(dt * 11.5, 0, 1) : clamp(dt * 4.2, 0, 1);
    const orbitLerp = camState.mode === 'photo' ? clamp(dt * 12.0, 0, 1) : clamp(dt * 5.2, 0, 1);
    camState.target.x = THREE.MathUtils.lerp(camState.target.x, desiredTargetX, posLerp);
    camState.target.y = THREE.MathUtils.lerp(camState.target.y, desiredTargetY, posLerp);
    camState.target.z = THREE.MathUtils.lerp(camState.target.z, desiredTargetZ, posLerp);
    camState.distance = THREE.MathUtils.lerp(camState.distance, camState.targetDistance, orbitLerp);
    camState.pitchDeg = THREE.MathUtils.lerp(camState.pitchDeg, camState.targetPitchDeg, orbitLerp);
    camState.yawDeg = THREE.MathUtils.lerp(camState.yawDeg, camState.targetYawDeg, orbitLerp);
    camState.fov = THREE.MathUtils.lerp(camState.fov, camState.targetFov, orbitLerp);

    updateImmediate();
  }

  function getSnapshot() {
    return {
      mode: camState.mode,
      target: camState.target.clone(),
      distance: camState.targetDistance,
      pitchDeg: camState.targetPitchDeg,
      yawDeg: camState.targetYawDeg,
      fov: camState.targetFov,
    };
  }

  function enterPhotoPose(pose) {
    if (!pose) return;
    camState.mode = 'photo';
    camState.photoTarget = pose.target ? pose.target.clone() : camState.target.clone();
    if (typeof pose.distance === 'number') camState.targetDistance = pose.distance;
    if (typeof pose.pitchDeg === 'number') camState.targetPitchDeg = pose.pitchDeg;
    if (typeof pose.yawDeg === 'number') camState.targetYawDeg = pose.yawDeg;
    camState.targetFov = typeof pose.fov === 'number' ? pose.fov : 35;
    playerAvatar.root.visible = true;
  }

  function exitPhotoPose(snap) {
    camState.photoTarget = null;
    const prevMode = snap && snap.mode && snap.mode !== 'photo' ? snap.mode : 'boat';
    setMode(prevMode);
    if (snap) {
      camState.targetDistance = snap.distance;
      camState.targetPitchDeg = snap.pitchDeg;
      camState.targetYawDeg = snap.yawDeg;
      if (typeof snap.fov === 'number') camState.targetFov = snap.fov;
    }
  }

  function panBuildTarget(dx, dz) {
    camState.buildTarget.x += Number(dx) || 0;
    camState.buildTarget.z += Number(dz) || 0;
  }

  function shiftOrigin(dx, dz) {
    camState.target.x -= dx;
    camState.target.z -= dz;
    camState.buildTarget.x -= dx;
    camState.buildTarget.z -= dz;
    if (camState.shipyardTarget) {
      camState.shipyardTarget.x -= dx;
      camState.shipyardTarget.z -= dz;
    }
    if (camState.photoTarget) {
      camState.photoTarget.x -= dx;
      camState.photoTarget.z -= dz;
    }
    camera.position.x -= dx;
    camera.position.z -= dz;
  }

  return {
    state: camState,
    setMode,
    getSnapshot,
    enterPhotoPose,
    exitPhotoPose,
    panBuildTarget,
    shiftOrigin,
    updateImmediate,
    update,
  };
}
