import { getPartSpec } from '../sandbox/partRegistry.js';
import { keyFromWorld } from '../sandbox/buildGrid.js';

/**
 * YOIsland (YourOwnIsland) v4.0-alpha — Connected-Graph Rotational Power Network (`src/sim/powerNet.js`).
 *
 * Rules (GDD §5.3 R3 & §6 #6–#9):
 *   - Generators: `windmill` (`power = 4 * windMultiplier`), requires elevation clearance >= 3
 *     above terrain OR `state.hasMastClearance === true` / `state.mastHeight >= 3`.
 *   - Transmitters: `drive_shaft` (6-way connectivity, straight uninterrupted run <= 12 cells, corners allowed).
 *   - Consumers: `wind_pump` (consume 2), `pusher_paddle` (consume 1).
 *   - Satisfaction ratio per connected network: `s = min(1, totalSupply / totalDemand)`.
 */

const CARDINAL_6 = Object.freeze([
  { dx: 0, dy: 0, dz: -1, axis: 'z' },
  { dx: 1, dy: 0, dz: 0, axis: 'x' },
  { dx: 0, dy: 0, dz: 1, axis: 'z' },
  { dx: -1, dy: 0, dz: 0, axis: 'x' },
  { dx: 0, dy: 1, dz: 0, axis: 'y' },
  { dx: 0, dy: -1, dz: 0, axis: 'y' },
]);

const POWER_ROLES = new Set(['generator', 'shaft', 'consumer']);
export const MAX_STRAIGHT_SHAFT_RUN = 12;

