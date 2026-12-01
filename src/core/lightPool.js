import * as THREE from 'three';

/**
 * Distance-prioritized PointLight Pool (`src/core/lightPool.js`).
 * Keeps real-time GPU PointLight shader cost flat across the entire 360m island
 * (workshops, schooners, plaza lamps, cottages) by activating only the nearest
 * `maxActive` lights to the camera with smooth intensity fading and zero per-frame GC.
 */
export function createPointLightPool(scene, { maxActive = 8 } = {}) {
  const entries = [];
  const seen = new WeakSet();
  const _camPos = new THREE.Vector3();
  const _lightPos = new THREE.Vector3();

  let limit = maxActive;
  let scanTimer = 0;
  let sortTimer = 0;

  function scanScene() {
    scene.traverse((obj) => {
      if (!obj || !obj.isPointLight || seen.has(obj)) return;
      if (obj.userData?.poolExempt) return;
      seen.add(obj);
      entries.push({
        light: obj,
        active: true,
        blend: 1,
        distSq: 0,
        lastApplied: -1,
      });
    });
  }

  function setMaxActive(n) {
    limit = Math.max(0, Math.floor(n));
    sortTimer = 1; // re-evaluate immediately
  }

  function update(dt, camera) {
    if (!camera) return;
    const clampedDt = Math.min(dt || 0.016, 0.05);
    scanTimer += clampedDt;
    sortTimer += clampedDt;

    if (entries.length === 0 || scanTimer >= 2.0) {
      scanTimer = 0;
      scanScene();
    }

    camera.getWorldPosition(_camPos);

    // Every 250ms, pick the closest `limit` enabled lights (skipping lights whose parent is hidden)
    if (sortTimer >= 0.25) {
      sortTimer = 0;
      for (let i = 0; i < entries.length; i++) {
        const rec = entries[i];
        const l = rec.light;
        // Check ancestor visibility cheaply
        let p = l.parent;
        let vis = true;
        while (p) {
          if (!p.visible) {
            vis = false;
            break;
          }
          p = p.parent;
        }
        if (!vis) {
          rec.distSq = 1e12;
          continue;
        }
        l.getWorldPosition(_lightPos);
        rec.distSq = _camPos.distanceToSquared(_lightPos);
      }

      entries.sort((a, b) => a.distSq - b.distSq);
      for (let i = 0; i < entries.length; i++) {
        entries[i].active = i < limit && entries[i].distSq < 1e11;
      }
    }

    const ramp = 1 - Math.exp(-clampedDt * 7.5);
    for (let i = 0; i < entries.length; i++) {
      const rec = entries[i];
      const l = rec.light;
      // Preserve live intensity set by atmosphere/nightGlow directors on active lights
      if (rec.active) {
        if (l.userData.poolBaseIntensity !== undefined && !l.visible) {
          l.intensity = l.userData.poolBaseIntensity;
        }
        l.visible = true;
        rec.blend += (1 - rec.blend) * ramp;
        if (rec.blend > 0.98) {
          rec.blend = 1;
          l.userData.poolBaseIntensity = l.intensity;
        }
      } else {
        if (l.visible && l.intensity > 0.02 && rec.blend > 0.95) {
          l.userData.poolBaseIntensity = l.intensity;
        }
        rec.blend += (0 - rec.blend) * ramp;
        const base = l.userData.poolBaseIntensity ?? l.intensity;
        const nextInt = base * rec.blend;
        if (nextInt <= 0.015) {
          l.visible = false;
          l.intensity = 0;
        } else {
          l.intensity = nextInt;
        }
      }
    }
  }

  return {
    scanScene,
    setMaxActive,
    update,
    getStats() {
      let activeCount = 0;
      for (let i = 0; i < entries.length; i++) {
        if (entries[i].active && entries[i].light.visible) activeCount++;
      }
      return { total: entries.length, active: activeCount, limit };
    },
  };
}
