import { PRICE_HISTORY_MAX_DAYS, SHIP_MODS_BY_ID, SHIP_SPECS_MODS } from '../config/expansionConfig.js';
import { computeFreshnessBonus } from './voyageEstimator.js';
import { planAutoRouteLeg } from './autoDispatchPlanner.js';

/**
 * Phase 1 Deterministic Morning & Evening Expansion Pipeline Hooks (`src/economy/core/settlementPipeline.js`).
 * Keeps strict idempotency via `econ.settlementMarks` and never leaks side effects across duplicate calls.
 */

export function recordMorningPriceHistory(econ, day, { isInitialBootstrap = false } = {}) {
  if (!econ.priceHistory || typeof econ.priceHistory !== 'object') {
    econ.priceHistory = {};
  }
  for (const [portId, portObj] of Object.entries(econ.ports || {})) {
    if (!portObj?.quotes) continue;
    if (!econ.priceHistory[portId]) econ.priceHistory[portId] = {};
    for (const [goodId, q] of Object.entries(portObj.quotes)) {
      const val = Number(Number(q.m ?? 1).toFixed(4));
      const existing = Array.isArray(econ.priceHistory[portId][goodId]) ? econ.priceHistory[portId][goodId] : [];
      if (isInitialBootstrap) {
        if (existing.length <= 1) econ.priceHistory[portId][goodId] = [val];
        continue;
      }
      const arr = existing;
      arr.push(val);
      if (arr.length > PRICE_HISTORY_MAX_DAYS) {
        arr.splice(0, arr.length - PRICE_HISTORY_MAX_DAYS);
      }
      econ.priceHistory[portId][goodId] = arr;
    }
  }
  if (!econ.settlementMarks) econ.settlementMarks = { lastMorningDay: 0, lastEveningDay: 0 };
  econ.settlementMarks.lastMorningDay = Math.max(econ.settlementMarks.lastMorningDay || 0, day);
}

/**
 * Applies Phase 1 ship-arrival bonuses when cargo lands or settles:
 *   - Freshness口碑津贴 (<= +7% on F/K goods) on realized sales
 *   - Wake net passive +1 `fresh_fish` on arrival (if space permits)
 *   - Flagship slot 4 souvenir rumor token on profitable voyages
 *   - Overseas port `reputationExp` growth
 */
export function applyArrivalHoldPerks({ econ, ship, voyage, addWarehouseStock, getPortFreeSpace, goodsById, pushGazette }) {
  const shipExt = econ.merchantFleetExt?.[String(ship.slot)];
  const holdMod = shipExt?.mods?.holdModId ? SHIP_MODS_BY_ID[shipExt.mods.holdModId] : null;
  if (holdMod?.wakeFishYield > 0 && !voyage.isEmptyReposition) {
    const qty = holdMod.wakeFishYield;
    if (getPortFreeSpace(voyage.toPort) >= qty) {
      addWarehouseStock(voyage.toPort, 'fresh_fish', qty, goodsById.fresh_fish?.basePrice || 32, false);
      pushGazette?.(`🐟 「${ship.nameZh}」尾流拖网顺路收获 +${qty} 份标准鲜鱼入仓！`, 'trade');
    }
  }
  const destExt = econ.portsExt?.[voyage.toPort];
  if (destExt && !voyage.isEmptyReposition) {
    const units = (voyage.items || []).reduce((s, i) => s + (i.qty || 0), 0);
    destExt.reputationExp = (destExt.reputationExp || 0) + Math.max(2, units);
  }
}

export function applyRealizedSaleBonuses({ econ, ship, arrivedVoyage, destGrossByItem, netProfit, goodsById }) {
  const shipExt = econ.merchantFleetExt?.[String(ship.slot)];
  const { bonusCoins, rate } = computeFreshnessBonus({
    items: arrivedVoyage.items || [],
    destGrossByItem,
    shipSlot: ship.slot,
    mods: shipExt?.mods,
    goodsById,
  });

  const hull = SHIP_SPECS_MODS.hullTraits[ship.slot];
  let rumorEarned = 0;
  if (hull?.souvenirDrop && netProfit > 0 && econ.tavern) {
    econ.tavern.rumorTokens = (econ.tavern.rumorTokens || 0) + 1;
    rumorEarned = 1;
  }

  return { freshnessBonusCoins: bonusCoins, freshnessRate: rate, rumorEarned };
}

/**
 * Deterministic 1 → 2 → 3 → 4 evening auto-route dispatcher.
 * Strictly guarded by `settlementMarks.lastEveningDay`, `cashReserve`, and shared 8-slot daily cap!
 */
