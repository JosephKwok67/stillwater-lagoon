import {
  PORTS_EXT_CONFIG,
  OVERSEAS_TRANSFER_WAREHOUSE_CAP,
} from '../config/expansionConfig.js';

/**
 * Overseas Port Guilds Lv.1–5, 24-Slot Transfer Warehouse & Deterministic Chart Puzzle Sync
 * (`src/economy/core/overseasGuildEngine.js`).
 *
 * Invariants:
 *   - Guild levels strictly monotonic `0 -> 1 -> 2 -> 3 -> 4 -> 5` (NEVER decrease!)
 *   - Lv.3 permanently unlocks a dedicated 24-unit `transferWarehouse` strictly isolated from the 48-slot port warehouse
 *   - Lv.5 permanently awards the port's signature Sail Crest into `econ.unlockedCrests` + stamp
 *   - Deterministic 4-source chart fragments for `jade_glaze` & `frost_fjord` (zero RNG soft-lock)
 */

export const GUILD_LEVEL_SPECS = [
  {
    level: 1,
    titleZh: 'Lv.1 驻港办事处',
    minRepExp: 0,
    freightDiscountPct: 2,
    quotaBonus: 0,
    perkZh: '前往该港航线固定运费 -2%（叠加遵守 ≥55% 硬下限）',
  },
  {
    level: 2,
    titleZh: 'Lv.2 海商联合会',
    minRepExp: 20,
    freightDiscountPct: 4,
    quotaBonus: 2,
    perkZh: '运费 -4% · 该港每日 NPC 可买卖额度 +2 件 · 点亮远洋海图商馆碎片',
  },
  {
    level: 3,
    titleZh: 'Lv.3 海外中转仓',
    minRepExp: 50,
    freightDiscountPct: 6,
    quotaBonus: 3,
    perkZh: `运费 -6% · 永久开放 ${OVERSEAS_TRANSFER_WAREHOUSE_CAP} 格独立海外中转仓（屯货不占 48 格港仓！）`,
  },
  {
    level: 4,
    titleZh: 'Lv.4 精工特许会馆',
    minRepExp: 100,
    freightDiscountPct: 8,
    quotaBonus: 4,
    perkZh: '运费 -8% · 开通本港特许精品渠道 & 抵港结案享 +2% 商馆返佣',
  },
  {
    level: 5,
    titleZh: 'Lv.5 海洋商馆总舵',
    minRepExp: 160,
    freightDiscountPct: 10,
    quotaBonus: 5,
    perkZh: '运费 -10%（满级）· 永久解锁本港专属水彩主帆纹章 & 航线荣誉邮戳！',
  },
];

export const CHART_FRAGMENT_REQUIREMENTS = {
  jade_glaze: {
    fishingMilestone: '手钓并完成定标 ≥ 2 处近海渔场',
    guildMilestone: '珊瑚港或白崖岛商馆达到 Lv.2',
    tavernMilestone: '在海风酒馆累计请海茶 ≥ 3 次',
    contractMilestone: '累计完成 ≥ 2 份海运长期契约',
  },
  frost_fjord: {
    fishingMilestone: '手钓并完成定标全部 4 处近海渔场',
    guildMilestone: '王都港商馆 Lv.2 或任意 2 座近海商馆达 Lv.2',
    tavernMilestone: '在海风酒馆累计请海茶 ≥ 6 次',
    contractMilestone: '累计完成 ≥ 4 份海运长期契约',
  },
};

export function getGuildLevelSpec(level) {
  return GUILD_LEVEL_SPECS.find((s) => s.level === level) || null;
}

export function getPortGuildQuotaBonus(econ, portId) {
  const lv = Math.max(0, Math.min(5, Number(econ?.portsExt?.[portId]?.guildLevel) || 0));
  if (lv <= 0) return 0;
  return getGuildLevelSpec(lv)?.quotaBonus || 0;
}

export function getPortGuildRebateRate(econ, portId) {
  const lv = Math.max(0, Math.min(5, Number(econ?.portsExt?.[portId]?.guildLevel) || 0));
  return lv >= 4 ? 0.02 : 0;
}

export function getTransferWarehouseCapacity(econ, portId) {
  const ext = econ?.portsExt?.[portId];
  if (!ext || (ext.guildLevel || 0) < 3) return 0;
  return OVERSEAS_TRANSFER_WAREHOUSE_CAP;
}

