import { GOODS_BY_ID } from '../../data/economyCatalog.js';
import {
  SHIP_SPECS_MODS,
  SHIP_MODS_BY_ID,
  SHIP_CRESTS_BY_ID,
} from '../config/expansionConfig.js';
import {
  getActivePortsCatalog,
  getActiveGoodsCatalog,
  getAnyPortSpec,
  getAnyGoodSpec,
} from '../core/farSeaVoyageEngine.js';

/**
 * 4-Ship Round-Trip Auto-Route Configurator & 3-Slot Shipyard Mods / Sail Crest Workbench
 * (`src/economy/ui/FleetShipyardModal.js`).
 */

const PAUSE_REASON_LABELS = {
  CASH_GUARD: '🛡️ 触及零花钱安全垫，待风停泊',
  LOW_MARGIN: '📉 预计净利低于设定门槛，待价停泊',
  NO_STOCK: '📦 起港暂无匹配货源/库存',
  CAP_REACHED: '🏗️ 目的港仓或同向 8 舱日限已满',
};

const LEG_MODE_LABELS = {
  warehouse_first: '优先清港仓自产货（无则套利）',
  arbitrage: '起港现购高毛利套利',
  restock: '原料补货回本岛（可留仓不卖）',
};

export function renderSailCrestArt(crestId, size = 28) {
  const c = SHIP_CRESTS_BY_ID[crestId] || SHIP_CRESTS_BY_ID.crest_stillwater_wave;
  if (c?.icon) {
    return `<img class="eco-crest-img" src="${c.icon}" width="${size}" height="${size}" alt="${c.nameZh}" loading="lazy" />`;
  }
  return renderSailCrestSvg(crestId, size);
}

export function renderSailCrestSvg(crestId, size = 28) {
  const c = SHIP_CRESTS_BY_ID[crestId] || SHIP_CRESTS_BY_ID.crest_stillwater_wave;
  let glyph = `<path d="M7 18 C11 13, 15 13, 19 18 C22 21, 25 21, 28 17" fill="none" stroke="${c.accent}" stroke-width="2.6" stroke-linecap="round"/><path d="M9 23 C13 19, 17 19, 21 23" fill="none" stroke="${c.accent}" stroke-width="2" stroke-linecap="round"/>`;
  if (c.id === 'crest_sakura_petal') {
    glyph = `<circle cx="18" cy="14" r="3.4" fill="${c.accent}"/><circle cx="13.5" cy="18.5" r="3.4" fill="${c.accent}"/><circle cx="22.5" cy="18.5" r="3.4" fill="${c.accent}"/><circle cx="18" cy="22" r="3.2" fill="${c.accent}"/><circle cx="18" cy="18" r="2.2" fill="#f7c85c"/>`;
  } else if (c.id === 'crest_coral_sun') {
    glyph = `<circle cx="18" cy="18" r="5.5" fill="${c.accent}"/><path d="M18 8V11M18 25V28M8 18H11M25 18H28M11 11L13.2 13.2M22.8 22.8L25 25M25 11L22.8 13.2M13.2 22.8L11 25" stroke="${c.accent}" stroke-width="2" stroke-linecap="round"/>`;
  } else if (c.id === 'crest_whitecliff_anchor') {
    glyph = `<path d="M18 10V25M13 14H23M11 21C11 25 14 27 18 27C22 27 25 25 25 21" fill="none" stroke="${c.accent}" stroke-width="2.4" stroke-linecap="round"/><circle cx="18" cy="9.5" r="2.2" fill="none" stroke="${c.accent}" stroke-width="2"/>`;
  } else if (c.id === 'crest_royal_star') {
    glyph = `<polygon points="18,8 20.5,15 27.5,15 21.8,19.2 23.8,26 18,21.8 12.2,26 14.2,19.2 8.5,15 15.5,15" fill="${c.accent}"/>`;
  } else if (c.id === 'crest_aurora_whale') {
    glyph = `<path d="M9 20 C12 13, 21 12, 26 17 C24 22, 16 24, 9 20 Z" fill="${c.accent}"/><path d="M25 17 L29 13 M25 17 L29 21" stroke="${c.accent}" stroke-width="2.2" stroke-linecap="round"/>`;
  }
  return `<svg class="eco-crest-svg" width="${size}" height="${size}" viewBox="0 0 36 36" aria-hidden="true">
    <circle cx="18" cy="18" r="16" fill="${c.primary}" stroke="#6c411d" stroke-width="2.2"/>
    <circle cx="18" cy="18" r="12.5" fill="none" stroke="rgba(255,250,236,0.45)" stroke-width="1.2" stroke-dasharray="2.5 2"/>
    ${glyph}
  </svg>`;
}

/**
 * Renders the Auto-Route Round-Trip Configuration workbench for all 4 merchant schooners.
 */
