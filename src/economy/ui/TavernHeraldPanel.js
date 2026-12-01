import { GOODS_BY_ID, PORTS_BY_ID, getGoodIconMarkup } from '../../data/economyCatalog.js';
import { PORTS_EXT_CONFIG } from '../config/expansionConfig.js';
import { HERALD_MIN_START_DAY } from '../config/heraldEventsConfig.js';
import { TAVERN_TEA_COST, MAX_ACTIVE_CONTRACTS, getActiveHeraldEvent } from '../core/tavernHeraldEngine.js';

/**
 * Seaside Tavern Intelligence Hub Panel (`src/economy/ui/TavernHeraldPanel.js`).
 * Pure HTML renderer inside the lazy-loaded `app-economy-panel` chunk.
 * Sections:
 *   1. Positive-only Maritime Herald (Active Bulletin + 2-day Upcoming Preview, strictly silent D1-D5)
 *   2. Cozy Sea-Breeze Tea Treat (35 coins/day -> +1 rumor token, migratory fish tip & chart fragment)
 *   3. Weekly Long-Term Shipping Contracts (max 2 active, zero default penalty, 1-click warehouse delivery)
 */

function portName(portId) {
  return PORTS_BY_ID[portId]?.nameZh || PORTS_EXT_CONFIG[portId]?.nameZh || portId;
}

function portShort(portId) {
  return PORTS_BY_ID[portId]?.shortZh || PORTS_EXT_CONFIG[portId]?.shortZh || portId;
}

export function renderMarketHeraldBanner(econ, day, portId) {
  const active = getActiveHeraldEvent(econ, day);
  if (!active || active.portId !== portId) return '';
  const goodNames = (active.goodIds || [])
    .map((gid) => GOODS_BY_ID[gid]?.nameZh || gid)
    .join('、');
  const pct = Math.round((active.pulse || 0) * 100);
  return `
    <div class="eco-herald-strip">
      <span class="eco-herald-badge">📣 海风晨报加持</span>
      <span><b>${active.titleZh}</b>（第 ${active.startDay}–${active.endDay} 天）· ${goodNames} 需求走旺 <b>+${pct}%</b> 脉冲</span>
    </div>
  `;
}

