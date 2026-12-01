import * as THREE from 'three';
import { evaluateAchievements } from '../data/achievementsCatalog.js';

/**
 * Cozy 4K Single-Frame Supersampling Photo Mode & Watercolor Postcard Studio (v3.0.0)!
 * Keeps live gameplay at buttery 60fps while letting players frame the entire
 * lagoon + coastal village + Ghibli mountain skyline from elevated 4K viewpoints,
 * pick from 4 handcrafted storybook postcard frames with custom Island Name signature
 * and wax postal seal, and export genuine 3840×2160 (4K UHD) PNG postcards on demand.
 */

export const PHOTO_PRESETS = {
  current: {
    id: 'current',
    label: '当前实景视角',
    desc: '保留当前镜头构图，支持自由拖拽旋转与滚轮缩放',
  },
  panorama_4k: {
    id: 'panorama_4k',
    label: '4K 整岛全景',
    desc: '高空俯瞰整座 360m 静水主岛、7 大地标、金色麦浪、东港商船与外海三礁',
    target: { x: 4.0, y: 4.2, z: -56.0 },
    distance: 204.0,
    pitchDeg: 36.5,
    yawDeg: -2.0,
    fov: 42,
  },
  village_postcard: {
    id: 'village_postcard',
    label: '南湾渔村明信片',
    desc: '经典水岸低仰角：红顶小屋、12格菜地、木划艇与后方市集镇区同框',
    target: { x: 1.5, y: 4.0, z: -20.5 },
    distance: 36.5,
    pitchDeg: 13.5,
    yawDeg: -3.5,
    fov: 35,
  },
  lighthouse_cape: {
    id: 'lighthouse_cape',
    label: '东商港与商船',
    desc: '俯瞰东岸深水商港、海关货栈、烟熏工坊、造船坊与双桅贸易商船',
    target: { x: 64.0, y: 2.8, z: -53.0 },
    distance: 48.0,
    pitchDeg: 22.0,
    yawDeg: 18.0,
    fov: 38,
  },
  west_valley: {
    id: 'west_valley',
    label: '西部风车农谷',
    desc: '框入向阳旋转风车磨坊、四层金色风吹麦浪梯田与北部双峰森林步道',
    target: { x: -64.0, y: 5.5, z: -63.0 },
    distance: 44.0,
    pitchDeg: 21.0,
    yawDeg: -18.0,
    fov: 38,
  },
};

export const POSTCARD_FRAMES = {
  classic_parchment: {
    id: 'classic_parchment',
    label: '奶油明信片',
    desc: '经典手账奶油宽画框 + 底部旅途落款与朱红火漆邮戳',
  },
  seasonal_watercolor: {
    id: 'seasonal_watercolor',
    label: '四季邮票框',
    desc: '随当前四季变幻水彩镶边 + 右上角锯齿纪念邮票',
  },
  gold_wax_seal: {
    id: 'gold_wax_seal',
    label: '金箔火漆框',
    desc: '深松烟墨细画框 + 烫金双边角花与静水纹章火漆',
  },
  none: {
    id: 'none',
    label: '无边框原图',
    desc: '满幅 4K 原画视野，仅保留精致角落落款',
  },
};

const SEASON_FRAME_ACCENTS = {
  spring: { mat: '#FDF5F2', stroke: '#D67C8F', ink: '#5C313A', stampBg: '#FBE4EA', stampLabel: '春·海樱季' },
  summer: { mat: '#F2FAF8', stroke: '#2F9085', ink: '#1E4C47', stampBg: '#DDF3EE', stampLabel: '夏·碧海季' },
  autumn: { mat: '#FDF7EB', stroke: '#C97A2E', ink: '#5A3818', stampBg: '#F8E7C8', stampLabel: '秋·金穗季' },
  winter: { mat: '#F3F6FA', stroke: '#4A6E94', ink: '#253952', stampBg: '#E1EAF4', stampLabel: '冬·暖灯季' },
};

