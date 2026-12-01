import {
  ECONOMY_EXPANSION_SCHEMA_VERSION,
  PORTS_EXT_CONFIG,
  FISHING_ZONES_CONFIG,
  SINK_BUDGET_CONFIG,
} from '../config/expansionConfig.js';
import { HERALD_MIN_START_DAY } from '../config/heraldEventsConfig.js';

/**
 * Lossless, 100% Idempotent Economy Expansion Migrator (`Schema v1..v8 → v9`).
 * Deep-merges every Phase 1–4 expansion slice cleanly onto `gameState.data.economy`
 * WITHOUT ever altering existing coins, warehouse stock, in-transit ships, charter, or badges!
 */

function createDefaultShipExt(slot) {
  return {
    autoRoute: {
      enabled: false,
      portA: 'stillwater',
      portB: slot === 2 ? 'coral_port' : slot === 3 ? 'royal_port' : 'whitecliff',
      legA2B: { mode: 'warehouse_first', whitelist: [] },
      legB2A: { mode: 'restock', whitelist: ['cliff_ore'], keepInWarehouse: true },
      minNetProfit: 10,
      cashReserve: 150,
      pauseReason: null,
    },
    mods: {
      sailModId: null,
      holdModId: null,
      crestId: null,
    },
  };
}

function createDefaultPortExt(portId) {
  const spec = PORTS_EXT_CONFIG[portId];
  return {
    unlocked: Boolean(spec?.defaultUnlocked),
    guildLevel: 0,
    reputationExp: 0,
    transferWarehouse: {},
    claimedMilestones: [],
    stamps: [],
  };
}

function deriveSettlementMarks(econ) {
  let lastMorningDay = Number(econ?.settlementMarks?.lastMorningDay) || 0;
  let lastEveningDay = Number(econ?.settlementMarks?.lastEveningDay) || 0;
  for (const key of Object.keys(econ?.processedPhases || {})) {
    const mm = /^D(\d+)_(morning|evening)$/.exec(key);
    if (!mm) continue;
    const d = Number(mm[1]) || 0;
    if (mm[2] === 'morning' && d > lastMorningDay) lastMorningDay = d;
    if (mm[2] === 'evening' && d > lastEveningDay) lastEveningDay = d;
  }
  return { lastMorningDay, lastEveningDay };
}

function initPriceHistory(existingHistory, existingPorts) {
  const out = {};
  if (existingHistory && typeof existingHistory === 'object') {
    for (const [portId, goodsMap] of Object.entries(existingHistory)) {
      if (!goodsMap || typeof goodsMap !== 'object') continue;
      out[portId] = {};
      for (const [goodId, arr] of Object.entries(goodsMap)) {
        if (Array.isArray(arr) && arr.length > 0) {
          out[portId][goodId] = arr.slice(-14).map((v) => Number(v));
        }
      }
    }
  }
  // Seed length-1 snapshot for any existing active port/good missing from history
  for (const [portId, portObj] of Object.entries(existingPorts || {})) {
    if (!portObj?.quotes) continue;
    if (!out[portId]) out[portId] = {};
    for (const [goodId, q] of Object.entries(portObj.quotes)) {
      if (!Array.isArray(out[portId][goodId]) || out[portId][goodId].length === 0) {
        const m = Number.isFinite(Number(q?.m)) ? Number(Number(q.m).toFixed(4)) : 1.0;
        out[portId][goodId] = [m];
      }
    }
  }
  return out;
}

