/**
 * Pure Deterministic Procedural Chunk Generator for YOIsland (YourOwnIsland) v4.0-alpha.
 *
 * ZERO DOM and ZERO Three.js dependencies — runs identically inside Web Workers
 * (`chunkWorker.js`), main-thread fallback (`ChunkManager.js`), and Node.js unit tests.
 *
 * Performance budget: < 30ms per chunk (typically ~1-3ms in V8).
 */

import { fbm2D, clamp, smoothstep } from '../../noise.js';
import {
  CHUNK_SIZE,
  HALF_CHUNK_SIZE,
  normalizeWorldSeed,
  chunkKey,
  isCoreChunk,
  createChunkRng,
  getMiddleRingLayout,
} from '../worldSeed.js';
import {
  getBiomeDef,
  getResourceNodeDef,
  getDistanceTier,
  resolveOuterChunkBiome,
} from './biomeTable.js';

export const DEFAULT_GRID_RES = 41; // 40 segments across 128m = 3.2m spacing, 1681 verts (~1-2ms)
export const DEEP_SEA_ELEVATION = -4.9;

/**
 * O(1) bilinear height sampler on a generated chunk's `Float32Array` heightField.
 */
export function sampleChunkHeight(chunkData, wx, wz) {
  if (!chunkData || !chunkData.heightField) return DEEP_SEA_ELEVATION;
  const { heightField, gridRes, minX, minZ, chunkSize = CHUNK_SIZE } = chunkData;
  const maxIdx = gridRes - 1;
  const u = clamp(((wx - minX) / chunkSize) * maxIdx, 0, maxIdx);
  const v = clamp(((wz - minZ) / chunkSize) * maxIdx, 0, maxIdx);

  const ix = Math.min(maxIdx - 1, Math.floor(u));
  const iz = Math.min(maxIdx - 1, Math.floor(v));
  const fx = u - ix;
  const fz = v - iz;

  const row0 = iz * gridRes;
  const row1 = (iz + 1) * gridRes;
  const h00 = heightField[row0 + ix];
  const h10 = heightField[row0 + ix + 1];
  const h01 = heightField[row1 + ix];
  const h11 = heightField[row1 + ix + 1];

  return (h00 * (1 - fx) + h10 * fx) * (1 - fz) + (h01 * (1 - fx) + h11 * fx) * fz;
}

/**
 * Computes edge-blending mask [0 at chunk border, 1 inland] so every non-core chunk
 * smoothly meets DEEP_SEA_ELEVATION (-4.9m) along all 4 boundaries with zero seams.
 */
function chunkEdgeMask(lx, lz) {
  const distToEdge = HALF_CHUNK_SIZE - Math.max(Math.abs(lx), Math.abs(lz));
  return smoothstep(0.0, 6.5, distToEdge);
}

/**
 * Evaluates sculpted Middle-Ring island height at world `(wx, wz)` with flat dock & landmark pads.
 */