export function createPowerNet({ buildGrid, getGroundHeight = null } = {}) {
  if (!buildGrid) throw new Error('createPowerNet requires buildGrid');

  let dirty = true;
  let lastWindMultiplier = null;
  /** @type {Array<any>} */
  let networks = [];
  /** @type {Map<string, any>} */
  let nodeNetworkMap = new Map();
  /** @type {Map<string, any>} */
  let nodeDetailMap = new Map();

  function isPowerPart(part) {
    if (!part) return false;
    const spec = getPartSpec(part.partId);
    return Boolean(spec && POWER_ROLES.has(spec.powerRole));
  }

  function hasWindmillClearance(cell, part) {
    const spec = getPartSpec(part.partId);
    const minElev = spec?.minElevation ?? 3;
    if (part.state?.hasMastClearance === true) return true;
    if ((Number(part.state?.mastHeight) || 0) >= minElev) return true;
    const groundY = typeof getGroundHeight === 'function' ? Number(getGroundHeight(cell.wx, cell.wz)) || 0 : 0;
    return cell.wy - groundY >= minElev;
  }

  buildGrid.addListener((ev) => {
    if (ev.type === 'load') {
      dirty = true;
      return;
    }
    const p = ev.part || ev.removed || ev.previous;
    if (isPowerPart(p)) {
      dirty = true;
    }
  });

  function markDirty() {
    dirty = true;
  }

  function recompute(windMultiplier = 1.0) {
    const safeWind = Math.max(0, Number.isFinite(Number(windMultiplier)) ? Number(windMultiplier) : 1.0);
    lastWindMultiplier = safeWind;
    dirty = false;

    networks = [];
    nodeNetworkMap = new Map();
    nodeDetailMap = new Map();

    // Collect all power-participating cells
    /** @type {Map<string, { cell: any, part: any, spec: any }>} */
    const powerCells = new Map();
    for (const cell of buildGrid.cells.values()) {
      const part = cell.body;
      if (!part) continue;
      const spec = getPartSpec(part.partId);
      if (spec && POWER_ROLES.has(spec.powerRole)) {
        powerCells.set(cell.key, { cell, part, spec });
      }
    }

    if (powerCells.size === 0) {
      return networks;
    }

    const visited = new Set();
    let nextNetId = 1;

    for (const [startKey, startNode] of powerCells.entries()) {
      if (visited.has(startKey)) continue;

      const netId = nextNetId++;
      const net = {
        id: netId,
        nodes: [],
        generators: [],
        consumers: [],
        shafts: [],
        edges: [],
        totalSupply: 0,
        totalDemand: 0,
        satisfaction: 0,
        windMultiplier: safeWind,
      };

      // BFS with straight-shaft run-length tracking (corners & machines reset segment counter)
      const queue = [{ key: startKey, axis: null, straightShaftRun: 0 }];
      visited.add(startKey);

      while (queue.length > 0) {
        const cur = queue.shift();
        const entry = powerCells.get(cur.key);
        if (!entry) continue;

        const { cell, part, spec } = entry;
        net.nodes.push(cur.key);
        nodeNetworkMap.set(cur.key, net);

        if (spec.powerRole === 'generator') {
          const clearanceOk = hasWindmillClearance(cell, part);
          const effectiveOutput = clearanceOk ? (spec.powerProduce || 0) * safeWind : 0;
          net.totalSupply += effectiveOutput;
          const genRec = {
            key: cur.key,
            wx: cell.wx,
            wy: cell.wy,
            wz: cell.wz,
            partId: part.partId,
            basePower: spec.powerProduce || 0,
            effectiveOutput,
            clearanceOk,
          };
          net.generators.push(genRec);
          nodeDetailMap.set(cur.key, {
            role: 'generator',
            networkId: netId,
            clearanceOk,
            effectiveOutput,
            powerConsume: 0,
          });
        } else if (spec.powerRole === 'consumer') {
          const demand = spec.powerConsume || 0;
          net.totalDemand += demand;
          net.consumers.push({
            key: cur.key,
            wx: cell.wx,
            wy: cell.wy,
            wz: cell.wz,
            partId: part.partId,
            powerConsume: demand,
          });
          nodeDetailMap.set(cur.key, {
            role: 'consumer',
            networkId: netId,
            clearanceOk: true,
            effectiveOutput: 0,
            powerConsume: demand,
          });
        } else {
          net.shafts.push({ key: cur.key, wx: cell.wx, wy: cell.wy, wz: cell.wz });
          nodeDetailMap.set(cur.key, {
            role: 'shaft',
            networkId: netId,
            clearanceOk: true,
            effectiveOutput: 0,
            powerConsume: 0,
          });
        }

        for (const step of CARDINAL_6) {
          const nwx = cell.wx + step.dx;
          const nwy = cell.wy + step.dy;
          const nwz = cell.wz + step.dz;
          const nKey = keyFromWorld(nwx, nwy, nwz);
          const nEntry = powerCells.get(nKey);
          if (!nEntry) continue;

          // Compute straight shaft run length
          let nextRun = 0;
          if (nEntry.spec.powerRole === 'shaft') {
            if (spec.powerRole === 'shaft' && cur.axis === step.axis) {
              nextRun = cur.straightShaftRun + 1;
            } else {
              nextRun = 1;
            }
            const maxLen = nEntry.spec.maxSegmentLength ?? MAX_STRAIGHT_SHAFT_RUN;
            if (nextRun > maxLen) continue;
          }

          if (!visited.has(nKey)) {
            visited.add(nKey);
            net.edges.push([cur.key, nKey]);
            queue.push({ key: nKey, axis: step.axis, straightShaftRun: nextRun });
          }
        }
      }

      if (net.totalDemand <= 0) {
        net.satisfaction = net.totalSupply > 0 ? 1 : 0;
      } else {
        net.satisfaction = Math.min(1, net.totalSupply / net.totalDemand);
      }

      networks.push(net);
    }

    return networks;
  }

  function step(windMultiplier = 1.0) {
    const safeWind = Math.max(0, Number.isFinite(Number(windMultiplier)) ? Number(windMultiplier) : 1.0);
    if (dirty || lastWindMultiplier === null || Math.abs(safeWind - lastWindMultiplier) > 1e-4) {
      recompute(safeWind);
      return true;
    }
    return false;
  }

  function getNetworkAt(wx, wy, wz) {
    return nodeNetworkMap.get(keyFromWorld(wx, wy, wz)) || null;
  }

  function getSatisfactionAt(wx, wy, wz) {
    const net = getNetworkAt(wx, wy, wz);
    return net ? net.satisfaction : 0;
  }

  function getNodeInfo(wx, wy, wz) {
    const key = keyFromWorld(wx, wy, wz);
    const net = nodeNetworkMap.get(key);
    const detail = nodeDetailMap.get(key);
    if (!net || !detail) return null;
    return {
      ...detail,
      supply: net.totalSupply,
      demand: net.totalDemand,
      satisfaction: net.satisfaction,
      windMultiplier: net.windMultiplier,
      isPowered: net.satisfaction > 0 && net.totalSupply > 0,
    };
  }

  function getStats() {
    let totalSupply = 0;
    let totalDemand = 0;
    for (const n of networks) {
      totalSupply += n.totalSupply;
      totalDemand += n.totalDemand;
    }
    return {
      networkCount: networks.length,
      nodeCount: nodeNetworkMap.size,
      totalSupply,
      totalDemand,
      windMultiplier: lastWindMultiplier ?? 1.0,
    };
  }

  return {
    markDirty,
    recompute,
    step,
    getNetworks: () => networks,
    getNetworkAt,
    getSatisfactionAt,
    getNodeInfo,
    getStats,
  };
}
