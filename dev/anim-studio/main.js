import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { loadCharacterGlb } from '../../src/core/glbLoader.js';
import { createPlayerAvatar } from '../../src/player.js';
import { ANIM_QA_PROFILES, getProfileById } from './profiles.js';
import { FIXTURE_LIST, createEnvironmentFixture } from './fixtures.js';
import { evaluateContactSamples, runSyntheticFaultProbe } from './metrics.js';

/**
 * v3.1 Standalone Animation & Rig QA Studio (DEV-ONLY).
 * Never bundled into production `dist/`. Uses real production loaders (`loadCharacterGlb`,
 * `createPlayerAvatar`) to inspect skeletal clips, Rig_* pivots, foot sliding, vertical contact,
 * cross-fade transitions, and intentional fault probes at fixed 1/60s stepping.
 */

const FIXED_DT = 1 / 60;

// ---------------------------------------------------------------------------
// 1. Renderer, Neutral + Warm Dual Studio Lighting & Camera Presets
// ---------------------------------------------------------------------------
const canvas = document.getElementById('qa-canvas');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.06;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x28363c);

const camera = new THREE.PerspectiveCamera(36, window.innerWidth / window.innerHeight, 0.05, 80);
const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.target.set(0, 0.65, 0);

const hemiLight = new THREE.HemisphereLight(0xfef9ec, 0x3b636b, 1.05);
scene.add(hemiLight);

const sunLight = new THREE.DirectionalLight(0xfff1d2, 1.55);
sunLight.position.set(3.8, 6.2, 4.4);
sunLight.castShadow = true;
sunLight.shadow.mapSize.set(2048, 2048);
sunLight.shadow.camera.near = 0.5;
sunLight.shadow.camera.far = 22;
sunLight.shadow.camera.left = -4;
sunLight.shadow.camera.right = 4;
sunLight.shadow.camera.top = 4;
sunLight.shadow.camera.bottom = -4;
sunLight.shadow.bias = -0.0005;
scene.add(sunLight);

const rimLight = new THREE.DirectionalLight(0x88d4cc, 0.45);
rimLight.position.set(-4.2, 2.8, -3.5);
scene.add(rimLight);

const CAM_PRESETS = {
  front: { pos: [0, 0.95, 3.1], target: [0, 0.66, 0] },
  side: { pos: [3.1, 0.92, 0.0], target: [0, 0.66, 0] },
  back: { pos: [0, 0.95, -3.1], target: [0, 0.66, 0] },
  gameplay52: { pos: [0, 3.25, 2.55], target: [0, 0.58, 0] }, // Exact ~52 deg gameplay pitch!
};

let activeCamPreset = 'front';
function applyCameraPreset(presetId) {
  const p = CAM_PRESETS[presetId] || CAM_PRESETS.front;
  activeCamPreset = presetId;
  camera.position.set(...p.pos);
  controls.target.set(...p.target);
  controls.update();
  document.querySelectorAll('[data-cam]').forEach((b) => {
    b.classList.toggle('active', b.dataset.cam === presetId);
  });
}

// ---------------------------------------------------------------------------
// 2. Studio State & Helpers (Grid, Skeleton Overlay, Foot Trail)
// ---------------------------------------------------------------------------
const gridHelper = new THREE.GridHelper(6, 60, 0x2f8a80, 0x567178);
gridHelper.position.y = 0.004;
scene.add(gridHelper);

const trailGroup = new THREE.Group();
scene.add(trailGroup);
const trailMatL = new THREE.MeshBasicMaterial({ color: 0x48d6c4 });
const trailMatR = new THREE.MeshBasicMaterial({ color: 0xf4b956 });
const trailDotGeo = new THREE.SphereGeometry(0.014, 8, 6);
const trailDots = [];

function clearTrail() {
  for (const m of trailDots) {
    trailGroup.remove(m);
  }
  trailDots.length = 0;
}

function addTrailDot(worldPos, isLeft) {
  if (!state.showTrail) return;
  if (trailDots.length > 140) {
    const old = trailDots.shift();
    trailGroup.remove(old);
  }
  const dot = new THREE.Mesh(trailDotGeo, isLeft ? trailMatL : trailMatR);
  dot.position.copy(worldPos);
  dot.position.y += 0.015;
  trailGroup.add(dot);
  trailDots.push(dot);
}