function evaluateMiddleIslandHeight(wx, wz, island, biome, dockAnchor, landmarkSpec, seedOffset) {
  const dx = wx - island.x;
  const dz = wz - island.z;
  const dist = Math.hypot(dx, dz);
  const cosD = Math.cos(island.dockAngleRad);
  const sinD = Math.sin(island.dockAngleRad);

  // Axis aligned to island approach: forward > 0 toward dock/Stillwater, back < 0 toward inland cliffs
  const forward = dx * cosD + dz * sinD;
  const side = -dx * sinD + dz * cosD;

  // Organic coastline silhouette noise
  const ang = Math.atan2(dz, dx);
  const warp =
    (fbm2D(wx * 0.032 + seedOffset, wz * 0.032 - seedOffset * 0.7, 3) - 0.5) * 10.5 +
    Math.sin(ang * 3 + seedOffset) * 2.2 +
    Math.cos(ang * 5 - seedOffset * 1.3) * 1.4;
  const effectiveR = Math.max(0, dist + warp);
  const landR = island.radius || 43;

  // Smooth coastal shelf from deep sea (-4.9m) -> shallow turquoise (-0.8m) -> beach (+0.5m) -> interior
  const shelfMask = 1.0 - smoothstep(landR + 1.0, landR + 12.5, effectiveR);
  const landMask = 1.0 - smoothstep(landR * 0.72, landR + 1.5, effectiveR);
  const interiorMask = 1.0 - smoothstep(landR * 0.25, landR * 0.88, effectiveR);

  const micro = (fbm2D(wx * 0.085 - seedOffset, wz * 0.085 + seedOffset * 0.5, 2) - 0.5) * 1.15;
  const macro = fbm2D(wx * 0.038 + seedOffset * 1.7, wz * 0.038 + seedOffset * 0.9, 3);

  let y = DEEP_SEA_ELEVATION + shelfMask * 3.85;
  const backBias = smoothstep(-8.0, 26.0, -forward); // Higher hills/cliffs behind the harbor

  if (biome.terrainProfile === 'pine_terraces') {
    // Lush terraced pine hills rising toward the rear with a scenic forest brook gully
    const baseLand = 0.65 + landMask * 1.55 + interiorMask * (2.6 + backBias * 4.2 + macro * 2.4);
    const terraceStep = Math.floor(baseLand * 0.55) * 0.28;
    // Gentle brook carving down the eastern flank of the timber hill
    const streamDist = Math.abs(side - Math.sin(forward * 0.09) * 5.5 - 9.0);
    const streamCarve =
      (1.0 - smoothstep(1.2, 4.8, streamDist)) * smoothstep(-14.0, 14.0, forward) * 0.85;
    const landY = baseLand + terraceStep + micro * 0.65 - streamCarve;
    y = y * (1.0 - landMask) + landY * landMask;
  } else if (biome.terrainProfile === 'chalk_quarry') {
    // Whitecliff Quarry: flat clay beach cove, mid mineral shelf, stepped chalk cliff mesa
    const rawHill = 0.65 + landMask * 1.45 + interiorMask * (2.3 + backBias * 5.8 + macro * 2.6);
    // Crisp stepped limestone quarry benches
    const bench1 = smoothstep(2.2, 3.0, rawHill) * 1.6;
    const bench2 = smoothstep(5.4, 6.4, rawHill) * 2.4;
    const landY = 0.8 + landMask * 1.45 + bench1 + bench2 + micro * 0.55;
    y = y * (1.0 - landMask) + landY * landMask;
  } else if (biome.terrainProfile === 'coral_atoll') {
    // Warm horseshoe coral island cradling a shallow turquoise cove
    const coveD = Math.hypot((forward - 8.0) / 14.0, side / 12.0);
    const coveDip = Math.exp(-coveD * coveD) * 2.1;
    const landY = 0.6 + landMask * 1.3 + interiorMask * (2.2 + backBias * 3.2 + macro * 1.6) - coveDip + micro * 0.45;
    y = y * (1.0 - landMask) + landY * landMask;
  } else if (biome.terrainProfile === 'caldera_ridge') {
    // Volcanic caldera ring + hotspring central basin
    const ringBand = Math.exp(-Math.pow((dist - landR * 0.52) / 11.0, 2));
    const basin = Math.exp(-Math.pow(dist / 13.0, 2));
    const landY = 0.7 + landMask * 1.5 + ringBand * (6.2 + backBias * 3.8 + macro * 2.0) + basin * 1.8 + micro * 0.7;
    y = y * (1.0 - landMask) + landY * landMask;
  } else if (biome.terrainProfile === 'glacier_shelf') {
    // Stepped glacier shelves overlooking an icy cove
    const rawIce = 0.75 + landMask * 1.5 + interiorMask * (2.4 + backBias * 4.8 + macro * 2.2);
    const shelf = Math.round(rawIce * 0.5) * 0.55;
    const landY = rawIce * 0.72 + shelf + micro * 0.35;
    y = y * (1.0 - landMask) + landY * landMask;
  } else {
    const landY = 0.65 + landMask * 1.4 + interiorMask * (2.8 + macro * 2.4) + micro * 0.5;
    y = y * (1.0 - landMask) + landY * landMask;
  }

  // Flat Landmark Plaza Pad (guarantees zero floating or buried landmarks!)
  if (landmarkSpec) {
    const lDist = Math.hypot(wx - landmarkSpec.x, wz - landmarkSpec.z);
    if (lDist < landmarkSpec.padRadius + 6.0) {
      const lw = 1.0 - smoothstep(landmarkSpec.padRadius, landmarkSpec.padRadius + 6.0, lDist);
      y = y * (1.0 - lw) + landmarkSpec.y * lw;
    }
  }

  // Flat Dock Pad + Walkable Beach Ramp + Clear Navigable Harbor Approach Channel
  if (dockAnchor) {
    // Clear navigable approach channel strictly seaward of the dock pier (never overlaps dock pad!)
    const appDist = Math.hypot(wx - dockAnchor.approachX, wz - dockAnchor.approachZ);
    if (appDist < 8.5) {
      const aw = 1.0 - smoothstep(3.5, 8.5, appDist);
      const channelY = Math.min(y, -2.35);
      y = y * (1.0 - aw) + channelY * aw;
    }

    // Gentle walkable path connecting dock pad smoothly up to landmark pad
    if (landmarkSpec) {
      const pax = dockAnchor.x;
      const paz = dockAnchor.z;
      const pbx = landmarkSpec.x;
      const pbz = landmarkSpec.z;
      const abx = pbx - pax;
      const abz = pbz - paz;
      const len2 = abx * abx + abz * abz || 1;
      const t = clamp(((wx - pax) * abx + (wz - paz) * abz) / len2, 0, 1);
      const px = pax + abx * t;
      const pz = paz + abz * t;
      const pDist = Math.hypot(wx - px, wz - pz);
      if (pDist < 5.5) {
        const pw = (1.0 - smoothstep(2.2, 5.5, pDist)) * 0.85;
        const targetPathY = dockAnchor.y + smoothstep(0, 1, t) * (landmarkSpec.y - dockAnchor.y);
        y = y * (1.0 - pw) + targetPathY * pw;
      }
    }

    // Stamp crisp flat dock pad last so the pier footing is rock-solid at dockAnchor.y (+0.55m)
    const dDist = Math.hypot(wx - dockAnchor.x, wz - dockAnchor.z);
    if (dDist < dockAnchor.padRadius + 5.0) {
      const dw = 1.0 - smoothstep(dockAnchor.padRadius * 0.85, dockAnchor.padRadius + 5.0, dDist);
      y = y * (1.0 - dw) + dockAnchor.y * dw;
    }
  }

  return clamp(y, DEEP_SEA_ELEVATION, 14.5);
}

