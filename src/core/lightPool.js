import * as THREE from 'three';

/**
 * Zero-Recompile Fixed-Slot PointLight Pool (`src/core/lightPool.js`).
 *
 * CRITICAL WEBGL PERFORMANCE RULE:
 * Toggling `PointLight.visible` at runtime changes Three.js's `#define NUM_POINT_LIGHTS`
 * and forces synchronous shader recompilation across EVERY `MeshStandardMaterial` in the
 * scene (200–800ms freeze on camera move / building entry / island approach!).
 *
 * Instead, this pool owns a FIXED array of `poolSize` (default 8) always-visible
 * `THREE.PointLight` slots (`visible = true` forever -> `NUM_POINT_LIGHTS` NEVER changes).
 * Source lights in props/buildings/boats have `visible = false` permanently once scanned,
 * while their owners keep animating `.intensity` naturally; every 200ms we copy the nearest
 * active source lights into our 8 static pool slots with smooth intensity fading and zero GC!
 */
export function createPointLightPool(scene, { maxActive = 8, poolSize = 8 } = {}) {
  const fixedPoolSize = Math.max(4, Math.min(12, Math.floor(poolSize || 8)));
  const poolLights = [];
  for (let i = 0; i < fixedPoolSize; i++) {
    const pl = new THREE.PointLight(0xffcb78, 0, 10, 2.0);
    pl.name = `PointLightPool_Slot_${i}`;
    pl.visible = true; // NEVER toggled -> zero runtime shader recompiles!
    pl.castShadow = false;
    pl.userData.poolExempt = true;
    pl.userData.isPoolSlot = true;
    pl.position.set(0, -9999, 0);
    scene.add(pl);
    poolLights.push({
      light: pl,
      assignedSource: null,
      targetIntensity: 0,
    });
  }

  const sources = [];
  const seen = new WeakSet();
  const _camPos = new THREE.Vector3();
  const _lightPos = new THREE.Vector3();

  let limit = Math.min(fixedPoolSize, Math.max(0, Math.floor(maxActive)));
  let sortTimer = 1; // evaluate immediately on first frame
  let scannedOnce = false;

  function scanScene() {
    scannedOnce = true;
    scene.traverse((obj) => {
      if (!obj || !obj.isPointLight || seen.has(obj)) return;
      if (obj.userData?.poolExempt || obj.userData?.isPoolSlot) return;
      seen.add(obj);
      // Absorb source light into fixed pool: keep its `.intensity` readable by owners
      // while permanently disabling its own shader slot (`visible = false`)!
      obj.visible = false;
      sources.push({
        light: obj,
        distSq: 1e12,
        worldPos: new THREE.Vector3(),
      });
    });
    sortTimer = 1;
  }

  function setMaxActive(n) {
    limit = Math.min(fixedPoolSize, Math.max(0, Math.floor(n)));
    sortTimer = 1;
  }

  function isAncestorChainVisible(light) {
    let p = light.parent;
    while (p) {
      if (!p.visible) return false;
      p = p.parent;
    }
    return true;
  }

  function update(dt, camera) {
    if (!camera) return;
    if (!scannedOnce) scanScene();

    const clampedDt = Math.min(dt || 0.016, 0.05);
    sortTimer += clampedDt;

    if (sortTimer >= 0.2) {
      sortTimer = 0;
      camera.getWorldPosition(_camPos);

      for (let i = 0; i < sources.length; i++) {
        const rec = sources[i];
        const l = rec.light;
        if (l.intensity <= 0.02 || !isAncestorChainVisible(l)) {
          rec.distSq = 1e12;
          continue;
        }
        l.getWorldPosition(_lightPos);
        rec.worldPos.copy(_lightPos);
        rec.distSq = _camPos.distanceToSquared(_lightPos);
      }

      sources.sort((a, b) => a.distSq - b.distSq);

      for (let slotIdx = 0; slotIdx < fixedPoolSize; slotIdx++) {
        const slot = poolLights[slotIdx];
        const src = slotIdx < limit ? sources[slotIdx] : null;
        if (src && src.distSq < 1e11) {
          slot.assignedSource = src;
          slot.light.position.copy(src.worldPos);
          slot.light.color.copy(src.light.color);
          slot.light.distance = src.light.distance || 8;
          slot.light.decay = src.light.decay ?? 2.0;
          slot.targetIntensity = src.light.intensity;
        } else {
          slot.assignedSource = null;
          slot.targetIntensity = 0;
        }
      }
    } else {
      // Keep moving lights (e.g. boat bow lantern) smoothly tracked at 60fps without re-sorting!
      for (let slotIdx = 0; slotIdx < fixedPoolSize; slotIdx++) {
        const slot = poolLights[slotIdx];
        const src = slot.assignedSource;
        if (src) {
          src.light.getWorldPosition(_lightPos);
          slot.light.position.copy(_lightPos);
          slot.targetIntensity = src.light.intensity;
        }
      }
    }

    const ramp = 1 - Math.exp(-clampedDt * 9.0);
    for (let i = 0; i < fixedPoolSize; i++) {
      const slot = poolLights[i];
      slot.light.intensity += (slot.targetIntensity - slot.light.intensity) * ramp;
      if (slot.targetIntensity === 0 && slot.light.intensity < 0.01) {
        slot.light.intensity = 0;
      }
    }
  }

  return {
    scanScene,
    setMaxActive,
    update,
    getStats() {
      let activeCount = 0;
      for (let i = 0; i < fixedPoolSize; i++) {
        if (poolLights[i].light.intensity > 0.02) activeCount++;
      }
      return { total: sources.length, active: activeCount, limit, fixedPoolSize };
    },
  };
}
