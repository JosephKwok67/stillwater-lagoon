import { mulberry32 } from '../../noise.js';
import {
  HERALD_MIN_START_DAY,
  HERALD_COOLDOWN_MIN_DAYS,
  HERALD_COOLDOWN_MAX_DAYS,
  HERALD_PREVIEW_LEAD_DAYS,
  HERALD_EVENTS_POOL,
  CONTRACT_TEMPLATES,
} from '../config/heraldEventsConfig.js';
import { syncChartExpeditionFragments } from './overseasGuildEngine.js';

/**
 * Seaside Tavern Intelligence Hub Engine (`src/economy/core/tavernHeraldEngine.js`).
 * Implements:
 *   1. Positive-only Maritime Herald events with strict Day 1..5 absolute silence (`HERALD_MIN_START_DAY = 6`)
 *      and bounded demand pulses fed into the existing `[0.70, 1.45]` / `±0.12` morning price engine.
 *   2. Weekly Long-Term Shipping Contracts (max 2 active, generous bonus coins + guild EXP, ZERO default penalty!).
 *   3. Cozy Tea Treat (35 coins, 1/day) -> +1 rumor token, deterministic migratory fish rumor & chart puzzle progress.
 */

export const TAVERN_TEA_COST = 35;
export const MAX_ACTIVE_CONTRACTS = 2;
export const CONTRACT_BOARD_SIZE = 3;
export const CONTRACT_REFRESH_DAYS = 7;

const MIGRATORY_FISH_RUMORS = [
  {
    id: 'mig_shallows_bream',
    zoneId: 'near_shallows',
    zoneNameZh: '静水南湾浅海',
    fishHintZh: '今明两日潮水暖澈，南湾浅海的真鲷与锦鲤成群活跃，适合轻松抛竿！',
  },
  {
    id: 'mig_driftwood_seahorse',
    zoneId: 'reef_driftwood',
    zoneNameZh: '西外海 · 杉木礁',
    fishHintZh: '渔民回报杉木礁海草随流舒展，叶海马与黄鳍金枪鱼频频露面。',
  },
  {
    id: 'mig_quartz_nautilus',
    zoneId: 'reef_quartz',
    zoneNameZh: '东北外海 · 白石礁',
    fishHintZh: '白石礁外侧冷暖流交汇，鹦鹉螺与秋鲑群正沿礁脊洄游。',
  },
  {
    id: 'mig_pearl_butterfly',
    zoneId: 'reef_pearl',
    zoneNameZh: '东南外海 · 贝珠礁',
    fishHintZh: '贝珠礁潮汐透亮，珍珠蝶鱼与星光灯笼水母在黄昏格外亲近浮标！',
  },
];

function makeDayRng(worldSeed, day, salt = 0x51a7) {
  const s = ((Number(worldSeed) || 20260401) ^ Math.imul(Number(day) || 1, 2654435761) ^ salt) >>> 0;
  return mulberry32(s || 1);
}

export function ensureTavernState(econ, day = 1) {
  if (!econ.tavern || typeof econ.tavern !== 'object') {
    econ.tavern = {};
  }
  const tav = econ.tavern;
  tav.teaTreatsCount = Math.max(0, Number(tav.teaTreatsCount) || 0);
  tav.rumorTokens = Math.max(0, Number(tav.rumorTokens) || 0);
  tav.lastTeaDay = Number(tav.lastTeaDay) || 0;
  if (!tav.herald || typeof tav.herald !== 'object') {
    tav.herald = {
      activeEvent: null,
      upcomingPreview: null,
      nextRollDay: Math.max(HERALD_MIN_START_DAY, day + 1),
      lastReadDay: 0,
    };
  }
  tav.herald.nextRollDay = Math.max(HERALD_MIN_START_DAY, Number(tav.herald.nextRollDay) || HERALD_MIN_START_DAY);
  if (!tav.contracts || typeof tav.contracts !== 'object') {
    tav.contracts = {
      board: [],
      active: [],
      completedCount: 0,
      nextRefreshDay: Math.max(HERALD_MIN_START_DAY, day),
    };
  }
  if (!Array.isArray(tav.contracts.board)) tav.contracts.board = [];
  if (!Array.isArray(tav.contracts.active)) tav.contracts.active = [];
  tav.contracts.completedCount = Math.max(0, Number(tav.contracts.completedCount) || 0);
  return tav;
}