export function renderAutoRoutePanel({ econ, economyEngine, selectedShipSlot = 1 }) {
  const ships = econ?.fleet?.ships || [];
  const activeShip = ships.find((s) => s.slot === selectedShipSlot) || ships[0];
  const ext = econ?.merchantFleetExt?.[String(activeShip?.slot || 1)];
  const ar = ext?.autoRoute;
  const hull = SHIP_SPECS_MODS.hullTraits[activeShip?.slot || 1];
  const roundPreview = activeShip?.unlocked ? economyEngine.estimateRoundTrip(activeShip.slot) : null;

  const shipSelectorHtml = ships
    .map((s) => {
      const sExt = econ?.merchantFleetExt?.[String(s.slot)];
      const on = Boolean(sExt?.autoRoute?.enabled);
      const pause = sExt?.autoRoute?.pauseReason;
      return `
        <button class="eco-auto-ship-tab ${s.slot === selectedShipSlot ? 'active' : ''} ${!s.unlocked ? 'locked' : ''}"
          data-act="select-ship" data-slot="${s.slot}" type="button">
          ${renderSailCrestArt(sExt?.mods?.crestId || 'crest_stillwater_wave', 24)}
          <div>
            <div class="eco-auto-ship-name">${s.slot}号 · ${s.nameZh}</div>
            <div class="eco-auto-ship-state">
              ${!s.unlocked ? '未解锁' : on ? (pause ? '🟡 待风停泊' : '🟢 托管中') : '⚪ 手动模式'}
            </div>
          </div>
        </button>
      `;
    })
    .join('');

  if (!activeShip?.unlocked || !ar) {
    return `
      <div class="eco-auto-panel">
        <div class="eco-auto-ship-strip">${shipSelectorHtml}</div>
        <div class="eco-box">
          <div class="eco-muted">请先在「航次调度」中解锁该商船（第 5 天免费交付 1 号商船），即可开启往返自动托管！</div>
        </div>
      </div>
    `;
  }

  const activePorts = getActivePortsCatalog(econ);
  const activeGoods = getActiveGoodsCatalog(econ);
  const rawGoodsOptions = activeGoods.filter((g) => g.category === 'R' || g.category === 'F' || g.category === 'M' || g.tier === 'far');
  const b2aGood = ar.legB2A?.whitelist?.[0] || 'cliff_ore';
  const a2bGood = ar.legA2B?.whitelist?.[0] || '';

  return `
    <div class="eco-auto-panel">
      <div class="eco-auto-ship-strip">${shipSelectorHtml}</div>
      <div class="eco-auto-card">
        <div class="eco-auto-head">
          <div class="eco-auto-title-wrap">
            ${renderSailCrestArt(ext?.mods?.crestId || 'crest_stillwater_wave', 36)}
            <div>
              <div class="eco-auto-title">${activeShip.nameZh} · <span>${hull?.titleZh || '商船'}</span></div>
              <div class="eco-muted">${hull?.descZh || ''}</div>
            </div>
          </div>
          <label class="eco-switch-pill ${ar.enabled ? 'is-on' : ''}">
            <input type="checkbox" data-act="auto-toggle" data-slot="${activeShip.slot}" ${ar.enabled ? 'checked' : ''} />
            <span>${ar.enabled ? '🧭 已开启每日昏市自动往返' : '⏸️ 开启往返自动托管'}</span>
          </label>
        </div>

        ${
          ar.pauseReason
            ? `<div class="eco-pause-banner">${PAUSE_REASON_LABELS[ar.pauseReason] || ar.pauseReason}</div>`
            : ''
        }

        <div class="eco-auto-grid">
          <div class="eco-auto-field">
            <label>起始母港 A</label>
            <select class="eco-select" data-act="auto-field" data-slot="${activeShip.slot}" data-field="portA">
              ${activePorts.map((p) => `<option value="${p.id}" ${p.id === ar.portA ? 'selected' : ''}>${p.nameZh}</option>`).join('')}
            </select>
          </div>
          <div class="eco-auto-field">
            <label>折返外港 B</label>
            <select class="eco-select" data-act="auto-field" data-slot="${activeShip.slot}" data-field="portB">
              ${activePorts.filter((p) => p.id !== ar.portA)
                .map((p) => `<option value="${p.id}" ${p.id === ar.portB ? 'selected' : ''}>${p.nameZh}</option>`)
                .join('')}
            </select>
          </div>
          <div class="eco-auto-field">
            <label>单程最低净利门槛（贝币）</label>
            <input class="eco-num-input wide" type="number" min="0" max="500" step="5"
              data-act="auto-field" data-slot="${activeShip.slot}" data-field="minNetProfit" value="${ar.minNetProfit ?? 10}" />
          </div>
          <div class="eco-auto-field">
            <label>零花钱安全垫（绝不触碰）</label>
            <input class="eco-num-input wide" type="number" min="0" max="5000" step="25"
              data-act="auto-field" data-slot="${activeShip.slot}" data-field="cashReserve" value="${ar.cashReserve ?? 150}" />
          </div>
        </div>

        <div class="eco-legs-grid">
          <div class="eco-leg-box">
            <div class="eco-leg-head">➡️ 去程：${getAnyPortSpec(ar.portA)?.shortZh} → ${getAnyPortSpec(ar.portB)?.shortZh}</div>
            <select class="eco-select" data-act="auto-leg-mode" data-slot="${activeShip.slot}" data-leg="legA2B">
              ${Object.entries(LEG_MODE_LABELS)
                .map(([k, lb]) => `<option value="${k}" ${ar.legA2B?.mode === k ? 'selected' : ''}>${lb}</option>`)
                .join('')}
            </select>
            <select class="eco-select" data-act="auto-leg-wl" data-slot="${activeShip.slot}" data-leg="legA2B">
              <option value="" ${!a2bGood ? 'selected' : ''}>自动精选全部高利商品</option>
              ${activeGoods.map((g) => `<option value="${g.id}" ${a2bGood === g.id ? 'selected' : ''}>限定：${g.nameZh}</option>`).join('')}
            </select>
            <div class="eco-leg-preview">
              ${
                roundPreview?.legA2B?.ok
                  ? `预估装运 <b>${getAnyGoodSpec(roundPreview.legA2B.items[0].goodId)?.nameZh}×${roundPreview.legA2B.items[0].qty}</b> · 净利 <b class="pos">+${roundPreview.legA2B.est.estimatedNetProfit}</b>`
                  : `<span class="eco-muted">当前待风：${PAUSE_REASON_LABELS[roundPreview?.legA2B?.pauseReason] || '暂无匹配货单'}</span>`
              }
            </div>
          </div>

          <div class="eco-leg-box">
            <div class="eco-leg-head">⬅️ 回程：${getAnyPortSpec(ar.portB)?.shortZh} → ${getAnyPortSpec(ar.portA)?.shortZh}</div>
            <select class="eco-select" data-act="auto-leg-mode" data-slot="${activeShip.slot}" data-leg="legB2A">
              ${Object.entries(LEG_MODE_LABELS)
                .map(([k, lb]) => `<option value="${k}" ${ar.legB2A?.mode === k ? 'selected' : ''}>${lb}</option>`)
                .join('')}
            </select>
            <select class="eco-select" data-act="auto-leg-wl" data-slot="${activeShip.slot}" data-leg="legB2A">
              <option value="" ${!ar.legB2A?.whitelist?.length ? 'selected' : ''}>自动精选全部商品</option>
              ${rawGoodsOptions
                .map((g) => `<option value="${g.id}" ${b2aGood === g.id ? 'selected' : ''}>限定：${g.nameZh}</option>`)
                .join('')}
            </select>
            <label class="eco-check-inline">
              <input type="checkbox" data-act="auto-leg-keep" data-slot="${activeShip.slot}" data-leg="legB2A" ${ar.legB2A?.keepInWarehouse ? 'checked' : ''} />
              补货抵港保留在港仓（不自动卖出）
            </label>
            <div class="eco-leg-preview">
              ${
                roundPreview?.legB2A?.ok
                  ? `预估装运 <b>${getAnyGoodSpec(roundPreview.legB2A.items[0].goodId)?.nameZh}×${roundPreview.legB2A.items[0].qty}</b> · 需现 ${roundPreview.legB2A.est.cashRequired} 贝币`
                  : `<span class="eco-muted">当前待风：${PAUSE_REASON_LABELS[roundPreview?.legB2A?.pauseReason] || '暂无匹配货单'}</span>`
              }
            </div>
          </div>
        </div>
      </div>
    </div>
  `;
}

