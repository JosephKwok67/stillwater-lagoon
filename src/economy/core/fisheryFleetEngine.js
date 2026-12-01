import {
  FISHING_ZONES_CONFIG,
  FISHING_ZONES_BY_ID,
  SINK_BUDGET_CONFIG,
} from '../config/expansionConfig.js';
import { syncChartExpeditionFragments } from './overseasGuildEngine.js';

/**
 * East Harbor Drydock, Hand-Fishing Zone Staking & 2 Independent Fishing Vessels Engine
 * (`src/economy/core/fisheryFleetEngine.js`).
 *
 * Ironclad Design Guarantees:
 *   1. Hand-fishing remains 100% irreplaceable: ONLY player hand catches discover species
 *      and unlock zone staking (vessels NEVER discover species or catch trophy/king fish).
 *   2. Fishing vessel fresh_fish output flows straight into Stillwater Port Warehouse,
 *      completely independent of the 8-unit/day hand-basket packing cap (`dailyCounters.freshFishPacked`).
 *   3. Eco-Fishing mode (`ecoMode = true`) halves catch volume in exchange for real `echoPoints`
 *      and a 3-day zone ecological blessing (`ecoBuffUntilDay`), keeping Eco Release central!
 */

export const FISHERY_AUTO_CASH_RESERVE = 150;

export function ensureFisheryState(econ) {
  if (!econ.fishery || typeof econ.fishery !== 'object') {
    econ.fishery = { drydockBuilt: false, stakedZones: {}, vessels: {} };
  }
  const f = econ.fishery;
  f.drydockBuilt = Boolean(f.drydockBuilt);
  if (!f.stakedZones || typeof f.stakedZones !== 'object') f.stakedZones = {};
  for (const z of FISHING_ZONES_CONFIG) {
    const cur = f.stakedZones[z.id] || {};
    f.stakedZones[z.id] = {
      discoveredSpecies: Array.isArray(cur.discoveredSpecies) ? Array.from(new Set(cur.discoveredSpecies)) : [],
      staked: Boolean(cur.staked),
      ecoBuffUntilDay: Number(cur.ecoBuffUntilDay) || 0,
    };
  }
  if (!f.vessels || typeof f.vessels !== 'object') f.vessels = {};
  for (const vid of ['f1_trawler', 'f2_coldchain']) {
    const cur = f.vessels[vid] || {};
    f.vessels[vid] = {
      owned: Boolean(cur.owned),
      status: cur.status === 'sailing' ? 'sailing' : 'docked',
      targetZoneId: cur.targetZoneId || null,
      departDay: Number(cur.departDay) || 0,
      returnDay: Number(cur.returnDay) || 0,
      ecoMode: Boolean(cur.ecoMode),
      autoDispatch: Boolean(cur.autoDispatch),
    };
  }
  return f;
}

/**
 * Infers which of the 4 near-sea zones a hand-caught fish belongs to based on world position `(x, z)`
 * or fish species/zone hints. Always returns one of the 4 near zones for hand-fishing staking!
 */
export function inferNearFishingZoneFromPosition(x = 0, z = 12) {
  const px = Number(x) || 0;
  const pz = Number(z) || 0;
  // Outer Three Reefs rough centers: Driftwood Reef (west: x < -55), Quartz Reef (NE: x > 60, z < -70), Pearl Reef (SE: x > 55, z > 10)
  if (px < -42) return 'reef_driftwood';
  if (px > 48 && pz < -58) return 'reef_quartz';
  if (px > 44 && pz > 8) return 'reef_pearl';
  return 'near_shallows';
}

/**
 * Registers a hand-caught fish species toward a fishing zone's 3-species staking milestone.
 * Strictly called ONLY on player hand-fishing catches!
 */
export function recordHandCatchSpecies({ econ, zoneId = 'near_shallows', speciesId }) {
  if (!speciesId) return { ok: false };
  const f = ensureFisheryState(econ);
  const zState = f.stakedZones[zoneId];
  if (!zState) return { ok: false };
  if (!zState.discoveredSpecies.includes(speciesId)) {
    zState.discoveredSpecies.push(speciesId);
    return { ok: true, added: true, count: zState.discoveredSpecies.length };
  }
  return { ok: true, added: false, count: zState.discoveredSpecies.length };
}

