import { GOODS_BY_ID } from '../../data/economyCatalog.js';
import {
  FISHING_ZONES_CONFIG,
  SINK_BUDGET_CONFIG,
  PORTS_EXT_CONFIG,
  GOODS_EXT_CONFIG,
  FLEET_ASSET_ICONS,
} from '../config/expansionConfig.js';
import { CHART_FRAGMENT_REQUIREMENTS } from '../core/overseasGuildEngine.js';
import { countChartFragmentsReady } from '../core/farSeaVoyageEngine.js';

/**
 * Phase 4 Lazy-Loaded UI Panels (`src/economy/ui/FisheryStewardsPanel.js`):
 *   1. East Harbor Drydock, Hand-Fishing Zone Staking & 2 Working Fishing Vessels
 *   2. Two "Prepaid Wage-Jar" Island Stewards (`farmCraft` & `maritime`)
 *   3. Far-Sea 2-Port Deterministic Chart Assembly (`jade_glaze` & `frost_fjord`)
 */

export function renderDrydockFisheryPanel({ econ, economyEngine, day = 1 }) {
  const f = econ?.fishery || { drydockBuilt: false, stakedZones: {}, vessels: {} };
  const availCash = economyEngine?.getAvailableCash ? economyEngine.getAvailableCash() : 0;
  const drydockCost = SINK_BUDGET_CONFIG.drydockCost;

  const drydockBannerHtml = f.drydockBuilt
    ? `
      <div class="eco-sol-hero">
        <div>
          <div class="eco-sol-hero-title">🏗️ 东港干船坞 · <b>已实景落成</b></div>
          <div class="eco-muted">东港内湾已建成木构干船坞与吊架泊位；渔船产出标准鲜鱼直入静水港仓，不占鱼护 8 份/日分装上限！</div>
        </div>
        <span class="eco-tier-badge pm2">✅ 3D 干船坞已启用</span>
      </div>`
    : `
      <div class="eco-relief-banner">
        <div>
          <b>🏗️ 兴建东港干船坞（一次性买断 ${drydockCost} 贝币 · 零维护费）</b>
          <div class="eco-muted">落成后立即在东港内湾实景建造 3D 干船坞，并开放打造「浅湾拖网艇」与「远洋冷链船」！</div>
        </div>
        <button class="eco-primary-btn" data-act="build-drydock" type="button" ${availCash >= drydockCost ? '' : 'disabled'}>
          兴建干船坞（${drydockCost} 贝币）
        </button>
      </div>`;

  // 2 Working Fishing Vessels
  const vesselCardsHtml = ['f1_trawler', 'f2_coldchain']
    .map((vid) => {
      const spec = SINK_BUDGET_CONFIG.fishingVessels[vid];
      const v = f.vessels?.[vid] || { owned: false, status: 'docked', ecoMode: false, autoDispatch: false };
      const eligibleZones = FISHING_ZONES_CONFIG.filter((z) => {
        if (spec.maxTier === 'near' && z.tier === 'far') return false;
        return Boolean(f.stakedZones?.[z.id]?.staked);
      });
      const chosenZoneId = eligibleZones.some((z) => z.id === v.targetZoneId)
        ? v.targetZoneId
        : eligibleZones[0]?.id || '';
      const chosenZone = FISHING_ZONES_CONFIG.find((z) => z.id === chosenZoneId);

      const matEntries = Object.entries(spec.goods || {});
      const hasMats = matEntries.every(
        ([gid, qty]) => (economyEngine?.getWarehouseAvailableQty?.('stillwater', gid) || 0) >= qty
      );
      const canBuild = f.drydockBuilt && !v.owned && availCash >= spec.coins && hasMats;
      const costText = [
        `${spec.coins} 贝币`,
        ...matEntries.map(([gid, qty]) => {
          const have = economyEngine?.getWarehouseAvailableQty?.('stillwater', gid) || 0;
          return `${GOODS_BY_ID[gid]?.nameZh || gid}×${qty}（仓${have}）`;
        }),
      ].join(' + ');

      const vesselIconUrl = FLEET_ASSET_ICONS[vid];
      const vesselThumbHtml = vesselIconUrl
        ? `<img class="eco-vessel-icon" src="${vesselIconUrl}" alt="${spec.nameZh}" loading="lazy" />`
        : '🚢';
      if (!v.owned) {
        return `
          <div class="eco-b-card ${!f.drydockBuilt ? 'is-locked' : ''}">
            <div class="eco-b-head">
              <div class="eco-b-head-art">
                ${vesselThumbHtml}
                <div>
                  <div class="eco-b-title">${spec.nameZh}</div>
                  <div class="eco-b-sub">${spec.maxTier === 'far' ? '可作业全部近海与远洋定标渔场' : '专精静水南湾与外海三礁近海渔场'}</div>
                </div>
              </div>
              <span class="eco-tier-badge">待打造</span>
            </div>
            <div class="eco-muted">造船材料：<b>${costText}</b></div>
            <div class="eco-b-foot">
              <span class="eco-muted">下水后实时停泊于东港 3D 干船坞旁</span>
              <button class="eco-primary-btn" data-act="build-vessel" data-vessel="${vid}" type="button" ${canBuild ? '' : 'disabled'}>
                打造下水
              </button>
            </div>
          </div>
        `;
      }

      const isSailing = v.status === 'sailing';
      const canDispatch = !isSailing && Boolean(chosenZone) && availCash >= (chosenZone?.supplyFee || 0);
      return `
        <div class="eco-b-card ${isSailing ? 'focused' : ''}">
          <div class="eco-b-head">
            <div class="eco-b-head-art">
              ${vesselThumbHtml}
              <div>
                <div class="eco-b-title">${spec.nameZh}</div>
                <div class="eco-b-sub">${isSailing ? `🌊 正在作业：${FISHING_ZONES_CONFIG.find((z) => z.id === v.targetZoneId)?.nameZh || ''}（第 ${v.returnDay} 天晨返）` : '⚓ 停泊于东港干船坞泊位'}</div>
              </div>
            </div>
            <span class="eco-tier-badge ${isSailing ? 'pm1' : 'pm2'}">${isSailing ? '海上作业中' : '待命可出航'}</span>
          </div>
          <div class="eco-form-row">
            <label>定标渔场</label>
            <select class="eco-select" data-act="vessel-zone" data-vessel="${vid}" ${isSailing ? 'disabled' : ''}>
              ${
                eligibleZones.length
                  ? eligibleZones
                      .map(
                        (z) =>
                          `<option value="${z.id}" ${z.id === chosenZoneId ? 'selected' : ''}>${z.nameZh}（${z.travelDays}晨 · 补给${z.supplyFee} · 鲜鱼${z.baseFreshFishYield}）</option>`
                      )
                      .join('')
                  : '<option value="">请先在下方手钓定标至少 1 处渔场</option>'
              }
            </select>
          </div>
          <div class="eco-vessel-toggles">
            <label class="eco-check-inline">
              <input type="checkbox" data-act="vessel-eco" data-vessel="${vid}" ${v.ecoMode ? 'checked' : ''} />
              🌿 生态护渔模式（鲜鱼减半，获放生回响 +${chosenZone?.ecoEchoReward || 18} 与 3 日丰饶）
            </label>
            <label class="eco-check-inline">
              <input type="checkbox" data-act="vessel-auto" data-vessel="${vid}" ${v.autoDispatch ? 'checked' : ''} />
              🧭 每日昏市自动出海（留足 150 贝币安全垫）
            </label>
          </div>
          <div class="eco-b-foot">
            <span class="eco-muted">${chosenZone ? `出航补给费 ${chosenZone.supplyFee} 贝币 · 预计产鲜鱼 ${v.ecoMode ? Math.max(1, Math.floor(chosenZone.baseFreshFishYield * 0.5)) : chosenZone.baseFreshFishYield} 份` : '完成手钓定标后即可派遣'}</span>
            <button class="eco-primary-btn" data-act="dispatch-vessel" data-vessel="${vid}" data-zone="${chosenZoneId}" type="button" ${canDispatch ? '' : 'disabled'}>
              ${isSailing ? '航行作业中...' : '立即出海作业'}
            </button>
          </div>
        </div>
      `;
    })
    .join('');

  // 8 Fishing Zones (Hand-fishing staking grid)
  const zonesHtml = FISHING_ZONES_CONFIG.map((z) => {
    const st = f.stakedZones?.[z.id] || { discoveredSpecies: [], staked: false, ecoBuffUntilDay: 0 };
    const farLocked = z.tier === 'far' && !econ?.portsExt?.[z.requiredPortId]?.unlocked;
    const discovered = st.discoveredSpecies?.length || 0;
    const canStake = !farLocked && !st.staked && discovered >= z.requiredSpeciesCount && availCash >= z.stakeCost;
    const hasEcoBuff = (st.ecoBuffUntilDay || 0) >= day;
    return `
      <div class="eco-zone-card ${st.staked ? 'is-staked' : ''} ${farLocked ? 'is-locked' : ''}">
        <div class="eco-b-head">
          <div>
            <b>${z.tier === 'far' ? '🌊' : '🏝️'} ${z.nameZh}</b>
            <div class="eco-muted">航程 ${z.travelDays} 晨 · 补给 ${z.supplyFee} 贝币 · 鲜鱼 ×${z.baseFreshFishYield} · 护渔回响 +${z.ecoEchoReward}</div>
          </div>
          <span class="eco-tier-badge ${st.staked ? 'pm2' : ''}">
            ${farLocked ? '🔒需解锁远洋港' : st.staked ? '🚩 已定标' : `手钓 ${discovered}/${z.requiredSpeciesCount} 种`}
          </span>
        </div>
        <div class="eco-b-foot">
          <span class="eco-muted">${hasEcoBuff ? `🌿 生态护渔丰饶生效中（至第 ${st.ecoBuffUntilDay} 天）` : st.staked ? '可派遣渔船前往捕捞或生态护渔' : '仅玩家手钓可发现鱼种与钓获鱼王'}</span>
          ${
            !st.staked && !farLocked
              ? `<button class="eco-soft-btn" data-act="stake-zone" data-zone="${z.id}" type="button" ${canStake ? '' : 'disabled'}>定标（${z.stakeCost} 贝币）</button>`
              : ''
          }
        </div>
      </div>
    `;
  }).join('');

  return `
    ${drydockBannerHtml}
    <div class="eco-b-grid">${vesselCardsHtml}</div>
    <div class="eco-box">
      <div class="eco-box-title">🚩 近海 4 礁 &amp; 远洋 4 渔场 · 手钓定标名录（手钓不可替代原则）</div>
      <div class="eco-zone-grid">${zonesHtml}</div>
    </div>
  `;
}

