/**
 * v3.1 Animation & Contact QA Deterministic Metrics Engine (Astra Chapter 4.5).
 * Pure ES module — runs identically inside Node.js unit tests and live `animation-qa.html`.
 */

export const QA_THRESHOLDS = {
  maxHorizSlideM: 0.020,          // <= 2.0 cm horizontal foot drift during planted support
  maxVertGapM: 0.015,             // <= 1.5 cm vertical gap or sink during planted support
  maxRootYawDegPer60Hz: 8.0,      // <= 8 deg per 1/60s frame for regular turning
  maxClipPenetrationM: 0.010,     // > 1.0 cm visible proxy clipping for >= 2 consecutive frames = FAIL
  maxClipConsecutiveFrames: 2,
  maxHeadOffsetJumpM: 0.080,      // > 8.0 cm head detachment jump = FAIL
};

function wrapAngleDeg(delta) {
  let d = delta;
  while (d > 180) d -= 360;
  while (d < -180) d += 360;
  return d;
}

function isFiniteVec3(v) {
  return Array.isArray(v) && v.length === 3 && v.every((n) => Number.isFinite(n));
}

/**
 * Evaluates a sequence of fixed-step (1/60s) local-space contact & skeleton samples.
 * Each sample:
 *  {
 *    frame: number,
 *    timeSec: number,
 *    plantedL: boolean,
 *    plantedR: boolean,
 *    footL: [x, y, z],       // expressed in contact surface's local frame!
 *    footR: [x, y, z],       // expressed in contact surface's local frame!
 *    surfaceY: number,       // expected contact surface Y in same frame (usually 0)
 *    headOffsetY: number,    // head offset relative to neck/torso rest anchor
 *    rootYawDeg: number,
 *    proxyPenetrationM?: number,
 *    hasNaN?: boolean,
 *  }
 */
