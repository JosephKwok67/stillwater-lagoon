import { RESTORATION_STAGES } from '../data/milestones.js';

/**
 * Lagoon Restoration System (`src/systems/lagoonRestoration.js`).
 * Turns Echo Points earned from gently releasing fish into visible world magic:
 *   Lv.1 (30 Echo)  -> Extra blooming lotus patch & friendlier shallow fish
 *   Lv.2 (70 Echo)  -> 64 glowing twilight & starlight fireflies drifting over meadow & cove!
 *   Lv.3 (130 Echo) -> +25% Big / Crown trophy fish odds & brighter caustics
 *   Lv.4 (220 Echo) -> Deep-sea sanctuary + Permanent Lagoon Guardian title!
 */
export function createLagoonRestorationSystem({ gameState, eventBus, adapters }) {
  function getCurrentLevel() {
    return gameState.data.lagoon?.restorationLevel || 0;
  }

  function getStageList() {
    const lv = getCurrentLevel();
    const echo = gameState.data.echoPoints || 0;
    return RESTORATION_STAGES.map((s) => ({
      ...s,
      unlocked: lv >= s.level,
      isNext: s.level === lv + 1,
      canUpgrade: s.level === lv + 1 && echo >= s.costEcho,
    }));
  }

  function upgradeNextStage() {
    const curLv = getCurrentLevel();
    const next = RESTORATION_STAGES.find((s) => s.level === curLv + 1);
    if (!next) return { ok: false, reason: '静水泻湖已达最高修复阶段！' };

    const echo = gameState.data.echoPoints || 0;
    if (echo < next.costEcho) {
      return {
        ok: false,
        reason: `放生回响灵气不足，还需要 ${next.costEcho - echo} 点（温柔放生钓到的鱼即可获得哦！）`,
      };
    }

    gameState.data.echoPoints = Math.max(0, echo - next.costEcho);
    if (!gameState.data.lagoon) gameState.data.lagoon = { restorationLevel: 0, spentEcho: 0 };
    gameState.data.lagoon.restorationLevel = next.level;
    gameState.data.lagoon.spentEcho = (gameState.data.lagoon.spentEcho || 0) + next.costEcho;
    gameState.saveNow();

    adapters.setRestorationStage?.(next.level);
    eventBus.emit('lagoon:stageUp', { level: next.level, stage: next });
    eventBus.emit('day:started', { day: gameState.data.day, fromSleep: true }); // plays gentle celebratory sunrise harp!
    eventBus.emit('state:changed', gameState.data);
    eventBus.emit('ui:toast', {
      text: `${next.icon} 静水泻湖晋升 Lv.${next.level}「${next.title}」！${next.worldEffectZh}`,
      portrait: 'npc_lighthouse',
      mood: 'happy',
    });
    return { ok: true, stage: next };
  }

  // Apply persisted restoration visuals cleanly on startup!
  adapters.setRestorationStage?.(getCurrentLevel());

  return {
    getCurrentLevel,
    getStageList,
    upgradeNextStage,
    hasUpgradeReady() {
      return getStageList().some((s) => s.canUpgrade);
    },
  };
}
