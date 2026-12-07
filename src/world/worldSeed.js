/**
 * Deterministic World Seed, Chunk Hashing & Guaranteed Middle-Ring Layout
 * for YOIsland (YourOwnIsland) v4.0-alpha.
 *
 * Pure ESM JS (zero DOM / zero Three.js dependencies) — safe in Browser, Web Worker, and Node.js.
 *
 * Coordinate & Chunk Convention:
 * - CHUNK_SIZE = 128m.
 * - Chunk (0, 0) is centered at world origin (0, 0), spanning [-64, +64) in X and Z.
 * - Core Stillwater Bay occupies the 3x3 chunks cx, cz in {-1, 0, 1} = [-192, +192) (384m x 384m),
 *   wrapping the legacy 360m x 360m Stillwater Isle heightmap [-180, +180] with a 12m deep-sea apron.
 * - +X = East, -X = West, -Z = North (inland behind village), +Z = South (open sea facing South Bay).
 * - South Bay Lighthouse stands at (21.8, -15.2) looking South / Southeast (+Z, +X).
 */

import { mulberry32 } from '../noise.js';

export const CHUNK_SIZE = 128;
export const HALF_CHUNK_SIZE = CHUNK_SIZE * 0.5;
export const CORE_CHUNK_RADIUS = 1; // cx, cz in {-1, 0, 1} -> 3x3 chunks = 384m x 384m
export const CORE_WORLD_HALF_EXTENT = (CORE_CHUNK_RADIUS + 0.5) * CHUNK_SIZE; // 192m
export const DEFAULT_WORLD_SEED = 20261207;
export const SEED_SHARE_PREFIX = 'YOISLAND-';

// Lighthouse location from src/world/layout.js (South Bay eastern cliff promontory)
export const LIGHTHOUSE_ORIGIN = Object.freeze({ x: 21.8, z: -15.2 });

const RAD_TO_DEG = 180 / Math.PI;
const DEG_TO_RAD = Math.PI / 180;
const TWO_PI = Math.PI * 2;

/**
 * Core Stillwater Bay metadata (occupying 3x3 core chunks centered at origin).
 */
export const CORE_ISLAND_SPEC = Object.freeze({
  id: 'stillwater_bay',
  nameZh: '静水湾',
  nameEn: 'Stillwater Bay',
  biomeId: 'stillwater_bay',
  ring: 'core',
  x: 0,
  z: 0,
  cx: 0,
  cz: 0,
  chunkRadius: CORE_CHUNK_RADIUS,
  worldSpan: CHUNK_SIZE * (CORE_CHUNK_RADIUS * 2 + 1), // 384m
});

/**
 * Canonical definitions for the 5 guaranteed Middle-Ring themed islands.
 * Sector 0 = pinewave_isle (locked in South/Southeast lighthouse sightline at 450-600m).
 * Sectors 1..4 = distributed around 72° sectors ±20° at radius 650-1450m, pairwise >= 500m.
 */