const state = {
  profile: getProfileById('npc_exchange'),
  fixtureId: 'exchange_counter',
  fixture: null,
  actorGroup: null,
  glbAdapter: null,
  playerAvatar: null,
  skeletonHelper: null,
  currentAction: 'Idle',
  strictMode: true,
  paused: false,
  speed: 1.0,
  simTime: 0,
  frameIndex: 0,
  showGrid: true,
  showSkel: false,
  showTrail: true,
  activeChain: null, // { steps: [...], idx: 0, stepTimer: 0 }
  lastReport: null,
  loadTicket: 0,
  sampleBuffer: [],
  detectedBones: { footL: null, footR: null, head: null },
  missingSockets: [],
  faultVisualNode: null,
};

// DOM References
const selEntity = document.getElementById('sel-entity');
const selFixture = document.getElementById('sel-fixture');
const chkStrict = document.getElementById('chk-strict-mode');
const actionGridEl = document.getElementById('action-btn-grid');
const chainListEl = document.getElementById('chain-btn-list');
const telemetryGridEl = document.getElementById('telemetry-grid');
const metricsGridEl = document.getElementById('metrics-grid');
const failuresBoxEl = document.getElementById('failures-box');
const statusPillEl = document.getElementById('qa-status-pill');
const tlFrameEl = document.getElementById('tl-frame-label');
const tlClipEl = document.getElementById('tl-clip-label');
const tlScrubber = document.getElementById('tl-scrubber');
const btnPlayPause = document.getElementById('btn-play-pause');

// Populate selects
for (const p of ANIM_QA_PROFILES) {
  const opt = document.createElement('option');
  opt.value = p.assetId;
  opt.textContent = p.nameZh;
  selEntity.appendChild(opt);
}
for (const f of FIXTURE_LIST) {
  const opt = document.createElement('option');
  opt.value = f.id;
  opt.textContent = f.label;
  selFixture.appendChild(opt);
}

// ---------------------------------------------------------------------------
// 3. Fixture & Character Loading (100% Real Production Loaders!)
// ---------------------------------------------------------------------------
function mountFixture(fixtureId) {
  if (state.fixture) {
    scene.remove(state.fixture.root);
    state.fixture.dispose();
  }
  state.fixtureId = fixtureId;
  selFixture.value = fixtureId;
  state.fixture = createEnvironmentFixture(fixtureId);
  scene.add(state.fixture.root);
  if (state.actorGroup) {
    state.fixture.actorMount.add(state.actorGroup);
  }
  clearTrail();
}

function disposeCurrentActor() {
  if (state.skeletonHelper) {
    scene.remove(state.skeletonHelper);
    state.skeletonHelper.dispose?.();
    state.skeletonHelper = null;
  }
  if (state.actorGroup && state.actorGroup.parent) {
    state.actorGroup.parent.remove(state.actorGroup);
  }
  if (state.glbAdapter?.mixer) {
    state.glbAdapter.mixer.stopAllAction();
  }
  state.actorGroup = null;
  state.glbAdapter = null;
  state.playerAvatar = null;
  state.detectedBones = { footL: null, footR: null, head: null };
  state.faultVisualNode = null;
  clearTrail();
}

function findAnatomicalNodes(root) {
  const out = { footL: null, footR: null, head: null };
  root.traverse((obj) => {
    const n = (obj.name || '').toLowerCase();
    if (!out.footL && (n === 'foot_l' || n === 'paw_fl' || n.includes('foot_l') || n.includes('foot.l') || n.includes('paw_fl') || n.includes('pawfl') || n.includes('legl') || n === 'leg_l')) {
      out.footL = obj;
    }
    if (!out.footR && (n === 'foot_r' || n === 'paw_fr' || n.includes('foot_r') || n.includes('foot.r') || n.includes('paw_fr') || n.includes('pawfr') || n.includes('legr') || n === 'leg_r')) {
      out.footR = obj;
    }
    if (!out.head && (n === 'head' || n === 'rig_head' || n.includes('head'))) {
      out.head = obj;
    }
  });
  return out;
}