export function renderStewardsPanel({ econ, economyEngine }) {
  const stw = econ?.stewards || {};
  const availCash = economyEngine?.getAvailableCash ? economyEngine.getAvailableCash() : 0;

  const metaById = {
    farmCraft: {
      icon: '🌾',
      iconUrl: FLEET_ASSET_ICONS.steward_farmCraft,
      roleZh: '每日清晨自动收获成熟菜地、存入静水港仓、浇透全地，并按行情盈利自动排产工坊（严守亏本自动暂停）。',
      optKey: 'autoWaterHarvest',
      optLabelZh: '清晨自动收获、存仓并浇水全部 12 格向阳菜地',
    },
    maritime: {
      icon: '⚓',
      iconUrl: FLEET_ASSET_ICONS.steward_maritime,
      roleZh: '每日清晨自动清关盈利到港商船（绝不亏本抛售），并自动将目的港主仓/中转仓存货代交进行中的海运长约。',
      optKey: 'reserveSolGoods',
      optLabelZh: '优先守卫静水居民必需篮存货与盈利护栏',
    },
  };

  const cardsHtml = ['farmCraft', 'maritime']
    .map((id) => {
      const spec = SINK_BUDGET_CONFIG.stewardUnlockCosts[id];
      const meta = metaById[id];
      const st = stw[id] || { unlocked: false, enabled: false, wageJarCoins: 0, dailyWage: spec.dailyWage, lastWorkStatus: 'idle' };
      const stewardArt = meta.iconUrl
        ? `<img class="eco-steward-avatar" src="${meta.iconUrl}" alt="${spec.nameZh}" loading="lazy" />`
        : meta.icon;

      if (!st.unlocked) {
        return `
          <div class="eco-b-card">
            <div class="eco-b-head">
              <div class="eco-b-head-art">
                ${stewardArt}
                <div>
                  <div class="eco-b-title">${spec.nameZh}</div>
                  <div class="eco-b-sub">日薪 ${spec.dailyWage} 贝币（仅自预存工钱罐支取）</div>
                </div>
              </div>
              <span class="eco-tier-badge">未聘请</span>
            </div>
            <div class="eco-muted">${meta.roleZh}</div>
            <div class="eco-b-foot">
              <span class="eco-muted">一次性安家聘金：<b>${spec.coins} 贝币</b></span>
              <button class="eco-primary-btn" data-act="hire-steward" data-steward="${id}" type="button" ${availCash >= spec.coins ? '' : 'disabled'}>
                聘请登岛（${spec.coins} 贝币）
              </button>
            </div>
          </div>
        `;
      }

      const daysFunded = Math.floor((st.wageJarCoins || 0) / Math.max(1, st.dailyWage));
      const statusBadge =
        st.lastWorkStatus === 'worked'
          ? '<span class="eco-tier-badge pm1">✅ 正常值守</span>'
          : st.lastWorkStatus === 'paused_no_wage'
            ? '<span class="eco-tier-badge">⏸️ 罐空自动歇业</span>'
            : '<span class="eco-tier-badge">💤 待命中</span>';

      return `
        <div class="eco-b-card ${st.enabled ? 'focused' : ''}">
          <div class="eco-b-head">
            <div class="eco-b-head-art">
              ${stewardArt}
              <div>
                <div class="eco-b-title">${spec.nameZh}</div>
                <div class="eco-b-sub">日薪 ${st.dailyWage} 贝币 · ${statusBadge}</div>
              </div>
            </div>
            <label class="eco-auto-switch">
              <input type="checkbox" data-act="steward-toggle" data-steward="${id}" ${st.enabled ? 'checked' : ''} />
              <span>${st.enabled ? '🟢 已开启值守' : '⚪ 暂停值守'}</span>
            </label>
          </div>
          <div class="eco-muted">${meta.roleZh}</div>
          <div class="eco-wage-jar-box">
            <div>
              <div class="eco-wage-jar-val">🏺 工钱罐余额：<b>${st.wageJarCoins || 0}</b> 贝币 <em>（约够 ${daysFunded} 日）</em></div>
              <div class="eco-muted">余额不足 ${st.dailyWage} 贝币时自动温和歇业，绝不扣动主钱包</div>
            </div>
            <div class="eco-wage-jar-btns">
              <button class="eco-mini-btn buy" data-act="steward-topup" data-steward="${id}" data-amt="150" type="button" ${availCash >= 150 ? '' : 'disabled'}>+150</button>
              <button class="eco-mini-btn buy" data-act="steward-topup" data-steward="${id}" data-amt="350" type="button" ${availCash >= 350 ? '' : 'disabled'}>+350</button>
              <button class="eco-mini-btn sell" data-act="steward-withdraw" data-steward="${id}" type="button" ${(st.wageJarCoins || 0) > 0 ? '' : 'disabled'}>全额取回</button>
            </div>
          </div>
          <label class="eco-check-inline">
            <input type="checkbox" data-act="steward-opt" data-steward="${id}" data-opt="${meta.optKey}" ${st[meta.optKey] ? 'checked' : ''} />
            ${meta.optLabelZh}
          </label>
        </div>
      `;
    })
    .join('');

  return `
    <div class="eco-herald-strip">
      <span class="eco-herald-badge">🏺 零破产工钱罐铁律</span>
      <span>两位总管日薪<b>严格只从各自预存工钱罐扣除</b>；罐空自动停工绝不扣主钱包，且支持随时零手续费全额取回！</span>
    </div>
    <div class="eco-b-grid">${cardsHtml}</div>
  `;
}

