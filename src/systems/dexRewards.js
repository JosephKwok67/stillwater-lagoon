import { DEX_MILESTONES } from '../data/milestones.js';

/**
 * Fish Compendium Milestones & Collector Rewards (`src/systems/dexRewards.js`).
 * Rewards players at 3 / 8 / 14 / 20 / 25 unlocked aquatic species with coins,
 * specialty bait packs, and collector titles!
 */
export function createDexRewardsSystem({ gameState, eventBus }) {
  function getUnlockedCount() {
    return Object.keys(gameState.data.fishDex || {}).length;
  }

  function getMilestoneStatuses() {
    const count = getUnlockedCount();
    const claimed = new Set(gameState.data.dexRewardsClaimed || []);
    return DEX_MILESTONES.map((m) => ({
      ...m,
      current: count,
      unlocked: count >= m.target,
      claimed: claimed.has(m.id),
      claimable: count >= m.target && !claimed.has(m.id),
    }));
  }

  function getClaimableCount() {
    return getMilestoneStatuses().filter((m) => m.claimable).length;
  }

  function claimMilestone(milestoneId) {
    const status = getMilestoneStatuses().find((m) => m.id === milestoneId);
    if (!status || !status.claimable) return { ok: false };

    if (!Array.isArray(gameState.data.dexRewardsClaimed)) {
      gameState.data.dexRewardsClaimed = [];
    }
    gameState.data.dexRewardsClaimed.push(status.id);
    gameState.addCoins(status.rewardCoins);
    if (status.rewardBait) {
      const bc = gameState.data.equipment.baitCounts;
      bc[status.rewardBait.id] = (bc[status.rewardBait.id] || 0) + status.rewardBait.qty;
    }
    gameState.saveNow();

    eventBus.emit('dex:milestone', status);
    eventBus.emit('fish:sold', { count: 1, totalEarned: status.rewardCoins });
    eventBus.emit('ui:toast', {
      text: `🏆 图鉴里程碑「${status.title}」达成！获得 +${status.rewardCoins} 贝币、${status.rewardBait.nameZh}×${status.rewardBait.qty} 与称号「${status.badge}」！`,
      portrait: 'player',
      mood: 'happy',
    });
    return { ok: true, milestone: status };
  }

  // Gently notify when a brand new species crosses a milestone threshold!
  const onNewCatch = ({ isNewSpecies }) => {
    if (!isNewSpecies) return;
    const count = getUnlockedCount();
    const justHit = DEX_MILESTONES.find((m) => m.target === count);
    if (justHit && !(gameState.data.dexRewardsClaimed || []).includes(justHit.id)) {
      eventBus.emit('ui:toast', {
        text: `🎉 图鉴已收录 ${count} 种生物！打开右上角「鱼种图鉴」领取「${justHit.title}」奖励吧！`,
        portrait: 'dog',
        mood: 'excited',
      });
    }
  };
  eventBus.on('fish:caught', onNewCatch);
  eventBus.on('fish:released', onNewCatch);

  return {
    getUnlockedCount,
    getMilestoneStatuses,
    getClaimableCount,
    claimMilestone,
  };
}
