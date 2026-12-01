import {
  FREIGHT_FLOOR_RATIO,
  FRESHNESS_BONUS_CAP,
  SHOCK_RACK_MAX_HEAVY_ITEMS,
  SHIP_SPECS_MODS,
  SHIP_MODS_BY_ID,
} from '../config/expansionConfig.js';

/**
 * Pure Voyage Freight, Freshness Bonus & Round-Trip Estimator (`src/economy/core/voyageEstimator.js`).
 * Strictly enforces:
 *   1. Slot 1 with no mods & guild Lv.0 produces ZERO discount (preserves Test 1 +21/+27/+15 verbatim!)
 *   2. Hard stacked freight floor: `>= Math.ceil(0.55 * baseFreight)`
 *   3. Hard freshness bonus cap: `<= +7%` on F/K goods only
 *   4. Shock-rack discount applies to at most 2 heavy (4-slot) items per voyage
 */

export function computeEffectiveFreight({
  baseFreight = 0,
  shipSlot = null,
  mods = null,
  weatherMultiplier = 1.0,
  guildLevel = 0,
  heavyItemUnits = 0,
} = {}) {
  const base = Math.max(0, Number(baseFreight) || 0);
  if (base <= 0) return 0;

  const hull = shipSlot ? SHIP_SPECS_MODS.hullTraits[shipSlot] : null;
  const sailMod = mods?.sailModId ? SHIP_MODS_BY_ID[mods.sailModId] : null;
  const holdMod = mods?.holdModId ? SHIP_MODS_BY_ID[mods.holdModId] : null;

  // Multiplicative weather multiplier × additive ship/sail/guild discount (Lv.1..5 guild gives 2% per level, max 10%)
  const hullDisc = hull?.freightDiscount || 0;
  const sailDisc = sailMod?.freightDiscount || 0;
  const guildDisc = Math.max(0, Math.min(5, Number(guildLevel) || 0)) * 0.02;
  const combinedMultiplier = Math.max(0.1, (weatherMultiplier || 1.0) * (1 - hullDisc - sailDisc - guildDisc));

  let rawFee = Math.round(base * combinedMultiplier);

  // Heavy-item shock rack relief (strictly capped at max 2 heavy items per voyage)
  const cappedHeavy = Math.min(SHOCK_RACK_MAX_HEAVY_ITEMS, Math.max(0, Math.floor(heavyItemUnits || 0)));
  if (cappedHeavy > 0) {
    const rackCut = holdMod?.heavyFreightCutPerItem ? holdMod.heavyFreightCutPerItem * cappedHeavy : 0;
    const hullHeavyCut = hull?.heavyFreightCut ? hull.heavyFreightCut * cappedHeavy : 0;
    rawFee -= rackCut + hullHeavyCut;
  }

  // Hard anti-exploit floor: never below ceil(0.55 * baseFreight)
  const floorFee = Math.ceil(FREIGHT_FLOOR_RATIO * base - 1e-9);
  return Math.max(floorFee, rawFee);
}

/**
 * Computes freshness口碑津贴 for cross-port realized F/K sales (strictly capped <= +7%).
 */
export function computeFreshnessBonus({ items = [], destGrossByItem = {}, shipSlot = null, mods = null, goodsById = {} } = {}) {
  const hull = shipSlot ? SHIP_SPECS_MODS.hullTraits[shipSlot] : null;
  const holdMod = mods?.holdModId ? SHIP_MODS_BY_ID[mods.holdModId] : null;
  const rate = Math.min(FRESHNESS_BONUS_CAP, (hull?.freshBonusRate || 0) + (holdMod?.freshBonusRate || 0));
  if (rate <= 0) return { rate: 0, bonusCoins: 0 };

  let eligibleGross = 0;
  for (const it of items) {
    const g = goodsById[it.goodId];
    if (!g || (g.category !== 'F' && g.category !== 'K')) continue;
    eligibleGross += Math.max(0, Number(destGrossByItem[it.goodId]) || 0);
  }
  return {
    rate,
    bonusCoins: Math.floor(eligibleGross * rate + 1e-9),
  };
}

/**
 * Pure preview helper for 2-leg round-trip economics (portA <-> portB).
 */
export function estimateRoundTrip({ econ, shipSlot, legA2BPlan = null, legB2APlan = null }) {
  const shipExt = econ?.merchantFleetExt?.[String(shipSlot)];
  const ar = shipExt?.autoRoute;
  if (!ar) return { ok: false, reason: '无效商船编号' };

  const aNet = legA2BPlan?.ok ? legA2BPlan.est.estimatedNetProfit : 0;
  const bNet = legB2APlan?.ok ? legB2APlan.est.estimatedNetProfit : 0;
  const aCash = legA2BPlan?.ok ? legA2BPlan.est.cashRequired : 0;
  const bCash = legB2APlan?.ok ? legB2APlan.est.cashRequired : 0;

  return {
    ok: Boolean(legA2BPlan?.ok || legB2APlan?.ok),
    portA: ar.portA,
    portB: ar.portB,
    legA2B: legA2BPlan,
    legB2A: legB2APlan,
    combinedNetProfit: aNet + bNet,
    peakCashRequired: Math.max(aCash, bCash),
  };
}
