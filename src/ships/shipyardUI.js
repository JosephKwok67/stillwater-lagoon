/**
 * YOIsland (YourOwnIsland) v4.0-alpha — Lazy-Loaded Cozy Storybook Shipyard Modal (`src/ships/shipyardUI.js`)
 *
 * Interactive 0.5m grid editor supporting:
 *  - Lv1 Wood (4×8), Lv2 Copper (6×12), Lv3 Drydock (8×20)
 *  - Layer 0 (base hull/raft/pontoon) & Layer 1 (deck/sail/rudder/cargo/lantern) editing
 *  - All 8 M3 ship modules with material cost & live inventory verification
 *  - Live Mass / Buoyancy / Draft Ratio / Heel / Speed / Turn gauges
 *  - Red launch blocker warning when `d > 1.0` or structural rules fail
 *  - Blueprint save/load, `YOISLAND_SHIP:` share-code export/import, and starter/scout/cargo presets
 */

import './shipyardUI.css';
import {
  SHIP_CELL_SIZE,
  SHIP_MODULES,
  SHIP_MODULES_BY_ID,
  SHIP_MATERIAL_LABELS,
  STARTER_RAFT_BLUEPRINT,
  SCOUT_BOAT_BLUEPRINT,
  CARGO_SHIP_BLUEPRINT,
  getShipyardTierSpec,
} from './shipModules.js';
import { SHIPYARD_UPGRADE_COSTS } from '../sandbox/craftingRecipes.js';
import { getMaterialSpec } from '../sandbox/partRegistry.js';
import {
  createShipGrid,
  computeCostDiff,
  encodeShipBlueprint,
  decodeShipBlueprint,
  normalizeShipDesign,
} from './shipGrid.js';
import { evaluateShipStats } from './shipPhysics.js';

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatMatLabel(matId) {
  const meta = SHIP_MATERIAL_LABELS[matId];
  return meta ? `${meta.icon}${meta.nameZh}` : matId;
}

/**
 * Creates the lazy-loaded Shipyard Modal controller.
 *
 * @param {object} callbacks
 * @param {() => Record<string, number>} [callbacks.getInventory]
 * @param {(materials: Record<string, number>) => boolean|void} [callbacks.onConsumeMaterials]
 * @param {(materials: Record<string, number>) => void} [callbacks.onRefundMaterials]
 * @param {(payload: { blueprint, stats, costDiff }) => void} [callbacks.onLaunchShip]
 * @param {(blueprint: object) => void} [callbacks.onSaveBlueprint]
 * @param {() => Array<object>} [callbacks.getSavedBlueprints]
 * @param {object} [callbacks.initialDesign]
 * @param {number} [callbacks.tier=1]
 * @param {number} [callbacks.cargoMass=0]
 * @param {boolean} [callbacks.freeBuild=false]
 * @param {(msg: { text: string, mood?: string }) => void} [callbacks.showToast]
 */