/**
 * Pure positive-only demand pulse lookup for morning quote settlement.
 * Strictly returns `0` during Day 1..5 (`day < HERALD_MIN_START_DAY`)!
 */
export function getHeraldDemandPulse(econ, day, portId, goodId) {
  if ((Number(day) || 1) < HERALD_MIN_START_DAY) return 0;
  const active = econ?.tavern?.herald?.activeEvent;
  if (!active) return 0;
  if (day < active.startDay || day > active.endDay) return 0;
  if (active.portId !== portId) return 0;
  if (!Array.isArray(active.goodIds) || !active.goodIds.includes(goodId)) return 0;
  // Positive-only invariant: never return negative numbers
  return Math.max(0, Number(active.pulse) || 0);
}

export function getActiveHeraldEvent(econ, day) {
  if ((Number(day) || 1) < HERALD_MIN_START_DAY) return null;
  const active = econ?.tavern?.herald?.activeEvent;
  if (!active) return null;
  if (day < active.startDay || day > active.endDay) return null;
  return active;
}

function buildContractBoard(econ, day, worldSeed) {
  const rng = makeDayRng(worldSeed, day, 0xc0a7);
  const eligible = CONTRACT_TEMPLATES.filter((tpl) => {
    const ext = econ.portsExt?.[tpl.portId];
    return !ext || ext.unlocked !== false;
  });
  const pool = [...eligible];
  const picked = [];
  while (pool.length > 0 && picked.length < CONTRACT_BOARD_SIZE) {
    const idx = Math.floor(rng() * pool.length);
    const [tpl] = pool.splice(idx, 1);
    picked.push({
      id: `con_${day}_${tpl.id}_${picked.length + 1}`,
      templateId: tpl.id,
      titleZh: tpl.titleZh,
      portId: tpl.portId,
      goodId: tpl.goodId,
      targetQty: tpl.targetQty,
      deliveredQty: 0,
      bonusCoins: tpl.bonusCoins,
      repExp: tpl.repExp,
      durationDays: tpl.durationDays,
      offeredDay: day,
      deadlineDay: day + tpl.durationDays,
      claimed: false,
    });
  }
  return picked;
}

/**
 * Deterministic morning progression for Maritime Herald, Weekly Contracts & Migratory Fish.
 * Called inside `runMorningSettlement` BEFORE Step (6) quote calculation so active Herald pulses
 * take effect immediately on their `startDay`!
 */