export function buildEastHarborDrydock({ econ, gameState, getAvailableCash, pushGazette = null }) {
  const f = ensureFisheryState(econ);
  if (f.drydockBuilt) return { ok: false, reason: '东港干船坞已落成启用' };
  const cost = SINK_BUDGET_CONFIG.drydockCost;
  const avail = getAvailableCash ? getAvailableCash() : gameState.data.coins || 0;
  if (avail < cost) {
    return { ok: false, reason: `可用贝币不足（兴建东港干船坞需 ${cost} 贝币，当前可用 ${avail}）` };
  }
  gameState.data.coins -= cost;
  if (econ.ledger?.today) {
    econ.ledger.today.upgradeSpent = (econ.ledger.today.upgradeSpent || 0) + cost;
  }
  f.drydockBuilt = true;
  pushGazette?.('🏗️ 东港干船坞正式落成！现可打造浅湾拖网艇与远洋冷链船，开启双船渔业作业！', 'unlock');
  return { ok: true, cost };
}

export function stakeFishingZone({ econ, zoneId, gameState, getAvailableCash, pushGazette = null }) {
  const f = ensureFisheryState(econ);
  const spec = FISHING_ZONES_BY_ID[zoneId];
  const st = f.stakedZones[zoneId];
  if (!spec || !st) return { ok: false, reason: '无效渔场编号' };
  if (st.staked) return { ok: false, reason: `「${spec.nameZh}」已完成定标` };
  if (spec.tier === 'far' && !econ.portsExt?.[spec.requiredPortId]?.unlocked) {
    return { ok: false, reason: '请先解锁对应远洋港口后再定标该远海渔场' };
  }
  const discovered = st.discoveredSpecies.length;
  if (discovered < spec.requiredSpeciesCount) {
    return {
      ok: false,
      reason: `需先手钓解锁该水域 ${spec.requiredSpeciesCount} 种鱼类方可定标（当前已手钓 ${discovered}/${spec.requiredSpeciesCount} 种）`,
    };
  }
  const avail = getAvailableCash ? getAvailableCash() : gameState.data.coins || 0;
  if (avail < spec.stakeCost) {
    return { ok: false, reason: `可用贝币不足（定标「${spec.nameZh}」需 ${spec.stakeCost} 贝币）` };
  }
  gameState.data.coins -= spec.stakeCost;
  if (econ.ledger?.today) {
    econ.ledger.today.upgradeSpent = (econ.ledger.today.upgradeSpent || 0) + spec.stakeCost;
  }
  st.staked = true;
  syncChartExpeditionFragments(econ);
  pushGazette?.(`🚩 已完成「${spec.nameZh}」海图定标！渔船现可按航线前往该水域作业。`, 'unlock');
  return { ok: true, zoneId, cost: spec.stakeCost };
}

export function buildFishingVessel({
  econ,
  vesselId,
  gameState,
  getAvailableCash,
  getWarehouseAvailableQty,
  removeWarehouseStock,
  goodsById,
  pushGazette = null,
}) {
  const f = ensureFisheryState(econ);
  if (!f.drydockBuilt) return { ok: false, reason: '请先在东港兴建「干船坞」（3,000 贝币）' };
  const spec = SINK_BUDGET_CONFIG.fishingVessels[vesselId];
  const v = f.vessels[vesselId];
  if (!spec || !v) return { ok: false, reason: '无效渔船型号' };
  if (v.owned) return { ok: false, reason: `「${spec.nameZh}」已下水编入渔船队` };

  const avail = getAvailableCash ? getAvailableCash() : gameState.data.coins || 0;
  if (avail < spec.coins) {
    return { ok: false, reason: `可用贝币不足（打造「${spec.nameZh}」需 ${spec.coins} 贝币）` };
  }
  for (const [gid, qty] of Object.entries(spec.goods || {})) {
    if (getWarehouseAvailableQty('stillwater', gid) < qty) {
      return { ok: false, reason: `静水港仓缺少「${goodsById?.[gid]?.nameZh || gid} ×${qty}」` };
    }
  }

  gameState.data.coins -= spec.coins;
  if (econ.ledger?.today) {
    econ.ledger.today.upgradeSpent = (econ.ledger.today.upgradeSpent || 0) + spec.coins;
  }
  for (const [gid, qty] of Object.entries(spec.goods || {})) {
    removeWarehouseStock('stillwater', gid, qty, false);
  }
  v.owned = true;
  v.status = 'docked';
  pushGazette?.(`🚢 新作业渔船「${spec.nameZh}」已自东港干船坞下水！`, 'unlock');
  return { ok: true, vesselId, spec };
}

