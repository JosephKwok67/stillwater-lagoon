import {
  WAREHOUSE_CAPACITY_PER_PORT,
  FRESH_FISH_PACK_UNIT_VALUE,
  FRESH_FISH_PACK_DAILY_LIMIT,
  SHIP_CARGO_SLOTS,
  AUTO_ROUTE_MIN_NET_PROFIT,
  GOODS_CATALOG,
  GOODS_BY_ID,
  PORTS_CATALOG,
  PORTS_BY_ID,
  BUILDINGS_CATALOG,
  BUILDINGS_BY_ID,
  POP_GROUPS_CATALOG,
  CHARTERS_BY_ID,
  SHIP_UNLOCK_SPECS,
  VACANT_WORKSHOPS_CATALOG,
  VACANT_WORKSHOPS_BY_LOT,
  STILLWATER_H0_BY_GOOD,
  getPortItemBias,
  getRouteSpec,
  getPortTaxRates,
  createDefaultEconomyState,
} from '../data/economyCatalog.js';
import {
  getCalendarDayContext,
  getSeasonalPortPulse,
  getWeatherVoyageModifiers,
  getSeasonalWorkshopBonus,
} from './seasonSystem.js';
import {
  ECONOMY_EXPANSION_SCHEMA_VERSION,
  SHIP_MODS_BY_ID,
  SHIP_CRESTS_BY_ID,
} from '../economy/config/expansionConfig.js';
import { migrateEconomyToV9 } from '../economy/core/migrationV9.js';
import { computeEffectiveFreight, estimateRoundTrip as calcRoundTrip } from '../economy/core/voyageEstimator.js';
import { planAutoRouteLeg } from '../economy/core/autoDispatchPlanner.js';
import {
  recordMorningPriceHistory,
  applyArrivalHoldPerks,
  applyRealizedSaleBonuses,
  runEveningAutoFleetDispatch,
} from '../economy/core/settlementPipeline.js';
import {
  advanceTavernMorning,
  getHeraldDemandPulse as lookupHeraldPulse,
  getActiveHeraldEvent as lookupActiveHerald,
  acceptShippingContract as acceptContractCore,
  creditContractDelivery,
  treatTavernTea as treatTeaCore,
  markHeraldRead as markHeraldReadCore,
} from '../economy/core/tavernHeraldEngine.js';
import {
  getPortGuildQuotaBonus,
  getPortGuildRebateRate,
  getTransferWarehouseCapacity as getTransferCapCore,
  getTransferWarehouseUsed as getTransferUsedCore,
  getTransferWarehouseFree as getTransferFreeCore,
  getTransferGoodQty,
  upgradePortGuild as upgradePortGuildCore,
  depositToTransferWarehouse as depositTransferCore,
  withdrawFromTransferWarehouse as withdrawTransferCore,
} from '../economy/core/overseasGuildEngine.js';
import {
  inferNearFishingZoneFromPosition,
  recordHandCatchSpecies,
  buildEastHarborDrydock,
  stakeFishingZone as stakeZoneCore,
  buildFishingVessel as buildVesselCore,
  configureFishingVessel as configureVesselCore,
  dispatchFishingVessel as dispatchVesselCore,
  settleMorningFisheryVessels,
  runEveningFisheryAutoDispatch,
} from '../economy/core/fisheryFleetEngine.js';
import {
  hireSteward as hireStewardCore,
  topUpStewardWageJar as topUpWageJarCore,
  withdrawStewardWageJar as withdrawWageJarCore,
  configureSteward as configureStewardCore,
  runMorningStewards,
} from '../economy/core/stewardsEngine.js';
import {
  getAnyPortSpec,
  getAnyGoodSpec,
  getAnyRouteSpec,
  getActivePortsCatalog,
  getActiveGoodsCatalog,
  getDynamicPortItemBias,
  ensureActivePortQuotes,
  assembleFarSeaChart as assembleFarSeaChartCore,
} from '../economy/core/farSeaVoyageEngine.js';

/**
 * Stillwater Archipelago v2.1 Deterministic Cozy Economy & Maritime Trade Engine.
 * Strictly implements every invariant in `docs/ECONOMY_BALANCE_V2.md`:
 * - Idempotent 07:00 Morning & 18:00 Evening settlement (`D{day}_morning` / `D{day}_evening`)
 * - 18 standard goods across 4 ports with clamped damping supply/demand quotes
 * - 48-slot per-port player warehouse with atomic cash & cargo reservations
 * - 6 production buildings with PM1/PM2 methods & automatic loss protection
 * - 4 Stillwater resident groups (SoL 1..10) & 3-day high-SoL decoration badges
 * - 1-4 Merchant Schooners (8 slots each), 6 routes, bonded warehouse & 4 Autonomous Charters
 * - Zero-bankruptcy relief (2 emergency wheat seeds + communal seedling pots + 20-coin ration buyback)
 */

