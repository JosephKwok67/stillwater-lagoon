import { GOODS_CATALOG, GOODS_BY_ID, PORTS_BY_ID, getGoodIconMarkup } from '../../data/economyCatalog.js';
import {
  PORTS_EXT_CONFIG,
  SHIP_CRESTS_BY_ID,
  OVERSEAS_TRANSFER_WAREHOUSE_CAP,
} from '../config/expansionConfig.js';
import {
  GUILD_LEVEL_SPECS,
  CHART_FRAGMENT_REQUIREMENTS,
  getTransferWarehouseUsed,
} from '../core/overseasGuildEngine.js';
import { renderSailCrestSvg } from './FleetShipyardModal.js';

/**
 * Overseas Port Guilds (Lv.1–5), 24-Slot Transfer Warehouse & Far-Sea Chart Puzzle Panel
 * (`src/economy/ui/PortGuildPanel.js`).
 */

const OVERSEAS_PORT_IDS = ['coral_port', 'whitecliff', 'royal_port', 'jade_glaze', 'frost_fjord'];

export function renderPortGuildPanel({ econ, economyEngine, selectedGuildPortId = 'whitecliff' }) {
  const portsExt = econ?.portsExt || {};
  const portId = OVERSEAS_PORT_IDS.includes(selectedGuildPortId) ? selectedGuildPortId : 'whitecliff';
  const spec = PORTS_EXT_CONFIG[portId];
  const ext = portsExt[portId] || { unlocked: false, guildLevel: 0, reputationExp: 0, transferWarehouse: {} };
  const availCash = economyEngine?.getAvailableCash ? economyEngine.getAvailableCash() : 0;

  // 1. Overseas 5-Port Selector Strip
  const portTabsHtml = OVERSEAS_PORT_IDS.map((pid) => {
    const pSpec = PORTS_EXT_CONFIG[pid];
    const pExt = portsExt[pid] || {};
    const unlocked = Boolean(pExt.unlocked);
    const lv = pExt.guildLevel || 0;
    const emblem = PORTS_BY_ID[pid]?.emblem || pSpec?.emblem;
    return `
      <button class="eco-pill-tab ${pid === portId ? 'active' : ''} ${!unlocked ? 'is-far-locked' : ''}"
        data-act="pick-guild-port" data-port="${pid}" type="button">
        ${emblem ? `<img class="eco-port-emblem-sm" src="${emblem}" alt="${pSpec.shortZh}" />` : '🧭 '}
        ${pSpec.shortZh} · ${unlocked ? `Lv.${lv}` : '🔒待通航'}
      </button>
    `;
  }).join('');

  // 2. Guild Level Ladder Lv.1 -> Lv.5
  const curLv = Math.max(0, Math.min(5, Number(ext.guildLevel) || 0));
  const curRep = Math.max(0, Number(ext.reputationExp) || 0);
  const nextLv = curLv < 5 ? curLv + 1 : null;
  const nextSpec = nextLv ? GUILD_LEVEL_SPECS[nextLv - 1] : null;
  const nextCost = nextLv ? Number(spec.guildCosts?.[nextLv]) || 0 : 0;
  const canUpgrade =
    Boolean(ext.unlocked) &&
    nextLv !== null &&
    curRep >= (nextSpec?.minRepExp || 0) &&
    availCash >= nextCost;

  const lv5Crest = spec.lv5Reward?.crestId ? SHIP_CRESTS_BY_ID[spec.lv5Reward.crestId] : null;

  const ladderHtml = GUILD_LEVEL_SPECS.map((lv) => {
    const reached = curLv >= lv.level;
    const isNext = nextLv === lv.level;
    const cost = Number(spec.guildCosts?.[lv.level]) || 0;
    return `
      <div class="eco-guild-tier ${reached ? 'reached' : ''} ${isNext ? 'is-next' : ''}">
        <div class="eco-guild-tier-head">
          <b>${lv.titleZh}</b>
          <span class="eco-tier-badge ${reached ? 'pm2' : ''}">
            ${reached ? '✅ 已永久解锁' : `${cost} 贝币 · 需 ${lv.minRepExp} EXP`}
          </span>
        </div>
        <div class="eco-muted">${lv.perkZh}</div>
      </div>
    `;
  }).join('');

  // 3. 24-Slot Overseas Transfer Warehouse (Unlocked at Lv.3!)
  const transferUsed = getTransferWarehouseUsed(econ, portId);
  const transferUnlocked = Boolean(ext.unlocked) && curLv >= 3;
  let transferHtml = '';
  if (!ext.unlocked) {
    transferHtml = `<div class="eco-muted">集齐「${spec.nameZh}」4 枚确定性远洋海图碎片通航后，即可设立海外商馆并解锁 24 格中转仓。</div>`;
  } else if (!transferUnlocked) {
    transferHtml = `<div class="eco-muted">将「${spec.nameZh}」商馆升级至 <b>Lv.3</b> 即可永久启用 <b>${OVERSEAS_TRANSFER_WAREHOUSE_CAP} 格独立海外中转仓</b>（与该港 48 格主港仓完全隔离，低价屯货零拥堵！）。</div>`;
  } else {
    const portWhItems = GOODS_CATALOG.map((g) => ({
      good: g,
      avail: economyEngine?.getWarehouseAvailableQty ? economyEngine.getWarehouseAvailableQty(portId, g.id) : 0,
    })).filter((x) => x.avail > 0);

    const transferItems = Object.entries(ext.transferWarehouse || {})
      .filter(([, q]) => (Number(q) || 0) > 0)
      .map(([gid, q]) => ({ good: GOODS_BY_ID[gid], goodId: gid, qty: Number(q) || 0 }));

    const freeTransfer = Math.max(0, OVERSEAS_TRANSFER_WAREHOUSE_CAP - transferUsed);
    const portFree = economyEngine?.getPortFreeSpace ? economyEngine.getPortFreeSpace(portId) : 0;

    transferHtml = `
      <div class="eco-transfer-split">
        <div class="eco-transfer-col">
          <div class="eco-transfer-col-head">📦 ${spec.shortZh}主港仓 → 存入中转仓（余 ${freeTransfer} 格）</div>
          ${
            portWhItems.length
              ? portWhItems
                  .map(
                    (x) => `
                    <div class="eco-transfer-row">
                      <span class="eco-transfer-name">${getGoodIconMarkup(x.good.id, 'eco-mini-good-icon')} ${x.good.nameZh} <b>×${x.avail}</b></span>
                      <div class="eco-transfer-btns">
                        <button class="eco-mini-btn buy" data-act="transfer-deposit" data-port="${portId}" data-good="${x.good.id}" data-qty="1" type="button" ${freeTransfer >= 1 ? '' : 'disabled'}>存1</button>
                        <button class="eco-mini-btn buy" data-act="transfer-deposit" data-port="${portId}" data-good="${x.good.id}" data-qty="${Math.min(4, x.avail, freeTransfer)}" type="button" ${freeTransfer >= 1 ? '' : 'disabled'}>存${Math.min(4, x.avail, freeTransfer)}</button>
                      </div>
                    </div>`
                  )
                  .join('')
              : `<div class="eco-muted">${spec.shortZh}主港仓暂无未预留存货（可在市集买入或派船运抵后转入中转仓屯货）。</div>`
          }
        </div>
        <div class="eco-transfer-col">
          <div class="eco-transfer-col-head">🏛️ 海外中转仓（<b>${transferUsed}/${OVERSEAS_TRANSFER_WAREHOUSE_CAP}</b>）→ 提回主港仓</div>
          ${
            transferItems.length
              ? transferItems
                  .map(
                    (x) => `
                    <div class="eco-transfer-row">
                      <span class="eco-transfer-name">${getGoodIconMarkup(x.goodId, 'eco-mini-good-icon')} ${x.good?.nameZh || x.goodId} <b>×${x.qty}</b></span>
                      <div class="eco-transfer-btns">
                        <button class="eco-mini-btn sell" data-act="transfer-withdraw" data-port="${portId}" data-good="${x.goodId}" data-qty="1" type="button" ${portFree >= 1 ? '' : 'disabled'}>取1</button>
                        <button class="eco-mini-btn sell" data-act="transfer-withdraw" data-port="${portId}" data-good="${x.goodId}" data-qty="${Math.min(x.qty, portFree)}" type="button" ${portFree >= 1 ? '' : 'disabled'}>全取</button>
                      </div>
                    </div>`
                  )
                  .join('')
              : '<div class="eco-muted">中转仓目前空置，随时可将主港仓低价囤货免费移入保存。</div>'
          }
        </div>
      </div>
    `;
  }

  // 4. Deterministic Far-Sea 4-Fragment Chart Puzzle Tracker
  const charts = econ?.chartExpeditions || {};
  const chartCardsHtml = ['jade_glaze', 'frost_fjord']
    .map((farId) => {
      const fp = PORTS_EXT_CONFIG[farId];
      const ch = charts[farId] || { fragments: {}, chartAssembled: false };
      const reqs = CHART_FRAGMENT_REQUIREMENTS[farId] || {};
      const keys = ['guildMilestone', 'tavernMilestone', 'contractMilestone', 'fishingMilestone'];
      const doneCount = keys.filter((k) => Boolean(ch.fragments?.[k])).length;
      return `
        <div class="eco-chart-card">
          <div class="eco-chart-head">
            <b>${fp.emblem ? `<img class="eco-port-emblem-sm" src="${fp.emblem}" alt="${fp.shortZh}" />` : '🧭 '}${fp.nameZh} · 远洋海图拼图</b>
            <span class="eco-tier-badge ${doneCount >= 4 ? 'pm2' : ''}">${doneCount} / 4 碎片</span>
          </div>
          <div class="eco-chart-frags">
            ${keys
              .map((k) => {
                const ok = Boolean(ch.fragments?.[k]);
                return `<div class="eco-frag-row ${ok ? 'is-done' : ''}"><span>${ok ? '✅' : '⬜'}</span><span>${reqs[k] || k}</span></div>`;
              })
              .join('')}
          </div>
        </div>
      `;
    })
    .join('');

  return `
    <div class="eco-port-pills">${portTabsHtml}</div>

    <div class="eco-box">
      <div class="eco-guild-hero">
        <div>
          <div class="eco-b-title">🏛️ ${spec.nameZh}商馆 · <b>Lv.${curLv} / 5</b></div>
          <div class="eco-muted">
            商馆声望：<b>${curRep} EXP</b> · 商馆等级永久只升不降，零维护费 · 派船抵港、港市成交与完成海运长约均涨声望
          </div>
        </div>
        <div class="eco-guild-hero-right">
          ${
            lv5Crest
              ? `<div class="eco-guild-crest-preview" title="Lv.5 永久奖励：${spec.lv5Reward.labelZh}">
                  ${renderSailCrestSvg(lv5Crest.id, 34)}
                  <span>Lv.5 专属帆徽<br/><b>${lv5Crest.nameZh}</b></span>
                </div>`
              : ''
          }
          ${
            nextLv !== null
              ? `<button class="eco-primary-btn" data-act="upgrade-guild" data-port="${portId}" type="button" ${canUpgrade ? '' : 'disabled'}>
                  升级至 Lv.${nextLv}（${nextCost} 贝币）
                </button>`
              : '<span class="eco-tier-badge pm2">🏆 商馆总舵满级</span>'
          }
        </div>
      </div>
      <div class="eco-guild-ladder">${ladderHtml}</div>
    </div>

    <div class="eco-box">
      <div class="eco-box-title">
        📦 ${spec.nameZh} · ${OVERSEAS_TRANSFER_WAREHOUSE_CAP} 格独立海外中转仓（${transferUnlocked ? `已用 ${transferUsed}/${OVERSEAS_TRANSFER_WAREHOUSE_CAP}` : 'Lv.3 解锁'}）
      </div>
      ${transferHtml}
    </div>

    <div class="eco-box">
      <div class="eco-box-title">🗺️ 远洋二港确定性海图拼图进度（集齐 4/4 后可前往「🎣 渔船与总管 → 远洋海图」正式启航！）</div>
      <div class="eco-chart-grid">${chartCardsHtml}</div>
    </div>
  `;
}