/**
 * Evaluates outer-ring procedural island / reef / wonder / open sea height at world `(wx, wz)`.
 */
function evaluateOuterTerrainHeight(wx, wz, centerX, centerZ, biome, profileParams, seedOffset) {
  const dx = wx - centerX;
  const dz = wz - centerZ;
  const dist = Math.hypot(dx, dz);

  if (biome.terrainProfile === 'open_sea') {
    const swell = (fbm2D(wx * 0.025 + seedOffset, wz * 0.025 - seedOffset, 2) - 0.5) * 0.6;
    return clamp(DEEP_SEA_ELEVATION + swell, -5.3, -4.4);
  }

  const warp = (fbm2D(wx * 0.055 + seedOffset, wz * 0.055 - seedOffset * 0.6, 2) - 0.5) * 6.0;
  const micro = (fbm2D(wx * 0.11 - seedOffset, wz * 0.11 + seedOffset, 2) - 0.5) * 0.55;

  if (biome.terrainProfile === 'low_sandbar') {
    // Curved golden coconut sandbar
    const rot = profileParams.rot;
    const rx = dx * Math.cos(rot) - dz * Math.sin(rot);
    const rz = dx * Math.sin(rot) + dz * Math.cos(rot);
    const bend = Math.sin(clamp(rx / 24, -1.2, 1.2)) * 5.0;
    const ellip = Math.hypot(rx / profileParams.radiusX, (rz - bend) / profileParams.radiusZ);
    const warpedEllip = Math.max(0, ellip + warp * 0.022);
    const shelf = 1.0 - smoothstep(0.95, 1.48, warpedEllip);
    const land = 1.0 - smoothstep(0.58, 1.02, warpedEllip);
    const crest = 1.0 - smoothstep(0.0, 0.72, warpedEllip);
    const y = DEEP_SEA_ELEVATION + shelf * 4.15 + land * 1.45 + crest * 1.25 + micro * land;
    return clamp(y, DEEP_SEA_ELEVATION, 3.0);
  }

  if (biome.terrainProfile === 'reef_stacks') {
    // Cluster of 3-5 mossy sea stacks surrounding a walkable central reef shoal
    let y = DEEP_SEA_ELEVATION;
    const shelf = 1.0 - smoothstep(20.0, 34.0, dist + warp * 0.6);
    y += shelf * 3.9;
    // Central shallow sandy spit so player can step out on foot
    const central = 1.0 - smoothstep(4.0, 12.5, dist + warp * 0.35);
    y = Math.max(y, -1.2 + central * 2.15 + micro * 0.4);

    for (const stack of profileParams.stacks) {
      const sd = Math.hypot(wx - stack.x, wz - stack.z);
      const mask = 1.0 - smoothstep(stack.r * 0.25, stack.r * 1.15, sd + warp * 0.25);
      if (mask > 0.001) {
        const peakY = -0.6 + Math.pow(mask, 0.82) * stack.h + micro * 0.45;
        y = Math.max(y, peakY);
      }
    }
    return clamp(y, DEEP_SEA_ELEVATION, 5.2);
  }

  if (biome.terrainProfile === 'shoal_ring') {
    // Shallow shipwreck sandbar ringed by low tidal boulders
    const shelf = 1.0 - smoothstep(18.0, 32.0, dist + warp * 0.5);
    let y = DEEP_SEA_ELEVATION + shelf * 3.95;
    const bar = 1.0 - smoothstep(5.5, 14.5, dist + warp * 0.4);
    y = Math.max(y, -1.0 + bar * 1.95 + micro * 0.35);
    for (const stack of profileParams.stacks) {
      const sd = Math.hypot(wx - stack.x, wz - stack.z);
      const m = 1.0 - smoothstep(1.5, stack.r, sd);
      y = Math.max(y, -0.8 + m * stack.h);
    }
    return clamp(y, DEEP_SEA_ELEVATION, 2.8);
  }

  if (biome.terrainProfile === 'wonder_monolith') {
    // Ancient sanctuary plateau + dramatic sea monolith ridge
    const r = 24.0;
    const eff = Math.max(0, dist + warp * 0.65);
    const shelf = 1.0 - smoothstep(r, r + 13.0, eff);
    const land = 1.0 - smoothstep(r * 0.62, r + 1.0, eff);
    let y = DEEP_SEA_ELEVATION + shelf * 4.0 + land * 2.8;
    // Flat ruin platform at center (+2.6m)
    const plat = 1.0 - smoothstep(6.0, 12.0, dist);
    y = y * (1.0 - plat) + 2.6 * plat;
    // Sculpted northern monolith spire
    const monoD = Math.hypot(wx - centerX, wz - (centerZ - 11.5));
    const monoM = 1.0 - smoothstep(2.0, 9.5, monoD);
    y = Math.max(y, 2.2 + monoM * 5.6 + micro * 0.5);
    return clamp(y, DEEP_SEA_ELEVATION, 8.8);
  }

  return DEEP_SEA_ELEVATION;
}