export function createDefaultEconomyExpansion(day = 1, existingPorts = null) {
  const safeDay = Math.max(1, Number(day) || 1);
  const stakedZones = {};
  for (const z of FISHING_ZONES_CONFIG) {
    stakedZones[z.id] = { discoveredSpecies: [], staked: false, ecoBuffUntilDay: 0 };
  }
  const portsExt = {};
  for (const pid of Object.keys(PORTS_EXT_CONFIG)) {
    if (pid === 'stillwater') continue;
    portsExt[pid] = createDefaultPortExt(pid);
  }
  return {
    schemaVersion: ECONOMY_EXPANSION_SCHEMA_VERSION,
    settlementMarks: { lastMorningDay: 0, lastEveningDay: 0 },
    priceHistory: initPriceHistory(null, existingPorts),
    merchantFleetExt: {
      1: createDefaultShipExt(1),
      2: createDefaultShipExt(2),
      3: createDefaultShipExt(3),
      4: createDefaultShipExt(4),
    },
    unlockedMods: [],
    unlockedCrests: ['crest_stillwater_wave'],
    fishery: {
      drydockBuilt: false,
      stakedZones,
      vessels: {
        f1_trawler: {
          owned: false,
          status: 'docked',
          targetZoneId: null,
          departDay: 0,
          returnDay: 0,
          ecoMode: false,
          autoDispatch: false,
        },
        f2_coldchain: {
          owned: false,
          status: 'docked',
          targetZoneId: null,
          departDay: 0,
          returnDay: 0,
          ecoMode: false,
          autoDispatch: false,
        },
      },
    },
    portsExt,
    chartExpeditions: {
      jade_glaze: {
        fragments: {
          fishingMilestone: false,
          guildMilestone: false,
          tavernMilestone: false,
          contractMilestone: false,
        },
        chartAssembled: false,
      },
      frost_fjord: {
        fragments: {
          fishingMilestone: false,
          guildMilestone: false,
          tavernMilestone: false,
          contractMilestone: false,
        },
        chartAssembled: false,
      },
    },
    tavern: {
      teaTreatsCount: 0,
      rumorTokens: 0,
      lastTeaDay: 0,
      herald: {
        activeEvent: null,
        upcomingPreview: null,
        nextRollDay: Math.max(HERALD_MIN_START_DAY, safeDay + 1),
        lastReadDay: 0,
      },
      migratoryFish: null,
      contracts: {
        board: [],
        active: [],
        completedCount: 0,
        nextRefreshDay: Math.max(8, safeDay + 7),
      },
    },
    stewards: {
      farmCraft: {
        unlocked: false,
        enabled: false,
        wageJarCoins: 0,
        dailyWage: SINK_BUDGET_CONFIG.stewardUnlockCosts.farmCraft.dailyWage,
        autoWaterHarvest: true,
        craftRules: [],
        lastWorkStatus: 'idle',
      },
      maritime: {
        unlocked: false,
        enabled: false,
        wageJarCoins: 0,
        dailyWage: SINK_BUDGET_CONFIG.stewardUnlockCosts.maritime.dailyWage,
        reserveSolGoods: true,
        lastWorkStatus: 'idle',
      },
    },
    longTermProgression: {
      coralReefStage: 0,
      activeBlessing: null,
      pedestalSeasons: {},
      totalBadgesEarned: 0,
    },
  };
}

/**
 * Idempotently upgrades any `gameState.data.economy` slice to `schemaVersion = 9`.
 * Running `migrateEconomyToV9(econ, day)` N times produces strictly deeply equal state.
 */