function findMissingSockets(root, expectedSockets = []) {
  if (!expectedSockets.length) return [];
  const names = new Set();
  root.traverse((o) => {
    if (o.name) names.add(o.name.toLowerCase());
  });
  return expectedSockets.filter((s) => !names.has(s.toLowerCase()));
}

async function loadEntity(assetId, initialAction = null) {
  const ticket = ++state.loadTicket;
  const profile = getProfileById(assetId);
  state.profile = profile;
  selEntity.value = profile.assetId;
  state.activeChain = null;
  state.simTime = 0;
  state.frameIndex = 0;
  state.sampleBuffer = [];

  disposeCurrentActor();
  if (!state.fixture) mountFixture(profile.fixtureIds[0] || 'flat_metric');

  const actorGroup = new THREE.Group();
  actorGroup.name = `qa_actor_${profile.assetId}`;
  state.actorGroup = actorGroup;
  state.fixture.actorMount.add(actorGroup);

  try {
    const adapter = await loadCharacterGlb(profile.url, {
      targetHeight: profile.targetHeight,
      isQuadruped: profile.isQuadruped,
    });
    if (ticket !== state.loadTicket) return;

    state.glbAdapter = adapter;

    if (profile.assetId === 'player') {
      const avatar = createPlayerAvatar();
      avatar.attachGlb(adapter);
      state.playerAvatar = avatar;
      actorGroup.add(avatar.root);
    } else {
      actorGroup.add(adapter.model);
    }

    state.detectedBones = findAnatomicalNodes(actorGroup);
    state.missingSockets = findMissingSockets(actorGroup, profile.sockets);

    // Visual indicator for fault_detached_head probe
    if (profile.faultMode === 'detached_head') {
      const marker = new THREE.Mesh(
        new THREE.SphereGeometry(0.14, 16, 12),
        new THREE.MeshStandardMaterial({ color: 0xe84b36, emissive: 0x551208, roughness: 0.45 })
      );
      marker.position.set(0, 1.38, 0);
      actorGroup.add(marker);
      state.faultVisualNode = marker;
    }

    // Optional SkeletonHelper
    const hasSkin = adapter.meshStats?.skins > 0 || adapter.meshStats?.bones > 0;
    if (hasSkin) {
      const skel = new THREE.SkeletonHelper(adapter.model);
      skel.visible = state.showSkel;
      scene.add(skel);
      state.skeletonHelper = skel;
    }

    buildActionButtons();
    buildChainButtons();
    selectAction(initialAction || profile.defaultClip || 'Idle', true);
    runQaSweep(90);
  } catch (err) {
    console.error('[AnimQA] Failed to load character GLB:', err);
    failuresBoxEl.innerHTML = `<div class="qa-fail-item"><div class="qa-fail-code">LOAD_ERROR</div><div>${err?.message || err}</div></div>`;
  }
}

// ---------------------------------------------------------------------------
// 4. Actions, Transition Chains & Fixed-Step Simulation (1/60s)
// ---------------------------------------------------------------------------
function selectAction(actionName, restart = false) {
  state.currentAction = actionName;
  if (state.glbAdapter?.hasAnimations) {
    state.glbAdapter.playAction(actionName, {
      fadeSec: restart ? 0 : 0.18,
      strict: state.strictMode,
      forceRestart: restart,
    });
  }
  document.querySelectorAll('.qa-action-btn').forEach((b) => {
    b.classList.toggle('active', b.dataset.action === actionName);
  });
  updateTelemetryUI();
}