/**
 * Generates deterministic harvestable resource nodes inside chunk `(cx, cz)`.
 */
function populateChunkResources({
  chunkData,
  biome,
  rng,
  centerX,
  centerZ,
  searchRadius,
  dockAnchor,
  landmarkSpec,
  distanceTier,
}) {
  const resources = [];
  const placedPositions = [];
  const padMargin = 2.6;
  const minSpacing = 3.1;
  const boundMinX = chunkData.minX + 4.5;
  const boundMaxX = chunkData.minX + CHUNK_SIZE - 4.5;
  const boundMinZ = chunkData.minZ + 4.5;
  const boundMaxZ = chunkData.minZ + CHUNK_SIZE - 4.5;

  const isTooClose = (wx, wz) => {
    if (wx < boundMinX || wx > boundMaxX || wz < boundMinZ || wz > boundMaxZ) return true;
    if (dockAnchor) {
      if (Math.hypot(wx - dockAnchor.x, wz - dockAnchor.z) < dockAnchor.padRadius + padMargin) return true;
      if (Math.hypot(wx - dockAnchor.approachX, wz - dockAnchor.approachZ) < 8.0) return true;
    }
    if (landmarkSpec) {
      if (Math.hypot(wx - landmarkSpec.x, wz - landmarkSpec.z) < landmarkSpec.padRadius + padMargin) return true;
    }
    for (const p of placedPositions) {
      if (Math.hypot(wx - p.x, wz - p.z) < minSpacing) return true;
    }
    return false;
  };

  const makeDrops = (def) =>
    def.drops.map((d) => {
      const span = Math.max(0, d.max - d.min);
      const base = d.min + Math.floor(rng() * (span + 1));
      const bonus = rng() < distanceTier.yieldBonusChance ? 1 : 0;
      return { itemId: d.itemId, qty: base + bonus };
    });

  // Open sea chunks spawn floating driftwood & salvage crates directly on the ocean surface
  if (biome.id === 'open_sea') {
    const driftCount = 1 + Math.floor(rng() * 3); // 1-3 floating pickups
    for (let i = 0; i < driftCount; i++) {
      const nodeKind = rng() < 0.25 ? 'salvage_crate' : 'driftwood_pile';
      const def = getResourceNodeDef(nodeKind);
      const wx = chunkData.minX + 16 + rng() * (CHUNK_SIZE - 32);
      const wz = chunkData.minZ + 16 + rng() * (CHUNK_SIZE - 32);
      const id = `${chunkData.chunkKey}:node_${resources.length}_${nodeKind}`;
      resources.push({
        id,
        nodeId: id,
        chunkKey: chunkData.chunkKey,
        nodeKind: def.nodeKind,
        resourceType: def.resourceType,
        nameZh: def.nameZh,
        tool: def.tool,
        drops: makeDrops(def),
        maxHp: def.maxHp,
        regrowDays: def.regrowDays,
        visualKind: def.visualKind,
        colorHex: def.colorHex,
        x: Math.round(wx * 100) / 100,
        y: 0.0,
        z: Math.round(wz * 100) / 100,
        scale: 0.9 + rng() * 0.28,
        rotY: rng() * Math.PI * 2,
        floating: true,
      });
    }
    return resources;
  }

  // Build ordered placement queue from guaranteed biome nodes + extra distance-scaled nodes
  const spawnQueue = [];
  for (const entry of biome.guaranteedNodes || []) {
    for (let i = 0; i < entry.count; i++) {
      spawnQueue.push(entry.nodeKind);
    }
  }
  const extraPool = biome.resources || [];
  const extraCount = extraPool.length > 0 ? Math.floor(2 + rng() * 4) : 0;
  for (let i = 0; i < extraCount; i++) {
    spawnQueue.push(extraPool[Math.floor(rng() * extraPool.length)]);
  }

  for (const nodeKind of spawnQueue) {
    const def = getResourceNodeDef(nodeKind);
    const isCoastal =
      nodeKind === 'clay_bank' ||
      nodeKind === 'seashell_bed' ||
      nodeKind === 'kelp_cluster' ||
      nodeKind === 'driftwood_pile' ||
      nodeKind === 'salvage_crate';

    let chosen = null;
    for (let attempt = 0; attempt < 65; attempt++) {
      const angle = rng() * Math.PI * 2;
      const rNorm = Math.sqrt(rng());
      const dist = rNorm * searchRadius;
      const wx = centerX + Math.cos(angle) * dist;
      const wz = centerZ + Math.sin(angle) * dist;

      if (isTooClose(wx, wz)) continue;
      const y = sampleChunkHeight(chunkData, wx, wz);

      // Prefer coastal elevation band first for coastal nodes, then relax if needed
      const minY = isCoastal ? (attempt < 40 ? 0.12 : 0.05) : (attempt < 45 ? 0.45 : 0.18);
      const maxY = isCoastal && attempt < 40 ? 2.4 : 15.0;
      if (y < minY || y > maxY) continue;

      chosen = { wx, wz, y };
      break;
    }

    if (!chosen) continue;

    placedPositions.push({ x: chosen.wx, z: chosen.wz });
    const id = `${chunkData.chunkKey}:node_${resources.length}_${nodeKind}`;
    resources.push({
      id,
      nodeId: id,
      chunkKey: chunkData.chunkKey,
      nodeKind: def.nodeKind,
      resourceType: def.resourceType,
      nameZh: def.nameZh,
      tool: def.tool,
      drops: makeDrops(def),
      maxHp: def.maxHp,
      regrowDays: def.regrowDays,
      visualKind: def.visualKind,
      colorHex: def.colorHex,
      x: Math.round(chosen.wx * 100) / 100,
      y: Math.round(chosen.y * 100) / 100,
      z: Math.round(chosen.wz * 100) / 100,
      scale: 0.85 + rng() * 0.35,
      rotY: rng() * Math.PI * 2,
      floating: false,
    });
  }

  return resources;
}