export function renderTavernHeraldPanel({ econ, economyEngine, day = 1 }) {
  const tav = econ?.tavern || {};
  const her = tav.herald || {};
  const con = tav.contracts || { board: [], active: [], completedCount: 0, nextRefreshDay: 6 };
  const activeEv = getActiveHeraldEvent(econ, day);
  const previewEv = day >= HERALD_MIN_START_DAY ? her.upcomingPreview : null;
  const availCash = economyEngine?.getAvailableCash ? economyEngine.getAvailableCash() : 0;
  const teaDoneToday = tav.lastTeaDay === day;
  const canTea = !teaDoneToday && availCash >= TAVERN_TEA_COST;

  let heraldBodyHtml = '';
  if (day < HERALD_MIN_START_DAY) {
    heraldBodyHtml = `
      <div class="eco-herald-calm">
        <div class="eco-herald-title">🌊 开港前 5 日静稳期（当前第 ${day} 天）</div>
        <div class="eco-muted">为让初来乍到的船主稳妥熟悉四港基础价差，海风晨报正向事件与每周长期海运契约将于 <b>第 ${HERALD_MIN_START_DAY} 天晨市</b> 正式启幕！</div>
      </div>
    `;
  } else if (activeEv) {
    const goodsChips = (activeEv.goodIds || [])
      .map(
        (gid) => `
          <span class="eco-herald-good-chip">
            ${getGoodIconMarkup(gid, 'eco-mini-good-icon')}
            <span>${GOODS_BY_ID[gid]?.nameZh || gid}</span>
          </span>`
      )
      .join('');
    heraldBodyHtml = `
      <div class="eco-herald-active-card">
        <div class="eco-herald-head">
          <div>
            <span class="eco-herald-pill is-live">🔥 正在生效 · 第 ${activeEv.startDay}–${activeEv.endDay} 天</span>
            <div class="eco-herald-title">📣 ${activeEv.titleZh}（${portName(activeEv.portId)}）</div>
          </div>
          <span class="eco-herald-pulse">+${Math.round((activeEv.pulse || 0) * 100)}% 正向需求脉冲</span>
        </div>
        <div class="eco-herald-desc">${activeEv.summaryZh}</div>
        <div class="eco-herald-goods">${goodsChips}</div>
        <div class="eco-muted">仅提供温和正向溢价且严守 [70%, 145%] 与每日 ±12% 阻尼护栏，零恶性崩盘。</div>
      </div>
    `;
  } else if (previewEv) {
    const goodsChips = (previewEv.goodIds || [])
      .map(
        (gid) => `
          <span class="eco-herald-good-chip">
            ${getGoodIconMarkup(gid, 'eco-mini-good-icon')}
            <span>${GOODS_BY_ID[gid]?.nameZh || gid}</span>
          </span>`
      )
      .join('');
    const daysLeft = Math.max(1, previewEv.startDay - day);
    heraldBodyHtml = `
      <div class="eco-herald-preview-card">
        <div class="eco-herald-head">
          <div>
            <span class="eco-herald-pill is-preview">🗞️ 提前 ${daysLeft} 天预告 · 第 ${previewEv.startDay}–${previewEv.endDay} 天</span>
            <div class="eco-herald-title">📜 ${previewEv.titleZh}（${portName(previewEv.portId)}）</div>
          </div>
          <span class="eco-herald-pulse">预计 +${Math.round((previewEv.pulse || 0) * 100)}% 走旺</span>
        </div>
        <div class="eco-herald-desc">${previewEv.summaryZh} 可提前在静水工坊排产或低价备货！</div>
        <div class="eco-herald-goods">${goodsChips}</div>
      </div>
    `;
  } else {
    heraldBodyHtml = `
      <div class="eco-herald-calm">
        <div class="eco-herald-title">☀️ 今日群岛航道风平浪静</div>
        <div class="eco-muted">四港报价按季节与供需稳健波动，下一期海风晨报将于 <b>第 ${Math.max(day + 1, her.nextRollDay || day + 2)} 天</b> 陆续传回酒馆。</div>
      </div>
    `;
  }

  const migratoryHtml = tav.migratoryFish
    ? `
      <div class="eco-migratory-box">
        <b>🐟 实时洄游鱼讯 · ${tav.migratoryFish.zoneNameZh}</b>
        <span class="eco-muted">（有效期至第 ${tav.migratoryFish.endDay} 天）${tav.migratoryFish.fishHintZh}</span>
      </div>`
    : '<div class="eco-muted">请船客喝一壶 35 贝币的海风热茶，即可打听 2 日有效的外海洄游鱼讯并积攒远洋海图传闻！</div>';

  // Active Contracts
  const activeContractsHtml = con.active?.length
    ? con.active
        .map((c) => {
          const good = GOODS_BY_ID[c.goodId];
          const pct = Math.min(100, Math.round(((c.deliveredQty || 0) / Math.max(1, c.targetQty)) * 100));
          const daysLeft = Math.max(0, c.deadlineDay - day);
          const whAvail = economyEngine?.getWarehouseAvailableQty
            ? economyEngine.getWarehouseAvailableQty(c.portId, c.goodId)
            : 0;
          const twAvail = Math.max(0, Number(econ?.portsExt?.[c.portId]?.transferWarehouse?.[c.goodId]) || 0);
          const totalPortStock = whAvail + twAvail;
          return `
            <div class="eco-contract-card is-active">
              <div class="eco-contract-head">
                <div class="eco-contract-title">
                  ${getGoodIconMarkup(c.goodId, 'eco-mini-good-icon')}
                  <div>
                    <b>${c.titleZh}</b>
                    <div class="eco-muted">目的港：${portName(c.portId)} · 截止第 ${c.deadlineDay} 天（余 ${daysLeft} 天）</div>
                  </div>
                </div>
                <span class="eco-tier-badge pm2">+${c.bonusCoins} 贝币 · +${c.repExp} 声望</span>
              </div>
              <div class="eco-contract-progress-row">
                <div class="eco-bar"><i style="width:${pct}%"></i></div>
                <span><b>${c.deliveredQty || 0} / ${c.targetQty}</b> ${good?.nameZh || c.goodId}</span>
              </div>
              <div class="eco-contract-foot">
                <span class="eco-muted">商船运抵结案自动计入；当前${portShort(c.portId)}港仓/中转仓存货：<b>${totalPortStock}</b> 件</span>
                <button class="eco-primary-btn" data-act="deliver-contract" data-contract="${c.id}" type="button" ${totalPortStock > 0 ? '' : 'disabled'}>
                  直接交割存货
                </button>
              </div>
            </div>
          `;
        })
        .join('')
    : '<div class="eco-muted">暂未承接海运长约（最多同时承接 2 份；逾期自动作废，永久零违约金、不扣声望）。</div>';

  // Weekly Board Contracts
  const boardContractsHtml =
    day < HERALD_MIN_START_DAY
      ? `<div class="eco-muted">每周海运契约栏将于第 ${HERALD_MIN_START_DAY} 天正式挂牌。</div>`
      : con.board?.length
        ? con.board
            .map((c) => {
              const good = GOODS_BY_ID[c.goodId];
              const canAccept = (con.active?.length || 0) < MAX_ACTIVE_CONTRACTS;
              return `
                <div class="eco-contract-card">
                  <div class="eco-contract-head">
                    <div class="eco-contract-title">
                      ${getGoodIconMarkup(c.goodId, 'eco-mini-good-icon')}
                      <div>
                        <b>${c.titleZh}</b>
                        <div class="eco-muted">运往 ${portName(c.portId)} · ${good?.nameZh || c.goodId} ×<b>${c.targetQty}</b>（约期 ${c.durationDays} 天）</div>
                      </div>
                    </div>
                    <span class="eco-perk-pill">赏金 +${c.bonusCoins} · 声望 +${c.repExp}</span>
                  </div>
                  <div class="eco-contract-foot">
                    <span class="eco-muted">货款照常按目的港买价结付，额外领契约赏金；逾期零罚金</span>
                    <button class="eco-soft-btn" data-act="accept-contract" data-contract="${c.id}" type="button" ${canAccept ? '' : 'disabled'}>
                      ${canAccept ? '承接此长约' : '已满 2 份'}
                    </button>
                  </div>
                </div>
              `;
            })
            .join('')
        : `<div class="eco-muted">本周契约已全部承接，将于第 ${con.nextRefreshDay} 天清晨刷新新一批长约！</div>`;

  return `
    <div class="eco-tavern-grid">
      <div class="eco-box eco-herald-box">
        <div class="eco-box-title">📰 海风酒馆晨报（正向贸易风向标）</div>
        ${heraldBodyHtml}
      </div>
      <div class="eco-box eco-tea-box">
        <div class="eco-box-title">🍵 请往来船客喝海茶 · 鱼讯与传闻</div>
        <div class="eco-tea-stats">
          <span>累计请茶：<b>${tav.teaTreatsCount || 0}</b> 次</span>
          <span>传闻碎片：<b>${tav.rumorTokens || 0}</b> 枚</span>
          <span>已完成契约：<b>${con.completedCount || 0}</b> 份</span>
        </div>
        ${migratoryHtml}
        <div class="eco-tea-act-row">
          <span class="eco-muted">每日限 1 次 · 累计 3 / 6 次自动点亮远洋海图酒馆碎片</span>
          <button class="eco-primary-btn" data-act="treat-tea" type="button" ${canTea ? '' : 'disabled'}>
            ${teaDoneToday ? '今日已请茶 ✓' : `请一壶海风茶（${TAVERN_TEA_COST} 贝币）`}
          </button>
        </div>
      </div>
    </div>

    <div class="eco-box">
      <div class="eco-box-title">📜 进行中的海运长约（${con.active?.length || 0} / ${MAX_ACTIVE_CONTRACTS} · 逾期零违约金）</div>
      <div class="eco-contract-list">${activeContractsHtml}</div>
    </div>

    <div class="eco-box">
      <div class="eco-box-title">📋 本周海风酒馆挂牌契约（下次刷新：第 ${con.nextRefreshDay || 6} 天）</div>
      <div class="eco-contract-list">${boardContractsHtml}</div>
    </div>
  `;
}