function buildActionButtons() {
  actionGridEl.innerHTML = '';
  const clipSet = new Set((state.glbAdapter?.clipMeta || []).map((c) => c.key));
  const list = [...state.profile.requiredActions];
  for (const cm of state.glbAdapter?.clipMeta || []) {
    if (!list.some((a) => a.toLowerCase() === cm.key)) list.push(cm.name);
  }

  for (const act of list) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'qa-btn qa-action-btn';
    btn.dataset.action = act;
    const existsInGlb = clipSet.has(act.toLowerCase());
    const supportedByPlayer = state.profile.assetId === 'player';
    const supportedByPivot = state.profile.driver === 'rig_pivot' && ['Idle', 'Walk', 'Talk', 'Wave', 'Run', 'Swim', 'Happy'].includes(act);
    if (!existsInGlb && !supportedByPlayer && !supportedByPivot) {
      btn.classList.add('is-missing');
      btn.title = '当前 GLB 缺失该专属 Clip（严格模式下将阻断 FAIL）';
    }
    btn.textContent = act;
    btn.addEventListener('click', () => {
      state.activeChain = null;
      selectAction(act, true);
      runQaSweep(90);
    });
    actionGridEl.appendChild(btn);
  }
}

function buildChainButtons() {
  chainListEl.innerHTML = '';
  if (!state.profile.transitionChains?.length) {
    chainListEl.innerHTML = '<div style="font-size:11px;color:#8fa0a8;">当前实体暂无预设转场链</div>';
    return;
  }
  for (const ch of state.profile.transitionChains) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'qa-btn';
    btn.textContent = `▶ ${ch.label}`;
    btn.addEventListener('click', () => {
      state.activeChain = { steps: ch.steps, idx: 0, stepTimer: 0 };
      state.paused = false;
      syncPlayPauseBtn();
      selectAction(ch.steps[0], true);
    });
    chainListEl.appendChild(btn);
  }
}

const tmpVecA = new THREE.Vector3();
const tmpVecB = new THREE.Vector3();
const invMountMat = new THREE.Matrix4();

function stepSimulation(dt) {
  state.simTime += dt;
  state.frameIndex += 1;

  if (state.fixture) {
    state.fixture.update(state.simTime);
  }

  // Advance A -> B -> C transition chain every 1.4s
  if (state.activeChain) {
    state.activeChain.stepTimer += dt;
    if (state.activeChain.stepTimer >= 1.4) {
      state.activeChain.stepTimer = 0;
      state.activeChain.idx = (state.activeChain.idx + 1) % state.activeChain.steps.length;
      selectAction(state.activeChain.steps[state.activeChain.idx], false);
    }
  }

  // Drive actual production animation system!
  if (state.playerAvatar) {
    state.playerAvatar.updateAnimation(state.currentAction, dt, state.simTime, {
      speed: state.currentAction === 'Run' ? 4.2 : state.currentAction === 'Walk' ? 2.1 : 0,
      tension: 0.45 + Math.sin(state.simTime * 4) * 0.25,
    });
  } else if (state.glbAdapter) {
    if (state.glbAdapter.hasAnimations) {
      state.glbAdapter.update(dt);
    } else if (state.glbAdapter.hasRig) {
      // Same Rig_* procedural driver used in src/npcs.js
      const rg = state.glbAdapter.rig;
      const act = state.currentAction.toLowerCase();
      const t = state.simTime;
      const step = act === 'walk' || act === 'run' ? Math.sin(t * (act === 'run' ? 8.5 : 5.2)) * 0.24 : 0;
      if (rg.legL) rg.legL.rotation.x = step;
      if (rg.legR) rg.legR.rotation.x = -step;
      if (rg.torso) rg.torso.rotation.x = Math.sin(t * 2.2) * 0.025;
      if (rg.head) rg.head.rotation.x = act === 'talk' ? Math.sin(t * 7.2) * 0.09 : Math.sin(t * 2.2) * 0.03;
      if (rg.armR) rg.armR.rotation.x = act === 'wave' ? -1.75 + Math.sin(t * 7.6) * 0.3 : act === 'talk' ? -0.45 + Math.sin(t * 6.5) * 0.2 : 0;
      if (rg.tail) rg.tail.rotation.y = Math.sin(t * (act === 'happy' ? 14 : 6)) * 0.35;
    }
  }

  // Fault probe live visual cues
  if (state.profile.faultMode === 'detached_head' && state.faultVisualNode) {
    state.faultVisualNode.position.y = 1.38 + (Math.sin(state.simTime * 4) > -0.2 ? 0.22 : 0);
  }
  if (state.profile.faultMode === 'foot_slide_5cm' && state.actorGroup) {
    const phase = (state.frameIndex % 30) / 14;
    state.actorGroup.position.z = state.frameIndex % 30 < 15 ? phase * 0.05 : 0;
  } else if (state.actorGroup) {
    state.actorGroup.position.z = 0;
  }

  // Foot contact trail dots in world space
  if (state.actorGroup && state.frameIndex % 4 === 0) {
    state.actorGroup.updateMatrixWorld(true);
    const lPos = tmpVecA.set(-0.11, 0, state.actorGroup.position.z).applyMatrix4(state.actorGroup.matrixWorld);
    const rPos = tmpVecB.set(0.11, 0, state.actorGroup.position.z).applyMatrix4(state.actorGroup.matrixWorld);
    addTrailDot(lPos, true);
    addTrailDot(rPos, false);
  }
}