export function advanceTavernMorning({ econ, day, worldSeed = 20260401, pushGazette = null }) {
  const tav = ensureTavernState(econ, day);
  const her = tav.herald;
  const con = tav.contracts;

  // Clear expired migratory fish rumor
  if (tav.migratoryFish && day > (tav.migratoryFish.endDay || 0)) {
    tav.migratoryFish = null;
  }

  // Strict Day 1..5 silence: never spawn Herald pulses or mutate baseline quotes!
  if (day < HERALD_MIN_START_DAY) {
    her.activeEvent = null;
    her.upcomingPreview = null;
    her.nextRollDay = Math.max(HERALD_MIN_START_DAY, her.nextRollDay || HERALD_MIN_START_DAY);
    return { activated: null, previewed: null, expiredContracts: 0 };
  }

  // 1. Expire finished active Herald event
  if (her.activeEvent && day > her.activeEvent.endDay) {
    her.activeEvent = null;
  }

  // 2. Promote scheduled preview into active Herald event when its startDay arrives
  let activated = null;
  if (!her.activeEvent && her.upcomingPreview && day >= her.upcomingPreview.startDay) {
    her.activeEvent = { ...her.upcomingPreview };
    her.upcomingPreview = null;
    activated = her.activeEvent;
    pushGazette?.(
      `📣 海风晨报生效：「${activated.titleZh}」（第 ${activated.startDay}–${activated.endDay} 天）—— ${activated.summaryZh}`,
      'trade'
    );
  }

  // 3. Roll next positive-only Herald preview when cooldown allows
  let previewed = null;
  if (!her.activeEvent && !her.upcomingPreview && day >= her.nextRollDay) {
    const rng = makeDayRng(worldSeed, day, 0x4e4a);
    const eligible = HERALD_EVENTS_POOL.filter(
      (ev) => !ev.requiresPortUnlocked || Boolean(econ.portsExt?.[ev.portId]?.unlocked)
    );
    if (eligible.length > 0) {
      const picked = eligible[Math.floor(rng() * eligible.length)];
      const startDay = day + HERALD_PREVIEW_LEAD_DAYS;
      const endDay = startDay + (picked.durationDays || 3) - 1;
      const cooldown =
        HERALD_COOLDOWN_MIN_DAYS +
        Math.floor(rng() * (HERALD_COOLDOWN_MAX_DAYS - HERALD_COOLDOWN_MIN_DAYS + 1));

      her.upcomingPreview = {
        id: picked.id,
        titleZh: picked.titleZh,
        portId: picked.portId,
        goodIds: [...picked.goodIds],
        pulse: Math.max(0.05, Math.min(0.12, Number(picked.pulse) || 0.1)),
        durationDays: picked.durationDays || 3,
        summaryZh: picked.summaryZh,
        announcedDay: day,
        startDay,
        endDay,
      };
      her.nextRollDay = endDay + cooldown;
      previewed = her.upcomingPreview;
      pushGazette?.(
        `🗞️ 海风酒馆晨报预告：第 ${startDay} 天起将迎来「${previewed.titleZh}」，可提前备货顺势出航！`,
        'info'
      );
    }
  }

  // 4. Gently expire overdue contracts with ZERO penalty (no coin deduction, no rep loss!)
  let expiredContracts = 0;
  if (con.active.length > 0) {
    const kept = [];
    for (const c of con.active) {
      if (day > c.deadlineDay) {
        expiredContracts++;
        pushGazette?.(`📜 海运长约「${c.titleZh}」已过约期自动作废（零违约金、无声望扣减）。`, 'info');
      } else {
        kept.push(c);
      }
    }
    con.active = kept;
  }

  // 5. Refresh weekly contract board (Day 6 first open, then every 7 days)
  if (con.board.length === 0 || day >= (con.nextRefreshDay || HERALD_MIN_START_DAY)) {
    con.board = buildContractBoard(econ, day, worldSeed);
    con.nextRefreshDay = day + CONTRACT_REFRESH_DAYS;
  }

  syncChartExpeditionFragments(econ);
  return { activated, previewed, expiredContracts };
}

export function acceptShippingContract({ econ, contractId, day, pushGazette = null }) {
  const tav = ensureTavernState(econ, day);
  if (day < HERALD_MIN_START_DAY) {
    return { ok: false, reason: `海风酒馆海运长约将于第 ${HERALD_MIN_START_DAY} 天正式启幕` };
  }
  if (tav.contracts.active.length >= MAX_ACTIVE_CONTRACTS) {
    return { ok: false, reason: `同时最多承接 ${MAX_ACTIVE_CONTRACTS} 份长期海运契约（先完成 1 份再接新约）` };
  }
  const idx = tav.contracts.board.findIndex((c) => c.id === contractId);
  if (idx < 0) return { ok: false, reason: '未找到该海运契约或已被承接' };

  const [picked] = tav.contracts.board.splice(idx, 1);
  const activeEntry = {
    ...picked,
    acceptedDay: day,
    deadlineDay: day + (picked.durationDays || 10),
    deliveredQty: 0,
    claimed: false,
  };
  tav.contracts.active.push(activeEntry);
  pushGazette?.(
    `📜 已承接长期海运契约「${activeEntry.titleZh}」：第 ${activeEntry.deadlineDay} 天前运交 ${activeEntry.targetQty} 件即可领奖（逾期零罚金）。`,
    'trade'
  );
  return { ok: true, contract: activeEntry };
}

/**
 * Credits delivered cargo toward matching active contracts for `portId`.
 * Automatically completes & pays out `bonusCoins` + `repExp` when `deliveredQty >= targetQty`.
 */