export function collectPostcardMetadata(gameState, gameClock) {
  const s = gameState?.data || {};
  const clk = gameClock ? gameClock.getState() : { day: s.day || 1, timeText: '12:00', season: null };
  const seasonId =
    (s.world?.visualSeasonOverride && s.world.visualSeasonOverride !== 'auto'
      ? s.world.visualSeasonOverride
      : clk.season?.id) || 'spring';
  const seasonBadge = clk.season ? `${clk.season.icon} ${clk.season.dateBadgeZh}` : `第 ${clk.day} 天`;
  const dexCount = Object.values(s.fishDex || {}).filter((rec) => (rec?.caughtCount || 0) > 0).length;
  const solLevel = Math.max(1, Number(s.economy?.standardOfLiving?.level) || 1);
  let achUnlocked = 0;
  let achTotal = 36;
  try {
    const snap = evaluateAchievements(s);
    achUnlocked = snap.unlockedCount;
    achTotal = snap.totalCount;
  } catch {
    achUnlocked = 0;
  }
  return {
    islandName: s.islandName || '静水泻湖',
    day: clk.day || s.day || 1,
    timeText: clk.timeText || '12:00',
    seasonId,
    seasonBadge,
    dexCount,
    dexTotal: 35,
    solLevel,
    achUnlocked,
    achTotal,
  };
}