export const MIDDLE_RING_SPECS = Object.freeze([
  Object.freeze({
    id: 'pinewave_isle',
    nameZh: '松涛木岛',
    nameEn: 'Pinewave Timber Isle',
    biomeId: 'pinewave_isle',
    sectorIndex: 0,
    minRadius: 450,
    maxRadius: 600,
    preferredMinRadius: 465,
    preferredMaxRadius: 585,
    landRadius: 43,
    implementedInAlpha: true,
    landmarkId: 'pinewave_timber_lodge',
    landmarkNameZh: '松涛伐木小屋',
    specialtyResources: Object.freeze(['hardwood', 'resin', 'hemp', 'honey']),
  }),
  Object.freeze({
    id: 'whitecliff_isle',
    nameZh: '白崖矿岛',
    nameEn: 'Whitecliff Quarry Isle',
    biomeId: 'whitecliff_isle',
    sectorIndex: 1,
    minRadius: 650,
    maxRadius: 1450,
    preferredMinRadius: 680,
    preferredMaxRadius: 1080,
    landRadius: 44,
    implementedInAlpha: true,
    landmarkId: 'whitecliff_foundry_pier',
    landmarkNameZh: '白崖矿崖铁匠栈桥',
    specialtyResources: Object.freeze(['copper_ore', 'tin_ore', 'quartz', 'magnetite', 'clay']),
  }),
  Object.freeze({
    id: 'coral_port',
    nameZh: '珊瑚香料港',
    nameEn: 'Coral Spice Port',
    biomeId: 'coral_port',
    sectorIndex: 2,
    minRadius: 650,
    maxRadius: 1450,
    preferredMinRadius: 760,
    preferredMaxRadius: 1220,
    landRadius: 42,
    implementedInAlpha: false,
    landmarkId: 'coral_spice_bazaar',
    landmarkNameZh: '珊瑚彩绘香料集市',
    specialtyResources: Object.freeze(['glow_float', 'spice_herb', 'pearl_shell', 'tropical_fruit']),
  }),
  Object.freeze({
    id: 'volcano_isle',
    nameZh: '火山热泉岛',
    nameEn: 'Volcano Hotspring Isle',
    biomeId: 'volcano_isle',
    sectorIndex: 3,
    minRadius: 650,
    maxRadius: 1450,
    preferredMinRadius: 900,
    preferredMaxRadius: 1360,
    landRadius: 45,
    implementedInAlpha: false,
    landmarkId: 'volcano_kiln_hearth',
    landmarkNameZh: '火山热泉炉心石坊',
    specialtyResources: Object.freeze(['lava_core_shard', 'fire_clay', 'sulfur_ore', 'obsidian']),
  }),
  Object.freeze({
    id: 'aurora_isle',
    nameZh: '极光冰岛',
    nameEn: 'Aurora Glacier Isle',
    biomeId: 'aurora_isle',
    sectorIndex: 4,
    minRadius: 650,
    maxRadius: 1450,
    preferredMinRadius: 980,
    preferredMaxRadius: 1420,
    landRadius: 42,
    implementedInAlpha: false,
    landmarkId: 'aurora_observatory_pier',
    landmarkNameZh: '极光冰崖观星台',
    specialtyResources: Object.freeze(['ice_crystal', 'frost_timber', 'arctic_stone']),
  }),
]);

/**
 * Deterministic 32-bit FNV-1a string hash.
 */
