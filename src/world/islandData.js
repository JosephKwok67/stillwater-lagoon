import * as THREE from 'three';
import { clamp, smoothstep } from '../noise.js';

/**
 * Full 360m × 360m Stillwater Isle v2.0 Data Loader & O(1) Bilinear Sampler.
 * Loads raw 16-bit heightmap (`island_heightmap_512.bin`, 0.412mm precision),
 * raw un-premultiplied linear RGBA splatmap (`island_splatmap_512.bin`),
 * and `island_lots_v2.json` cleanly once at boot!
 */

const DEFAULT_BOUNDS = {
  minX: -180,
  maxX: 180,
  minZ: -180,
  maxZ: 180,
  minY: -5,
  maxY: 22,
};

let loaded = false;
let sampleCount = 512;
let bounds = { ...DEFAULT_BOUNDS };
let heightSamples = null; // Uint16Array(512 * 512)
let splatBytes = null; // Uint8Array(512 * 512 * 4)
let lotsData = null;
let preserveBounds = { minX: -24, maxX: 28, minZ: -34, maxZ: -8 };
let blendPad = 1.127202;

function resolveWorldAssetUrl(relPath) {
  const base = (import.meta.env && import.meta.env.BASE_URL) || './';
  return `${base.replace(/\/$/, '')}/${relPath.replace(/^\.\//, '')}`;
}

export async function loadIslandWorldData() {
  if (loaded) return { bounds, lots: lotsData };
  try {
    const [hmRes, spRes, lotsRes] = await Promise.all([
      fetch(resolveWorldAssetUrl('assets/world/island_heightmap_512.bin')),
      fetch(resolveWorldAssetUrl('assets/world/island_splatmap_512.bin')),
      fetch(resolveWorldAssetUrl('assets/world/island_lots_v2.json')),
    ]);
    if (!hmRes.ok || !spRes.ok || !lotsRes.ok) {
      throw new Error(`HTTP ${hmRes.status}/${spRes.status}/${lotsRes.status}`);
    }
    const [hmBuf, spBuf, lotsJson] = await Promise.all([
      hmRes.arrayBuffer(),
      spRes.arrayBuffer(),
      lotsRes.json(),
    ]);

    lotsData = lotsJson;
    if (lotsJson.heightmapBounds) {
      bounds = { ...DEFAULT_BOUNDS, ...lotsJson.heightmapBounds };
    }
    sampleCount = Number(lotsJson.sampleCount) || 512;
    if (lotsJson.legacySouthBay?.preserveBounds) {
      preserveBounds = { ...lotsJson.legacySouthBay.preserveBounds };
    }
    if (Number.isFinite(lotsJson.legacySouthBay?.blendPad)) {
      blendPad = lotsJson.legacySouthBay.blendPad;
    }

    heightSamples = new Uint16Array(hmBuf);
    splatBytes = new Uint8Array(spBuf);
    loaded = true;
    console.info(
      `[IslandData] v2.0 full island loaded (${sampleCount}x${sampleCount}, ${lotsJson.buildingLots?.length || 0} lots, ${lotsJson.roadSplines?.length || 0} roads)`
    );
  } catch (err) {
    console.warn('[IslandData] Falling back to legacy South Cove terrain:', err);
    loaded = false;
  }
  return { loaded, bounds, lots: lotsData };
}

export function isIslandDataReady() {
  return loaded && Boolean(heightSamples);
}

export function getIslandLots() {
  return lotsData;
}

export function getIslandBounds() {
  return bounds;
}

export function getLegacyPreserveConfig() {
  return { preserveBounds, blendPad };
}

/**
 * Exact bilinear 16-bit heightmap elevation sample at world (x, z).
 * Outside [-180, 180] seamlessly clamps to deep open sea (-4.85m).
 */
export function sampleIslandHeightmap(x, z) {
  if (!heightSamples) return -4.5;
  const spanX = bounds.maxX - bounds.minX;
  const spanZ = bounds.maxZ - bounds.minZ;
  const maxIdx = sampleCount - 1;
  const u = clamp(((x - bounds.minX) / spanX) * maxIdx, 0, maxIdx);
  const v = clamp(((z - bounds.minZ) / spanZ) * maxIdx, 0, maxIdx);

  const x0 = Math.min(maxIdx - 1, Math.floor(u));
  const z0 = Math.min(maxIdx - 1, Math.floor(v));
  const fx = u - x0;
  const fz = v - z0;

  const row0 = z0 * sampleCount;
  const row1 = (z0 + 1) * sampleCount;
  const s00 = heightSamples[row0 + x0];
  const s10 = heightSamples[row0 + x0 + 1];
  const s01 = heightSamples[row1 + x0];
  const s11 = heightSamples[row1 + x0 + 1];

  const s = (s00 * (1 - fx) + s10 * fx) * (1 - fz) + (s01 * (1 - fx) + s11 * fx) * fz;
  return bounds.minY + (s * (bounds.maxY - bounds.minY)) / 65535.0;
}

/**
 * Exact linear un-premultiplied RGBA splat weights at world (x, z):
 *   road (R): cobblestone plaza & walkable dirt/slate paths
 *   grass (G): lush meadow & pine woodland hills
 *   sandRock (B): coastal beaches & rocky outcrops
 *   farm (A): Western sunny farmland terrace soil
 */
