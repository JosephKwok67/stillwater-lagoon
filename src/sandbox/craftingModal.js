import './craftingModal.css';
import { getMaterialSpec } from './partRegistry.js';
import {
  CRAFTING_STATIONS,
  canCraftRecipe,
  executeCraftRecipe,
  getRecipesByStation,
} from './craftingRecipes.js';

/**
 * YOIsland (YourOwnIsland) v4.0-beta — Lazy-Loaded Storybook Workbench, Spinning Wheel
 * & Whitecliff Blacksmith Crafting Modal (`src/sandbox/craftingModal.js`).
 */

function escapeHtml(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function createCraftingModal({ gameState, showToast = null, onCrafted = null } = {}) {
  let isOpenState = false;
  let activeStation = 'workbench';
  let backdropEl = null;

  function ensureDom() {
    if (backdropEl || typeof document === 'undefined') return backdropEl;
    backdropEl = document.getElementById('yoisland-crafting-backdrop');
    if (!backdropEl) {
      backdropEl = document.createElement('div');
      backdropEl.id = 'yoisland-crafting-backdrop';
      backdropEl.className = 'yoi-craft-backdrop hidden';
      backdropEl.setAttribute('role', 'dialog');
      backdropEl.setAttribute('aria-label', 'YOIsland 工坊加工台');
      backdropEl.addEventListener('click', (e) => {
        if (e.target === backdropEl) close();
      });
      document.body.appendChild(backdropEl);
    }
    return backdropEl;
  }

  function render() {
    const root = ensureDom();
    if (!root) return;

    const mats = gameState?.getSandboxMaterials?.() || {};
    const coins = Number(gameState?.data?.coins) || 0;
    const recipes = getRecipesByStation(activeStation);

    const tabsHtml = CRAFTING_STATIONS.map(
      (st) => `
        <button type="button" class="yoi-craft-tab ${activeStation === st.id ? 'active' : ''}" data-craft-station="${st.id}">
          ${st.icon} ${escapeHtml(st.nameZh)}
        </button>`
    ).join('');

    const summaryIds = ['wood_log', 'wood_plank', 'flax_fiber', 'flax_cloth', 'copper_ore', 'tin_ore', 'brass_gear'];
    const walletHtml = `
      <span class="yoi-craft-chip">🪙 ${coins}</span>
      ${summaryIds
        .map((id) => `<span class="yoi-craft-chip">${escapeHtml(getMaterialSpec(id)?.nameZh || id)} ${Number(mats[id]) || 0}</span>`)
        .join('')}
    `;

    const rowsHtml = recipes
      .map((r) => {
        const c1 = canCraftRecipe(r.id, { materials: mats, coins, times: 1 });
        const c5 = canCraftRecipe(r.id, { materials: mats, coins, times: 5 });
        const outText = (r.outputs || [])
          .map((o) => `${getMaterialSpec(o.itemId)?.nameZh || o.itemId} ×${o.count}`)
          .join(' + ');

        const costTags = [];
        for (const inp of r.inputs || []) {
          const owned = Number(mats[inp.itemId]) || 0;
          const nm = getMaterialSpec(inp.itemId)?.nameZh || inp.itemId;
          costTags.push(
            `<span class="yoi-cost-tag ${owned < inp.count ? 'short' : ''}">${escapeHtml(nm)} ${inp.count}/${owned}</span>`
          );
        }
        if (r.coinCost > 0) {
          costTags.push(
            `<span class="yoi-cost-tag ${coins < r.coinCost ? 'short' : ''}">🪙 ${r.coinCost}</span>`
          );
        }

        return `
          <div class="yoi-recipe-row ${c1.ok ? 'can-craft' : ''}">
            <div class="yoi-recipe-top">
              <span class="yoi-recipe-name">${r.icon} ${escapeHtml(r.nameZh)}</span>
              <span class="yoi-recipe-out">→ ${escapeHtml(outText)}</span>
            </div>
            <div class="yoi-recipe-desc">${escapeHtml(r.descZh)}</div>
            <div class="yoi-recipe-foot">
              <div class="yoi-recipe-costs">${costTags.join('')}</div>
              <div class="yoi-craft-actions">
                <button type="button" class="yoi-craft-btn" data-craft-id="${r.id}" data-craft-times="1" ${c1.ok ? '' : 'disabled'}>制作 ×1</button>
                <button type="button" class="yoi-craft-btn x5" data-craft-id="${r.id}" data-craft-times="5" ${c5.ok ? '' : 'disabled'}>×5</button>
              </div>
            </div>
          </div>`;
      })
      .join('');

    root.innerHTML = `
      <div class="yoi-craft-card">
        <div class="yoi-craft-head">
          <div class="yoi-craft-title">🪚 YOIsland 工坊加工与白崖锻造</div>
          <div class="yoi-craft-wallet">${walletHtml}</div>
          <button type="button" class="yoi-craft-close" data-craft-close aria-label="关闭">✕</button>
        </div>
        <div class="yoi-craft-tabs">${tabsHtml}</div>
        <div class="yoi-craft-body">${rowsHtml}</div>
      </div>
    `;

    root.querySelector('[data-craft-close]')?.addEventListener('click', close);
    root.querySelectorAll('[data-craft-station]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeStation = btn.dataset.craftStation || 'workbench';
        render();
      });
    });
    root.querySelectorAll('[data-craft-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const rid = btn.dataset.craftId;
        const times = Number(btn.dataset.craftTimes) || 1;
        const res = executeCraftRecipe(rid, { gameState, times });
        if (res.ok) {
          const outStr = res.outputs.map((o) => `${o.nameZh}×${o.count}`).join('、');
          showToast?.({
            text: `✨ 加工完成！获得 ${outStr}`,
            portrait: activeStation === 'blacksmith' ? 'npc_artisan' : 'player',
            mood: 'happy',
          });
          onCrafted?.(res);
        } else {
          showToast?.({
            text: '⛔ 材料或贝币不足，先去静水湾或外岛采集吧！',
            portrait: 'player',
            mood: 'neutral',
          });
        }
        render();
      });
    });
  }

  function open(station = 'workbench') {
    if (station && CRAFTING_STATIONS.some((s) => s.id === station)) {
      activeStation = station;
    }
    isOpenState = true;
    const root = ensureDom();
    root?.classList.remove('hidden');
    render();
  }

  function close() {
    if (!isOpenState) return;
    isOpenState = false;
    backdropEl?.classList.add('hidden');
  }

  return {
    open,
    close,
    isOpen: () => isOpenState,
    refresh: () => {
      if (isOpenState) render();
    },
    destroy() {
      close();
      backdropEl?.remove();
      backdropEl = null;
    },
  };
}