export function migrateEconomyToV9(econ, day = 1) {
  if (!econ || typeof econ !== 'object') return econ;
  const safeDay = Math.max(1, Number(day) || 1);
  const defs = createDefaultEconomyExpansion(safeDay, econ.ports);

  // 1. Settlement marks
  econ.settlementMarks = deriveSettlementMarks(econ);

  // 2. 14-day priceHistory snapshots
  econ.priceHistory = initPriceHistory(econ.priceHistory, econ.ports);

  // 3. 4-ship merchantFleetExt (autoRoute + 3-slot mods)
  const rawFleetExt = econ.merchantFleetExt && typeof econ.merchantFleetExt === 'object' ? econ.merchantFleetExt : {};
  const nextFleetExt = {};
  for (const slotKey of ['1', '2', '3', '4']) {
    const defS = defs.merchantFleetExt[slotKey];
    const curS = rawFleetExt[slotKey] || {};
    const curAr = curS.autoRoute || {};
    const curMods = curS.mods || {};
    nextFleetExt[slotKey] = {
      autoRoute: {
        enabled: Boolean(curAr.enabled),
        portA: curAr.portA || defS.autoRoute.portA,
        portB: curAr.portB || defS.autoRoute.portB,
        legA2B: {
          mode: curAr.legA2B?.mode || defS.autoRoute.legA2B.mode,
          whitelist: Array.isArray(curAr.legA2B?.whitelist) ? [...curAr.legA2B.whitelist] : [],
          keepInWarehouse: Boolean(curAr.legA2B?.keepInWarehouse),
        },
        legB2A: {
          mode: curAr.legB2A?.mode || defS.autoRoute.legB2A.mode,
          whitelist: Array.isArray(curAr.legB2A?.whitelist)
            ? [...curAr.legB2A.whitelist]
            : [...defS.autoRoute.legB2A.whitelist],
          keepInWarehouse:
            curAr.legB2A?.keepInWarehouse !== undefined
              ? Boolean(curAr.legB2A.keepInWarehouse)
              : defS.autoRoute.legB2A.keepInWarehouse,
        },
        minNetProfit:
          Number.isFinite(Number(curAr.minNetProfit)) ? Number(curAr.minNetProfit) : defS.autoRoute.minNetProfit,
        cashReserve:
          Number.isFinite(Number(curAr.cashReserve)) ? Math.max(0, Number(curAr.cashReserve)) : defS.autoRoute.cashReserve,
        pauseReason: curAr.pauseReason ?? null,
      },
      mods: {
        sailModId: curMods.sailModId ?? null,
        holdModId: curMods.holdModId ?? null,
        crestId: curMods.crestId ?? null,
      },
    };
  }
  econ.merchantFleetExt = nextFleetExt;
  econ.unlockedMods = Array.isArray(econ.unlockedMods) ? Array.from(new Set(econ.unlockedMods)) : [];
  econ.unlockedCrests = Array.isArray(econ.unlockedCrests) && econ.unlockedCrests.length
    ? Array.from(new Set(econ.unlockedCrests))
    : ['crest_stillwater_wave'];

  // 4. Fishery
  const rawFish = econ.fishery && typeof econ.fishery === 'object' ? econ.fishery : {};
  const nextZones = {};
  for (const z of FISHING_ZONES_CONFIG) {
    const cz = rawFish.stakedZones?.[z.id] || {};
    nextZones[z.id] = {
      discoveredSpecies: Array.isArray(cz.discoveredSpecies) ? [...cz.discoveredSpecies] : [],
      staked: Boolean(cz.staked),
      ecoBuffUntilDay: Number(cz.ecoBuffUntilDay) || 0,
    };
  }
  econ.fishery = {
    drydockBuilt: Boolean(rawFish.drydockBuilt),
    stakedZones: nextZones,
    vessels: {
      f1_trawler: { ...defs.fishery.vessels.f1_trawler, ...(rawFish.vessels?.f1_trawler || {}) },
      f2_coldchain: { ...defs.fishery.vessels.f2_coldchain, ...(rawFish.vessels?.f2_coldchain || {}) },
    },
  };

  // 5. Five overseas portsExt
  const rawPortsExt = econ.portsExt && typeof econ.portsExt === 'object' ? econ.portsExt : {};
  const nextPortsExt = {};
  for (const pid of Object.keys(defs.portsExt)) {
    const dp = defs.portsExt[pid];
    const cp = rawPortsExt[pid] || {};
    nextPortsExt[pid] = {
      unlocked: cp.unlocked !== undefined ? Boolean(cp.unlocked) : dp.unlocked,
      guildLevel: Math.max(0, Math.min(5, Number(cp.guildLevel) || 0)),
      reputationExp: Math.max(0, Number(cp.reputationExp) || 0),
      transferWarehouse:
        cp.transferWarehouse && typeof cp.transferWarehouse === 'object' ? { ...cp.transferWarehouse } : {},
      claimedMilestones: Array.isArray(cp.claimedMilestones) ? [...cp.claimedMilestones] : [],
      stamps: Array.isArray(cp.stamps) ? [...cp.stamps] : [],
    };
  }
  econ.portsExt = nextPortsExt;

  // 6. Chart expeditions
  const rawCharts = econ.chartExpeditions && typeof econ.chartExpeditions === 'object' ? econ.chartExpeditions : {};
  econ.chartExpeditions = {
    jade_glaze: {
      fragments: { ...defs.chartExpeditions.jade_glaze.fragments, ...(rawCharts.jade_glaze?.fragments || {}) },
      chartAssembled: Boolean(rawCharts.jade_glaze?.chartAssembled),
    },
    frost_fjord: {
      fragments: { ...defs.chartExpeditions.frost_fjord.fragments, ...(rawCharts.frost_fjord?.fragments || {}) },
      chartAssembled: Boolean(rawCharts.frost_fjord?.chartAssembled),
    },
  };

  // 7. Tavern intelligence
  const rawTav = econ.tavern && typeof econ.tavern === 'object' ? econ.tavern : {};
  const rawHer = rawTav.herald || {};
  const rawCon = rawTav.contracts || {};
  econ.tavern = {
    teaTreatsCount: Math.max(0, Number(rawTav.teaTreatsCount) || 0),
    rumorTokens: Math.max(0, Number(rawTav.rumorTokens) || 0),
    lastTeaDay: Math.max(0, Number(rawTav.lastTeaDay) || 0),
    herald: {
      activeEvent: rawHer.activeEvent || null,
      upcomingPreview: rawHer.upcomingPreview || null,
      nextRollDay: Number.isFinite(Number(rawHer.nextRollDay))
        ? Math.max(HERALD_MIN_START_DAY, Number(rawHer.nextRollDay))
        : defs.tavern.herald.nextRollDay,
      lastReadDay: Number(rawHer.lastReadDay) || 0,
    },
    migratoryFish: rawTav.migratoryFish || null,
    contracts: {
      board: Array.isArray(rawCon.board) ? rawCon.board : [],
      active: Array.isArray(rawCon.active) ? rawCon.active : [],
      completedCount: Math.max(0, Number(rawCon.completedCount) || 0),
      nextRefreshDay: Number.isFinite(Number(rawCon.nextRefreshDay))
        ? Number(rawCon.nextRefreshDay)
        : defs.tavern.contracts.nextRefreshDay,
    },
  };

  // 8. Two wage-jar stewards
  const rawStw = econ.stewards && typeof econ.stewards === 'object' ? econ.stewards : {};
  econ.stewards = {
    farmCraft: {
      ...defs.stewards.farmCraft,
      ...(rawStw.farmCraft || {}),
      wageJarCoins: Math.max(0, Number(rawStw.farmCraft?.wageJarCoins) || 0),
      craftRules: Array.isArray(rawStw.farmCraft?.craftRules) ? [...rawStw.farmCraft.craftRules] : [],
    },
    maritime: {
      ...defs.stewards.maritime,
      ...(rawStw.maritime || {}),
      wageJarCoins: Math.max(0, Number(rawStw.maritime?.wageJarCoins) || 0),
    },
  };

  // 9. Long-term progression
  const rawLong = econ.longTermProgression && typeof econ.longTermProgression === 'object' ? econ.longTermProgression : {};
  const curBadges = Math.max(0, Number(econ.decorationBadges) || 0);
  econ.longTermProgression = {
    coralReefStage: Math.max(0, Number(rawLong.coralReefStage) || 0),
    activeBlessing: rawLong.activeBlessing || null,
    pedestalSeasons:
      rawLong.pedestalSeasons && typeof rawLong.pedestalSeasons === 'object' ? { ...rawLong.pedestalSeasons } : {},
    totalBadgesEarned: Number.isFinite(Number(rawLong.totalBadgesEarned))
      ? Math.max(0, Number(rawLong.totalBadgesEarned))
      : curBadges,
  };

  econ.schemaVersion = ECONOMY_EXPANSION_SCHEMA_VERSION;
  return econ;
}
