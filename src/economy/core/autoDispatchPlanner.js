import { SHIP_CARGO_SLOTS } from '../../data/economyCatalog.js';
import { getActiveGoodsCatalog, getAnyGoodSpec } from './farSeaVoyageEngine.js';

/**
 * Pure Deterministic Auto-Route Planner (`src/economy/core/autoDispatchPlanner.js`).
 * Evaluates a docked ship's active leg (`portA -> portB` or `portB -> portA`) respecting:
 *   - `warehouse_first` | `arbitrage` | `restock` leg modes
 *   - Shared fleet-wide per-direction per-good 8-slot daily cap (`directionSlotsUsed`)
 *   - Player cash safety pad (`coins - cashRequired >= cashReserve`, NEVER breached!)
 *   - Destination warehouse free space & `minNetProfit` guard (`0` for `restock`)
 */

function pickBestManifestForLeg({
  econ,
  fromPort,
  toPort,
  shipSlot,
  leg,
  minNetProfit,
  spendableCash,
  destFreeSpace,
  getQuote,
  getWarehouseAvailableQty,
  estimateVoyage,
  directionSlotsUsed,
  extraWarehouseReserved = {},
}) {
  const mode = leg?.mode || 'warehouse_first';
  const whitelist = Array.isArray(leg?.whitelist) && leg.whitelist.length ? new Set(leg.whitelist) : null;
  const effectiveMinProfit = mode === 'restock' ? 0 : Math.max(0, Number(minNetProfit) || 0);

  if (destFreeSpace <= 0) {
    return { ok: false, pauseReason: 'CAP_REACHED' };
  }

  const candidateGoods = getActiveGoodsCatalog(econ).filter((g) => !whitelist || whitelist.has(g.id));
  if (!candidateGoods.length) {
    return { ok: false, pauseReason: 'NO_STOCK' };
  }

  const tryBuildFromSource = (source) => {
    const scored = [];
    let sawCapped = false;
    let sawCashShort = false;
    let sawStock = false;

    for (const g of candidateGoods) {
      const dirKey = `${fromPort}_${toPort}_${g.id}`;
      const usedSlots = directionSlotsUsed[dirKey] || 0;
      const slotsLeft = SHIP_CARGO_SLOTS - usedSlots;
      if (slotsLeft < g.cargoSlots) {
        sawCapped = true;
        continue;
      }

      const maxBySlots = Math.floor(slotsLeft / g.cargoSlots);
      const maxByDest = destFreeSpace;
      let maxQty = 0;

      if (source === 'warehouse') {
        const extraRes = extraWarehouseReserved[`${fromPort}_${g.id}`] || 0;
        const avail = Math.max(0, getWarehouseAvailableQty(fromPort, g.id) - extraRes);
        maxQty = Math.min(avail, maxBySlots, maxByDest);
      } else {
        const fq = getQuote(fromPort, g.id);
        const npcAvail = Math.max(0, fq?.npcSupplyLeft || 0);
        maxQty = Math.min(npcAvail, maxBySlots, maxByDest);
      }

      if (maxQty <= 0) continue;
      sawStock = true;

      // Shrink qty downwards until cash fits inside `spendableCash` (so cashReserve is NEVER breached!)
      let chosenQty = maxQty;
      let bestEst = null;
      while (chosenQty > 0) {
        const est = estimateVoyage({
          fromPort,
          toPort,
          shipSlot,
          items: [{ goodId: g.id, qty: chosenQty, source }],
        });
        if (est.ok) {
          if (est.cashRequired <= spendableCash) {
            bestEst = est;
            break;
          } else {
            sawCashShort = true;
          }
        }
        chosenQty -= 1;
      }

      if (!bestEst) continue;
      const profitPerSlot = bestEst.estimatedNetProfit / Math.max(1, bestEst.totalSlots);
      scored.push({
        goodId: g.id,
        qty: chosenQty,
        source,
        est: bestEst,
        profitPerSlot,
      });
    }

    if (!scored.length) {
      if (sawCashShort) return { ok: false, pauseReason: 'CASH_GUARD' };
      if (sawCapped && !sawStock) return { ok: false, pauseReason: 'CAP_REACHED' };
      return { ok: false, pauseReason: 'NO_STOCK' };
    }

    // Sort deterministically: highest estimated net profit (or qty for restock), tie-break by goodId
    scored.sort((a, b) => {
      if (mode === 'restock') {
        if (b.qty !== a.qty) return b.qty - a.qty;
        return a.est.cashRequired - b.est.cashRequired;
      }
      if (b.est.estimatedNetProfit !== a.est.estimatedNetProfit) {
        return b.est.estimatedNetProfit - a.est.estimatedNetProfit;
      }
      return a.goodId.localeCompare(b.goodId);
    });

    const top = scored[0];
    if (mode !== 'restock' && top.est.estimatedNetProfit < effectiveMinProfit) {
      return { ok: false, pauseReason: 'LOW_MARGIN', bestEstimatedNet: top.est.estimatedNetProfit };
    }

    return {
      ok: true,
      fromPort,
      toPort,
      autoSell: mode === 'restock' ? !Boolean(leg?.keepInWarehouse) : true,
      items: [{ goodId: top.goodId, qty: top.qty, source: top.source }],
      est: top.est,
    };
  };

  if (mode === 'warehouse_first') {
    const whTry = tryBuildFromSource('warehouse');
    if (whTry.ok) return whTry;
    // Fallback to profitable arbitrage buy only if no whitelist or whitelist allows buying
    const buyTry = tryBuildFromSource('buy');
    if (buyTry.ok) return buyTry;
    return whTry.pauseReason === 'CASH_GUARD' || buyTry.pauseReason === 'CASH_GUARD'
      ? { ok: false, pauseReason: 'CASH_GUARD' }
      : buyTry.pauseReason === 'LOW_MARGIN' || whTry.pauseReason === 'LOW_MARGIN'
        ? { ok: false, pauseReason: 'LOW_MARGIN' }
        : buyTry;
  }

  // `arbitrage` or `restock` buy directly from origin port market
  return tryBuildFromSource('buy');
}