export function evaluateContactSamples(
  samples,
  {
    thresholds = QA_THRESHOLDS,
    bodyLengthM = 1.25,
    isSmallAnimal = false,
    strictMode = true,
    requestedAction = 'Idle',
    playingClipName = 'Idle',
    isFallback = false,
    missingSockets = [],
  } = {}
) {
  const th = { ...QA_THRESHOLDS, ...thresholds };
  const slideLimitM = isSmallAnimal ? Math.min(th.maxHorizSlideM, bodyLengthM * 0.03) : th.maxHorizSlideM;
  const vertLimitM = isSmallAnimal ? Math.min(th.maxVertGapM, bodyLengthM * 0.03) : th.maxVertGapM;

  const failures = [];
  let maxHorizSlideM = 0;
  let worstSlideFrame = -1;
  let worstSlideSide = null;
  let maxVertGapM = 0;
  let worstVertFrame = -1;
  let maxRootYawJumpDeg = 0;
  let worstYawFrame = -1;
  let maxHeadJumpM = 0;
  let worstHeadFrame = -1;
  let maxClipPenetrationM = 0;
  let consecutiveClipCount = 0;
  let maxConsecutiveClipFrames = 0;
  let worstClipFrame = -1;
  let nanFrames = 0;

  // Strict-mode clip / fallback / missing socket checks
  if (strictMode && (isFallback || !playingClipName)) {
    failures.push({
      code: 'MISSING_REQUIRED_CLIP',
      severity: 'BLOCKER',
      frame: 0,
      measured: playingClipName || 'NONE',
      limit: requestedAction,
      detail: `严格模式阻断：请求动作「${requestedAction}」未能精确匹配，实播「${playingClipName || '无'}」`,
    });
  }
  if (strictMode && Array.isArray(missingSockets) && missingSockets.length > 0) {
    failures.push({
      code: 'MISSING_REQUIRED_SOCKETS',
      severity: 'BLOCKER',
      frame: 0,
      measured: missingSockets.join(', '),
      limit: '0 missing',
      detail: `缺失必需挂点 Socket：${missingSockets.join(', ')}`,
    });
  }

  let anchorL = null;
  let anchorR = null;
  let prevYaw = null;
  let restHeadY = null;

  for (let i = 0; i < (samples?.length || 0); i++) {
    const s = samples[i];
    const frame = Number.isFinite(s.frame) ? s.frame : i;
    const surfY = Number.isFinite(s.surfaceY) ? s.surfaceY : 0;

    if (
      s.hasNaN ||
      !isFiniteVec3(s.footL) ||
      !isFiniteVec3(s.footR) ||
      !Number.isFinite(s.rootYawDeg) ||
      !Number.isFinite(s.headOffsetY)
    ) {
      nanFrames += 1;
      continue;
    }

    // Left planted foot support window
    if (s.plantedL) {
      if (!anchorL) anchorL = [...s.footL];
      const slide = Math.hypot(s.footL[0] - anchorL[0], s.footL[2] - anchorL[2]);
      if (slide > maxHorizSlideM) {
        maxHorizSlideM = slide;
        worstSlideFrame = frame;
        worstSlideSide = 'L';
      }
      const vGap = Math.abs(s.footL[1] - surfY);
      if (vGap > maxVertGapM) {
        maxVertGapM = vGap;
        worstVertFrame = frame;
      }
    } else {
      anchorL = null;
    }

    // Right planted foot support window
    if (s.plantedR) {
      if (!anchorR) anchorR = [...s.footR];
      const slide = Math.hypot(s.footR[0] - anchorR[0], s.footR[2] - anchorR[2]);
      if (slide > maxHorizSlideM) {
        maxHorizSlideM = slide;
        worstSlideFrame = frame;
        worstSlideSide = 'R';
      }
      const vGap = Math.abs(s.footR[1] - surfY);
      if (vGap > maxVertGapM) {
        maxVertGapM = vGap;
        worstVertFrame = frame;
      }
    } else {
      anchorR = null;
    }

    // Root yaw jump per 60Hz tick
    if (prevYaw !== null) {
      const dyaw = Math.abs(wrapAngleDeg(s.rootYawDeg - prevYaw));
      if (dyaw > maxRootYawJumpDeg) {
        maxRootYawJumpDeg = dyaw;
        worstYawFrame = frame;
      }
    }
    prevYaw = s.rootYawDeg;

    // Head bone detachment sanity
    if (restHeadY === null) restHeadY = s.headOffsetY;
    const headDrift = Math.abs(s.headOffsetY - restHeadY);
    if (headDrift > maxHeadJumpM) {
      maxHeadJumpM = headDrift;
      worstHeadFrame = frame;
    }

    // Proxy penetration check (> 1.0 cm for >= 2 consecutive frames)
    const pen = Math.max(0, Number(s.proxyPenetrationM) || 0);
    if (pen > maxClipPenetrationM) maxClipPenetrationM = pen;
    if (pen > th.maxClipPenetrationM) {
      consecutiveClipCount += 1;
      if (consecutiveClipCount > maxConsecutiveClipFrames) {
        maxConsecutiveClipFrames = consecutiveClipCount;
        worstClipFrame = frame;
      }
    } else {
      consecutiveClipCount = 0;
    }
  }

  if (nanFrames > 0) {
    failures.push({
      code: 'NON_FINITE_BONE_TRANSFORM',
      severity: 'BLOCKER',
      frame: 0,
      measured: `${nanFrames} frames`,
      limit: '0 frames',
      detail: `检测到 ${nanFrames} 帧非有限骨骼/接触坐标 (NaN/Infinity)`,
    });
  }
  if (maxHorizSlideM > slideLimitM) {
    failures.push({
      code: 'FOOT_SLIDE_EXCEEDED',
      severity: 'BLOCKER',
      frame: worstSlideFrame,
      measured: `${(maxHorizSlideM * 100).toFixed(2)} cm`,
      limit: `<= ${(slideLimitM * 100).toFixed(2)} cm`,
      detail: `支撑脚(${worstSlideSide})水平滑步 ${(maxHorizSlideM * 100).toFixed(2)} cm 超出阈值 (帧 #${worstSlideFrame})`,
    });
  }
  if (maxVertGapM > vertLimitM) {
    failures.push({
      code: 'FOOT_VERTICAL_GAP_EXCEEDED',
      severity: 'BLOCKER',
      frame: worstVertFrame,
      measured: `${(maxVertGapM * 100).toFixed(2)} cm`,
      limit: `<= ${(vertLimitM * 100).toFixed(2)} cm`,
      detail: `支撑脚垂直接触误差 ${(maxVertGapM * 100).toFixed(2)} cm 超出阈值 (帧 #${worstVertFrame})`,
    });
  }
  if (maxRootYawJumpDeg > th.maxRootYawDegPer60Hz) {
    failures.push({
      code: 'ROOT_YAW_JUMP_EXCEEDED',
      severity: 'BLOCKER',
      frame: worstYawFrame,
      measured: `${maxRootYawJumpDeg.toFixed(2)}°`,
      limit: `<= ${th.maxRootYawDegPer60Hz}°`,
      detail: `单帧根朝向跳变 ${maxRootYawJumpDeg.toFixed(2)}° 超出阈值 (帧 #${worstYawFrame})`,
    });
  }
  if (maxHeadJumpM > th.maxHeadOffsetJumpM) {
    failures.push({
      code: 'HEAD_DETACHED',
      severity: 'BLOCKER',
      frame: worstHeadFrame,
      measured: `${(maxHeadJumpM * 100).toFixed(2)} cm`,
      limit: `<= ${(th.maxHeadOffsetJumpM * 100).toFixed(2)} cm`,
      detail: `头部骨骼相对颈部异常脱离 ${(maxHeadJumpM * 100).toFixed(2)} cm (帧 #${worstHeadFrame})`,
    });
  }
  if (maxConsecutiveClipFrames >= th.maxClipConsecutiveFrames) {
    failures.push({
      code: 'PROXY_CLIPPING_EXCEEDED',
      severity: 'BLOCKER',
      frame: worstClipFrame,
      measured: `${(maxClipPenetrationM * 100).toFixed(2)} cm × ${maxConsecutiveClipFrames}f`,
      limit: `<= ${(th.maxClipPenetrationM * 100).toFixed(2)} cm`,
      detail: `简化碰撞代理穿模 ${(maxClipPenetrationM * 100).toFixed(2)} cm 连续 ${maxConsecutiveClipFrames} 帧 (帧 #${worstClipFrame})`,
    });
  }

  return {
    pass: failures.length === 0,
    sampleCount: samples?.length || 0,
    strictMode,
    requestedAction,
    playingClipName,
    isFallback,
    summary: {
      maxHorizontalSlideCm: Number((maxHorizSlideM * 100).toFixed(2)),
      maxVerticalGapCm: Number((maxVertGapM * 100).toFixed(2)),
      maxRootYawJumpDeg: Number(maxRootYawJumpDeg.toFixed(2)),
      maxHeadJumpCm: Number((maxHeadJumpM * 100).toFixed(2)),
      maxClipPenetrationCm: Number((maxClipPenetrationM * 100).toFixed(2)),
      maxConsecutiveClipFrames,
      nanFrames,
    },
    limits: {
      maxHorizontalSlideCm: Number((slideLimitM * 100).toFixed(2)),
      maxVerticalGapCm: Number((vertLimitM * 100).toFixed(2)),
      maxRootYawJumpDeg: th.maxRootYawDegPer60Hz,
      maxHeadJumpCm: Number((th.maxHeadOffsetJumpM * 100).toFixed(2)),
      maxClipPenetrationCm: Number((th.maxClipPenetrationM * 100).toFixed(2)),
    },
    failures,
  };
}

