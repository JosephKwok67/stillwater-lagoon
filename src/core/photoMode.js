import * as THREE from 'three';

/**
 * Cozy 4K Single-Frame Supersampling Photo Mode & Scenic Panorama Camera!
 * Keeps live gameplay at buttery 60fps while letting players frame the entire
 * lagoon + coastal village + Ghibli mountain skyline from elevated 4K viewpoints
 * and snap genuine 3840x2160 (4K UHD) watercolor-stamped postcard PNGs on demand.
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
  let superSamplePreview = false;
  let savedCamSnapshot = null;
  let isCapturing = false;

  const barEl = document.getElementById('photo-mode-bar');
  const btnOpen = document.getElementById('btn-photo-mode');
  const btnClose = document.getElementById('btn-photo-exit');
  const btnSnap4k = document.getElementById('btn-photo-snap-4k');
  const btnStamp = document.getElementById('ctrl-photo-stamp');
  const btnUhdPreview = document.getElementById('ctrl-photo-uhd-preview');
  const presetBtns = document.querySelectorAll('.photo-preset-btn[data-photo-preset]');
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
    setHudHidden(true);
    barEl?.classList.remove('hidden');
    applyPreset(initialPreset);
    if (btnUhdPreview) btnUhdPreview.checked = false;
    superSamplePreview = false;
    eventBus?.emit('ui:cardOpen', { kind: 'photo' });
  }

  function close() {
    if (!isOpen) return;
    isOpen = false;
    barEl?.classList.add('hidden');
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
   * True 4K UHD (3840 x 2160) single-frame render & PNG postcard export!
   * Temporarily allocates the 4K backbuffer + refraction target for 1 clean frame,
   * stamps an optional cozy watercolor watermark, saves PNG, and immediately restores live resolution.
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
      ctx.drawImage(renderer.domElement, 0, 0, targetW, targetH);

      if (!btnStamp || btnStamp.checked) {
        const clk = gameClock ? gameClock.getState() : { day: gameState?.data?.day || 1, timeText: '12:00' };
        const pad = Math.round(targetW * 0.024);
        ctx.save();
        ctx.font = `700 ${Math.round(targetH * 0.025)}px "PingFang SC", "Microsoft YaHei", sans-serif`;
        ctx.textAlign = 'right';
        ctx.textBaseline = 'bottom';
        ctx.shadowColor = 'rgba(10, 26, 36, 0.72)';
        ctx.shadowBlur = 16;
        ctx.fillStyle = 'rgba(255, 250, 236, 0.94)';
        ctx.fillText(
          `钓鱼大冒险 · 静水泻湖   第 ${clk.day} 天 ${clk.timeText}   4K`,
          targetW - pad,
          targetH - pad
        );
        ctx.restore();
      }

      const dayNum = gameState?.data?.day || 1;
      const fileName = `stillwater-lagoon-4k-day${dayNum}.png`;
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
        showToast({
          text: `已拍下 ${targetW}×${targetH} 超清 4K 静水明信片并开始下载！`,
          portrait: 'player',
          mood: 'happy',
        });
      }
    } catch (err) {
      console.warn('[PhotoMode] 4K capture error:', err);
      if (showToast) {
        showToast({
          text: '4K 渲染导出受当前设备显存限制，请稍后重试或切至高画质截屏。',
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

  btnOpen?.addEventListener('click', () => {
    if (isOpen) close();
    else open('panorama_4k');
  });
  btnClose?.addEventListener('click', () => close());
  btnSnap4k?.addEventListener('click', () => capture4K());
  btnUhdPreview?.addEventListener('change', (e) => setPreviewResolution(e.target.checked));
  presetBtns.forEach((b) => {
    b.addEventListener('click', () => applyPreset(b.dataset.photoPreset));
  });

  return {
    open,
    close,
    capture4K,
    applyPreset,
    isOpen: () => isOpen,
  };
}