export function creditContractDelivery({
  econ,
  portId,
  items = [],
  day = 1,
  gameState = null,
  pushGazette = null,
}) {
  const tav = ensureTavernState(econ, day);
  if (!tav.contracts.active.length || !items.length) return { progressed: 0, completed: [] };

  const qtyByGood = {};
  for (const it of items) {
    if (!it?.goodId || (it.qty || 0) <= 0) continue;
    qtyByGood[it.goodId] = (qtyByGood[it.goodId] || 0) + Math.floor(it.qty);
  }

  let progressed = 0;
  const completed = [];
  const stillActive = [];

  for (const c of tav.contracts.active) {
    if (c.portId !== portId || !qtyByGood[c.goodId]) {
      stillActive.push(c);
      continue;
    }
    const need = Math.max(0, c.targetQty - (c.deliveredQty || 0));
    const take = Math.min(need, qtyByGood[c.goodId]);
    if (take > 0) {
      c.deliveredQty = (c.deliveredQty || 0) + take;
      qtyByGood[c.goodId] -= take;
      progressed += take;
    }
    if (c.deliveredQty >= c.targetQty && !c.claimed) {
      c.claimed = true;
      tav.contracts.completedCount = (tav.contracts.completedCount || 0) + 1;
      if (gameState?.data) {
        gameState.data.coins = (gameState.data.coins || 0) + (c.bonusCoins || 0);
      }
      if (econ.ledger?.today) {
        econ.ledger.today.operatingNet = (econ.ledger.today.operatingNet || 0) + (c.bonusCoins || 0);
      }
      if (econ.portsExt?.[c.portId]) {
        econ.portsExt[c.portId].reputationExp = (econ.portsExt[c.portId].reputationExp || 0) + (c.repExp || 0);
      }
      completed.push(c);
      pushGazette?.(
        `🎉 海运长约「${c.titleZh}」圆满交割！荣获额外赏金 +${c.bonusCoins} 贝币 & 商馆声望 +${c.repExp} EXP！`,
        'trade'
      );
    } else {
      stillActive.push(c);
    }
  }

  tav.contracts.active = stillActive;
  if (completed.length > 0) {
    syncChartExpeditionFragments(econ);
  }
  return { progressed, completed };
}

/**
 * Cozy tavern tea treat (35 coins, once per day):
 * Grants +1 rumor token, increments `teaTreatsCount` (unlocking deterministic far-sea chart fragment!),
 * refreshes a 2-day migratory fish rumor, and marks the Herald bulletin as read.
 */
export function treatTavernTea({ econ, gameState, day, worldSeed = 20260401, getAvailableCash, pushGazette = null }) {
  const tav = ensureTavernState(econ, day);
  if (tav.lastTeaDay === day) {
    return { ok: false, reason: '今日已在海风酒馆请过一次海茶啦，明日再来听新风声！' };
  }
  const avail = getAvailableCash ? getAvailableCash() : gameState.data.coins || 0;
  if (avail < TAVERN_TEA_COST) {
    return { ok: false, reason: `可用贝币不足（请一壶海风茶需 ${TAVERN_TEA_COST} 贝币）` };
  }

  gameState.data.coins -= TAVERN_TEA_COST;
  if (econ.ledger?.today) {
    econ.ledger.today.operatingNet = (econ.ledger.today.operatingNet || 0) - TAVERN_TEA_COST;
  }
  tav.lastTeaDay = day;
  tav.teaTreatsCount = (tav.teaTreatsCount || 0) + 1;
  tav.rumorTokens = (tav.rumorTokens || 0) + 1;
  tav.herald.lastReadDay = day;

  const rng = makeDayRng(worldSeed, day + tav.teaTreatsCount * 17, 0x7ea1);
  const rumor = MIGRATORY_FISH_RUMORS[Math.floor(rng() * MIGRATORY_FISH_RUMORS.length)];
  tav.migratoryFish = {
    ...rumor,
    startDay: day,
    endDay: day + 1,
  };

  syncChartExpeditionFragments(econ);
  pushGazette?.(
    `🍵 在海风酒馆请船客喝茶（累计 ${tav.teaTreatsCount} 次），获赠 1 枚传闻碎片并探得鱼讯：${rumor.zoneNameZh}！`,
    'info'
  );
  return { ok: true, teaTreatsCount: tav.teaTreatsCount, rumorTokens: tav.rumorTokens, migratoryFish: tav.migratoryFish };
}

export function markHeraldRead(econ, day) {
  const tav = ensureTavernState(econ, day);
  tav.herald.lastReadDay = Math.max(tav.herald.lastReadDay || 0, day);
  return tav.herald;
}
