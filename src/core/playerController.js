import * as THREE from 'three';
import { clamp } from '../noise.js';
import { getDailyCookingBuff } from './gameState.js';

/**
 * Unified Player Land Movement & Seamless Boat Boarding/Disembarking Controller.
 * (Casting & reeling live cleanly in `fishingSystem.js`.)
 */
export function createPlayerController({
  scene,
  playerAvatar,
  boat,
  town,
  companion,
  gameState,
  eventBus,
  floatingOrigin = null,
  isWorldWalkable = null,
  getWorldWalkElevation = null,
}) {
  const walkerState = {
    pos: new THREE.Vector3(3.6, 0.5, -13.5),
    yaw: Math.PI,
    speed: 0,
    running: false,
    isMoving: false,
  };

  const transition = {
    active: false,
    toMode: 'walking',
    elapsed: 0,
    duration: 0.42,
    startPos: new THREE.Vector3(),
    endPos: new THREE.Vector3(),
    startYaw: 0,
    endYaw: 0,
  };

  const keys = { w: false, s: false, a: false, d: false, shift: false };
  const virtualInput = { x: 0, z: 0, run: false };
  const clickMove = {
    active: false,
    target: new THREE.Vector3(),
    run: false,
    stuckTime: 0,
    lastDist: Infinity,
  };

  function clearMoveTarget() {
    clickMove.active = false;
    clickMove.run = false;
    clickMove.stuckTime = 0;
    clickMove.lastDist = Infinity;
  }

  function setMoveTarget(worldPos, run = false) {
    if (!worldPos) return;
    clickMove.target.set(worldPos.x, worldPos.y || 0, worldPos.z);
    clickMove.active = true;
    clickMove.run = Boolean(run);
    clickMove.stuckTime = 0;
    clickMove.lastDist = Math.hypot(
      clickMove.target.x - walkerState.pos.x,
      clickMove.target.z - walkerState.pos.z
    );
  }

  const onKey = (down) => (e) => {
    const tag = e.target?.tagName;
    if (down && (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || e.target?.isContentEditable)) {
      return;
    }
    const c = e.code;
    if (c === 'KeyW' || c === 'ArrowUp') {
      keys.w = down;
      if (down) clearMoveTarget();
    }
    if (c === 'KeyS' || c === 'ArrowDown') {
      keys.s = down;
      if (down) clearMoveTarget();
    }
    if (c === 'KeyA' || c === 'ArrowLeft') {
      keys.a = down;
      if (down) clearMoveTarget();
    }
    if (c === 'KeyD' || c === 'ArrowRight') {
      keys.d = down;
      if (down) clearMoveTarget();
    }
    if (c === 'ShiftLeft' || c === 'ShiftRight') keys.shift = down;
  };
  window.addEventListener('keydown', onKey(true));
  window.addEventListener('keyup', onKey(false));

  function clearKeys() {
    keys.w = keys.s = keys.a = keys.d = keys.shift = false;
    virtualInput.x = 0;
    virtualInput.z = 0;
    clearMoveTarget();
    boat.clearKeys();
  }

  function setVirtualInput(x = 0, z = 0, run = false) {
    virtualInput.x = clamp(x, -1, 1);
    virtualInput.z = clamp(z, -1, 1);
    virtualInput.run = Boolean(run);
    if (Math.hypot(virtualInput.x, virtualInput.z) > 0.05) clearMoveTarget();
  }

  function checkWalkableLocal(lx, lz) {
    if (typeof isWorldWalkable === 'function') {
      return Boolean(isWorldWalkable(lx, lz));
    }
    return town.isWalkableLand(lx, lz);
  }

  function sampleWalkYLocal(lx, lz) {
    if (typeof getWorldWalkElevation === 'function') {
      const h = getWorldWalkElevation(lx, lz);
      if (Number.isFinite(h)) return h;
    }
    return town.getWalkableElevation(lx, lz);
  }

  function isInCoreTown(lx, lz) {
    const wx = lx + (floatingOrigin?.originX || 0);
    const wz = lz + (floatingOrigin?.originZ || 0);
    return Math.abs(wx) <= 192 && Math.abs(wz) <= 192;
  }

  function shiftOrigin(dx, dz) {
    walkerState.pos.x -= dx;
    walkerState.pos.z -= dz;
    if (clickMove.active) {
      clickMove.target.x -= dx;
      clickMove.target.z -= dz;
    }
    if (transition.active) {
      transition.startPos.x -= dx;
      transition.startPos.z -= dz;
      transition.endPos.x -= dx;
      transition.endPos.z -= dz;
    }
    if (gameState.data.playerMode === 'walking' || transition.active) {
      playerAvatar.root.position.x -= dx;
      playerAvatar.root.position.z -= dz;
    }
  }

  function disembarkAtDock(dock, { toastText = null } = {}) {
    if (transition.active) return;
    clearMoveTarget();

    const worldPos = new THREE.Vector3();
    playerAvatar.root.getWorldPosition(worldPos);
    const startYaw = boat.state.yaw + Math.PI / 2;

    // Home docks store Stillwater-origin coords; outer/world docks pass already-local coords (`isLocal = true`)
    const ox = dock.isLocal ? 0 : (floatingOrigin?.originX || 0);
    const oz = dock.isLocal ? 0 : (floatingOrigin?.originZ || 0);
    const moorLocal = new THREE.Vector3(dock.boatMoorPos.x - ox, 0, dock.boatMoorPos.z - oz);
    const disembarkLocal = new THREE.Vector3(
      dock.disembarkPos.x - ox,
      dock.disembarkPos.y,
      dock.disembarkPos.z - oz
    );

    scene.add(playerAvatar.root);
    playerAvatar.root.position.copy(worldPos);
    playerAvatar.root.rotation.set(0, startYaw, 0);

    boat.setOccupied(false);
    boat.moorAt(moorLocal, dock.boatMoorYaw);
    gameState.data.mooredDockId = dock.id;

    const inlandDx = disembarkLocal.x - moorLocal.x;
    const inlandDz = disembarkLocal.z - moorLocal.z;
    const inlandYaw =
      Math.hypot(inlandDx, inlandDz) > 0.15 ? Math.atan2(inlandDx, inlandDz) : Math.PI;

    transition.active = true;
    transition.toMode = 'walking';
    transition.elapsed = 0;
    transition.duration = 0.42;
    transition.startPos.copy(worldPos);
    transition.endPos.copy(disembarkLocal);
    transition.startYaw = startYaw;
    transition.endYaw = inlandYaw;

    walkerState.pos.copy(disembarkLocal);
    walkerState.yaw = inlandYaw;
    gameState.setPlayerMode('walking');

    if (companion) {
      companion.teleportNear(disembarkLocal.x + 0.55, disembarkLocal.y, disembarkLocal.z + 0.35, true);
    }

    eventBus.emit('ui:toast', {
      text:
        toastText ||
        (dock.isOuterIsland
          ? `🏝️ 已登岛「${dock.nameZh}」！按 1 斧头 / 2 镐头点击树木矿脉采集，回到船边按 E 登船返航。`
          : `已停靠「${dock.nameZh}」，左键点击地面漫步小镇 · 右键拖动旋转视角 · 靠近房门按 E 推门进屋`),
      portrait: 'dog',
      mood: 'happy',
    });
  }

  function boardBoat() {
    if (transition.active) return;
    clearMoveTarget();

    const targetPos = new THREE.Vector3();
    boat.seatMount.getWorldPosition(targetPos);

    transition.active = true;
    transition.toMode = 'sailing';
    transition.elapsed = 0;
    transition.duration = 0.4;
    transition.startPos.copy(walkerState.pos);
    transition.endPos.copy(targetPos);
    transition.startYaw = walkerState.yaw;
    transition.endYaw = boat.state.yaw + Math.PI / 2;

    gameState.setInsideBuilding(null);
    gameState.setPlayerMode('sailing');
    eventBus.emit('ui:toast', {
      text: '已登船出海！左键点击水面划船 · 按住 Space 蓄力抛竿钓鱼 · 靠码头按 E 上岸',
      portrait: 'player',
      mood: 'happy',
    });
  }

  function warpToHomeDock() {
    transition.active = false;
    clearMoveTarget();
    const homeDock = town.docks[0];
    boat.state.pos.copy(homeDock.boatMoorPos);
    boat.state.yaw = homeDock.boatMoorYaw;
    boat.state.speed = 0;
    boat.state.angVel = 0;

    if (gameState.data.playerMode === 'walking') {
      walkerState.pos.copy(homeDock.disembarkPos);
      walkerState.yaw = Math.PI;
      playerAvatar.root.position.copy(walkerState.pos);
      playerAvatar.root.rotation.set(0, walkerState.yaw, 0);
      gameState.setInsideBuilding(null);
      if (companion) {
        companion.teleportNear(homeDock.disembarkPos.x + 0.5, homeDock.disembarkPos.y, homeDock.disembarkPos.z + 0.3, true);
      }
    } else {
      boat.setOccupied(true);
      boat.seatMount.add(playerAvatar.root);
      playerAvatar.root.position.set(0, 0, 0);
      playerAvatar.root.rotation.set(0, 0, 0);
    }

    eventBus.emit('ui:toast', { text: '已回到自家小屋码头', portrait: 'player', mood: 'neutral' });
  }

  function teleportWalkerTo(x, z, yaw = Math.PI) {
    transition.active = false;
    clearMoveTarget();
    const y = town.getWalkableElevation(x, z);
    if (gameState.data.playerMode !== 'walking') {
      const homeDock = town.docks[0];
      boat.setOccupied(false);
      boat.moorAt(homeDock.boatMoorPos, homeDock.boatMoorYaw);
      scene.add(playerAvatar.root);
      gameState.setPlayerMode('walking');
    }
    gameState.setInsideBuilding(null);
    walkerState.pos.set(x, y, z);
    walkerState.yaw = yaw;
    walkerState.speed = 0;
    playerAvatar.root.position.set(x, y, z);
    playerAvatar.root.rotation.set(0, yaw, 0);
    if (companion) {
      companion.teleportNear(x + 0.75, y, z + 0.55, true);
    }
  }

  function teleportBoatTo(x, z, yaw = 0.42) {
    transition.active = false;
    clearMoveTarget();
    boat.clearSailTarget?.();
    boat.state.pos.set(x, 0, z);
    boat.state.yaw = yaw;
    boat.state.speed = 0;
    boat.state.angVel = 0;
    gameState.setInsideBuilding(null);
    if (gameState.data.playerMode !== 'sailing') {
      gameState.setPlayerMode('sailing');
    }
    boat.setOccupied(true);
    boat.seatMount.add(playerAvatar.root);
    playerAvatar.root.position.set(0, 0, 0);
    playerAvatar.root.rotation.set(0, 0, 0);
  }

  function getActorWorldPos(out = new THREE.Vector3()) {
    if (gameState.data.playerMode === 'walking' || transition.active) {
      return out.copy(playerAvatar.root.position);
    }
    return out.copy(boat.state.pos);
  }

  return {
    walkerState,
    isTransitioning: () => transition.active,
    disembarkAtDock,
    shiftOrigin,
    boardBoat,
    warpToHomeDock,
    teleportWalkerTo,
    teleportBoatTo,
    clearKeys,
    setVirtualInput,
    setMoveTarget,
    clearMoveTarget,
    getMoveTarget: () => (clickMove.active ? clickMove.target : null),
    getActorWorldPos,

    update(dt, elapsedTime, cameraYawDeg, inputLocked = false, fishingActive = false, extraColliders = null) {
      const clampedDt = Math.min(dt, 0.05);

      if (transition.active) {
        transition.elapsed += clampedDt;
        const t = clamp(transition.elapsed / transition.duration, 0, 1);
        const ease = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
        const arcY = Math.sin(t * Math.PI) * 0.55;

        playerAvatar.root.position.set(
          THREE.MathUtils.lerp(transition.startPos.x, transition.endPos.x, ease),
          THREE.MathUtils.lerp(transition.startPos.y, transition.endPos.y, ease) + arcY,
          THREE.MathUtils.lerp(transition.startPos.z, transition.endPos.z, ease)
        );

        let diff = transition.endYaw - transition.startYaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        playerAvatar.root.rotation.y = transition.startYaw + diff * ease;

        playerAvatar.updateAnimation('Board_Boat', clampedDt, elapsedTime, { progress: t });

        if (t >= 1) {
          transition.active = false;
          if (transition.toMode === 'sailing') {
            boat.seatMount.add(playerAvatar.root);
            playerAvatar.root.position.set(0, 0, 0);
            playerAvatar.root.rotation.set(0, 0, 0);
            boat.setOccupied(true);
          } else {
            walkerState.pos.copy(transition.endPos);
            playerAvatar.root.position.copy(walkerState.pos);
            playerAvatar.root.rotation.set(0, walkerState.yaw, 0);
          }
        }
        return;
      }

      if (gameState.data.playerMode !== 'walking') return;

      let moveX = 0;
      let moveZ = 0;
      let usingClickMove = false;
      let clickDist = 0;
      if (!inputLocked && !fishingActive) {
        const inX = (keys.d ? 1 : 0) - (keys.a ? 1 : 0) + virtualInput.x;
        const inZ = (keys.s ? 1 : 0) - (keys.w ? 1 : 0) + virtualInput.z;
        const len = Math.hypot(inX, inZ);
        if (len > 0.05) {
          clearMoveTarget();
          const mag = Math.min(1, len);
          const nx = (inX / len) * mag;
          const nz = (inZ / len) * mag;
          const yawRad = THREE.MathUtils.degToRad(cameraYawDeg);
          const cosY = Math.cos(yawRad);
          const sinY = Math.sin(yawRad);
          moveX = nx * cosY + nz * sinY;
          moveZ = -nx * sinY + nz * cosY;
        } else if (clickMove.active) {
          const dx = clickMove.target.x - walkerState.pos.x;
          const dz = clickMove.target.z - walkerState.pos.z;
          clickDist = Math.hypot(dx, dz);
          if (clickDist <= 0.34) {
            clearMoveTarget();
          } else {
            moveX = dx / clickDist;
            moveZ = dz / clickDist;
            usingClickMove = true;
          }
        }
      } else if (clickMove.active) {
        clearMoveTarget();
      }

      const moving = Math.hypot(moveX, moveZ) > 0.05;
      walkerState.isMoving = moving;
      const wantClickRun = usingClickMove && clickMove.run && clickDist > 1.35;
      walkerState.running = moving && (keys.shift || virtualInput.run || wantClickRun) && !gameState.data.insideBuildingId;
      const maxSpeed = walkerState.running ? 4.35 : gameState.data.insideBuildingId ? 2.15 : 2.85;
      const walkBoost = gameState.data.insideBuildingId ? 0 : getDailyCookingBuff(gameState.data, 'walk');
      const arriveEase = usingClickMove && clickDist < 1.1 ? clamp(clickDist / 1.1, 0.42, 1.0) : 1.0;
      const targetSpeed = moving ? maxSpeed * (1 + walkBoost) * arriveEase : 0;
      walkerState.speed = THREE.MathUtils.lerp(walkerState.speed, targetSpeed, clamp(clampedDt * 12, 0, 1));

      if (moving) {
        const desiredYaw = Math.atan2(moveX, moveZ);
        let diff = desiredYaw - walkerState.yaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        walkerState.yaw += diff * clamp(clampedDt * 13.0, 0, 1);

        const step = walkerState.speed * clampedDt;
        const tryX = walkerState.pos.x + moveX * step;
        const tryZ = walkerState.pos.z + moveZ * step;

        if (checkWalkableLocal(tryX, tryZ)) {
          walkerState.pos.x = tryX;
          walkerState.pos.z = tryZ;
        } else if (checkWalkableLocal(tryX, walkerState.pos.z)) {
          walkerState.pos.x = tryX;
        } else if (checkWalkableLocal(walkerState.pos.x, tryZ)) {
          walkerState.pos.z = tryZ;
        }

        if (isInCoreTown(walkerState.pos.x, walkerState.pos.z)) {
          const ox = floatingOrigin?.originX || 0;
          const oz = floatingOrigin?.originZ || 0;
          if (ox === 0 && oz === 0) {
            town.resolveLandCollisions(walkerState.pos, 0.27, extraColliders);
          } else {
            walkerState.pos.x += ox;
            walkerState.pos.z += oz;
            town.resolveLandCollisions(walkerState.pos, 0.27, extraColliders);
            walkerState.pos.x -= ox;
            walkerState.pos.z -= oz;
          }
        }

        if (usingClickMove) {
          const newDist = Math.hypot(
            clickMove.target.x - walkerState.pos.x,
            clickMove.target.z - walkerState.pos.z
          );
          if (newDist <= 0.36) {
            clearMoveTarget();
          } else if (clickMove.lastDist - newDist < 0.012) {
            clickMove.stuckTime += clampedDt;
            if (clickMove.stuckTime > 0.95) clearMoveTarget();
          } else {
            clickMove.stuckTime = 0;
            clickMove.lastDist = newDist;
          }
        }
      }

      const targetY = sampleWalkYLocal(walkerState.pos.x, walkerState.pos.z);
      walkerState.pos.y = THREE.MathUtils.lerp(walkerState.pos.y, targetY, clamp(clampedDt * 16, 0, 1));

      playerAvatar.root.position.copy(walkerState.pos);
      playerAvatar.root.rotation.set(0, walkerState.yaw, 0);

      if (!fishingActive) {
        const act = moving ? (walkerState.running ? 'Run' : 'Walk') : 'Idle';
        playerAvatar.updateAnimation(act, clampedDt, elapsedTime, { speed: walkerState.speed });
      }
    },
  };
}
