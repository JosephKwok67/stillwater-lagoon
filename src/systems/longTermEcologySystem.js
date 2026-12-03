/**
 * v2.7.0 Long-Term Cozy Ecology & Island Monument Progression (`src/systems/longTermEcologySystem.js`).
 * Persists directly inside the existing `Schema v9` `economy.longTermProgression` slice:
 *   - `coralReefStage` (0..3): Spend `echoPoints` to grow a real 3D living underwater coral garden in South Bay!
 *   - `activeBlessing` ({ id, startDay, endDay } | null): Spend `echoPoints` for gentle 3-day island blessings
 *   - `pedestalSeasons` ({ [siteId]: skinId }): Spend 1 `decorationBadges` to dress any built plaza monument in seasonal glow
 */

export const CORAL_REEF_STAGES = [
  {
    stage: 1,
    costEcho: 80,
    titleZh: '浅湾珊瑚初生',
    icon: '🪸',
    summaryZh: '南湾清澈水底绽放手绘粉珊瑚与柔紫海葵丛，浅水鱼群更爱绕礁嬉戏。',
    perkZh: '实景生成 18 簇南湾水底活体珊瑚 · 手钓咬钩微提速 +8%',
  },
  {
    stage: 2,
    costEcho: 150,
    titleZh: '琉璃鹿角礁群',
    icon: '🐚',
    summaryZh: '浅湾至礁区延展松石蓝鹿角珊瑚与金星海床，清晨潮汐自生生态回响！',
    perkZh: '实景扩展至 42 簇珊瑚海星礁床 · 每日清晨自动回馈 +4 放生回响 & 王冠率 +6%',
  },
  {
    stage: 3,
    costEcho: 260,
    titleZh: '星夜荧光珊瑚圣殿',
    icon: '🌌',
    summaryZh: '黄昏与星夜时分，南湾整片水底珊瑚圣殿泛起吉卜力淡青星光微晕，成为静水永恒奇观！',
    perkZh: '实景满盈 72 簇星夜微光珊瑚圣殿 · 王冠大物概率永久 +12% & 每日清晨 +8 回响',
  },
];

export const SEA_BLESSINGS = [
  {
    id: 'blessing_calm_tides',
    nameZh: '顺风清潮祝福',
    icon: '🌬️',
    iconUrl: './assets/icons/achievements/blessing_calm_tides.png',
    costEcho: 45,
    durationDays: 3,
    descZh: '3 日内潮汐清澈顺风：手钓咬钩更轻快（+15%），晨昏海景通透舒心。',
  },
  {
    id: 'blessing_golden_crown',
    nameZh: '王冠大物眷顾',
    icon: '👑',
    iconUrl: './assets/icons/achievements/blessing_golden_crown.png',
    costEcho: 60,
    durationDays: 3,
    descZh: '3 日内手钓稀有大物与「王冠」体型概率额外 +18%，冲刺全图鉴纪录最佳时机！',
  },
  {
    id: 'blessing_abundant_harvest',
    nameZh: '海风丰饶祝福',
    icon: '🌿',
    iconUrl: './assets/icons/achievements/blessing_abundant_harvest.png',
    costEcho: 50,
    durationDays: 3,
    descZh: '3 日内温柔放生与渔船生态护渔均额外获赠 +6 放生回响，生态生生不息！',
  },
];

export const SEA_BLESSINGS_BY_ID = Object.fromEntries(SEA_BLESSINGS.map((b) => [b.id, b]));

export const PEDESTAL_SEASON_SKINS = [
  { id: 'spring_sakura', nameZh: '春樱花蔓', icon: '🌸', tintHex: 0xffd5e3, glowHex: 0xffa6c4 },
  { id: 'summer_lantern', nameZh: '夏夜萤灯', icon: '🏮', tintHex: 0xffe8b0, glowHex: 0xffc352 },
  { id: 'autumn_maple', nameZh: '秋枫金穗', icon: '🍁', tintHex: 0xffd1a8, glowHex: 0xeb8c46 },
  { id: 'winter_frost', nameZh: '冬雪暖绒', icon: '❄️', tintHex: 0xdff2ff, glowHex: 0x8ad2ff },
];