function drawWaxSeal(ctx, cx, cy, r, label = '静水') {
  ctx.save();
  ctx.shadowColor = 'rgba(72, 18, 12, 0.38)';
  ctx.shadowBlur = r * 0.35;
  ctx.shadowOffsetY = r * 0.1;

  // Slightly organic ruffled wax rim
  ctx.beginPath();
  const lobes = 18;
  for (let i = 0; i <= lobes; i++) {
    const a = (i / lobes) * Math.PI * 2;
    const rad = r * (0.96 + Math.sin(i * 3.1) * 0.055);
    const x = cx + Math.cos(a) * rad;
    const y = cy + Math.sin(a) * rad;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  const grad = ctx.createRadialGradient(cx - r * 0.28, cy - r * 0.28, r * 0.12, cx, cy, r * 1.05);
  grad.addColorStop(0, '#E2624A');
  grad.addColorStop(0.55, '#BD3928');
  grad.addColorStop(1, '#822015');
  ctx.fillStyle = grad;
  ctx.fill();

  ctx.shadowColor = 'transparent';
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.74, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(255, 224, 178, 0.65)';
  ctx.lineWidth = Math.max(2, r * 0.055);
  ctx.stroke();

  ctx.fillStyle = '#FFECC9';
  ctx.font = `700 ${Math.round(r * 0.56)}px "PingFang SC", "Microsoft YaHei", serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, cx, cy + r * 0.03);
  ctx.restore();
}

function drawCornerPostageStamp(ctx, x, y, w, h, accent, dayNum) {
  ctx.save();
  // Perforated cream postage paper
  ctx.fillStyle = '#FFFDF5';
  ctx.shadowColor = 'rgba(34, 24, 14, 0.24)';
  ctx.shadowBlur = Math.round(w * 0.08);
  ctx.fillRect(x, y, w, h);
  ctx.shadowColor = 'transparent';

  ctx.strokeStyle = accent.stroke;
  ctx.lineWidth = Math.max(2, Math.round(w * 0.015));
  ctx.setLineDash([Math.round(w * 0.045), Math.round(w * 0.035)]);
  ctx.strokeRect(x + 4, y + 4, w - 8, h - 8);
  ctx.setLineDash([]);

  const inset = Math.round(w * 0.1);
  ctx.fillStyle = accent.stampBg;
  ctx.fillRect(x + inset, y + inset, w - inset * 2, h - inset * 2);

  ctx.fillStyle = accent.ink;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `700 ${Math.round(w * 0.14)}px "PingFang SC", "Microsoft YaHei", sans-serif`;
  ctx.fillText('STILLWATER', x + w * 0.5, y + h * 0.3);
  ctx.font = `700 ${Math.round(w * 0.16)}px "PingFang SC", "Microsoft YaHei", sans-serif`;
  ctx.fillText(accent.stampLabel, x + w * 0.5, y + h * 0.54);
  ctx.font = `600 ${Math.round(w * 0.12)}px "PingFang SC", "Microsoft YaHei", sans-serif`;
  ctx.fillText(`DAY ${dayNum} · 4K`, x + w * 0.5, y + h * 0.76);
  ctx.restore();
}

/**
 * Pure 2D canvas compositor for both 4K UHD PNG export and unit tests.
 */
export function renderPostcardFrameToCanvas(ctx, sourceImage, width, height, {
  frameId = 'classic_parchment',
  includeStamp = true,
  meta,
}) {
  const safeFrame = POSTCARD_FRAMES[frameId] ? frameId : 'classic_parchment';
  const accent = SEASON_FRAME_ACCENTS[meta?.seasonId] || SEASON_FRAME_ACCENTS.spring;
  const islandName = meta?.islandName || '静水泻湖';
  const statsLine = `${meta?.seasonBadge || `第 ${meta?.day || 1} 天`}  ·  ${meta?.timeText || '12:00'}  ·  住民水准 Lv.${meta?.solLevel || 1}  ·  图鉴 ${meta?.dexCount || 0}/${meta?.dexTotal || 35}  ·  成就 ${meta?.achUnlocked || 0}/${meta?.achTotal || 36}`;

  if (safeFrame === 'none') {
    if (sourceImage) ctx.drawImage(sourceImage, 0, 0, width, height);
    if (includeStamp) {
      const pad = Math.round(width * 0.024);
      ctx.save();
      ctx.font = `700 ${Math.round(height * 0.024)}px "PingFang SC", "Microsoft YaHei", sans-serif`;
      ctx.textAlign = 'right';
      ctx.textBaseline = 'bottom';
      ctx.shadowColor = 'rgba(10, 26, 36, 0.76)';
      ctx.shadowBlur = 16;
      ctx.fillStyle = 'rgba(255, 250, 236, 0.96)';
      ctx.fillText(`钓鱼大冒险 · ${islandName}   ${meta?.seasonBadge || ''} ${meta?.timeText || ''}   4K`, width - pad, height - pad);
      ctx.restore();
    }
    return;
  }

  const isGold = safeFrame === 'gold_wax_seal';
  const sidePad = Math.round(width * (isGold ? 0.026 : 0.032));
  const topPad = Math.round(height * (isGold ? 0.036 : 0.042));
  const bottomPad = Math.round(height * (includeStamp ? (isGold ? 0.115 : 0.132) : 0.048));
  const photoW = width - sidePad * 2;
  const photoH = height - topPad - bottomPad;

  // Paper/Mat background
  ctx.save();
  ctx.fillStyle = isGold ? '#1E2D2C' : safeFrame === 'seasonal_watercolor' ? accent.mat : '#FBF4E4';
  ctx.fillRect(0, 0, width, height);

  // Subtle inner watercolor tint wash for parchment/seasonal mats
  if (!isGold) {
    const wash = ctx.createLinearGradient(0, 0, width, height);
    wash.addColorStop(0, 'rgba(255, 255, 255, 0.35)');
    wash.addColorStop(1, 'rgba(218, 188, 140, 0.16)');
    ctx.fillStyle = wash;
    ctx.fillRect(0, 0, width, height);
  }

  // Draw crisp 4K photo inside mat window
  if (sourceImage) {
    ctx.drawImage(sourceImage, sidePad, topPad, photoW, photoH);
  }

  // Crisp inner hairline border
  ctx.strokeStyle = isGold ? '#D9B166' : safeFrame === 'seasonal_watercolor' ? accent.stroke : '#C9A875';
  ctx.lineWidth = Math.max(2, Math.round(width * 0.0014));
  ctx.strokeRect(sidePad, topPad, photoW, photoH);

  if (isGold) {
    const outerInset = Math.round(width * 0.012);
    ctx.strokeStyle = 'rgba(217, 177, 102, 0.52)';
    ctx.lineWidth = Math.max(2, Math.round(width * 0.001));
    ctx.strokeRect(outerInset, outerInset, width - outerInset * 2, height - outerInset * 2);
  }

  // Seasonal postage stamp in top-right corner of the photo matte
  if (safeFrame === 'seasonal_watercolor') {
    const sw = Math.round(width * 0.082);
    const sh = Math.round(sw * 1.18);
    drawCornerPostageStamp(ctx, width - sidePad - sw - Math.round(width * 0.014), topPad + Math.round(height * 0.02), sw, sh, accent, meta?.day || 1);
  }

  // Bottom storybook signature strip & wax seal
  if (includeStamp) {
    const stripCenterY = topPad + photoH + bottomPad * 0.52;
    const textColor = isGold ? '#F6E8C8' : safeFrame === 'seasonal_watercolor' ? accent.ink : '#4B321C';
    const subColor = isGold ? 'rgba(232, 211, 168, 0.86)' : 'rgba(92, 66, 40, 0.84)';

    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = textColor;
    ctx.font = `700 ${Math.round(height * 0.032)}px "PingFang SC", "Microsoft YaHei", serif`;
    ctx.fillText(`钓鱼大冒险 · ${islandName}`, sidePad + Math.round(width * 0.004), stripCenterY - Math.round(height * 0.017));

    ctx.fillStyle = subColor;
    ctx.font = `600 ${Math.round(height * 0.0175)}px "PingFang SC", "Microsoft YaHei", sans-serif`;
    ctx.fillText(statsLine, sidePad + Math.round(width * 0.004), stripCenterY + Math.round(height * 0.022));

    // Right side emblem + wax seal
    const sealR = Math.round(bottomPad * 0.34);
    const sealX = width - sidePad - sealR - Math.round(width * 0.008);
    const sealY = stripCenterY;
    drawWaxSeal(ctx, sealX, sealY, sealR, '静水');

    ctx.textAlign = 'right';
    ctx.fillStyle = subColor;
    ctx.font = `600 ${Math.round(height * 0.0155)}px "PingFang SC", "Microsoft YaHei", sans-serif`;
    ctx.fillText('STILLWATER ARCHIPELAGO · 4K POSTCARD', sealX - sealR - Math.round(width * 0.016), stripCenterY - Math.round(height * 0.012));
    ctx.fillText('v3.0 GOLD EDITION · 珍藏明信片', sealX - sealR - Math.round(width * 0.016), stripCenterY + Math.round(height * 0.016));
  }
  ctx.restore();
}

export function createPhotoMode({
  renderer,
  scene,
  camera,
  water,
  cameraDirector,
  gameState,
  gameClock,
  eventBus,
  getRefractionHidden,
  onRestoreQuality,
  showToast,
}) {
  let isOpen = false;
  let activePreset = 'panorama_4k';
  let activeFrame = 'classic_parchment';
  let superSamplePreview = false;
  let savedCamSnapshot = null;
  let isCapturing = false;

  const barEl = document.getElementById('photo-mode-bar');
  const frameOverlayEl = document.getElementById('photo-frame-preview');
  const frameTitleEl = document.getElementById('photo-preview-title');
  const frameMetaEl = document.getElementById('photo-preview-meta');
  const frameStampSeasonEl = document.getElementById('photo-preview-stamp-season');
  const frameStampDayEl = document.getElementById('photo-preview-stamp-day');
  const islandNameInput = document.getElementById('ctrl-photo-island-name');
  const btnClose = document.getElementById('btn-photo-exit');
  const btnSnap4k = document.getElementById('btn-photo-snap-4k');
  const btnStamp = document.getElementById('ctrl-photo-stamp');
  const btnUhdPreview = document.getElementById('ctrl-photo-uhd-preview');
  const presetBtns = document.querySelectorAll('.photo-preset-btn[data-photo-preset]');
  const frameBtns = document.querySelectorAll('.photo-frame-btn[data-photo-frame]');
  const hudEls = [
    document.querySelector('.hud-top-left'),
    document.querySelector('.hud-top-right'),
    document.querySelector('.hud-bottom-dock'),
    document.querySelector('.title-overlay'),
    document.getElementById('interact-prompt'),
    document.getElementById('tutorial-guide'),
    document.getElementById('touch-controls-layer'),
  ];

  function setHudHidden(hidden) {
    for (const el of hudEls) {
      if (!el) continue;
      el.classList.toggle('photo-hud-hidden', hidden);
    }
  }

  function syncFrameOverlay() {
    frameBtns.forEach((b) => b.classList.toggle('active', b.dataset.photoFrame === activeFrame));
    if (!frameOverlayEl) return;
    const meta = collectPostcardMetadata(gameState, gameClock);
    const showOverlay = isOpen && activeFrame !== 'none';
    frameOverlayEl.classList.toggle('hidden', !showOverlay);
    frameOverlayEl.dataset.frame = activeFrame;
    frameOverlayEl.dataset.season = meta.seasonId;
    frameOverlayEl.classList.toggle('no-stamp', Boolean(btnStamp && !btnStamp.checked));
    if (frameTitleEl) frameTitleEl.textContent = `钓鱼大冒险 · ${meta.islandName}`;
    if (frameMetaEl) {
      frameMetaEl.textContent = `${meta.seasonBadge} · ${meta.timeText} · 住民水准 Lv.${meta.solLevel} · 图鉴 ${meta.dexCount}/${meta.dexTotal} · 成就 ${meta.achUnlocked}/${meta.achTotal}`;
    }
    const accent = SEASON_FRAME_ACCENTS[meta.seasonId] || SEASON_FRAME_ACCENTS.spring;
    if (frameStampSeasonEl) frameStampSeasonEl.textContent = accent.stampLabel;
    if (frameStampDayEl) frameStampDayEl.textContent = `DAY ${meta.day}`;
  }

  function applyFrame(frameId) {
    activeFrame = POSTCARD_FRAMES[frameId] ? frameId : 'classic_parchment';
    syncFrameOverlay();
  }

  function applyPreset(presetId) {
    activePreset = PHOTO_PRESETS[presetId] ? presetId : 'current';
    presetBtns.forEach((b) => b.classList.toggle('active', b.dataset.photoPreset === activePreset));
    const p = PHOTO_PRESETS[activePreset];
    if (p && p.target && cameraDirector.enterPhotoPose) {
      cameraDirector.enterPhotoPose({
        target: new THREE.Vector3(p.target.x, p.target.y, p.target.z),
        distance: p.distance,
        pitchDeg: p.pitchDeg,
        yawDeg: p.yawDeg,
      });
      if (p.fov && camera.fov !== p.fov) {
        camera.fov = p.fov;
        camera.updateProjectionMatrix();
      }
    } else if (savedCamSnapshot && cameraDirector.enterPhotoPose) {
      cameraDirector.enterPhotoPose(savedCamSnapshot);
      camera.fov = savedCamSnapshot.fov || 35;
      camera.updateProjectionMatrix();
    }
  }

  function setPreviewResolution(uhd) {
    superSamplePreview = Boolean(uhd);
    if (!isOpen) return;
    const w = window.innerWidth;
    const h = window.innerHeight;
    if (superSamplePreview) {
      const boostDpr = Math.min(2.5, Math.max(2.0, (window.devicePixelRatio || 1) * 1.5));
      renderer.setPixelRatio(boostDpr);
      renderer.setSize(w, h, false);
      water.setRefractionScale(0.9);
      water.resize(w, h, boostDpr);
    } else if (onRestoreQuality) {
      onRestoreQuality();
    }
  }

  function open(initialPreset = 'panorama_4k') {
    if (isOpen) return;
    isOpen = true;
    if (cameraDirector.getSnapshot) {
      savedCamSnapshot = { ...cameraDirector.getSnapshot(), fov: camera.fov };
    }
    if (islandNameInput) {
      islandNameInput.value = gameState?.data?.islandName || '静水泻湖';
    }
    setHudHidden(true);
    barEl?.classList.remove('hidden');
    applyPreset(initialPreset);
    syncFrameOverlay();
    if (btnUhdPreview) btnUhdPreview.checked = false;
    superSamplePreview = false;
    eventBus?.emit('ui:cardOpen', { kind: 'photo' });
  }

  function close() {
    if (!isOpen) return;
    isOpen = false;
    barEl?.classList.add('hidden');
    frameOverlayEl?.classList.add('hidden');
    setHudHidden(false);
    camera.fov = 35;
    camera.updateProjectionMatrix();
    if (cameraDirector.exitPhotoPose) {
      cameraDirector.exitPhotoPose(savedCamSnapshot);
    }
    if (superSamplePreview && onRestoreQuality) {
      superSamplePreview = false;
      onRestoreQuality();
    }
  }

  /**
   * True 4K UHD (3840 × 2160) single-frame render & Watercolor Postcard PNG export!
   */
  function capture4K() {
    if (isCapturing) return;
    isCapturing = true;
    const prevW = window.innerWidth;
    const prevH = window.innerHeight;
    const prevAspect = camera.aspect;
    const prevDpr = renderer.getPixelRatio();
    const maxTex = renderer.capabilities?.maxTextureSize || 4096;
    const targetW = Math.min(3840, maxTex);
    const targetH = Math.round((targetW * 9) / 16);

    try {
      renderer.setPixelRatio(1);
      renderer.setSize(targetW, targetH, false);
      camera.aspect = targetW / targetH;
      camera.updateProjectionMatrix();
      water.setRefractionScale(0.85);
      water.resize(targetW, targetH, 1);

      const hiddenForRef = getRefractionHidden ? getRefractionHidden() : null;
      water.renderRefractionPass(renderer, scene, camera, hiddenForRef);
      renderer.render(scene, camera);

      const outCanvas = document.createElement('canvas');
      outCanvas.width = targetW;
      outCanvas.height = targetH;
      const ctx = outCanvas.getContext('2d');
      const meta = collectPostcardMetadata(gameState, gameClock);
      renderPostcardFrameToCanvas(ctx, renderer.domElement, targetW, targetH, {
        frameId: activeFrame,
        includeStamp: !btnStamp || btnStamp.checked,
        meta,
      });

      const fileName = `stillwater-postcard-4k-day${meta.day}-${activeFrame}.png`;
      const triggerDownload = (url, revokeAfter = false) => {
        const a = document.createElement('a');
        a.download = fileName;
        a.href = url;
        document.body.appendChild(a);
        a.click();
        a.remove();
        if (revokeAfter) {
          setTimeout(() => URL.revokeObjectURL(url), 15000);
        }
      };

      if (typeof outCanvas.toBlob === 'function') {
        outCanvas.toBlob((blob) => {
          if (blob) {
            triggerDownload(URL.createObjectURL(blob), true);
          } else {
            triggerDownload(outCanvas.toDataURL('image/png'), false);
          }
        }, 'image/png');
      } else {
        triggerDownload(outCanvas.toDataURL('image/png'), false);
      }

      if (showToast) {
        const frameLabel = POSTCARD_FRAMES[activeFrame]?.label || '4K 明信片';
        showToast({
          text: `已拍下 ${targetW}×${targetH}「${frameLabel}」(${meta.islandName}) 并开始下载！`,
          portrait: 'player',
          mood: 'happy',
        });
      }
    } catch (err) {
      console.warn('[PhotoMode] 4K capture fallback:', err);
      if (showToast) {
        showToast({
          text: '显卡单帧 4K 缓冲不足，请尝试降低画质后再拍一次！',
          portrait: 'player',
          mood: 'neutral',
        });
      }
    } finally {
      camera.aspect = prevAspect;
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(prevDpr);
      renderer.setSize(prevW, prevH, false);
      if (superSamplePreview) {
        setPreviewResolution(true);
      } else if (onRestoreQuality) {
        onRestoreQuality();
      } else {
        water.resize(prevW, prevH, prevDpr);
      }
      isCapturing = false;
    }
  }

  presetBtns.forEach((btn) => {
    btn.addEventListener('click', () => applyPreset(btn.dataset.photoPreset));
  });
  frameBtns.forEach((btn) => {
    btn.addEventListener('click', () => applyFrame(btn.dataset.photoFrame));
  });
  islandNameInput?.addEventListener('change', (e) => {
    const saved = gameState?.setIslandName?.(e.target.value);
    if (saved) e.target.value = saved;
    syncFrameOverlay();
  });
  islandNameInput?.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Enter') {
      e.target.blur();
    }
  });
  btnStamp?.addEventListener('change', syncFrameOverlay);
  btnUhdPreview?.addEventListener('change', (e) => setPreviewResolution(e.target.checked));
  btnSnap4k?.addEventListener('click', capture4K);
  btnClose?.addEventListener('click', close);
  eventBus?.on('island:renamed', () => {
    if (islandNameInput) islandNameInput.value = gameState?.data?.islandName || '静水泻湖';
    if (isOpen) syncFrameOverlay();
  });

  return {
    open,
    close,
    capture4K,
    applyPreset,
    applyFrame,
    isOpen: () => isOpen,
    getActiveFrame: () => activeFrame,
  };
}