export function runEveningAutoFleetDispatch({
  econ,
  day,
  gameState,
  getQuote,
  getWarehouseAvailableQty,
  getPortFreeSpace,
  estimateVoyage,
  removeWarehouseStock,
  portsById,
  pushGazette,
}) {
  if (!econ.settlementMarks) econ.settlementMarks = { lastMorningDay: 0, lastEveningDay: 0 };
  if ((econ.settlementMarks.lastEveningDay || 0) >= day) {
    return { launchedCount: 0, skipped: true };
  }

  if (!econ.dailyCounters || econ.dailyCounters.day !== day) {
    econ.dailyCounters = { day, freshFishPacked: 0, directionGoodSlots: {} };
  }
  const directionSlotsUsed = econ.dailyCounters.directionGoodSlots || (econ.dailyCounters.directionGoodSlots = {});
  const shipsOrdered = [...(econ.fleet?.ships || [])].sort((a, b) => a.slot - b.slot);
  let launchedCount = 0;

  for (const ship of shipsOrdered) {
    const shipExt = econ.merchantFleetExt?.[String(ship.slot)];
    if (!shipExt?.autoRoute?.enabled) continue;
    if (!ship.unlocked || ship.status !== 'docked') continue;

    // Live cash available right now (all manual orders & scheduled voyages already settled in Step C-F)
    const liveCash = Math.max(0, gameState.data.coins || 0);
    const plan = planAutoRouteLeg({
      econ,
      ship,
      shipExt,
      availableCash: liveCash,
      getQuote,
      getWarehouseAvailableQty,
      getPortFreeSpace,
      estimateVoyage,
      directionSlotsUsed,
    });

    if (!plan.ok) {
      shipExt.autoRoute.pauseReason = plan.pauseReason || 'NO_STOCK';
      continue;
    }

    const est = plan.est;
    const reserve = Math.max(0, Number(shipExt.autoRoute.cashReserve) || 0);
    if ((gameState.data.coins || 0) - est.cashRequired < reserve) {
      shipExt.autoRoute.pauseReason = 'CASH_GUARD';
      continue;
    }

    // Deduct cash & consume origin cargo atomically
    gameState.data.coins -= est.cashRequired;
    econ.ledger.today.operatingNet -= est.cashRequired;
    econ.ledger.today.taxPaid += est.exportTaxTotal || 0;
    econ.ledger.today.freightPaid += est.fixedFee || 0;

    for (const it of est.items) {
      if (it.source === 'warehouse') {
        removeWarehouseStock(plan.fromPort, it.goodId, it.qty, false);
      } else {
        const sq = econ.ports[plan.fromPort]?.quotes?.[it.goodId];
        if (sq) {
          sq.npcSupplyLeft = Math.max(0, (sq.npcSupplyLeft || 0) - it.qty);
          sq.dayTradePulseD = (sq.dayTradePulseD || 0) + it.qty;
        }
      }
      const dirKey = `${plan.fromPort}_${plan.toPort}_${it.goodId}`;
      directionSlotsUsed[dirKey] = (directionSlotsUsed[dirKey] || 0) + it.slots;
    }

    ship.status = 'sailing';
    ship.voyage = {
      id: `auto_${day}_${ship.slot}_${econ.nextOrderSeq || 1}`,
      fromPort: plan.fromPort,
      toPort: plan.toPort,
      travelDays: est.travelDays,
      fixedFee: est.fixedFee,
      exportTaxTotal: est.exportTaxTotal,
      cashReserved: 0,
      autoSell: plan.autoSell,
      isEmptyReposition: false,
      isAutoDispatched: true,
      items: est.items,
      estimatedNetProfit: est.estimatedNetProfit,
      departureDay: day,
      arrivalDay: day + est.travelDays,
    };
    econ.nextOrderSeq = (econ.nextOrderSeq || 1) + 1;
    shipExt.autoRoute.pauseReason = null;
    launchedCount++;

    pushGazette?.(
      `🧭 自动托管「${ship.nameZh}」从${portsById[plan.fromPort]?.shortZh}启航驶往${portsById[plan.toPort]?.shortZh}（预计净利 ${est.estimatedNetProfit >= 0 ? '+' : ''}${est.estimatedNetProfit}）。`,
      'trade'
    );
  }

  econ.settlementMarks.lastEveningDay = Math.max(econ.settlementMarks.lastEveningDay || 0, day);
  return { launchedCount, skipped: false };
}