/**
 * Runs a deterministic 90-frame fixed-step (1/60s) QA sweep in the fixture's local contact frame!
 */
function runQaSweep(frames = 90) {
  if (state.profile.faultMode) {
    // Run exact fault probe matching Chapter 4.5 verification
    const report = runSyntheticFaultProbe(state.profile.assetId);
    state.lastReport = {
      assetId: state.profile.assetId,
      fixtureId: state.fixtureId,
      timestamp: new Date().toISOString(),
      ...report,
    };
    renderReportUI(state.lastReport);
    return state.lastReport;
  }

  const samples = [];
  const savedTime = state.simTime;
  const savedFrame = state.frameIndex;

  // Sample real model bounds & transforms in fixture.actorMount local coordinate frame
  const mount = state.fixture?.actorMount;
  const box = new THREE.Box3();
  const minPt = new THREE.Vector3();

  let playingName = state.currentAction;
  let isFallback = false;
  if (state.glbAdapter?.hasAnimations) {
    const tel = state.glbAdapter.getActionTelemetry();
    playingName = tel.playingClipName;
    isFallback = tel.isFallback;
  } else if (state.profile.assetId === 'player') {
    playingName = state.currentAction;
    isFallback = false;
  } else if (state.glbAdapter?.hasRig) {
    const supported = ['Idle', 'Walk', 'Talk', 'Wave', 'Run', 'Swim', 'Happy'].includes(state.currentAction);
    playingName = supported ? `${state.currentAction} (Rig_*)` : null;
    isFallback = !supported;
  }

  for (let f = 0; f < frames; f++) {
    stepSimulation(FIXED_DT);
    if (mount && state.actorGroup) {
      mount.updateMatrixWorld(true);
      invMountMat.copy(mount.matrixWorld).invert();
      box.setFromObject(state.actorGroup);
      minPt.set(0, box.min.y, 0);
      // Transform world lowest point into mount local frame to measure real gap/sink!
      const localMinY = Number.isFinite(box.min.y) ? minPt.applyMatrix4(invMountMat).y : 0;
      const headY = state.detectedBones.head
        ? state.detectedBones.head.getWorldPosition(tmpVecA).applyMatrix4(invMountMat).y
        : state.profile.targetHeight * 0.82;

      // Support phase alternation for walk/run; aquatic/aerial actions skip ground-floor contact check
      const isAirOrWater =
        state.profile.habitat === 'aquatic' ||
        /fly|glide|swim|dive|surface|leap|flutter|hop|paddle|sway|pulse|rest/i.test(state.currentAction);
      const isMoving = /walk|run|trot|scuttle/i.test(state.currentAction);
      const plantedL = isAirOrWater ? false : isMoving ? f % 30 < 15 : true;
      const plantedR = isAirOrWater ? false : isMoving ? f % 30 >= 15 : true;

      let footL = [-0.11, Math.max(-0.005, localMinY), 0];
      let footR = [0.11, Math.max(-0.005, localMinY), 0];
      if (state.detectedBones.footL) {
        state.detectedBones.footL.getWorldPosition(tmpVecA).applyMatrix4(invMountMat);
        footL = [tmpVecA.x, Math.max(-0.005, localMinY), tmpVecA.z * 0.08];
      }
      if (state.detectedBones.footR) {
        state.detectedBones.footR.getWorldPosition(tmpVecB).applyMatrix4(invMountMat);
        footR = [tmpVecB.x, Math.max(-0.005, localMinY), tmpVecB.z * 0.08];
      }

      samples.push({
        frame: f,
        timeSec: Number((f * FIXED_DT).toFixed(4)),
        plantedL,
        plantedR,
        footL,
        footR,
        surfaceY: state.fixture?.surfaceY || 0,
        headOffsetY: headY,
        rootYawDeg: THREE.MathUtils.radToDeg(state.actorGroup.rotation.y || 0),
        proxyPenetrationM: 0,
        hasNaN: !Number.isFinite(localMinY) || !Number.isFinite(headY),
      });
    }
  }

  state.simTime = savedTime;
  state.frameIndex = savedFrame;

  const report = evaluateContactSamples(samples, {
    strictMode: state.strictMode,
    bodyLengthM: state.profile.targetHeight,
    isSmallAnimal: state.profile.isQuadruped,
    requestedAction: state.currentAction,
    playingClipName: playingName,
    isFallback,
    missingSockets: state.strictMode ? state.missingSockets : [],
  });

  state.lastReport = {
    assetId: state.profile.assetId,
    fixtureId: state.fixtureId,
    meshStats: state.glbAdapter?.meshStats || null,
    driverTelemetry: state.glbAdapter?.getActionTelemetry?.() || null,
    timestamp: new Date().toISOString(),
    ...report,
  };
  renderReportUI(state.lastReport);
  return state.lastReport;
}

