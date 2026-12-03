import {
  isIslandDataReady,
  getIslandLots,
  getIslandBounds,
  sampleIslandHeightmap,
  sampleIslandSplat,
} from '../world/islandData.js';
import { ISLAND_MAP_ILLUSTRATION } from '../core/assetRegistry.js';

/**
 * Cozy Storybook Parchment Island Map & 4-Zone Fast-Travel Signpost Modal (`src/ui/islandMinimap.js`).
 * Renders a crisp live cartographic map of Stillwater Isle directly from the 16-bit heightmap &
 * 4-channel splatmap, showing live player & boat coordinates plus 1-click travel to the 4 core zones.
 */
export const FAST_TRAVEL_SPOTS = [
  {
    id: 'south_bay',
    nameZh: '南岸旧渔湾',
    subZh: '自家红顶小屋 · 12格菜地 · 渔市与灯塔',
    walkPos: { x: 2.2, z: -19.8, yaw: Math.PI },
    sailPos: { x: -1.15, z: 0.85, yaw: 0.42 },
    mapPos: { x: 2, z: -22 },
    badge: '🏠 起点港',
  },
  {
    id: 'market_plaza',
    nameZh: '中央市集广场',
    subZh: '静水交易所 · 自治议事堂 · 海滨小酒馆',
    walkPos: { x: 0.0, z: -46.2, yaw: Math.PI },
    sailPos: null,
    mapPos: { x: 0, z: -49 },
    badge: '🏛️ 镇中心',
  },
  {
    id: 'east_harbor',
    nameZh: '东岸深水商港',
    subZh: '海关货栈 · 烟熏罐头坊 · 造船坊与商船泊位',
    walkPos: { x: 52.8, z: -52.8, yaw: Math.PI * 0.5 },
    sailPos: { x: 70.0, z: -36.0, yaw: Math.PI * 0.55 },
    mapPos: { x: 60, z: -53 },
    badge: '⛵ 贸易港',
  },
  {
    id: 'west_windmill',
    nameZh: '西部风车农谷',
    subZh: '向阳风车磨坊 · 四层海滨梯田 · 北峰步道',
    walkPos: { x: -54.5, z: -64.8, yaw: -0.6 },
    sailPos: null,
    mapPos: { x: -60, z: -65 },
    badge: '🌾 风车谷',
  },
  {
    id: 'reef_driftwood',
    reefId: 'driftwood_reef',
    nameZh: '西外海 · 杉木礁',
    subZh: '系船登礁拾浮木与漂流瓶 · 叶海马/秋鲑栖息',
    walkPos: null,
    sailPos: { x: -120.0, z: -38.0, yaw: -2.4 },
    mapPos: { x: -135, z: -46 },
    badge: '🏝️ 外海礁',
    isOuterReef: true,
  },
  {
    id: 'reef_quartz',
    reefId: 'quartz_reef',
    nameZh: '东北外海 · 白石礁',
    subZh: '石英潮汐池海盐结晶 · 鹦鹉螺/翻车鱼/冰海天使',
    walkPos: null,
    sailPos: { x: 118.0, z: -98.0, yaw: 0.7 },
    mapPos: { x: 132, z: -113 },
    badge: '💎 外海礁',
    isOuterReef: true,
  },
  {
    id: 'reef_pearl',
    reefId: 'pearl_reef',
    nameZh: '东南外海 · 贝珠礁',
    subZh: '发光珍珠母贝与花种 · 珍珠蝶鱼/鬼蝠鲼栖息',
    walkPos: null,
    sailPos: { x: 56.0, z: 48.0, yaw: 0.1 },
    mapPos: { x: 58, z: 65 },
    badge: '🦪 外海礁',
    isOuterReef: true,
  },
];

