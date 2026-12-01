import {
  SUNROOM_UPGRADE_SPEC,
  GRID_STEP,
  BASE_ROOM_BOUNDS,
  SUNROOM_WING_BOUNDS,
  HOME_RED_ZONES,
  HOME_FURNITURE_BY_ID,
  createDefaultHomeState,
} from '../data/homeDecorCatalog.js';
import { getCropSpec } from '../data/farmCatalog.js';

/**
 * Pure Logic Home Sunroom Upgrade, 0.25m Grid Furniture Placement & Greenhouse Pots Engine
 * (`src/systems/homeDecorSystem.js`).
 * Zero Three.js dependency -> 100% unit-testable in Node!
 */

export function snapToHomeGrid(v) {
  return Math.round(v / GRID_STEP) * GRID_STEP;
}

export function getFurnitureFootprint(itemSpec, x, z, rotSteps = 0) {
  const rot = ((rotSteps % 4) + 4) % 4;
  const swapped = rot === 1 || rot === 3;
  const w = swapped ? itemSpec.size[1] : itemSpec.size[0];
  const d = swapped ? itemSpec.size[0] : itemSpec.size[1];
  return {
    minX: x - w * 0.5,
    maxX: x + w * 0.5,
    minZ: z - d * 0.5,
    maxZ: z + d * 0.5,
    w,
    d,
  };
}

function rectsOverlap(a, b, pad = 0.02) {
  return (
    a.minX < b.maxX - pad &&
    a.maxX > b.minX + pad &&
    a.minZ < b.maxZ - pad &&
    a.maxZ > b.minZ + pad
  );
}

export function isFootprintInsideHome(fp, sunroomBuilt = false) {
  const inMain =
    fp.minX >= BASE_ROOM_BOUNDS.minX - 0.01 &&
    fp.maxX <= BASE_ROOM_BOUNDS.maxX + 0.01 &&
    fp.minZ >= BASE_ROOM_BOUNDS.minZ - 0.01 &&
    fp.maxZ <= BASE_ROOM_BOUNDS.maxZ + 0.01;
  if (inMain) return true;
  if (!sunroomBuilt) return false;

  // Allow spanning cleanly through the east archway into the sunroom wing!
  const inCombinedX =
    fp.minX >= BASE_ROOM_BOUNDS.minX - 0.01 && fp.maxX <= SUNROOM_WING_BOUNDS.maxX + 0.01;
  if (!inCombinedX) return false;
  if (fp.maxX > BASE_ROOM_BOUNDS.maxX + 0.01) {
    return fp.minZ >= SUNROOM_WING_BOUNDS.minZ - 0.01 && fp.maxZ <= SUNROOM_WING_BOUNDS.maxZ + 0.01;
  }
  return fp.minZ >= BASE_ROOM_BOUNDS.minZ - 0.01 && fp.maxZ <= BASE_ROOM_BOUNDS.maxZ + 0.01;
}

