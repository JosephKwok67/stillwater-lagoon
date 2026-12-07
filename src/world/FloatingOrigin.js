/**
 * Double-Precision Floating Origin Manager for YOIsland (YourOwnIsland) v4.0-alpha.
 *
 * Prevents GPU Float32 vertex jitter when sailing thousands of meters from Stillwater Bay.
 * - Tracks double-precision world offset `(originX, originZ)`.
 * - Automatically rebases registered Three.js roots and listeners whenever player distance
 *   from the current local origin exceeds `threshold` (default 512m).
 * - Snaps rebase offsets to integer multiples of `CHUNK_SIZE = 128` by default so repeated
 *   rebases accumulate zero floating-point drift over arbitrary distances.
 *
 * Pure ESM JS (zero DOM / zero Three.js import required — operates on any Object3D with `.position`).
 */

import { CHUNK_SIZE, HALF_CHUNK_SIZE, chunkKey } from './worldSeed.js';

export { CHUNK_SIZE, HALF_CHUNK_SIZE };
export const DEFAULT_REBASE_THRESHOLD = 512;

/**
 * Converts world coordinates `(wx, wz)` into centered chunk coordinates `(cx, cz)`
 * and chunk-center-relative local coordinates `(localX, localZ) in [-64, +64)`.
 */
export function worldToChunk(wx, wz) {
  const cx = Math.floor((wx + HALF_CHUNK_SIZE) / CHUNK_SIZE);
  const cz = Math.floor((wz + HALF_CHUNK_SIZE) / CHUNK_SIZE);
  const centerX = cx * CHUNK_SIZE;
  const centerZ = cz * CHUNK_SIZE;
  return {
    cx,
    cz,
    localX: wx - centerX,
    localZ: wz - centerZ,
    chunkKey: chunkKey(cx, cz),
  };
}

/**
 * Returns the double-precision world center `(x, z)` of chunk `(cx, cz)`.
 */
export function chunkToWorldCenter(cx, cz) {
  return {
    x: (cx | 0) * CHUNK_SIZE,
    z: (cz | 0) * CHUNK_SIZE,
  };
}

/**
 * Returns the world-space AABB bounds `[minX, maxX) x [minZ, maxZ)` of chunk `(cx, cz)`.
 */
export function chunkToWorldBounds(cx, cz) {
  const centerX = (cx | 0) * CHUNK_SIZE;
  const centerZ = (cz | 0) * CHUNK_SIZE;
  return {
    minX: centerX - HALF_CHUNK_SIZE,
    maxX: centerX + HALF_CHUNK_SIZE,
    minZ: centerZ - HALF_CHUNK_SIZE,
    maxZ: centerZ + HALF_CHUNK_SIZE,
  };
}

export class FloatingOrigin {
  /**
   * @param {object} [options]
   * @param {number} [options.threshold=512] Distance from local origin (meters) before rebasing
   * @param {boolean} [options.snapToChunk=true] Snap origin to integer multiples of CHUNK_SIZE (128m)
   * @param {number} [options.initialOriginX=0]
   * @param {number} [options.initialOriginZ=0]
   */
  constructor({
    threshold = DEFAULT_REBASE_THRESHOLD,
    snapToChunk = true,
    initialOriginX = 0,
    initialOriginZ = 0,
  } = {}) {
    this.threshold = Number.isFinite(threshold) && threshold > 0 ? threshold : DEFAULT_REBASE_THRESHOLD;
    this.snapToChunk = Boolean(snapToChunk);
    this.originX = Number(initialOriginX) || 0;
    this.originZ = Number(initialOriginZ) || 0;
    this.rebaseCount = 0;

    /** @type {Set<{ position: { x: number, y: number, z: number } }>} */
    this._roots = new Set();
    /** @type {Set<Function>} */
    this._listeners = new Set();
  }

  /**
   * Registers a Three.js scene root / Group / Mesh whose `.position.x/.z` should shift
   * automatically by `(-dx, -dz)` on every floating-origin rebase.
   *
   * @param {{ position: { x: number, y: number, z: number } }} root
   * @param {{ syncExistingOffset?: boolean }} [options]
   */
  addRoot(root, { syncExistingOffset = false } = {}) {
    if (!root || !root.position) return this;
    this._roots.add(root);
    if (syncExistingOffset && (this.originX !== 0 || this.originZ !== 0)) {
      root.position.x -= this.originX;
      root.position.z -= this.originZ;
    }
    return this;
  }

