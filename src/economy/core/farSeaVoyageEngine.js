import {
  PORTS_CATALOG,
  PORTS_BY_ID,
  GOODS_CATALOG,
  GOODS_BY_ID,
  ROUTES_CATALOG,
} from '../../data/economyCatalog.js';
import {
  PORTS_EXT_CONFIG,
  FAR_ROUTES_CONFIG,
  GOODS_EXT_CONFIG,
  GOODS_EXT_BY_ID,
} from '../config/expansionConfig.js';
import { syncChartExpeditionFragments } from './overseasGuildEngine.js';

/**
 * Far-Sea 2-Port Deterministic Chart Assembly & Dynamic Port/Goods/Routes Resolver
 * (`src/economy/core/farSeaVoyageEngine.js`).
 *
 * Strictly preserves original 4 ports & 18 goods when far-sea ports are locked (Tests 1-12 untouched!),
 * and seamlessly activates `jade_glaze` (南洋琉璃群岛) & `frost_fjord` (霜雾极光峡湾) + their
 * specialty goods (`far_jade_porcelain`, `far_orchid_tea`, `far_aurora_amber`, `far_glacier_kelp`)
 * once all 4 deterministic puzzle fragments are gathered and the expedition chart is assembled!
 */

const FAR_PORT_SPECS = {
  jade_glaze: {
    ...PORTS_EXT_CONFIG.jade_glaze,
    roleZh: '远洋琉璃古港：盛产海青琉璃瓷与海雾兰香茶，高价收购静水烟熏鱼与手作面包',
    emblem: PORTS_EXT_CONFIG.jade_glaze.emblem || './assets/icons/ports/port_jade_glaze.png',
    isHome: false,
    isFarSea: true,
  },
  frost_fjord: {
    ...PORTS_EXT_CONFIG.frost_fjord,
    roleZh: '极北暖灯峡湾：盛产极光冰海蜜蜡与寒潮海带干，极度渴求海鲜浓汤与星露果酱',
    emblem: PORTS_EXT_CONFIG.frost_fjord.emblem || './assets/icons/ports/port_frost_fjord.png',
    isHome: false,
    isFarSea: true,
  },
};

export function getAnyPortSpec(portId) {
  return PORTS_BY_ID[portId] || FAR_PORT_SPECS[portId] || null;
}

export function getAnyGoodSpec(goodId) {
  return GOODS_BY_ID[goodId] || GOODS_EXT_BY_ID[goodId] || null;
}

export function getAnyRouteSpec(portA, portB) {
  if (!portA || !portB || portA === portB) return null;
  const near = ROUTES_CATALOG.find(
    (r) => (r.from === portA && r.to === portB) || (r.from === portB && r.to === portA)
  );
  if (near) return near;
  return (
    FAR_ROUTES_CONFIG.find(
      (r) => (r.from === portA && r.to === portB) || (r.from === portB && r.to === portA)
    ) || null
  );
}

export function getActivePortsCatalog(econ) {
  const list = [...PORTS_CATALOG];
  for (const farId of ['jade_glaze', 'frost_fjord']) {
    if (econ?.portsExt?.[farId]?.unlocked) {
      list.push(FAR_PORT_SPECS[farId]);
    }
  }
  return list;
}

export function getActiveGoodsCatalog(econ) {
  const list = [...GOODS_CATALOG];
  const unlockedFarPorts = new Set();
  for (const farId of ['jade_glaze', 'frost_fjord']) {
    if (econ?.portsExt?.[farId]?.unlocked) unlockedFarPorts.add(farId);
  }
  if (unlockedFarPorts.size > 0) {
    for (const g of GOODS_EXT_CONFIG) {
      if (g.tier === 'far' && unlockedFarPorts.has(g.homePortId)) {
        list.push(g);
      }
    }
  }
  return list;
}

export function getDynamicPortItemBias(portId, goodId) {
  const port = getAnyPortSpec(portId);
  const good = getAnyGoodSpec(goodId);
  if (!port || !good) return 0;
  if (port.itemBias && typeof port.itemBias[goodId] === 'number') {
    return port.itemBias[goodId];
  }
  // Far-sea goods carry warm scarcity premium when brought home to Stillwater or Royal Port!
  if (good.tier === 'far' && good.homePortId !== portId) {
    if (portId === 'royal_port') return 0.34;
    if (portId === 'stillwater') return 0.24;
    return 0.16;
  }
  return port.groupBias?.[good.category] ?? 0;
}