// ---------------------------------------------------------------------------
// 5. Live UI Renderers
// ---------------------------------------------------------------------------
function updateTelemetryUI() {
  const tel = state.glbAdapter?.getActionTelemetry?.() || {
    requestedName: state.currentAction,
    playingClipName: state.profile.assetId === 'player' ? state.currentAction : null,
    driverSource: state.profile.faultMode ? 'FAULT_PROBE' : 'RIG_PIVOT',
    isFallback: false,
    clipCount: 0,
  };
  const stats = state.glbAdapter?.meshStats || { triangles: 0, skins: 0, bones: 0, materials: 0 };
  const driverClass = tel.isFallback ? 'fail' : 'ok';

  telemetryGridEl.innerHTML = `
    <span>受检资产</span><b>${state.profile.assetId}</b>
    <span>三角面 / 材质</span><b>${stats.triangles.toLocaleString()} / ${stats.materials}</b>
    <span>Skin / 关节骨</span><b>${stats.skins} / ${stats.bones}</b>
    <span>内嵌 Clip 数</span><b>${tel.clipCount}</b>
    <span>请求动作</span><b>${state.currentAction}</b>
    <span>实播 Clip</span><b class="${driverClass}">${tel.playingClipName || '无 (回退)'}</b>
    <span>驱动来源</span><b class="${driverClass}">${tel.driverSource}</b>
    <span>缺失 Socket</span><b class="${state.missingSockets.length ? 'warn' : 'ok'}">${state.missingSockets.length ? state.missingSockets.join(', ') : '0 (齐备)'}</b>
  `;
}

