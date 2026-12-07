import * as THREE from 'three';

/**
 * 12-Second Skippable Studio Ghibli Aerial Island Flyover Cutscene (v3.0.0).
 * Lazy-loaded chunk (`app-flyover`) with zero main-bundle cost.
 * Sweeps smoothly over East Harbor -> Central Town & Twin Peaks -> West Windmill Terraces
 * -> South Bay Coral Lagoon & Red-Roof Cottage, with instant Space / Esc / Click skip.
 */

export const INTRO_FLYOVER_DURATION = 12.0;

export const FLYOVER_BEATS = [
  { start: 0.0, end: 0.27, tag: '东岸航线', caption: '潮汐商船与东岸深水港，迎接远海来风' },
  { start: 0.27, end: 0.54, tag: '中央镇区', caption: '中央集市广场、市政厅与双峰翠林静静守望' },
  { start: 0.54, end: 0.80, tag: '西谷农田', caption: '向阳风车在四层金色麦浪与花谷间缓缓旋转' },
  { start: 0.80, end: 1.01, tag: '南湾故乡', caption: '清澈珊瑚泻湖畔，红顶小屋与木船正等待启航' },
];

const CAM_WAYPOINTS = [
  new THREE.Vector3(116, 52, 66),
  new THREE.Vector3(84, 32, -20),
  new THREE.Vector3(14, 46, -122),
  new THREE.Vector3(-92, 33, -34),
  new THREE.Vector3(-32, 19, 16),
  new THREE.Vector3(-1.5, 18.6, 15.2),
];

const LOOK_WAYPOINTS = [
  new THREE.Vector3(44, 5, -34),
  new THREE.Vector3(56, 3.5, -52),
  new THREE.Vector3(2, 5.0, -56),
  new THREE.Vector3(-62, 6.0, -60),
  new THREE.Vector3(0.5, 3.2, -16),
  new THREE.Vector3(-0.35, 0.2, 0.1),
];

const camCurve = new THREE.CatmullRomCurve3(CAM_WAYPOINTS, false, 'centripetal', 0.45);
const lookCurve = new THREE.CatmullRomCurve3(LOOK_WAYPOINTS, false, 'centripetal', 0.45);

export function sampleFlyoverPose(rawProgress) {
  const t = Math.max(0, Math.min(1, Number(rawProgress) || 0));
  // Smooth ease-in-out curve that keeps mid-flight steady while cushioning start & landing
  const eased = t < 0.5
    ? 2 * t * t * (1.5 - t) * 0.5 + t * 0.5
    : 1 - (2 * (1 - t) * (1 - t) * (1.5 - (1 - t)) * 0.5 + (1 - t) * 0.5);
  const u = Math.max(0, Math.min(1, eased));
  const position = camCurve.getPoint(u);
  const lookAt = lookCurve.getPoint(u);
  // Subtle gentle cinematic FOV breathing (41 deg wide vista -> 35 deg cozy landing)
  const fov = 41 - 6 * (t * t * (3 - 2 * t));
  const beat = FLYOVER_BEATS.find((b) => t >= b.start && t < b.end) || FLYOVER_BEATS[FLYOVER_BEATS.length - 1];
  return { t, u, position, lookAt, fov, beat };
}

export function createIntroFlyover({
  camera,
  cameraDirector,
  gameState,
  eventBus,
}) {
  let active = false;
  let elapsed = 0;
  let finishCallback = null;
  let savedFov = 35;

  const overlayEl = document.getElementById('intro-flyover-overlay');
  const titleEl = document.getElementById('flyover-island-title');
  const tagEl = document.getElementById('flyover-beat-tag');
  const captionEl = document.getElementById('flyover-beat-caption');
  const progressFillEl = document.getElementById('flyover-progress-fill');
  const btnSkip = document.getElementById('btn-flyover-skip');

  const hudEls = [
    document.querySelector('.hud-top-left'),
    document.querySelector('.hud-top-right'),
    document.querySelector('.hud-bottom-dock'),
    document.querySelector('.title-overlay'),
    document.getElementById('interact-prompt'),
    document.getElementById('tutorial-guide'),
    document.getElementById('touch-controls-layer'),
  ];

  const currentLookAt = new THREE.Vector3(-0.35, 0.2, 0.1);

  function setHudHidden(hidden) {
    for (const el of hudEls) {
      if (!el) continue;
      el.classList.toggle('photo-hud-hidden', hidden);
    }
  }

  function applyProgress(rawT) {
    const pose = sampleFlyoverPose(rawT);
    camera.position.copy(pose.position);
    currentLookAt.copy(pose.lookAt);
    camera.lookAt(currentLookAt);
    if (Math.abs(camera.fov - pose.fov) > 0.01) {
      camera.fov = pose.fov;
      camera.updateProjectionMatrix();
    }
    if (tagEl && tagEl.textContent !== pose.beat.tag) {
      tagEl.textContent = pose.beat.tag;
    }
    if (captionEl && captionEl.textContent !== pose.beat.caption) {
      captionEl.textContent = pose.beat.caption;
    }
    if (progressFillEl) {
      progressFillEl.style.width = `${Math.round(pose.t * 100)}%`;
    }
  }

  function finish(skipped = false) {
    if (!active) return;
    active = false;
    overlayEl?.classList.remove('visible');
    overlayEl?.classList.add('hidden');
    setHudHidden(false);
    camera.fov = savedFov || 35;
    camera.updateProjectionMatrix();
    cameraDirector?.updateImmediate?.();
    gameState?.markIntroTourSeen?.();
    eventBus?.emit('flyover:ended', { skipped });
    const cb = finishCallback;
    finishCallback = null;
    if (typeof cb === 'function') cb({ skipped });
  }

  function start(opts = {}) {
    if (active) return;
    active = true;
    elapsed = 0;
    finishCallback = typeof opts.onComplete === 'function' ? opts.onComplete : null;
    savedFov = camera.fov || 35;

    const rawName = gameState?.data?.islandName || '静水湾';
    const islandName = rawName === '静水泻湖' ? '静水湾' : rawName;
    if (titleEl) {
      titleEl.textContent = islandName.startsWith('YOIsland') ? islandName : `YOIsland · ${islandName}`;
    }

    setHudHidden(true);
    applyProgress(0);
    if (overlayEl) {
      overlayEl.classList.remove('hidden');
      requestAnimationFrame(() => overlayEl.classList.add('visible'));
    }
    eventBus?.emit('flyover:started', { islandName });
  }

  function update(dt, outTarget = null) {
    if (!active) return false;
    elapsed += Math.min(Math.max(Number(dt) || 0, 0), 0.06);
    const t = elapsed / INTRO_FLYOVER_DURATION;
    if (t >= 1.0) {
      applyProgress(1.0);
      if (outTarget) outTarget.copy(currentLookAt);
      finish(false);
      return false;
    }
    applyProgress(t);
    if (outTarget) outTarget.copy(currentLookAt);
    return true;
  }

  btnSkip?.addEventListener('click', (e) => {
    e.stopPropagation();
    finish(true);
  });

  overlayEl?.addEventListener('click', () => {
    finish(true);
  });

  return {
    open: start,
    start,
    close: () => finish(true),
    skip: () => finish(true),
    isOpen: () => active,
    update,
    getLookAtTarget: () => currentLookAt,
    seekForPreview(progress01) {
      if (!active) start();
      elapsed = Math.max(0, Math.min(0.98, Number(progress01) || 0)) * INTRO_FLYOVER_DURATION;
      applyProgress(elapsed / INTRO_FLYOVER_DURATION);
    },
  };
}
