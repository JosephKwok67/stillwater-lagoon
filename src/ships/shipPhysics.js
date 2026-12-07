/**
 * YOIsland (YourOwnIsland) v4.0-alpha — M3 Modular Ship Buoyancy, Sail-Trim & 2D Steering Physics.
 * Pure deterministic ESM with zero DOM / Three.js dependency, calibrated 1:1 to GDD Section 8.3.
 *
 * Heading convention (matches `src/boat.js`):
 *   - yaw = 0 points along +X: forward = (cos(yaw), -sin(yaw))
 *   - steer > 0 turns left (CCW, increasing yaw); steer < 0 turns right (CW, decreasing yaw)
 *   - windDirRad is the direction wind is BLOWING TOWARD (pushing sails), using the same heading convention:
 *     windVec = (cos(windDirRad), -sin(windDirRad))
 *     relWindRad = wrapAngle(windDirRad - yaw):
 *       0       -> dead downwind (顺风, f = 1.0)
 *       ±π/2    -> beam reach (侧风, f = 0.8)
 *       ±3π/4..π -> close-hauled / headwind within 45° (逆风, f = 0.15)
 */

import { SHIP_CELL_SIZE, getShipModule } from './shipModules.js';
import { normalizeShipDesign, validateShipDesign } from './shipGrid.js';

export const DEFAULT_REFERENCE_WIND_SPEED = 4.0;
export const SAIL_TRIM_MIN_DEG = -75;
export const SAIL_TRIM_MAX_DEG = 75;
export const SAIL_TRIM_RATE_DEG_PER_SEC = 65;
export const RUDDER_TORQUE_SCALE = 22.0;

export function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