export function sampleIslandSplat(x, z, out = { road: 0, grass: 0, sandRock: 0, farm: 0 }) {
  if (!splatBytes) {
    out.road = 0;
    out.grass = 1;
    out.sandRock = 0;
    out.farm = 0;
    return out;
  }
  const spanX = bounds.maxX - bounds.minX;
  const spanZ = bounds.maxZ - bounds.minZ;
  const maxIdx = sampleCount - 1;
  const u = clamp(((x - bounds.minX) / spanX) * maxIdx, 0, maxIdx);
  const v = clamp(((z - bounds.minZ) / spanZ) * maxIdx, 0, maxIdx);

  const x0 = Math.min(maxIdx - 1, Math.floor(u));
  const z0 = Math.min(maxIdx - 1, Math.floor(v));
  const fx = u - x0;
  const fz = v - z0;

  const i00 = (z0 * sampleCount + x0) * 4;
  const i10 = (z0 * sampleCount + x0 + 1) * 4;
  const i01 = ((z0 + 1) * sampleCount + x0) * 4;
  const i11 = ((z0 + 1) * sampleCount + x0 + 1) * 4;

  const w00 = (1 - fx) * (1 - fz);
  const w10 = fx * (1 - fz);
  const w01 = (1 - fx) * fz;
  const w11 = fx * fz;

  const inv = 1 / 255;
  out.road = (splatBytes[i00] * w00 + splatBytes[i10] * w10 + splatBytes[i01] * w01 + splatBytes[i11] * w11) * inv;
  out.grass =
    (splatBytes[i00 + 1] * w00 + splatBytes[i10 + 1] * w10 + splatBytes[i01 + 1] * w01 + splatBytes[i11 + 1] * w11) *
    inv;
  out.sandRock =
    (splatBytes[i00 + 2] * w00 + splatBytes[i10 + 2] * w10 + splatBytes[i01 + 2] * w01 + splatBytes[i11 + 2] * w11) *
    inv;
  out.farm =
    (splatBytes[i00 + 3] * w00 + splatBytes[i10 + 3] * w10 + splatBytes[i01 + 3] * w01 + splatBytes[i11 + 3] * w11) *
    inv;
  return out;
}

/**
 * Creates a linear, non-premultiplied RGBA DataTexture for the 4-channel terrain shader!
 */
export function createIslandSplatTexture() {
  if (!splatBytes) return null;
  const tex = new THREE.DataTexture(splatBytes, sampleCount, sampleCount, THREE.RGBAFormat, THREE.UnsignedByteType);
  tex.colorSpace = THREE.NoColorSpace;
  tex.premultiplyAlpha = false;
  tex.flipY = false;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Returns smoothstep weight [0 = strictly legacy South Bay, 1 = full v2 heightmap].
 */
export function getSouthBayBlendFactor(x, z) {
  const dx = Math.max(preserveBounds.minX - x, 0, x - preserveBounds.maxX);
  const dz = Math.max(preserveBounds.minZ - z, 0, z - preserveBounds.maxZ);
  const distOutside = Math.hypot(dx, dz);
  if (distOutside <= 0) return 0;
  return smoothstep(0, blendPad, distOutside);
}

/**
 * Helper: minimum distance from point (x, z) to any authored v2 island road spline!
 */
export function getDistanceToIslandRoad(x, z) {
  if (!lotsData?.roadSplines) return Infinity;
  let minD = Infinity;
  for (const road of lotsData.roadSplines) {
    const pts = road.points;
    const halfW = (road.width || 3.0) * 0.5;
    for (let i = 0; i < pts.length - 1; i++) {
      const ax = pts[i][0];
      const az = pts[i][2];
      const bx = pts[i + 1][0];
      const bz = pts[i + 1][2];
      const abx = bx - ax;
      const abz = bz - az;
      const len2 = abx * abx + abz * abz || 1;
      const t = clamp(((x - ax) * abx + (z - az) * abz) / len2, 0, 1);
      const d = Math.hypot(x - (ax + abx * t), z - (az + abz * t)) - halfW;
      if (d < minD) minD = d;
    }
  }
  return minD;
}

export function isPointNearIslandStructure(x, z, extraPad = 0) {
  if (!lotsData) return false;
  if (lotsData.plazaCenter) {
    const [px, , pz] = lotsData.plazaCenter.position;
    if (Math.hypot(x - px, z - pz) < (lotsData.plazaCenter.radius || 11.3) + extraPad) return true;
  }
  if (Array.isArray(lotsData.buildingLots)) {
    for (const lot of lotsData.buildingLots) {
      const [lx, , lz] = lot.position;
      const cosR = Math.cos(lot.rotY || 0);
      const sinR = Math.sin(lot.rotY || 0);
      const dx = x - lx;
      const dz = z - lz;
      const localX = dx * cosR - dz * sinR;
      const localZ = dx * sinR + dz * cosR;
      const hw = (lot.size?.[0] || 7) * 0.5 + extraPad;
      const hd = (lot.size?.[1] || 5.5) * 0.5 + extraPad;
      if (Math.abs(localX) <= hw && Math.abs(localZ) <= hd) return true;
    }
  }
  if (Array.isArray(lotsData.farmlandTerraces)) {
    for (const ter of lotsData.farmlandTerraces) {
      const [tx, , tz] = ter.position;
      const cosR = Math.cos(ter.rotY || 0);
      const sinR = Math.sin(ter.rotY || 0);
      const dx = x - tx;
      const dz = z - tz;
      const localX = dx * cosR - dz * sinR;
      const localZ = dx * sinR + dz * cosR;
      const hw = (ter.size?.[0] || 20) * 0.5 + extraPad;
      const hd = (ter.size?.[1] || 6) * 0.5 + extraPad;
      if (Math.abs(localX) <= hw && Math.abs(localZ) <= hd) return true;
    }
  }
  return false;
}
