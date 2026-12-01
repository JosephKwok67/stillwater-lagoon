import { SINK_BUDGET_CONFIG } from '../config/expansionConfig.js';
import { BUILDINGS_CATALOG } from '../../data/economyCatalog.js';

/**
 * Two "Prepaid Wage-Jar" Island Stewards (`src/economy/core/stewardsEngine.js`):
 *   - `farmCraft` (田园工坊总管 · 30 coins/day): auto-harvests/waters garden + deposits crops + schedules profitable workshops
 *   - `maritime`  (海务大副 · 35 coins/day): auto-clears profitable arrived voyages + auto-delivers matching shipping contracts
 *
 * ZERO-BANKRUPTCY IRONCLAD RULE:
 *   Daily wages are drawn EXCLUSIVELY from `steward.wageJarCoins`!
 *   If `wageJarCoins < dailyWage`, the steward gently pauses (`paused_no_wage`) and NEVER touches `gameState.data.coins`!
 */

export function ensureStewardsState(econ) {
  if (!econ.stewards || typeof econ.stewards !== 'object') {
    econ.stewards = {};
  }
  for (const id of ['farmCraft', 'maritime']) {
    const spec = SINK_BUDGET_CONFIG.stewardUnlockCosts[id];
    const cur = econ.stewards[id] || {};
    econ.stewards[id] = {
      unlocked: Boolean(cur.unlocked),
      enabled: Boolean(cur.enabled),
      wageJarCoins: Math.max(0, Math.floor(Number(cur.wageJarCoins) || 0)),
      dailyWage: spec.dailyWage,
      ...(id === 'farmCraft'
        ? {
            autoWaterHarvest: cur.autoWaterHarvest !== undefined ? Boolean(cur.autoWaterHarvest) : true,
            craftRules: Array.isArray(cur.craftRules) ? [...cur.craftRules] : [],
          }
        : {
            reserveSolGoods: cur.reserveSolGoods !== undefined ? Boolean(cur.reserveSolGoods) : true,
          }),
      lastWorkStatus: cur.lastWorkStatus || 'idle',
    };
  }
  return econ.stewards;
}

export function hireSteward({ econ, stewardId, gameState, getAvailableCash, pushGazette = null }) {
  const stw = ensureStewardsState(econ);
  const spec = SINK_BUDGET_CONFIG.stewardUnlockCosts[stewardId];
  const st = stw[stewardId];
  if (!spec || !st) return { ok: false, reason: '无效总管职位' };
  if (st.unlocked) return { ok: false, reason: `「${spec.nameZh}」已在岛上就职` };

  const avail = getAvailableCash ? getAvailableCash() : gameState.data.coins || 0;
  if (avail < spec.coins) {
    return { ok: false, reason: `可用贝币不足（聘请「${spec.nameZh}」需一次性安家费 ${spec.coins} 贝币）` };
  }

  gameState.data.coins -= spec.coins;
  if (econ.ledger?.today) {
    econ.ledger.today.upgradeSpent = (econ.ledger.today.upgradeSpent || 0) + spec.coins;
  }
  st.unlocked = true;
  st.enabled = false; // Player explicitly tops up wage jar & turns ON!
  st.lastWorkStatus = 'idle';
  pushGazette?.(
    `🎩 「${spec.nameZh}」已应聘登岛！往专属工钱罐存入贝币并开启开关即可每日自动打理（罐空自动歇业，绝不扣主钱包）。`,
    'unlock'
  );
  return { ok: true, stewardId, spec };
}

export function topUpStewardWageJar({ econ, stewardId, amount, gameState, getAvailableCash, pushGazette = null }) {
  const stw = ensureStewardsState(econ);
  const spec = SINK_BUDGET_CONFIG.stewardUnlockCosts[stewardId];
  const st = stw[stewardId];
  const amt = Math.floor(Number(amount) || 0);
  if (!spec || !st || !st.unlocked) return { ok: false, reason: '请先聘请该总管' };
  if (amt <= 0) return { ok: false, reason: '存入金额须大于 0' };

  const avail = getAvailableCash ? getAvailableCash() : gameState.data.coins || 0;
  if (avail < amt) {
    return { ok: false, reason: `可用贝币不足（无法存入 ${amt} 贝币）` };
  }
  gameState.data.coins -= amt;
  st.wageJarCoins += amt;
  pushGazette?.(`🏺 已向「${spec.nameZh}」工钱罐预存 ${amt} 贝币（当前余额 ${st.wageJarCoins} 贝币）。`, 'info');
  return { ok: true, wageJarCoins: st.wageJarCoins };
}

export function withdrawStewardWageJar({ econ, stewardId, amount = null, gameState }) {
  const stw = ensureStewardsState(econ);
  const st = stw[stewardId];
  if (!st || !st.unlocked) return { ok: false, reason: '无效总管工钱罐' };
  const take = amount === null ? st.wageJarCoins : Math.min(st.wageJarCoins, Math.max(0, Math.floor(Number(amount) || 0)));
  if (take <= 0) return { ok: false, reason: '工钱罐内暂无可取回贝币' };
  st.wageJarCoins -= take;
  gameState.data.coins += take;
  return { ok: true, withdrawn: take, wageJarCoins: st.wageJarCoins };
}