export const PEDESTAL_SKINS_BY_ID = Object.fromEntries(PEDESTAL_SEASON_SKINS.map((s) => [s.id, s]));

export function ensureLongTermState(gameState) {
  const econ = gameState?.data?.economy;
  if (!econ) return null;
  if (!econ.longTermProgression || typeof econ.longTermProgression !== 'object') {
    econ.longTermProgression = {
      coralReefStage: 0,
      activeBlessing: null,
      pedestalSeasons: {},
      totalBadgesEarned: econ.decorationBadges || 0,
    };
  }
  const lp = econ.longTermProgression;
  lp.coralReefStage = Math.max(0, Math.min(3, Number(lp.coralReefStage) || 0));
  if (!lp.pedestalSeasons || typeof lp.pedestalSeasons !== 'object') lp.pedestalSeasons = {};
  return lp;
}

export function createLongTermEcologySystem({ gameState, eventBus }) {
  function getState() {
    return ensureLongTermState(gameState);
  }

  function getCoralStage() {
    return getState()?.coralReefStage || 0;
  }

  function getActiveBlessing(day = gameState.data.day || 1) {
    const lp = getState();
    const ab = lp?.activeBlessing;
    if (!ab || day > (ab.endDay || 0)) return null;
    const spec = SEA_BLESSINGS_BY_ID[ab.id];
    if (!spec) return null;
    return { ...spec, ...ab, daysLeft: Math.max(0, ab.endDay - day + 1) };
  }

  function cultivateCoralReef() {
    const lp = getState();
    if (!lp) return { ok: false, reason: '存档状态未就绪' };
    if (lp.coralReefStage >= 3) return { ok: false, reason: '星夜荧光珊瑚圣殿已培育至最高阶段！' };

    const nextSpec = CORAL_REEF_STAGES[lp.coralReefStage];
    const haveEcho = Number(gameState.data.echoPoints) || 0;
    if (haveEcho < nextSpec.costEcho) {
      return {
        ok: false,
        reason: `放生回响灵气不足（培育「${nextSpec.titleZh}」需 ${nextSpec.costEcho}，当前 ${haveEcho}）`,
      };
    }

    gameState.data.echoPoints = haveEcho - nextSpec.costEcho;
    lp.coralReefStage = nextSpec.stage;
    eventBus?.emit('ecology:coralChanged', { stage: lp.coralReefStage, spec: nextSpec });
    eventBus?.emit('state:changed', gameState.data);
    gameState.saveNow?.();
    return { ok: true, stage: lp.coralReefStage, spec: nextSpec };
  }

  function activateSeaBlessing(blessingId) {
    const lp = getState();
    const spec = SEA_BLESSINGS_BY_ID[blessingId];
    if (!lp || !spec) return { ok: false, reason: '无效海域祝福类型' };
    const day = gameState.data.day || 1;
    const cur = getActiveBlessing(day);
    if (cur && cur.id === blessingId && cur.daysLeft >= 3) {
      return { ok: false, reason: `「${spec.nameZh}」刚刚祈福生效，无需重复消耗` };
    }
    const haveEcho = Number(gameState.data.echoPoints) || 0;
    if (haveEcho < spec.costEcho) {
      return { ok: false, reason: `放生回响不足（祈福「${spec.nameZh}」需 ${spec.costEcho}，当前 ${haveEcho}）` };
    }

    gameState.data.echoPoints = haveEcho - spec.costEcho;
    lp.activeBlessing = {
      id: spec.id,
      startDay: day,
      endDay: day + spec.durationDays - 1,
    };
    eventBus?.emit('ecology:blessingChanged', { blessing: getActiveBlessing(day) });
    eventBus?.emit('state:changed', gameState.data);
    gameState.saveNow?.();
    return { ok: true, blessing: getActiveBlessing(day) };
  }

  function applyPedestalSeasonSkin(siteId, skinId) {
    const lp = getState();
    const skin = PEDESTAL_SKINS_BY_ID[skinId];
    if (!lp || !skin) return { ok: false, reason: '无效四季风情涂装' };
    if (!gameState.data.plazaDecor?.[siteId]) {
      return { ok: false, reason: '请先使用 1 枚装饰章建成该公共美化基座，再为其换装四季主题！' };
    }
    const alreadyHadSkin = Boolean(lp.pedestalSeasons[siteId]);
    if (lp.pedestalSeasons[siteId] === skinId) {
      return { ok: false, reason: `该基座当前已采用「${skin.nameZh}」主题` };
    }
    // First seasonal theme unlock on a pedestal costs 1 decorationBadge; switching afterward is free!
    if (!alreadyHadSkin) {
      const badges = Number(gameState.data.economy?.decorationBadges) || 0;
      if (badges < 1) {
        return { ok: false, reason: '街区装饰章不足（首次为已建基座开启四季换装需 1 枚装饰章）' };
      }
      gameState.data.economy.decorationBadges = badges - 1;
    }

    lp.pedestalSeasons[siteId] = skinId;
    eventBus?.emit('ecology:pedestalSkinChanged', { siteId, skinId, skin });
    eventBus?.emit('economy:changed', gameState.data.economy);
    eventBus?.emit('state:changed', gameState.data);
    gameState.saveNow?.();
    return { ok: true, siteId, skin, costBadge: alreadyHadSkin ? 0 : 1 };
  }

  function getCrownChanceBonus(day = gameState.data.day || 1) {
    const stage = getCoralStage();
    const coralBonus = stage >= 3 ? 0.12 : stage >= 2 ? 0.06 : 0;
    const ab = getActiveBlessing(day);
    const blessBonus = ab?.id === 'blessing_golden_crown' ? 0.18 : 0;
    return coralBonus + blessBonus;
  }

  function getBiteSpeedBonus(day = gameState.data.day || 1) {
    const stage = getCoralStage();
    const coralBonus = stage >= 1 ? 0.08 : 0;
    const ab = getActiveBlessing(day);
    const blessBonus = ab?.id === 'blessing_calm_tides' ? 0.15 : 0;
    return coralBonus + blessBonus;
  }

  function getExtraEchoBonus(day = gameState.data.day || 1) {
    const ab = getActiveBlessing(day);
    return ab?.id === 'blessing_abundant_harvest' ? 6 : 0;
  }

  // Morning reef passive echo trickle (Stage 2: +4 echo, Stage 3: +8 echo) + expire old blessings cleanly
  if (eventBus) {
    eventBus.on('day:started', ({ day } = {}) => {
      const lp = getState();
      if (!lp) return;
      const d = Number(day) || gameState.data.day || 1;
      if (lp.activeBlessing && d > (lp.activeBlessing.endDay || 0)) {
        lp.activeBlessing = null;
      }
      if (lp.coralReefStage >= 2 && lp.lastCoralEchoDay !== d) {
        lp.lastCoralEchoDay = d;
        const trickle = lp.coralReefStage >= 3 ? 8 : 4;
        gameState.data.echoPoints = Math.max(0, (gameState.data.echoPoints || 0) + trickle);
      }
    });
  }

  return {
    getState,
    getCoralStage,
    getActiveBlessing,
    cultivateCoralReef,
    activateSeaBlessing,
    applyPedestalSeasonSkin,
    getCrownChanceBonus,
    getBiteSpeedBonus,
    getExtraEchoBonus,
    CORAL_REEF_STAGES,
    SEA_BLESSINGS,
    PEDESTAL_SEASON_SKINS,
  };
}
