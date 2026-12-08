/**
 * YOIsland (YourOwnIsland) v4.0-alpha — Lazy-Loaded Cozy Storybook Build Mode UI
 * (`src/sandbox/buildModeUI.js`).
 *
 * Opened on-demand via `C` key or the top-right `建造 C` HUD button (`createLazyPanel`).
 * Features:
 *  - All 9 M2 contraptions + 4 free-build structures from `partRegistry.js` with live material counts
 *  - 60° elevated build camera (`cameraDirector.setMode('build')`) + WASD pan & right-drag orbit
 *  - `R` rotate (N/E/S/W), `Tab` floor-slice toggle (`全部 / Y=0..4`)
 *  - Left-click placement with live 3D ghost preview + Right-click demolish with 100% material refund
 *  - Live hover cell inspector (`buildModeRenderer.inspectCell`) showing water level, power network,
 *    crop status, and chest stock + quick sluice/pump controls & sandbox starter material pouch
 */

import * as THREE from 'three';
import './buildModeUI.css';
import {
  ALL_PARTS,
  DIRECTIONS,
  getDirVector,
  getMaterialSpec,
  getPartSpec,
  rotateOrientation,
} from './partRegistry.js';
import { withdrawAllFromChest } from '../sim/itemTransport.js';

export const BUILD_PART_CATEGORIES = Object.freeze([
  { id: 'all', labelZh: '全部零件' },
  { id: 'structure', labelZh: '基础结构' },
  { id: 'water', labelZh: '水利机关' },
  { id: 'transport', labelZh: '物流箱槽' },
  { id: 'power', labelZh: '风力转力' },
]);

export const BUILD_STARTER_POUCH = Object.freeze({
  wood_log: 6,
  wood_plank: 8,
  bamboo: 8,
  stone: 4,
  seed_flax: 4,
  seed_wheat: 4,
});

const SLICE_CYCLE = Object.freeze([null, 0, 1, 2, 3, 4]);

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function hexToCss(hex) {
  return `#${(Number(hex) & 0xffffff).toString(16).padStart(6, '0')}`;
}

export function filterBuildParts(category = 'all') {
  if (category === 'all') return ALL_PARTS;
  if (category === 'structure') return ALL_PARTS.filter((p) => p.category === 'structure');
  return ALL_PARTS.filter((p) => p.category === 'contraption' && p.subCategory === category);
}

