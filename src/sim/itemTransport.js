import { getDirVector, getMaterialSpec } from '../sandbox/partRegistry.js';
import { worldToGridCoord } from '../sandbox/buildGrid.js';

/**
 * YOIsland (YourOwnIsland) v4.0-alpha — M2 Item Transport & Auto-Deposit System (`src/sim/itemTransport.js`).
 *
 * Implements GDD §5.3 R2, §6 #4, #5, #9, §7.1, §7.2, and §12.2:
 *   - Moving item entities along `wood_chute` slopes & `bamboo_channel`/surface water flow (capped <= 2000).
 *   - Powered `pusher_paddle` pushes items across flat landings onto chutes/channels (scaled by powerNet satisfaction).
 *   - Auto-deposits into `collect_chest` (strict 48-slot cap) OR any registered docked ship cargo receiver /
 *     `onDockCargoDeposit(wx, wy, wz, item)` callback!
 */

export const MAX_ITEM_ENTITIES = 2000;
export const DEFAULT_CHEST_SLOTS = 48;
export const DEFAULT_CHEST_STACK_LIMIT = 64;

/**
 * Deposits `count` of `itemId` into a `collect_chest` cell while strictly enforcing slot & stack capacity.
 */
export function depositIntoChest(chestCell, itemId, count = 1) {
  const chest = chestCell?.body;
  if (!chest || chest.partId !== 'collect_chest') {
    return { deposited: 0, remaining: count, usedSlots: 0, maxSlots: 0, isFull: true };
  }

  const state = chest.state;
  if (!Array.isArray(state.slots)) state.slots = [];
  const maxSlots = Math.max(1, Math.trunc(Number(state.maxSlots ?? DEFAULT_CHEST_SLOTS)));
  const stackLimit = Math.max(1, Math.trunc(Number(state.stackLimit ?? DEFAULT_CHEST_STACK_LIMIT)));

  let remaining = Math.max(0, Math.trunc(Number(count) || 0));
  let deposited = 0;

  // 1. Fill existing partial stacks of the same itemId
  for (const slot of state.slots) {
    if (remaining <= 0) break;
    if (slot.itemId === itemId && slot.count < stackLimit) {
      const add = Math.min(remaining, stackLimit - slot.count);
      slot.count += add;
      deposited += add;
      remaining -= add;
    }
  }

  // 2. Allocate new slots up to maxSlots
  while (remaining > 0 && state.slots.length < maxSlots) {
    const add = Math.min(remaining, stackLimit);
    state.slots.push({ itemId, count: add });
    deposited += add;
    remaining -= add;
  }

  const isFull =
    state.slots.length >= maxSlots && state.slots.every((s) => s.count >= stackLimit);

  return {
    deposited,
    remaining,
    usedSlots: state.slots.length,
    maxSlots,
    stackLimit,
    isFull,
  };
}

/**
 * Computes capacity & inventory summary for a `collect_chest` cell.
 */
export function getChestSummary(chestCell) {
  const chest = chestCell?.body;
  if (!chest || chest.partId !== 'collect_chest') return null;

  const state = chest.state || {};
  const slots = Array.isArray(state.slots) ? state.slots : [];
  const maxSlots = Math.max(1, Math.trunc(Number(state.maxSlots ?? DEFAULT_CHEST_SLOTS)));
  const stackLimit = Math.max(1, Math.trunc(Number(state.stackLimit ?? DEFAULT_CHEST_STACK_LIMIT)));

  let totalItems = 0;
  const countsByItem = {};
  for (const s of slots) {
    totalItems += s.count;
    countsByItem[s.itemId] = (countsByItem[s.itemId] || 0) + s.count;
  }
  const totalCapacity = maxSlots * stackLimit;
  const remainingCapacity = Math.max(0, totalCapacity - totalItems);

  return {
    usedSlots: slots.length,
    maxSlots,
    stackLimit,
    totalItems,
    totalCapacity,
    remainingCapacity,
    isFull: remainingCapacity <= 0,
    countsByItem,
    slots: slots.map((s) => ({ itemId: s.itemId, count: s.count })),
  };
}