export function renderFarSeaChartsPanel({ econ, economyEngine }) {
  const availCash = economyEngine?.getAvailableCash ? economyEngine.getAvailableCash() : 0;

  const cardsHtml = ['jade_glaze', 'frost_fjord']
    .map((farId) => {
      const spec = PORTS_EXT_CONFIG[farId];
      const unlocked = Boolean(econ?.portsExt?.[farId]?.unlocked);
      const prog = countChartFragmentsReady(econ, farId);
      const reqs = CHART_FRAGMENT_REQUIREMENTS[farId] || {};
      const fee = Number(spec.chartExpeditionFee) || 1400;
      const canAssemble = !unlocked && prog.ready && availCash >= fee;
      const specialties = GOODS_EXT_CONFIG.filter((g) => g.tier === 'far' && g.homePortId === farId);

      return `
        <div class="eco-b-card ${unlocked ? 'focused' : ''}">
          <div class="eco-b-head">
            <div>
              <div class="eco-b-title">${spec.emblem ? `<img class="eco-port-emblem-sm" src="${spec.emblem}" alt="${spec.shortZh}" />` : (farId === 'jade_glaze' ? '🏺' : '🌌')} ${spec.nameZh}</div>
              <div class="eco-b-sub">${unlocked ? '已永久通航 · 现可在晨昏市集、五外港海图与 4 船自动航线自由贸易！' : `确定性四源海图拼图进度：${prog.done} / 4`}</div>
            </div>
            <span class="eco-tier-badge ${unlocked ? 'pm2' : ''}">${unlocked ? '✅ 已正式通航' : `拼图 ${prog.done}/4`}</span>
          </div>
          <div class="eco-chart-frags">
            ${['fishingMilestone', 'guildMilestone', 'tavernMilestone', 'contractMilestone']
              .map((k) => {
                const ok = Boolean(prog.fragments[k]);
                return `<div class="eco-frag-row ${ok ? 'is-done' : ''}"><span>${ok ? '✅' : '⬜'}</span><span>${reqs[k] || k}</span></div>`;
              })
              .join('')}
          </div>
          <div class="eco-far-goods-strip">
            <span class="eco-muted">本港专属远洋特产：</span>
            ${specialties
              .map(
                (g) =>
                  `<span class="eco-herald-good-chip">${g.icon ? `<img class="eco-mini-good-icon" src="${g.icon}" alt="${g.nameZh}" />` : g.fallbackEmoji} ${g.nameZh}（基价 ${g.basePrice} · ${g.cargoSlots}舱）</span>`
              )
              .join('')}
          </div>
          <div class="eco-b-foot">
            <span class="eco-muted">${unlocked ? '已同步开放商馆 Lv.1–5 与远海 2 座大渔场定标' : `集齐 4 枚碎片后筹资 ${fee} 贝币即可首航通商`}</span>
            ${
              unlocked
                ? `<button class="eco-soft-btn" data-act="jump-far-market" data-port="${farId}" type="button">前往该港行情 →</button>`
                : `<button class="eco-primary-btn" data-act="assemble-chart" data-port="${farId}" type="button" ${canAssemble ? '' : 'disabled'}>🗺️ 拼合海图启航（${fee} 贝币）</button>`
            }
          </div>
        </div>
      `;
    })
    .join('');

  return `
    <div class="eco-b-grid">${cardsHtml}</div>
  `;
}
