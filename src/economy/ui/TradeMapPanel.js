import { PORTS_CATALOG, PORTS_BY_ID, ROUTES_CATALOG } from '../../data/economyCatalog.js';
import { PORTS_EXT_CONFIG, FAR_ROUTES_CONFIG } from '../config/expansionConfig.js';

/**
 * Interactive 5-Overseas-Port (+ Stillwater Home) Parchment Archipelago Trade Chart
 * (`src/economy/ui/TradeMapPanel.js`).
 * Displays:
 *   - Home port + 3 near-sea ports (clickable destination pins, docked ship badges, warehouse load, guild stars)
 *   - 2 Far-Sea Ports (`jade_glaze`, `frost_fjord`) with live 4-fragment chart puzzle progress when locked
 *   - SVG sea lanes + animated in-transit schooner badges
 */

function countChartFragments(chartEntry) {
  const frags = chartEntry?.fragments || {};
  return Object.values(frags).filter(Boolean).length;
}

export function renderTradeMapPanel({
  econ,
  economyEngine,
  fromPortId = 'stillwater',
  selectedDestPort = 'whitecliff',
}) {
  const ships = econ?.fleet?.ships || [];
  const portsExt = econ?.portsExt || {};
  const charts = econ?.chartExpeditions || {};

  const farPorts = [PORTS_EXT_CONFIG.jade_glaze, PORTS_EXT_CONFIG.frost_fjord];
  const allNodesById = {
    ...PORTS_BY_ID,
    jade_glaze: PORTS_EXT_CONFIG.jade_glaze,
    frost_fjord: PORTS_EXT_CONFIG.frost_fjord,
  };

  // Near-sea primary sea lanes
  const nearLinesSvg = ROUTES_CATALOG.map((r) => {
    const a = allNodesById[r.from];
    const b = allNodesById[r.to];
    if (!a || !b) return '';
    const isSelected =
      (r.from === fromPortId && r.to === selectedDestPort) ||
      (r.to === fromPortId && r.from === selectedDestPort);
    return `<line x1="${a.mapX * 100}%" y1="${a.mapY * 100}%" x2="${b.mapX * 100}%" y2="${b.mapY * 100}%" class="eco-route-line ${isSelected ? 'active' : ''}" />`;
  }).join('');

  // Far-sea dashed expedition sea lanes (stillwater -> jade_glaze, stillwater -> frost_fjord, coral -> jade, royal -> frost)
  const farLinesSvg = FAR_ROUTES_CONFIG.filter(
    (r) =>
      r.from === 'stillwater' ||
      (r.from === 'coral_port' && r.to === 'jade_glaze') ||
      (r.from === 'royal_port' && r.to === 'frost_fjord')
  )
    .map((r) => {
      const a = allNodesById[r.from];
      const b = allNodesById[r.to];
      if (!a || !b) return '';
      const unlocked = Boolean(portsExt[r.to]?.unlocked);
      const isSelected =
        unlocked &&
        ((r.from === fromPortId && r.to === selectedDestPort) ||
          (r.to === fromPortId && r.from === selectedDestPort));
      return `<line x1="${a.mapX * 100}%" y1="${a.mapY * 100}%" x2="${b.mapX * 100}%" y2="${b.mapY * 100}%" class="eco-route-line is-far ${unlocked ? '' : 'is-locked'} ${isSelected ? 'active' : ''}" />`;
    })
    .join('');

  // Near-sea + Home port interactive pins
  const nearPinsHtml = PORTS_CATALOG.map((p) => {
    const dockedHere = ships.filter((s) => s.unlocked && s.status !== 'sailing' && s.portId === p.id).length;
    const whUsed = economyEngine?.getPortUsedUnits ? economyEngine.getPortUsedUnits(p.id) : 0;
    const guildLv = portsExt[p.id]?.guildLevel || 0;
    const isOrigin = p.id === fromPortId;
    const isDest = p.id === selectedDestPort;
    return `
      <button class="eco-map-pin ${isOrigin ? 'is-origin' : ''} ${isDest ? 'is-dest' : ''}"
        style="left:${p.mapX * 100}%;top:${p.mapY * 100}%;"
        data-act="map-pick-dest" data-port="${p.id}" type="button">
        <img class="eco-pin-emblem" src="${p.emblem}" alt="${p.shortZh}" />
        <span class="eco-pin-label">
          ${p.shortZh}${guildLv > 0 ? ` 🏛️Lv.${guildLv}` : ''}${dockedHere > 0 ? ` ⛵×${dockedHere}` : ''}${whUsed > 0 ? ` · ${whUsed}件` : ''}
        </span>
      </button>
    `;
  }).join('');

  // Far-sea 2 overseas port pins (mystery cloud when locked, active selectable pin when unlocked)
  const farPinsHtml = farPorts
    .map((fp) => {
      const ext = portsExt[fp.id] || {};
      const unlocked = Boolean(ext.unlocked);
      const fragCount = countChartFragments(charts[fp.id]);
      const isDest = unlocked && fp.id === selectedDestPort;
      const pinArt = fp.emblem
        ? `<img class="eco-pin-emblem" src="${fp.emblem}" alt="${fp.shortZh}" style="${unlocked ? '' : 'opacity:0.72;filter:saturate(0.65);'}" />`
        : `<span class="eco-far-pin-orb">${unlocked ? (fp.id === 'jade_glaze' ? '🏺' : '🌌') : '🧭'}</span>`;
      return `
        <button class="eco-map-pin is-far-pin ${unlocked ? '' : 'is-locked'} ${isDest ? 'is-dest' : ''}"
          style="left:${fp.mapX * 100}%;top:${fp.mapY * 100}%;--port-accent:${fp.color};"
          data-act="${unlocked ? 'map-pick-dest' : 'far-port-hint'}" data-port="${fp.id}" type="button"
          title="${unlocked ? `${fp.nameZh}（已通航）` : `${fp.nameZh} · 集齐 4 枚确定性远洋海图碎片即可解锁（当前 ${fragCount}/4）`}">
          ${pinArt}
          <span class="eco-pin-label">
            ${fp.shortZh} ${unlocked ? `🏛️Lv.${ext.guildLevel || 0}` : `🔒 海图 ${fragCount}/4`}
          </span>
        </button>
      `;
    })
    .join('');

  // Live sailing ships animating along sea routes
  const sailingPinsHtml = ships
    .filter((s) => s.status === 'sailing' && s.voyage)
    .map((s) => {
      const a = allNodesById[s.voyage.fromPort];
      const b = allNodesById[s.voyage.toPort];
      if (!a || !b) return '';
      const mx = (a.mapX + b.mapX) * 50;
      const my = (a.mapY + b.mapY) * 50;
      const autoTag = s.voyage.isAutoDispatched ? '托管' : '手派';
      return `<span class="eco-sailing-marker" style="left:${mx}%;top:${my}%;" title="${s.nameZh}（${autoTag}）→ ${b.shortZh}，预计第 ${s.voyage.arrivalDay} 天抵港">⛵<em>${s.slot}</em></span>`;
    })
    .join('');

  return `
    <div class="eco-trade-map-wrap">
      <img class="eco-trade-map-img" src="./assets/ui/archipelago_trade_map.png" alt="静水五外港群岛海图" />
      <svg class="eco-route-svg" viewBox="0 0 100 100" preserveAspectRatio="none">
        ${nearLinesSvg}
        ${farLinesSvg}
      </svg>
      ${nearPinsHtml}
      ${farPinsHtml}
      ${sailingPinsHtml}
      <div class="eco-map-legend">
        <span>⚓ 3 近海商港</span>
        <span>🧭 2 远洋外海（拼图解锁）</span>
        <span>⛵ 实时在途船</span>
      </div>
    </div>
  `;
}