/**
 * Populates deterministic navigable-water fish spawn pools for chunk `(cx, cz)`.
 */
function populateFishSpawns(chunkData, biome, rng, distanceTier) {
  const spawns = [];
  const count = biome.id === 'open_sea' ? 3 : 2;
  const pool = biome.fishPool || ['mackerel', 'seabass'];

  for (let i = 0; i < count; i++) {
    for (let attempt = 0; attempt < 24; attempt++) {
      const wx = chunkData.minX + 12 + rng() * (CHUNK_SIZE - 24);
      const wz = chunkData.minZ + 12 + rng() * (CHUNK_SIZE - 24);
      const y = sampleChunkHeight(chunkData, wx, wz);
      if (y > -0.75) continue;

      spawns.push({
        id: `${chunkData.chunkKey}:fish_${i}`,
        x: Math.round(wx * 100) / 100,
        y: Math.round(Math.max(y + 0.45, -1.6) * 100) / 100,
        z: Math.round(wz * 100) / 100,
        radius: 6.0 + rng() * 4.5,
        speciesPool: [...pool],
        tier: distanceTier.tier,
        rarityMultiplier: distanceTier.rarityMultiplier,
      });
      break;
    }
  }
  return spawns;
}

/**
 * Pure deterministic chunk generator.
 *
 * Returns:
 * `{ cx, cz, chunkKey, biomeId, category, islandId, islandNameZh, isCore, hasLand,
 *    minElevation, maxElevation, distanceTier, worldOriginX, worldOriginZ, minX, minZ,
 *    chunkSize, gridRes, heightField: Float32Array, resources, dockAnchor, landmarkSpec, fishSpawns }`
 */
