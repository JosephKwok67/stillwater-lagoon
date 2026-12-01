import { getActivePortsCatalog } from '../core/farSeaVoyageEngine.js';

/**
 * Pure Native SVG 14-Day Price Sparkline & Cross-Port Spread Strip
 * (`src/economy/ui/PriceSparklineSvg.js`, ZERO external charting dependencies!).
 */

export function renderPriceSparklineSvg(
  values = [],
  { width = 84, height = 28, min = 0.7, max = 1.45 } = {}
) {
  const series = Array.isArray(values) && values.length ? values.map((v) => Number(v) || 1.0) : [1.0];
  const padX = 3;
  const padY = 3;
  const plotW = Math.max(8, width - padX * 2);
  const plotH = Math.max(8, height - padY * 2);
  const span = Math.max(0.01, max - min);

  const toY = (v) => {
    const clamped = Math.max(min, Math.min(max, v));
    return padY + (1 - (clamped - min) / span) * plotH;
  };

  const first = series[0];
  const last = series[series.length - 1];
  const delta = last - first;
  const stroke = delta > 0.015 ? '#268468' : delta < -0.015 ? '#c84b34' : '#9c6e2c';
  const fill = delta > 0.015 ? 'rgba(38,132,104,0.14)' : delta < -0.015 ? 'rgba(200,75,52,0.14)' : 'rgba(156,110,44,0.12)';
  const baseY = toY(1.0).toFixed(1);

  const pts =
    series.length === 1
      ? [
          { x: padX, y: toY(series[0]) },
          { x: padX + plotW, y: toY(series[0]) },
        ]
      : series.map((v, i) => ({
          x: padX + (i / (series.length - 1)) * plotW,
          y: toY(v),
        }));

  const polyStr = pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  const areaStr = `${pts[0].x.toFixed(1)},${(padY + plotH).toFixed(1)} ${polyStr} ${pts[pts.length - 1].x.toFixed(1)},${(padY + plotH).toFixed(1)}`;
  const endPt = pts[pts.length - 1];
  const pctLabel = `${Math.round(last * 100)}%`;

  return `
    <svg class="eco-sparkline-svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="14日行情倍率 ${pctLabel}">
      <line x1="${padX}" y1="${baseY}" x2="${padX + plotW}" y2="${baseY}" stroke="rgba(126,78,37,0.28)" stroke-width="1" stroke-dasharray="2 2" />
      <polygon points="${areaStr}" fill="${fill}" />
      <polyline points="${polyStr}" fill="none" stroke="${stroke}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" />
      <circle cx="${endPt.x.toFixed(1)}" cy="${endPt.y.toFixed(1)}" r="2.3" fill="${stroke}" stroke="#fffdf7" stroke-width="1" />
    </svg>
  `.trim();
}

/**
 * Finds the best cross-port gross spread (`dest.bid - origin.ask`) across active ports for quick trade scanning.
 */
export function renderCrossPortSpreadChip(econ, goodId, originPortId) {
  const originAsk = econ?.ports?.[originPortId]?.quotes?.[goodId]?.ask;
  if (!Number.isFinite(originAsk)) return '';

  let bestPort = null;
  let bestDiff = -Infinity;
  for (const p of getActivePortsCatalog(econ)) {
    if (p.id === originPortId) continue;
    const bid = econ?.ports?.[p.id]?.quotes?.[goodId]?.bid;
    if (!Number.isFinite(bid)) continue;
    const diff = bid - originAsk;
    if (diff > bestDiff) {
      bestDiff = diff;
      bestPort = p;
    }
  }
  if (!bestPort) return '';
  if (bestDiff > 0) {
    return `<span class="eco-spread-chip pos" title="在${bestPort.nameZh}收购价高于本港买入价 +${bestDiff} 贝币">→${bestPort.shortZh} +${bestDiff}</span>`;
  }
  return `<span class="eco-spread-chip flat" title="当前最高外港报价差 ${bestDiff} 贝币">${bestPort.shortZh} ${bestDiff}</span>`;
}