/**
 * Renders the 3-Slot Ship Modification & Watercolor Sail Crest Shipyard Workbench.
 */
export function renderShipyardModsPanel({ econ, economyEngine, selectedShipSlot = 1 }) {
  const ships = econ?.fleet?.ships || [];
  const activeShip = ships.find((s) => s.slot === selectedShipSlot) || ships[0];
  const ext = econ?.merchantFleetExt?.[String(activeShip?.slot || 1)];
  const mods = ext?.mods || {};
  const unlockedMods = new Set(econ?.unlockedMods || []);
  const unlockedCrests = new Set(econ?.unlockedCrests || ['crest_stillwater_wave']);
  const availCash = economyEngine.getAvailableCash();

  const shipSelectorHtml = ships
    .map((s) => {
      const sExt = econ?.merchantFleetExt?.[String(s.slot)];
      return `
        <button class="eco-auto-ship-tab ${s.slot === selectedShipSlot ? 'active' : ''}"
          data-act="select-ship" data-slot="${s.slot}" type="button">
          ${renderSailCrestArt(sExt?.mods?.crestId || 'crest_stillwater_wave', 24)}
          <div>
            <div class="eco-auto-ship-name">${s.slot}号 · ${s.nameZh}</div>
            <div class="eco-auto-ship-state">${s.unlocked ? '可换装' : '未解锁'}</div>
          </div>
        </button>
      `;
    })
    .join('');

  const curSail = mods.sailModId ? SHIP_MODS_BY_ID[mods.sailModId]?.nameZh : '未装配';
  const curHold = mods.holdModId ? SHIP_MODS_BY_ID[mods.holdModId]?.nameZh : '未装配';
  const curCrest = SHIP_CRESTS_BY_ID[mods.crestId || 'crest_stillwater_wave']?.nameZh || '静水碧波徽';

  const modCardsHtml = SHIP_SPECS_MODS.mods
    .map((m) => {
      const owned = unlockedMods.has(m.id);
      const equipped = mods.sailModId === m.id || mods.holdModId === m.id;
      const matText = Object.entries(m.goods || {})
        .map(([gid, qty]) => {
          const have = economyEngine.getWarehouseAvailableQty('stillwater', gid);
          return `<span class="${have >= qty ? 'pos' : 'neg'}">${GOODS_BY_ID[gid]?.nameZh} ${have}/${qty}</span>`;
        })
        .join(' · ');
      const canCraft =
        !owned &&
        availCash >= m.coins &&
        Object.entries(m.goods || {}).every(([gid, qty]) => economyEngine.getWarehouseAvailableQty('stillwater', gid) >= qty);

      return `
        <div class="eco-mod-card ${equipped ? 'is-equipped' : ''}">
          <div class="eco-mod-top">
            ${m.icon ? `<img class="eco-mod-icon" src="${m.icon}" alt="${m.nameZh}" loading="lazy" />` : ''}
            <div>
              <span class="eco-mod-slot-tag">${m.slot === 'sail' ? '主帆槽' : '货舱槽'}</span>
              <b>${m.nameZh}</b>
            </div>
          </div>
          <div class="eco-mod-desc">${m.descZh}</div>
          <div class="eco-mod-foot">
            ${
              owned
                ? `<span class="pos">✅ 已打造</span>
                   <button class="${equipped ? 'eco-warn-btn' : 'eco-primary-btn'}"
                     data-act="equip-mod" data-slot="${activeShip.slot}" data-kind="${m.slot}" data-mod="${equipped ? '' : m.id}">
                     ${equipped ? '卸下' : `装配至 ${activeShip.slot} 号船`}
                   </button>`
                : `<div class="eco-mod-cost">💰 ${m.coins} · ${matText}</div>
                   <button class="eco-soft-btn" data-act="craft-mod" data-mod="${m.id}" ${canCraft ? '' : 'disabled'}>打造改装件</button>`
            }
          </div>
        </div>
      `;
    })
    .join('');

  const crestCardsHtml = SHIP_SPECS_MODS.crests
    .map((c) => {
      const owned = unlockedCrests.has(c.id);
      const equipped = (mods.crestId || 'crest_stillwater_wave') === c.id;
      return `
        <button type="button" class="eco-crest-chip ${equipped ? 'active' : ''} ${owned ? '' : 'locked'}"
          data-act="equip-mod" data-slot="${activeShip.slot}" data-kind="crest" data-mod="${c.id}" ${owned ? '' : 'disabled'}>
          ${renderSailCrestArt(c.id, 34)}
          <span>${c.nameZh}</span>
          <small>${equipped ? '已绘上主帆' : owned ? '点击换绘' : '商馆Lv.5解锁'}</small>
        </button>
      `;
    })
    .join('');

  return `
    <div class="eco-shipyard-panel">
      <div class="eco-auto-ship-strip">${shipSelectorHtml}</div>
      <div class="eco-shipyard-summary">
        <span><b>${activeShip.nameZh}</b> 当前三槽装配：</span>
        <span class="eco-stat-pill">⛵ 主帆：${curSail}</span>
        <span class="eco-stat-pill">📦 货舱：${curHold}</span>
        <span class="eco-stat-pill">🎨 纹章：${curCrest}（同步渲染至 3D 东港主帆）</span>
      </div>
      <div class="eco-mod-grid">${modCardsHtml}</div>
      <div class="eco-box">
        <div class="eco-box-title">🎨 3D 船帆水彩纹章涂装（实时同步静水东港商船主帆）</div>
        <div class="eco-crest-grid">${crestCardsHtml}</div>
      </div>
    </div>
  `;
}
