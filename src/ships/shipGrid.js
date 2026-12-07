/**
 * YOIsland (YourOwnIsland) v4.0-alpha — M3 0.5m Modular Ship Grid, Structural Validator,
 * Crafting Cost/Refund Calculator & `YOISLAND_SHIP:` Blueprint Share Codec.
 *
 * Pure ESM with zero DOM / Three.js dependency so it runs identically in browser & Node tests.
 */

import { fnv1aHex } from '../core/saveCodec.js';
import {
  SHIP_CELL_SIZE,
  SHIPYARD_TIERS,
  SHIP_MODULES_BY_ID,
  getShipModule,
  getShipyardTierSpec,
} from './shipModules.js';

export const SHIP_CODE_PREFIX = 'YOISLAND_SHIP:';
export const DEFAULT_SHIP_NAME = '静水小船';
export const MAX_SHIP_NAME_LEN = 20;

export function cellKey(gx, gz, layer) {
  return `${gx},${gz},${layer}`;
}

export function sanitizeShipName(raw) {
  if (typeof raw !== 'string') return DEFAULT_SHIP_NAME;
  const cleaned = raw
    .replace(/[<>&"'`\r\n\t]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_SHIP_NAME_LEN);
  return cleaned || DEFAULT_SHIP_NAME;
}

function bytesToBase64Url(bytes) {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlToBytes(b64url) {
  const padded = b64url.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((b64url.length + 3) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

/**
 * Normalizes a `ShipGrid` instance, blueprint object, or compact serialized payload
 * into a canonical `{ version, name, tier, modules }` plain object.
 */
export function normalizeShipDesign(input) {
  if (!input || typeof input !== 'object') {
    return { version: 1, name: DEFAULT_SHIP_NAME, tier: 1, modules: [] };
  }
  if (typeof input.toBlueprint === 'function') {
    return input.toBlueprint();
  }
  const tier = SHIPYARD_TIERS[Number(input.tier)] ? Number(input.tier) : 1;
  const name = sanitizeShipName(input.name);
  const rawList = Array.isArray(input.modules)
    ? input.modules
    : Array.isArray(input.m)
      ? input.m
      : [];

  const modules = [];
  for (const item of rawList) {
    if (Array.isArray(item) && item.length >= 4) {
      modules.push({
        gx: Number(item[0]),
        gz: Number(item[1]),
        layer: Number(item[2]),
        moduleId: String(item[3]),
      });
    } else if (item && typeof item === 'object') {
      modules.push({
        gx: Number(item.gx),
        gz: Number(item.gz),
        layer: Number(item.layer),
        moduleId: String(item.moduleId),
      });
    }
  }
  return {
    version: 1,
    name,
    tier,
    modules,
  };
}

/**
 * Computes the sternmost gz coordinate among valid rudder-supporting base modules
 * (`wood_hull` or `raft_plank`). Returns `null` if none exist.
 */
function findSternBaseGz(baseMap) {
  let minGz = Infinity;
  for (const entry of baseMap.values()) {
    if (entry.moduleId === 'wood_hull' || entry.moduleId === 'raft_plank') {
      if (entry.gz < minGz) minGz = entry.gz;
    }
  }
  return Number.isFinite(minGz) ? minGz : null;
}

/**
 * Checks whether all Layer 0 base cells form a single 4-way connected component.
 */
function checkBaseConnectivity(baseMap) {
  const entries = [...baseMap.values()];
  if (entries.length <= 1) {
    return { connected: true, visitedCount: entries.length, totalCount: entries.length };
  }
  const visited = new Set();
  const queue = [entries[0]];
  visited.add(cellKey(entries[0].gx, entries[0].gz, 0));

  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];

  while (queue.length > 0) {
    const cur = queue.shift();
    for (const [dx, dz] of dirs) {
      const k = cellKey(cur.gx + dx, cur.gz + dz, 0);
      if (baseMap.has(k) && !visited.has(k)) {
        visited.add(k);
        queue.push(baseMap.get(k));
      }
    }
  }

  return {
    connected: visited.size === entries.length,
    visitedCount: visited.size,
    totalCount: entries.length,
  };
}

/**
 * Validates a single Layer 1 deck/mast/stern module against the Layer 0 base map.
 */
function validateDeckPlacementOnBase(gx, gz, moduleId, baseMap, sternGz) {
  const spec = getShipModule(moduleId);
  if (!spec) {
    return { ok: false, code: 'UNKNOWN_MODULE', reason: `未知模块：${moduleId}` };
  }
  if (spec.layer !== 1) {
    return { ok: false, code: 'WRONG_LAYER', reason: `${spec.nameZh} 必须摆放在第 0 层` };
  }

  const baseUnder = baseMap.get(cellKey(gx, gz, 0));
  if (!baseUnder) {
    return { ok: false, code: 'NO_BASE_UNDER_DECK', reason: `${spec.nameZh} 必须压在底层模块上方` };
  }

  if (baseUnder.moduleId === 'pontoon') {
    return { ok: false, code: 'PONTOON_NO_DECK', reason: '浮筒仅提供浮力，不可摆放任何甲板设施' };
  }

  if (spec.id === 'small_sail') {
    if (baseUnder.moduleId !== 'wood_hull') {
      return { ok: false, code: 'MAST_REQUIRES_WOOD_HULL', reason: '小帆桅杆必须落在木船体格上' };
    }
    return { ok: true };
  }

  if (spec.id === 'rudder') {
    if (!spec.allowedBases.includes(baseUnder.moduleId)) {
      return { ok: false, code: 'RUDDER_INVALID_BASE', reason: '舵必须安装在木船体格或木筏板的船尾边缘' };
    }
    const hasBaseBehind = baseMap.has(cellKey(gx, gz - 1, 0));
    if (hasBaseBehind || sternGz === null || gz !== sternGz) {
      return { ok: false, code: 'RUDDER_MUST_BE_STERN', reason: '舵必须吸附在船尾最外边缘' };
    }
    return { ok: true };
  }

  if (spec.allowedBases && !spec.allowedBases.includes(baseUnder.moduleId)) {
    const allowedText = spec.allowedBases
      .map((id) => getShipModule(id)?.nameZh || id)
      .join('或');
    return {
      ok: false,
      code: 'REQUIRES_WOOD_HULL',
      reason: `${spec.nameZh} 必须安放在${allowedText}上`,
    };
  }

  return { ok: true };
}

/**
 * Pure structural validator for any ship design or `ShipGrid`.
 * Returns `{ valid, errors, baseCount, deckCount, sternGz, tierSpec }`.
 */
export function validateShipDesign(input) {
  const design = normalizeShipDesign(input);
  const tierSpec = getShipyardTierSpec(design.tier);
  const errors = [];
  const baseMap = new Map();
  const deckMap = new Map();
  const seenKeys = new Set();

  for (const mod of design.modules) {
    const spec = getShipModule(mod.moduleId);
    if (!spec) {
      errors.push({ code: 'UNKNOWN_MODULE', module: mod, reason: `未知模块：${mod.moduleId}` });
      continue;
    }
    if (!Number.isInteger(mod.gx) || !Number.isInteger(mod.gz) || !Number.isInteger(mod.layer)) {
      errors.push({ code: 'INVALID_COORDS', module: mod, reason: '模块网格坐标必须为整数' });
      continue;
    }
    if (mod.gx < 0 || mod.gx >= tierSpec.width || mod.gz < 0 || mod.gz >= tierSpec.length) {
      errors.push({
        code: 'OUT_OF_BOUNDS',
        module: mod,
        reason: `${spec.nameZh} 超出${tierSpec.nameZh}（${tierSpec.width}×${tierSpec.length}）范围`,
      });
      continue;
    }
    if (mod.layer !== spec.layer) {
      errors.push({
        code: 'WRONG_LAYER',
        module: mod,
        reason: `${spec.nameZh} 所在层级（${mod.layer}）不正确，应为第 ${spec.layer} 层`,
      });
      continue;
    }
    const k = cellKey(mod.gx, mod.gz, mod.layer);
    if (seenKeys.has(k)) {
      errors.push({
        code: 'DUPLICATE_CELL',
        module: mod,
        reason: `网格 (${mod.gx}, ${mod.gz}, L${mod.layer}) 存在重复模块`,
      });
      continue;
    }
    seenKeys.add(k);
    if (mod.layer === 0) {
      baseMap.set(k, mod);
    } else {
      deckMap.set(k, mod);
    }
  }

  if (baseMap.size === 0) {
    errors.push({ code: 'EMPTY_BASE', reason: '船体底层为空，请至少放置 1 格底层模块' });
  } else {
    const conn = checkBaseConnectivity(baseMap);
    if (!conn.connected) {
      errors.push({
        code: 'BASE_DISCONNECTED',
        reason: `底层模块未四向连通（仅连通 ${conn.visitedCount}/${conn.totalCount} 格）`,
      });
    }
  }

  const sternGz = findSternBaseGz(baseMap);
  for (const mod of deckMap.values()) {
    const check = validateDeckPlacementOnBase(mod.gx, mod.gz, mod.moduleId, baseMap, sternGz);
    if (!check.ok) {
      errors.push({ code: check.code, module: mod, reason: check.reason });
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    baseCount: baseMap.size,
    deckCount: deckMap.size,
    sternGz,
    tierSpec,
  };
}

/**
 * Computes total crafting material costs `{ [materialId]: count }` for a ship design.
 */
export function computeDesignCost(input) {
  const design = normalizeShipDesign(input);
  const totals = {};
  for (const mod of design.modules) {
    const spec = getShipModule(mod.moduleId);
    if (!spec || !spec.materials) continue;
    for (const [matId, qty] of Object.entries(spec.materials)) {
      totals[matId] = (totals[matId] || 0) + qty;
    }
  }
  return totals;
}

/**
 * Computes crafting cost & 100% refund diff when modifying `prevDesign` -> `nextDesign`.
 * Returns `{ consume, refund, net, prevCost, nextCost }`.
 */
export function computeCostDiff(prevDesign, nextDesign) {
  const prevCost = prevDesign ? computeDesignCost(prevDesign) : {};
  const nextCost = nextDesign ? computeDesignCost(nextDesign) : {};
  const allMats = new Set([...Object.keys(prevCost), ...Object.keys(nextCost)]);

  const consume = {};
  const refund = {};
  const net = {};

  for (const matId of allMats) {
    const diff = (nextCost[matId] || 0) - (prevCost[matId] || 0);
    if (diff > 0) {
      consume[matId] = diff;
      net[matId] = diff;
    } else if (diff < 0) {
      refund[matId] = -diff;
      net[matId] = diff;
    }
  }

  return { consume, refund, net, prevCost, nextCost };
}

/**
 * Interactive 0.5m Modular Ship Grid builder with live structural validation.
 */
export class ShipGrid {
  constructor({ tier = 1, name = DEFAULT_SHIP_NAME, modules = [] } = {}) {
    const spec = getShipyardTierSpec(tier);
    this.tier = spec.tier;
    this.width = spec.width;
    this.length = spec.length;
    this.cellSize = SHIP_CELL_SIZE;
    this.name = sanitizeShipName(name);
    this.cells = new Map(); // cellKey -> { gx, gz, layer, moduleId }

    if (Array.isArray(modules) && modules.length > 0) {
      this.loadModules(modules);
    }
  }

  setTier(tier) {
    const spec = getShipyardTierSpec(tier);
    this.tier = spec.tier;
    this.width = spec.width;
    this.length = spec.length;
    // Prune any out-of-bounds cells when downsizing shipyard tier
    for (const [k, mod] of this.cells.entries()) {
      if (mod.gx < 0 || mod.gx >= this.width || mod.gz < 0 || mod.gz >= this.length) {
        this.cells.delete(k);
      }
    }
    return this;
  }

  setName(name) {
    this.name = sanitizeShipName(name);
    return this;
  }

  clear() {
    this.cells.clear();
    return this;
  }

  loadModules(modules) {
    this.cells.clear();
    const norm = normalizeShipDesign({ tier: this.tier, name: this.name, modules });
    for (const mod of norm.modules) {
      if (!SHIP_MODULES_BY_ID[mod.moduleId]) continue;
      if (!Number.isInteger(mod.gx) || !Number.isInteger(mod.gz)) continue;
      if (mod.gx < 0 || mod.gx >= this.width || mod.gz < 0 || mod.gz >= this.length) continue;
      const spec = SHIP_MODULES_BY_ID[mod.moduleId];
      const layer = Number.isInteger(mod.layer) ? mod.layer : spec.layer;
      this.cells.set(cellKey(mod.gx, mod.gz, layer), {
        gx: mod.gx,
        gz: mod.gz,
        layer,
        moduleId: mod.moduleId,
      });
    }
    return this;
  }

  getModule(gx, gz, layer) {
    return this.cells.get(cellKey(gx, gz, layer)) || null;
  }

  getBaseMap() {
    const map = new Map();
    for (const [k, mod] of this.cells.entries()) {
      if (mod.layer === 0) map.set(k, mod);
    }
    return map;
  }

  getAllModules() {
    return [...this.cells.values()].sort(
      (a, b) => a.layer - b.layer || a.gz - b.gz || a.gx - b.gx
    );
  }

  getSternEdgeCells() {
    const baseMap = this.getBaseMap();
    const sternGz = findSternBaseGz(baseMap);
    if (sternGz === null) return [];
    const cells = [];
    for (const mod of baseMap.values()) {
      if (
        mod.gz === sternGz &&
        (mod.moduleId === 'wood_hull' || mod.moduleId === 'raft_plank') &&
        !baseMap.has(cellKey(mod.gx, mod.gz - 1, 0))
      ) {
        cells.push({ gx: mod.gx, gz: mod.gz });
      }
    }
    return cells.sort((a, b) => a.gx - b.gx);
  }

  /**
   * Snaps a rudder click at column `gx` onto the valid stern edge cell for that column
   * (or the nearest valid stern edge column if `gx` has no stern base).
   */
  snapRudderCoord(gx) {
    const sternCells = this.getSternEdgeCells();
    if (sternCells.length === 0) return null;
    const exact = sternCells.find((c) => c.gx === gx);
    if (exact) return exact;
    let best = sternCells[0];
    let bestDist = Math.abs(best.gx - gx);
    for (const c of sternCells) {
      const d = Math.abs(c.gx - gx);
      if (d < bestDist) {
        best = c;
        bestDist = d;
      }
    }
    return best;
  }

  /**
   * Checks whether `moduleId` can be legally placed at `(gx, gz)` on its target layer.
   */
  canPlaceModule(gx, gz, moduleId, { allowDisconnected = false } = {}) {
    const spec = getShipModule(moduleId);
    if (!spec) {
      return { ok: false, code: 'UNKNOWN_MODULE', reason: `未知模块：${moduleId}` };
    }
    if (!Number.isInteger(gx) || !Number.isInteger(gz)) {
      return { ok: false, code: 'INVALID_COORDS', reason: '坐标必须为整数' };
    }
    if (gx < 0 || gx >= this.width || gz < 0 || gz >= this.length) {
      return {
        ok: false,
        code: 'OUT_OF_BOUNDS',
        reason: `超出造船台范围（${this.width}×${this.length}）`,
      };
    }

    const baseMap = this.getBaseMap();

    if (spec.layer === 0) {
      // If replacing a base under an existing deck module, verify deck compatibility!
      const deckAbove = this.getModule(gx, gz, 1);
      if (deckAbove) {
        const nextBaseMap = new Map(baseMap);
        nextBaseMap.set(cellKey(gx, gz, 0), { gx, gz, layer: 0, moduleId });
        const nextSternGz = findSternBaseGz(nextBaseMap);
        const deckCheck = validateDeckPlacementOnBase(
          gx,
          gz,
          deckAbove.moduleId,
          nextBaseMap,
          nextSternGz
        );
        if (!deckCheck.ok) {
          return {
            ok: false,
            code: deckCheck.code,
            reason: `上方已有${getShipModule(deckAbove.moduleId)?.nameZh || deckAbove.moduleId}，${deckCheck.reason}`,
          };
        }
      }

      // Check 4-way connectivity with existing Layer 0 modules
      if (!allowDisconnected && baseMap.size > 0 && !baseMap.has(cellKey(gx, gz, 0))) {
        const hasNeighbor =
          baseMap.has(cellKey(gx + 1, gz, 0)) ||
          baseMap.has(cellKey(gx - 1, gz, 0)) ||
          baseMap.has(cellKey(gx, gz + 1, 0)) ||
          baseMap.has(cellKey(gx, gz - 1, 0));
        if (!hasNeighbor) {
          return {
            ok: false,
            code: 'BASE_DISCONNECTED',
            reason: '底层模块必须与现有船体四向相连',
          };
        }
      }

      // If placing a new base module behind an existing rudder, warn/reject unless deck rudder moved
      const existingRudderAhead = this.getModule(gx, gz + 1, 1);
      if (existingRudderAhead && existingRudderAhead.moduleId === 'rudder') {
        return {
          ok: false,
          code: 'RUDDER_BLOCKED_BY_BASE',
          reason: '前方装有船尾舵，请先拆下舵再向船尾扩建',
        };
      }

      return { ok: true, layer: 0 };
    }

    // Layer 1 placement check
    const sternGz = findSternBaseGz(baseMap);
    const check = validateDeckPlacementOnBase(gx, gz, moduleId, baseMap, sternGz);
    if (!check.ok) return check;
    return { ok: true, layer: 1 };
  }

  /**
   * Places a module at `(gx, gz)`.
   * Pass `{ snapRudder: true }` to auto-snap `rudder` clicks to the column's stern edge.
   * Pass `{ allowDisconnected: true }` for freehand editing (still validated by `validate()`).
   */
  placeModule(gx, gz, moduleId, { allowDisconnected = false, snapRudder = false } = {}) {
    let targetGx = gx;
    let targetGz = gz;

    if (moduleId === 'rudder' && snapRudder) {
      const snapped = this.snapRudderCoord(gx);
      if (snapped) {
        targetGx = snapped.gx;
        targetGz = snapped.gz;
      }
    }

    const check = this.canPlaceModule(targetGx, targetGz, moduleId, { allowDisconnected });
    if (!check.ok) {
      return { ok: false, code: check.code, reason: check.reason };
    }

    const spec = getShipModule(moduleId);
    const k = cellKey(targetGx, targetGz, spec.layer);
    const prev = this.cells.get(k) || null;
    const entry = { gx: targetGx, gz: targetGz, layer: spec.layer, moduleId };
    this.cells.set(k, entry);
    return { ok: true, placed: entry, replaced: prev };
  }

  /**
   * Removes module at `(gx, gz, layer)`.
   * Removing a Layer 0 base module automatically removes any deck module stacked on top of it
   * so no floating orphan deck pieces remain, returning all removed entries for 100% refund!
   */
  removeModule(gx, gz, layer) {
    const k = cellKey(gx, gz, layer);
    const existing = this.cells.get(k);
    if (!existing) {
      return { ok: false, removed: [] };
    }
    const removed = [existing];
    this.cells.delete(k);

    if (layer === 0) {
      const aboveKey = cellKey(gx, gz, 1);
      const above = this.cells.get(aboveKey);
      if (above) {
        this.cells.delete(aboveKey);
        removed.push(above);
      }
    }

    return { ok: true, removed };
  }

  validate() {
    return validateShipDesign(this.toBlueprint());
  }

  getCost() {
    return computeDesignCost(this.toBlueprint());
  }

  diffCostFrom(prevDesign) {
    return computeCostDiff(prevDesign, this.toBlueprint());
  }

  toBlueprint() {
    return {
      version: 1,
      name: this.name,
      tier: this.tier,
      modules: this.getAllModules().map((m) => ({
        gx: m.gx,
        gz: m.gz,
        layer: m.layer,
        moduleId: m.moduleId,
      })),
    };
  }

  clone() {
    return createShipGrid(this.toBlueprint());
  }
}

export function createShipGrid(blueprint = {}) {
  const norm = normalizeShipDesign(blueprint);
  return new ShipGrid({
    tier: norm.tier,
    name: norm.name,
    modules: norm.modules,
  });
}

/**
 * Encodes a ship blueprint/grid into a verified `YOISLAND_SHIP:` share code:
 * `YOISLAND_SHIP:<8-char-fnv1a-hex>:<base64url-utf8-json>`
 */
export function encodeShipBlueprint(input) {
  const design = normalizeShipDesign(input);
  const compact = {
    v: 1,
    n: design.name,
    t: design.tier,
    m: design.modules.map((mod) => [mod.gx, mod.gz, mod.layer, mod.moduleId]),
  };
  const json = JSON.stringify(compact);
  const checksum = fnv1aHex(json);
  const bytes = new TextEncoder().encode(json);
  return `${SHIP_CODE_PREFIX}${checksum}:${bytesToBase64Url(bytes)}`;
}

/**
 * Decodes and strictly validates a `YOISLAND_SHIP:` share code.
 * Rejects tampered payloads, invalid checksums, malformed JSON, unknown modules, or bad schema.
 */
export function decodeShipBlueprint(rawInput) {
  if (typeof rawInput !== 'string') {
    return { ok: false, error: '请先粘贴 YOISLAND_SHIP: 船只蓝图分享码' };
  }
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return { ok: false, error: '蓝图分享码为空' };
  }
  if (!trimmed.startsWith(SHIP_CODE_PREFIX)) {
    return { ok: false, error: `无效的蓝图前缀，必须以 ${SHIP_CODE_PREFIX} 开头` };
  }

  const body = trimmed.slice(SHIP_CODE_PREFIX.length);
  const colonIdx = body.indexOf(':');
  if (colonIdx !== 8) {
    return { ok: false, error: '蓝图分享码格式不完整，校验段缺失' };
  }

  const expectedHash = body.slice(0, 8).toLowerCase();
  if (!/^[0-9a-f]{8}$/.test(expectedHash)) {
    return { ok: false, error: '蓝图校验码格式非法' };
  }

  const payload = body.slice(9).replace(/\s+/g, '');
  if (!payload) {
    return { ok: false, error: '蓝图分享码缺少主体数据' };
  }

  let json = '';
  try {
    const bytes = base64UrlToBytes(payload);
    json = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return { ok: false, error: '蓝图分享码解码失败，内容可能被篡改或截断' };
  }

  const actualHash = fnv1aHex(json);
  if (actualHash !== expectedHash) {
    return { ok: false, error: '蓝图分享码校验未通过，数据已被篡改或不完整' };
  }

  let parsed;
  try {
    parsed = JSON.parse(json);
  } catch {
    return { ok: false, error: '蓝图 JSON 解析失败' };
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, error: '蓝图数据结构无效' };
  }
  if (parsed.v !== 1 || !Array.isArray(parsed.m)) {
    return { ok: false, error: '不支持的蓝图版本或缺少模块列表' };
  }
  if (!SHIPYARD_TIERS[Number(parsed.t)]) {
    return { ok: false, error: '蓝图造船台等级无效' };
  }

  const modules = [];
  for (const row of parsed.m) {
    if (!Array.isArray(row) || row.length !== 4) {
      return { ok: false, error: '蓝图模块条目格式错误' };
    }
    const [gx, gz, layer, moduleId] = row;
    if (!Number.isInteger(gx) || !Number.isInteger(gz) || !Number.isInteger(layer)) {
      return { ok: false, error: '蓝图模块坐标必须为整数' };
    }
    if (typeof moduleId !== 'string' || !SHIP_MODULES_BY_ID[moduleId]) {
      return { ok: false, error: `蓝图包含未知船只模块：${String(moduleId)}` };
    }
    modules.push({ gx, gz, layer, moduleId });
  }

  const design = {
    version: 1,
    name: sanitizeShipName(parsed.n),
    tier: Number(parsed.t),
    modules,
  };
  const validation = validateShipDesign(design);

  return {
    ok: true,
    design,
    validation,
  };
}