export function createIslandMinimap({
  gameState,
  boat,
  town,
  playerController,
  cameraDirector,
  eventBus,
  showToast,
}) {
  const modalEl = document.getElementById('island-map-modal');
  const canvasEl = document.getElementById('island-map-canvas');
  const btnClose = document.getElementById('btn-close-island-map');
  const travelGridEl = document.getElementById('island-travel-grid');
  const statusEl = document.getElementById('island-map-coords');

  let isOpen = false;
  let baseCanvas = null;
  let parchmentImg = null;
  let parchmentReady = false;

  if (typeof Image !== 'undefined') {
    parchmentImg = new Image();
    parchmentImg.onload = () => {
      parchmentReady = true;
      if (isOpen) renderLiveOverlay();
    };
    parchmentImg.src = ISLAND_MAP_ILLUSTRATION;
  }

  function worldToParchmentPx(x, z, w, h) {
    // Maps world coordinates smoothly onto Codex's hand-painted `stillwater_island_map.jpg` layout
    // (North peaks at z≈-130 -> y≈0.20, South Bay piers at z≈-15 -> y≈0.74, West Windmill x≈-60 -> x≈0.22, East Harbor x≈60 -> x≈0.78)
    const u = Math.max(0.05, Math.min(0.95, 0.5 + x / 295));
    const v = Math.max(0.08, Math.min(0.92, 0.77 + (z + 12) / 220));
    return { px: u * w, py: v * h };
  }

  function worldToMapPx(x, z, w, h) {
    const b = getIslandBounds();
    const u = (x - b.minX) / (b.maxX - b.minX);
    const v = (z - b.minZ) / (b.maxZ - b.minZ);
    return { px: u * w, py: v * h };
  }

  function buildBaseCartography() {
    if (!canvasEl || baseCanvas) return;
    const w = canvasEl.width || 440;
    const h = canvasEl.height || 440;
    const off = document.createElement('canvas');
    off.width = w;
    off.height = h;
    const ctx = off.getContext('2d');
    const img = ctx.createImageData(w, h);
    const data = img.data;
    const b = getIslandBounds();
    const splat = { road: 0, grass: 0, sandRock: 0, farm: 0 };

    for (let py = 0; py < h; py++) {
      const wz = b.minZ + (py / (h - 1)) * (b.maxZ - b.minZ);
      for (let px = 0; px < w; px++) {
        const wx = b.minX + (px / (w - 1)) * (b.maxX - b.minX);
        const y = sampleIslandHeightmap(wx, wz);
        let r = 34;
        let g = 104;
        let bl = 132;

        if (y < 0) {
          const depth = Math.min(5, -y);
          if (depth < 1.65) {
            // Luminous coastal shallows
            const t = depth / 1.65;
            r = Math.round(118 * (1 - t) + 64 * t);
            g = Math.round(196 * (1 - t) + 154 * t);
            bl = Math.round(186 * (1 - t) + 162 * t);
          } else {
            const t = Math.min(1, (depth - 1.65) / 3.1);
            r = Math.round(64 * (1 - t) + 28 * t);
            g = Math.round(154 * (1 - t) + 84 * t);
            bl = Math.round(162 * (1 - t) + 116 * t);
          }
        } else {
          sampleIslandSplat(wx, wz, splat);
          // Warm watercolor land base tinted by elevation + splat channels
          const hi = Math.min(1, y / 15.0);
          r = Math.round(126 + hi * 28);
          g = Math.round(176 + hi * 14);
          bl = Math.round(92 + hi * 22);

          if (splat.sandRock > 0.35 || y < 0.62) {
            r = 224;
            g = 204;
            bl = 152;
          }
          if (splat.farm > 0.32) {
            r = 216;
            g = 172;
            bl = 92;
          }
          if (splat.road > 0.28) {
            r = 236;
            g = 224;
            bl = 196;
          }
          // Subtle topographic contour rings every 3.0m
          if (Math.abs((y % 3.0) - 0.15) < 0.08 && y > 1.2) {
            r = Math.round(r * 0.9);
            g = Math.round(g * 0.9);
            bl = Math.round(bl * 0.9);
          }
        }

        // Subtle warm parchment vignette
        const vx = (px / w - 0.5) * 2;
        const vy = (py / h - 0.5) * 2;
        const vig = Math.max(0, (vx * vx + vy * vy - 0.85) * 0.32);
        const idx = (py * w + px) * 4;
        data[idx] = Math.round(r * (1 - vig) + 232 * vig);
        data[idx + 1] = Math.round(g * (1 - vig) + 214 * vig);
        data[idx + 2] = Math.round(bl * (1 - vig) + 178 * vig);
        data[idx + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);

    // Draw crisp building lot footprints & outer reef labels
    const lots = getIslandLots();
    if (lots?.buildingLots) {
      for (const lot of lots.buildingLots) {
        const { px, py } = worldToMapPx(lot.position[0], lot.position[2], w, h);
        ctx.fillStyle = lot.state === 'vacant' ? 'rgba(220, 178, 92, 0.9)' : '#c84b34';
        ctx.strokeStyle = '#fffdf5';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(px, py, lot.state === 'vacant' ? 4.2 : 5.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }

    // Labels for key landmarks & outer reefs
    const labels = [
      { text: '北部双峰林场', x: 0, z: -128 },
      { text: '中央市集广场', x: 0, z: -56 },
      { text: '西部风车农谷', x: -64, z: -76 },
      { text: '东岸深水商港', x: 64, z: -64 },
      { text: '南岸旧渔湾', x: 0, z: -16 },
      ...(lots?.outerIslets || []).map((o) => ({ text: o.name, x: o.center[0], z: o.center[2] - 11 })),
    ];
    ctx.font = '700 12px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const lb of labels) {
      const { px, py } = worldToMapPx(lb.x, lb.z, w, h);
      ctx.lineWidth = 3.2;
      ctx.strokeStyle = 'rgba(255, 250, 236, 0.92)';
      ctx.strokeText(lb.text, px, py);
      ctx.fillStyle = '#3d2513';
      ctx.fillText(lb.text, px, py);
    }

    // Compass rose in top-right corner
    const cx = w - 34;
    const cy = 34;
    ctx.fillStyle = 'rgba(255, 251, 240, 0.85)';
    ctx.strokeStyle = '#7e4e25';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(cx, cy, 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#c84b34';
    ctx.beginPath();
    ctx.moveTo(cx, cy - 13);
    ctx.lineTo(cx - 4, cy);
    ctx.lineTo(cx + 4, cy);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#3d2513';
    ctx.font = '800 10px sans-serif';
    ctx.fillText('N', cx, cy + 9);

    baseCanvas = off;
  }

  function renderLiveOverlay() {
    if (!canvasEl || !isIslandDataReady()) return;
    if (!parchmentReady && !baseCanvas) buildBaseCartography();

    const ctx = canvasEl.getContext('2d');
    const w = canvasEl.width;
    const h = canvasEl.height;
    ctx.clearRect(0, 0, w, h);

    const projectPt = parchmentReady
      ? (x, z) => worldToParchmentPx(x, z, w, h)
      : (x, z) => worldToMapPx(x, z, w, h);

    if (parchmentReady && parchmentImg) {
      // Draw Codex's hand-painted parchment island map cover-fitted into the square map frame
      const imgRatio = parchmentImg.naturalWidth / Math.max(1, parchmentImg.naturalHeight);
      const boxRatio = w / Math.max(1, h);
      let sx = 0;
      let sy = 0;
      let sw = parchmentImg.naturalWidth;
      let sh = parchmentImg.naturalHeight;
      if (imgRatio > boxRatio) {
        sw = parchmentImg.naturalHeight * boxRatio;
        sx = (parchmentImg.naturalWidth - sw) * 0.5;
      } else {
        sh = parchmentImg.naturalWidth / boxRatio;
        sy = (parchmentImg.naturalHeight - sh) * 0.5;
      }
      ctx.drawImage(parchmentImg, sx, sy, sw, sh, 0, 0, w, h);
    } else if (baseCanvas) {
      ctx.drawImage(baseCanvas, 0, 0);
    }

    // Draw moored/sailing boat marker
    if (boat?.state?.pos) {
      const bp = projectPt(boat.state.pos.x, boat.state.pos.z);
      ctx.fillStyle = '#d95338';
      ctx.strokeStyle = '#fffdf6';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(bp.px, bp.py, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Draw live player marker with glowing golden halo
    const isWalking = gameState.data.playerMode === 'walking';
    const ax = isWalking ? playerController.walkerState.pos.x : boat.state.pos.x;
    const az = isWalking ? playerController.walkerState.pos.z : boat.state.pos.z;
    const pp = projectPt(ax, az);

    ctx.fillStyle = 'rgba(255, 214, 74, 0.42)';
    ctx.beginPath();
    ctx.arc(pp.px, pp.py, 12, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#2d8f84';
    ctx.strokeStyle = '#fffdf6';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(pp.px, pp.py, 6.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    if (statusEl) {
      const modeZh = isWalking ? '徒步探索中' : '环岛航行中';
      statusEl.textContent = `当前坐标 (${Math.round(ax)}, ${Math.round(az)}) · ${modeZh} · 点击下方路牌即可一键直达`;
    }
  }

  function travelTo(spotId) {
    const spot = FAST_TRAVEL_SPOTS.find((s) => s.id === spotId);
    if (!spot) return;

    const currentlySailing = gameState.data.playerMode !== 'walking';
    let recalledBoat = false;

    if (spot.isOuterReef && spot.sailPos) {
      // Sailing out to an Outer Reef: board boat cleanly if currently on foot, then arrive right by the reef jetty!
      if (!currentlySailing && playerController.boardBoat) {
        playerController.boardBoat();
      }
      if (playerController.teleportBoatTo) {
        const reefDock = town?.docks?.find((d) => d.reefId === spot.reefId);
        if (reefDock?.boatMoorPos) {
          playerController.teleportBoatTo(
            reefDock.boatMoorPos.x,
            reefDock.boatMoorPos.z,
            reefDock.boatMoorYaw ?? spot.sailPos.yaw
          );
        } else {
          playerController.teleportBoatTo(spot.sailPos.x, spot.sailPos.z, spot.sailPos.yaw);
        }
        cameraDirector.setMode('boat');
      }
    } else if (currentlySailing && spot.sailPos && playerController.teleportBoatTo) {
      playerController.teleportBoatTo(spot.sailPos.x, spot.sailPos.z, spot.sailPos.yaw);
      cameraDirector.setMode('boat');
    } else if (spot.walkPos && playerController.teleportWalkerTo) {
      // ANTI-STRANDING RULE: if boat was moored at an Outer Reef, instantly recall boat to South Bay home pier!
      if (String(gameState.data.mooredDockId || '').startsWith('dock_reef_') && boat?.moorAt) {
        const homeDock = town?.docks?.[0];
        if (homeDock?.boatMoorPos) {
          boat.moorAt(homeDock.boatMoorPos, homeDock.boatMoorYaw ?? 0.06, true);
        } else {
          boat.moorAt({ x: 1.65, y: 0, z: -12.5 }, 0.06, true);
        }
        gameState.data.mooredDockId = 'dock_home';
        gameState.scheduleSave?.();
        recalledBoat = true;
      }
      playerController.teleportWalkerTo(spot.walkPos.x, spot.walkPos.z, spot.walkPos.yaw);
      cameraDirector.setMode('walking');
    }
    close();
    if (showToast) {
      showToast({
        text: recalledBoat
          ? `已抵达「${spot.nameZh}」，并贴心将小红船同步召回南湾自家码头！`
          : `已沿静水路牌抵达「${spot.nameZh}」！`,
        portrait: 'player',
        mood: 'happy',
      });
    }
  }

  function renderTravelButtons() {
    if (!travelGridEl) return;
    travelGridEl.innerHTML = FAST_TRAVEL_SPOTS.map(
      (s) => `
      <button class="map-travel-btn" data-travel-spot="${s.id}" type="button">
        <span class="map-travel-badge">${s.badge}</span>
        <span class="map-travel-name">${s.nameZh}</span>
        <span class="map-travel-sub">${s.subZh}</span>
      </button>
    `
    ).join('');
    travelGridEl.querySelectorAll('[data-travel-spot]').forEach((btn) => {
      btn.addEventListener('click', () => travelTo(btn.dataset.travelSpot));
    });
  }

  function open() {
    if (!modalEl) return;
    isOpen = true;
    modalEl.classList.remove('hidden');
    renderTravelButtons();
    renderLiveOverlay();
    eventBus?.emit('ui:cardOpen', { kind: 'map' });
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

  // Allow clicking directly near any fast-travel landmark pin on the map canvas too!
  canvasEl?.addEventListener('click', (e) => {
    const rect = canvasEl.getBoundingClientRect();
    const cx = ((e.clientX - rect.left) / rect.width) * canvasEl.width;
    const cy = ((e.clientY - rect.top) / rect.height) * canvasEl.height;
    let best = null;
    let bestD = 42;
    for (const s of FAST_TRAVEL_SPOTS) {
      const p = worldToMapPx(s.mapPos.x, s.mapPos.z, canvasEl.width, canvasEl.height);
      const d = Math.hypot(cx - p.px, cy - p.py);
      if (d < bestD) {
        bestD = d;
        best = s;
      }
    }
    if (best) travelTo(best.id);
  });

  return {
    open,
    close,
    isOpen: () => isOpen,
    travelTo,
    update() {
      if (isOpen) renderLiveOverlay();
    },
  };
}