/**
 * Withdraws all items from a `collect_chest` cell and returns `{ ok, items, totalItems }`.
 */
export function withdrawAllFromChest(chestCell) {
  const chest = chestCell?.body;
  if (!chest || chest.partId !== 'collect_chest') {
    return { ok: false, reason: 'not_chest', items: [], totalItems: 0 };
  }
  const state = chest.state || (chest.state = {});
  const slots = Array.isArray(state.slots) ? state.slots : [];
  const merged = new Map();
  let totalItems = 0;
  for (const s of slots) {
    if (!s?.itemId || !(s.count > 0)) continue;
    merged.set(s.itemId, (merged.get(s.itemId) || 0) + s.count);
    totalItems += s.count;
  }
  state.slots = [];
  const items = Array.from(merged.entries()).map(([itemId, count]) => ({ itemId, count }));
  return { ok: totalItems > 0, items, totalItems };
}

export function createItemTransport({
  buildGrid,
  waterSim = null,
  powerNet = null,
  onDockCargoDeposit = null,
} = {}) {
  if (!buildGrid) throw new Error('createItemTransport requires buildGrid');

  /** @type {Array<any>} */
  const entities = [];
  /** @type {Map<string, { id: string, wx: number, wy: number, wz: number, radius: number, onDeposit: Function }>} */
  const dockReceivers = new Map();

  let dockCallback = typeof onDockCargoDeposit === 'function' ? onDockCargoDeposit : null;
  let nextEntityId = 1;
  let chestDeposits = 0;
  let shipCargoDeposits = 0;

  function setDockCargoCallback(fn) {
    dockCallback = typeof fn === 'function' ? fn : null;
  }

  function registerDockCargoReceiver({ id, wx, wy, wz, radius = 1.8, onDeposit }) {
    if (!id || typeof onDeposit !== 'function') {
      return { ok: false, reason: 'invalid_receiver' };
    }
    dockReceivers.set(id, {
      id,
      wx: Number(wx) || 0,
      wy: Number(wy) || 0,
      wz: Number(wz) || 0,
      radius: Math.max(0.5, Number(radius) || 1.8),
      onDeposit,
    });
    return { ok: true, id };
  }

  function unregisterDockCargoReceiver(id) {
    return dockReceivers.delete(id);
  }

  function spawnItem(wx, wy, wz, itemId, count = 1, { dir = 1, t = 0.1 } = {}) {
    if (entities.length >= MAX_ITEM_ENTITIES) {
      return { ok: false, reason: 'max_entities_reached', max: MAX_ITEM_ENTITIES };
    }
    const coord = worldToGridCoord(wx, wy, wz);
    const mat = getMaterialSpec(itemId);
    const entity = {
      id: nextEntityId++,
      itemId,
      count: Math.max(1, Math.trunc(Number(count) || 1)),
      colorHex: mat?.colorHex ?? 0xf0c24b,
      cellX: coord.gx,
      cellY: coord.gy,
      cellZ: coord.gz,
      cx: coord.cx,
      cz: coord.cz,
      wx: coord.gx + 0.5,
      wy: coord.gy + 0.25,
      wz: coord.gz + 0.5,
      dir: ((Math.trunc(Number(dir) || 0) % 4) + 4) % 4,
      t: Math.max(0, Math.min(0.95, Number(t) || 0)),
      speed: 0,
      momentum: 0,
      mode: 'idle',
      ageSec: 0,
    };
    entities.push(entity);
    return { ok: true, entity };
  }

  function tryDepositToDock(nx, ny, nz, item, isTerminalExit) {
    const payload = {
      itemId: item.itemId,
      count: item.count,
      entityId: item.id,
      sourceX: item.cellX,
      sourceY: item.cellY,
      sourceZ: item.cellZ,
    };

    // 1. Check explicitly registered docked ship cargo receivers by proximity
    for (const rec of dockReceivers.values()) {
      const dx = nx + 0.5 - rec.wx;
      const dz = nz + 0.5 - rec.wz;
      const dy = Math.abs(ny - rec.wy);
      if (dx * dx + dz * dz <= rec.radius * rec.radius && dy <= 2.5) {
        const res = rec.onDeposit(nx, ny, nz, payload);
        if (res === true || res?.accepted) {
          shipCargoDeposits += item.count;
          return true;
        }
      }
    }

    // 2. Check global onDockCargoDeposit callback at terminal chute/channel drop-off
    if (isTerminalExit && dockCallback) {
      const res = dockCallback(nx, ny, nz, payload);
      if (res === true || res?.accepted) {
        shipCargoDeposits += item.count;
        return true;
      }
    }

    return false;
  }

  function isCellTraversable(wx, wy, wz) {
    const cell = buildGrid.getCell(wx, wy, wz);
    const pid = cell?.body?.partId;
    if (pid === 'wood_chute' || pid === 'bamboo_channel' || pid === 'pusher_paddle') return true;
    if (pid === 'wood_sluice' && cell.body.state?.open) return true;
    if (waterSim) {
      const w = waterSim.getWaterAt(wx, wy, wz);
      if (w && w.level > 0) return true;
    }
    return false;
  }

  function updateWorldCoords(item) {
    const vec = getDirVector(item.dir);
    item.wx = item.cellX + 0.5 + (item.t - 0.5) * vec.dx;
    item.wy = item.cellY + 0.25;
    item.wz = item.cellZ + 0.5 + (item.t - 0.5) * vec.dz;
  }

  function step(dt = 0.25, { isChunkActive = null } = {}) {
    let movedCount = 0;
    let depositedThisTick = 0;

    for (let i = entities.length - 1; i >= 0; i--) {
      const item = entities[i];
      if (isChunkActive && !isChunkActive(item.cx, item.cz)) continue;

      item.ageSec += dt;
      const cell = buildGrid.getCell(item.cellX, item.cellY, item.cellZ);
      const body = cell?.body || null;
      const pid = body?.partId || null;
      const water = waterSim ? waterSim.getWaterAt(item.cellX, item.cellY, item.cellZ) : null;

      let speed = 0;
      let mode = 'idle';

      // Determine propulsion at current cell
      if (pid === 'pusher_paddle') {
        const sat = powerNet ? powerNet.getSatisfactionAt(item.cellX, item.cellY, item.cellZ) : 0;
        if (sat > 0) {
          item.dir = body.orientation;
          speed = 2.6 * sat;
          item.momentum = 1.6;
          mode = 'pushed';
          body.state.pushPhase = ((body.state.pushPhase || 0) + dt * 4 * sat) % (Math.PI * 2);
        } else {
          speed = 0;
          mode = 'idle';
        }
      } else if (pid === 'wood_chute') {
        item.dir = body.orientation;
        const slope = body.state?.slope || 'down';
        const vec = getDirVector(item.dir);
        const lowerAhead =
          isCellTraversable(item.cellX + vec.dx, item.cellY - 1, item.cellZ + vec.dz) ||
          buildGrid.getPart(item.cellX + vec.dx, item.cellY - 1, item.cellZ + vec.dz, 'body')?.partId ===
            'collect_chest';

        if (slope === 'down' || lowerAhead) {
          speed = 2.6;
          item.momentum = Math.max(item.momentum, 1.2);
          mode = 'chute';
        } else if (item.momentum > 0) {
          speed = 1.8;
          item.momentum = Math.max(0, item.momentum - dt * 0.6);
          mode = 'chute';
        } else if (water && water.level > 0) {
          speed = 1.4;
          mode = 'water';
        } else {
          speed = 0;
          mode = 'idle';
        }
      } else if (water && water.level > 0) {
        if (pid === 'bamboo_channel' || (pid === 'wood_sluice' && body.state?.open)) {
          item.dir = body.orientation;
        } else if (water.flowDir !== null && water.flowDir !== undefined) {
          item.dir = water.flowDir;
        }
        speed = 1.2 + (water.level / 8) * 1.4;
        item.momentum = Math.max(item.momentum, 0.8);
        mode = 'water';
      } else if (item.momentum > 0) {
        speed = 1.2;
        item.momentum = Math.max(0, item.momentum - dt * 1.5);
        mode = 'pushed';
      }

      item.speed = speed;
      item.mode = mode;

      if (speed <= 0) {
        updateWorldCoords(item);
        continue;
      }

      item.t += speed * dt;
      movedCount += 1;

      // Handle cell crossings (allow at most 2 hops per tick for stability)
      let hops = 0;
      let removed = false;
      while (item.t >= 1.0 && hops < 2) {
        hops += 1;
        const vec = getDirVector(item.dir);
        const nx = item.cellX + vec.dx;
        const cy = item.cellY;
        const nz = item.cellZ + vec.dz;

        // 1) Auto-deposit into collect_chest at same level or 1 layer below
        const chestSame = buildGrid.getCell(nx, cy, nz);
        const chestBelow = buildGrid.getCell(nx, cy - 1, nz);
        const targetChest =
          chestSame?.body?.partId === 'collect_chest'
            ? chestSame
            : chestBelow?.body?.partId === 'collect_chest'
              ? chestBelow
              : null;

        if (targetChest) {
          const dep = depositIntoChest(targetChest, item.itemId, item.count);
          if (dep.deposited > 0) {
            chestDeposits += dep.deposited;
            depositedThisTick += dep.deposited;
          }
          if (dep.remaining <= 0) {
            entities.splice(i, 1);
            removed = true;
            break;
          }
          item.count = dep.remaining;
          item.t = 0.95;
          item.mode = 'blocked_full';
          break;
        }

        // 2) Determine if next cell is traversable (same level or step-down)
        const canSame = isCellTraversable(nx, cy, nz);
        const canDown = !canSame && isCellTraversable(nx, cy - 1, nz);
        const isTerminalExit = !canSame && !canDown && (pid === 'wood_chute' || pid === 'bamboo_channel' || pid === 'pusher_paddle');

        // 3) Check docked ship cargo receiver (either proximity match or terminal chute/channel exit)
        if (tryDepositToDock(nx, cy, nz, item, isTerminalExit)) {
          depositedThisTick += item.count;
          entities.splice(i, 1);
          removed = true;
          break;
        }

        if (canSame) {
          item.cellX = nx;
          item.cellY = cy;
          item.cellZ = nz;
          const c = worldToGridCoord(nx, cy, nz);
          item.cx = c.cx;
          item.cz = c.cz;
          item.t -= 1.0;
        } else if (canDown) {
          item.cellX = nx;
          item.cellY = cy - 1;
          item.cellZ = nz;
          const c = worldToGridCoord(nx, cy - 1, nz);
          item.cx = c.cx;
          item.cz = c.cz;
          item.t -= 1.0;
        } else {
          // End of line with no receiver: rest cleanly at end of current cell
          item.t = 0.95;
          item.mode = 'idle';
          item.momentum = 0;
          break;
        }
      }

      if (!removed) {
        updateWorldCoords(item);
      }
    }

    return {
      activeItems: entities.length,
      movedCount,
      depositedThisTick,
    };
  }

  function getItemsAt(wx, wy, wz) {
    const gx = Math.floor(Number(wx) || 0);
    const gy = Math.floor(Number(wy) || 0);
    const gz = Math.floor(Number(wz) || 0);
    return entities.filter((e) => e.cellX === gx && e.cellY === gy && e.cellZ === gz);
  }

  function getStats() {
    return {
      activeItems: entities.length,
      maxItems: MAX_ITEM_ENTITIES,
      chestDeposits,
      shipCargoDeposits,
      dockReceiverCount: dockReceivers.size,
    };
  }

  return {
    MAX_ITEM_ENTITIES,
    entities,
    setDockCargoCallback,
    registerDockCargoReceiver,
    unregisterDockCargoReceiver,
    spawnItem,
    step,
    getItemsAt,
    getEntities: () => entities,
    getStats,
    depositIntoChest,
    getChestSummary,
    withdrawAllFromChest,
  };
}