export function configureFishingVessel({ econ, vesselId, patch = {} }) {
  const f = ensureFisheryState(econ);
  const v = f.vessels[vesselId];
  if (!v) return { ok: false, reason: '无效渔船型号' };
  if (patch.ecoMode !== undefined) v.ecoMode = Boolean(patch.ecoMode);
  if (patch.autoDispatch !== undefined) v.autoDispatch = Boolean(patch.autoDispatch);
  if (patch.targetZoneId !== undefined) {
    if (patch.targetZoneId === null || FISHING_ZONES_BY_ID[patch.targetZoneId]) {
      v.targetZoneId = patch.targetZoneId;
    }
  }
  return { ok: true, vessel: v };
}

export function dispatchFishingVessel({
  econ,
  vesselId,
  zoneId,
  ecoMode,
  day,
  gameState,
  getAvailableCash,
  pushGazette = null,
}) {
  const f = ensureFisheryState(econ);
  const spec = SINK_BUDGET_CONFIG.fishingVessels[vesselId];
  const v = f.vessels[vesselId];
  if (!spec || !v || !v.owned) return { ok: false, reason: '该渔船尚未打造下水' };
  if (v.status !== 'docked') return { ok: false, reason: `「${spec.nameZh}」正在海上作业（预计第 ${v.returnDay} 天返港）` };

  const targetId = zoneId || v.targetZoneId;
  const zSpec = FISHING_ZONES_BY_ID[targetId];
  const zSt = f.stakedZones[targetId];
  if (!zSpec || !zSt) return { ok: false, reason: '请选择目标作业渔场' };
  if (!zSt.staked) return { ok: false, reason: `请先手钓定标「${zSpec.nameZh}」再派船出海` };
  if (spec.maxTier === 'near' && zSpec.tier === 'far') {
    return { ok: false, reason: `「${spec.nameZh}」仅限近海渔场作业，远海需派「远洋冷链船」` };
  }

  const avail = getAvailableCash ? getAvailableCash() : gameState.data.coins || 0;
  if (avail < zSpec.supplyFee) {
    return { ok: false, reason: `可用贝币不足以支付补给费 ${zSpec.supplyFee} 贝币` };
  }

  gameState.data.coins -= zSpec.supplyFee;
  if (econ.ledger?.today) {
    econ.ledger.today.operatingNet = (econ.ledger.today.operatingNet || 0) - zSpec.supplyFee;
    econ.ledger.today.freightPaid = (econ.ledger.today.freightPaid || 0) + zSpec.supplyFee;
  }

  v.status = 'sailing';
  v.targetZoneId = targetId;
  if (ecoMode !== undefined) v.ecoMode = Boolean(ecoMode);
  v.departDay = day;
  v.returnDay = day + zSpec.travelDays;

  pushGazette?.(
    `🎣 「${spec.nameZh}」已自东港出发前往「${zSpec.nameZh}」（${v.ecoMode ? '生态护渔模式' : '标准捕捞模式'}，第 ${v.returnDay} 天晨抵）。`,
    'trade'
  );
  return { ok: true, vessel: v, supplyFee: zSpec.supplyFee };
}