export function createHomeDecorSystem({ gameState, eventBus, economyEngine = null, adapters = {} }) {
  function getHome() {
    if (!gameState.data.home || typeof gameState.data.home !== 'object') {
      gameState.data.home = createDefaultHomeState();
    }
    const h = gameState.data.home;
    if (!h.ownedFurniture) h.ownedFurniture = {};
    if (!Array.isArray(h.placedFurniture)) h.placedFurniture = [];
    if (!Array.isArray(h.greenhousePots) || h.greenhousePots.length !== 2) {
      h.greenhousePots = [
        { slot: 0, cropId: null, growthDays: 0, watered: false },
        { slot: 1, cropId: null, growthDays: 0, watered: false },
      ];
    }
    return h;
  }

  function notify(saveNowFlag = false) {
    const h = getHome();
    adapters.syncHomeVisuals?.(h);
    eventBus?.emit('home:changed', h);
    eventBus?.emit('state:changed', gameState.data);
    if (saveNowFlag) gameState.saveNow?.();
    else gameState.scheduleSave?.();
  }

  function getAquariumCapacity() {
    return getHome().sunroomBuilt
      ? SUNROOM_UPGRADE_SPEC.aquariumCapSunroom
      : SUNROOM_UPGRADE_SPEC.aquariumCapBase;
  }

  function getPlacedCount(itemId) {
    return getHome().placedFurniture.filter((p) => p.itemId === itemId).length;
  }

  function getAvailableCount(itemId) {
    const owned = getHome().ownedFurniture[itemId] || 0;
    return Math.max(0, owned - getPlacedCount(itemId));
  }

  function validatePlacement(itemId, rawX, rawZ, rotSteps = 0, ignoreUid = null) {
    const spec = HOME_FURNITURE_BY_ID[itemId];
    if (!spec) return { ok: false, reason: '未知家具编号' };
    const x = snapToHomeGrid(rawX);
    const z = snapToHomeGrid(rawZ);
    const rot = ((Math.round(rotSteps) % 4) + 4) % 4;
    const fp = getFurnitureFootprint(spec, x, z, rot);
    const h = getHome();

    if (!isFootprintInsideHome(fp, h.sunroomBuilt)) {
      return {
        ok: false,
        reason: h.sunroomBuilt ? '超出室内地板与阳光房边界' : '超出主屋地板范围（扩建二阶阳光房可解锁东翼空间）',
        x,
        z,
        rot,
        fp,
      };
    }

    for (const rz of HOME_RED_ZONES) {
      if (rectsOverlap(fp, rz, 0.02)) {
        return {
          ok: false,
          reason: `不可遮挡「${rz.labelZh}」，保证进出门与交互畅通`,
          x,
          z,
          rot,
          fp,
        };
      }
    }

    // Solid furniture cannot overlap other solid furniture (rugs CAN sit underneath solid pieces!)
    if (!spec.walkable) {
      for (const other of h.placedFurniture) {
        if (other.uid === ignoreUid) continue;
        const oSpec = HOME_FURNITURE_BY_ID[other.itemId];
        if (!oSpec || oSpec.walkable) continue;
        const oFp = getFurnitureFootprint(oSpec, other.x, other.z, other.rot);
        if (rectsOverlap(fp, oFp, 0.03)) {
          return {
            ok: false,
            reason: `与已摆放的「${oSpec.nameZh}」位置重叠`,
            x,
            z,
            rot,
            fp,
          };
        }
      }
    }

    return { ok: true, x, z, rot, fp };
  }

  function buyFurniture(itemId) {
    const spec = HOME_FURNITURE_BY_ID[itemId];
    if (!spec) return { ok: false, reason: '未知家具' };
    if ((gameState.data.coins || 0) < spec.price) {
      return { ok: false, reason: `贝币不足，购买「${spec.nameZh}」需要 ${spec.price} 贝币` };
    }
    gameState.addCoins(-spec.price);
    const h = getHome();
    h.ownedFurniture[itemId] = (h.ownedFurniture[itemId] || 0) + 1;
    eventBus?.emit('shop:bought', { kind: 'furniture', id: itemId, price: spec.price });
    notify(true);
    return { ok: true, spec, owned: h.ownedFurniture[itemId] };
  }

  function placeFurniture(itemId, rawX, rawZ, rotSteps = 0) {
    if (getAvailableCount(itemId) <= 0) {
      return { ok: false, reason: '收纳箱中该家具已全部摆出，可先购买更多或收回' };
    }
    const chk = validatePlacement(itemId, rawX, rawZ, rotSteps, null);
    if (!chk.ok) return chk;
    const h = getHome();
    const uid = `f_${Date.now().toString(36)}_${Math.floor(Math.random() * 9999)}`;
    const record = { uid, itemId, x: chk.x, z: chk.z, rot: chk.rot };
    h.placedFurniture.push(record);
    eventBus?.emit('farm:sfx', { kind: 'plant' });
    notify(true);
    return { ok: true, record };
  }

  function rotateFurniture(uid) {
    const h = getHome();
    const rec = h.placedFurniture.find((p) => p.uid === uid);
    if (!rec) return { ok: false, reason: '未找到该家具' };
    const nextRot = (rec.rot + 1) % 4;
    const chk = validatePlacement(rec.itemId, rec.x, rec.z, nextRot, uid);
    if (!chk.ok) return chk;
    rec.rot = nextRot;
    eventBus?.emit('farm:sfx', { kind: 'till' });
    notify(true);
    return { ok: true, record: rec };
  }

  function removeFurniture(uid) {
    const h = getHome();
    const idx = h.placedFurniture.findIndex((p) => p.uid === uid);
    if (idx < 0) return { ok: false };
    const [removed] = h.placedFurniture.splice(idx, 1);
    eventBus?.emit('farm:sfx', { kind: 'harvest' });
    notify(true);
    return { ok: true, removed };
  }

  function getSolidCollisionBoxes() {
    const boxes = [];
    for (const rec of getHome().placedFurniture) {
      const spec = HOME_FURNITURE_BY_ID[rec.itemId];
      if (!spec || spec.walkable) continue;
      boxes.push(getFurnitureFootprint(spec, rec.x, rec.z, rec.rot));
    }
    return boxes;
  }

  /**
   * Tier-2 Sea-View Glass Sunroom Upgrade (atomic coin + warehouse goods check).
   */
  function upgradeSunroom() {
    const h = getHome();
    if (h.sunroomBuilt) return { ok: false, reason: '海景玻璃阳光房已经扩建完成啦！' };

    const availCash = economyEngine ? economyEngine.getAvailableCash() : gameState.data.coins || 0;
    if (availCash < SUNROOM_UPGRADE_SPEC.coins) {
      return {
        ok: false,
        reason: `可用贝币不足（需要 ${SUNROOM_UPGRADE_SPEC.coins} 贝币，当前可用 ${availCash}）`,
      };
    }

    if (economyEngine) {
      for (const [gid, qty] of Object.entries(SUNROOM_UPGRADE_SPEC.goods)) {
        const have = economyEngine.getWarehouseAvailableQty('stillwater', gid);
        if (have < qty) {
          const nameMap = { timber: '杉木', glass_tools: '玻璃与工具' };
          return {
            ok: false,
            reason: `静水港仓建材不足：需要「${nameMap[gid] || gid} ×${qty}」（当前可用 ${have}）`,
          };
        }
      }
    }

    gameState.data.coins = Math.max(0, (gameState.data.coins || 0) - SUNROOM_UPGRADE_SPEC.coins);
    if (economyEngine) {
      const econ = economyEngine.getEcon();
      for (const [gid, qty] of Object.entries(SUNROOM_UPGRADE_SPEC.goods)) {
        const slot = econ.ports?.stillwater?.warehouse?.[gid];
        if (slot) {
          slot.qty = Math.max(0, (slot.qty || 0) - qty);
          slot.bondedQty = Math.min(slot.bondedQty || 0, slot.qty);
        }
      }
      econ.ledger.today.upgradeSpent = (econ.ledger.today.upgradeSpent || 0) + SUNROOM_UPGRADE_SPEC.coins;
      eventBus?.emit('economy:changed', econ);
    }

    h.sunroomBuilt = true;
    h.sunroomBuiltDay = gameState.data.day || 1;
    eventBus?.emit('sfx:sunriseChord');
    eventBus?.emit('home:sunroomUpgraded', { home: h });
    notify(true);
    return { ok: true, home: h };
  }

  // ---- Indoor Greenhouse 2 Pots (Year-round constant warmth, immune to Winter slowdown!) ----
  function plantGreenhousePot(slotIdx, cropId) {
    const h = getHome();
    if (!h.sunroomBuilt) return { ok: false, reason: '请先扩建「海景玻璃阳光房」解锁室内恒温花钵' };
    const pot = h.greenhousePots[slotIdx];
    const crop = getCropSpec(cropId);
    if (!pot || !crop) return { ok: false, reason: '请选择有效花钵与种子' };
    if (pot.cropId) return { ok: false, reason: '这只花钵里已经种上作物啦' };
    if (gameState.getStackCount(crop.seedId) <= 0) {
      return { ok: false, reason: `缺少「${crop.nameZh}种子」` };
    }
    gameState.addStackItem(crop.seedId, -1, { silent: true });
    pot.cropId = crop.id;
    pot.growthDays = 0;
    pot.watered = true; // cozy auto-misting on plant!
    eventBus?.emit('farm:sfx', { kind: 'plant' });
    notify(true);
    return { ok: true, pot, crop };
  }

  function waterGreenhousePot(slotIdx) {
    const h = getHome();
    const pot = h.greenhousePots[slotIdx];
    if (!pot || !pot.cropId) return { ok: false, reason: '先种下种子再浇水哦' };
    pot.watered = true;
    eventBus?.emit('farm:sfx', { kind: 'water' });
    notify(true);
    return { ok: true, pot };
  }

  function harvestGreenhousePot(slotIdx) {
    const h = getHome();
    const pot = h.greenhousePots[slotIdx];
    if (!pot || !pot.cropId) return { ok: false, reason: '花钵暂时为空' };
    const crop = getCropSpec(pot.cropId);
    if (!crop) return { ok: false };
    if ((pot.growthDays || 0) < crop.growDays) {
      return { ok: false, reason: `还差 ${crop.growDays - (pot.growthDays || 0)} 天成熟（恒温花钵无视冬季减速）` };
    }
    const totalYield = crop.yieldMax + 1; // guaranteed lush greenhouse harvest!
    gameState.addStackItem(crop.cropItemId, totalYield, { silent: true });
    pot.cropId = null;
    pot.growthDays = 0;
    pot.watered = false;
    eventBus?.emit('farm:sfx', { kind: 'harvest' });
    eventBus?.emit('farm:harvested', { cropId: crop.id, qty: totalYield, yieldCount: totalYield, greenhouse: true });
    notify(true);
    return { ok: true, crop, yieldCount: totalYield };
  }

  function advanceGreenhouseOvernight() {
    const h = getHome();
    if (!h.sunroomBuilt) return 0;
    let grew = 0;
    for (const pot of h.greenhousePots) {
      if (!pot.cropId) continue;
      const crop = getCropSpec(pot.cropId);
      if (crop && pot.watered && (pot.growthDays || 0) < crop.growDays) {
        pot.growthDays += 1;
        grew++;
      }
      pot.watered = false;
    }
    if (grew > 0) notify(false);
    return grew;
  }

  eventBus?.on('day:started', ({ fromSleep }) => {
    if (fromSleep) advanceGreenhouseOvernight();
  });

  adapters.syncHomeVisuals?.(getHome());

  return {
    getHome,
    getAquariumCapacity,
    getPlacedCount,
    getAvailableCount,
    validatePlacement,
    buyFurniture,
    placeFurniture,
    rotateFurniture,
    removeFurniture,
    getSolidCollisionBoxes,
    upgradeSunroom,
    plantGreenhousePot,
    waterGreenhousePot,
    harvestGreenhousePot,
    advanceGreenhouseOvernight,
  };
}