export function createShipyardUI({
  getInventory = () => ({}),
  getCoins = () => 0,
  getCargoSummary = null,
  onUnloadCargo = null,
  onUpgradeTier = null,
  onOpenCrafting = null,
  onConsumeMaterials = () => true,
  onRefundMaterials = () => {},
  onLaunchShip = () => {},
  onSaveBlueprint = () => {},
  getSavedBlueprints = null,
  initialDesign = STARTER_RAFT_BLUEPRINT,
  tier = 1,
  cargoMass = 0,
  freeBuild = false,
  showToast = null,
} = {}) {
  let currentTier = getShipyardTierSpec(tier).tier;
  let launchedDesign = normalizeShipDesign(initialDesign);
  if (launchedDesign.tier > currentTier) {
    currentTier = launchedDesign.tier;
  }
  let grid = createShipGrid({ ...launchedDesign, tier: currentTier });
  let activeLayer = 0; // 0 = base hull, 1 = deck facilities
  let selectedModuleId = 'wood_hull';
  let eraseMode = false;
  let hoverCell = null; // { gx, gz }
  let statusMessage = '';
  let statusIsError = false;
  let shareCodeValue = '';
  let localSavedBlueprints = [];

  let dialogEl = null;
  let canvasEl = null;

  function toast(text, mood = 'happy') {
    statusMessage = text;
    statusIsError = mood === 'warn' || mood === 'error';
    showToast?.({ text, portrait: 'player', mood });
  }

  function getSavedList() {
    const ext = typeof getSavedBlueprints === 'function' ? getSavedBlueprints() || [] : [];
    const seen = new Set();
    const out = [];
    for (const bp of [...ext, ...localSavedBlueprints]) {
      if (!bp) continue;
      const key = `${bp.name || ''}|${bp.modules?.length || 0}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(normalizeShipDesign(bp));
    }
    return out;
  }

  function readInventory() {
    try {
      return getInventory?.() || {};
    } catch {
      return {};
    }
  }

  function checkInventoryShortfalls(consumeMap, inventory) {
    if (freeBuild) return [];
    const missing = [];
    for (const [matId, needed] of Object.entries(consumeMap || {})) {
      const owned = Number(inventory[matId]) || 0;
      if (owned < needed) {
        missing.push({ matId, needed, owned, short: needed - owned });
      }
    }
    return missing;
  }

  function ensureDialog() {
    if (dialogEl || typeof document === 'undefined') return dialogEl;
    dialogEl = document.getElementById('yoisland-shipyard-dialog');
    if (!dialogEl) {
      dialogEl = document.createElement('dialog');
      dialogEl.id = 'yoisland-shipyard-dialog';
      dialogEl.className = 'shipyard-dialog';
      document.body.appendChild(dialogEl);
    }
    return dialogEl;
  }

  /**
   * Computes crisp cell pixel size so Lv1 (4×8), Lv2 (6×12), and Lv3 (8×20) all fit comfortably.
   */
  function computeCellPx() {
    if (grid.length >= 20) return 22;
    if (grid.length >= 12) return 32;
    return 44;
  }

  /**
   * Draws the interactive 0.5m shipyard grid canvas (Bow top, Stern bottom, Layer 0/1,
   * center symmetry line, stern rudder snap cues, CoM & CoB markers, and hover preview).
   */
  function drawGridCanvas(stats) {
    if (!canvasEl) return;
    const ctx = canvasEl.getContext?.('2d');
    if (!ctx) return;

    const cellPx = computeCellPx();
    const pad = 16;
    const wPx = grid.width * cellPx + pad * 2;
    const hPx = grid.length * cellPx + pad * 2;
    if (canvasEl.width !== wPx || canvasEl.height !== hPx) {
      canvasEl.width = wPx;
      canvasEl.height = hPx;
    }

    ctx.clearRect(0, 0, wPx, hPx);

    // Subtle lagoon water grid backdrop
    ctx.fillStyle = '#D9F0F2';
    ctx.fillRect(pad, pad, grid.width * cellPx, grid.length * cellPx);

    // Coordinate mapping: gx left->right, gz bottom (0=stern) -> top (length-1=bow)
    const toScreenX = (gx) => pad + gx * cellPx;
    const toScreenY = (gz) => pad + (grid.length - 1 - gz) * cellPx;

    // Highlight stern edge cells when placing rudder
    const sternCells = !eraseMode && selectedModuleId === 'rudder' ? grid.getSternEdgeCells() : [];
    const sternSet = new Set(sternCells.map((c) => `${c.gx},${c.gz}`));

    // Draw grid squares
    for (let gz = 0; gz < grid.length; gz++) {
      for (let gx = 0; gx < grid.width; gx++) {
        const x = toScreenX(gx);
        const y = toScreenY(gz);

        if (sternSet.has(`${gx},${gz}`)) {
          ctx.fillStyle = 'rgba(42, 148, 136, 0.25)';
          ctx.fillRect(x, y, cellPx, cellPx);
        }

        ctx.strokeStyle = 'rgba(84, 118, 126, 0.28)';
        ctx.lineWidth = 1;
        ctx.strokeRect(x + 0.5, y + 0.5, cellPx - 1, cellPx - 1);
      }
    }

    // Vertical centerline symmetry guide
    ctx.save();
    ctx.strokeStyle = 'rgba(138, 91, 50, 0.42)';
    ctx.setLineDash([4, 4]);
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(pad + (grid.width * cellPx) / 2, pad - 4);
    ctx.lineTo(pad + (grid.width * cellPx) / 2, pad + grid.length * cellPx + 4);
    ctx.stroke();
    ctx.restore();

    // Draw Layer 0 modules (translucent underlay when editing Layer 1)
    for (const mod of grid.getAllModules()) {
      if (mod.layer !== 0) continue;
      const spec = SHIP_MODULES_BY_ID[mod.moduleId];
      if (!spec) continue;
      const x = toScreenX(mod.gx);
      const y = toScreenY(mod.gz);

      ctx.save();
      ctx.globalAlpha = activeLayer === 1 ? 0.52 : 0.96;
      ctx.fillStyle = spec.colorHex;
      ctx.fillRect(x + 2, y + 2, cellPx - 4, cellPx - 4);
      ctx.strokeStyle = spec.accentHex;
      ctx.lineWidth = 2;
      ctx.strokeRect(x + 3, y + 3, cellPx - 6, cellPx - 6);

      if (activeLayer === 0 || !grid.getModule(mod.gx, mod.gz, 1)) {
        ctx.globalAlpha = activeLayer === 1 ? 0.6 : 1;
        ctx.font = `${Math.max(11, Math.floor(cellPx * 0.46))}px sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(spec.icon, x + cellPx / 2, y + cellPx / 2 + 1);
      }
      ctx.restore();
    }

    // Draw Layer 1 deck / mast / stern modules
    for (const mod of grid.getAllModules()) {
      if (mod.layer !== 1) continue;
      const spec = SHIP_MODULES_BY_ID[mod.moduleId];
      if (!spec) continue;
      const x = toScreenX(mod.gx);
      const y = toScreenY(mod.gz);

      ctx.save();
      ctx.globalAlpha = activeLayer === 1 ? 1.0 : 0.65;
      ctx.fillStyle = spec.colorHex;
      ctx.beginPath();
      ctx.arc(x + cellPx / 2, y + cellPx / 2, cellPx * 0.36, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = spec.accentHex;
      ctx.stroke();

      ctx.font = `${Math.max(11, Math.floor(cellPx * 0.44))}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(spec.icon, x + cellPx / 2, y + cellPx / 2 + 1);
      ctx.restore();
    }

    // Hover placement/erase preview
    if (hoverCell && hoverCell.gx >= 0 && hoverCell.gx < grid.width && hoverCell.gz >= 0 && hoverCell.gz < grid.length) {
      let gx = hoverCell.gx;
      let gz = hoverCell.gz;
      let valid = true;

      if (!eraseMode) {
        if (selectedModuleId === 'rudder') {
          const snapped = grid.snapRudderCoord(gx);
          if (snapped) {
            gx = snapped.gx;
            gz = snapped.gz;
          }
        }
        valid = grid.canPlaceModule(gx, gz, selectedModuleId).ok;
      }

      const x = toScreenX(gx);
      const y = toScreenY(gz);
      ctx.save();
      ctx.fillStyle = eraseMode
        ? 'rgba(200, 65, 48, 0.28)'
        : valid
          ? 'rgba(38, 152, 134, 0.32)'
          : 'rgba(210, 48, 34, 0.34)';
      ctx.strokeStyle = eraseMode ? '#B83424' : valid ? '#1D746A' : '#B82B1D';
      ctx.lineWidth = 2.2;
      ctx.fillRect(x + 1, y + 1, cellPx - 2, cellPx - 2);
      ctx.strokeRect(x + 1.5, y + 1.5, cellPx - 3, cellPx - 3);
      ctx.restore();
    }

    // Center of Buoyancy (teal ring) & Center of Mass (coral dot) indicators
    if (stats.totalBuoyancy > 0) {
      const cobPxX = pad + (stats.centerOfBuoyancy.z / SHIP_CELL_SIZE + 0.5) * cellPx;
      const cobPxY = pad + (grid.length - 1 - stats.centerOfBuoyancy.x / SHIP_CELL_SIZE + 0.5) * cellPx;
      ctx.save();
      ctx.strokeStyle = '#176E66';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(cobPxX, cobPxY, 6, 0, Math.PI * 2);
      ctx.stroke();

      const comPxX = pad + (stats.centerOfMass.z / SHIP_CELL_SIZE + 0.5) * cellPx;
      const comPxY = pad + (grid.length - 1 - stats.centerOfMass.x / SHIP_CELL_SIZE + 0.5) * cellPx;
      ctx.fillStyle = stats.heelPenaltyActive ? '#D12617' : '#C84B34';
      ctx.beginPath();
      ctx.arc(comPxX, comPxY, 4.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  function pointerToGridCell(ev) {
    if (!canvasEl) return null;
    const rect = canvasEl.getBoundingClientRect();
    const scaleX = canvasEl.width / Math.max(1, rect.width);
    const scaleY = canvasEl.height / Math.max(1, rect.height);
    const px = (ev.clientX - rect.left) * scaleX;
    const py = (ev.clientY - rect.top) * scaleY;
    const cellPx = computeCellPx();
    const pad = 16;
    const gx = Math.floor((px - pad) / cellPx);
    const rowFromTop = Math.floor((py - pad) / cellPx);
    const gz = grid.length - 1 - rowFromTop;
    if (gx < 0 || gx >= grid.width || gz < 0 || gz >= grid.length) return null;
    return { gx, gz };
  }

  function getHoverHintText() {
    if (!hoverCell) {
      return eraseMode
        ? '橡皮擦模式：点击任意格拆除（100% 返还材料）'
        : `左键放置【${SHIP_MODULES_BY_ID[selectedModuleId]?.nameZh || selectedModuleId}】 · 右键拆除`;
    }
    const { gx, gz } = hoverCell;
    if (eraseMode) {
      const target = grid.getModule(gx, gz, activeLayer) || grid.getModule(gx, gz, 0);
      return target
        ? `点击拆除 (${gx}, ${gz}) 上的【${SHIP_MODULES_BY_ID[target.moduleId]?.nameZh}】`
        : `网格 (${gx}, ${gz}) 为空`;
    }
    let checkGx = gx;
    let checkGz = gz;
    let snapNote = '';
    if (selectedModuleId === 'rudder') {
      const snapped = grid.snapRudderCoord(gx);
      if (snapped) {
        checkGx = snapped.gx;
        checkGz = snapped.gz;
        if (snapped.gx !== gx || snapped.gz !== gz) {
          snapNote = `（自动吸附船尾 ${checkGx},${checkGz}）`;
        }
      }
    }
    const check = grid.canPlaceModule(checkGx, checkGz, selectedModuleId);
    if (!check.ok) {
      return { text: `⛔ ${check.reason}`, invalid: true };
    }
    return {
      text: `✅ 可在 (${checkGx}, ${checkGz}) 放置【${SHIP_MODULES_BY_ID[selectedModuleId]?.nameZh}】${snapNote}`,
      invalid: false,
    };
  }

  function render() {
    const dlg = ensureDialog();
    if (!dlg) return;

    const tierSpec = getShipyardTierSpec(grid.tier);
    const liveCargo = typeof getCargoSummary === 'function' ? getCargoSummary(evaluateShipStats(grid, 0).cargoCapacity) : null;
    const effectiveCargoMass = liveCargo ? liveCargo.totalMass : cargoMass;
    const stats = evaluateShipStats(grid, effectiveCargoMass);
    const costDiff = computeCostDiff(launchedDesign, grid.toBlueprint());
    const inventory = readInventory();
    const coins = Number(typeof getCoins === 'function' ? getCoins() : 0) || 0;
    const shortfalls = checkInventoryShortfalls(costDiff.consume, inventory);
    const savedList = getSavedList();

    const nextTierSpec = SHIPYARD_UPGRADE_COSTS[grid.tier + 1] || null;
    let upgradeBtnHtml = '';
    if (nextTierSpec && typeof onUpgradeTier === 'function') {
      const matStr = nextTierSpec.materials
        .map((m) => `${getMaterialSpec(m.itemId)?.nameZh || m.itemId}×${m.count}`)
        .join(' ');
      const canUp =
        coins >= nextTierSpec.coins &&
        nextTierSpec.materials.every((m) => (Number(inventory[m.itemId]) || 0) >= m.count);
      upgradeBtnHtml = `<button type="button" class="sy-pill-btn ${canUp ? 'active' : ''}" data-action="upgrade-tier" title="需：${escapeHtml(matStr)} + ${nextTierSpec.coins} 贝币">⬆️ 升级 Lv.${nextTierSpec.tier} (${escapeHtml(matStr)} · 🪙${nextTierSpec.coins})</button>`;
    }

    const draftPct = Number.isFinite(stats.draftRatio)
      ? Math.min(100, Math.round(stats.draftRatio * 100))
      : 100;
    const draftClass =
      stats.draftRatio > 1.0
        ? 'draft-sink'
        : stats.overloaded
          ? 'draft-overload'
          : stats.underballasted
            ? 'draft-light'
            : '';

    const speedPct = Math.min(100, Math.round((stats.estMaxSpeed / 6.0) * 100));
    const turnPct = Math.min(100, Math.round((stats.estTurnRate / 2.2) * 100));

    const paletteHtml = SHIP_MODULES.map((m) => {
      const isSelected = !eraseMode && selectedModuleId === m.id;
      const layerMismatch = m.layer !== activeLayer;
      const matsHtml = Object.entries(m.materials)
        .map(([matId, qty]) => {
          const owned = Number(inventory[matId]) || 0;
          const isShort = !freeBuild && owned < qty;
          return `<span class="sy-mat-chip ${isShort ? 'short' : ''}">${formatMatLabel(matId)} ${qty}${freeBuild ? '' : `/${owned}`}</span>`;
        })
        .join('');
      const statParts = [`重${m.mass}`];
      if (m.buoyancy > 0) statParts.push(`浮+${m.buoyancy}`);
      if (m.thrust > 0) statParts.push(`推+${m.thrust}`);
      if (m.sailArea > 0) statParts.push(`帆+${m.sailArea}`);
      if (m.turnPower > 0) statParts.push(`舵+${m.turnPower}`);
      if (m.cargoSlots > 0) statParts.push(`货+${m.cargoSlots}`);
      if (m.lightRadius > 0) statParts.push(`光${m.lightRadius}m`);

      return `
        <button type="button" class="sy-mod-card ${isSelected ? 'selected' : ''} ${layerMismatch ? 'dimmed' : ''}" data-select-mod="${m.id}" title="${escapeHtml(m.descZh)}">
          <div class="sy-mod-top">
            <span class="sy-mod-name">${m.icon} ${escapeHtml(m.nameZh)}</span>
            <span class="sy-mod-layer-tag">${m.layer === 0 ? '底层 L0' : '甲板 L1'}</span>
          </div>
          <div class="sy-mod-stats">${statParts.join(' · ')}</div>
          <div class="sy-mod-mats">${matsHtml}</div>
        </button>`;
    }).join('');

    const blockersHtml =
      !stats.canLaunch || stats.launchBlockReasons.length > 0
        ? `<div class="sy-blocker-banner" data-role="launch-blocker">⛔ 无法下水：${stats.launchBlockReasons
            .map((r) => `<div>• ${escapeHtml(r)}</div>`)
            .join('')}</div>`
        : '';

    const warningsHtml =
      stats.canLaunch && stats.warnings.length > 0
        ? `<div class="sy-warning-banner">${stats.warnings
            .map((w) => `<div>⚠️ ${escapeHtml(w)}</div>`)
            .join('')}</div>`
        : '';

    const consumeEntries = Object.entries(costDiff.consume);
    const refundEntries = Object.entries(costDiff.refund);
    const costLines = [];
    if (consumeEntries.length > 0) {
      costLines.push(
        `消耗：${consumeEntries
          .map(([k, v]) => `${formatMatLabel(k)}×${v}`)
          .join('、')}`
      );
    }
    if (refundEntries.length > 0) {
      costLines.push(
        `返还（100%）：${refundEntries
          .map(([k, v]) => `${formatMatLabel(k)}×${v}`)
          .join('、')}`
      );
    }
    if (costLines.length === 0) {
      costLines.push('材料无增减（与当前船只相同）');
    }
    if (shortfalls.length > 0) {
      costLines.push(
        `<span style="color:#B42C1C;font-weight:800;">缺少：${shortfalls
          .map((s) => `${formatMatLabel(s.matId)}×${s.short}`)
          .join('、')}</span>`
      );
    }

    const savedOptionsHtml =
      savedList.length > 0
        ? savedList
            .map(
              (bp, idx) =>
                `<option value="${idx}">${escapeHtml(bp.name)} (${bp.modules.length}块 · Lv${bp.tier})</option>`
            )
            .join('')
        : '<option value="">（暂无已存蓝图）</option>';

    const canPressLaunch = stats.canLaunch && shortfalls.length === 0;
    const hint = getHoverHintText();
    const hintText = typeof hint === 'string' ? hint : hint.text;
    const hintInvalid = typeof hint === 'object' && hint.invalid;

    dlg.innerHTML = `
      <div class="sy-shell">
        <header class="sy-header">
          <div class="sy-title-group">
            <span class="sy-title">⚓ YOIsland 造船台</span>
            <span class="sy-tier-badge">${escapeHtml(tierSpec.nameZh)} · ${tierSpec.width}×${tierSpec.length} (0.5m)</span>
            <input type="text" class="sy-name-input" data-role="ship-name" maxlength="20" value="${escapeHtml(grid.name)}" placeholder="为爱船起名…" />
            ${upgradeBtnHtml}
            ${typeof onOpenCrafting === 'function' ? '<button type="button" class="sy-pill-btn" data-action="open-crafting">🪚 工坊加工</button>' : ''}
          </div>
          <button type="button" class="sy-close-btn" data-action="close" aria-label="关闭造船台">×</button>
        </header>

        <div class="sy-toolbar">
          <div class="sy-layer-tabs">
            <button type="button" class="sy-pill-btn ${activeLayer === 0 && !eraseMode ? 'active' : ''}" data-layer="0">🪵 第 0 层：底层船体</button>
            <button type="button" class="sy-pill-btn ${activeLayer === 1 && !eraseMode ? 'active' : ''}" data-layer="1">⛵ 第 1 层：甲板设施</button>
            <button type="button" class="sy-pill-btn danger-outline ${eraseMode ? 'active' : ''}" data-action="toggle-erase">🧹 拆除</button>
          </div>
          <div class="sy-template-btns">
            <button type="button" class="sy-pill-btn" data-template="starter_raft">🪵 初始木筏</button>
            <button type="button" class="sy-pill-btn" data-template="scout_boat">⛵ 探险艇模板</button>
            <button type="button" class="sy-pill-btn" data-template="cargo_ship">📦 货轮模板</button>
            <button type="button" class="sy-pill-btn danger-outline" data-action="clear-grid">清空</button>
          </div>
        </div>

        <div class="sy-body">
          <section class="sy-panel">
            <div class="sy-panel-title">
              <span>🧩 船只模块（8 种）</span>
              <span>点击选用</span>
            </div>
            <div class="sy-palette-list">${paletteHtml}</div>
          </section>

          <section class="sy-canvas-col">
            <div class="sy-canvas-frame">
              <div class="sy-compass-label">▲ 船头 BOW (+X)</div>
              <canvas class="sy-grid-canvas" data-role="grid-canvas"></canvas>
              <div class="sy-compass-label">▼ 船尾 STERN (-X · 舵吸附边缘)</div>
            </div>
            <div class="sy-hover-hint ${hintInvalid ? 'invalid' : ''}" data-role="hover-hint">${escapeHtml(hintText)}</div>
            <div class="sy-legend-row">
              <span>◎ 青环 = 浮心 CoB</span>
              <span>● 珊瑚点 = 重心 CoM</span>
              <span>左键放置 · 右键拆除</span>
            </div>
          </section>

          <section class="sy-panel">
            <div class="sy-panel-title">
              <span>📊 实时浮力与航行参数</span>
              <span>${stats.moduleCount} 格</span>
            </div>

            ${blockersHtml}
            ${warningsHtml}

            <div class="sy-gauge">
              <div class="sy-gauge-head">
                <span>吃水比 d = M / B</span>
                <span>${Number.isFinite(stats.draftRatio) ? stats.draftRatio.toFixed(2) : '∞'} (${stats.totalMass}/${stats.totalBuoyancy})</span>
              </div>
              <div class="sy-bar-track">
                <div class="sy-bar-fill ${draftClass}" style="width:${draftPct}%"></div>
              </div>
            </div>

            <div class="sy-gauge">
              <div class="sy-gauge-head">
                <span>预估顺风航速</span>
                <span>${stats.estMaxSpeed.toFixed(2)} 节</span>
              </div>
              <div class="sy-bar-track">
                <div class="sy-bar-fill speed" style="width:${speedPct}%"></div>
              </div>
            </div>

            <div class="sy-gauge">
              <div class="sy-gauge-head">
                <span>转向灵巧 ω</span>
                <span>${stats.estTurnRate.toFixed(2)} rad/s</span>
              </div>
              <div class="sy-bar-track">
                <div class="sy-bar-fill turn" style="width:${turnPct}%"></div>
              </div>
            </div>

            <div class="sy-stat-grid">
              <div class="sy-stat-box">
                <div class="sy-stat-k">左右倾斜</div>
                <div class="sy-stat-v ${stats.heelPenaltyActive ? 'alert' : ''}">${stats.lateralImbalanceDeg >= 0 ? '+' : ''}${stats.lateralImbalanceDeg.toFixed(1)}°</div>
              </div>
              <div class="sy-stat-box">
                <div class="sy-stat-k">货箱实载 / 容量</div>
                <div class="sy-stat-v">📦 ${liveCargo ? `${liveCargo.usedSlots}/${stats.cargoCapacity}` : `${stats.cargoCapacity}`} 格${liveCargo && liveCargo.totalMass > 0 ? ` (${liveCargo.totalMass.toFixed(1)}t)` : ''}</div>
              </div>
              <div class="sy-stat-box">
                <div class="sy-stat-k">帆面积 / 划桨</div>
                <div class="sy-stat-v">⛵ ${stats.sailArea} / 🚣 ${stats.oarThrust}</div>
              </div>
              <div class="sy-stat-box">
                <div class="sy-stat-k">长宽比 L/W</div>
                <div class="sy-stat-v">${stats.aspectRatio.toFixed(2)}</div>
              </div>
            </div>

            <div class="sy-cost-summary">${costLines.join('<br/>')}</div>
            ${liveCargo && liveCargo.totalItems > 0 && typeof onUnloadCargo === 'function' ? `<button type="button" class="sy-pill-btn" style="width:100%;margin-bottom:6px;" data-action="unload-cargo">📥 一键卸下船舱货物至背包（共 ${liveCargo.totalItems} 件 · ${liveCargo.totalMass.toFixed(1)}t）</button>` : ''}

            <button type="button" class="sy-launch-btn" data-action="launch" ${canPressLaunch ? '' : 'disabled'}>
              ${stats.canLaunch ? (shortfalls.length > 0 ? '材料不足，无法下水' : '🚢 确认建造并下水启航') : '⛔ 太重或结构异常，无法下水'}
            </button>

            <div class="sy-blueprint-box">
              <div class="sy-bp-row">
                <button type="button" class="sy-pill-btn" data-action="save-bp">💾 保存蓝图</button>
                <select class="sy-bp-select" data-role="saved-bp-select">${savedOptionsHtml}</select>
                <button type="button" class="sy-pill-btn" data-action="load-bp">载入</button>
              </div>
              <div class="sy-bp-row">
                <input type="text" class="sy-share-input" data-role="share-code-input" value="${escapeHtml(shareCodeValue)}" placeholder="YOISLAND_SHIP: 蓝图分享码…" />
              </div>
              <div class="sy-bp-row">
                <button type="button" class="sy-pill-btn" data-action="export-code">📋 生成分享码</button>
                <button type="button" class="sy-pill-btn" data-action="import-code">📥 导入分享码</button>
              </div>
              <div class="sy-status-msg ${statusIsError ? 'err' : ''}" data-role="status-msg">${escapeHtml(statusMessage)}</div>
            </div>
          </section>
        </div>
      </div>
    `;

    canvasEl = dlg.querySelector('[data-role="grid-canvas"]');
    drawGridCanvas(stats);
    bindDialogEvents(dlg, stats, costDiff, shortfalls);
  }

  function bindDialogEvents(dlg, stats, costDiff, shortfalls) {
    dlg.querySelector('[data-action="close"]')?.addEventListener('click', close);

    const nameInput = dlg.querySelector('[data-role="ship-name"]');
    nameInput?.addEventListener('change', (e) => {
      grid.setName(e.target.value);
      render();
    });

    dlg.querySelectorAll('[data-layer]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeLayer = Number(btn.dataset.layer);
        eraseMode = false;
        const curSpec = SHIP_MODULES_BY_ID[selectedModuleId];
        if (!curSpec || curSpec.layer !== activeLayer) {
          const first = SHIP_MODULES.find((m) => m.layer === activeLayer);
          if (first) selectedModuleId = first.id;
        }
        render();
      });
    });

    dlg.querySelector('[data-action="toggle-erase"]')?.addEventListener('click', () => {
      eraseMode = !eraseMode;
      render();
    });

    dlg.querySelectorAll('[data-select-mod]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const modId = btn.dataset.selectMod;
        const spec = SHIP_MODULES_BY_ID[modId];
        if (!spec) return;
        selectedModuleId = modId;
        activeLayer = spec.layer;
        eraseMode = false;
        render();
      });
    });

    dlg.querySelector('[data-action="upgrade-tier"]')?.addEventListener('click', () => {
      if (typeof onUpgradeTier !== 'function') return;
      const res = onUpgradeTier(grid.tier + 1);
      if (res?.ok) {
        currentTier = res.tier;
        grid = createShipGrid({ ...grid.toBlueprint(), tier: currentTier });
        toast(`🎉 造船台已升级至 Lv.${currentTier}（${getShipyardTierSpec(currentTier).nameZh}）！`, 'happy');
      } else {
        toast('⛔ 升级造船台材料或贝币不足，请先采集硬木/铜钉/黄铜齿轮！', 'warn');
      }
      render();
    });

    dlg.querySelector('[data-action="open-crafting"]')?.addEventListener('click', () => {
      onOpenCrafting?.('workbench');
    });

    dlg.querySelector('[data-action="unload-cargo"]')?.addEventListener('click', () => {
      if (typeof onUnloadCargo !== 'function') return;
      const res = onUnloadCargo();
      if (res?.ok) {
        toast(`📥 已卸下船舱 ${res.totalItems} 件货物至海岛材料包，船体更轻快了！`, 'happy');
      }
      render();
    });

    dlg.querySelectorAll('[data-template]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const key = btn.dataset.template;
        const map = {
          starter_raft: STARTER_RAFT_BLUEPRINT,
          scout_boat: SCOUT_BOAT_BLUEPRINT,
          cargo_ship: CARGO_SHIP_BLUEPRINT,
        };
        const preset = map[key];
        if (!preset) return;
        if (preset.tier > currentTier && !freeBuild) {
          toast(`🔒 【${preset.name}】需要 Lv.${preset.tier} 造船台（当前 Lv.${currentTier}），点击顶部升级按钮解锁！`, 'warn');
          render();
          return;
        }
        const neededTier = Math.max(currentTier, preset.tier);
        grid = createShipGrid({ ...preset, tier: neededTier });
        currentTier = neededTier;
        toast(`已载入模板【${preset.name}】`, 'happy');
        render();
      });
    });

    dlg.querySelector('[data-action="clear-grid"]')?.addEventListener('click', () => {
      grid.clear();
      toast('已清空船台网格', 'happy');
      render();
    });

    if (canvasEl) {
      canvasEl.addEventListener('mousemove', (ev) => {
        const cell = pointerToGridCell(ev);
        const changed =
          (cell?.gx ?? -1) !== (hoverCell?.gx ?? -1) ||
          (cell?.gz ?? -1) !== (hoverCell?.gz ?? -1);
        if (!changed) return;
        hoverCell = cell;
        drawGridCanvas(stats);
        const hintEl = dlg.querySelector('[data-role="hover-hint"]');
        if (hintEl) {
          const hint = getHoverHintText();
          hintEl.textContent = typeof hint === 'string' ? hint : hint.text;
          hintEl.classList.toggle('invalid', typeof hint === 'object' && hint.invalid);
        }
      });

      canvasEl.addEventListener('mouseleave', () => {
        hoverCell = null;
        drawGridCanvas(stats);
      });

      canvasEl.addEventListener('contextmenu', (ev) => {
        ev.preventDefault();
        const cell = pointerToGridCell(ev);
        if (!cell) return;
        const res =
          grid.removeModule(cell.gx, cell.gz, activeLayer).ok
            ? true
            : grid.removeModule(cell.gx, cell.gz, activeLayer === 1 ? 0 : 1).ok;
        if (res) render();
      });

      canvasEl.addEventListener('click', (ev) => {
        const cell = pointerToGridCell(ev);
        if (!cell) return;
        if (eraseMode) {
          const res = grid.removeModule(cell.gx, cell.gz, activeLayer);
          if (!res.ok && activeLayer === 1) {
            grid.removeModule(cell.gx, cell.gz, 0);
          }
          render();
          return;
        }

        const res = grid.placeModule(cell.gx, cell.gz, selectedModuleId, {
          snapRudder: selectedModuleId === 'rudder',
        });
        if (!res.ok) {
          toast(res.reason, 'warn');
        } else {
          statusMessage = '';
          statusIsError = false;
        }
        render();
      });
    }

    dlg.querySelector('[data-action="launch"]')?.addEventListener('click', () => {
      if (!stats.canLaunch || shortfalls.length > 0) return;
      if (!freeBuild && Object.keys(costDiff.consume).length > 0) {
        const consumed = onConsumeMaterials?.(costDiff.consume);
        if (consumed === false) {
          toast('扣除材料失败，请检查背包库存', 'warn');
          render();
          return;
        }
      }
      if (!freeBuild && Object.keys(costDiff.refund).length > 0) {
        onRefundMaterials?.(costDiff.refund);
      }
      const blueprint = grid.toBlueprint();
      launchedDesign = blueprint;
      onLaunchShip?.({ blueprint, stats, costDiff });
      toast(`🚢 【${blueprint.name}】下水成功！`, 'happy');
      close();
    });

    dlg.querySelector('[data-action="save-bp"]')?.addEventListener('click', () => {
      const blueprint = grid.toBlueprint();
      localSavedBlueprints.push(blueprint);
      onSaveBlueprint?.(blueprint);
      toast(`💾 已保存船蓝图【${blueprint.name}】`, 'happy');
      render();
    });

    dlg.querySelector('[data-action="load-bp"]')?.addEventListener('click', () => {
      const sel = dlg.querySelector('[data-role="saved-bp-select"]');
      const idx = Number(sel?.value);
      const list = getSavedList();
      if (!Number.isInteger(idx) || !list[idx]) return;
      const bp = list[idx];
      currentTier = Math.max(currentTier, bp.tier);
      grid = createShipGrid({ ...bp, tier: currentTier });
      toast(`已载入蓝图【${bp.name}】`, 'happy');
      render();
    });

    dlg.querySelector('[data-action="export-code"]')?.addEventListener('click', () => {
      shareCodeValue = encodeShipBlueprint(grid.toBlueprint());
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        navigator.clipboard.writeText(shareCodeValue).catch(() => {});
      }
      toast('📋 已生成 YOISLAND_SHIP: 蓝图分享码', 'happy');
      render();
    });

    dlg.querySelector('[data-action="import-code"]')?.addEventListener('click', () => {
      const inp = dlg.querySelector('[data-role="share-code-input"]');
      const raw = inp?.value || '';
      shareCodeValue = raw;
      const decoded = decodeShipBlueprint(raw);
      if (!decoded.ok) {
        toast(`导入失败：${decoded.error}`, 'error');
        render();
        return;
      }
      currentTier = Math.max(currentTier, decoded.design.tier);
      grid = createShipGrid({ ...decoded.design, tier: currentTier });
      if (!decoded.validation.valid) {
        toast(`已导入蓝图，但存在结构问题：${decoded.validation.errors[0]?.reason || ''}`, 'warn');
      } else {
        toast(`📥 成功导入蓝图【${decoded.design.name}】`, 'happy');
      }
      render();
    });
  }

  function open(opts = {}) {
    if (opts.tier) {
      currentTier = getShipyardTierSpec(opts.tier).tier;
      grid.setTier(currentTier);
    }
    if (opts.design) {
      launchedDesign = normalizeShipDesign(opts.design);
      currentTier = Math.max(currentTier, launchedDesign.tier);
      grid = createShipGrid({ ...launchedDesign, tier: currentTier });
    }
    if (Number.isFinite(opts.cargoMass)) {
      cargoMass = Math.max(0, opts.cargoMass);
    }
    const dlg = ensureDialog();
    render();
    if (dlg && !dlg.open && typeof dlg.showModal === 'function') {
      dlg.showModal();
    }
  }

  function close() {
    if (dialogEl && dialogEl.open && typeof dialogEl.close === 'function') {
      dialogEl.close();
    }
  }

  return {
    open,
    close,
    isOpen: () => Boolean(dialogEl?.open),
    getGrid: () => grid,
    getStats: () => evaluateShipStats(grid, cargoMass),
    loadDesign(design) {
      const norm = normalizeShipDesign(design);
      currentTier = Math.max(currentTier, norm.tier);
      grid = createShipGrid({ ...norm, tier: currentTier });
      if (dialogEl?.open) render();
    },
    setTier(nextTier) {
      currentTier = getShipyardTierSpec(nextTier).tier;
      grid.setTier(currentTier);
      if (dialogEl?.open) render();
    },
    refresh: () => render(),
    destroy() {
      close();
      if (dialogEl?.parentNode) dialogEl.parentNode.removeChild(dialogEl);
      dialogEl = null;
      canvasEl = null;
    },
  };
}