export function generateChunk(worldSeed, cx, cz, options = {}) {
  const seed = normalizeWorldSeed(worldSeed);
  const ix = cx | 0;
  const iz = cz | 0;
  const key = chunkKey(ix, iz);
  const gridRes = Math.max(9, Math.min(129, Number(options.gridRes) || DEFAULT_GRID_RES));

  const worldOriginX = ix * CHUNK_SIZE;
  const worldOriginZ = iz * CHUNK_SIZE;
  const minX = worldOriginX - HALF_CHUNK_SIZE;
  const minZ = worldOriginZ - HALF_CHUNK_SIZE;
  const chunkDist = Math.hypot(worldOriginX, worldOriginZ);
  const distanceTier = getDistanceTier(chunkDist);

  // ---------------------------------------------------------------------------
  // 1. Core 3x3 Stillwater Bay chunks (`|cx| <= 1 && |cz| <= 1`): stub metadata only
  // ---------------------------------------------------------------------------
  if (isCoreChunk(ix, iz)) {
    const heightField = new Float32Array(gridRes * gridRes);
    heightField.fill(DEEP_SEA_ELEVATION);
    return {
      seed,
      cx: ix,
      cz: iz,
      chunkKey: key,
      chunkSize: CHUNK_SIZE,
      worldOriginX,
      worldOriginZ,
      minX,
      minZ,
      biomeId: 'stillwater_bay',
      category: 'core',
      islandId: 'stillwater_bay',
      islandNameZh: '静水湾',
      isCore: true,
      hasLand: true,
      minElevation: DEEP_SEA_ELEVATION,
      maxElevation: 0,
      distanceTier,
      gridRes,
      heightField,
      resources: [],
      dockAnchor: null,
      landmarkSpec: null,
      fishSpawns: [],
    };
  }

  // ---------------------------------------------------------------------------
  // 2. Classify chunk: Middle-Ring Island, Guaranteed Stepping-Stone, or Outer Hash
  // ---------------------------------------------------------------------------
  const layout = getMiddleRingLayout(seed);
  const middleIsland = layout.islandByChunkKey.get(key) || null;
  const steppingStone = middleIsland ? null : layout.steppingStoneByChunkKey.get(key) || null;

  let biomeId;
  let category;
  let islandId = null;
  let islandNameZh = null;

  if (middleIsland) {
    biomeId = middleIsland.biomeId;
    category = 'middle_island';
    islandId = middleIsland.id;
    islandNameZh = middleIsland.nameZh;
  } else if (steppingStone) {
    biomeId = steppingStone.biomeId;
    category = 'stepping_stone';
    islandId = steppingStone.id;
    islandNameZh = steppingStone.nameZh;
  } else {
    const outer = resolveOuterChunkBiome(seed, ix, iz, chunkDist);
    biomeId = outer.biomeId;
    category = outer.category;
    if (category !== 'open_sea') {
      islandId = `${biomeId}_${ix}_${iz}`;
      islandNameZh = outer.biome.nameZh;
    }
  }

  const biome = getBiomeDef(biomeId);
  const rng = createChunkRng(seed, ix, iz, 303);
  const seedOffset = (seed % 9973) * 0.013 + ix * 3.17 - iz * 2.41;

  // ---------------------------------------------------------------------------
  // 3. Plan Dock Anchor, Landmark Pad, and Island Geometry Parameters
  // ---------------------------------------------------------------------------
  let dockAnchor = null;
  let landmarkSpec = null;
  let centerX = worldOriginX;
  let centerZ = worldOriginZ;
  let searchRadius = 42;
  let profileParams = null;

  if (middleIsland) {
    centerX = middleIsland.x;
    centerZ = middleIsland.z;
    searchRadius = (middleIsland.radius || 43) * 0.94;

    const cosD = Math.cos(middleIsland.dockAngleRad);
    const sinD = Math.sin(middleIsland.dockAngleRad);
    const dockDist = (middleIsland.radius || 43) * 0.78;
    const dockX = Math.round((centerX + cosD * dockDist) * 100) / 100;
    const dockZ = Math.round((centerZ + sinD * dockDist) * 100) / 100;
    const approachX = Math.round((centerX + cosD * (dockDist + 13.5)) * 100) / 100;
    const approachZ = Math.round((centerZ + sinD * (dockDist + 13.5)) * 100) / 100;

    dockAnchor = {
      id: `dock_${middleIsland.id}`,
      islandId: middleIsland.id,
      nameZh: `${middleIsland.nameZh}码头`,
      x: dockX,
      y: 0.55,
      z: dockZ,
      rotY: Math.atan2(cosD, sinD),
      padRadius: 6.2,
      approachX,
      approachZ,
    };

    const lmDist = (middleIsland.radius || 43) * 0.2;
    const lmX = Math.round((centerX + cosD * lmDist) * 100) / 100;
    const lmZ = Math.round((centerZ + sinD * lmDist) * 100) / 100;
    const lmY = biomeId === 'whitecliff_isle' ? 2.6 : 2.4;

    landmarkSpec = {
      id: middleIsland.landmarkId,
      islandId: middleIsland.id,
      nameZh: middleIsland.landmarkNameZh,
      kind: biome.landmarkKind || 'timber_lodge',
      x: lmX,
      y: lmY,
      z: lmZ,
      rotY: Math.atan2(cosD, sinD),
      padRadius: 7.2,
      accentHex: biome.accentHex || 0xe2c799,
    };
  } else if (biomeId !== 'open_sea') {
    if (steppingStone) {
      centerX = steppingStone.x;
      centerZ = steppingStone.z;
    } else {
      centerX = worldOriginX + (rng() * 2 - 1) * 10;
      centerZ = worldOriginZ + (rng() * 2 - 1) * 10;
    }

    const rot = rng() * Math.PI * 2;
    const stacks = [];
    const stackCount = biome.terrainProfile === 'reef_stacks' ? 4 : 3;
    for (let s = 0; s < stackCount; s++) {
      const a = rot + (s / stackCount) * Math.PI * 2 + (rng() - 0.5) * 0.5;
      const sr = 9.0 + rng() * 9.5;
      stacks.push({
        x: centerX + Math.cos(a) * sr,
        z: centerZ + Math.sin(a) * sr,
        r: 5.5 + rng() * 4.5,
        h: biome.terrainProfile === 'reef_stacks' ? 2.8 + rng() * 2.1 : 1.5 + rng() * 1.1,
      });
    }
    profileParams = {
      rot,
      radiusX: 21 + rng() * 7,
      radiusZ: 14 + rng() * 6,
      stacks,
    };
    searchRadius = biomeId === 'coconut_sandbar' ? 26 : 24;

    // Small landing beach / ruin anchor for outer sea wonders and stepping stones
    if (biomeId === 'sea_wonder') {
      const dockAngle = Math.atan2(-centerZ, -centerX);
      const cosD = Math.cos(dockAngle);
      const sinD = Math.sin(dockAngle);
      dockAnchor = {
        id: `dock_${islandId}`,
        islandId,
        nameZh: '古海遗迹泊位',
        x: Math.round((centerX + cosD * 19.0) * 100) / 100,
        y: 0.5,
        z: Math.round((centerZ + sinD * 19.0) * 100) / 100,
        rotY: Math.atan2(cosD, sinD),
        padRadius: 4.5,
        approachX: Math.round((centerX + cosD * 27.0) * 100) / 100,
        approachZ: Math.round((centerZ + sinD * 27.0) * 100) / 100,
      };
      landmarkSpec = {
        id: `beacon_${islandId}`,
        islandId,
        nameZh: '古代群岛遗迹灯塔',
        kind: 'ancient_beacon',
        x: Math.round(centerX * 100) / 100,
        y: 2.6,
        z: Math.round(centerZ * 100) / 100,
        rotY: dockAnchor.rotY,
        padRadius: 5.2,
        accentHex: biome.accentHex,
      };
    }
  }

  // ---------------------------------------------------------------------------
  // 4. Fill Float32Array heightField (row-major: idx = iz * gridRes + ix)
  // ---------------------------------------------------------------------------
  const heightField = new Float32Array(gridRes * gridRes);
  const step = CHUNK_SIZE / (gridRes - 1);
  let minElevation = Infinity;
  let maxElevation = -Infinity;

  for (let gz = 0; gz < gridRes; gz++) {
    const wz = minZ + gz * step;
    const lz = wz - worldOriginZ;
    const rowOff = gz * gridRes;

    for (let gx = 0; gx < gridRes; gx++) {
      const wx = minX + gx * step;
      const lx = wx - worldOriginX;

      let h;
      if (middleIsland) {
        h = evaluateMiddleIslandHeight(wx, wz, middleIsland, biome, dockAnchor, landmarkSpec, seedOffset);
      } else {
        h = evaluateOuterTerrainHeight(wx, wz, centerX, centerZ, biome, profileParams, seedOffset);
      }

      // Smoothly taper chunk edges to DEEP_SEA_ELEVATION (-4.9m) for zero inter-chunk seams
      const edgeW = chunkEdgeMask(lx, lz);
      h = DEEP_SEA_ELEVATION + (h - DEEP_SEA_ELEVATION) * edgeW;

      heightField[rowOff + gx] = h;
      if (h < minElevation) minElevation = h;
      if (h > maxElevation) maxElevation = h;
    }
  }

  const chunkData = {
    seed,
    cx: ix,
    cz: iz,
    chunkKey: key,
    chunkSize: CHUNK_SIZE,
    worldOriginX,
    worldOriginZ,
    minX,
    minZ,
    biomeId,
    category,
    islandId,
    islandNameZh,
    isCore: false,
    hasLand: maxElevation > 0.15,
    minElevation: Math.round(minElevation * 1000) / 1000,
    maxElevation: Math.round(maxElevation * 1000) / 1000,
    distanceTier,
    gridRes,
    heightField,
    resources: [],
    dockAnchor,
    landmarkSpec,
    fishSpawns: [],
  };

  // ---------------------------------------------------------------------------
  // 5. Populate Harvestable Resources & Navigable Fish Spawns
  // ---------------------------------------------------------------------------
  const resRng = createChunkRng(seed, ix, iz, 404);
  chunkData.resources = populateChunkResources({
    chunkData,
    biome,
    rng: resRng,
    centerX,
    centerZ,
    searchRadius,
    dockAnchor,
    landmarkSpec,
    distanceTier,
  });

  const fishRng = createChunkRng(seed, ix, iz, 505);
  chunkData.fishSpawns = populateFishSpawns(chunkData, biome, fishRng, distanceTier);

  return chunkData;
}

export default generateChunk;
