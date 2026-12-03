import './homeDecorModal.css';
import {
  SUNROOM_UPGRADE_SPEC,
  BASE_ROOM_BOUNDS,
  SUNROOM_WING_BOUNDS,
  HOME_RED_ZONES,
  FURNITURE_SETS,
  HOME_FURNITURE_CATALOG,
  HOME_FURNITURE_BY_ID,
  renderFurnitureIcon,
} from '../data/homeDecorCatalog.js';
import { FARM_CROPS, getCropSpec } from '../data/farmCatalog.js';

/**
 * Lazy-loaded Cozy Storybook Home Decor, 0.25m Grid Blueprint & Tier-2 Glass Sunroom Workbench
 * (`src/ui/homeDecorModal.js`, opened via `H` key, HUD button, or indoor decor anchor).
 */
export function createHomeDecorModal({ gameState, homeDecorSystem, economyEngine, showToast }) {
  let dialogEl = document.getElementById('home-decor-dialog');
  if (!dialogEl) {
    dialogEl = document.createElement('dialog');
    dialogEl.id = 'home-decor-dialog';
    dialogEl.className = 'home-decor-dialog';
    document.body.appendChild(dialogEl);
  }

  let activeTab = 'layout'; // 'layout' | 'shop' | 'sunroom'
  let selectedItemId = HOME_FURNITURE_CATALOG[0].id;
  let placeRot = 0;
  let selectedPlacedUid = null;
  let greenhouseCropId = 'moonberry';

  function toast(text, mood = 'happy') {
    showToast?.({ text, portrait: 'player', mood });
  }

  function close() {
    if (dialogEl.open) dialogEl.close();
  }

  function open(tab = 'layout') {
    activeTab = tab;
    render();
    if (!dialogEl.open) dialogEl.showModal();
  }

  function renderLayoutTab(h) {
    const minX = BASE_ROOM_BOUNDS.minX;
    const maxX = h.sunroomBuilt ? SUNROOM_WING_BOUNDS.maxX : BASE_ROOM_BOUNDS.maxX;
    const minZ = BASE_ROOM_BOUNDS.minZ;
    const maxZ = BASE_ROOM_BOUNDS.maxZ;
    const spanX = maxX - minX;
    const spanZ = maxZ - minZ;

    const toPctX = (x) => (((x - minX) / spanX) * 100).toFixed(2);
    const toPctZ = (z) => (((z - minZ) / spanZ) * 100).toFixed(2);
    const toPctW = (w) => ((w / spanX) * 100).toFixed(2);
    const toPctH = (d) => ((d / spanZ) * 100).toFixed(2);

    const ownedItems = HOME_FURNITURE_CATALOG.filter((it) => (h.ownedFurniture[it.id] || 0) > 0);
    if (ownedItems.length && !ownedItems.some((it) => it.id === selectedItemId)) {
      selectedItemId = ownedItems[0].id;
    }

    const redZoneHtml = HOME_RED_ZONES.map((rz) => {
      const x1 = Math.max(minX, rz.minX);
      const x2 = Math.min(maxX, rz.maxX);
      const z1 = Math.max(minZ, rz.minZ);
      const z2 = Math.min(maxZ, rz.maxZ);
      return `
      <div class="hd-red-zone" style="left:${toPctX(x1)}%;top:${toPctZ(z1)}%;width:${toPctW(Math.max(0.1, x2 - x1))}%;height:${toPctH(Math.max(0.1, z2 - z1))}%;" title="${rz.labelZh}（不可遮挡）">
        <span>${rz.labelZh}</span>
      </div>`;
    }).join('');

    const placedHtml = h.placedFurniture
      .map((rec) => {
        const spec = HOME_FURNITURE_BY_ID[rec.itemId];
        if (!spec) return '';
        const swapped = (rec.rot || 0) % 2 === 1;
        const w = swapped ? spec.size[1] : spec.size[0];
        const d = swapped ? spec.size[0] : spec.size[1];
        const isSel = rec.uid === selectedPlacedUid;
        return `
        <button type="button" class="hd-placed-chip ${spec.walkable ? 'is-rug' : ''} ${isSel ? 'selected' : ''}" data-pick-uid="${rec.uid}"
          style="left:${toPctX(rec.x - w * 0.5)}%;top:${toPctZ(rec.z - d * 0.5)}%;width:${toPctW(w)}%;height:${toPctH(d)}%;background:${spec.accentHex}${spec.walkable ? '44' : 'cc'};"
          title="${spec.nameZh}（点击选中旋转或收回）">
          ${renderFurnitureIcon(spec, 'hd-chip-img')}
        </button>`;
      })
      .join('');

    const selPlaced = h.placedFurniture.find((p) => p.uid === selectedPlacedUid);
    const selPlacedSpec = selPlaced ? HOME_FURNITURE_BY_ID[selPlaced.itemId] : null;

    return `
      <div class="hd-layout-wrap">
        <div class="hd-plan-col">
          <div class="hd-plan-head">
            <span>📐 0.25m 室内蓝图（点击空位摆放 · 门/床/鱼缸/灶台自动防穿模）</span>
            <button type="button" class="hd-soft-btn" data-act="rot-place">↻ 旋转角度 (${placeRot * 90}°)</button>
          </div>
          <div id="hd-floorplan" class="hd-floorplan ${h.sunroomBuilt ? 'has-sunroom' : ''}" data-minx="${minX}" data-maxx="${maxX}" data-minz="${minZ}" data-maxz="${maxZ}">
            ${h.sunroomBuilt ? `<div class="hd-sunroom-zone" style="left:${toPctX(BASE_ROOM_BOUNDS.maxX)}%;top:${toPctZ(SUNROOM_WING_BOUNDS.minZ)}%;width:${toPctW(SUNROOM_WING_BOUNDS.maxX - BASE_ROOM_BOUNDS.maxX)}%;height:${toPctH(SUNROOM_WING_BOUNDS.maxZ - SUNROOM_WING_BOUNDS.minZ)}%;"><span>🌿 东翼阳光房</span></div>` : ''}
            ${redZoneHtml}
            ${placedHtml}
          </div>
          ${
            selPlaced && selPlacedSpec
              ? `<div class="hd-selected-bar">
                  <span class="hd-sel-label">已选中：${renderFurnitureIcon(selPlacedSpec, 'hd-inline-img')} <b>${selPlacedSpec.nameZh}</b>（角度 ${selPlaced.rot * 90}°）</span>
                  <div class="hd-sel-actions">
                    ${
                      selPlacedSpec.walkable &&
                      selectedItemId &&
                      HOME_FURNITURE_BY_ID[selectedItemId] &&
                      !HOME_FURNITURE_BY_ID[selectedItemId].walkable
                        ? `<button type="button" class="hd-soft-btn" data-act="place-on-rug" data-uid="${selPlaced.uid}">🪑 在毯上摆放选中家具</button>`
                        : ''
                    }
                    <button type="button" class="hd-soft-btn" data-act="rot-uid" data-uid="${selPlaced.uid}">↻ 旋转 90°</button>
                    <button type="button" class="hd-danger-btn" data-act="rm-uid" data-uid="${selPlaced.uid}">📦 收回仓库</button>
                  </div>
                </div>`
              : `<div class="hd-tip-line">💡 先在右侧选中一件库存家具，再点击蓝图空白处即可稳妥摆入 3D 小屋！</div>`
          }
        </div>
        <div class="hd-inv-col">
          <div class="hd-col-title">🧰 我的家具收纳箱</div>
          <div class="hd-inv-list">
            ${
              ownedItems.length
                ? ownedItems
                    .map((it) => {
                      const avail = homeDecorSystem.getAvailableCount(it.id);
                      const owned = h.ownedFurniture[it.id] || 0;
                      return `
                        <button type="button" class="hd-inv-item ${selectedItemId === it.id ? 'active' : ''}" data-pick-item="${it.id}">
                          <span class="hd-inv-ico">${renderFurnitureIcon(it, 'hd-inv-img')}</span>
                          <div class="hd-inv-info">
                            <b>${it.nameZh}</b>
                            <small>${it.walkable ? '可踩踏地毯' : '实体碰撞'} · 可摆 ${avail} / 共 ${owned}</small>
                          </div>
                        </button>`;
                    })
                    .join('')
                : '<div class="hd-tip-line">收纳箱暂无家具，去「手作家具小铺」挑几件吧！</div>'
            }
          </div>
        </div>
      </div>
    `;
  }

  function renderShopTab(h) {
    const coins = gameState.data.coins || 0;
    return Object.values(FURNITURE_SETS)
      .map((set) => {
        const items = HOME_FURNITURE_CATALOG.filter((it) => it.set === set.id);
        return `
          <div class="hd-shop-group">
            <div class="hd-col-title">${set.icon} ${set.nameZh}</div>
            <div class="hd-shop-grid">
              ${items
                .map((it) => {
                  const owned = h.ownedFurniture[it.id] || 0;
                  const canAfford = coins >= it.price;
                  return `
                    <div class="hd-shop-card">
                      <div class="hd-shop-top">
                        <span class="hd-shop-ico">${renderFurnitureIcon(it, 'hd-shop-img')}</span>
                        <div>
                          <b>${it.nameZh}</b>
                          <small>已拥有 ${owned} 件 · ${it.walkable ? '可踩踏' : `${it.size[0]}×${it.size[1]}m`}</small>
                        </div>
                      </div>
                      <div class="hd-shop-desc">${it.desc}</div>
                      <button type="button" class="hd-primary-btn" data-buy-item="${it.id}" ${canAfford ? '' : 'disabled'}>
                        💰 ${it.price} 贝币购买
                      </button>
                    </div>`;
                })
                .join('')}
            </div>
          </div>`;
      })
      .join('');
  }

  function renderSunroomTab(h) {
    const availCash = economyEngine ? economyEngine.getAvailableCash() : gameState.data.coins || 0;
    const timberHave = economyEngine ? economyEngine.getWarehouseAvailableQty('stillwater', 'timber') : 0;
    const glassHave = economyEngine ? economyEngine.getWarehouseAvailableQty('stillwater', 'glass_tools') : 0;
    const canUpgrade =
      !h.sunroomBuilt &&
      availCash >= SUNROOM_UPGRADE_SPEC.coins &&
      timberHave >= SUNROOM_UPGRADE_SPEC.goods.timber &&
      glassHave >= SUNROOM_UPGRADE_SPEC.goods.glass_tools;

    const potsHtml = h.greenhousePots
      .map((pot) => {
        const crop = pot.cropId ? getCropSpec(pot.cropId) : null;
        const ripe = crop && (pot.growthDays || 0) >= crop.growDays;
        return `
          <div class="hd-pot-card">
            <div class="hd-pot-title">🪴 恒温花钵 #${pot.slot + 1}</div>
            ${
              !h.sunroomBuilt
                ? '<div class="hd-shop-desc">扩建二阶海景玻璃阳光房后自动解锁</div>'
                : !crop
                ? `<div class="hd-shop-desc">空花钵（四季恒温，冬季亦无减速）</div>
                   <button type="button" class="hd-primary-btn" data-pot-plant="${pot.slot}">种下所选种子</button>`
                : ripe
                ? `<div class="hd-shop-desc">✨ 「${crop.nameZh}」已成熟（温室丰产 +1）！</div>
                   <button type="button" class="hd-primary-btn" data-pot-harvest="${pot.slot}">立即收获</button>`
                : `<div class="hd-shop-desc">生长中：${crop.nameZh}（${pot.growthDays}/${crop.growDays}天 · ${pot.watered ? '💧已保湿' : '待浇水'}）</div>
                   <button type="button" class="hd-soft-btn" data-pot-water="${pot.slot}" ${pot.watered ? 'disabled' : ''}>${pot.watered ? '今日已保湿' : '💧 轻洒温水'}</button>`
            }
          </div>`;
      })
      .join('');

    return `
      <div class="hd-sunroom-card">
        <div class="hd-sunroom-head">
          <div>
            <h3>🏡 ${SUNROOM_UPGRADE_SPEC.nameZh}</h3>
            <p>当前状态：<b>${h.sunroomBuilt ? `✨ 第 ${h.sunroomBuiltDay} 天已落成启用` : '待扩建（主屋一阶）'}</b> · 鱼缸上限 <b>${homeDecorSystem.getAquariumCapacity()} 尾</b></p>
          </div>
          ${
            h.sunroomBuilt
              ? '<span class="hd-done-badge">已扩建落成 ✓</span>'
              : `<button type="button" class="hd-primary-btn" data-act="upgrade-sunroom" ${canUpgrade ? '' : 'disabled'}>✨ 动工扩建阳光房</button>`
          }
        </div>
        <ul class="hd-perk-list">
          ${SUNROOM_UPGRADE_SPEC.perksZh.map((p) => `<li>🌸 ${p}</li>`).join('')}
        </ul>
        ${
          !h.sunroomBuilt
            ? `<div class="hd-req-row">
                <span>需要建材（自静水港仓扣除）：</span>
                <b class="${availCash >= SUNROOM_UPGRADE_SPEC.coins ? 'ok' : 'miss'}">💰 贝币 ${availCash}/${SUNROOM_UPGRADE_SPEC.coins}</b>
                <b class="${timberHave >= SUNROOM_UPGRADE_SPEC.goods.timber ? 'ok' : 'miss'}">🪵 杉木 ${timberHave}/${SUNROOM_UPGRADE_SPEC.goods.timber}</b>
                <b class="${glassHave >= SUNROOM_UPGRADE_SPEC.goods.glass_tools ? 'ok' : 'miss'}">🔧 玻璃工具 ${glassHave}/${SUNROOM_UPGRADE_SPEC.goods.glass_tools}</b>
              </div>`
            : ''
        }
      </div>
      <div class="hd-gh-section">
        <div class="hd-col-title">🌺 阳光房四季恒温花钵（选择播种作物）</div>
        <div class="hd-seed-row">
          ${FARM_CROPS.map(
            (c) => `
            <button type="button" class="hd-soft-btn ${greenhouseCropId === c.id ? 'active' : ''}" data-gh-crop="${c.id}">
              ${c.nameZh} (种×${gameState.getStackCount(c.seedId)})
            </button>`
          ).join('')}
        </div>
        <div class="hd-pot-grid">${potsHtml}</div>
      </div>
    `;
  }

  function render() {
    const h = homeDecorSystem.getHome();
    const coins = gameState.data.coins || 0;
    dialogEl.innerHTML = `
      <div class="hd-shell">
        <div class="hd-header">
          <div>
            <div class="hd-title">🏡 自家海景小屋 · 阳光房与家具工坊</div>
            <div class="hd-sub">💰 贝币 ${coins} · 已摆放 ${h.placedFurniture.length} 件家具 · 生态鱼缸上限 ${homeDecorSystem.getAquariumCapacity()} 尾</div>
          </div>
          <button type="button" class="hd-close-btn" data-act="close" aria-label="关闭">×</button>
        </div>
        <div class="hd-tabs">
          <button type="button" class="hd-tab-btn ${activeTab === 'layout' ? 'active' : ''}" data-tab="layout">🛋️ 室内网格布置</button>
          <button type="button" class="hd-tab-btn ${activeTab === 'shop' ? 'active' : ''}" data-tab="shop">🛍️ 16件手作家具</button>
          <button type="button" class="hd-tab-btn ${activeTab === 'sunroom' ? 'active' : ''}" data-tab="sunroom">🌿 阳光房与恒温花钵</button>
        </div>
        <div class="hd-body">
          ${activeTab === 'layout' ? renderLayoutTab(h) : activeTab === 'shop' ? renderShopTab(h) : renderSunroomTab(h)}
        </div>
      </div>
    `;
  }

  dialogEl.addEventListener('click', (e) => {
    if (e.target === dialogEl) {
      close();
      return;
    }
    const target = e.target.closest('button, #hd-floorplan');
    if (!target) return;

    if (target.dataset.act === 'close') {
      close();
      return;
    }
    if (target.dataset.tab) {
      activeTab = target.dataset.tab;
      render();
      return;
    }
    if (target.dataset.act === 'rot-place') {
      placeRot = (placeRot + 1) % 4;
      render();
      return;
    }
    if (target.dataset.pickItem) {
      selectedItemId = target.dataset.pickItem;
      selectedPlacedUid = null;
      render();
      return;
    }
    if (target.dataset.pickUid) {
      selectedPlacedUid = target.dataset.pickUid;
      render();
      return;
    }
    if (target.dataset.act === 'place-on-rug') {
      const rug = homeDecorSystem.getHome().placedFurniture.find((p) => p.uid === target.dataset.uid);
      if (rug) {
        const r = homeDecorSystem.placeFurniture(selectedItemId, rug.x, rug.z, placeRot);
        if (r.ok) {
          selectedPlacedUid = r.record.uid;
          toast(`已将「${HOME_FURNITURE_BY_ID[selectedItemId]?.nameZh}」摆放到地毯上方！`);
        } else {
          toast(r.reason, 'neutral');
        }
      }
      render();
      return;
    }
    if (target.dataset.act === 'rot-uid') {
      const r = homeDecorSystem.rotateFurniture(target.dataset.uid);
      if (!r.ok) toast(r.reason, 'neutral');
      render();
      return;
    }
    if (target.dataset.act === 'rm-uid') {
      homeDecorSystem.removeFurniture(target.dataset.uid);
      selectedPlacedUid = null;
      toast('已将家具收回收纳箱。');
      render();
      return;
    }
    if (target.dataset.buyItem) {
      const r = homeDecorSystem.buyFurniture(target.dataset.buyItem);
      toast(r.ok ? `已购入「${r.spec.nameZh}」，可前往室内蓝图摆放！` : r.reason, r.ok ? 'happy' : 'neutral');
      render();
      return;
    }
    if (target.dataset.act === 'upgrade-sunroom') {
      const r = homeDecorSystem.upgradeSunroom();
      toast(
        r.ok ? '🎉 二阶海景玻璃阳光房落成！室内面积扩容 + 珊瑚水族箱升至 10 尾 + 2 只恒温花钵解锁！' : r.reason,
        r.ok ? 'happy' : 'neutral'
      );
      render();
      return;
    }
    if (target.dataset.ghCrop) {
      greenhouseCropId = target.dataset.ghCrop;
      render();
      return;
    }
    if (target.dataset.potPlant !== undefined) {
      const r = homeDecorSystem.plantGreenhousePot(Number(target.dataset.potPlant), greenhouseCropId);
      toast(r.ok ? `已在恒温花钵种下「${r.crop.nameZh}」！` : r.reason, r.ok ? 'happy' : 'neutral');
      render();
      return;
    }
    if (target.dataset.potWater !== undefined) {
      const r = homeDecorSystem.waterGreenhousePot(Number(target.dataset.potWater));
      toast(r.ok ? '已为恒温花钵轻洒温水。' : r.reason, r.ok ? 'happy' : 'neutral');
      render();
      return;
    }
    if (target.dataset.potHarvest !== undefined) {
      const r = homeDecorSystem.harvestGreenhousePot(Number(target.dataset.potHarvest));
      toast(r.ok ? `✨ 温室丰收：${r.crop.nameZh} ×${r.yieldCount}！` : r.reason, r.ok ? 'happy' : 'neutral');
      render();
      return;
    }
    const floorplanEl = e.target.closest('#hd-floorplan');
    if (floorplanEl && !e.target.closest('.hd-placed-chip')) {
      const rect = floorplanEl.getBoundingClientRect();
      const u = (e.clientX - rect.left) / Math.max(1, rect.width);
      const v = (e.clientY - rect.top) / Math.max(1, rect.height);
      const minX = parseFloat(floorplanEl.dataset.minx);
      const maxX = parseFloat(floorplanEl.dataset.maxx);
      const minZ = parseFloat(floorplanEl.dataset.minz);
      const maxZ = parseFloat(floorplanEl.dataset.maxz);
      const lx = minX + u * (maxX - minX);
      const lz = minZ + v * (maxZ - minZ);
      const r = homeDecorSystem.placeFurniture(selectedItemId, lx, lz, placeRot);
      if (r.ok) {
        selectedPlacedUid = r.record.uid;
        toast(`已将「${HOME_FURNITURE_BY_ID[selectedItemId]?.nameZh}」摆入小屋！`);
      } else {
        toast(r.reason, 'neutral');
      }
      render();
    }
  });

  return {
    open,
    close,
    isOpen: () => Boolean(dialogEl?.open),
  };
}