export function getTransferWarehouseUsed(econ, portId) {
  const tw = econ?.portsExt?.[portId]?.transferWarehouse;
  if (!tw || typeof tw !== 'object') return 0;
  let total = 0;
  for (const qty of Object.values(tw)) {
    total += Math.max(0, Math.floor(Number(qty) || 0));
  }
  return total;
}

export function getTransferWarehouseFree(econ, portId) {
  return Math.max(0, getTransferWarehouseCapacity(econ, portId) - getTransferWarehouseUsed(econ, portId));
}

export function getTransferGoodQty(econ, portId, goodId) {
  return Math.max(0, Math.floor(Number(econ?.portsExt?.[portId]?.transferWarehouse?.[goodId]) || 0));
}

/**
 * Synchronizes deterministic 4-source chart expedition fragments from live progression.
 * Never resets an already-earned fragment (monotonic true-latch).
 */
export function syncChartExpeditionFragments(econ) {
  if (!econ?.chartExpeditions) return;
  const pExt = econ.portsExt || {};
  const tav = econ.tavern || {};
  const teaCount = Number(tav.teaTreatsCount) || 0;
  const contractsDone = Number(tav.contracts?.completedCount) || 0;
  const nearLv2Count = ['coral_port', 'whitecliff', 'royal_port'].filter(
    (pid) => (pExt[pid]?.guildLevel || 0) >= 2
  ).length;
  const stakedZones = econ.fishery?.stakedZones || {};
  const stakedNearCount = ['near_shallows', 'reef_driftwood', 'reef_quartz', 'reef_pearl'].filter(
    (zid) => Boolean(stakedZones[zid]?.staked)
  ).length;

  const jade = econ.chartExpeditions.jade_glaze;
  if (jade?.fragments) {
    if (stakedNearCount >= 2) jade.fragments.fishingMilestone = true;
    if ((pExt.coral_port?.guildLevel || 0) >= 2 || (pExt.whitecliff?.guildLevel || 0) >= 2) {
      jade.fragments.guildMilestone = true;
    }
    if (teaCount >= 3) jade.fragments.tavernMilestone = true;
    if (contractsDone >= 2) jade.fragments.contractMilestone = true;
  }

  const frost = econ.chartExpeditions.frost_fjord;
  if (frost?.fragments) {
    if (stakedNearCount >= 4) frost.fragments.fishingMilestone = true;
    if ((pExt.royal_port?.guildLevel || 0) >= 2 || nearLv2Count >= 2) {
      frost.fragments.guildMilestone = true;
    }
    if (teaCount >= 6) frost.fragments.tavernMilestone = true;
    if (contractsDone >= 4) frost.fragments.contractMilestone = true;
  }
}

export function upgradePortGuild({ econ, portId, gameState, getAvailableCash, pushGazette = null }) {
  const spec = PORTS_EXT_CONFIG[portId];
  const ext = econ?.portsExt?.[portId];
  if (!spec || !ext || spec.tier === 'home') {
    return { ok: false, reason: '该港口不设海外商馆' };
  }
  if (!ext.unlocked) {
    return { ok: false, reason: `「${spec.nameZh}」尚未通航，请先集齐远洋海图碎片` };
  }
  const curLv = Math.max(0, Math.min(5, Number(ext.guildLevel) || 0));
  if (curLv >= 5) {
    return { ok: false, reason: `「${spec.nameZh}」商馆已达满级 Lv.5！` };
  }

  const nextLv = curLv + 1;
  const lvSpec = getGuildLevelSpec(nextLv);
  const cost = Number(spec.guildCosts?.[nextLv]) || 0;
  const minRep = lvSpec?.minRepExp || 0;
  const curRep = Math.max(0, Number(ext.reputationExp) || 0);

  if (curRep < minRep) {
    return {
      ok: false,
      reason: `声望不足：升级 ${lvSpec.titleZh} 需 ${minRep} EXP（当前 ${curRep} EXP，可通过派船抵港、港市成交或完成海运契约累积）`,
    };
  }
  const availCash = getAvailableCash ? getAvailableCash() : gameState.data.coins || 0;
  if (availCash < cost) {
    return { ok: false, reason: `可用贝币不足（升级 ${lvSpec.titleZh} 需 ${cost} 贝币，当前可用 ${availCash}）` };
  }

  gameState.data.coins -= cost;
  if (econ.ledger?.today) {
    econ.ledger.today.upgradeSpent = (econ.ledger.today.upgradeSpent || 0) + cost;
  }
  ext.guildLevel = nextLv;

  let unlockedCrestId = null;
  if (nextLv === 5 && spec.lv5Reward) {
    if (spec.lv5Reward.crestId) {
      if (!Array.isArray(econ.unlockedCrests)) econ.unlockedCrests = ['crest_stillwater_wave'];
      if (!econ.unlockedCrests.includes(spec.lv5Reward.crestId)) {
        econ.unlockedCrests.push(spec.lv5Reward.crestId);
      }
      unlockedCrestId = spec.lv5Reward.crestId;
    }
    if (spec.lv5Reward.stampId) {
      if (!Array.isArray(ext.stamps)) ext.stamps = [];
      if (!ext.stamps.includes(spec.lv5Reward.stampId)) {
        ext.stamps.push(spec.lv5Reward.stampId);
      }
    }
  }

  syncChartExpeditionFragments(econ);
  pushGazette?.(
    `🏛️ 「${spec.nameZh}」商馆已晋升至 ${lvSpec.titleZh}！${unlockedCrestId ? `永久解锁「${spec.lv5Reward.labelZh}」水彩主帆涂装！` : lvSpec.perkZh}`,
    'unlock'
  );
  return { ok: true, portId, newLevel: nextLv, cost, unlockedCrestId };
}