  removeRoot(root) {
    this._roots.delete(root);
    return this;
  }

  /**
   * Subscribes to rebase events. Returns an unsubscribe function.
   * Listener receives `{ dx, dz, originX, originZ, prevOriginX, prevOriginZ, rebaseCount }`.
   */
  onRebase(listener) {
    if (typeof listener !== 'function') return () => {};
    this._listeners.add(listener);
    return () => this._listeners.delete(listener);
  }

  /**
   * Converts double-precision world coordinates `(wx, wz)` to local scene coordinates `(x, z)`.
   */
  toLocal(wx, wz, out = null) {
    const x = wx - this.originX;
    const z = wz - this.originZ;
    if (out) {
      out.x = x;
      out.z = z;
      return out;
    }
    return { x, z };
  }

  /**
   * Converts local scene coordinates `(lx, lz)` back to double-precision world coordinates `(x, z)`.
   */
  toWorld(lx, lz, out = null) {
    const x = lx + this.originX;
    const z = lz + this.originZ;
    if (out) {
      out.x = x;
      out.z = z;
      return out;
    }
    return { x, z };
  }

  /**
   * Maps world coordinates `(wx, wz)` to chunk coordinates `(cx, cz)` + local offset.
   */
  worldToChunk(wx, wz) {
    return worldToChunk(wx, wz);
  }

  /**
   * Checks whether player at world `(wx, wz)` exceeds the rebase threshold from `(originX, originZ)`.
   * If so, shifts `(originX, originZ)`, updates all registered roots, and notifies listeners.
   */
  update(wx, wz) {
    const lx = wx - this.originX;
    const lz = wz - this.originZ;
    const dist = Math.hypot(lx, lz);
    if (dist <= this.threshold) {
      return {
        rebased: false,
        dx: 0,
        dz: 0,
        originX: this.originX,
        originZ: this.originZ,
        rebaseCount: this.rebaseCount,
      };
    }

    let nextOriginX;
    let nextOriginZ;
    if (this.snapToChunk) {
      nextOriginX = Math.round(wx / CHUNK_SIZE) * CHUNK_SIZE;
      nextOriginZ = Math.round(wz / CHUNK_SIZE) * CHUNK_SIZE;
      // Guard: if a caller configured a tiny threshold (< ~91m), fall back to integer snap
      if (Math.hypot(wx - nextOriginX, wz - nextOriginZ) > this.threshold * 0.5) {
        nextOriginX = Math.round(wx);
        nextOriginZ = Math.round(wz);
      }
    } else {
      nextOriginX = Math.round(wx);
      nextOriginZ = Math.round(wz);
    }

    return this.rebaseTo(nextOriginX, nextOriginZ);
  }

  /**
   * Convenience variant when the caller tracks the player in local render space `(lx, lz)`.
   */
  updateFromLocal(lx, lz) {
    return this.update(lx + this.originX, lz + this.originZ);
  }

  /**
   * Explicit rebase to a specific world origin `(nextOriginX, nextOriginZ)`.
   */
  rebaseTo(nextOriginX, nextOriginZ) {
    const prevOriginX = this.originX;
    const prevOriginZ = this.originZ;
    const dx = nextOriginX - prevOriginX;
    const dz = nextOriginZ - prevOriginZ;

    if (dx === 0 && dz === 0) {
      return {
        rebased: false,
        dx: 0,
        dz: 0,
        originX: this.originX,
        originZ: this.originZ,
        rebaseCount: this.rebaseCount,
      };
    }

    this.originX = nextOriginX;
    this.originZ = nextOriginZ;
    this.rebaseCount += 1;

    for (const root of this._roots) {
      root.position.x -= dx;
      root.position.z -= dz;
    }

    const evt = {
      rebased: true,
      dx,
      dz,
      originX: this.originX,
      originZ: this.originZ,
      prevOriginX,
      prevOriginZ,
      rebaseCount: this.rebaseCount,
    };

    for (const listener of this._listeners) {
      listener(evt);
    }

    return evt;
  }

  /**
   * Returns current double-precision origin snapshot.
   */
  getOffset() {
    return {
      originX: this.originX,
      originZ: this.originZ,
      rebaseCount: this.rebaseCount,
      threshold: this.threshold,
    };
  }

  /**
   * Resets origin back to `(0, 0)`, restoring all registered roots back by `(+originX, +originZ)`.
   */
  reset() {
    const evt = this.rebaseTo(0, 0);
    this.rebaseCount = 0;
    return evt;
  }
}

export default FloatingOrigin;