function clip(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function roundMoneyCeil(v) {
  return Math.ceil(v - 1e-9);
}

function roundMoneyFloor(v) {
  return Math.floor(v + 1e-9);
}

export function createEconomyEngine({ gameState, eventBus, farmSystem = null, evaluateFishValue = null }) {
  function getEcon() {
    if (!gameState.data.economy || !gameState.data.economy.ports) {
      gameState.data.economy = createDefaultEconomyState(gameState.data.day || 1);
    }
    if (!gameState.data.economy.builtWorkshops) {
      gameState.data.economy.builtWorkshops = {};
    }
    if ((gameState.data.economy.schemaVersion || 0) < ECONOMY_EXPANSION_SCHEMA_VERSION) {
      migrateEconomyToV9(gameState.data.economy, gameState.data.day || 1);
    }
    return gameState.data.economy;
  }

  function nextId(prefix) {
    const e = getEcon();
    const seq = e.nextOrderSeq || 1;
    e.nextOrderSeq = seq + 1;
    return `${prefix}_${gameState.data.day}_${seq}`;
  }

  function pushGazette(text, kind = 'info') {
    const e = getEcon();
    if (!e.ledger.gazette) e.ledger.gazette = [];
    e.ledger.gazette.unshift({
      day: gameState.data.day,
      kind,
      text,
    });
    if (e.ledger.gazette.length > 28) e.ledger.gazette.length = 28;
  }

  function notify(saveNowFlag = false) {
    eventBus?.emit('economy:changed', getEcon());
    eventBus?.emit('state:changed', gameState.data);
    if (saveNowFlag) gameState.saveNow?.();
    else gameState.scheduleSave?.();
  }

  // ---------------------------------------------------------------------------
  // Warehouse & Atomic Reservation Helpers
  // ---------------------------------------------------------------------------
  function getWarehouseSlotEntry(portId, goodId) {
    const port = getEcon().ports[portId];
    if (!port) return null;
    if (!port.warehouse[goodId]) {
      port.warehouse[goodId] = { qty: 0, reserved: 0, avgCost: getAnyGoodSpec(goodId)?.basePrice || 20, bondedQty: 0 };
    }
    return port.warehouse[goodId];
  }

  function getWarehouseQty(portId, goodId) {
    const entry = getEcon().ports[portId]?.warehouse?.[goodId];
    return entry ? Math.max(0, entry.qty || 0) : 0;
  }

  function getWarehouseAvailableQty(portId, goodId) {
    const entry = getEcon().ports[portId]?.warehouse?.[goodId];
    if (!entry) return 0;
    return Math.max(0, (entry.qty || 0) - (entry.reserved || 0));
  }

  function getPortUsedUnits(portId) {
    const port = getEcon().ports[portId];
    if (!port) return 0;
    let total = 0;
    for (const entry of Object.values(port.warehouse || {})) {
      total += Math.max(0, entry?.qty || 0);
    }
    return total;
  }

  function getPortPendingIncomingUnits(portId) {
    const e = getEcon();
    let incoming = 0;
    for (const ord of e.orders || []) {
      if (ord.portId === portId && ord.side === 'buy' && ord.status === 'pending') {
        incoming += ord.qty;
      }
    }
    if (portId === 'stillwater') {
      for (const b of Object.values(e.buildings || {})) {
        if (b.scheduledBatch?.outputs) {
          for (const qty of Object.values(b.scheduledBatch.outputs)) incoming += qty;
        }
        for (const q of b.overnightQueue || []) {
          for (const qty of Object.values(q.outputs || {})) incoming += qty;
        }
      }
    }
    for (const ship of e.fleet?.ships || []) {
      if (ship.voyage && ship.voyage.toPort === portId && (ship.status === 'scheduled' || ship.status === 'sailing')) {
        for (const item of ship.voyage.items || []) incoming += item.qty;
      }
    }
    return incoming;
  }

  function getPortCapacity(portId) {
    let cap = WAREHOUSE_CAPACITY_PER_PORT;
    if (portId === 'stillwater') {
      const built = getEcon().builtWorkshops || {};
      for (const spec of VACANT_WORKSHOPS_CATALOG) {
        if (built[spec.lotId] && spec.perk?.stillwaterCapacityBonus) {
          cap += spec.perk.stillwaterCapacityBonus;
        }
      }
    }
    return cap;
  }

  function getPortFreeSpace(portId) {
    return Math.max(0, getPortCapacity(portId) - getPortUsedUnits(portId) - getPortPendingIncomingUnits(portId));
  }

  function getEffectiveRecipe(buildingId, recipe) {
    if (!recipe) return null;
    const built = getEcon().builtWorkshops || {};
    let feeDiscount = 0;
    const outputs = { ...(recipe.outputs || {}) };
    for (const spec of VACANT_WORKSHOPS_CATALOG) {
      if (!built[spec.lotId] || spec.perk?.buildingId !== buildingId) continue;
      if (spec.perk.feeDiscount) feeDiscount += spec.perk.feeDiscount;
      for (const [gid, extra] of Object.entries(spec.perk.bonusOutputs || {})) {
        outputs[gid] = (outputs[gid] || 0) + extra;
      }
    }
    const ctx = getCalendarDayContext(gameState.data.worldSeed, gameState.data.day || 1);
    const seasonal = getSeasonalWorkshopBonus(buildingId, ctx.seasonId, ctx.calendarWeather);
    for (const [gid, extra] of Object.entries(seasonal.bonusOutputs || {})) {
      outputs[gid] = (outputs[gid] || 0) + extra;
    }
    const rawFee = Math.max(0, (recipe.fee || 0) - feeDiscount);
    const fee = Math.max(0, Math.round(rawFee * (seasonal.feeMultiplier || 1)));
    return {
      ...recipe,
      fee,
      feeDiscount,
      seasonBonusNote: seasonal.noteZh || '',
      outputs,
    };
  }

  function addWarehouseStock(portId, goodId, qty, unitCost, bonded = false) {
    if (qty <= 0) return;
    const entry = getWarehouseSlotEntry(portId, goodId);
    const oldQty = entry.qty || 0;
    const newQty = oldQty + qty;
    entry.avgCost = newQty > 0 ? (oldQty * (entry.avgCost || unitCost) + qty * unitCost) / newQty : unitCost;
    entry.qty = newQty;
    if (bonded) entry.bondedQty = (entry.bondedQty || 0) + qty;
  }

  function removeWarehouseStock(portId, goodId, qty, fromReserved = false) {
    const entry = getWarehouseSlotEntry(portId, goodId);
    if (!entry || entry.qty < qty) return false;
    entry.qty -= qty;
    if (fromReserved) {
      entry.reserved = Math.max(0, (entry.reserved || 0) - qty);
    }
    if (entry.bondedQty > entry.qty) entry.bondedQty = entry.qty;
    return true;
  }

  function getReservedCash() {
    const e = getEcon();
    let total = 0;
    for (const ord of e.orders || []) {
      if (ord.status === 'pending' && ord.side === 'buy') total += ord.cashReserved || 0;
    }
    for (const b of Object.values(e.buildings || {})) {
      if (b.scheduledBatch) total += b.scheduledBatch.feeReserved || 0;
    }
    for (const ship of e.fleet?.ships || []) {
      if (ship.status === 'scheduled' && ship.voyage) {
        total += ship.voyage.cashReserved || 0;
      }
    }
    return total;
  }

  function getAvailableCash() {
    return Math.max(0, (gameState.data.coins || 0) - getReservedCash());
  }

  function getQuote(portId, goodId) {
    return getEcon().ports[portId]?.quotes?.[goodId] || null;
  }

  // ---------------------------------------------------------------------------
  // Unlock Progression Helpers
  // ---------------------------------------------------------------------------
  function refreshUnlocks() {
    const e = getEcon();
    const day = gameState.data.day || 1;
    const ms = e.milestones || {};

    for (const b of BUILDINGS_CATALOG) {
      const st = e.buildings[b.id];
      if (!st || st.unlocked) continue;
      const r = b.unlockRule || {};
      let ok = false;
      if (r.day && day >= r.day) ok = true;
      if (r.soldCrops && (ms.soldCrops || 0) >= r.soldCrops) ok = true;
      if (r.harvestedWheat && (ms.harvestedWheat || 0) >= r.harvestedWheat) ok = true;
      if (r.soldOldMarketFish && (ms.soldOldMarketFish || 0) >= r.soldOldMarketFish) ok = true;
      if (r.completedRequests && (ms.completedRequests || 0) >= r.completedRequests) ok = true;
      if (r.visitedWhitecliff && e.fleet.visitedPorts.includes('whitecliff')) ok = true;
      if (ok) {
        st.unlocked = true;
        pushGazette(`🏭 「${b.nameZh}」已自动获得经营许可，现可安排每日生产批次！`, 'unlock');
      }
    }

    // Ship 1 unlocks automatically for free at Day 5 (Section 6)
    const ship1 = e.fleet.ships[0];
    if (ship1 && !ship1.unlocked && day >= SHIP_UNLOCK_SPECS[0].unlockDay) {
      ship1.unlocked = true;
      pushGazette('⛵ 第 5 天自治委托船「海风贸易号」已驶入静水东港 1 号泊位，零押金启用！', 'unlock');
    }
  }

  function getWeightedIslandSoL() {
    const e = getEcon();
    let num = 0;
    let den = 0;
    for (const pg of POP_GROUPS_CATALOG) {
      const st = e.pops[pg.id];
      if (!st) continue;
      num += st.sol * pg.households;
      den += pg.households;
    }
    return den > 0 ? num / den : 5.0;
  }

  // ---------------------------------------------------------------------------
  // 1. Morning Settlement (07:00) — Deterministic & Idempotent
  // ---------------------------------------------------------------------------
  function runMorningSettlement(day = gameState.data.day, { skipFarmGrowth = false, calendarContext = null } = {}) {
    const e = getEcon();
    const phaseKey = `D${day}_morning`;
    if (e.processedPhases[phaseKey] || (e.settlementMarks?.lastMorningDay || 0) >= day) {
      return { ok: true, skipped: true };
    }
    const calCtx = calendarContext || getCalendarDayContext(gameState.data.worldSeed, day);

    // Reset daily counters & daily ledger
    if (e.ledger.today && e.ledger.today.day !== day) {
      e.ledger.history.unshift({ ...e.ledger.today });
      if (e.ledger.history.length > 30) e.ledger.history.length = 30;
      e.ledger.today = {
        day,
        operatingNet: 0,
        inventoryDelta: 0,
        upgradeSpent: 0,
        oldFishMarketRevenue: 0,
        taxPaid: 0,
        freightPaid: 0,
      };
    }
    e.dailyCounters = { day, freshFishPacked: 0, directionGoodSlots: {} };

    // (1) Deliver arriving ships & overnight completed production batches into port warehouses
    let arrivedShipsCount = 0;
    for (const ship of e.fleet.ships) {
      if (ship.status === 'sailing' && ship.voyage && ship.voyage.arrivalDay <= day) {
        const v = ship.voyage;
        ship.portId = v.toPort;
        ship.status = 'docked';
        if (!e.fleet.visitedPorts.includes(v.toPort)) {
          e.fleet.visitedPorts.push(v.toPort);
        }

        if (!v.isEmptyReposition && Array.isArray(v.items) && v.items.length) {
          let totalUnits = 0;
          for (const it of v.items) totalUnits += it.qty;
          let allocatedFee = 0;

          for (let idx = 0; idx < v.items.length; idx++) {
            const it = v.items[idx];
            const feeShare =
              idx === v.items.length - 1
                ? v.fixedFee - allocatedFee
                : Math.floor((v.fixedFee * it.qty) / Math.max(1, totalUnits));
            allocatedFee += feeShare;
            const landedUnitCost = (it.totalCostBasis + it.exportTaxPaid + feeShare) / Math.max(1, it.qty);
            addWarehouseStock(v.toPort, it.goodId, it.qty, landedUnitCost, true);
            const dq = e.ports[v.toPort]?.quotes?.[it.goodId];
            if (dq) dq.lastArrivedSupply = (dq.lastArrivedSupply || 0) + it.qty;
          }

          // Store arrived voyage for auto-sell or manual clearance at destination
          ship.lastArrivedVoyage = {
            ...v,
            arrivedDay: day,
            settled: false,
            soldProceedsNet: 0,
            soldQty: 0,
            totalQty: totalUnits,
          };
          arrivedShipsCount++;
          applyArrivalHoldPerks({
            econ: e,
            ship,
            voyage: v,
            addWarehouseStock,
            getPortFreeSpace,
            goodsById: GOODS_BY_ID,
            pushGazette,
          });
          pushGazette(
            `⛵ 「${ship.nameZh}」已抵达${getAnyPortSpec(v.toPort)?.nameZh}，${totalUnits} 件货已入港仓！`,
            'trade'
          );
        } else {
          pushGazette(`⛵ 空船「${ship.nameZh}」已调拨抵达${getAnyPortSpec(v.toPort)?.nameZh}。`, 'trade');
        }
        ship.voyage = null;
      }
    }

    // (1b) v2.6 Phase 4: Settle returning East Harbor working fishing vessels (bypasses 8/day hand-basket cap!)
    settleMorningFisheryVessels({
      econ: e,
      day,
      gameState,
      getPortFreeSpace,
      addWarehouseStock,
      goodsById: GOODS_BY_ID,
      pushGazette,
    });

    let completedBatchesCount = 0;
    for (const bSpec of BUILDINGS_CATALOG) {
      const bSt = e.buildings[bSpec.id];
      if (!bSt || !Array.isArray(bSt.overnightQueue) || !bSt.overnightQueue.length) continue;
      for (const item of bSt.overnightQueue) {
        for (const [goodId, qty] of Object.entries(item.outputs || {})) {
          const uCost = item.unitCostMap?.[goodId] ?? GOODS_BY_ID[goodId]?.basePrice ?? 20;
          addWarehouseStock('stillwater', goodId, qty, uCost, false);
          const sq = e.ports.stillwater.quotes[goodId];
          if (sq) sq.lastCompletedSupply = (sq.lastCompletedSupply || 0) + qty;
        }
        completedBatchesCount++;
      }
      bSt.overnightQueue = [];
    }

    // (2) Single idempotent morning crop growth + authoritative weather moistening + relief seedling pots
    if (!skipFarmGrowth && e.lastFarmGrowthDay !== day) {
      e.lastFarmGrowthDay = day;
      if (farmSystem && typeof farmSystem.advanceOvernight === 'function') {
        const farmRes = farmSystem.advanceOvernight({ day, calendarContext: calCtx });
        if (farmRes?.autoWateredCount > 0) {
          const wName = calCtx.calendarWeather === 'snowfall' ? '海滨柔雪融润了耐寒作物' : '清晨太阳雨已自动浇透全部菜地';
          pushGazette(`🌦️ ${wName}（共 ${farmRes.autoWateredCount} 格免浇水）。`, 'morning');
        }
      }
      // Advance communal emergency relief seedling pots if watered
      for (const pot of e.relief.pots || []) {
        if (pot.active && pot.watered && !pot.ripe) {
          pot.ripe = true;
          pot.watered = false;
        }
      }
    }

    // (3) Apply scheduled Charter & PM recipe switches
    if (e.charter.pendingId && CHARTERS_BY_ID[e.charter.pendingId]) {
      e.charter.activeId = e.charter.pendingId;
      e.charter.pendingId = null;
      pushGazette(`📜 自治宪章今日生效：「${CHARTERS_BY_ID[e.charter.activeId].nameZh}」。`, 'charter');
    }
    for (const bSt of Object.values(e.buildings)) {
      if (bSt.pendingRecipeId) {
        bSt.activeRecipeId = bSt.pendingRecipeId;
        bSt.pendingRecipeId = null;
      }
    }

    // (4) Refresh unlocks (Day 3/4/5/6 & milestones)
    refreshUnlocks();

    // (5) Estimate Stillwater resident demand H using yesterday's prices & this morning's budget
    const stillwaterHEst = {};
    for (const g of GOODS_CATALOG) stillwaterHEst[g.id] = 0;
    for (const pg of POP_GROUPS_CATALOG) {
      const pop = e.pops[pg.id];
      const morningBudget = pg.fixedBudget + Math.min(24, pop.jobBonusNextMorning || 0);
      let needCost = 0;
      for (const it of pg.essential) {
        needCost += it.qty * (e.ports.stillwater.quotes[it.goodId]?.ask || GOODS_BY_ID[it.goodId].basePrice);
      }
      const afford = clip(morningBudget / Math.max(1, needCost), 0, 1);
      for (const it of pg.essential) {
        stillwaterHEst[it.goodId] += it.qty * afford;
      }
    }

    // (5b) v2.6 Phase 3: Advance Seaside Tavern Herald & Weekly Contracts (strictly silent on Day 1..5!)
    advanceTavernMorning({
      econ: e,
      day,
      worldSeed: gameState.data.worldSeed,
      pushGazette,
    });

    // (6) Compute & freeze today's active-port quotes (4 base + unlocked far-sea ports), public reserve & daily caps
    ensureActivePortQuotes(e);
    const activePortsList = getActivePortsCatalog(e);
    const activeGoodsList = getActiveGoodsCatalog(e);
    const isInitialBootstrap = Object.keys(e.processedPhases).length === 0;
    for (const p of activePortsList) {
      const guildQuotaBonus = getPortGuildQuotaBonus(e, p.id);
      for (const g of activeGoodsList) {
        const q = e.ports[p.id].quotes[g.id];
        const k = getDynamicPortItemBias(p.id, g.id);
        const Q = g.normalFlow;
        const B = g.basePrice;
        const S0 = Q * (1 - k * 0.5);
        const D0 = Q * (1 + k * 0.5);
        const h0 = p.id === 'stillwater' ? STILLWATER_H0_BY_GOOD[g.id] || 0 : 0;

        // Public reserve release when yesterday's price > 1.18B
        let reserveReleased = 0;
        if (!isInitialBootstrap && q.price > 1.18 * B && q.publicReserve > 0) {
          reserveReleased = Math.min(q.publicReserve, Math.floor(0.25 * Q));
          q.publicReserve -= reserveReleased;
        }
        q.reserveReleasedToday = reserveReleased;

        if (!isInitialBootstrap) {
          const carryS = Math.min(0.5 * Q, q.carrySupply || 0);
          const carryD = Math.min(0.5 * Q, q.carryDemand || 0);
          const seasonPulse = getSeasonalPortPulse(
            calCtx.seasonId,
            p.id,
            g.id,
            calCtx.calendarWeather,
            g.category
          );
          const seasonSupplyBoost = seasonPulse < 0 ? -seasonPulse * Q : 0;
          const seasonDemandBoost = seasonPulse > 0 ? seasonPulse * Q : 0;
          const heraldPulse = lookupHeraldPulse(e, day, p.id, g.id);
          const heraldDemandBoost = heraldPulse > 0 ? heraldPulse * Q : 0;
          const effS =
            S0 +
            (q.lastArrivedSupply || 0) +
            (q.lastCompletedSupply || 0) +
            (q.dayTradePulseS || 0) +
            reserveReleased +
            carryS +
            seasonSupplyBoost;
          const popDelta = p.id === 'stillwater' ? (stillwaterHEst[g.id] || 0) - h0 : 0;
          const effD = D0 + (q.dayTradePulseD || 0) + carryD + popDelta + seasonDemandBoost + heraldDemandBoost;

          const mStar = clip(1 + (0.6 * (effD - effS)) / Q, 0.7, 1.45);
          const step = clip(0.55 * (mStar - q.m), -0.12, 0.12);
          const nextM = clip(q.m + step, 0.7, 1.45);

          q.prevM = q.m;
          q.prevAsk = q.ask;
          q.prevBid = q.bid;
          q.m = Number(nextM.toFixed(6));
          q.price = Number((B * q.m).toFixed(4));
          q.ask = roundMoneyCeil(q.price * 1.05);
          q.bid = roundMoneyFloor(q.price * 0.95);
          q.nextPressure = Number((mStar - q.m).toFixed(4));
        } else {
          const m0 = clip(1 + 0.6 * k, 0.7, 1.45);
          q.prevM = Number(m0.toFixed(6));
          q.m = Number(m0.toFixed(6));
          q.price = Number((B * q.m).toFixed(4));
          q.ask = roundMoneyCeil(q.price * 1.05);
          q.bid = roundMoneyFloor(q.price * 0.95);
          q.prevAsk = q.ask;
          q.prevBid = q.bid;
          q.nextPressure = 0;
        }

        // Refresh daily trade quotas & clear consumed pulses
        q.npcSupplyLeft = Math.floor(S0) + reserveReleased + guildQuotaBonus;
        q.npcDemandLeft = Math.floor(Math.max(0, D0 - h0)) + guildQuotaBonus;
        q.playerBuyLeft = Q;
        q.playerSellLeft = Q;
        q.dayTradePulseS = 0;
        q.dayTradePulseD = 0;
        q.lastArrivedSupply = 0;
        q.lastCompletedSupply = 0;
        q.carrySupply = 0;
        q.carryDemand = 0;
      }
    }

    // Record 14-day ring-buffer price history snapshots & morning idempotency lock
    recordMorningPriceHistory(e, day, { isInitialBootstrap });

    // Auto-sell arrived voyage cargo ONLY if full sale at destination yields net >= 0 (Section 6)
    for (const ship of e.fleet.ships) {
      const av = ship.lastArrivedVoyage;
      if (av && !av.settled && av.autoSell) {
        const res = trySellArrivedVoyage(ship.slot, { enforceProfitGuard: true });
        if (!res.ok && res.reason) {
          pushGazette(`📦 「${ship.nameZh}」到港待价：${res.reason}（货已保税留仓，可随时手动卖出）。`, 'info');
        }
      }
    }

    e.marketOpen = true;
    e.processedPhases[phaseKey] = true;

    // (7) v2.6 Phase 4: Run Wage-Jar Stewards (strictly zero deduction from `state.coins`!)
    if (!isInitialBootstrap) {
      runMorningStewards({
        econ: e,
        day,
        farmSystem,
        depositCropFromBackpack,
        scheduleProductionBatch,
        trySellArrivedVoyage,
        deliverContractFromWarehouse,
        pushGazette,
      });
    }

    if (arrivedShipsCount > 0 || completedBatchesCount > 0) {
      pushGazette(
        `🌅 第 ${day} 天晨市开盘：到港商船 ${arrivedShipsCount} 艘，完工工坊批次 ${completedBatchesCount} 批，四港报价已冻结。`,
        'morning'
      );
    } else if (!isInitialBootstrap) {
      pushGazette(`🌅 第 ${day} 天晨市开盘：四港最新供需报价已挂牌。`, 'morning');
    }

    notify(true);
    return { ok: true, day, arrivedShipsCount, completedBatchesCount };
  }

  // ---------------------------------------------------------------------------
  // 2. Evening Settlement (18:00) — Deterministic & Idempotent
  // ---------------------------------------------------------------------------
  function runEveningSettlement(day = gameState.data.day) {
    const e = getEcon();
    const phaseKey = `D${day}_evening`;
    if (e.processedPhases[phaseKey] || (e.settlementMarks?.lastEveningDay || 0) >= day) {
      return { ok: true, skipped: true };
    }
    // Ensure morning ran first if somehow skipped
    if (!e.processedPhases[`D${day}_morning`]) {
      runMorningSettlement(day, { skipFarmGrowth: true });
    }

    e.marketOpen = false;
    const swQuotes = e.ports.stillwater.quotes;

    // Step A: Collect Stillwater pending player sell orders to feed residents & market atomically
    const pendingOrders = (e.orders || []).filter((o) => o.status === 'pending');
    pendingOrders.sort((a, b) => (a.seq || 0) - (b.seq || 0));

    // Step B: Settle Stillwater 4 Resident Pop Groups (Essentials E -> Upgrades U -> SoL update)
    let highSolGroupsCount = 0;
    for (const pg of POP_GROUPS_CATALOG) {
      const pop = e.pops[pg.id];
      let budget = pg.fixedBudget + Math.min(24, pop.jobBonusNextMorning || 0);
      pop.jobBonusNextMorning = 0;

      // Essential basket cost C at today's ask
      let costC = 0;
      let totalEUnits = 0;
      for (const it of pg.essential) {
        costC += it.qty * swQuotes[it.goodId].ask;
        totalEUnits += it.qty;
      }
      const A = clip(budget / Math.max(1, costC), 0, 1);

      let fulfilledE = 0;
      const missingE = [];
      for (const it of pg.essential) {
        const q = swQuotes[it.goodId];
        const unitPrice = q.ask;
        let need = it.qty;
        let got = 0;
        // 1) Satisfy from today's NPC supply (+ released public reserve relief up to floor(0.15*Q))
        const reliefCap = Math.min(q.reserveReleasedToday || 0, Math.floor(0.15 * GOODS_BY_ID[it.goodId].normalFlow));
        const availNpc = Math.max(0, q.npcSupplyLeft || 0);
        const maxAfford = Math.floor(budget / Math.max(1, unitPrice));
        const takeNpc = Math.min(need, availNpc + reliefCap, maxAfford);
        if (takeNpc > 0) {
          const fromNpc = Math.min(takeNpc, q.npcSupplyLeft);
          q.npcSupplyLeft -= fromNpc;
          if (takeNpc > fromNpc) {
            q.reserveReleasedToday = Math.max(0, (q.reserveReleasedToday || 0) - (takeNpc - fromNpc));
          }
          budget -= takeNpc * unitPrice;
          need -= takeNpc;
          got += takeNpc;
        }
        // 2) If still needed, buy directly from queued player sell orders in Stillwater!
        if (need > 0 && budget >= unitPrice) {
          for (const ord of pendingOrders) {
            if (need <= 0 || budget < unitPrice) break;
            if (ord.portId !== 'stillwater' || ord.side !== 'sell' || ord.goodId !== it.goodId) continue;
            const remOrd = ord.qty - (ord.filledQty || 0);
            if (remOrd <= 0) continue;
            const takeP = Math.min(need, remOrd, Math.floor(budget / unitPrice));
            if (takeP > 0) {
              ord.filledQty = (ord.filledQty || 0) + takeP;
              budget -= takeP * unitPrice;
              need -= takeP;
              got += takeP;
            }
          }
        }
        fulfilledE += got;
        if (need > 0) {
          missingE.push({ goodId: it.goodId, qty: need });
          q.carryDemand = (q.carryDemand || 0) + need;
        }
      }

      const E = totalEUnits > 0 ? fulfilledE / totalEUnits : 1;
      pop.missingEssentials = missingE;

      // Upgrade basket U (fractional remainder accumulator)
      const uMult = 0.6 + (0.4 * (pop.sol - 1)) / 9;
      let uTargetTotal = 0;
      const uTargets = [];
      for (let i = 0; i < pg.upgrade.length; i++) {
        const it = pg.upgrade[i];
        const acc = (pop.upgradeRemainders[i] || 0) + uMult * it.qty;
        const want = Math.min(it.qty, Math.floor(acc + 1e-9));
        pop.upgradeRemainders[i] = Number((acc - want).toFixed(4));
        uTargets.push({ goodId: it.goodId, qty: want });
        uTargetTotal += want;
      }

      let U = 0;
      let boughtUpgradeToday = 0;
      if (E >= 0.8) {
        if (uTargetTotal > 0) {
          for (const ut of uTargets) {
            if (ut.qty <= 0) continue;
            const q = swQuotes[ut.goodId];
            const unitPrice = q.ask;
            let need = ut.qty;
            const maxAfford = Math.floor(budget / Math.max(1, unitPrice));
            if (maxAfford <= 0) continue;
            const takeNpc = Math.min(need, Math.max(0, q.npcSupplyLeft || 0), maxAfford);
            if (takeNpc > 0) {
              q.npcSupplyLeft -= takeNpc;
              budget -= takeNpc * unitPrice;
              need -= takeNpc;
              boughtUpgradeToday += takeNpc;
            }
            if (need > 0 && budget >= unitPrice) {
              for (const ord of pendingOrders) {
                if (need <= 0 || budget < unitPrice) break;
                if (ord.portId !== 'stillwater' || ord.side !== 'sell' || ord.goodId !== ut.goodId) continue;
                const remOrd = ord.qty - (ord.filledQty || 0);
                if (remOrd <= 0) continue;
                const takeP = Math.min(need, remOrd, Math.floor(budget / unitPrice));
                if (takeP > 0) {
                  ord.filledQty = (ord.filledQty || 0) + takeP;
                  budget -= takeP * unitPrice;
                  need -= takeP;
                  boughtUpgradeToday += takeP;
                }
              }
            }
          }
          U = boughtUpgradeToday / uTargetTotal;
          pop.prevHadUpgradeTarget = true;
          pop.prevUpgradeRatio = U;
        } else {
          U = pop.prevHadUpgradeTarget ? pop.prevUpgradeRatio : 0;
        }
      } else {
        U = 0;
      }

      const T = 1 + 9 * (0.65 * E + 0.3 * U + 0.05 * E * A);
      const nextSol = clip(pop.sol + clip(0.35 * (T - pop.sol), -0.65, 0.8), 1, 10);
      pop.lastE = Number(E.toFixed(3));
      pop.lastU = Number(U.toFixed(3));
      pop.lastA = Number(A.toFixed(3));
      pop.lastTarget = Number(T.toFixed(3));
      pop.sol = Number(nextSol.toFixed(4));

      if (Math.round(pop.sol) >= 8) {
        pop.highSolStreak = (pop.highSolStreak || 0) + 1;
        if (boughtUpgradeToday > 0) pop.boughtUpgradeStreakDays = (pop.boughtUpgradeStreakDays || 0) + 1;
      } else {
        pop.highSolStreak = 0;
        pop.boughtUpgradeStreakDays = 0;
      }
      if (pop.highSolStreak >= 3 && pop.boughtUpgradeStreakDays >= 1) {
        highSolGroupsCount++;
      }
    }

    if (highSolGroupsCount >= 2) {
      e.decorationBadges = (e.decorationBadges || 0) + 1;
      if (e.longTermProgression) {
        e.longTermProgression.totalBadgesEarned = Math.max(
          e.decorationBadges,
          (e.longTermProgression.totalBadgesEarned || 0) + 1
        );
      }
      for (const pg of POP_GROUPS_CATALOG) {
        const pop = e.pops[pg.id];
        if (pop.highSolStreak >= 3) {
          pop.highSolStreak = 0;
          pop.boughtUpgradeStreakDays = 0;
        }
      }
      pushGazette('🎀 两组居民连续 3 日生活水准 ≥ 8，岛屿荣获 1 枚「街区装饰章」！', 'sol');
    }

    // Step C: Settle all pending Player Buy & Sell Orders atomically across all 4 ports
    for (const ord of pendingOrders) {
      const q = e.ports[ord.portId]?.quotes?.[ord.goodId];
      if (!q) {
        ord.status = 'cancelled';
        continue;
      }
      if (ord.side === 'buy') {
        const fill = Math.min(ord.qty, Math.max(0, q.npcSupplyLeft || 0));
        if (fill > 0) {
          const totalPaid = fill * ord.lockedPrice;
          if ((gameState.data.coins || 0) >= totalPaid) {
            gameState.data.coins -= totalPaid;
            q.npcSupplyLeft -= fill;
            q.dayTradePulseD = (q.dayTradePulseD || 0) + fill;
            addWarehouseStock(ord.portId, ord.goodId, fill, ord.lockedPrice, false);
            e.ledger.today.operatingNet -= totalPaid;
            e.ledger.today.inventoryDelta += totalPaid;
            ord.filledQty = fill;
            ord.status = 'filled';
            if (ord.portId !== 'stillwater' && e.portsExt?.[ord.portId]) {
              e.portsExt[ord.portId].reputationExp = (e.portsExt[ord.portId].reputationExp || 0) + 2;
            }
          } else {
            ord.status = 'unfilled';
          }
        } else {
          q.carryDemand = (q.carryDemand || 0) + ord.qty;
          ord.status = 'unfilled';
        }
      } else if (ord.side === 'sell') {
        const alreadyFilledByPops = ord.filledQty || 0;
        const rem = ord.qty - alreadyFilledByPops;
        const fillNpc = Math.min(rem, Math.max(0, q.npcDemandLeft || 0));
        const totalFill = alreadyFilledByPops + fillNpc;
        if (fillNpc > 0) q.npcDemandLeft -= fillNpc;

        const entry = getWarehouseSlotEntry(ord.portId, ord.goodId);
        // Release unfilled reservation cleanly
        if (totalFill < ord.qty && entry) {
          entry.reserved = Math.max(0, (entry.reserved || 0) - (ord.qty - totalFill));
          q.carrySupply = (q.carrySupply || 0) + (ord.qty - totalFill);
        }
        if (totalFill > 0) {
          const avgCost = entry?.avgCost || ord.lockedPrice;
          removeWarehouseStock(ord.portId, ord.goodId, totalFill, true);
          const proceeds = totalFill * ord.lockedPrice;
          gameState.data.coins += proceeds;
          q.dayTradePulseS = (q.dayTradePulseS || 0) + totalFill;
          e.ledger.today.operatingNet += proceeds;
          e.ledger.today.inventoryDelta -= Math.round(avgCost * totalFill);
          if (GOODS_BY_ID[ord.goodId]?.farmCropId) {
            e.milestones.soldCrops = (e.milestones.soldCrops || 0) + totalFill;
          }
          ord.filledQty = totalFill;
          ord.status = 'filled';
          if (ord.portId !== 'stillwater' && e.portsExt?.[ord.portId]) {
            e.portsExt[ord.portId].reputationExp = (e.portsExt[ord.portId].reputationExp || 0) + 2;
          }
        } else {
          ord.status = 'unfilled';
        }
      }
      ord.cashReserved = 0;
    }
    e.orders = [];

    // Step D: Civic Emergency Ration buyback (20 coins per first relief wheat unit, max 2)
    if ((e.relief.rationUnitsRemaining || 0) > 0) {
      const units = Math.min(2, e.relief.rationUnitsRemaining);
      const payout = units * 20;
      gameState.data.coins += payout;
      e.relief.rationUnitsRemaining -= units;
      e.ledger.today.operatingNet += payout;
      pushGazette(`🌾 自治口粮专项收购了 ${units} 份救济麦，拨付 ${payout} 贝币。`, 'relief');
    }

    // Step E: Execute scheduled Production Batches (deduct inputs & fee, queue for next 07:00)
    for (const bSpec of BUILDINGS_CATALOG) {
      const bSt = e.buildings[bSpec.id];
      const batch = bSt?.scheduledBatch;
      if (!batch) continue;
      const baseRecipe = bSpec.recipes.find((r) => r.id === batch.recipeId);
      if (!baseRecipe) {
        bSt.scheduledBatch = null;
        continue;
      }
      const effRecipe = getEffectiveRecipe(bSpec.id, baseRecipe);
      const fee = batch.feeReserved ?? effRecipe.fee ?? 0;
      const outputs = batch.outputs || effRecipe.outputs;
      if ((gameState.data.coins || 0) < fee) {
        // Release reserved inputs cleanly if somehow insufficient
        for (const [gid, qty] of Object.entries(effRecipe.inputs || {})) {
          const entry = getWarehouseSlotEntry('stillwater', gid);
          if (entry) entry.reserved = Math.max(0, (entry.reserved || 0) - qty);
        }
        bSt.scheduledBatch = null;
        continue;
      }

      gameState.data.coins -= fee;
      e.ledger.today.operatingNet -= fee;
      let totalCost = fee;
      for (const [gid, qty] of Object.entries(effRecipe.inputs || {})) {
        const entry = getWarehouseSlotEntry('stillwater', gid);
        const uCost = entry?.avgCost || GOODS_BY_ID[gid]?.basePrice || 20;
        totalCost += uCost * qty;
        removeWarehouseStock('stillwater', gid, qty, true);
        e.ports.stillwater.quotes[gid].dayTradePulseD =
          (e.ports.stillwater.quotes[gid].dayTradePulseD || 0) + qty;
      }
      const totalOutQty = Object.values(outputs).reduce((a, b) => a + b, 0);
      const unitCostMap = {};
      for (const gid of Object.keys(outputs)) {
        unitCostMap[gid] = totalOutQty > 0 ? totalCost / totalOutQty : 20;
      }
      bSt.overnightQueue.push({
        orderId: batch.orderId,
        recipeId: effRecipe.id,
        outputs: { ...outputs },
        unitCostMap,
      });
      bSt.scheduledBatch = null;

      // Credit +8 job bonus to associated pop group for tomorrow morning!
      const pop = e.pops[bSpec.popGroupId];
      if (pop) pop.jobBonusNextMorning = Math.min(24, (pop.jobBonusNextMorning || 0) + 8);
    }

    // Step F: Launch scheduled Merchant Schooner Voyages (deduct freight & export tax, set sail!)
    for (const ship of e.fleet.ships) {
      if (ship.status !== 'scheduled' || !ship.voyage) continue;
      const v = ship.voyage;
      const cashNeed = v.cashReserved || 0;
      if ((gameState.data.coins || 0) < cashNeed) {
        // Cancel cleanly & release warehouse reservations
        cancelScheduledVoyage(ship.slot, true);
        continue;
      }

      if (!v.isEmptyReposition) {
        gameState.data.coins -= cashNeed;
        e.ledger.today.operatingNet -= cashNeed;
        e.ledger.today.taxPaid += v.exportTaxTotal || 0;
        e.ledger.today.freightPaid += v.fixedFee || 0;

        for (const it of v.items) {
          if (it.source === 'warehouse') {
            removeWarehouseStock(v.fromPort, it.goodId, it.qty, true);
          } else {
            const sq = e.ports[v.fromPort]?.quotes?.[it.goodId];
            if (sq) {
              sq.npcSupplyLeft = Math.max(0, (sq.npcSupplyLeft || 0) - it.qty);
              sq.dayTradePulseD = (sq.dayTradePulseD || 0) + it.qty;
            }
          }
        }
      }

      v.cashReserved = 0;
      v.departureDay = day;
      v.arrivalDay = day + v.travelDays;
      ship.status = 'sailing';
      pushGazette(
        `⛵ 「${ship.nameZh}」已从${getAnyPortSpec(v.fromPort)?.shortZh}启航驶往${getAnyPortSpec(v.toPort)?.shortZh}（预计第 ${v.arrivalDay} 天晨市抵港）。`,
        'trade'
      );
    }

    // Step F2 (v2.6 Phase 1): Deterministic 1->2->3->4 auto-route fleet dispatch (strict cashReserve & 8-slot cap)
    const activePortsById = Object.fromEntries(getActivePortsCatalog(e).map((p) => [p.id, p]));
    runEveningAutoFleetDispatch({
      econ: e,
      day,
      gameState,
      getQuote,
      getWarehouseAvailableQty,
      getPortFreeSpace,
      estimateVoyage,
      removeWarehouseStock,
      portsById: activePortsById,
      pushGazette,
    });

    // Step F3 (v2.6 Phase 4): Auto-dispatch docked working fishing vessels (respects 150-coin safety pad)
    runEveningFisheryAutoDispatch({
      econ: e,
      day,
      gameState,
      pushGazette,
    });

    // Step G: Public reserve gentle refill from unsold NPC surplus (up to floor(0.125*Q), max cap 2Q)
    const activePortsRefill = getActivePortsCatalog(e);
    const activeGoodsRefill = getActiveGoodsCatalog(e);
    for (const p of activePortsRefill) {
      for (const g of activeGoodsRefill) {
        const q = e.ports[p.id]?.quotes?.[g.id];
        if (!q) continue;
        const maxRes = g.normalFlow * 2;
        if (q.publicReserve < maxRes && (q.npcSupplyLeft || 0) > 0) {
          const refill = Math.min(
            maxRes - q.publicReserve,
            Math.floor(0.125 * g.normalFlow),
            q.npcSupplyLeft
          );
          q.publicReserve += refill;
          q.npcSupplyLeft -= refill;
        }
      }
    }

    e.processedPhases[phaseKey] = true;
    const avgSol = getWeightedIslandSoL().toFixed(1);
    pushGazette(`🌇 第 ${day} 天昏市结算完成：全岛加权生活水准 SoL ${avgSol} / 10。`, 'evening');
    notify(true);
    return { ok: true, day, avgSol: Number(avgSol) };
  }

  // ---------------------------------------------------------------------------
  // 3. Daytime Player Trading, Crop Deposit & Fresh Fish Packing
  // ---------------------------------------------------------------------------
  function depositCropFromBackpack(cropId, qty = 1) {
    const goodId = `crop_${cropId}`;
    const good = GOODS_BY_ID[goodId];
    if (!good) return { ok: false, reason: '无效作物类型' };
    const stackKey = `crop_${cropId}`;
    const have = gameState.getStackCount ? gameState.getStackCount(stackKey) : gameState.data.stacks?.[stackKey] || 0;
    const take = Math.min(have, Math.max(1, Math.floor(qty)));
    if (take <= 0) return { ok: false, reason: `随身背包里没有「${good.nameZh}」` };
    const free = getPortFreeSpace('stillwater');
    if (free < take) return { ok: false, reason: `静水港仓仅余 ${free} 货位，放不下 ${take} 件` };

    if (gameState.addStackItem) {
      gameState.addStackItem(stackKey, -take, { silent: true });
    } else {
      gameState.data.stacks[stackKey] = have - take;
    }
    addWarehouseStock('stillwater', goodId, take, good.basePrice, false);
    notify();
    return { ok: true, goodId, qty: take };
  }

  function previewPackBasketFish(fishUids) {
    const e = getEcon();
    const list = (gameState.data.inventory || []).filter((f) => f.kind === 'fish' && fishUids.includes(f.uid));
    let totalRawValue = 0;
    for (const f of list) {
      const val = evaluateFishValue ? evaluateFishValue(f) : Math.max(16, Math.round((f.lengthCm || 25) * 0.9));
      totalRawValue += val;
    }
    const packedUnits = Math.floor(totalRawValue / FRESH_FISH_PACK_UNIT_VALUE);
    const remainderValue = totalRawValue - packedUnits * FRESH_FISH_PACK_UNIT_VALUE;
    const remainingLimit = Math.max(0, FRESH_FISH_PACK_DAILY_LIMIT - (e.dailyCounters.freshFishPacked || 0));
    const freeSpace = getPortFreeSpace('stillwater');
    return {
      fishCount: list.length,
      totalRawValue,
      packedUnits,
      remainderValue,
      remainingLimit,
      freeSpace,
      canConfirm:
        list.length > 0 &&
        packedUnits >= 1 &&
        packedUnits <= remainingLimit &&
        packedUnits <= freeSpace,
    };
  }

  function confirmPackBasketFish(fishUids) {
    const preview = previewPackBasketFish(fishUids);
    if (!preview.fishCount) return { ok: false, reason: '请先选择至少 1 尾鱼护里的活鱼' };
    if (preview.packedUnits < 1) {
      return {
        ok: false,
        reason: `所选鱼获总估价仅 ${preview.totalRawValue} 贝币，需满 ${FRESH_FISH_PACK_UNIT_VALUE} 贝币才可分装 1 份标准鲜鱼`,
      };
    }
    if (preview.packedUnits > preview.remainingLimit) {
      return {
        ok: false,
        reason: `今日鲜鱼分装额度仅剩 ${preview.remainingLimit} 份（上限 ${FRESH_FISH_PACK_DAILY_LIMIT} 份/日），请减少选鱼数量`,
      };
    }
    if (preview.packedUnits > preview.freeSpace) {
      return { ok: false, reason: `静水港仓仅余 ${preview.freeSpace} 货位，请先腾出仓位` };
    }

    for (const uid of fishUids) {
      if (gameState.removeFishByUid) {
        gameState.removeFishByUid(uid);
      } else {
        const idx = gameState.data.inventory.findIndex((x) => x.uid === uid);
        if (idx >= 0) gameState.data.inventory.splice(idx, 1);
      }
    }
    const e = getEcon();
    e.dailyCounters.freshFishPacked = (e.dailyCounters.freshFishPacked || 0) + preview.packedUnits;
    addWarehouseStock('stillwater', 'fresh_fish', preview.packedUnits, FRESH_FISH_PACK_UNIT_VALUE, false);
    pushGazette(`🐟 已将 ${preview.fishCount} 尾渔获分装为 ${preview.packedUnits} 份标准鲜鱼存入静水港仓。`, 'trade');
    notify(true);
    return { ok: true, ...preview };
  }

  function placeMarketOrder({ portId, goodId, side, qty }) {
    const e = getEcon();
    if (!e.marketOpen) return { ok: false, reason: '今日昏市已关盘，次日 07:00 晨市开盘后可继续下单' };
    const good = getAnyGoodSpec(goodId);
    const q = getQuote(portId, goodId);
    const n = Math.floor(qty);
    if (!good || !q || n <= 0) return { ok: false, reason: '无效订单参数' };

    if (side === 'buy') {
      if (n > q.playerBuyLeft) return { ok: false, reason: `今日该港买单额度仅余 ${q.playerBuyLeft} 件` };
      if (n > q.npcSupplyLeft) return { ok: false, reason: `该港 NPC 可售库存仅余 ${q.npcSupplyLeft} 件` };
      if (n > getPortFreeSpace(portId)) {
        return { ok: false, reason: `该港玩家仓位不足（仅余 ${getPortFreeSpace(portId)} 货位）` };
      }
      const totalCost = n * q.ask;
      if (totalCost > getAvailableCash()) {
        return { ok: false, reason: `可用贝币不足（需预留 ${totalCost} 贝币，当前可用 ${getAvailableCash()}）` };
      }
      q.playerBuyLeft -= n;
      const order = {
        id: nextId('ord'),
        seq: e.nextOrderSeq,
        portId,
        goodId,
        side: 'buy',
        qty: n,
        filledQty: 0,
        lockedPrice: q.ask,
        cashReserved: totalCost,
        status: 'pending',
      };
      e.orders.push(order);
      notify();
      return { ok: true, order };
    }

    if (side === 'sell') {
      if (n > q.playerSellLeft) return { ok: false, reason: `今日该港卖单额度仅余 ${q.playerSellLeft} 件` };
      const availStock = getWarehouseAvailableQty(portId, goodId);
      if (n > availStock) return { ok: false, reason: `港仓可售库存不足（当前仅 ${availStock} 件未预留）` };
      const entry = getWarehouseSlotEntry(portId, goodId);
      entry.reserved = (entry.reserved || 0) + n;
      q.playerSellLeft -= n;
      const order = {
        id: nextId('ord'),
        seq: e.nextOrderSeq,
        portId,
        goodId,
        side: 'sell',
        qty: n,
        filledQty: 0,
        lockedPrice: q.bid,
        cashReserved: 0,
        status: 'pending',
      };
      e.orders.push(order);
      notify();
      return { ok: true, order };
    }

    return { ok: false, reason: '无效交易方向' };
  }

  function cancelMarketOrder(orderId) {
    const e = getEcon();
    if (!e.marketOpen) return { ok: false, reason: '昏市结算已关闭撤单' };
    const idx = e.orders.findIndex((o) => o.id === orderId && o.status === 'pending');
    if (idx < 0) return { ok: false, reason: '未找到该待执行订单' };
    const ord = e.orders[idx];
    const q = getQuote(ord.portId, ord.goodId);
    if (ord.side === 'buy' && q) {
      q.playerBuyLeft += ord.qty;
    } else if (ord.side === 'sell') {
      if (q) q.playerSellLeft += ord.qty;
      const entry = getWarehouseSlotEntry(ord.portId, ord.goodId);
      if (entry) entry.reserved = Math.max(0, (entry.reserved || 0) - ord.qty);
    }
    e.orders.splice(idx, 1);
    notify();
    return { ok: true };
  }

  // ---------------------------------------------------------------------------
  // 4. Industry Buildings (PM1 / PM2, Profitability Guard & Farm Coop)
  // ---------------------------------------------------------------------------
  function estimateRecipeEconomics(buildingId, recipeId) {
    const bSpec = BUILDINGS_BY_ID[buildingId];
    const baseRecipe = bSpec?.recipes.find((r) => r.id === recipeId);
    if (!baseRecipe) return null;
    const recipe = getEffectiveRecipe(buildingId, baseRecipe);

    let outputBidValue = 0;
    for (const [gid, qty] of Object.entries(recipe.outputs || {})) {
      const q = getQuote('stillwater', gid);
      outputBidValue += qty * (q?.bid ?? GOODS_BY_ID[gid].basePrice);
    }

    let inputOppCost = 0;
    let missingInputs = [];
    for (const [gid, qty] of Object.entries(recipe.inputs || {})) {
      const q = getQuote('stillwater', gid);
      const avail = getWarehouseAvailableQty('stillwater', gid);
      if (avail >= qty) {
        const entry = getWarehouseSlotEntry('stillwater', gid);
        const oppUnit = Math.max(q?.bid || 0, Math.round(entry?.avgCost || 0));
        inputOppCost += qty * oppUnit;
      } else {
        missingInputs.push({ goodId: gid, need: qty, have: avail });
        inputOppCost += qty * (q?.ask ?? GOODS_BY_ID[gid].basePrice);
      }
    }

    const netProfit = outputBidValue - inputOppCost - (recipe.fee || 0);
    return {
      recipe,
      outputBidValue,
      inputOppCost,
      fee: recipe.fee || 0,
      feeDiscount: recipe.feeDiscount || 0,
      netProfit,
      missingInputs,
      isProfitable: netProfit >= 0,
    };
  }

  function upgradeBuildingToPM2(buildingId) {
    const e = getEcon();
    const bSpec = BUILDINGS_BY_ID[buildingId];
    const bSt = e.buildings[buildingId];
    if (!bSpec || !bSt) return { ok: false, reason: '无效工坊' };
    if (!bSt.unlocked) return { ok: false, reason: `尚未解锁：${bSpec.unlockHintZh}` };
    if (bSt.pmLevel >= 2) return { ok: false, reason: '已升级至 PM2 进阶生产方式' };

    const up = bSpec.pm2Upgrade;
    if (up.minHarvestedTotal && (e.milestones.harvestedTotal || 0) < up.minHarvestedTotal) {
      return {
        ok: false,
        reason: `需累计收获 ${up.minHarvestedTotal} 件作物（当前 ${e.milestones.harvestedTotal || 0} 件）`,
      };
    }
    if (getAvailableCash() < up.coins) {
      return { ok: false, reason: `可用贝币不足（需 ${up.coins} 贝币，当前可用 ${getAvailableCash()}）` };
    }
    for (const [gid, qty] of Object.entries(up.goods || {})) {
      if (getWarehouseAvailableQty('stillwater', gid) < qty) {
        return {
          ok: false,
          reason: `静水港仓缺少「${GOODS_BY_ID[gid]?.nameZh} ×${qty}」（可直接在市场买入）`,
        };
      }
    }

    gameState.data.coins -= up.coins;
    e.ledger.today.upgradeSpent += up.coins;
    for (const [gid, qty] of Object.entries(up.goods || {})) {
      removeWarehouseStock('stillwater', gid, qty, false);
    }
    bSt.pmLevel = 2;
    const pm2Recipe = bSpec.recipes.find((r) => r.tier === 2);
    if (pm2Recipe) bSt.pendingRecipeId = pm2Recipe.id;
    pushGazette(`✨ 「${bSpec.nameZh}」已升级至 PM2 进阶产线（次晨自动切入新配方，同时保留 PM1）。`, 'unlock');
    notify(true);
    return { ok: true };
  }

  function scheduleProductionBatch(buildingId, { recipeId = null, allowLoss = false } = {}) {
    const e = getEcon();
    if (!e.marketOpen) return { ok: false, reason: '今日昏市已关盘，次晨再安排生产批次' };
    const bSpec = BUILDINGS_BY_ID[buildingId];
    const bSt = e.buildings[buildingId];
    if (!bSpec || !bSt || bSpec.isFarmCoop) return { ok: false, reason: '无效生产工坊' };
    if (!bSt.unlocked) return { ok: false, reason: `尚未解锁：${bSpec.unlockHintZh}` };
    if (bSt.scheduledBatch) return { ok: false, reason: '该工坊今日 1 批额度已排产（可先取消重排）' };

    const chosenId = recipeId || bSt.activeRecipeId || bSpec.recipes[0]?.id;
    const baseRecipe = bSpec.recipes.find((r) => r.id === chosenId);
    if (!baseRecipe) return { ok: false, reason: '未找到配方' };
    if (baseRecipe.tier > bSt.pmLevel) return { ok: false, reason: '请先升级该工坊至 PM2 解锁此配方' };
    const recipe = getEffectiveRecipe(buildingId, baseRecipe);

    const est = estimateRecipeEconomics(buildingId, recipe.id);
    if (est.missingInputs.length > 0) {
      const m = est.missingInputs[0];
      return {
        ok: false,
        reason: `静水港仓原料不足：需要「${GOODS_BY_ID[m.goodId]?.nameZh} ×${m.need}」（当前 ${m.have}）`,
      };
    }
    if (getAvailableCash() < recipe.fee) {
      return { ok: false, reason: `可用贝币不足以预留加工费 ${recipe.fee} 贝币` };
    }
    const outUnits = Object.values(recipe.outputs).reduce((a, b) => a + b, 0);
    if (outUnits > getPortFreeSpace('stillwater')) {
      return { ok: false, reason: `静水港仓空间不足（需 ${outUnits} 货位，当前余 ${getPortFreeSpace('stillwater')}）` };
    }
    if (!est.isProfitable && !allowLoss) {
      return {
        ok: false,
        autoPaused: true,
        estimatedNet: est.netProfit,
        reason: `按当前行情预计净值 ${est.netProfit} 贝币（亏损已自动暂停；勾选「允许亏本排产」可强制开工）`,
      };
    }

    for (const [gid, qty] of Object.entries(recipe.inputs || {})) {
      const entry = getWarehouseSlotEntry('stillwater', gid);
      entry.reserved = (entry.reserved || 0) + qty;
    }
    bSt.activeRecipeId = recipe.id;
    bSt.scheduledBatch = {
      orderId: nextId('prod'),
      recipeId: recipe.id,
      feeReserved: recipe.fee,
      outputs: { ...recipe.outputs },
      allowLoss: Boolean(allowLoss),
    };
    notify();
    return { ok: true, batch: bSt.scheduledBatch, est };
  }

  function cancelProductionBatch(buildingId) {
    const e = getEcon();
    if (!e.marketOpen) return { ok: false, reason: '昏市结算已锁定排产' };
    const bSpec = BUILDINGS_BY_ID[buildingId];
    const bSt = e.buildings[buildingId];
    if (!bSt?.scheduledBatch) return { ok: false, reason: '当前没有待执行批次' };
    const recipe = bSpec?.recipes.find((r) => r.id === bSt.scheduledBatch.recipeId);
    if (recipe) {
      for (const [gid, qty] of Object.entries(recipe.inputs || {})) {
        const entry = getWarehouseSlotEntry('stillwater', gid);
        if (entry) entry.reserved = Math.max(0, (entry.reserved || 0) - qty);
      }
    }
    bSt.scheduledBatch = null;
    notify();
    return { ok: true };
  }

  /**
   * Farm Cooperative PM1 / PM2 4-plot batch planting & watering helper (Section 4).
   */
  function runFarmCoopBatch(cropId = 'wheat') {
    if (!farmSystem) return { ok: false, reason: '菜地系统未就绪' };
    const e = getEcon();
    const bSt = e.buildings.farm_coop;
    const plots = farmSystem.getPlots();
    const emptyIdxs = [];
    for (const p of plots) {
      if (!p.cropId && emptyIdxs.length < 4) emptyIdxs.push(p.index);
    }
    if (!emptyIdxs.length) return { ok: false, reason: '12 格向阳菜地目前没有空地可排种' };

    let planted = 0;
    let fertilized = 0;
    for (const idx of emptyIdxs) {
      farmSystem.tillPlot(idx);
      const rPlant = farmSystem.plantPlot(idx, cropId);
      if (!rPlant.ok) break;
      farmSystem.waterPlot(idx);
      planted++;
      if (bSt.pmLevel >= 2 && fertilized < 2) {
        const rFert = farmSystem.fertilizePlot(idx);
        if (rFert.ok) fertilized++;
      }
    }
    if (!planted) return { ok: false, reason: '种子数量不足，请先在向阳菜地小铺补充种子' };
    const pop = e.pops.fisher_farmers;
    if (pop) pop.jobBonusNextMorning = Math.min(24, (pop.jobBonusNextMorning || 0) + 8);
    notify();
    return { ok: true, planted, fertilized };
  }

  // ---------------------------------------------------------------------------
  // 4b. Real 3D Vacant-Lot Workshop Construction (`v2.2.0`)
  // ---------------------------------------------------------------------------
  function getBuiltWorkshops() {
    return getEcon().builtWorkshops || {};
  }

  function constructVacantWorkshop(lotId) {
    const e = getEcon();
    const spec = VACANT_WORKSHOPS_BY_LOT[lotId];
    if (!spec) return { ok: false, reason: '无效待建空地编号' };
    if (e.builtWorkshops[lotId]) return { ok: false, reason: `「${spec.nameZh}」已落成启用` };

    if (getAvailableCash() < spec.coins) {
      return {
        ok: false,
        reason: `可用贝币不足（兴建「${spec.nameZh}」需 ${spec.coins} 贝币，当前可用 ${getAvailableCash()}）`,
      };
    }
    for (const [gid, qty] of Object.entries(spec.goods || {})) {
      const avail = getWarehouseAvailableQty('stillwater', gid);
      if (avail < qty) {
        return {
          ok: false,
          reason: `静水港仓建材不足：需要「${GOODS_BY_ID[gid]?.nameZh} ×${qty}」（当前可用 ${avail}）`,
        };
      }
    }

    gameState.data.coins -= spec.coins;
    e.ledger.today.upgradeSpent = (e.ledger.today.upgradeSpent || 0) + spec.coins;
    for (const [gid, qty] of Object.entries(spec.goods || {})) {
      removeWarehouseStock('stillwater', gid, qty, false);
    }

    e.builtWorkshops[lotId] = {
      id: spec.glbKey,
      nameZh: spec.nameZh,
      builtDay: gameState.data.day || 1,
    };

    // Grant any immediate completion gifts (e.g. +1 glass_tools on Glass Pearl Studio completion!)
    for (const [gid, qty] of Object.entries(spec.perk?.grantOnBuild || {})) {
      if (getPortFreeSpace('stillwater') >= qty) {
        addWarehouseStock('stillwater', gid, qty, GOODS_BY_ID[gid]?.basePrice || 40, false);
      }
    }

    // If this workshop augments an industry building, ensure that building is also ready if day/milestones allow
    refreshUnlocks();

    pushGazette(`🏗️ 「${spec.nameZh}」已在${spec.lotNameZh}实景落成！永久生效：${spec.perkSummaryZh}。`, 'unlock');
    eventBus?.emit('economy:workshopBuilt', {
      lotId,
      spec,
      builtWorkshops: e.builtWorkshops,
    });
    notify(true);
    return { ok: true, lotId, spec };
  }

  // ---------------------------------------------------------------------------
  // 5. Merchant Schooner Fleet & Cross-Port Voyages (Section 6)
  // ---------------------------------------------------------------------------
  function unlockMerchantShip(slot) {
    const e = getEcon();
    const spec = SHIP_UNLOCK_SPECS.find((s) => s.slot === slot);
    const ship = e.fleet.ships.find((s) => s.slot === slot);
    if (!spec || !ship) return { ok: false, reason: '无效船位' };
    if (ship.unlocked) return { ok: false, reason: '该商船已解锁' };
    if ((gameState.data.day || 1) < spec.unlockDay) {
      return { ok: false, reason: `需到第 ${spec.unlockDay} 天后方可启用商船` };
    }
    if ((e.fleet.profitableVoyages || 0) < spec.minProfitableVoyages) {
      return {
        ok: false,
        reason: `需累计完成 ${spec.minProfitableVoyages} 个盈利航次（当前 ${e.fleet.profitableVoyages || 0} 次）`,
      };
    }
    if (getAvailableCash() < spec.coins) {
      return { ok: false, reason: `可用贝币不足（需 ${spec.coins} 贝币）` };
    }
    if (spec.rigging > 0 && getWarehouseAvailableQty('stillwater', 'ship_rigging') < spec.rigging) {
      return { ok: false, reason: `静水港仓缺少「帆索组 ×${spec.rigging}」` };
    }

    if (spec.coins > 0) {
      gameState.data.coins -= spec.coins;
      e.ledger.today.upgradeSpent += spec.coins;
    }
    if (spec.rigging > 0) {
      removeWarehouseStock('stillwater', 'ship_rigging', spec.rigging, false);
    }
    ship.unlocked = true;
    ship.portId = 'stillwater';
    ship.status = 'docked';
    pushGazette(`⛵ 新双桅商船「${ship.nameZh}」已下水加入静水船队！`, 'unlock');
    notify(true);
    return { ok: true, ship };
  }

  /**
   * Computes exact cargo slot usage, taxes, freight fee, and net profit preview for any voyage manifest.
   * items: [{ goodId, qty, source: 'buy' | 'warehouse' }]
   */
  function estimateVoyage({ fromPort, toPort, items = [], shipSlot = null }) {
    const e = getEcon();
    const route = getAnyRouteSpec(fromPort, toPort);
    if (!route) return { ok: false, reason: '请选择不同的起止港口' };
    if (fromPort !== 'stillwater' && e.portsExt?.[fromPort]?.unlocked === false) {
      return { ok: false, reason: '起运港尚未通航解锁' };
    }
    if (toPort !== 'stillwater' && e.portsExt?.[toPort]?.unlocked === false) {
      return { ok: false, reason: '目的港尚未通航解锁（请先拼合远洋海图）' };
    }

    const calCtx = getCalendarDayContext(gameState.data.worldSeed, gameState.data.day || 1);
    const allGoodsMap = Object.fromEntries(getActiveGoodsCatalog(e).map((g) => [g.id, g]));
    const weatherMods = getWeatherVoyageModifiers(calCtx.calendarWeather, fromPort, toPort, items, allGoodsMap);

    let totalSlots = 0;
    let totalUnits = 0;
    let cashPurchase = 0;
    let basisCost = 0;
    let exportTaxTotal = 0;
    let destGrossRev = 0;
    let destNetAfterImport = 0;
    const detailItems = [];

    for (const raw of items) {
      const good = getAnyGoodSpec(raw.goodId);
      const qty = Math.floor(raw.qty || 0);
      if (!good || qty <= 0) continue;

      const slots = qty * good.cargoSlots;
      totalSlots += slots;
      totalUnits += qty;

      const dirKey = `${fromPort}_${toPort}_${good.id}`;
      const usedToday = e.dailyCounters.directionGoodSlots?.[dirKey] || 0;
      if (usedToday + slots > SHIP_CARGO_SLOTS) {
        return {
          ok: false,
          reason: `今日同向同品「${good.nameZh}」全船队上限 ${SHIP_CARGO_SLOTS} 舱位（已用 ${usedToday}，本次 ${slots}）`,
        };
      }

      const fq = getQuote(fromPort, good.id);
      const tq = getQuote(toPort, good.id);
      if (!fq || !tq) return { ok: false, reason: '所选港口暂未挂牌该商品' };
      let { exportTax } = getPortTaxRates(fromPort, e.charter.activeId, good.category);
      if (weatherMods.exemptFreshExportTax && fromPort === 'stillwater' && good.category === 'F') {
        exportTax = 0;
      }
      const { importTax } = getPortTaxRates(toPort, e.charter.activeId, good.category);

      let unitBasis = fq.ask;
      let itemCashOut = 0;
      let itemExportTax = 0;
      if (raw.source === 'warehouse') {
        const avail = getWarehouseAvailableQty(fromPort, good.id);
        if (qty > avail) {
          return { ok: false, reason: `${getAnyPortSpec(fromPort)?.shortZh}港仓「${good.nameZh}」可用库存不足` };
        }
        const entry = getWarehouseSlotEntry(fromPort, good.id);
        unitBasis = Math.max(fq.bid, Math.round(entry?.avgCost || fq.bid));
        itemExportTax = roundMoneyCeil(fq.bid * qty * exportTax);
        itemCashOut = itemExportTax;
      } else {
        if (qty > (fq.npcSupplyLeft || 0)) {
          return { ok: false, reason: `${getAnyPortSpec(fromPort)?.shortZh}可购「${good.nameZh}」仅余 ${fq.npcSupplyLeft} 件` };
        }
        const totalWithExp = roundMoneyCeil(fq.ask * qty * (1 + exportTax));
        itemExportTax = totalWithExp - fq.ask * qty;
        itemCashOut = totalWithExp;
        cashPurchase += fq.ask * qty;
      }

      const grossDest = tq.bid * qty;
      const netDest = roundMoneyFloor(grossDest * (1 - importTax));
      basisCost += unitBasis * qty;
      exportTaxTotal += itemExportTax;
      destGrossRev += grossDest;
      destNetAfterImport += netDest;

      detailItems.push({
        goodId: good.id,
        qty,
        slots,
        source: raw.source === 'warehouse' ? 'warehouse' : 'buy',
        unitBasis,
        totalCostBasis: unitBasis * qty,
        exportTaxPaid: itemExportTax,
        cashOut: itemCashOut,
        estDestNet: netDest,
        exportTaxRate: exportTax,
        importTaxRate: importTax,
      });
    }

    if (totalSlots > SHIP_CARGO_SLOTS) {
      return { ok: false, reason: `单船最多承载 ${SHIP_CARGO_SLOTS} 舱位（当前已装 ${totalSlots} 舱位）` };
    }

    const isEmptyReposition = totalUnits === 0;
    const shipExt = shipSlot ? e.merchantFleetExt?.[String(shipSlot)] : null;
    const destGuildLv = e.portsExt?.[toPort]?.guildLevel || 0;
    const heavyUnits = detailItems.reduce(
      (s, it) => s + ((getAnyGoodSpec(it.goodId)?.cargoSlots || 1) >= 4 ? it.qty : 0),
      0
    );
    const fixedFee = isEmptyReposition
      ? 0
      : computeEffectiveFreight({
          baseFreight: route.fixedFee,
          shipSlot,
          mods: shipExt?.mods,
          weatherMultiplier: weatherMods.freightMultiplier || 1,
          guildLevel: destGuildLv,
          heavyItemUnits: heavyUnits,
        });
    const cashRequired = isEmptyReposition
      ? 0
      : detailItems.reduce((s, i) => s + i.cashOut, 0) + fixedFee;
    const estimatedNetProfit = isEmptyReposition
      ? 0
      : destNetAfterImport - (basisCost + exportTaxTotal + fixedFee);

    return {
      ok: true,
      route,
      fromPort,
      toPort,
      travelDays: route.travelDays,
      baseFixedFee: route.fixedFee,
      fixedFee,
      weatherMods,
      totalSlots,
      totalUnits,
      isEmptyReposition,
      cashPurchase,
      exportTaxTotal,
      cashRequired,
      destGrossRev,
      destNetAfterImport,
      estimatedNetProfit,
      items: detailItems,
    };
  }

  function scheduleVoyage(shipSlot, { toPort, items = [], autoSell = true, allowLowProfit = false }) {
    const e = getEcon();
    if (!e.marketOpen) return { ok: false, reason: '昏市已关盘，次晨 07:00 可排定新航次' };
    const ship = e.fleet.ships.find((s) => s.slot === shipSlot);
    if (!ship || !ship.unlocked) return { ok: false, reason: '该商船尚未解锁' };
    if (ship.status !== 'docked') return { ok: false, reason: '该商船已在航行或已排航' };

    const est = estimateVoyage({ fromPort: ship.portId, toPort, items, shipSlot });
    if (!est.ok) return est;

    if (est.isEmptyReposition) {
      if (e.fleet.freeRepositionUsedDay === gameState.data.day) {
        return { ok: false, reason: '今日免费空船调度额度已使用（每日 1 次）' };
      }
      e.fleet.freeRepositionUsedDay = gameState.data.day;
    } else {
      if (est.totalUnits > getPortFreeSpace(toPort)) {
        return {
          ok: false,
          reason: `目的港「${getAnyPortSpec(toPort)?.shortZh}」玩家港仓剩余空间不足（需 ${est.totalUnits}，余 ${getPortFreeSpace(toPort)}）`,
        };
      }
      if (est.cashRequired > getAvailableCash()) {
        return { ok: false, reason: `可用贝币不足（需预留 ${est.cashRequired} 贝币，当前可用 ${getAvailableCash()}）` };
      }
      if (autoSell && est.estimatedNetProfit < AUTO_ROUTE_MIN_NET_PROFIT && !allowLowProfit) {
        return {
          ok: false,
          reason: `预计净利 ${est.estimatedNetProfit} 贝币低于自动航线门槛（${AUTO_ROUTE_MIN_NET_PROFIT} 贝币），已暂停出航；可改货或手动确认出航`,
        };
      }

      // Reserve warehouse cargo & daily per-direction-good slots
      for (const it of est.items) {
        if (it.source === 'warehouse') {
          const entry = getWarehouseSlotEntry(ship.portId, it.goodId);
          entry.reserved = (entry.reserved || 0) + it.qty;
        }
        const dirKey = `${ship.portId}_${toPort}_${it.goodId}`;
        e.dailyCounters.directionGoodSlots[dirKey] =
          (e.dailyCounters.directionGoodSlots[dirKey] || 0) + it.slots;
      }
    }

    ship.status = 'scheduled';
    ship.voyage = {
      id: nextId('voy'),
      fromPort: ship.portId,
      toPort,
      travelDays: est.travelDays,
      fixedFee: est.fixedFee,
      exportTaxTotal: est.exportTaxTotal,
      cashReserved: est.cashRequired,
      autoSell: Boolean(autoSell),
      isEmptyReposition: est.isEmptyReposition,
      items: est.items,
      estimatedNetProfit: est.estimatedNetProfit,
    };
    notify();
    return { ok: true, voyage: ship.voyage };
  }

  function cancelScheduledVoyage(shipSlot, silent = false) {
    const e = getEcon();
    const ship = e.fleet.ships.find((s) => s.slot === shipSlot);
    if (!ship || ship.status !== 'scheduled' || !ship.voyage) {
      return { ok: false, reason: '该船没有可取消的待发航次' };
    }
    const v = ship.voyage;
    if (v.isEmptyReposition && e.fleet.freeRepositionUsedDay === gameState.data.day) {
      e.fleet.freeRepositionUsedDay = 0;
    } else {
      for (const it of v.items || []) {
        if (it.source === 'warehouse') {
          const entry = getWarehouseSlotEntry(v.fromPort, it.goodId);
          if (entry) entry.reserved = Math.max(0, (entry.reserved || 0) - it.qty);
        }
        const dirKey = `${v.fromPort}_${v.toPort}_${it.goodId}`;
        if (e.dailyCounters.directionGoodSlots?.[dirKey]) {
          e.dailyCounters.directionGoodSlots[dirKey] = Math.max(
            0,
            e.dailyCounters.directionGoodSlots[dirKey] - it.slots
          );
        }
      }
    }
    ship.voyage = null;
    ship.status = 'docked';
    if (!silent) notify();
    return { ok: true };
  }

  /**
   * Sells an arrived voyage's cargo immediately at destination port (applying destination import tax).
   * Enforces profit guard (`net >= 0`) when called automatically!
   */
  function trySellArrivedVoyage(shipSlot, { enforceProfitGuard = false } = {}) {
    const e = getEcon();
    const ship = e.fleet.ships.find((s) => s.slot === shipSlot);
    const av = ship?.lastArrivedVoyage;
    if (!av || av.settled) return { ok: false, reason: '没有待清算的到港货单' };

    let grossNetAfterImport = 0;
    let totalCostBasis = av.fixedFee || 0;
    let importTaxPaid = 0;
    const destGrossByItem = {};

    for (const it of av.items || []) {
      const gSpec = getAnyGoodSpec(it.goodId);
      const avail = getWarehouseAvailableQty(av.toPort, it.goodId);
      if (avail < it.qty) {
        return { ok: false, reason: `目的港仓「${gSpec?.nameZh || it.goodId}」数量不足` };
      }
      const dq = getQuote(av.toPort, it.goodId);
      const { importTax } = getPortTaxRates(av.toPort, e.charter.activeId, gSpec?.category || 'M');
      const gross = dq.bid * it.qty;
      const afterTax = roundMoneyFloor(gross * (1 - importTax));
      destGrossByItem[it.goodId] = (destGrossByItem[it.goodId] || 0) + gross;
      importTaxPaid += gross - afterTax;
      grossNetAfterImport += afterTax;
      totalCostBasis += (it.totalCostBasis || 0) + (it.exportTaxPaid || 0);
    }

    const baseNetProfit = grossNetAfterImport - totalCostBasis;
    const allGoodsById = Object.fromEntries(getActiveGoodsCatalog(e).map((g) => [g.id, g]));
    const saleBonuses = applyRealizedSaleBonuses({
      econ: e,
      ship,
      arrivedVoyage: av,
      destGrossByItem,
      netProfit: baseNetProfit,
      goodsById: allGoodsById,
    });
    const guildRebateRate = getPortGuildRebateRate(e, av.toPort);
    const guildRebateCoins = guildRebateRate > 0 ? roundMoneyFloor(grossNetAfterImport * guildRebateRate) : 0;
    const finalGrossNet = grossNetAfterImport + saleBonuses.freshnessBonusCoins + guildRebateCoins;
    const netProfit = finalGrossNet - totalCostBasis;
    if (enforceProfitGuard && netProfit < 0) {
      return { ok: false, netProfit, reason: `当前目的港买价折合净亏 ${netProfit} 贝币，已自动暂停出售` };
    }

    for (const it of av.items || []) {
      removeWarehouseStock(av.toPort, it.goodId, it.qty, false);
      const dq = getQuote(av.toPort, it.goodId);
      if (dq) {
        dq.npcDemandLeft = Math.max(0, (dq.npcDemandLeft || 0) - it.qty);
        dq.dayTradePulseS = (dq.dayTradePulseS || 0) + it.qty;
      }
    }

    gameState.data.coins += finalGrossNet;
    e.ledger.today.operatingNet += finalGrossNet;
    e.ledger.today.taxPaid += importTaxPaid;
    av.settled = true;
    av.realizedNetProfit = netProfit;
    av.freshnessBonusCoins = saleBonuses.freshnessBonusCoins;
    av.guildRebateCoins = guildRebateCoins;

    if (netProfit > 0 && !e.fleet.completedVoyageIds.includes(av.id)) {
      e.fleet.completedVoyageIds.push(av.id);
      e.fleet.profitableVoyages = (e.fleet.profitableVoyages || 0) + 1;
      const pop = e.pops.harbor_traders;
      if (pop) pop.jobBonusNextMorning = Math.min(24, (pop.jobBonusNextMorning || 0) + 8);
    }

    const contractRes = creditContractDelivery({
      econ: e,
      portId: av.toPort,
      items: av.items || [],
      day: gameState.data.day || 1,
      gameState,
      pushGazette,
    });

    pushGazette(
      `💰 「${ship.nameZh}」${getAnyPortSpec(av.toPort)?.shortZh}货单结案：税后实收 ${finalGrossNet} 贝币（净利 ${netProfit >= 0 ? '+' : ''}${netProfit}）。`,
      'trade'
    );
    notify(true);
    return {
      ok: true,
      grossNetAfterImport: finalGrossNet,
      freshnessBonusCoins: saleBonuses.freshnessBonusCoins,
      guildRebateCoins,
      importTaxPaid,
      netProfit,
      completedContracts: contractRes.completed,
    };
  }

  // ---------------------------------------------------------------------------
  // 5b. Phase 1 Auto-Route Config, 3-Slot Ship Mods & 14-Day History APIs
  // ---------------------------------------------------------------------------
  function configureShipAutoRoute(shipSlot, patch = {}) {
    const e = getEcon();
    const ext = e.merchantFleetExt?.[String(shipSlot)];
    if (!ext) return { ok: false, reason: '无效商船槽位' };
    const ar = ext.autoRoute;
    if (patch.enabled !== undefined) ar.enabled = Boolean(patch.enabled);
    if (patch.portA && e.ports[patch.portA]) ar.portA = patch.portA;
    if (patch.portB && e.ports[patch.portB]) ar.portB = patch.portB;
    if (patch.legA2B) ar.legA2B = { ...ar.legA2B, ...patch.legA2B };
    if (patch.legB2A) ar.legB2A = { ...ar.legB2A, ...patch.legB2A };
    if (patch.minNetProfit !== undefined && Number.isFinite(Number(patch.minNetProfit))) {
      ar.minNetProfit = Math.max(0, Math.round(Number(patch.minNetProfit)));
    }
    if (patch.cashReserve !== undefined && Number.isFinite(Number(patch.cashReserve))) {
      ar.cashReserve = Math.max(0, Math.round(Number(patch.cashReserve)));
    }
    if (!ar.enabled) ar.pauseReason = null;
    notify(true);
    return { ok: true, autoRoute: ar };
  }

  function craftShipMod(modId) {
    const e = getEcon();
    const spec = SHIP_MODS_BY_ID[modId];
    if (!spec) return { ok: false, reason: '无效改装件编号' };
    if (e.unlockedMods.includes(modId)) return { ok: false, reason: `「${spec.nameZh}」已打造完成` };
    if (getAvailableCash() < spec.coins) {
      return { ok: false, reason: `可用贝币不足（需 ${spec.coins} 贝币）` };
    }
    for (const [gid, qty] of Object.entries(spec.goods || {})) {
      if (getWarehouseAvailableQty('stillwater', gid) < qty) {
        return { ok: false, reason: `静水港仓缺少「${GOODS_BY_ID[gid]?.nameZh} ×${qty}」` };
      }
    }
    gameState.data.coins -= spec.coins;
    e.ledger.today.upgradeSpent = (e.ledger.today.upgradeSpent || 0) + spec.coins;
    for (const [gid, qty] of Object.entries(spec.goods || {})) {
      removeWarehouseStock('stillwater', gid, qty, false);
    }
    e.unlockedMods.push(modId);
    pushGazette(`⚓ 造船厂已打造改装件「${spec.nameZh}」，可为任意商船装配！`, 'unlock');
    notify(true);
    return { ok: true, modId, spec };
  }

  function equipShipMod(shipSlot, slotKind, itemId) {
    const e = getEcon();
    const ext = e.merchantFleetExt?.[String(shipSlot)];
    if (!ext) return { ok: false, reason: '无效商船槽位' };
    if (slotKind === 'crest') {
      if (itemId !== null && (!SHIP_CRESTS_BY_ID[itemId] || !e.unlockedCrests.includes(itemId))) {
        return { ok: false, reason: '尚未收集该船帆纹章' };
      }
      ext.mods.crestId = itemId;
    } else if (slotKind === 'sail' || slotKind === 'hold') {
      if (itemId !== null) {
        const spec = SHIP_MODS_BY_ID[itemId];
        if (!spec || spec.slot !== slotKind) return { ok: false, reason: '改装件类型与槽位不匹配' };
        if (!e.unlockedMods.includes(itemId)) return { ok: false, reason: '请先在造船厂打造该改装件' };
      }
      if (slotKind === 'sail') ext.mods.sailModId = itemId;
      else ext.mods.holdModId = itemId;
    } else {
      return { ok: false, reason: '无效改装槽位类型' };
    }
    notify(true);
    return { ok: true, mods: ext.mods };
  }

  function getPriceHistory(portId, goodId) {
    const arr = getEcon().priceHistory?.[portId]?.[goodId];
    return Array.isArray(arr) ? [...arr] : [];
  }

  function estimateRoundTrip(shipSlot) {
    const e = getEcon();
    const ship = e.fleet.ships.find((s) => s.slot === shipSlot);
    const ext = e.merchantFleetExt?.[String(shipSlot)];
    if (!ship || !ext) return { ok: false, reason: '无效商船槽位' };
    const ar = ext.autoRoute;
    const simShipA = { ...ship, unlocked: true, status: 'docked', portId: ar.portA };
    const simShipB = { ...ship, unlocked: true, status: 'docked', portId: ar.portB };
    const simExt = { ...ext, autoRoute: { ...ar, enabled: true } };
    const cash = getAvailableCash();
    const legA2BPlan = planAutoRouteLeg({
      econ: e,
      ship: simShipA,
      shipExt: simExt,
      availableCash: cash,
      getQuote,
      getWarehouseAvailableQty,
      getPortFreeSpace,
      estimateVoyage,
      directionSlotsUsed: {},
    });
    const legB2APlan = planAutoRouteLeg({
      econ: e,
      ship: simShipB,
      shipExt: simExt,
      availableCash: cash,
      getQuote,
      getWarehouseAvailableQty,
      getPortFreeSpace,
      estimateVoyage,
      directionSlotsUsed: {},
    });
    return calcRoundTrip({ econ: e, shipSlot, legA2BPlan, legB2APlan });
  }

  // ---------------------------------------------------------------------------
  // 5c. Phase 3: Seaside Tavern Intelligence, Weekly Contracts & Overseas Port Guilds
  // ---------------------------------------------------------------------------
  function getActiveHeraldEvent(day = gameState.data.day || 1) {
    return lookupActiveHerald(getEcon(), day);
  }

  function getHeraldDemandPulse(day, portId, goodId) {
    return lookupHeraldPulse(getEcon(), day, portId, goodId);
  }

  function treatTavernTea() {
    const e = getEcon();
    const res = treatTeaCore({
      econ: e,
      gameState,
      day: gameState.data.day || 1,
      worldSeed: gameState.data.worldSeed,
      getAvailableCash,
      pushGazette,
    });
    if (res.ok) notify(true);
    return res;
  }

  function markHeraldRead() {
    const e = getEcon();
    const res = markHeraldReadCore(e, gameState.data.day || 1);
    notify();
    return res;
  }

  function acceptShippingContract(contractId) {
    const e = getEcon();
    const res = acceptContractCore({
      econ: e,
      contractId,
      day: gameState.data.day || 1,
      pushGazette,
    });
    if (res.ok) notify(true);
    return res;
  }

  /**
   * Direct warehouse/transfer-warehouse handover for an active overseas shipping contract.
   * Pays destination port bid (after import tax) plus contract bonusCoins & repExp on completion!
   */
  function deliverContractFromWarehouse(contractId) {
    const e = getEcon();
    const active = e.tavern?.contracts?.active || [];
    const contract = active.find((c) => c.id === contractId);
    if (!contract) return { ok: false, reason: '未找到该进行中的海运契约' };

    const remain = Math.max(0, contract.targetQty - (contract.deliveredQty || 0));
    if (remain <= 0) return { ok: false, reason: '该契约已交割完毕' };

    const portId = contract.portId;
    const goodId = contract.goodId;
    const mainAvail = getWarehouseAvailableQty(portId, goodId);
    const transAvail = getTransferGoodQty(e, portId, goodId);
    const totalAvail = mainAvail + transAvail;
    if (totalAvail <= 0) {
      return {
        ok: false,
        reason: `${PORTS_BY_ID[portId]?.shortZh || portId}港仓与中转仓均暂无「${GOODS_BY_ID[goodId]?.nameZh || goodId}」（可派船运抵或先于该港购入）`,
      };
    }

    const deliverQty = Math.min(remain, totalAvail);
    const takeMain = Math.min(deliverQty, mainAvail);
    const takeTrans = deliverQty - takeMain;
    if (takeMain > 0) removeWarehouseStock(portId, goodId, takeMain, false);
    if (takeTrans > 0) {
      const tw = e.portsExt[portId].transferWarehouse;
      tw[goodId] = Math.max(0, (tw[goodId] || 0) - takeTrans);
      if (tw[goodId] <= 0) delete tw[goodId];
    }

    const dq = getQuote(portId, goodId);
    const { importTax } = getPortTaxRates(portId, e.charter.activeId, GOODS_BY_ID[goodId]?.category || 'M');
    const gross = (dq?.bid || GOODS_BY_ID[goodId]?.basePrice || 20) * deliverQty;
    const afterTax = roundMoneyFloor(gross * (1 - importTax));
    gameState.data.coins += afterTax;
    e.ledger.today.operatingNet += afterTax;
    e.ledger.today.taxPaid += gross - afterTax;

    const cRes = creditContractDelivery({
      econ: e,
      portId,
      items: [{ goodId, qty: deliverQty }],
      day: gameState.data.day || 1,
      gameState,
      pushGazette,
    });
    notify(true);
    return {
      ok: true,
      deliveredQty: deliverQty,
      proceedsCoins: afterTax,
      completed: cRes.completed.length > 0,
      contract: cRes.completed[0] || contract,
    };
  }

  function upgradePortGuild(portId) {
    const e = getEcon();
    const res = upgradePortGuildCore({
      econ: e,
      portId,
      gameState,
      getAvailableCash,
      pushGazette,
    });
    if (res.ok) notify(true);
    return res;
  }

  function getTransferWarehouseCapacity(portId) {
    return getTransferCapCore(getEcon(), portId);
  }

  function getTransferWarehouseUsed(portId) {
    return getTransferUsedCore(getEcon(), portId);
  }

  function getTransferWarehouseFree(portId) {
    return getTransferFreeCore(getEcon(), portId);
  }

  function depositToTransferWarehouse(portId, goodId, qty = 1) {
    const e = getEcon();
    const res = depositTransferCore({
      econ: e,
      portId,
      goodId,
      qty,
      getWarehouseAvailableQty,
      removeWarehouseStock,
    });
    if (res.ok) notify(true);
    return res;
  }

  function withdrawFromTransferWarehouse(portId, goodId, qty = 1) {
    const e = getEcon();
    const res = withdrawTransferCore({
      econ: e,
      portId,
      goodId,
      qty,
      getPortFreeSpace,
      addWarehouseStock,
      goodsById: GOODS_BY_ID,
    });
    if (res.ok) notify(true);
    return res;
  }

  // ---------------------------------------------------------------------------
  // 5d. Phase 4: East Harbor Drydock, 2 Fishing Vessels, Wage-Jar Stewards & Far-Sea Ports
  // ---------------------------------------------------------------------------
  function buildDrydock() {
    const res = buildEastHarborDrydock({
      econ: getEcon(),
      gameState,
      getAvailableCash,
      pushGazette,
    });
    if (res.ok) notify(true);
    return res;
  }

  function recordHandCatchForZone(speciesId, zoneId = 'near_shallows') {
    const res = recordHandCatchSpecies({ econ: getEcon(), zoneId, speciesId });
    if (res.added) notify();
    return res;
  }

  function stakeFishingZone(zoneId) {
    const res = stakeZoneCore({
      econ: getEcon(),
      zoneId,
      gameState,
      getAvailableCash,
      pushGazette,
    });
    if (res.ok) notify(true);
    return res;
  }

  function buildFishingVessel(vesselId) {
    const res = buildVesselCore({
      econ: getEcon(),
      vesselId,
      gameState,
      getAvailableCash,
      getWarehouseAvailableQty,
      removeWarehouseStock,
      goodsById: GOODS_BY_ID,
      pushGazette,
    });
    if (res.ok) notify(true);
    return res;
  }

  function configureFishingVessel(vesselId, patch = {}) {
    const res = configureVesselCore({ econ: getEcon(), vesselId, patch });
    if (res.ok) notify(true);
    return res;
  }

  function dispatchFishingVessel(vesselId, { zoneId = null, ecoMode } = {}) {
    const res = dispatchVesselCore({
      econ: getEcon(),
      vesselId,
      zoneId,
      ecoMode,
      day: gameState.data.day || 1,
      gameState,
      getAvailableCash,
      pushGazette,
    });
    if (res.ok) notify(true);
    return res;
  }

  function hireSteward(stewardId) {
    const res = hireStewardCore({
      econ: getEcon(),
      stewardId,
      gameState,
      getAvailableCash,
      pushGazette,
    });
    if (res.ok) notify(true);
    return res;
  }

  function topUpStewardWageJar(stewardId, amount) {
    const res = topUpWageJarCore({
      econ: getEcon(),
      stewardId,
      amount,
      gameState,
      getAvailableCash,
      pushGazette,
    });
    if (res.ok) notify(true);
    return res;
  }

  function withdrawStewardWageJar(stewardId, amount = null) {
    const res = withdrawWageJarCore({
      econ: getEcon(),
      stewardId,
      amount,
      gameState,
    });
    if (res.ok) notify(true);
    return res;
  }

  function configureSteward(stewardId, patch = {}) {
    const res = configureStewardCore({ econ: getEcon(), stewardId, patch });
    if (res.ok) notify(true);
    return res;
  }

  function assembleFarSeaChart(farPortId) {
    const res = assembleFarSeaChartCore({
      econ: getEcon(),
      farPortId,
      gameState,
      getAvailableCash,
      pushGazette,
    });
    if (res.ok) notify(true);
    return res;
  }

  function getActivePorts() {
    return getActivePortsCatalog(getEcon());
  }

  function getActiveGoods() {
    return getActiveGoodsCatalog(getEcon());
  }

  // ---------------------------------------------------------------------------
  // 6. Autonomous Charter Scheduling & Zero-Bankruptcy Emergency Relief
  // ---------------------------------------------------------------------------
  function scheduleCharterChange(charterId) {
    const e = getEcon();
    if (!CHARTERS_BY_ID[charterId]) return { ok: false, reason: '无效自治宪章' };
    if (e.charter.activeId === charterId && !e.charter.pendingId) {
      return { ok: false, reason: '当前已施行该自治宪章' };
    }
    if (e.charter.lastScheduledDay === gameState.data.day) {
      return { ok: false, reason: '每日最多预约一次宪章变更（次晨 07:00 生效）' };
    }
    e.charter.pendingId = charterId;
    e.charter.lastScheduledDay = gameState.data.day;
    pushGazette(`📜 已预约明日 07:00 切入「${CHARTERS_BY_ID[charterId].nameZh}」。`, 'charter');
    notify(true);
    return { ok: true };
  }

  function canClaimEmergencyRelief() {
    const e = getEcon();
    const day = gameState.data.day || 1;
    if (day - (e.relief.lastClaimDay ?? -99) < 7) return { ok: false, reason: '每 7 个游戏日最多领取一次救济麦种' };
    if ((e.relief.activeSeeds || 0) > 0 || (e.relief.pots || []).some((p) => p.active)) {
      return { ok: false, reason: '当前已有未完成的救济育苗单' };
    }
    if (getAvailableCash() >= 15) return { ok: false, reason: '当前可用贝币不低于 15，无需领取救济' };
    // Check if player has instant sellable stock in Stillwater that reaches 15 coins
    let quickValue = 0;
    for (const [gid, entry] of Object.entries(e.ports.stillwater.warehouse || {})) {
      const avail = Math.max(0, (entry.qty || 0) - (entry.reserved || 0));
      const q = getQuote('stillwater', gid);
      if (avail > 0 && (q?.npcDemandLeft || 0) > 0) {
        quickValue += Math.min(avail, q.npcDemandLeft) * (q.bid || 0);
      }
    }
    if (getAvailableCash() + quickValue >= 15) {
      return { ok: false, reason: '港仓尚有可即刻售出换取贝币的存货' };
    }
    return { ok: true };
  }

  function claimEmergencyRelief() {
    const chk = canClaimEmergencyRelief();
    if (!chk.ok) return chk;
    const e = getEcon();
    e.relief.lastClaimDay = gameState.data.day || 1;
    e.relief.activeSeeds = 0;
    // Plant immediately into the 2 communal seedling pots & water them so zero-cash + full-garden players always recover in 1 morning + 1 evening!
    e.relief.pots = [
      { active: true, watered: true, ripe: false },
      { active: true, watered: true, ripe: false },
    ];
    pushGazette('🌱 已向自治议事堂领取 2 袋救济麦种并种入公共育苗盆（次晨成熟，昏市保底 40 贝币收购）。', 'relief');
    notify(true);
    return { ok: true };
  }

  function harvestReliefPots() {
    const e = getEcon();
    let harvested = 0;
    for (const pot of e.relief.pots || []) {
      if (pot.active && pot.ripe) {
        pot.active = false;
        pot.ripe = false;
        pot.watered = false;
        harvested++;
      }
    }
    if (!harvested) return { ok: false, reason: '公共育苗盆的救济麦尚未成熟（需经过 1 次晨结）' };
    e.relief.rationUnitsRemaining = Math.min(2, (e.relief.rationUnitsRemaining || 0) + harvested);
    pushGazette(`🌾 已收获 ${harvested} 份救济麦，将于今日昏市自动按 20 贝币/份保底结算！`, 'relief');
    notify(true);
    return { ok: true, harvested };
  }

  // ---------------------------------------------------------------------------
  // 7. Event Wiring (Old Fish Market / Farm / Requests / Clock)
  // ---------------------------------------------------------------------------
  if (eventBus) {
    // BUG #3 FIX: `fish:sold` strictly tracks true old fish market sales & reads `totalEarned ?? price`!
    eventBus.on('fish:caught', ({ entry } = {}) => {
      if (!entry?.speciesId) return;
      const pos = gameState.data.playerPos || {};
      const zoneId = inferNearFishingZoneFromPosition(pos.x, pos.z);
      recordHandCatchSpecies({ econ: getEcon(), zoneId, speciesId: entry.speciesId });
    });

    eventBus.on('fish:sold', ({ price, totalEarned, count = 1, isCrop = false } = {}) => {
      if (isCrop) return;
      const e = getEcon();
      const rev = Number(totalEarned ?? price) || 0;
      e.milestones.soldOldMarketFish = (e.milestones.soldOldMarketFish || 0) + (Number(count) || 0);
      e.ledger.today.oldFishMarketRevenue = (e.ledger.today.oldFishMarketRevenue || 0) + rev;
      refreshUnlocks();
    });

    // BUG #3 FIX: Dedicated crop sales event accurately increments `soldCrops` milestone!
    eventBus.on('crop:sold', ({ count = 1 } = {}) => {
      const e = getEcon();
      e.milestones.soldCrops = (e.milestones.soldCrops || 0) + (Number(count) || 0);
      refreshUnlocks();
    });

    // BUG #2 FIX: Read `qty ?? yieldCount ?? 1` so both single & batch harvests count exact yields!
    eventBus.on('farm:harvested', ({ cropId, qty, yieldCount } = {}) => {
      const e = getEcon();
      const amt = Math.max(0, Number(qty ?? yieldCount ?? 1) || 0);
      e.milestones.harvestedTotal = (e.milestones.harvestedTotal || 0) + amt;
      if (cropId === 'wheat') e.milestones.harvestedWheat = (e.milestones.harvestedWheat || 0) + amt;
      refreshUnlocks();
    });

    eventBus.on('request:completed', () => {
      const e = getEcon();
      e.milestones.completedRequests = (e.milestones.completedRequests || 0) + 1;
      refreshUnlocks();
    });

    // Early sleep or midnight rollover catch-up evening settlement on day:ended, followed by 07:00 morning settlement!
    eventBus.on('day:ended', (summary) => {
      const endedDay = summary?.day || gameState.data.day;
      runEveningSettlement(endedDay);
    });

    eventBus.on('day:started', ({ day, fromSleep, calendarContext }) => {
      if (fromSleep) {
        runMorningSettlement(day, { skipFarmGrowth: false, calendarContext });
      }
    });

    // BUG #5 FIX: Natural real-time clock triggers stay active even during pure visual weather previews!
    eventBus.on('clock:tick', (clk) => {
      if (!clk) return;
      const d = clk.day || gameState.data.day;
      if (clk.minuteOfDay >= 420 && !getEcon().processedPhases[`D${d}_morning`]) {
        runMorningSettlement(d, {
          skipFarmGrowth: d === getEcon().initializedDay,
          calendarContext: clk.calendarContext,
        });
      }
      if (clk.minuteOfDay >= 1080 && !getEcon().processedPhases[`D${d}_evening`]) {
        runEveningSettlement(d);
      }
    });
  }

  // Bootstrap initial morning on Day 1 / migrated saves (without replaying prior farm growth!)
  function initializeOnBoot() {
    const e = getEcon();
    const day = gameState.data.day || 1;
    const min = gameState.data.clock?.minuteOfDay ?? 450;
    if (min >= 420 && !e.processedPhases[`D${day}_morning`]) {
      runMorningSettlement(day, { skipFarmGrowth: true });
    }
    if (min >= 1080 && !e.processedPhases[`D${day}_evening`]) {
      // First-opened save already past 18:00 shows quotes cleanly & opens orders next morning
      e.marketOpen = false;
    }
    refreshUnlocks();
  }

  return {
    getEcon,
    initializeOnBoot,
    runMorningSettlement,
    runEveningSettlement,
    getQuote,
    getWarehouseQty,
    getWarehouseAvailableQty,
    getPortUsedUnits,
    getPortCapacity,
    getPortFreeSpace,
    getReservedCash,
    getAvailableCash,
    getWeightedIslandSoL,
    getBuiltWorkshops,
    constructVacantWorkshop,
    depositCropFromBackpack,
    previewPackBasketFish,
    confirmPackBasketFish,
    placeMarketOrder,
    cancelMarketOrder,
    estimateRecipeEconomics,
    upgradeBuildingToPM2,
    scheduleProductionBatch,
    cancelProductionBatch,
    runFarmCoopBatch,
    unlockMerchantShip,
    estimateVoyage,
    scheduleVoyage,
    cancelScheduledVoyage,
    trySellArrivedVoyage,
    configureShipAutoRoute,
    craftShipMod,
    equipShipMod,
    getPriceHistory,
    estimateRoundTrip,
    getActiveHeraldEvent,
    getHeraldDemandPulse,
    treatTavernTea,
    markHeraldRead,
    acceptShippingContract,
    deliverContractFromWarehouse,
    upgradePortGuild,
    getTransferWarehouseCapacity,
    getTransferWarehouseUsed,
    getTransferWarehouseFree,
    depositToTransferWarehouse,
    withdrawFromTransferWarehouse,
    buildDrydock,
    recordHandCatchForZone,
    stakeFishingZone,
    buildFishingVessel,
    configureFishingVessel,
    dispatchFishingVessel,
    hireSteward,
    topUpStewardWageJar,
    withdrawStewardWageJar,
    configureSteward,
    assembleFarSeaChart,
    getActivePorts,
    getActiveGoods,
    scheduleCharterChange,
    canClaimEmergencyRelief,
    claimEmergencyRelief,
    harvestReliefPots,
    refreshUnlocks,
  };
}