export function createBuildModeUI({
  canvas,
  camera,
  cameraDirector,
  gameState,
  buildGrid,
  buildModeRenderer,
  simScheduler = null,
  floatingOrigin = null,
  getElevationAt = null,
  playerController = null,
  boat = null,
  showToast = null,
  onChunkModified = null,
  onOpenChanged = null,
  onOpenCrafting = null,
} = {}) {
  let isOpenState = false;
  let prevCameraMode = 'boat';
  let activeCategory = 'all';
  let selectedPartId = 'bamboo_channel';
  let orientation = 1; // Default facing East (+X)
  let sliceIdx = 0; // SLICE_CYCLE[0] = null (all layers)
  let hoverCell = null; // { wx, wy, wz, valid, reason }
  let overlayEl = null;

  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const hitTmp = new THREE.Vector3();
  const rayPtA = new THREE.Vector3();
  const rayPtB = new THREE.Vector3();
  const slicePlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

  let rightDownPos = null;

  function toWorldXZ(lx, lz) {
    if (floatingOrigin && typeof floatingOrigin.toWorld === 'function') {
      return floatingOrigin.toWorld(lx, lz);
    }
    return { x: lx, z: lz };
  }

  function sampleElevLocal(lx, lz) {
    if (typeof getElevationAt === 'function') {
      const h = getElevationAt(lx, lz);
      if (Number.isFinite(h)) return h;
    }
    return 0;
  }

  function hasEnoughMaterials(spec) {
    if (!spec?.recipe?.length) return { ok: true, missing: [] };
    const mats = gameState?.getSandboxMaterials?.() || {};
    const missing = [];
    for (const r of spec.recipe) {
      const owned = Number(mats[r.itemId]) || 0;
      if (owned < r.count) {
        missing.push({ itemId: r.itemId, need: r.count, owned });
      }
    }
    return { ok: missing.length === 0, missing };
  }

  function toLocalXZ(wx, wz) {
    if (floatingOrigin && typeof floatingOrigin.toLocal === 'function') {
      return floatingOrigin.toLocal(wx, wz);
    }
    return { x: wx, z: wz };
  }

  function sampleElevWorld(wx, wz) {
    const loc = toLocalXZ(wx + 0.5, wz + 0.5);
    return sampleElevLocal(loc.x, loc.z);
  }

  function hasBuiltDeckSupport(wx, wy, wz) {
    const sameGround = buildGrid.getPart(wx, wy, wz, 'ground');
    if (sameGround && (sameGround.partId === 'wood_pier_tile' || sameGround.partId === 'stone_foundation' || sameGround.partId === 'shipyard_pad')) {
      return true;
    }
    const belowGround = buildGrid.getPart(wx, wy - 1, wz, 'ground');
    if (belowGround && (belowGround.partId === 'wood_pier_tile' || belowGround.partId === 'stone_foundation')) {
      return true;
    }
    const belowBody = buildGrid.getPart(wx, wy - 1, wz, 'body');
    return Boolean(belowBody);
  }

  function checkPlacementAt(wx, wy, wz, partId) {
    const spec = getPartSpec(partId);
    if (!spec) return { valid: false, reason: '未知零件' };
    const layer = spec.layer === 'ground' ? 'ground' : 'body';
    const existing = buildGrid.getPart(wx, wy, wz, layer);
    if (existing) {
      if (
        (existing.partId === 'wood_sluice' && partId === 'wood_sluice') ||
        (existing.partId === 'hand_pump' && partId === 'hand_pump')
      ) {
        return {
          valid: true,
          interactExisting: existing.partId,
          reason: existing.partId === 'wood_sluice' ? '左键点击开关木水闸' : '左键点击手摇水泵 30 秒',
        };
      }
      return { valid: false, reason: `该格已有「${getPartSpec(existing.partId)?.nameZh || existing.partId}」` };
    }

    // Terrain & water support validation (prevents floating tilled soil / chests / channels in deep open sea!)
    const groundY = sampleElevWorld(wx, wz);
    const overWater = groundY < 0.08;
    const supportedByBuild = hasBuiltDeckSupport(wx, wy, wz);
    if (overWater && !spec.canPlaceOnWater && !supportedByBuild) {
      return {
        valid: false,
        reason: `无法直接浮放于水面：请先铺「木栈桥板」或「石基方砖」，或选陆地格`,
      };
    }
    if (spec.id === 'tilled_soil' && groundY < 0.14) {
      return { valid: false, reason: '只能在干燥陆地草坡上自由开垦田地' };
    }
    if (spec.id === 'shipyard_pad' && groundY > 1.35) {
      return { valid: false, reason: '造船台基座需建在靠水海岸线或浅滩边' };
    }

    const matCheck = hasEnoughMaterials(spec);
    if (!matCheck.ok) {
      const missStr = matCheck.missing
        .map((m) => `${getMaterialSpec(m.itemId)?.nameZh || m.itemId}缺${m.need - m.owned}`)
        .join('、');
      return { valid: false, reason: `材料不足：${missStr}（可按 K 在工坊加工或亲手采集）` };
    }
    return { valid: true, reason: '可左键放置' };
  }

  function raycastBuildCell(clientX, clientY) {
    if (!canvas || !camera) return null;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;

    ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(ndc, camera);

    const sliceY = SLICE_CYCLE[sliceIdx];
    const spec = getPartSpec(selectedPartId);
    let hit = false;
    let wy = 0;

    if (sliceY !== null) {
      slicePlane.constant = -sliceY;
      hit = Boolean(raycaster.ray.intersectPlane(slicePlane, hitTmp));
      wy = sliceY;
    } else {
      // Raymarch terrain surface; fallback to water y=0 plane for pier/shipyard tiles
      const maxT = 135;
      const step = 0.85;
      let prevT = 0.5;
      raycaster.ray.at(prevT, rayPtA);
      let prevDiff = rayPtA.y - Math.max(0, sampleElevLocal(rayPtA.x, rayPtA.z));
      for (let t = prevT + step; t <= maxT; t += step) {
        raycaster.ray.at(t, rayPtB);
        const surf = Math.max(0, sampleElevLocal(rayPtB.x, rayPtB.z));
        const diff = rayPtB.y - surf;
        if (diff <= 0 && prevDiff > 0) {
          let lo = prevT;
          let hi = t;
          for (let i = 0; i < 6; i++) {
            const mid = (lo + hi) * 0.5;
            raycaster.ray.at(mid, hitTmp);
            const mh = Math.max(0, sampleElevLocal(hitTmp.x, hitTmp.z));
            if (hitTmp.y - mh > 0) lo = mid;
            else hi = mid;
          }
          raycaster.ray.at((lo + hi) * 0.5, hitTmp);
          const groundY = sampleElevLocal(hitTmp.x, hitTmp.z);
          wy = groundY < 0.15 && spec?.canPlaceOnWater ? 0 : Math.max(0, Math.round(groundY));
          hit = true;
          break;
        }
        prevT = t;
        prevDiff = diff;
      }
      if (!hit) {
        slicePlane.constant = 0;
        hit = Boolean(raycaster.ray.intersectPlane(slicePlane, hitTmp));
        wy = 0;
      }
    }

    if (!hit) return null;
    const worldXZ = toWorldXZ(hitTmp.x, hitTmp.z);
    const wx = Math.floor(worldXZ.x);
    const wz = Math.floor(worldXZ.z);
    const check = checkPlacementAt(wx, wy, wz, selectedPartId);
    return { wx, wy, wz, ...check };
  }

  function updateGhostAndInspector() {
    if (!isOpenState) return;
    if (hoverCell) {
      buildModeRenderer.setGhostPreview({
        visible: true,
        wx: hoverCell.wx,
        wy: hoverCell.wy,
        wz: hoverCell.wz,
        partId: selectedPartId,
        orientation,
        valid: hoverCell.valid,
      });
    } else {
      buildModeRenderer.setGhostPreview({ visible: false });
    }
    renderInspector();
  }

  function ensureOverlay() {
    if (overlayEl || typeof document === 'undefined') return overlayEl;
    overlayEl = document.getElementById('yoisland-build-overlay');
    if (!overlayEl) {
      overlayEl = document.createElement('div');
      overlayEl.id = 'yoisland-build-overlay';
      overlayEl.className = 'build-mode-overlay hidden';
      document.body.appendChild(overlayEl);
    }
    return overlayEl;
  }

  function renderInspector() {
    if (!overlayEl) return;
    const box = overlayEl.querySelector('[data-role="bm-inspector"]');
    if (!box) return;

    if (!hoverCell) {
      box.innerHTML = `
        <div class="bm-inspector-head">
          <span>🔍 格点实时检测</span>
          <span class="bm-coord-badge">移动鼠标选格</span>
        </div>
        <div class="bm-inspect-lines">
          <div class="bm-inspect-empty">将光标移至岛上或水面查看水位、转力网满足率、农田与收集箱库存。</div>
        </div>
      `;
      return;
    }

    const info = buildModeRenderer.inspectCell(hoverCell.wx, hoverCell.wy, hoverCell.wz);
    const linesHtml = info.summaryLinesZh.length
      ? info.summaryLinesZh.map((line) => `<div>• ${escapeHtml(line)}</div>`).join('')
      : '<div class="bm-inspect-empty">当前 1m 格为空地</div>';

    const quickBtns = [];
    if (info.bodyPart?.partId === 'wood_sluice') {
      const openNow = Boolean(info.bodyPart.state?.open);
      quickBtns.push(
        `<button type="button" class="bm-btn bm-btn-teal" data-bm-action="toggle-sluice">${openNow ? '关闭木水闸' : '拉开木水闸放水'}</button>`
      );
    }
    if (info.bodyPart?.partId === 'hand_pump') {
      const curLift = Number(info.bodyPart.state?.liftLayers) || 0;
      const curType = info.bodyPart.state?.waterType === 'seawater' ? '海水' : '淡水';
      quickBtns.push(
        `<button type="button" class="bm-btn bm-btn-teal" data-bm-action="crank-pump">手摇输水 30 秒</button>`,
        `<button type="button" class="bm-btn" data-bm-action="cycle-pump-lift">⬆ 扬程 +${curLift} 层 (0~2 · ${curType})</button>`
      );
    }
    if (info.bodyPart?.partId === 'wind_pump') {
      const curLift = Number(info.bodyPart.state?.liftLayers) || 0;
      const curType = info.bodyPart.state?.waterType === 'seawater' ? '海水' : '淡水';
      quickBtns.push(
        `<button type="button" class="bm-btn" data-bm-action="cycle-pump-lift">⬆ 扬程 +${curLift} 层 (0~4 · ${curType})</button>`
      );
    }
    if (info.bodyPart?.partId === 'collect_chest' && info.chest?.totalItems > 0) {
      quickBtns.push(
        `<button type="button" class="bm-btn bm-btn-teal" data-bm-action="withdraw-chest">📦 取出箱内全部物品 (${info.chest.totalItems} 件)</button>`
      );
    }

    box.innerHTML = `
      <div class="bm-inspector-head">
        <span>🔍 格点实时检测</span>
        <span class="bm-coord-badge">(${info.wx}, Y=${info.wy}, ${info.wz})</span>
      </div>
      <div class="bm-status-pill ${hoverCell.valid ? 'ok' : 'warn'}">${hoverCell.valid ? '✅' : '⛔'} ${escapeHtml(hoverCell.reason)}</div>
      <div class="bm-inspect-lines">${linesHtml}</div>
      ${quickBtns.length ? `<div class="bm-inspect-actions">${quickBtns.join('')}</div>` : ''}
    `;

    box.querySelector('[data-bm-action="toggle-sluice"]')?.addEventListener('click', () => {
      if (!hoverCell || !simScheduler?.waterSim) return;
      const res = simScheduler.waterSim.toggleSluice(hoverCell.wx, hoverCell.wy, hoverCell.wz);
      if (res.ok) {
        buildModeRenderer.syncGridInstances(true);
        showToast?.({ text: res.open ? '💧 木水闸已拉开，水流涌出！' : '🪵 木水闸已闭合截流。', portrait: 'player', mood: 'happy' });
        renderInspector();
      }
    });
    box.querySelector('[data-bm-action="crank-pump"]')?.addEventListener('click', () => {
      if (!hoverCell || !simScheduler?.waterSim) return;
      const res = simScheduler.waterSim.crankHandPump(hoverCell.wx, hoverCell.wy, hoverCell.wz, 30);
      if (res.ok) {
        showToast?.({ text: '💧 手摇水泵启动！持续输出 8 级水源 30 秒！', portrait: 'player', mood: 'happy' });
        renderInspector();
      }
    });
    box.querySelector('[data-bm-action="cycle-pump-lift"]')?.addEventListener('click', () => {
      if (!hoverCell || !simScheduler?.waterSim) return;
      const part = buildGrid.getPart(hoverCell.wx, hoverCell.wy, hoverCell.wz, 'body');
      if (!part) return;
      const maxLift = part.partId === 'wind_pump' ? 4 : 2;
      const nextLift = ((Number(part.state?.liftLayers) || 0) + 1) % (maxLift + 1);
      const res = simScheduler.waterSim.setPumpLift(hoverCell.wx, hoverCell.wy, hoverCell.wz, nextLift);
      if (res.ok) {
        onChunkModified?.(buildGrid.chunkKeyFromWorld(hoverCell.wx, hoverCell.wz));
        showToast?.({ text: `⬆️ 水泵扬程已调至 +${res.liftLayers} 层（向上抽水到 Y=${hoverCell.wy + res.liftLayers}）！`, portrait: 'player', mood: 'happy' });
        renderInspector();
      }
    });
    box.querySelector('[data-bm-action="withdraw-chest"]')?.addEventListener('click', () => {
      if (!hoverCell) return;
      const cell = buildGrid.getCell(hoverCell.wx, hoverCell.wy, hoverCell.wz);
      const res = withdrawAllFromChest(cell);
      if (res.ok) {
        gameState?.refundSandboxMaterials?.(res.items);
        onChunkModified?.(buildGrid.chunkKeyFromWorld(hoverCell.wx, hoverCell.wz));
        const txt = res.items.map((it) => `${getMaterialSpec(it.itemId)?.nameZh || it.itemId}×${it.count}`).join('、');
        showToast?.({ text: `📦 已从收集木箱收取：${txt}`, portrait: 'player', mood: 'happy' });
        renderUI();
      }
    });
  }

  function renderUI() {
    const root = ensureOverlay();
    if (!root) return;

    const dirInfo = getDirVector(orientation);
    const sliceY = SLICE_CYCLE[sliceIdx];
    const sliceLabel = sliceY === null ? '全部层' : `≤ Y=${sliceY}`;
    const mats = gameState?.getSandboxMaterials?.() || {};
    const parts = filterBuildParts(activeCategory);
    const selSpec = getPartSpec(selectedPartId) || ALL_PARTS[0];

    const keyPouchIds = ['wood_log', 'wood_plank', 'bamboo', 'stone', 'flax_cloth', 'copper_nail'];
    const pouchHtml = keyPouchIds
      .map((id) => {
        const spec = getMaterialSpec(id);
        return `<span class="bm-pouch-chip">${escapeHtml(spec?.nameZh || id)} <b>${Number(mats[id]) || 0}</b></span>`;
      })
      .join('');

    const catHtml = BUILD_PART_CATEGORIES.map((c) => {
      const count = filterBuildParts(c.id).length;
      return `<button type="button" class="bm-cat-btn ${activeCategory === c.id ? 'active' : ''}" data-bm-cat="${c.id}">${escapeHtml(c.labelZh)} (${count})</button>`;
    }).join('');

    const cardsHtml = parts
      .map((p) => {
        const isSel = p.id === selectedPartId;
        const swatchColor = hexToCss(p.visual?.colorHex ?? 0xba854d);
        const matsHtml =
          p.recipe && p.recipe.length
            ? p.recipe
                .map((r) => {
                  const owned = Number(mats[r.itemId]) || 0;
                  const short = owned < r.count;
                  const mName = getMaterialSpec(r.itemId)?.nameZh || r.itemId;
                  return `<span class="bm-mat-tag ${short ? 'short' : ''}">${escapeHtml(mName)} ${r.count}/${owned}</span>`;
                })
                .join('')
            : '<span class="bm-mat-tag free">免费开垦</span>';

        return `
          <button type="button" class="bm-part-card ${isSel ? 'selected' : ''}" data-bm-part="${p.id}" title="${escapeHtml(p.descZh)}">
            <div class="bm-part-top">
              <span class="bm-part-name"><span class="bm-swatch" style="background:${swatchColor}"></span>${escapeHtml(p.nameZh)}</span>
              <span class="bm-stage-tag">${escapeHtml(p.unlockStage || 'S1')}</span>
            </div>
            <div class="bm-part-mats">${matsHtml}</div>
          </button>`;
      })
      .join('');

    const giftClaimed = Boolean(gameState?.hasClaimedStarterGift?.());
    root.innerHTML = `
      <div class="bm-topbar">
        <span class="bm-title">🔨 YOIsland 建造模式 <span class="bm-cam-pill">60° 俯视 · 1m 网格</span></span>
        <button type="button" class="bm-btn" data-bm-action="rotate">🧭 朝向：${dirInfo.labelZh} (${dirInfo.name}) <span class="bm-kbd">R</span></button>
        <button type="button" class="bm-btn" data-bm-action="slice">🪜 切层：${sliceLabel} <span class="bm-kbd">Tab</span></button>
        <button type="button" class="bm-btn bm-btn-teal" data-bm-action="open-crafting" title="打开木工工作台、纺车与白崖锻造">🪚 工坊加工 <span class="bm-kbd">K</span></button>
        ${giftClaimed ? '' : '<button type="button" class="bm-btn" data-bm-action="grant-pouch" title="领取老周送给新住户的一次性开荒木料与青竹">🎁 老周开局赠礼</button>'}
        <button type="button" class="bm-btn bm-btn-exit" data-bm-action="close">退出建造 <span class="bm-kbd">C</span></button>
      </div>

      <aside class="bm-inspector" data-role="bm-inspector"></aside>

      <section class="bm-dock">
        <div class="bm-dock-head">
          <div class="bm-cat-tabs">${catHtml}</div>
          <div class="bm-pouch-summary">${pouchHtml}</div>
        </div>
        <div class="bm-parts-grid">${cardsHtml}</div>
        <div class="bm-dock-footer">
          <span class="bm-desc-text">📌 【${escapeHtml(selSpec?.nameZh || '')}】${escapeHtml(selSpec?.descZh || '')}</span>
          <span class="bm-controls-tip">左键放置 · 右键拆除 (100%返还) · 右键拖动旋转 · WASD 平移 · R 旋转 · Tab 切层</span>
        </div>
      </section>
    `;

    root.querySelector('[data-bm-action="rotate"]')?.addEventListener('click', rotateSelected);
    root.querySelector('[data-bm-action="slice"]')?.addEventListener('click', cycleSlice);
    root.querySelector('[data-bm-action="close"]')?.addEventListener('click', close);
    root.querySelector('[data-bm-action="open-crafting"]')?.addEventListener('click', () => {
      onOpenCrafting?.('workbench');
    });
    root.querySelector('[data-bm-action="grant-pouch"]')?.addEventListener('click', () => {
      if (gameState?.hasClaimedStarterGift?.()) {
        showToast?.({ text: '🎁 老周的开局赠礼已领取，其余材料请亲手采集并在工坊加工吧！', portrait: 'npc_artisan', mood: 'neutral' });
        return;
      }
      gameState?.claimStarterGift?.(BUILD_STARTER_POUCH);
      showToast?.({
        text: '🎁 收到老周的开局赠礼（原木/木板/青竹/石块与种子），试试引山泉水浇灌你的第一块田吧！',
        portrait: 'npc_artisan',
        mood: 'happy',
      });
      if (hoverCell) {
        hoverCell = { ...hoverCell, ...checkPlacementAt(hoverCell.wx, hoverCell.wy, hoverCell.wz, selectedPartId) };
      }
      renderUI();
    });

    root.querySelectorAll('[data-bm-cat]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeCategory = btn.dataset.bmCat || 'all';
        renderUI();
      });
    });

    root.querySelectorAll('[data-bm-part]').forEach((btn) => {
      btn.addEventListener('click', () => {
        selectedPartId = btn.dataset.bmPart;
        if (hoverCell) {
          hoverCell = { ...hoverCell, ...checkPlacementAt(hoverCell.wx, hoverCell.wy, hoverCell.wz, selectedPartId) };
        }
        renderUI();
      });
    });

    renderInspector();
    updateGhostAndInspector();
  }

  function rotateSelected() {
    orientation = rotateOrientation(orientation, 1);
    if (isOpenState) renderUI();
  }

  function cycleSlice() {
    sliceIdx = (sliceIdx + 1) % SLICE_CYCLE.length;
    const nextY = SLICE_CYCLE[sliceIdx];
    buildModeRenderer.setSliceY(nextY);
    if (isOpenState) renderUI();
  }

  function handlePointerMove(e) {
    if (!isOpenState) return;
    if (e.target !== canvas) return;
    const hit = raycastBuildCell(e.clientX, e.clientY);
    if (!hit) {
      hoverCell = null;
      updateGhostAndInspector();
      return;
    }
    if (
      !hoverCell ||
      hoverCell.wx !== hit.wx ||
      hoverCell.wy !== hit.wy ||
      hoverCell.wz !== hit.wz ||
      hoverCell.valid !== hit.valid
    ) {
      hoverCell = hit;
      updateGhostAndInspector();
    }
  }

  function handlePointerDown(e) {
    if (!isOpenState || e.target !== canvas) return;
    if (e.button === 2) {
      rightDownPos = { x: e.clientX, y: e.clientY };
      return;
    }
    if (e.button !== 0) return;

    const hit = raycastBuildCell(e.clientX, e.clientY);
    if (!hit) return;
    hoverCell = hit;

    // Quick toggle on existing sluice / hand_pump
    if (hit.interactExisting === 'wood_sluice' && simScheduler?.waterSim) {
      const res = simScheduler.waterSim.toggleSluice(hit.wx, hit.wy, hit.wz);
      if (res.ok) {
        buildModeRenderer.syncGridInstances(true);
        showToast?.({ text: res.open ? '💧 木水闸已拉开！' : '🪵 木水闸已闭合。', portrait: 'player', mood: 'happy' });
        updateGhostAndInspector();
      }
      return;
    }
    if (hit.interactExisting === 'hand_pump' && simScheduler?.waterSim) {
      const res = simScheduler.waterSim.crankHandPump(hit.wx, hit.wy, hit.wz, 30);
      if (res.ok) {
        showToast?.({ text: '💧 手摇水泵已启动（持续 30 秒）！', portrait: 'player', mood: 'happy' });
        updateGhostAndInspector();
      }
      return;
    }

    if (!hit.valid) {
      showToast?.({ text: `⛔ ${hit.reason}`, portrait: 'player', mood: 'neutral' });
      updateGhostAndInspector();
      return;
    }

    const spec = getPartSpec(selectedPartId);
    if (!spec) return;
    if (spec.recipe?.length && !gameState?.consumeSandboxMaterials?.(spec.recipe)) {
      showToast?.({ text: '⛔ 材料不足，请亲手采集并在工坊（K）加工！', portrait: 'player', mood: 'neutral' });
      renderUI();
      return;
    }

    const extraState = {};
    if (spec.id === 'hand_pump' || spec.id === 'wind_pump') {
      // Auto-detect seawater vs freshwater based on elevation / ocean shoreline
      const elevHere = sampleElevWorld(hit.wx, hit.wz);
      extraState.waterType = elevHere <= 0.25 ? 'seawater' : 'freshwater';
      extraState.liftLayers = spec.id === 'wind_pump' ? 1 : 0;
    }

    const placed = buildGrid.placePart(hit.wx, hit.wy, hit.wz, spec.id, { orientation, state: extraState });
    if (!placed.ok) {
      if (spec.recipe?.length) gameState?.refundSandboxMaterials?.(spec.recipe);
      showToast?.({ text: `⛔ 放置失败：${placed.reason}`, portrait: 'player', mood: 'neutral' });
      return;
    }

    buildModeRenderer.syncGridInstances(true);
    onChunkModified?.(placed.chunkKey);
    hoverCell = { ...hit, ...checkPlacementAt(hit.wx, hit.wy, hit.wz, selectedPartId) };
    renderUI();
  }

  function handlePointerUp(e) {
    if (!isOpenState || e.button !== 2 || !rightDownPos) return;
    const dist = Math.hypot(e.clientX - rightDownPos.x, e.clientY - rightDownPos.y);
    rightDownPos = null;
    // Right-drag (> 5px) orbits the 60° camera; crisp right-click demolishes with 100% refund!
    if (dist > 5 || e.target !== canvas) return;

    const hit = raycastBuildCell(e.clientX, e.clientY);
    if (!hit) return;
    const removed = buildGrid.removePart(hit.wx, hit.wy, hit.wz);
    if (!removed.ok) return;

    if (removed.refund?.length) {
      gameState?.refundSandboxMaterials?.(removed.refund);
    }
    if (removed.chestContents?.length) {
      for (const slot of removed.chestContents) {
        if (slot?.itemId && slot?.count > 0) {
          gameState?.addSandboxMaterial?.(slot.itemId, slot.count);
        }
      }
    }
    buildModeRenderer.syncGridInstances(true);
    onChunkModified?.(removed.chunkKey);
    const partName = getPartSpec(removed.removed?.partId)?.nameZh || removed.removed?.partId || '建筑';
    showToast?.({ text: `♻️ 已拆除【${partName}】，100% 材料已返还！`, portrait: 'player', mood: 'happy' });
    hoverCell = { ...hit, ...checkPlacementAt(hit.wx, hit.wy, hit.wz, selectedPartId) };
    renderUI();
  }

  function handleKeyDown(e) {
    if (!isOpenState) return;
    const tag = e.target?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;

    if (e.code === 'KeyR') {
      e.preventDefault();
      e.stopPropagation();
      rotateSelected();
    } else if (e.code === 'Tab') {
      e.preventDefault();
      e.stopPropagation();
      cycleSlice();
    } else if (e.code === 'KeyC' || e.code === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      close();
    }
  }

  if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('keydown', handleKeyDown, true);
  }

  function open() {
    if (isOpenState) return;
    isOpenState = true;
    const curMode = cameraDirector?.state?.mode;
    prevCameraMode =
      curMode && curMode !== 'build' && curMode !== 'shipyard'
        ? curMode
        : gameState?.data?.insideBuildingId
          ? 'indoor'
          : gameState?.data?.playerMode === 'walking'
            ? 'walking'
            : 'boat';

    const focusLocal =
      gameState?.data?.playerMode === 'walking' && playerController?.walkerState?.pos
        ? playerController.walkerState.pos
        : boat?.state?.pos || { x: 0, y: 0, z: 0 };
    const focusWorld = toWorldXZ(focusLocal.x, focusLocal.z);

    cameraDirector?.setMode('build', {
      x: focusLocal.x,
      y: Math.max(0, focusLocal.y || 0),
      z: focusLocal.z,
    });
    buildModeRenderer.setBuildModeActive(true, {
      focusX: focusWorld.x,
      focusY: Math.max(0, Math.floor(focusLocal.y || 0)),
      focusZ: focusWorld.z,
    });

    const root = ensureOverlay();
    root?.classList.remove('hidden');
    if (typeof document !== 'undefined') {
      document.body?.classList.add('yoi-build-mode-active');
    }
    renderUI();
    onOpenChanged?.(true);
  }

  function close() {
    if (!isOpenState) return;
    isOpenState = false;
    hoverCell = null;
    sliceIdx = 0;
    buildModeRenderer.setSliceY(null);
    buildModeRenderer.setBuildModeActive(false);
    overlayEl?.classList.add('hidden');
    if (typeof document !== 'undefined') {
      document.body?.classList.remove('yoi-build-mode-active');
    }
    cameraDirector?.setMode(prevCameraMode);
    onOpenChanged?.(false);
  }

  function destroy() {
    close();
    if (typeof window !== 'undefined' && typeof window.removeEventListener === 'function') {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('keydown', handleKeyDown, true);
    }
    overlayEl?.remove();
    overlayEl = null;
  }

  return {
    open,
    close,
    isOpen: () => isOpenState,
    rotateSelected,
    cycleSlice,
    selectPart(partId) {
      if (getPartSpec(partId)) {
        selectedPartId = partId;
        if (isOpenState) renderUI();
      }
    },
    getState: () => ({
      isOpen: isOpenState,
      selectedPartId,
      orientation,
      sliceY: SLICE_CYCLE[sliceIdx],
      activeCategory,
      hoverCell,
    }),
    refresh: () => {
      if (isOpenState) renderUI();
    },
    destroy,
  };
}