/**
 * Morning settlement hook: brings returning fishing vessels home into Stillwater Warehouse.
 * Completely independent of `dailyCounters.freshFishPacked` (hand-basket 8-unit cap)!
 */
export function settleMorningFisheryVessels({
  econ,
  day,
  gameState,
  getPortFreeSpace,
  addWarehouseStock,
  goodsById,
  pushGazette = null,
}) {
  const f = ensureFisheryState(econ);
  let returnedCount = 0;
  let totalFishLanded = 0;
  let totalEchoGained = 0;

  for (const vid of ['f1_trawler', 'f2_coldchain']) {
    const v = f.vessels[vid];
    const spec = SINK_BUDGET_CONFIG.fishingVessels[vid];
    if (!v?.owned || v.status !== 'sailing' || v.returnDay > day) continue;

    const zSpec = FISHING_ZONES_BY_ID[v.targetZoneId];
    const zSt = f.stakedZones[v.targetZoneId];
    v.status = 'docked';
    returnedCount++;

    if (!zSpec) continue;

    const rawYield = v.ecoMode
      ? Math.max(1, Math.floor(zSpec.baseFreshFishYield * 0.5))
      : zSpec.baseFreshFishYield;
    const freeSpace = getPortFreeSpace('stillwater');
    const landed = Math.min(rawYield, freeSpace);

    if (landed > 0) {
      addWarehouseStock('stillwater', 'fresh_fish', landed, goodsById?.fresh_fish?.basePrice || 32, false);
      const sq = econ.ports?.stillwater?.quotes?.fresh_fish;
      if (sq) sq.lastCompletedSupply = (sq.lastCompletedSupply || 0) + landed;
      totalFishLanded += landed;
    }

    if (v.ecoMode) {
      const echoGain = zSpec.ecoEchoReward || 18;
      gameState.data.echoPoints = Math.max(0, (gameState.data.echoPoints || 0) + echoGain);
      if (zSt) zSt.ecoBuffUntilDay = Math.max(zSt.ecoBuffUntilDay || 0, day + 3);
      totalEchoGained += echoGain;
      pushGazette?.(
        `🌿 「${spec.nameZh}」生态护渔返港：入仓标准鲜鱼 +${landed} 份，并获放生回响 +${echoGain}（${zSpec.nameZh}享 3 日生态丰饶）！`,
        'trade'
      );
    } else {
      pushGazette?.(
        `🐟 「${spec.nameZh}」自「${zSpec.nameZh}」满载返港：入静水港仓标准鲜鱼 +${landed} 份${landed < rawYield ? `（仓满略过 ${rawYield - landed} 份）` : ''}！`,
        'trade'
      );
    }
  }

  return { returnedCount, totalFishLanded, totalEchoGained };
}

/**
 * Evening settlement hook: auto-dispatches docked fishing vessels with `autoDispatch = true`
 * while strictly respecting the `FISHERY_AUTO_CASH_RESERVE` (150-coin) safety cushion!
 */
export function runEveningFisheryAutoDispatch({ econ, day, gameState, pushGazette = null }) {
  const f = ensureFisheryState(econ);
  let launched = 0;
  for (const vid of ['f1_trawler', 'f2_coldchain']) {
    const v = f.vessels[vid];
    if (!v?.owned || v.status !== 'docked' || !v.autoDispatch || !v.targetZoneId) continue;
    const zSpec = FISHING_ZONES_BY_ID[v.targetZoneId];
    const zSt = f.stakedZones[v.targetZoneId];
    if (!zSpec || !zSt?.staked) continue;
    if ((gameState.data.coins || 0) - zSpec.supplyFee < FISHERY_AUTO_CASH_RESERVE) continue;

    const res = dispatchFishingVessel({
      econ,
      vesselId: vid,
      zoneId: v.targetZoneId,
      ecoMode: v.ecoMode,
      day,
      gameState,
      getAvailableCash: () => Math.max(0, (gameState.data.coins || 0) - FISHERY_AUTO_CASH_RESERVE),
      pushGazette,
    });
    if (res.ok) launched++;
  }
  return { launched };
}
