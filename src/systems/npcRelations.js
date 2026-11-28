import { NPC_PROFILES } from '../data/milestones.js';

/**
 * NPC Friendship & Village Perks System (`src/systems/npcRelations.js`).
 * Cozy, zero-decay friendship: talking once per day (+5) & completing requests (+25)
 * gradually unlock shop tips, bait discounts, and heartwarming neighbor stories.
 */
export function createNpcRelationsSystem({ gameState, eventBus }) {
  function ensureNpc(npcId) {
    if (!gameState.data.npcs) gameState.data.npcs = {};
    if (!gameState.data.npcs[npcId]) {
      gameState.data.npcs[npcId] = { friendship: 0, lastTalkDay: 0, lastGiftDay: 0, flags: [] };
    }
    return gameState.data.npcs[npcId];
  }

  function getLevelInfo(npcId) {
    const prof = NPC_PROFILES[npcId];
    const rec = ensureNpc(npcId);
    const pts = rec.friendship || 0;
    const th = prof?.levelThresholds || [0, 30, 80, 150];
    let level = 0;
    for (let i = th.length - 1; i >= 0; i--) {
      if (pts >= th[i]) {
        level = i;
        break;
      }
    }
    const nextThreshold = level + 1 < th.length ? th[level + 1] : null;
    const curBase = th[level] || 0;
    const progressPct = nextThreshold
      ? Math.min(100, Math.round(((pts - curBase) / Math.max(1, nextThreshold - curBase)) * 100))
      : 100;

    return {
      npcId,
      profile: prof,
      friendship: pts,
      level,
      maxLevel: th.length - 1,
      nextThreshold,
      progressPct,
      perkText: prof?.perkByLevel?.[level] || '',
    };
  }

  function addFriendship(npcId, delta, reason = '') {
    if (!NPC_PROFILES[npcId] || delta <= 0) return null;
    const before = getLevelInfo(npcId);
    const rec = ensureNpc(npcId);
    rec.friendship = (rec.friendship || 0) + delta;
    const after = getLevelInfo(npcId);

    gameState.scheduleSave();
    eventBus.emit('state:changed', gameState.data);

    if (after.level > before.level) {
      eventBus.emit('npc:friendshipLevelUp', {
        npcId,
        nameZh: after.profile.nameZh,
        level: after.level,
        perkText: after.perkText,
      });
      eventBus.emit('ui:toast', {
        text: `❤️ 与「${after.profile.nameZh}」的羁绊升至 Lv.${after.level}！${after.perkText}`,
        portrait: after.profile.portrait,
        mood: 'happy',
      });
    } else if (reason === 'talk') {
      eventBus.emit('npc:talked', { npcId, delta });
    }
    return after;
  }

  function recordDailyTalk(npcId) {
    const rec = ensureNpc(npcId);
    const today = gameState.data.day || 1;
    if (rec.lastTalkDay === today) return false;
    rec.lastTalkDay = today;
    addFriendship(npcId, 5, 'talk');
    return true;
  }

  // Perks consumed cleanly by shop & request systems
  function getMarketSellBonus() {
    const lv = getLevelInfo('npc_market').level;
    return 1 + lv * 0.05; // +0%, +5%, +10%, +15%
  }

  function getArtisanBaitDiscount() {
    const lv = getLevelInfo('npc_artisan').level;
    return lv === 0 ? 1.0 : lv === 1 ? 0.90 : lv === 2 ? 0.85 : 0.80;
  }

  function getRequestCoinBonus() {
    const lv = getLevelInfo('npc_lighthouse').level;
    return lv >= 3 ? 1.25 : lv >= 2 ? 1.15 : 1.0;
  }

  function getAllSummaries() {
    return ['npc_market', 'npc_artisan', 'npc_lighthouse'].map((id) => getLevelInfo(id));
  }

  return {
    getLevelInfo,
    addFriendship,
    recordDailyTalk,
    getMarketSellBonus,
    getArtisanBaitDiscount,
    getRequestCoinBonus,
    getAllSummaries,
  };
}