export function depositToTransferWarehouse({
  econ,
  portId,
  goodId,
  qty = 1,
  getWarehouseAvailableQty,
  removeWarehouseStock,
}) {
  const n = Math.floor(Number(qty) || 0);
  if (n <= 0) return { ok: false, reason: '调拨数量须大于 0' };
  const ext = econ?.portsExt?.[portId];
  if (!ext || (ext.guildLevel || 0) < 3) {
    return { ok: false, reason: '需将该港商馆升级至 Lv.3 才可启用 24 格海外中转仓' };
  }
  const avail = getWarehouseAvailableQty(portId, goodId);
  if (avail < n) {
    return { ok: false, reason: `港仓可调拨存货不足（当前仅 ${avail} 件未预留）` };
  }
  const free = getTransferWarehouseFree(econ, portId);
  if (free < n) {
    return {
      ok: false,
      reason: `海外中转仓空间不足（上限 ${OVERSEAS_TRANSFER_WAREHOUSE_CAP} 格，当前仅余 ${free} 格）`,
    };
  }
  if (!removeWarehouseStock(portId, goodId, n, false)) {
    return { ok: false, reason: '扣减港仓存货失败' };
  }
  if (!ext.transferWarehouse || typeof ext.transferWarehouse !== 'object') {
    ext.transferWarehouse = {};
  }
  ext.transferWarehouse[goodId] = (ext.transferWarehouse[goodId] || 0) + n;
  return { ok: true, portId, goodId, qty: n, transferUsed: getTransferWarehouseUsed(econ, portId) };
}

export function withdrawFromTransferWarehouse({
  econ,
  portId,
  goodId,
  qty = 1,
  getPortFreeSpace,
  addWarehouseStock,
  goodsById,
}) {
  const n = Math.floor(Number(qty) || 0);
  if (n <= 0) return { ok: false, reason: '提取数量须大于 0' };
  const ext = econ?.portsExt?.[portId];
  if (!ext || (ext.guildLevel || 0) < 3) {
    return { ok: false, reason: '该港尚未解锁海外中转仓' };
  }
  const have = getTransferGoodQty(econ, portId, goodId);
  if (have < n) {
    return { ok: false, reason: `海外中转仓存货不足（当前仅 ${have} 件）` };
  }
  const portFree = getPortFreeSpace(portId);
  if (portFree < n) {
    return { ok: false, reason: `该港主仓空间不足（仅余 ${portFree} 货位）` };
  }
  ext.transferWarehouse[goodId] = have - n;
  if (ext.transferWarehouse[goodId] <= 0) delete ext.transferWarehouse[goodId];
  addWarehouseStock(portId, goodId, n, goodsById?.[goodId]?.basePrice || 24, false);
  return { ok: true, portId, goodId, qty: n, transferUsed: getTransferWarehouseUsed(econ, portId) };
}