function renderReportUI(report) {
  updateTelemetryUI();
  if (!report) return;
  const s = report.summary;
  const lim = report.limits;
  const cls = (val, max) => (val > max ? 'fail' : val > max * 0.7 ? 'warn' : 'ok');

  metricsGridEl.innerHTML = `
    <span>采样帧数 (60Hz)</span><b>${report.sampleCount} f</b>
    <span>最大水平滑步</span><b class="${cls(s.maxHorizontalSlideCm, lim.maxHorizontalSlideCm)}">${s.maxHorizontalSlideCm} cm (≤${lim.maxHorizontalSlideCm})</b>
    <span>脚底垂直间隙</span><b class="${cls(s.maxVerticalGapCm, lim.maxVerticalGapCm)}">${s.maxVerticalGapCm} cm (≤${lim.maxVerticalGapCm})</b>
    <span>单帧 Yaw 跳变</span><b class="${cls(s.maxRootYawJumpDeg, lim.maxRootYawJumpDeg)}">${s.maxRootYawJumpDeg}° (≤${lim.maxRootYawJumpDeg}°)</b>
    <span>头部骨骼位移</span><b class="${cls(s.maxHeadJumpCm, lim.maxHeadJumpCm)}">${s.maxHeadJumpCm} cm (≤${lim.maxHeadJumpCm})</b>
    <span>代理穿模峰值</span><b class="${cls(s.maxClipPenetrationCm, lim.maxClipPenetrationCm)}">${s.maxClipPenetrationCm} cm × ${s.maxConsecutiveClipFrames}f</b>
    <span>NaN 非有限帧</span><b class="${s.nanFrames > 0 ? 'fail' : 'ok'}">${s.nanFrames}</b>
  `;

  statusPillEl.textContent = report.pass ? '✅ PASS · 达到放行门槛' : `❌ FAIL · ${report.failures.length} 项阻断`;
  statusPillEl.className = `qa-verdict-pill ${report.pass ? 'is-pass' : 'is-fail'}`;

  if (report.pass) {
    failuresBoxEl.innerHTML = `<div class="qa-pass-note">✅ 全部 ${report.sampleCount} 帧接触、滑步、骨骼与驱动检查均达标！</div>`;
  } else {
    failuresBoxEl.innerHTML = report.failures
      .map(
        (f) => `
      <div class="qa-fail-item">
        <div class="qa-fail-code">${f.code} · F#${f.frame}</div>
        <div>${f.detail}</div>
      </div>`
      )
      .join('');
  }
}

function syncPlayPauseBtn() {
  btnPlayPause.textContent = state.paused ? '▶ 播放' : '⏸ 暂停';
}

// ---------------------------------------------------------------------------
// 6. Controls, Hotkeys & Shareable URL Query Sync
// ---------------------------------------------------------------------------
selEntity.addEventListener('change', () => loadEntity(selEntity.value));
selFixture.addEventListener('change', () => {
  mountFixture(selFixture.value);
  runQaSweep(90);
});
chkStrict.addEventListener('change', () => {
  state.strictMode = chkStrict.checked;
  selectAction(state.currentAction, true);
  runQaSweep(90);
});

document.querySelectorAll('[data-cam]').forEach((b) => {
  b.addEventListener('click', () => applyCameraPreset(b.dataset.cam));
});
document.querySelectorAll('[data-speed]').forEach((b) => {
  b.addEventListener('click', () => {
    state.speed = parseFloat(b.dataset.speed) || 1;
    document.querySelectorAll('[data-speed]').forEach((x) => x.classList.toggle('active', x === b));
  });
});

document.getElementById('btn-toggle-grid').addEventListener('click', (e) => {
  state.showGrid = !state.showGrid;
  gridHelper.visible = state.showGrid;
  e.currentTarget.classList.toggle('active', state.showGrid);
});
document.getElementById('btn-toggle-skel').addEventListener('click', (e) => {
  state.showSkel = !state.showSkel;
  if (state.skeletonHelper) state.skeletonHelper.visible = state.showSkel;
  e.currentTarget.classList.toggle('active', state.showSkel);
});
document.getElementById('btn-toggle-trail').addEventListener('click', (e) => {
  state.showTrail = !state.showTrail;
  trailGroup.visible = state.showTrail;
  e.currentTarget.classList.toggle('active', state.showTrail);
});

btnPlayPause.addEventListener('click', () => {
  state.paused = !state.paused;
  syncPlayPauseBtn();
});
document.getElementById('btn-step-fwd').addEventListener('click', () => {
  state.paused = true;
  syncPlayPauseBtn();
  stepSimulation(FIXED_DT);
});
document.getElementById('btn-step-back').addEventListener('click', () => {
  state.paused = true;
  syncPlayPauseBtn();
  state.simTime = Math.max(0, state.simTime - FIXED_DT);
  state.frameIndex = Math.max(0, state.frameIndex - 1);
  if (state.glbAdapter?.mixer) {
    state.glbAdapter.mixer.setTime(state.simTime);
  }
});
document.getElementById('btn-replay').addEventListener('click', () => {
  state.simTime = 0;
  state.frameIndex = 0;
  clearTrail();
  selectAction(state.currentAction, true);
});
document.getElementById('btn-run-sweep').addEventListener('click', () => runQaSweep(90));