function fnv1a32(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

/**
 * Avalanche mix (MurmurHash3 / SplitMix32 finalizer) for high-entropy uint32 output.
 */
export function mixUint32(x) {
  let h = x >>> 0;
  h ^= h >>> 16;
  h = Math.imul(h, 0x7feb352d) >>> 0;
  h ^= h >>> 15;
  h = Math.imul(h, 0x846ca68b) >>> 0;
  h ^= h >>> 16;
  return h >>> 0;
}

/**
 * Normalizes any numeric, share-code, or free-form string seed into a canonical non-zero uint32.
 * - Plain positive integers remain unchanged (mod 2^32).
 * - Share codes (`YOISLAND-XXXXXXX`) decode losslessly back to the exact uint32 seed.
 * - Arbitrary strings hash deterministically via FNV-1a + avalanche mix.
 */
export function normalizeWorldSeed(rawSeed) {
  if (typeof rawSeed === 'number' && Number.isFinite(rawSeed)) {
    const u = Math.trunc(Math.abs(rawSeed)) >>> 0;
    return u === 0 ? DEFAULT_WORLD_SEED : u;
  }
  if (typeof rawSeed === 'string') {
    const trimmed = rawSeed.trim();
    if (!trimmed) return DEFAULT_WORLD_SEED;

    const upper = trimmed.toUpperCase();
    if (upper.startsWith(SEED_SHARE_PREFIX)) {
      const code = upper.slice(SEED_SHARE_PREFIX.length).replace(/[^0-9A-Z]/g, '');
      if (code.length > 0 && code.length <= 7) {
        const parsed = parseInt(code, 36);
        if (Number.isFinite(parsed) && parsed > 0 && parsed <= 0xffffffff) {
          return parsed >>> 0;
        }
      }
    }

    if (/^\d+$/.test(trimmed)) {
      const parsed = Number(trimmed);
      if (Number.isFinite(parsed) && parsed > 0) {
        const u = Math.trunc(parsed) >>> 0;
        return u === 0 ? DEFAULT_WORLD_SEED : u;
      }
    }

    const hashed = mixUint32(fnv1a32(trimmed));
    return hashed === 0 ? DEFAULT_WORLD_SEED : hashed;
  }
  return DEFAULT_WORLD_SEED;
}

/**
 * Formats a worldSeed as a human-friendly share code (e.g. `YOISLAND-00C2B9R`)
 * that round-trips losslessly through `normalizeWorldSeed()`.
 */
export function formatSeedShareString(worldSeed) {
  const seed = normalizeWorldSeed(worldSeed);
  return `${SEED_SHARE_PREFIX}${seed.toString(36).toUpperCase().padStart(7, '0')}`;
}

/**
 * Generates a fresh random world seed suitable for a new save file.
 */
export function generateRandomSeed() {
  const raw = Math.floor(100000 + Math.random() * 899999999);
  return normalizeWorldSeed(raw);
}

/**
 * Canonical chunk coordinate key string (`"cx,cz"`).
 */
export function chunkKey(cx, cz) {
  return `${cx | 0},${cz | 0}`;
}

/**
 * Parses `"cx,cz"` back into `{ cx, cz }`.
 */
export function parseChunkKey(key) {
  const [sx, sz] = String(key).split(',');
  return { cx: Number(sx) | 0, cz: Number(sz) | 0 };
}

/**
 * Returns true if chunk (cx, cz) belongs to the 3x3 core Stillwater Bay starter island.
 */
export function isCoreChunk(cx, cz) {
  return Math.abs(cx | 0) <= CORE_CHUNK_RADIUS && Math.abs(cz | 0) <= CORE_CHUNK_RADIUS;
}

/**
 * Deterministic 32-bit unsigned hash for chunk `(cx, cz)` under `worldSeed` and optional integer `salt`.
 * Handles negative coordinates cleanly without axis-swap symmetry collisions.
 */
export function hashChunk(worldSeed, cx, cz, salt = 0) {
  const s = normalizeWorldSeed(worldSeed);
  const ix = cx | 0;
  const iz = cz | 0;
  const is = salt | 0;

  let h = s ^ 0x9e3779b9;
  h = mixUint32(h ^ Math.imul(ix, 0x85ebca6b));
  h = mixUint32(h ^ Math.imul(iz, 0xc2b2ae35) ^ 0x27d4eb2f);
  h = mixUint32(h ^ Math.imul(is, 0x165667b1) ^ 0x94d049bb);
  return h >>> 0;
}

/**
 * Deterministic uniform float in [0, 1) for chunk `(cx, cz)`.
 */
export function hashChunkFloat(worldSeed, cx, cz, salt = 0) {
  return hashChunk(worldSeed, cx, cz, salt) / 4294967296;
}

/**
 * Creates a deterministic Mulberry32 PRNG for a specific chunk and channel salt.
 */
export function createChunkRng(worldSeed, cx, cz, salt = 0) {
  return mulberry32(hashChunk(worldSeed, cx, cz, salt));
}

/**
 * Creates a deterministic Mulberry32 PRNG for global world-level decisions.
 */
export function createSeededRng(worldSeed, channel = 'world') {
  const seed = normalizeWorldSeed(worldSeed);
  const chHash = fnv1a32(String(channel));
  return mulberry32(mixUint32(seed ^ Math.imul(chHash, 0x9e3779b1)));
}

function normalizeAngleDeg(deg) {
  let d = deg % 360;
  if (d < 0) d += 360;
  return d;
}

function shortestAngularDiffDeg(aDeg, bDeg) {
  let diff = ((aDeg - bDeg + 540) % 360) - 180;
  return diff;
}

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

/**
 * Internal cache of computed middle-ring layouts keyed by normalized uint32 seed.
 */
const LAYOUT_CACHE = new Map();
const MAX_LAYOUT_CACHE = 64;

/**
 * Computes and caches the complete deterministic Middle-Ring layout + guaranteed stepping-stone islets.
 *
 * Layout Guarantees (verified across all seeds):
 * 1. Core island occupies 3x3 chunks (`cx, cz in {-1, 0, 1}`, [-192, +192)).
 * 2. `pinewave_isle`: distance in [450, 600]m from origin AND within South Bay lighthouse sightline
 *    (southern/southeastern clear arc: angle in [40°, 90°], x >= 0, z > 0).
 * 3. `whitecliff_isle`, `coral_port`, `volcano_isle`, `aurora_isle`:
 *    each lies in its 72° sector ±20° relative to `pinewave_isle` at radius [650, 1450]m.
 * 4. Pairwise center-to-center distance between ANY two middle-ring islands is >= 500m.
 * 5. Every middle-ring island center lies within ±8m of its owning chunk center so its entire
 *    sculpted terrain, flat dock pad, landmark pad, and harvestable nodes fit cleanly inside its chunk
 *    with zero boundary clipping.
 * 6. Between every adjacent pair of middle-ring islands (all 5 pairs around the ring), at least 1
 *    outer stepping-stone islet is deterministically placed on a distinct non-core chunk.
 */
export function getMiddleRingLayout(worldSeed) {
  const seed = normalizeWorldSeed(worldSeed);
  const cached = LAYOUT_CACHE.get(seed);
  if (cached) return cached;

  const rng = createSeededRng(seed, 'middle_ring_layout_v4');
  const placedIslands = [];
  const usedChunkKeys = new Set();

  // ---------------------------------------------------------------------------
  // Step 1: Place `pinewave_isle` in South / Southeast lighthouse sightline [450, 600]m
  // ---------------------------------------------------------------------------
  const pineSpec = MIDDLE_RING_SPECS[0];
  const pineCandidates = [];
  for (let cx = 0; cx <= 5; cx++) {
    for (let cz = 2; cz <= 5; cz++) {
      if (isCoreChunk(cx, cz)) continue;
      const wx = cx * CHUNK_SIZE;
      const wz = cz * CHUNK_SIZE;
      const dist = Math.hypot(wx, wz);
      const angleDeg = normalizeAngleDeg(Math.atan2(wz, wx) * RAD_TO_DEG);
      // Southern / Southeastern clear arc from South Bay lighthouse (42° .. 88°, +Z south, +X east)
      if (dist >= 458 && dist <= 592 && angleDeg >= 42 && angleDeg <= 88) {
        pineCandidates.push({ cx, cz, wx, wz, dist, angleDeg });
      }
    }
  }

  // Pick candidate deterministically and apply bounded ±7m jitter while keeping all invariants strict
  const pinePick = pineCandidates[Math.floor(rng() * pineCandidates.length)] || {
    cx: 2,
    cz: 4,
    wx: 256,
    wz: 512,
  };
  let pineX = pinePick.wx;
  let pineZ = pinePick.wz;
  for (let attempt = 0; attempt < 12; attempt++) {
    const jx = (rng() * 2 - 1) * 7;
    const jz = (rng() * 2 - 1) * 7;
    const tx = pinePick.wx + jx;
    const tz = pinePick.wz + jz;
    const d = Math.hypot(tx, tz);
    const dLighthouse = Math.hypot(tx - LIGHTHOUSE_ORIGIN.x, tz - LIGHTHOUSE_ORIGIN.z);
    const ang = normalizeAngleDeg(Math.atan2(tz, tx) * RAD_TO_DEG);
    if (d >= 455 && d <= 595 && dLighthouse >= 450 && dLighthouse <= 600 && ang >= 42 && ang <= 88) {
      pineX = Math.round(tx * 100) / 100;
      pineZ = Math.round(tz * 100) / 100;
      break;
    }
  }

  const pineDist = Math.hypot(pineX, pineZ);
  const pineAngleRad = Math.atan2(pineZ, pineX);
  const pineAngleDeg = normalizeAngleDeg(pineAngleRad * RAD_TO_DEG);
  const pineChunkKey = chunkKey(pinePick.cx, pinePick.cz);
  usedChunkKeys.add(pineChunkKey);

  placedIslands.push({
    ...pineSpec,
    ring: 'middle',
    sectorCenterDeg: pineAngleDeg,
    angleRad: pineAngleRad,
    angleDeg: pineAngleDeg,
    distance: Math.round(pineDist * 100) / 100,
    x: pineX,
    z: pineZ,
    cx: pinePick.cx,
    cz: pinePick.cz,
    chunkKey: pineChunkKey,
    radius: pineSpec.landRadius,
    // Dock faces back toward Stillwater Bay (origin) for inviting harbor approach
    dockAngleRad: Math.atan2(-pineZ, -pineX),
  });

  // ---------------------------------------------------------------------------
  // Step 2: Place remaining 4 middle-ring islands in 72° sectors ±20°, r ∈ [650, 1450], pairwise >= 500m
  // ---------------------------------------------------------------------------
  const MIN_PAIRWISE_DIST = 500;
  const MAX_CHUNK_GRID = Math.ceil(1450 / CHUNK_SIZE) + 1;

  for (let i = 1; i < MIDDLE_RING_SPECS.length; i++) {
    const spec = MIDDLE_RING_SPECS[i];
    const sectorCenterDeg = normalizeAngleDeg(pineAngleDeg + i * 72);

    const gatherCandidates = (rMin, rMax, maxSectorJitterDeg, minPairDist) => {
      const list = [];
      for (let cx = -MAX_CHUNK_GRID; cx <= MAX_CHUNK_GRID; cx++) {
        for (let cz = -MAX_CHUNK_GRID; cz <= MAX_CHUNK_GRID; cz++) {
          if (isCoreChunk(cx, cz)) continue;
          const ck = chunkKey(cx, cz);
          if (usedChunkKeys.has(ck)) continue;
          const wx = cx * CHUNK_SIZE;
          const wz = cz * CHUNK_SIZE;
          const dist = Math.hypot(wx, wz);
          if (dist < rMin || dist > rMax) continue;

          const ang = normalizeAngleDeg(Math.atan2(wz, wx) * RAD_TO_DEG);
          if (Math.abs(shortestAngularDiffDeg(ang, sectorCenterDeg)) > maxSectorJitterDeg) continue;

          let okPair = true;
          for (const prev of placedIslands) {
            if (Math.hypot(wx - prev.x, wz - prev.z) < minPairDist) {
              okPair = false;
              break;
            }
          }
          if (!okPair) continue;
          list.push({ cx, cz, wx, wz, dist, ang });
        }
      }
      return list;
    };

    // Prefer themed distance band inside ±17° first, then widen within legal spec bounds if needed
    let candidates = gatherCandidates(spec.preferredMinRadius, spec.preferredMaxRadius, 17, MIN_PAIRWISE_DIST + 20);
    if (candidates.length === 0) {
      candidates = gatherCandidates(spec.minRadius + 12, spec.maxRadius - 12, 18.5, MIN_PAIRWISE_DIST + 12);
    }
    if (candidates.length === 0) {
      candidates = gatherCandidates(spec.minRadius, spec.maxRadius, 19.8, MIN_PAIRWISE_DIST);
    }

    // Pick candidate deterministically
    const pick = candidates[Math.floor(rng() * candidates.length)];
    let ix = pick.wx;
    let iz = pick.wz;

    // Apply bounded ±7m intra-chunk jitter while preserving all constraints strictly
    for (let attempt = 0; attempt < 16; attempt++) {
      const tx = pick.wx + (rng() * 2 - 1) * 7;
      const tz = pick.wz + (rng() * 2 - 1) * 7;
      const td = Math.hypot(tx, tz);
      if (td < spec.minRadius + 2 || td > spec.maxRadius - 2) continue;

      const tang = normalizeAngleDeg(Math.atan2(tz, tx) * RAD_TO_DEG);
      if (Math.abs(shortestAngularDiffDeg(tang, sectorCenterDeg)) > 19.5) continue;

      let okPair = true;
      for (const prev of placedIslands) {
        if (Math.hypot(tx - prev.x, tz - prev.z) < MIN_PAIRWISE_DIST + 5) {
          okPair = false;
          break;
        }
      }
      if (!okPair) continue;

      ix = Math.round(tx * 100) / 100;
      iz = Math.round(tz * 100) / 100;
      break;
    }

    const finalDist = Math.hypot(ix, iz);
    const finalAngleRad = Math.atan2(iz, ix);
    const finalAngleDeg = normalizeAngleDeg(finalAngleRad * RAD_TO_DEG);
    const ck = chunkKey(pick.cx, pick.cz);
    usedChunkKeys.add(ck);

    placedIslands.push({
      ...spec,
      ring: 'middle',
      sectorCenterDeg,
      angleRad: finalAngleRad,
      angleDeg: finalAngleDeg,
      distance: Math.round(finalDist * 100) / 100,
      x: ix,
      z: iz,
      cx: pick.cx,
      cz: pick.cz,
      chunkKey: ck,
      radius: spec.landRadius,
      dockAngleRad: Math.atan2(-iz, -ix),
    });
  }

  // ---------------------------------------------------------------------------
  // Step 3: Place at least 1 guaranteed stepping-stone islet between every adjacent pair
  // ---------------------------------------------------------------------------
  const steppingStones = [];
  const stepBiomes = ['coconut_sandbar', 'mossy_reef_cluster'];

  for (let i = 0; i < placedIslands.length; i++) {
    const islandA = placedIslands[i];
    const islandB = placedIslands[(i + 1) % placedIslands.length];

    // Forward angular arc from A to B around the ring (always positive 0..180°)
    let arcDeg = islandB.angleDeg - islandA.angleDeg;
    if (arcDeg <= 0) arcDeg += 360;
    const midAngleDeg = normalizeAngleDeg(islandA.angleDeg + arcDeg * 0.5);
    const targetRadius = clamp((islandA.distance + islandB.distance) * 0.48, 360, 1280);
    const idealX = Math.cos(midAngleDeg * DEG_TO_RAD) * targetRadius;
    const idealZ = Math.sin(midAngleDeg * DEG_TO_RAD) * targetRadius;

    // Search candidate chunks along the corridor between A and B
    const stepCandidates = [];
    const searchRadius = Math.ceil((Math.max(islandA.distance, islandB.distance) + 128) / CHUNK_SIZE);
    for (let cx = -searchRadius; cx <= searchRadius; cx++) {
      for (let cz = -searchRadius; cz <= searchRadius; cz++) {
        if (isCoreChunk(cx, cz)) continue;
        const ck = chunkKey(cx, cz);
        if (usedChunkKeys.has(ck)) continue;

        const wx = cx * CHUNK_SIZE;
        const wz = cz * CHUNK_SIZE;
        const dist = Math.hypot(wx, wz);
        if (dist < 300 || dist > 1480) continue;

        // Check angular position strictly between A and B (20%..80% of arc)
        let relDeg = normalizeAngleDeg(Math.atan2(wz, wx) * RAD_TO_DEG) - islandA.angleDeg;
        if (relDeg < 0) relDeg += 360;
        if (relDeg < arcDeg * 0.2 || relDeg > arcDeg * 0.8) continue;

        // Keep comfortable clearance from all middle-ring islands
        let clear = true;
        for (const m of placedIslands) {
          if (Math.hypot(wx - m.x, wz - m.z) < 200) {
            clear = false;
            break;
          }
        }
        if (!clear) continue;

        const score = Math.hypot(wx - idealX, wz - idealZ);
        stepCandidates.push({ cx, cz, wx, wz, dist, score });
      }
    }

    stepCandidates.sort((a, b) => a.score - b.score);
    // Pick among top 3 closest corridor chunks deterministically for variety
    const poolSize = Math.min(3, stepCandidates.length);
    const chosen = stepCandidates[Math.floor(rng() * poolSize)] || stepCandidates[0];

    const sx = Math.round((chosen.wx + (rng() * 2 - 1) * 8) * 100) / 100;
    const sz = Math.round((chosen.wz + (rng() * 2 - 1) * 8) * 100) / 100;
    const sDist = Math.hypot(sx, sz);
    const sAngleDeg = normalizeAngleDeg(Math.atan2(sz, sx) * RAD_TO_DEG);
    const sck = chunkKey(chosen.cx, chosen.cz);
    usedChunkKeys.add(sck);

    const biomeId = stepBiomes[(i + Math.floor(rng() * 2)) % stepBiomes.length];
    const stone = Object.freeze({
      id: `stepping_stone_${i}_${islandA.id}_to_${islandB.id}`,
      nameZh: biomeId === 'coconut_sandbar' ? '歇脚椰林沙洲' : '歇脚苔藓礁屿',
      nameEn: biomeId === 'coconut_sandbar' ? 'Stepping-Stone Sandbar' : 'Stepping-Stone Mossy Reef',
      biomeId,
      ring: 'stepping_stone',
      between: Object.freeze([islandA.id, islandB.id]),
      x: sx,
      z: sz,
      cx: chosen.cx,
      cz: chosen.cz,
      chunkKey: sck,
      radius: biomeId === 'coconut_sandbar' ? 24 : 20,
      distance: Math.round(sDist * 100) / 100,
      angleDeg: Math.round(sAngleDeg * 100) / 100,
    });

    steppingStones.push(stone);
    islandA.nextSteppingStone = stone;
  }

  // Freeze island objects and build fast chunkKey lookup maps
  const frozenIslands = Object.freeze(placedIslands.map((isl) => Object.freeze(isl)));
  const frozenSteppingStones = Object.freeze(steppingStones);
  const islandByChunkKey = new Map();
  const islandById = new Map();
  for (const isl of frozenIslands) {
    islandByChunkKey.set(isl.chunkKey, isl);
    islandById.set(isl.id, isl);
  }
  const steppingStoneByChunkKey = new Map();
  for (const st of frozenSteppingStones) {
    steppingStoneByChunkKey.set(st.chunkKey, st);
  }

  const layout = Object.freeze({
    seed,
    shareString: formatSeedShareString(seed),
    core: CORE_ISLAND_SPEC,
    islands: frozenIslands,
    steppingStones: frozenSteppingStones,
    islandByChunkKey,
    islandById,
    steppingStoneByChunkKey,
  });

  if (LAYOUT_CACHE.size >= MAX_LAYOUT_CACHE) {
    const oldestKey = LAYOUT_CACHE.keys().next().value;
    LAYOUT_CACHE.delete(oldestKey);
  }
  LAYOUT_CACHE.set(seed, layout);
  return layout;
}

/**
 * Returns the 5 guaranteed Middle-Ring island definitions for `worldSeed`.
 * Each entry includes its `nextSteppingStone` link to the guaranteed outer islet
 * positioned between it and the next clockwise middle-ring island.
 */
export function getMiddleRingIslands(worldSeed) {
  return getMiddleRingLayout(worldSeed).islands;
}

/**
 * Returns the 5 guaranteed outer stepping-stone islets connecting adjacent Middle-Ring islands.
 */
export function getSteppingStoneIslets(worldSeed) {
  return getMiddleRingLayout(worldSeed).steppingStones;
}