export function wrapAngle(rad) {
  let a = rad;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

/**
 * Resolves wind speed and direction (blowing-toward angle in radians) from an environment object.
 * Supports:
 *   - flat `{ windSpeed, windDirRad }`, `{ windMultiplier, windDirDeg }`, `{ windDirX, windDirZ }`
 *   - nested `src/sim/tides.js` `getEnvironmentAt()` output (`{ wind: { vx, vz, multiplier, speed }, tide }`)
 */
export function resolveWindEnv(env = {}) {
  const windObj = env && typeof env.wind === 'object' ? env.wind : null;

  let windSpeed = DEFAULT_REFERENCE_WIND_SPEED;
  if (Number.isFinite(env.windSpeed)) {
    windSpeed = Math.max(0, env.windSpeed);
  } else if (Number.isFinite(env.windMultiplier)) {
    windSpeed = Math.max(0, env.windMultiplier * DEFAULT_REFERENCE_WIND_SPEED);
  } else if (windObj) {
    if (Number.isFinite(windObj.multiplier)) {
      windSpeed = Math.max(0, windObj.multiplier * DEFAULT_REFERENCE_WIND_SPEED);
    } else if (Number.isFinite(windObj.speed)) {
      windSpeed = Math.max(0, windObj.speed * DEFAULT_REFERENCE_WIND_SPEED);
    }
  }

  let windDirRad = 0;
  if (Number.isFinite(env.windDirRad)) {
    windDirRad = env.windDirRad;
  } else if (Number.isFinite(env.windDirDeg)) {
    windDirRad = (env.windDirDeg * Math.PI) / 180;
  } else if (Number.isFinite(env.windDirX) && Number.isFinite(env.windDirZ)) {
    windDirRad = Math.atan2(-env.windDirZ, env.windDirX);
  } else if (windObj && Number.isFinite(windObj.vx) && Number.isFinite(windObj.vz)) {
    if (Math.hypot(windObj.vx, windObj.vz) > 1e-6) {
      windDirRad = Math.atan2(-windObj.vz, windObj.vx);
    }
  }

  return { windSpeed, windDirRad: wrapAngle(windDirRad) };
}

/**
 * Computes the optimal sail boom trim angle in degrees `[-75, +75]` for a given ship heading
 * and wind blowing-toward direction.
 */
export function getOptimalSailTrimDeg(yaw, windDirRad) {
  const relDeg = (wrapAngle(windDirRad - yaw) * 180) / Math.PI;
  return clamp(relDeg * 0.5, SAIL_TRIM_MIN_DEG, SAIL_TRIM_MAX_DEG);
}

/**
 * Base point-of-sail wind angle efficiency `f(sailAngle)` from GDD Section 8.3:
 *   - Downwind (0°): 1.0
 *   - Beam reach (90°): 0.8
 *   - Close-hauled / Headwind (within 45° of headwind, i.e., 135°..180°): 0.15
 */
export function computeBaseWindAngleFactor(absRelDeg) {
  const deg = clamp(Math.abs(absRelDeg), 0, 180);
  if (deg <= 90) {
    return 1.0 - (deg / 90) * 0.2;
  }
  if (deg < 135) {
    return 0.8 - ((deg - 90) / 45) * 0.65;
  }
  return 0.15;
}

/**
 * Full sail efficiency `f(sailAngle)` combining point-of-sail wind angle AND live Q/R `sailTrimDeg`.
 * Pass `sailTrimDeg = null` (or omit) to query pure optimal-trim point-of-sail efficiency.
 */
export function computeSailEfficiency(yaw, windDirRad, sailTrimDeg = null) {
  const relRad = wrapAngle(windDirRad - yaw);
  const absRelDeg = (Math.abs(relRad) * 180) / Math.PI;
  const baseEff = computeBaseWindAngleFactor(absRelDeg);

  if (sailTrimDeg === null || sailTrimDeg === undefined || !Number.isFinite(sailTrimDeg)) {
    return baseEff;
  }

  const optimalTrimDeg = getOptimalSailTrimDeg(yaw, windDirRad);
  const trimErrDeg = Math.min(90, Math.abs(sailTrimDeg - optimalTrimDeg));
  // Smooth cosine trim efficiency curve: 1.0 at exact optimal trim, down to 0.35 when 90° off
  const trimQuality = 0.35 + 0.65 * Math.cos((trimErrDeg * Math.PI) / 180);
  return baseEff * trimQuality;
}

/**
 * Computes aspect-ratio speed and turn multipliers (GDD 8.3: larger L/W => faster, slower turn).
 */
export function computeAspectFactors(aspectRatio) {
  const ar = Number.isFinite(aspectRatio) && aspectRatio > 0 ? aspectRatio : 1.0;
  const aspectSpeedFactor = clamp(1.0 + 0.12 * (ar - 1.5), 0.85, 1.35);
  const aspectTurnFactor = clamp(1.0 - 0.08 * (ar - 1.5), 0.65, 1.2);
  return { aspectSpeedFactor, aspectTurnFactor };
}

/**
 * Evaluates full static & estimated dynamic ship statistics matching GDD Section 8.3.
 */
export function evaluateShipStats(shipDesign, cargoMass = 0, options = {}) {
  const design = normalizeShipDesign(shipDesign);
  const validation = validateShipDesign(design);
  const safeCargoMass = Math.max(0, Number(cargoMass) || 0);
  const refWindSpeed = Number.isFinite(options.windSpeed)
    ? Math.max(0, options.windSpeed)
    : DEFAULT_REFERENCE_WIND_SPEED;

  let baseMass = 0;
  let totalBuoyancy = 0;
  let sailArea = 0;
  let oarThrust = 0;
  let mechThrust = 0;
  let turnPower = 0;
  let cargoCapacity = 0;
  let lightRadius = 0;

  let minGx = Infinity;
  let maxGx = -Infinity;
  let minGz = Infinity;
  let maxGz = -Infinity;

  let cobXSum = 0;
  let cobZSum = 0;
  const massPoints = [];
  const cargoBoxIndices = [];

  for (const mod of design.modules) {
    const spec = getShipModule(mod.moduleId);
    if (!spec) continue;

    // Local coordinates in meters (x = fore-aft along gz, z = port-starboard along gx)
    const mx = mod.gz * SHIP_CELL_SIZE;
    const mz = mod.gx * SHIP_CELL_SIZE;

    if (mod.gx < minGx) minGx = mod.gx;
    if (mod.gx > maxGx) maxGx = mod.gx;
    if (mod.gz < minGz) minGz = mod.gz;
    if (mod.gz > maxGz) maxGz = mod.gz;

    baseMass += spec.mass;
    const pointIdx = massPoints.length;
    massPoints.push({ x: mx, z: mz, mass: spec.mass });

    if (spec.id === 'cargo_box') {
      cargoBoxIndices.push(pointIdx);
    }

    if (spec.buoyancy > 0) {
      totalBuoyancy += spec.buoyancy;
      cobXSum += spec.buoyancy * mx;
      cobZSum += spec.buoyancy * mz;
    }

    sailArea += spec.sailArea || 0;
    if (spec.id === 'oar_seat') {
      oarThrust += spec.thrust || 0;
    } else {
      mechThrust += spec.thrust || 0;
    }
    turnPower += spec.turnPower || 0;
    cargoCapacity += spec.cargoSlots || 0;
    if ((spec.lightRadius || 0) > lightRadius) {
      lightRadius = spec.lightRadius;
    }
  }

  // Distribute cargo mass across placed cargo boxes (or ship CoM if none)
  if (safeCargoMass > 0 && cargoBoxIndices.length > 0) {
    const perBox = safeCargoMass / cargoBoxIndices.length;
    for (const idx of cargoBoxIndices) {
      massPoints[idx].mass += perBox;
    }
  }

  const totalMass = baseMass + safeCargoMass;
  const draftRatio = totalBuoyancy > 0 ? totalMass / totalBuoyancy : totalMass > 0 ? Infinity : 0;

  const hasModules = design.modules.length > 0 && Number.isFinite(minGx);
  const widthCells = hasModules ? maxGx - minGx + 1 : 0;
  const lengthCells = hasModules ? maxGz - minGz + 1 : 0;
  const widthMeters = widthCells * SHIP_CELL_SIZE;
  const lengthMeters = lengthCells * SHIP_CELL_SIZE;
  const aspectRatio = widthCells > 0 ? lengthCells / widthCells : 1.0;

  // Center of buoyancy & center of mass
  const cobX = totalBuoyancy > 0 ? cobXSum / totalBuoyancy : 0;
  const cobZ = totalBuoyancy > 0 ? cobZSum / totalBuoyancy : 0;

  let comXSum = 0;
  let comZSum = 0;
  let pointMassSum = 0;
  for (const pt of massPoints) {
    comXSum += pt.mass * pt.x;
    comZSum += pt.mass * pt.z;
    pointMassSum += pt.mass;
  }
  const comX = pointMassSum > 0 ? comXSum / pointMassSum : cobX;
  const comZ = pointMassSum > 0 ? comZSum / pointMassSum : cobZ;

  // Rotational inertia I = Σ(m_i * (r_i^2 + cellSize^2/6))
  const selfI = (SHIP_CELL_SIZE * SHIP_CELL_SIZE) / 6;
  let inertia = 0;
  for (const pt of massPoints) {
    const dx = pt.x - comX;
    const dz = pt.z - comZ;
    inertia += pt.mass * (dx * dx + dz * dz + selfI);
  }
  if (safeCargoMass > 0 && cargoBoxIndices.length === 0) {
    inertia += safeCargoMass * selfI;
  }

  // Lateral weight imbalance -> heel angle in degrees (+ starboard heavy, - port heavy)
  const halfBeamMeters = Math.max(SHIP_CELL_SIZE * 0.5, widthMeters * 0.5);
  const lateralOffset = totalBuoyancy > 0 ? comZ - cobZ : 0;
  const lateralImbalanceDeg =
    Math.abs(lateralOffset) < 1e-9
      ? 0
      : clamp((lateralOffset / halfBeamMeters) * 55, -45, 45);
  const heelPenaltyActive = Math.abs(lateralImbalanceDeg) > 15;

  // Launch & draft thresholds (GDD 8.3)
  const overloaded = totalBuoyancy > 0 && draftRatio > 0.85 && draftRatio <= 1.0;
  const underballasted = totalBuoyancy > 0 && draftRatio < 0.4;
  const tooHeavy = totalBuoyancy === 0 || draftRatio > 1.0;

  const launchBlockReasons = [];
  if (!validation.valid) {
    for (const err of validation.errors) {
      launchBlockReasons.push(err.reason);
    }
  }
  if (totalBuoyancy > 0 && draftRatio > 1.0) {
    launchBlockReasons.push(
      `太重了！吃水比 d = ${draftRatio.toFixed(2)} > 1.00，无法下水（请增加浮筒/船体或减少负重）`
    );
  }
  const canLaunch = validation.valid && !tooHeavy;

  const warnings = [];
  if (overloaded) {
    warnings.push('危险超载（0.85 < d ≤ 1.0）：航速 -50%，风浪易溅水');
  }
  if (underballasted) {
    warnings.push('吃水过浅（d < 0.40）：侧风易漂移');
  }
  if (heelPenaltyActive) {
    warnings.push(`船体倾斜 ${Math.abs(lateralImbalanceDeg).toFixed(1)}° > 15°：航速 -20%`);
  }
  if (canLaunch && sailArea + oarThrust + mechThrust <= 0) {
    warnings.push('尚未安装船桨座或风帆，下水后将无法自主航行');
  }

  // GDD 8.3 Speed & Turn Rate estimations
  const { aspectSpeedFactor, aspectTurnFactor } = computeAspectFactors(aspectRatio);
  const draftSpeedFactor = clamp(1.0 - 0.5 * Math.max(0, draftRatio - 0.7), 0.2, 1.0);
  const overloadSpeedFactor = overloaded ? 0.5 : 1.0;
  const heelSpeedFactor = heelPenaltyActive ? 0.8 : 1.0;

  const maxRefThrust = sailArea * refWindSpeed * 1.0 + mechThrust + oarThrust;
  const estMaxSpeed =
    canLaunch && totalMass > 0 && maxRefThrust > 0
      ? ((1.6 * maxRefThrust) / Math.pow(totalMass, 0.6)) *
        draftSpeedFactor *
        overloadSpeedFactor *
        aspectSpeedFactor *
        heelSpeedFactor
      : 0;

  // Rudder turn power + light oar paddle steering assist when no rudder is fitted
  const effectiveTurnPower =
    turnPower + (oarThrust > 0 ? Math.min(0.85, oarThrust * 0.3) : 0);
  const estTurnRate =
    canLaunch && inertia > 0 && effectiveTurnPower > 0
      ? clamp(((RUDDER_TORQUE_SCALE * effectiveTurnPower) / inertia) * aspectTurnFactor, 0, 2.8)
      : 0;

  return {
    valid: validation.valid,
    validationErrors: validation.errors,
    warnings,
    moduleCount: design.modules.length,
    baseMass,
    cargoMass: safeCargoMass,
    totalMass,
    totalBuoyancy,
    draftRatio,
    canLaunch,
    launchBlockReasons,
    overloaded,
    underballasted,
    sailArea,
    oarThrust,
    mechThrust,
    turnPower,
    cargoCapacity,
    cargoSlots: cargoCapacity,
    lightRadius,
    inertia,
    lengthCells,
    widthCells,
    lengthMeters,
    widthMeters,
    aspectRatio,
    centerOfMass: { x: comX, z: comZ },
    centerOfBuoyancy: { x: cobX, z: cobZ },
    lateralImbalanceDeg,
    heelPenaltyActive,
    estMaxSpeed,
    estTurnRate,
  };
}

/**
 * Computes instantaneous forward thrust for given ship stats, heading, wind, sail trim & rowing input.
 */
export function computeShipThrust(
  stats,
  { yaw = 0, windSpeed = DEFAULT_REFERENCE_WIND_SPEED, windDirRad = 0, sailTrimDeg = 0, rowInput = 0, reefScale = 1.0 } = {}
) {
  const optimalTrimDeg = getOptimalSailTrimDeg(yaw, windDirRad);
  const sailEfficiency =
    stats.sailArea > 0 ? computeSailEfficiency(yaw, windDirRad, sailTrimDeg) : 0;
  const sailThrust = stats.sailArea * Math.max(0, windSpeed) * sailEfficiency * clamp(reefScale, 0, 1);
  const oarThrust = stats.oarThrust * clamp(rowInput, -1, 1);
  const mechThrust = (stats.mechThrust || 0) * (rowInput < -0.2 ? -0.4 : 1.0);
  const totalThrust = sailThrust + oarThrust + mechThrust;
  return {
    totalThrust,
    sailThrust,
    oarThrust,
    mechThrust,
    sailEfficiency,
    optimalTrimDeg,
  };
}

/**
 * Creates a clean mutable ship navigation state for `stepModularShip`.
 */
export function createShipState(initial = {}) {
  return {
    x: Number(initial.x) || 0,
    z: Number(initial.z) || 0,
    yaw: Number(initial.yaw) || 0,
    speed: Number(initial.speed) || 0,
    angVel: Number(initial.angVel) || 0,
    vx: Number(initial.vx) || 0,
    vz: Number(initial.vz) || 0,
    sailTrimDeg: clamp(Number(initial.sailTrimDeg) || 0, SAIL_TRIM_MIN_DEG, SAIL_TRIM_MAX_DEG),
    rudderAngleDeg: Number(initial.rudderAngleDeg) || 0,
    heelDeg: Number(initial.heelDeg) || 0,
    waypoint: initial.waypoint ? { x: Number(initial.waypoint.x), z: Number(initial.waypoint.z) } : null,
    rowPhase: Number(initial.rowPhase) || 0,
    sailEfficiency: 0,
  };
}

/**
 * Advances modular ship 2D physics by `dt` seconds.
 *
 * Supports:
 *  - Q / R sail-angle trim (`input.trimLeft`, `input.trimRight`, or `input.sailTrimDelta`)
 *  - Wind vector angle multiplier `f(sailAngle)` (downwind 1.0, beam 0.8, close-hauled 0.15)
 *  - Smooth click-to-sail waypoint steering (`input.waypoint` or `shipState.waypoint`)
 *  - Underballasted crosswind drift (`d < 0.4`), overloaded `-50%` speed (`0.85 < d <= 1.0`),
 *    and excessive heel `-20%` speed (`|heel| > 15°`)
 *  - 2D circular collider & shoreline elevation gradient pushback
 */
export function stepModularShip(shipState, stats, input = {}, env = {}, dt = 1 / 60) {
  const stepDt = clamp(Number(dt) || 0, 0, 0.1);
  if (stepDt <= 0) {
    return {
      blocked: !stats?.canLaunch,
      speed: shipState.speed,
      thrust: 0,
      sailEfficiency: shipState.sailEfficiency || 0,
      optimalTrimDeg: 0,
      collided: false,
      arrived: false,
    };
  }

  if (!stats || !stats.canLaunch || stats.totalMass <= 0) {
    shipState.speed *= Math.exp(-4.0 * stepDt);
    shipState.angVel *= Math.exp(-4.0 * stepDt);
    shipState.vx = 0;
    shipState.vz = 0;
    return {
      blocked: true,
      speed: shipState.speed,
      thrust: 0,
      sailEfficiency: 0,
      optimalTrimDeg: 0,
      collided: false,
      arrived: false,
    };
  }

  const { windSpeed, windDirRad } = resolveWindEnv(env);

  // 1. Q/R sail-angle trim adjustment
  let trimInput = 0;
  if (Number.isFinite(input.sailTrimDelta)) {
    trimInput = clamp(input.sailTrimDelta, -1, 1);
  } else {
    if (input.trimLeft || input.q) trimInput -= 1;
    if (input.trimRight || input.r) trimInput += 1;
  }
  if (trimInput !== 0) {
    shipState.sailTrimDeg = clamp(
      shipState.sailTrimDeg + trimInput * SAIL_TRIM_RATE_DEG_PER_SEC * stepDt,
      SAIL_TRIM_MIN_DEG,
      SAIL_TRIM_MAX_DEG
    );
  }

  // 2. Waypoint management & smooth click-to-sail steering
  if (input.clearWaypoint) {
    shipState.waypoint = null;
  } else if (input.waypoint && Number.isFinite(input.waypoint.x) && Number.isFinite(input.waypoint.z)) {
    shipState.waypoint = { x: input.waypoint.x, z: input.waypoint.z };
  }

  const manualThrottle = clamp(Number(input.throttle) || 0, -1, 1);
  const manualSteer = clamp(Number(input.steer) || 0, -1, 1);
  const hasManual = Math.abs(manualThrottle) > 0.05 || Math.abs(manualSteer) > 0.05;

  let throttle = 0;
  let steer = 0;
  let arrived = false;
  let reefScale = 1.0;

  if (hasManual) {
    shipState.waypoint = null;
    throttle = manualThrottle;
    steer = manualSteer;
    if (throttle < -0.1) {
      // Backing oars / reefing sail slows forward wind push
      reefScale = 0.2;
    }
  } else if (shipState.waypoint) {
    const dx = shipState.waypoint.x - shipState.x;
    const dz = shipState.waypoint.z - shipState.z;
    const dist = Math.hypot(dx, dz);
    const arrivalRadius = Math.max(1.2, (stats.lengthMeters || 2.0) * 0.45);

    if (dist <= arrivalRadius) {
      shipState.waypoint = null;
      arrived = true;
      reefScale = 0.0;
      throttle = 0;
      steer = 0;
    } else {
      const desiredYaw = Math.atan2(-dz, dx);
      const yawDiff = wrapAngle(desiredYaw - shipState.yaw);
      steer = clamp(yawDiff * 1.9, -1, 1);
      const align = Math.cos(yawDiff);
      const distScale = clamp(dist / Math.max(3.0, arrivalRadius * 2.5), 0.35, 1.0);
      throttle = align > 0.15 ? distScale * Math.max(0.45, align) : 0.22;
      reefScale = distScale;
    }
  } else if (input.anchored || input.reefSail) {
    reefScale = 0.0;
  }

  // 3. Thrust & target speed via GDD Section 8.3 formula
  const thrustInfo = computeShipThrust(stats, {
    yaw: shipState.yaw,
    windSpeed,
    windDirRad,
    sailTrimDeg: shipState.sailTrimDeg,
    rowInput: throttle,
    reefScale,
  });
  shipState.sailEfficiency = thrustInfo.sailEfficiency;

  const { aspectSpeedFactor } = computeAspectFactors(stats.aspectRatio);
  const draftSpeedFactor = clamp(1.0 - 0.5 * Math.max(0, stats.draftRatio - 0.7), 0.2, 1.0);
  const overloadSpeedFactor = stats.overloaded ? 0.5 : 1.0;
  const heelSpeedFactor = stats.heelPenaltyActive ? 0.8 : 1.0;

  const speedCoeff =
    (1.6 / Math.pow(stats.totalMass, 0.6)) *
    draftSpeedFactor *
    overloadSpeedFactor *
    aspectSpeedFactor *
    heelSpeedFactor;

  const targetSpeed = thrustInfo.totalThrust * speedCoeff;

  // Heavier ships carry more momentum (slower acceleration & water drag response)
  const responseRate = clamp(3.4 / Math.pow(Math.max(8, stats.totalMass) / 20, 0.35), 0.75, 3.6);
  shipState.speed += (targetSpeed - shipState.speed) * (1 - Math.exp(-responseRate * stepDt));

  // 4. Rudder & angular turning dynamics
  const targetAngVel = steer * stats.estTurnRate;
  const turnResponse = clamp(4.6 / Math.pow(Math.max(10, stats.inertia) / 25, 0.25), 1.4, 5.2);
  shipState.angVel += (targetAngVel - shipState.angVel) * (1 - Math.exp(-turnResponse * stepDt));
  shipState.yaw = wrapAngle(shipState.yaw + shipState.angVel * stepDt);

  const targetRudderDeg = -steer * 32;
  shipState.rudderAngleDeg += (targetRudderDeg - shipState.rudderAngleDeg) * (1 - Math.exp(-8 * stepDt));

  // 5. Crosswind lateral drift (underballasted ships d < 0.4 drift 3× more!)
  const fwdX = Math.cos(shipState.yaw);
  const fwdZ = -Math.sin(shipState.yaw);
  // Starboard unit vector (+Z local rotated by yaw)
  const rightX = Math.sin(shipState.yaw);
  const rightZ = Math.cos(shipState.yaw);

  const windX = Math.cos(windDirRad) * windSpeed;
  const windZ = -Math.sin(windDirRad) * windSpeed;
  const crossWind = windX * rightX + windZ * rightZ;
  const driftFactor = stats.underballasted ? 0.18 : 0.045;
  const driftSpeed = crossWind * driftFactor * clamp(1.0 / Math.pow(Math.max(10, stats.totalMass) / 20, 0.4), 0.35, 1.35);

  shipState.vx = fwdX * shipState.speed + rightX * driftSpeed;
  shipState.vz = fwdZ * shipState.speed + rightZ * driftSpeed;

  shipState.x += shipState.vx * stepDt;
  shipState.z += shipState.vz * stepDt;

  // 6. 2D collision pushback (circular colliders + optional terrain elevation shoreline)
  let collided = false;
  const shipRadius = Math.max(
    0.55,
    Math.hypot(stats.lengthMeters || 1.5, stats.widthMeters || 1.5) * 0.3
  );

  if (Array.isArray(env.colliders)) {
    for (const c of env.colliders) {
      if (!c || !Number.isFinite(c.x) || !Number.isFinite(c.z)) continue;
      const dx = shipState.x - c.x;
      const dz = shipState.z - c.z;
      const dist = Math.hypot(dx, dz);
      const minDist = (Number(c.radius) || 0.5) + shipRadius;
      if (dist < minDist) {
        const nx = dist > 1e-5 ? dx / dist : 1;
        const nz = dist > 1e-5 ? dz / dist : 0;
        shipState.x = c.x + nx * minDist;
        shipState.z = c.z + nz * minDist;
        shipState.speed *= 0.55;
        collided = true;
      }
    }
  }

  if (typeof env.getElevation === 'function') {
    const minWaterDepth = Number.isFinite(env.minWaterDepth)
      ? env.minWaterDepth
      : -0.32 - Math.max(0, stats.draftRatio - 0.5) * 0.25;
    const elev = env.getElevation(shipState.x, shipState.z);
    if (Number.isFinite(elev) && elev > minWaterDepth) {
      const eps = 0.4;
      const gx = env.getElevation(shipState.x + eps, shipState.z) - env.getElevation(shipState.x - eps, shipState.z);
      const gz = env.getElevation(shipState.x, shipState.z + eps) - env.getElevation(shipState.x, shipState.z - eps);
      const gLen = Math.hypot(gx, gz) || 1;
      const push = (elev - minWaterDepth) * 1.2 + 0.05;
      shipState.x -= (gx / gLen) * push;
      shipState.z -= (gz / gLen) * push;
      shipState.speed *= 0.58;
      collided = true;
    }
  }

  // 7. Dynamic visual heel & rowing stroke phase
  const dynamicWindHeel = clamp(crossWind * (stats.sailArea > 0 ? 1.35 : 0.35), -10, 10);
  const turnHeel = clamp(-shipState.angVel * 5.5, -8, 8);
  const targetHeel = clamp(stats.lateralImbalanceDeg + dynamicWindHeel + turnHeel, -45, 45);
  shipState.heelDeg += (targetHeel - shipState.heelDeg) * (1 - Math.exp(-5.0 * stepDt));

  if (Math.abs(throttle) > 0.08 && stats.oarThrust > 0) {
    shipState.rowPhase += 4.6 * (throttle >= 0 ? 1 : -1) * stepDt;
  }

  return {
    blocked: false,
    speed: shipState.speed,
    thrust: thrustInfo.totalThrust,
    sailThrust: thrustInfo.sailThrust,
    oarThrust: thrustInfo.oarThrust,
    sailEfficiency: thrustInfo.sailEfficiency,
    optimalTrimDeg: thrustInfo.optimalTrimDeg,
    collided,
    arrived,
  };
}