/**
 * Generates deterministic 60Hz synthetic test sweeps for the 3 mandatory Chapter 4.5 fault probes
 * (and a clean passing baseline) so both Node unit tests and live studio UI verify real failure detection!
 */
export function runSyntheticFaultProbe(faultId) {
  const frames = 90;
  const samples = [];
  for (let f = 0; f < frames; f++) {
    const t = f / 60;
    const plantedL = f % 30 < 15;
    const plantedR = !plantedL;
    let footL = [-0.11, 0.002, 0.0];
    let footR = [0.11, 0.002, 0.0];
    let headOffsetY = 0.0;
    let proxyPenetrationM = 0.0;

    if (faultId === 'fault_foot_slide_5cm' && plantedL) {
      const localPhase = (f % 30) / 14;
      footL = [-0.11, 0.003, localPhase * 0.05]; // Exact 5.0 cm slide!
    }
    if (faultId === 'fault_detached_head' && f >= 20) {
      headOffsetY = 0.22; // Exact +22 cm head bone detachment!
    }
    if (faultId === 'fault_proxy_clip' && f >= 30 && f <= 34) {
      proxyPenetrationM = 0.025; // 2.5 cm clipping for 5 consecutive frames!
    }

    samples.push({
      frame: f,
      timeSec: Number(t.toFixed(4)),
      plantedL,
      plantedR,
      footL,
      footR,
      surfaceY: 0,
      headOffsetY,
      rootYawDeg: 0,
      proxyPenetrationM,
    });
  }

  if (faultId === 'fault_missing_clip') {
    return evaluateContactSamples(samples, {
      strictMode: true,
      requestedAction: 'Count_Abacus',
      playingClipName: 'Idle',
      isFallback: true,
      missingSockets: ['Socket_Abacus_L'],
    });
  }

  return evaluateContactSamples(samples, {
    strictMode: true,
    requestedAction: faultId === 'fault_foot_slide_5cm' ? 'Walk' : 'Idle',
    playingClipName: faultId === 'fault_foot_slide_5cm' ? 'Walk' : 'Idle',
    isFallback: false,
    missingSockets: [],
  });
}