function createInitialQuoteEntry(portId, good) {
  const k = getDynamicPortItemBias(portId, good.id);
  const m0 = Math.max(0.7, Math.min(1.45, 1 + 0.6 * k));
  const price = Number((good.basePrice * m0).toFixed(4));
  const ask = Math.ceil(price * 1.05 - 1e-9);
  const bid = Math.floor(price * 0.95 + 1e-9);
  const Q = good.normalFlow;
  const S0 = Q * (1 - k * 0.5);
  const D0 = Q * (1 + k * 0.5);
  return {
    m: Number(m0.toFixed(6)),
    prevM: Number(m0.toFixed(6)),
    price,
    ask,
    bid,
    prevAsk: ask,
    prevBid: bid,
    nextPressure: 0,
    publicReserve: Math.floor(0.5 * Q),
    reserveReleasedToday: 0,
    npcSupplyLeft: Math.floor(S0),
    npcDemandLeft: Math.floor(D0),
    playerBuyLeft: Q,
    playerSellLeft: Q,
    dayTradePulseS: 0,
    dayTradePulseD: 0,
    lastArrivedSupply: 0,
    lastCompletedSupply: 0,
    carrySupply: 0,
    carryDemand: 0,
  };
}

/**
 * Ensures every unlocked port has quote entries for every active good (and seeds priceHistory).
 */
export function ensureActivePortQuotes(econ) {
  const activePorts = getActivePortsCatalog(econ);
  const activeGoods = getActiveGoodsCatalog(econ);
  if (!econ.priceHistory || typeof econ.priceHistory !== 'object') econ.priceHistory = {};

  for (const p of activePorts) {
    if (!econ.ports[p.id]) {
      econ.ports[p.id] = { quotes: {}, warehouse: {} };
    }
    if (!econ.ports[p.id].quotes) econ.ports[p.id].quotes = {};
    if (!econ.ports[p.id].warehouse) econ.ports[p.id].warehouse = {};
    if (!econ.priceHistory[p.id]) econ.priceHistory[p.id] = {};

    for (const g of activeGoods) {
      if (!econ.ports[p.id].quotes[g.id]) {
        const q = createInitialQuoteEntry(p.id, g);
        econ.ports[p.id].quotes[g.id] = q;
        if (!Array.isArray(econ.priceHistory[p.id][g.id]) || !econ.priceHistory[p.id][g.id].length) {
          econ.priceHistory[p.id][g.id] = [Number(q.m.toFixed(4))];
        }
      }
    }
  }
}

export function countChartFragmentsReady(econ, farPortId) {
  syncChartExpeditionFragments(econ);
  const frags = econ?.chartExpeditions?.[farPortId]?.fragments || {};
  const keys = ['fishingMilestone', 'guildMilestone', 'tavernMilestone', 'contractMilestone'];
  const done = keys.filter((k) => Boolean(frags[k])).length;
  return { done, total: 4, ready: done >= 4, fragments: frags };
}

/**
 * Deterministically assembles a Far-Sea Chart & permanently unlocks `jade_glaze` or `frost_fjord`!
 */
export function assembleFarSeaChart({ econ, farPortId, gameState, getAvailableCash, pushGazette = null }) {
  const spec = FAR_PORT_SPECS[farPortId];
  const ext = econ?.portsExt?.[farPortId];
  const chart = econ?.chartExpeditions?.[farPortId];
  if (!spec || !ext || !chart) return { ok: false, reason: '无效远洋港口编号' };
  if (ext.unlocked) return { ok: false, reason: `「${spec.nameZh}」航道已永久通航` };

  const progress = countChartFragmentsReady(econ, farPortId);
  if (!progress.ready) {
    return {
      ok: false,
      reason: `远洋海图碎片尚未集齐（当前 ${progress.done}/4 枚，请完成剩余确定性里程碑）`,
    };
  }

  const fee = Number(spec.chartExpeditionFee) || 1400;
  const avail = getAvailableCash ? getAvailableCash() : gameState.data.coins || 0;
  if (avail < fee) {
    return { ok: false, reason: `可用贝币不足（筹备远洋首航测绘需 ${fee} 贝币，当前可用 ${avail}）` };
  }

  gameState.data.coins -= fee;
  if (econ.ledger?.today) {
    econ.ledger.today.upgradeSpent = (econ.ledger.today.upgradeSpent || 0) + fee;
  }
  chart.chartAssembled = true;
  ext.unlocked = true;
  ensureActivePortQuotes(econ);

  pushGazette?.(
    `🗺️ 远洋海图拼合大成！「${spec.nameZh}」正式通航，远洋特产已全面挂牌，商船与自动航线现可直抵外海！`,
    'unlock'
  );
  return { ok: true, farPortId, spec, fee };
}