export function configureSteward({ econ, stewardId, patch = {} }) {
  const stw = ensureStewardsState(econ);
  const st = stw[stewardId];
  if (!st || !st.unlocked) return { ok: false, reason: '请先聘请该总管' };
  if (patch.enabled !== undefined) st.enabled = Boolean(patch.enabled);
  if (stewardId === 'farmCraft') {
    if (patch.autoWaterHarvest !== undefined) st.autoWaterHarvest = Boolean(patch.autoWaterHarvest);
    if (Array.isArray(patch.craftRules)) st.craftRules = [...patch.craftRules];
  } else if (stewardId === 'maritime') {
    if (patch.reserveSolGoods !== undefined) st.reserveSolGoods = Boolean(patch.reserveSolGoods);
  }
  if (!st.enabled) st.lastWorkStatus = 'idle';
  return { ok: true, steward: st };
}

/**
 * Morning Steward Execution Hook (runs right after morning quotes open!).
 * Strictly pays wages ONLY from `wageJarCoins`; pauses cleanly when `wageJarCoins < dailyWage`!
 */
export function runMorningStewards({
  econ,
  day,
  farmSystem,
  depositCropFromBackpack,
  scheduleProductionBatch,
  trySellArrivedVoyage,
  deliverContractFromWarehouse,
  pushGazette = null,
}) {
  const stw = ensureStewardsState(econ);
  const summary = { farmCraft: 'idle', maritime: 'idle' };

  // 1. Farm & Craft Steward (`farmCraft`)
  const fc = stw.farmCraft;
  if (fc.unlocked && fc.enabled) {
    if (fc.wageJarCoins < fc.dailyWage) {
      fc.lastWorkStatus = 'paused_no_wage';
      summary.farmCraft = 'paused_no_wage';
      pushGazette?.(
        `🏺 「田园工坊总管」工钱罐余 ${fc.wageJarCoins} 贝币（不足日薪 ${fc.dailyWage}），今日自动歇业（未扣主钱包）。`,
        'info'
      );
    } else {
      fc.wageJarCoins -= fc.dailyWage;
      fc.lastWorkStatus = 'worked';
      summary.farmCraft = 'worked';

      let actions = [];
      if (fc.autoWaterHarvest && farmSystem) {
        const hRes = farmSystem.harvestAllRipe?.();
        if (hRes?.ok && hRes.plotCount > 0) {
          actions.push(`收获 ${hRes.plotCount} 格菜地`);
          for (const cropId of ['wheat', 'radish', 'tomato', 'moonberry']) {
            depositCropFromBackpack?.(cropId, 8);
          }
        }
        const wRes = farmSystem.waterAllPlots?.();
        if (wRes?.ok && wRes.count > 0) {
          actions.push(`浇水 ${wRes.count} 格`);
        }
      }
      // Schedule profitable batches ONLY for buildings explicitly opted into `craftRules`
      // (never silently spend main-wallet processing fees when `craftRules` is empty!)
      const targetBuildings = Array.isArray(fc.craftRules) ? fc.craftRules : [];
      let scheduled = 0;
      for (const bldId of targetBuildings) {
        const res = scheduleProductionBatch?.(bldId, { allowLoss: false });
        if (res?.ok) scheduled++;
      }
      if (scheduled > 0) actions.push(`盈利排产 ${scheduled} 座工坊`);

      pushGazette?.(
        `🎩 田园工坊总管已自工钱罐支薪 ${fc.dailyWage}（余 ${fc.wageJarCoins}）：${actions.length ? actions.join('、') : '例行巡检田园与工坊平稳'}。`,
        'morning'
      );
    }
  } else {
    fc.lastWorkStatus = 'idle';
  }

  // 2. Maritime First Mate (`maritime`)
  const mm = stw.maritime;
  if (mm.unlocked && mm.enabled) {
    if (mm.wageJarCoins < mm.dailyWage) {
      mm.lastWorkStatus = 'paused_no_wage';
      summary.maritime = 'paused_no_wage';
      pushGazette?.(
        `🏺 「海务大副」工钱罐余 ${mm.wageJarCoins} 贝币（不足日薪 ${mm.dailyWage}），今日自动歇业（未扣主钱包）。`,
        'info'
      );
    } else {
      mm.wageJarCoins -= mm.dailyWage;
      mm.lastWorkStatus = 'worked';
      summary.maritime = 'worked';

      let actions = [];
      let cleared = 0;
      for (const ship of econ.fleet?.ships || []) {
        if (ship.lastArrivedVoyage && !ship.lastArrivedVoyage.settled) {
          const sRes = trySellArrivedVoyage?.(ship.slot, { enforceProfitGuard: true });
          if (sRes?.ok) cleared++;
        }
      }
      if (cleared > 0) actions.push(`清关结案 ${cleared} 船盈利货单`);

      let delivered = 0;
      const activeContracts = [...(econ.tavern?.contracts?.active || [])];
      for (const c of activeContracts) {
        const dRes = deliverContractFromWarehouse?.(c.id);
        if (dRes?.ok) delivered++;
      }
      if (delivered > 0) actions.push(`代交 ${delivered} 笔海运长约存货`);

      pushGazette?.(
        `⚓ 海务大副已自工钱罐支薪 ${mm.dailyWage}（余 ${mm.wageJarCoins}）：${actions.length ? actions.join('、') : '港口护航与库位巡检正常'}。`,
        'morning'
      );
    }
  } else {
    mm.lastWorkStatus = 'idle';
  }

  return summary;
}