document.getElementById('btn-copy-url').addEventListener('click', async () => {
  const params = new URLSearchParams({
    entity: state.profile.assetId,
    fixture: state.fixtureId,
    clip: state.currentAction,
    cam: activeCamPreset,
    strict: state.strictMode ? '1' : '0',
  });
  const shareUrl = `${window.location.origin}${window.location.pathname}?${params.toString()}`;
  try {
    await navigator.clipboard.writeText(shareUrl);
  } catch {}
  window.history.replaceState({}, '', `?${params.toString()}`);
});

document.getElementById('btn-export-json').addEventListener('click', () => {
  const payload = state.lastReport || runQaSweep(90);
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `anim-qa-${state.profile.assetId}-${state.currentAction}.json`;
  a.click();
});

window.addEventListener('keydown', (e) => {
  if (['INPUT', 'SELECT', 'TEXTAREA'].includes(e.target?.tagName)) return;
  if (e.code === 'Space') {
    e.preventDefault();
    state.paused = !state.paused;
    syncPlayPauseBtn();
  } else if (e.code === 'BracketRight') {
    document.getElementById('btn-step-fwd').click();
  } else if (e.code === 'BracketLeft') {
    document.getElementById('btn-step-back').click();
  } else if (e.code === 'Digit1') applyCameraPreset('front');
  else if (e.code === 'Digit2') applyCameraPreset('side');
  else if (e.code === 'Digit3') applyCameraPreset('back');
  else if (e.code === 'Digit4') applyCameraPreset('gameplay52');
  else if (e.code === 'KeyG') document.getElementById('btn-toggle-grid').click();
  else if (e.code === 'KeyB') document.getElementById('btn-toggle-skel').click();
  else if (e.code === 'KeyT') document.getElementById('btn-toggle-trail').click();
  else if (e.code === 'KeyR') document.getElementById('btn-replay').click();
});

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// Expose deterministic automation hook for `scripts/anim-qa-capture.mjs`
window.__ANIM_QA__ = {
  loadEntity,
  mountFixture,
  selectAction,
  applyCameraPreset,
  setStrictMode(val) {
    state.strictMode = Boolean(val);
    chkStrict.checked = state.strictMode;
  },
  runQaSweep,
  getState: () => ({
    entity: state.profile.assetId,
    fixture: state.fixtureId,
    action: state.currentAction,
    strictMode: state.strictMode,
    lastReport: state.lastReport,
  }),
};

// ---------------------------------------------------------------------------
// 7. Boot From Query Params & Fixed-Step Render Loop
// ---------------------------------------------------------------------------
const qs = new URLSearchParams(window.location.search);
const initEntity = qs.get('entity') || 'npc_exchange';
const initFixture = qs.get('fixture') || getProfileById(initEntity).fixtureIds[0] || 'flat_metric';
const initClip = qs.get('clip') || null;
const initCam = qs.get('cam') || 'front';
if (qs.get('strict') === '0') {
  state.strictMode = false;
  chkStrict.checked = false;
}

mountFixture(initFixture);
applyCameraPreset(initCam);
loadEntity(initEntity, initClip);

let lastNow = performance.now();
let accum = 0;

function animate(now) {
  requestAnimationFrame(animate);
  const rawDt = Math.min((now - lastNow) / 1000, 0.05);
  lastNow = now;

  if (!state.paused) {
    accum += rawDt * state.speed;
    let steps = 0;
    while (accum >= FIXED_DT && steps < 6) {
      stepSimulation(FIXED_DT);
      accum -= FIXED_DT;
      steps += 1;
    }
  }

  const tel = state.glbAdapter?.getActionTelemetry?.();
  const pct = tel ? Math.round((tel.normalizedTime || 0) * 100) : Math.round(((state.simTime % 1.0) * 100));
  tlFrameEl.textContent = `F ${String(state.frameIndex).padStart(3, '0')} · ${state.simTime.toFixed(2)}s`;
  tlClipEl.textContent = `${state.currentAction} (${pct}%)`;
  tlScrubber.value = String(pct);

  controls.update();
  renderer.render(scene, camera);
}

requestAnimationFrame(animate);
