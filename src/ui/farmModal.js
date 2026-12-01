import { FARM_CROPS, BAIT_CRAFT_RECIPES, FERTILIZER_ITEM_ID, getCropSpec } from '../data/farmCatalog.js';
import { BAIT_CATALOG, getFishIconUrl } from '../core/assetRegistry.js';

/**
 * Cozy Storybook 12-Plot Sunny Garden Workbench Modal (`src/ui/farmModal.js`).
 * Mirrors all 12 3D plots live with one-tap smart farming, seed shop, natural
 * fish fertilizer composting, and homemade eco-bait crafting!
 */
export function createFarmModal({ gameState, farmSystem, specMap, eventBus, showToast }) {
  const modalEl = document.getElementById('farm-garden-modal');
  const btnClose = document.getElementById('btn-close-farm');
  const subtitleEl = document.getElementById('farm-modal-subtitle');
  const tabBtns = document.querySelectorAll('.farm-tab-btn[data-farm-tab]');
  const bodyEl = document.getElementById('farm-modal-body');

  let isOpen = false;
  let activeTab = 'plots'; // 'plots' | 'shop' | 'craft'
  let activeTool = 'smart'; // 'smart' | 'till' | 'plant' | 'water' | 'fertilize' | 'harvest'
  let selectedSeedCropId = 'wheat';

  function pickAvailableSeedFallback() {
    const cur = getCropSpec(selectedSeedCropId);
    if (cur && gameState.getStackCount(cur.seedId) > 0) return selectedSeedCropId;
    for (const c of FARM_CROPS) {
      if (gameState.getStackCount(c.seedId) > 0) {
        selectedSeedCropId = c.id;
        return c.id;
      }
    }
    return selectedSeedCropId;
  }

  function toast(text, mood = 'happy') {
    if (showToast) {
      showToast({ text, portrait: 'player', mood });
    }
  }

  function handleTileClick(index) {
    const plot = farmSystem.getPlots()[index];
    if (!plot) return;

    if (activeTool === 'smart') {
      const crop = plot.cropId ? getCropSpec(plot.cropId) : null;
      if (crop) {
        if ((plot.growthDays || 0) >= crop.growDays) {
          const res = farmSystem.harvestPlot(index);
          if (res.ok) {
            toast(`收获了新鲜「${res.crop.nameZh} ×${res.yieldCount}」${res.fertilized ? '（鱼肥丰收 +1！）' : '！'}`);
          }
          render();
          return;
        }
        if (plot.soilState !== 'watered') {
          const res = farmSystem.waterPlot(index);
          if (res.ok) toast(`已为「${crop.nameZh}」浇透清水，睡一觉明天就会长大哦！`);
          render();
          return;
        }
        if (!plot.fertilized && gameState.getStackCount(FERTILIZER_ITEM_ID) > 0) {
          const res = farmSystem.fertilizePlot(index);
          if (res.ok) toast(`已撒上天然鱼肥！「${crop.nameZh}」生长加速并增产！`);
          render();
          return;
        }
        const left = Math.max(1, crop.growDays - (plot.growthDays || 0));
        toast(`「${crop.nameZh}」正沐浴阳光，再浇水睡 ${left} 觉就成熟啦～`, 'neutral');
        return;
      }
      if (plot.soilState === 'grass') {
        farmSystem.tillPlot(index);
        render();
        return;
      }
      // Tilled & empty -> plant selected seed!
      const cropId = pickAvailableSeedFallback();
      const res = farmSystem.plantPlot(index, cropId);
      if (res.ok) {
        toast(`播下了「${res.crop.nameZh}」，记得点一下浇水哦！`);
      } else {
        toast(res.reason || '种子不足，去「种子与鲜蔬」页签补充吧！', 'neutral');
      }
      render();
      return;
    }

    if (activeTool === 'till') {
      const res = farmSystem.tillPlot(index);
      if (!res.ok && res.reason) toast(res.reason, 'neutral');
    } else if (activeTool === 'plant') {
      const res = farmSystem.plantPlot(index, selectedSeedCropId);
      if (res.ok) toast(`播下了「${res.crop.nameZh}」种子！`);
      else if (res.reason) toast(res.reason, 'neutral');
    } else if (activeTool === 'water') {
      const res = farmSystem.waterPlot(index);
      if (!res.ok && res.reason) toast(res.reason, 'neutral');
    } else if (activeTool === 'fertilize') {
      const res = farmSystem.fertilizePlot(index);
      if (res.ok) toast('已施撒天然海洋鱼肥！生长翻倍并增产 +1！');
      else if (res.reason) toast(res.reason, 'neutral');
    } else if (activeTool === 'harvest') {
      const res = farmSystem.harvestPlot(index);
      if (res.ok) toast(`收获「${res.crop.nameZh} ×${res.yieldCount}」！`);
      else if (res.reason) toast(res.reason, 'neutral');
    }
    render();
  }

  function renderPlotsTab() {
    const plots = farmSystem.getPlots();
    const summary = farmSystem.getSummary();
    const fertCount = gameState.getStackCount(FERTILIZER_ITEM_ID);
    pickAvailableSeedFallback();

    const tools = [
      { id: 'smart', label: '智能照料' },
      { id: 'till', label: '翻松泥土' },
      { id: 'plant', label: '播种' },
      { id: 'water', label: '浇水' },
      { id: 'fertilize', label: `施鱼肥 (${fertCount})` },
      { id: 'harvest', label: '收获' },
    ];

    const ctx = summary.calendarContext;
    const seasonBannerHtml = ctx
      ? `<div class="farm-season-banner">
           <span>${ctx.season.icon} <b>${ctx.season.dateBadgeZh} · ${ctx.season.nameZh}</b> · ${ctx.weatherIcon} ${ctx.calendarWeatherLabel}</span>
           <small>${ctx.weatherMeta.farmHintZh}（换季永不枯死）</small>
         </div>`
      : '';

    const seedPillsHtml = FARM_CROPS.map((c) => {
      const cnt = gameState.getStackCount(c.seedId);
      const active = selectedSeedCropId === c.id ? 'active' : '';
      const meta = farmSystem.getCalendarCropMeta ? farmSystem.getCalendarCropMeta(c.id) : null;
      const tierCls = meta?.tier === 'peak' ? ' is-peak' : meta?.tier === 'cool' ? ' is-cool' : '';
      const tierTag = meta?.tier === 'peak' ? `<em class="farm-tier-tag peak">${meta.labelZh}</em>` : meta?.tier === 'cool' ? `<em class="farm-tier-tag cool">冬慢熟</em>` : '';
      return `
        <button class="farm-seed-pill ${active}${tierCls}" data-select-seed="${c.id}" type="button">
          <span class="farm-svg-mini">${c.iconSvg}</span>
          <span>${c.nameZh}</span>
          ${tierTag}
          <b>×${cnt}</b>
        </button>
      `;
    }).join('');

    const tilesHtml = plots
      .map((p) => {
        const crop = p.cropId ? getCropSpec(p.cropId) : null;
        const reqDays = crop && farmSystem.getEffectiveGrowDays ? farmSystem.getEffectiveGrowDays(crop) : crop?.growDays || 1;
        const isRipe = Boolean(crop && (p.growthDays || 0) >= reqDays);
        const watered = p.soilState === 'watered';
        const soilCls = `soil-${p.soilState || 'grass'}`;
        const stateCls = isRipe ? 'is-ripe' : crop ? 'is-growing' : '';

        let mainContent = '';
        let subLabel = '';
        if (!crop) {
          if (p.soilState === 'grass') {
            mainContent = `<div class="farm-tile-empty">🌿</div>`;
            subLabel = '点击翻土';
          } else {
            mainContent = `<div class="farm-tile-empty">🟫</div>`;
            subLabel = watered ? '湿润空地' : '点击播种';
          }
        } else if (isRipe) {
          mainContent = `<div class="farm-tile-crop ripe">${crop.iconSvg}</div>`;
          subLabel = `✨ ${crop.nameZh} · 可收`;
        } else {
          const pct = Math.round(((p.growthDays || 0) / reqDays) * 100);
          const stageTag = (p.growthDays || 0) === 0 ? '嫩芽' : '茂叶';
          mainContent = `
            <div class="farm-tile-crop growing">${crop.iconSvg}</div>
            <div class="farm-tile-bar"><i style="width:${Math.max(18, pct)}%"></i></div>
          `;
          subLabel = `${stageTag} ${p.growthDays || 0}/${reqDays}天`;
        }

        const badges = [];
        if (watered) badges.push('<span class="farm-badge water" title="已浇水">💧</span>');
        if (p.fertilized) badges.push('<span class="farm-badge fert" title="天然鱼肥加速增产">✨</span>');

        return `
          <button class="farm-tile-card ${soilCls} ${stateCls}" data-plot-idx="${p.index}" type="button">
            <div class="farm-tile-badges">${badges.join('')}</div>
            ${mainContent}
            <span class="farm-tile-label">${subLabel}</span>
          </button>
        `;
      })
      .join('');

    bodyEl.innerHTML = `
      ${seasonBannerHtml}
      <div class="farm-toolbar">
        <div class="farm-tool-group">
          ${tools
            .map(
              (t) =>
                `<button class="farm-tool-btn ${activeTool === t.id ? 'active' : ''}" data-farm-tool="${t.id}" type="button">${t.label}</button>`
            )
            .join('')}
        </div>
        <div class="farm-quick-group">
          <button class="farm-quick-btn" id="btn-farm-till-all" type="button" ${summary.emptyCount ? '' : 'disabled'}>一键翻土</button>
          <button class="farm-quick-btn water" id="btn-farm-water-all" type="button" ${summary.needsWaterCount ? '' : 'disabled'}>一键浇水 (${summary.needsWaterCount})</button>
          <button class="farm-quick-btn harvest" id="btn-farm-harvest-all" type="button" ${summary.ripeCount ? '' : 'disabled'}>一键收获 (${summary.ripeCount})</button>
        </div>
      </div>
      <div class="farm-seed-bar">
        <span class="farm-seed-bar-title">当前播撒种子：</span>
        ${seedPillsHtml}
      </div>
      <div class="farm-grid-12">${tilesHtml}</div>
      <div class="farm-tip-strip">
        💡 小贴士：默认「智能照料」模式点格子即可顺序完成 <b>翻土 → 播种 → 浇水 → 施鱼肥 → 收获</b>；浇透水后回家睡一觉，次日清晨作物便会拔节成长，3D 菜地也会实时同步变化！
      </div>
    `;

    bodyEl.querySelectorAll('[data-farm-tool]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeTool = btn.dataset.farmTool;
        render();
      });
    });
    bodyEl.querySelectorAll('[data-select-seed]').forEach((btn) => {
      btn.addEventListener('click', () => {
        selectedSeedCropId = btn.dataset.selectSeed;
        render();
      });
    });
    bodyEl.querySelectorAll('[data-plot-idx]').forEach((btn) => {
      btn.addEventListener('click', () => handleTileClick(Number(btn.dataset.plotIdx)));
    });
    document.getElementById('btn-farm-till-all')?.addEventListener('click', () => {
      const r = farmSystem.tillAllEmpty();
      if (r.ok) toast(`已将 ${r.count} 格草地全部翻松！`);
      render();
    });
    document.getElementById('btn-farm-water-all')?.addEventListener('click', () => {
      const r = farmSystem.waterAllPlanted();
      if (r.ok) toast(`已为 ${r.count} 格幼苗浇透清水！`);
      render();
    });
    document.getElementById('btn-farm-harvest-all')?.addEventListener('click', () => {
      const r = farmSystem.harvestAllRipe();
      if (r.ok) toast(`大丰收！共收获 ${r.summaryText}！`);
      render();
    });
  }

  function renderShopTab() {
    const totalCropCount = FARM_CROPS.reduce((s, c) => s + gameState.getStackCount(c.cropItemId), 0);
    const totalCropValue = FARM_CROPS.reduce(
      (s, c) => s + gameState.getStackCount(c.cropItemId) * c.sellPrice,
      0
    );

    const cardsHtml = FARM_CROPS.map((c) => {
      const seedOwned = gameState.getStackCount(c.seedId);
      const cropOwned = gameState.getStackCount(c.cropItemId);
      return `
        <div class="farm-shop-card">
          <div class="farm-shop-head">
            <span class="farm-svg-lg">${c.iconSvg}</span>
            <div class="farm-shop-meta">
              <h4>${c.nameZh} <small>生长期 ${c.growDays} 天 · 产 ${c.yieldMin}~${c.yieldMax}</small></h4>
              <p>${c.desc}</p>
            </div>
          </div>
          <div class="farm-shop-actions">
            <div class="farm-stock-tags">
              <span>种子库存 <b>${seedOwned}</b></span>
              <span>收获鲜蔬 <b>${cropOwned}</b></span>
            </div>
            <div class="farm-btn-row">
              <button class="farm-act-btn buy" data-buy-seed="${c.id}" data-qty="1" type="button">买1袋 (${c.seedPrice}币)</button>
              <button class="farm-act-btn buy" data-buy-seed="${c.id}" data-qty="5" type="button">买5袋 (${c.seedPrice * 5}币)</button>
              <button class="farm-act-btn sell" data-sell-crop="${c.id}" type="button" ${cropOwned > 0 ? '' : 'disabled'}>卖1份 (+${c.sellPrice}币)</button>
            </div>
          </div>
        </div>
      `;
    }).join('');

    bodyEl.innerHTML = `
      <div class="farm-shop-banner">
        <span>当前贝币：<b>${gameState.data.coins}</b> · 鲜蔬库存：<b>${totalCropCount} 份</b></span>
        <button class="farm-quick-btn harvest" id="btn-sell-all-crops" type="button" ${totalCropCount ? '' : 'disabled'}>一键卖光鲜蔬 (+${totalCropValue} 币)</button>
      </div>
      <div class="farm-shop-list">${cardsHtml}</div>
    `;

    bodyEl.querySelectorAll('[data-buy-seed]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const res = farmSystem.buySeed(btn.dataset.buySeed, Number(btn.dataset.qty));
        if (res.ok) toast(`购入「${res.crop.nameZh}种子 ×${res.qty}」！`);
        else if (res.reason) toast(res.reason, 'neutral');
        render();
      });
    });
    bodyEl.querySelectorAll('[data-sell-crop]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const res = farmSystem.sellCrop(btn.dataset.sellCrop, 1);
        if (res.ok) toast(`向阿莲卖出了「${res.crop.nameZh}」，赚得 ${res.earned} 贝币！`);
        render();
      });
    });
    document.getElementById('btn-sell-all-crops')?.addEventListener('click', () => {
      const res = farmSystem.sellAllCrops();
      if (res.ok) toast(`全部 ${res.totalCount} 份海滨鲜蔬已售出，共赚得 ${res.totalEarned} 贝币！`);
      render();
    });
  }

  function renderCraftTab() {
    const fertCount = gameState.getStackCount(FERTILIZER_ITEM_ID);
    const echoPts = gameState.data.echoPoints || 0;
    const basketFishes = gameState.data.inventory.filter((i) => i.kind === 'fish');
    const firstFish = basketFishes[0] || null;
    const firstFishSpec = firstFish ? specMap.get(firstFish.speciesId) : null;
    const firstFishThumb = firstFishSpec ? getFishIconUrl(firstFishSpec.id, firstFishSpec) : null;

    const recipesHtml = BAIT_CRAFT_RECIPES.map((r) => {
      const baitSpec = BAIT_CATALOG.find((b) => b.id === r.baitId);
      const baitOwned = gameState.data.equipment.baitCounts[r.baitId] || 0;
      const canIng = r.ingredients.every((ing) => gameState.getStackCount(ing.itemId) >= ing.count);
      const canEcho = echoPts >= r.echoCost;
      const canCraft = canIng && canEcho;
      const costTags = [
        ...r.ingredients.map((ing) => {
          const have = gameState.getStackCount(ing.itemId);
          return `<span class="farm-cost-tag ${have >= ing.count ? 'ok' : 'lack'}">${ing.label} ${have}/${ing.count}</span>`;
        }),
        ...(r.echoCost > 0
          ? [
              `<span class="farm-cost-tag ${canEcho ? 'ok' : 'lack'}">放生回响 ${echoPts}/${r.echoCost}</span>`,
            ]
          : []),
      ].join('');

      const baitIcon = baitSpec?.icon || baitSpec?.iconUrl || '';
      return `
        <div class="farm-craft-card">
          <div class="farm-craft-left">
            ${baitIcon ? `<img class="farm-bait-thumb" src="${baitIcon}" alt="${r.nameZh}" />` : ''}
            <div>
              <h4>${r.nameZh} <small>当前持有 ×${baitOwned}</small></h4>
              <p>${r.note}</p>
              <div class="farm-cost-row">${costTags}</div>
            </div>
          </div>
          <button class="farm-act-btn craft" data-craft-bait="${r.id}" type="button" ${canCraft ? '' : 'disabled'}>手作调制</button>
        </div>
      `;
    }).join('');

    bodyEl.innerHTML = `
      <div class="farm-fert-panel">
        <div class="farm-fert-head">
          <div>
            <h4>🌿 天然海洋鱼肥堆肥桶 <small>当前持有 ×${fertCount} 袋</small></h4>
            <p>施撒在任意幼苗格后，次日清晨生长进度 <b>+2 天</b>（双倍速）且收获产量 <b>额外 +1</b>！</p>
          </div>
        </div>
        <div class="farm-fert-actions">
          <button class="farm-act-btn buy" id="btn-fert-echo" type="button" ${echoPts >= 3 ? '' : 'disabled'}>
            用 3 放生回响酿制 → 鱼肥 ×2（持有回响 ${echoPts}）
          </button>
          <button class="farm-act-btn craft" id="btn-fert-fish" type="button" ${firstFish ? '' : 'disabled'}>
            ${
              firstFishSpec
                ? `${firstFishThumb ? `<img class="farm-mini-fish" src="${firstFishThumb}" alt="" />` : ''}用「${firstFishSpec.nameZh}」堆制 → 鱼肥 ×${firstFish.grade === '普通' ? 2 : 3}`
                : '鱼护暂无鲜鱼可堆肥'
            }
          </button>
        </div>
      </div>
      <div class="farm-section-title">🎣 农作物手作生态鱼饵工坊（自给自足零花费）</div>
      <div class="farm-craft-list">${recipesHtml}</div>
    `;

    document.getElementById('btn-fert-echo')?.addEventListener('click', () => {
      const r = farmSystem.craftFertilizerFromEcho();
      if (r.ok) toast('用放生回响调出了「天然海洋鱼肥 ×2」！');
      else if (r.reason) toast(r.reason, 'neutral');
      render();
    });
    document.getElementById('btn-fert-fish')?.addEventListener('click', () => {
      const r = farmSystem.craftFertilizerFromFish();
      if (r.ok) toast(`天然堆肥完成，获得「天然海洋鱼肥 ×${r.outCount}」！`);
      else if (r.reason) toast(r.reason, 'neutral');
      render();
    });
    bodyEl.querySelectorAll('[data-craft-bait]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const r = farmSystem.craftBait(btn.dataset.craftBait);
        if (r.ok) toast(`手作成功！获得「${r.recipe.nameZh}」！`);
        else if (r.reason) toast(r.reason, 'neutral');
        render();
      });
    });
  }

  function render() {
    if (!modalEl || !bodyEl) return;
    const sum = farmSystem.getSummary();
    if (subtitleEl) {
      subtitleEl.textContent = `已种植 ${sum.plantedCount}/12 格 · 待浇水 ${sum.needsWaterCount} 格 · 可收获 ${sum.ripeCount} 格 · 贝币 ${gameState.data.coins}`;
    }
    tabBtns.forEach((b) => b.classList.toggle('active', b.dataset.farmTab === activeTab));

    if (activeTab === 'plots') renderPlotsTab();
    else if (activeTab === 'shop') renderShopTab();
    else renderCraftTab();
  }

  function open(tab = 'plots') {
    if (!modalEl) return;
    isOpen = true;
    activeTab = tab;
    modalEl.classList.remove('hidden');
    render();
    eventBus.emit('ui:cardOpen', { kind: 'farm' });
  }

  function close() {
    if (!isOpen || !modalEl) return;
    isOpen = false;
    modalEl.classList.add('hidden');
  }

  btnClose?.addEventListener('click', close);
  modalEl?.addEventListener('click', (e) => {
    if (e.target === modalEl) close();
  });
  tabBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      activeTab = btn.dataset.farmTab;
      render();
    });
  });

  eventBus.on('farm:changed', () => {
    if (isOpen) render();
  });

  return {
    open,
    close,
    isOpen: () => isOpen,
    render,
  };
}