export function planAutoRouteLeg({
  econ,
  ship,
  shipExt,
  availableCash,
  getQuote,
  getWarehouseAvailableQty,
  getPortFreeSpace,
  estimateVoyage,
  directionSlotsUsed,
  extraWarehouseReserved = {},
}) {
  const ar = shipExt?.autoRoute;
  if (!ar || !ar.enabled) return { ok: false, pauseReason: null };
  if (!ship || !ship.unlocked || ship.status !== 'docked') return { ok: false, pauseReason: null };

  const portA = ar.portA;
  const portB = ar.portB;
  if (!portA || !portB || portA === portB) return { ok: false, pauseReason: 'NO_STOCK' };
  if (!econ.ports?.[portA] || !econ.ports?.[portB]) return { ok: false, pauseReason: 'NO_STOCK' };

  let fromPort = ship.portId;
  let toPort = null;
  let leg = null;
  if (fromPort === portA) {
    toPort = portB;
    leg = ar.legA2B;
  } else if (fromPort === portB) {
    toPort = portA;
    leg = ar.legB2A;
  } else {
    // Ship is docked at a third port — do not silently burn money; wait for reposition or manual override
    return { ok: false, pauseReason: 'NO_STOCK' };
  }

  const reserve = Math.max(0, Number(ar.cashReserve) || 0);
  const spendableCash = Math.max(0, availableCash - reserve);
  const destFreeSpace = getPortFreeSpace(toPort);

  const plan = pickBestManifestForLeg({
    econ,
    fromPort,
    toPort,
    shipSlot: ship.slot,
    leg,
    minNetProfit: ar.minNetProfit,
    spendableCash,
    destFreeSpace,
    getQuote,
    getWarehouseAvailableQty,
    estimateVoyage,
    directionSlotsUsed,
    extraWarehouseReserved,
  });

  // Validate cash safety pad strictly
  if (plan.ok && availableCash - plan.est.cashRequired < reserve) {
    return { ok: false, pauseReason: 'CASH_GUARD' };
  }
  return plan;
}

export function getLegGoodSpec(goodId) {
  return getAnyGoodSpec(goodId);
}
