import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';

import {
  SHIP_CELL_SIZE,
  SHIPYARD_TIERS,
  SHIP_MODULES,
  SHIP_MODULES_BY_ID,
  STARTER_RAFT_BLUEPRINT,
  SCOUT_BOAT_BLUEPRINT,
  CARGO_SHIP_BLUEPRINT,
} from '../src/ships/shipModules.js';
import {
  SHIP_CODE_PREFIX,
  createShipGrid,
  validateShipDesign,
  computeDesignCost,
  computeCostDiff,
  encodeShipBlueprint,
  decodeShipBlueprint,
} from '../src/ships/shipGrid.js';
import {
  evaluateShipStats,
  computeSailEfficiency,
  getOptimalSailTrimDeg,
  createShipState,
  stepModularShip,
} from '../src/ships/shipPhysics.js';
import { createModularShipMesh } from '../src/ships/shipRender.js';

test('M3 shipModules: exact 8 modules matching GDD Section 8.2 & valid presets', () => {
  assert.equal(SHIP_CELL_SIZE, 0.5);
  assert.equal(SHIP_MODULES.length, 8);

  const expected = {
    raft_plank: { mass: 2, buoyancy: 4, thrust: 0, sailArea: 0, turnPower: 0, cargoSlots: 0, layer: 0 },
    wood_hull: { mass: 3, buoyancy: 6, thrust: 0, sailArea: 0, turnPower: 0, cargoSlots: 0, layer: 0 },
    pontoon: { mass: 1, buoyancy: 8, thrust: 0, sailArea: 0, turnPower: 0, cargoSlots: 0, layer: 0 },
    oar_seat: { mass: 1, buoyancy: 0, thrust: 2, sailArea: 0, turnPower: 0, cargoSlots: 0, layer: 1 },
    small_sail: { mass: 2, buoyancy: 0, thrust: 0, sailArea: 2, turnPower: 0, cargoSlots: 0, layer: 1 },
    rudder: { mass: 1, buoyancy: 0, thrust: 0, sailArea: 0, turnPower: 3, cargoSlots: 0, layer: 1 },
    cargo_box: { mass: 2, buoyancy: 0, thrust: 0, sailArea: 0, turnPower: 0, cargoSlots: 12, layer: 1 },
    bow_lantern: { mass: 1, buoyancy: 0, thrust: 0, sailArea: 0, turnPower: 0, cargoSlots: 0, layer: 1 },
  };

  for (const [id, spec] of Object.entries(expected)) {
    const mod = SHIP_MODULES_BY_ID[id];
    assert.ok(mod, `missing module ${id}`);
    for (const [k, v] of Object.entries(spec)) {
      assert.equal(mod[k], v, `${id}.${k} mismatch`);
    }
  }

  // Shipyard grid tier dimensions: 4x8, 6x12, 8x20
  assert.deepEqual([SHIPYARD_TIERS[1].width, SHIPYARD_TIERS[1].length], [4, 8]);
  assert.deepEqual([SHIPYARD_TIERS[2].width, SHIPYARD_TIERS[2].length], [6, 12]);
  assert.deepEqual([SHIPYARD_TIERS[3].width, SHIPYARD_TIERS[3].length], [8, 20]);

  for (const preset of [STARTER_RAFT_BLUEPRINT, SCOUT_BOAT_BLUEPRINT, CARGO_SHIP_BLUEPRINT]) {
    const v = validateShipDesign(preset);
    assert.equal(v.valid, true, `${preset.id} should be structurally valid: ${JSON.stringify(v.errors)}`);
    const stats = evaluateShipStats(preset);
    assert.equal(stats.canLaunch, true, `${preset.id} should be launchable`);
    assert.equal(stats.lateralImbalanceDeg, 0, `${preset.id} should be laterally balanced`);
  }
});

test('M3 shipGrid: Layer 0 4-way connectivity, pontoon/rudder/mast validation & cost refund diff', () => {
  const g = createShipGrid({ tier: 1, name: '测试船' });

  // Place initial wood_hull at (1, 1) and connected hull at (1, 2), (1, 3)
  assert.equal(g.placeModule(1, 1, 'wood_hull').ok, true);
  assert.equal(g.placeModule(1, 2, 'wood_hull').ok, true);
  assert.equal(g.placeModule(1, 3, 'wood_hull').ok, true);

  // Diagonal or disconnected Layer 0 placement is rejected
  const disc = g.placeModule(3, 6, 'raft_plank');
  assert.equal(disc.ok, false);
  assert.equal(disc.code, 'BASE_DISCONNECTED');

  const diag = g.placeModule(2, 4, 'wood_hull');
  assert.equal(diag.ok, false);
  assert.equal(diag.code, 'BASE_DISCONNECTED');

  // Removing a middle base cell breaks connectivity and validate() flags BASE_DISCONNECTED
  assert.equal(g.removeModule(1, 2, 0).ok, true);
  const brokenVal = g.validate();
  assert.equal(brokenVal.valid, false);
  assert.ok(brokenVal.errors.some((e) => e.code === 'BASE_DISCONNECTED'));

  // Reconnect middle base cell and add pontoon on port side (0, 2) + raft_plank on starboard (2, 2)
  assert.equal(g.placeModule(1, 2, 'wood_hull').ok, true);
  assert.equal(g.placeModule(0, 2, 'pontoon').ok, true);
  assert.equal(g.placeModule(2, 2, 'raft_plank').ok, true);
  assert.equal(g.validate().valid, true);

  // Pontoon cannot hold ANY deck module (oar_seat, cargo_box, small_sail, rudder, bow_lantern)
  for (const deckId of ['oar_seat', 'cargo_box', 'small_sail', 'rudder', 'bow_lantern']) {
    const res = g.placeModule(0, 2, deckId);
    assert.equal(res.ok, false, `pontoon must reject ${deckId}`);
    assert.equal(res.code, 'PONTOON_NO_DECK');
  }

  // Raft plank allows oar_seat, but rejects small_sail, cargo_box, bow_lantern
  assert.equal(g.placeModule(2, 2, 'small_sail').ok, false);
  assert.equal(g.placeModule(2, 2, 'small_sail').code, 'MAST_REQUIRES_WOOD_HULL');
  assert.equal(g.placeModule(2, 2, 'cargo_box').ok, false);
  assert.equal(g.placeModule(2, 2, 'bow_lantern').ok, false);
  assert.equal(g.placeModule(2, 2, 'oar_seat').ok, true);

  // small_sail requires wood_hull
  assert.equal(g.placeModule(1, 2, 'small_sail').ok, true);

  // Rudder rejected at bow (1, 3) and midship (1, 2), allowed ONLY at stern edge (1, 1)
  const bowRudder = g.placeModule(1, 3, 'rudder');
  assert.equal(bowRudder.ok, false);
  assert.equal(bowRudder.code, 'RUDDER_MUST_BE_STERN');

  const sternRudder = g.placeModule(1, 1, 'rudder');
  assert.equal(sternRudder.ok, true);

  // Auto-snap rudder helper snaps a bow click in column 1 to stern (1, 1)
  assert.deepEqual(g.snapRudderCoord(1), { gx: 1, gz: 1 });

  // Out-of-bounds for Lv1 (4x8) rejected
  assert.equal(g.placeModule(4, 1, 'wood_hull').ok, false);
  assert.equal(g.placeModule(1, 8, 'wood_hull').ok, false);

  // Cost & 100% refund diff check (material IDs aligned with src/sandbox/partRegistry.js)
  const beforeBp = g.toBlueprint();
  const baseCost = computeDesignCost(beforeBp);
  assert.ok(baseCost.wood_plank > 0 && baseCost.flax_cloth === 4 && baseCost.wood_barrel === 1);

  // Remove small_sail (wood_pole:2, flax_cloth:4) and add bow_lantern at (1, 3) (glow_float:1)
  g.removeModule(1, 2, 1);
  assert.equal(g.placeModule(1, 3, 'bow_lantern').ok, true);
  const diff = computeCostDiff(beforeBp, g.toBlueprint());
  assert.deepEqual(diff.consume, { glow_float: 1 });
  assert.deepEqual(diff.refund, { wood_pole: 2, flax_cloth: 4 });
});

test('M3 shipPhysics: overloaded ship (d > 1.0) blocked, 0.85 < d <= 1.0 -50% speed & |heel| > 15° -20% speed', () => {
  // Single raft_plank (mass 2, buoyancy 4) + oar_seat (mass 1) => base M=3, B=4, d=0.75
  const lightHull = createShipGrid({
    tier: 1,
    modules: [
      { gx: 1, gz: 1, layer: 0, moduleId: 'wood_hull' }, // M=3, B=6
      { gx: 1, gz: 2, layer: 0, moduleId: 'wood_hull' }, // M=3, B=6  => base M=6, B=12
      { gx: 1, gz: 1, layer: 1, moduleId: 'oar_seat' },  // M=1
      { gx: 1, gz: 2, layer: 1, moduleId: 'cargo_box' }, // M=2 => total M=9, B=12, d=0.75
    ],
  });

  const normalStats = evaluateShipStats(lightHull, 0);
  assert.equal(normalStats.totalMass, 9);
  assert.equal(normalStats.totalBuoyancy, 12);
  assert.equal(normalStats.draftRatio, 0.75);
  assert.equal(normalStats.canLaunch, true);
  assert.equal(normalStats.overloaded, false);
  assert.ok(normalStats.estMaxSpeed > 0);

  // Add 2 cargo mass => M=11, B=12, d=0.9167 (0.85 < d <= 1.0 => overloaded -50% speed!)
  const overloadedStats = evaluateShipStats(lightHull, 2);
  assert.equal(overloadedStats.canLaunch, true);
  assert.equal(overloadedStats.overloaded, true);
  assert.ok(
    overloadedStats.estMaxSpeed < normalStats.estMaxSpeed * 0.55,
    `overloaded speed (${overloadedStats.estMaxSpeed}) should drop ~50% vs normal (${normalStats.estMaxSpeed})`
  );

  // Add 4 cargo mass => M=13, B=12, d=1.0833 > 1.0 => BLOCKED from launch!
  const sinkingStats = evaluateShipStats(lightHull, 4);
  assert.ok(sinkingStats.draftRatio > 1.0);
  assert.equal(sinkingStats.canLaunch, false);
  assert.equal(sinkingStats.estMaxSpeed, 0);
  assert.ok(sinkingStats.launchBlockReasons.some((r) => r.includes('太重') || r.includes('吃水比')));

  // Stepping an unlaunchable ship stays blocked
  const blockedState = createShipState();
  const stepRes = stepModularShip(blockedState, sinkingStats, { throttle: 1 }, { windSpeed: 5 }, 0.1);
  assert.equal(stepRes.blocked, true);
  assert.equal(blockedState.x, 0);

  // Lateral imbalance |heel| > 15° causes -20% speed vs identical symmetric mass distribution
  const symmetricShip = {
    tier: 1,
    modules: [
      { gx: 0, gz: 0, layer: 0, moduleId: 'wood_hull' },
      { gx: 1, gz: 0, layer: 0, moduleId: 'wood_hull' },
      { gx: 2, gz: 0, layer: 0, moduleId: 'wood_hull' },
      { gx: 0, gz: 1, layer: 0, moduleId: 'wood_hull' },
      { gx: 1, gz: 1, layer: 0, moduleId: 'wood_hull' },
      { gx: 2, gz: 1, layer: 0, moduleId: 'wood_hull' },
      { gx: 1, gz: 0, layer: 1, moduleId: 'oar_seat' },
      { gx: 0, gz: 1, layer: 1, moduleId: 'cargo_box' },
      { gx: 2, gz: 1, layer: 1, moduleId: 'cargo_box' },
    ],
  };
  const lopsidedShip = {
    tier: 1,
    modules: [
      { gx: 0, gz: 0, layer: 0, moduleId: 'wood_hull' },
      { gx: 1, gz: 0, layer: 0, moduleId: 'wood_hull' },
      { gx: 2, gz: 0, layer: 0, moduleId: 'wood_hull' },
      { gx: 0, gz: 1, layer: 0, moduleId: 'wood_hull' },
      { gx: 1, gz: 1, layer: 0, moduleId: 'wood_hull' },
      { gx: 2, gz: 1, layer: 0, moduleId: 'wood_hull' },
      { gx: 1, gz: 0, layer: 1, moduleId: 'oar_seat' },
      { gx: 2, gz: 0, layer: 1, moduleId: 'cargo_box' },
      { gx: 2, gz: 1, layer: 1, moduleId: 'cargo_box' },
    ],
  };

  const symStats = evaluateShipStats(symmetricShip, 12);
  const lopStats = evaluateShipStats(lopsidedShip, 12);
  assert.equal(symStats.lateralImbalanceDeg, 0);
  assert.equal(symStats.heelPenaltyActive, false);
  assert.ok(Math.abs(lopStats.lateralImbalanceDeg) > 15, `expected |heel| > 15°, got ${lopStats.lateralImbalanceDeg}`);
  assert.equal(lopStats.heelPenaltyActive, true);
  assert.ok(
    Math.abs(lopStats.estMaxSpeed / symStats.estMaxSpeed - 0.8) < 0.01,
    `expected exact -20% heel speed ratio (0.8), got ${lopStats.estMaxSpeed / symStats.estMaxSpeed}`
  );
});

test('M3 shipPhysics: Scout Boat vs Heavy Cargo Ship clear divergence in speed, turn rate & cargo capacity', () => {
  const scout = evaluateShipStats(SCOUT_BOAT_BLUEPRINT, 0);
  const cargoEmpty = evaluateShipStats(CARGO_SHIP_BLUEPRINT, 0);
  const cargoLoaded = evaluateShipStats(CARGO_SHIP_BLUEPRINT, 60);

  assert.equal(scout.canLaunch, true);
  assert.equal(cargoEmpty.canLaunch, true);
  assert.equal(cargoLoaded.canLaunch, true);

  // Scout is narrow & light, Cargo is wide & heavy
  assert.ok(scout.aspectRatio > cargoEmpty.aspectRatio, 'Scout should have larger L/W aspect ratio');
  assert.ok(scout.totalMass < cargoEmpty.totalMass, 'Scout should be much lighter');

  // Clear >2x speed divergence
  assert.ok(
    scout.estMaxSpeed > cargoEmpty.estMaxSpeed * 2.0,
    `Scout speed (${scout.estMaxSpeed.toFixed(2)}) should be >2× Cargo speed (${cargoEmpty.estMaxSpeed.toFixed(2)})`
  );
  assert.ok(scout.estMaxSpeed > cargoLoaded.estMaxSpeed * 2.5);

  // Clear >3x turn rate divergence
  assert.ok(
    scout.estTurnRate > cargoEmpty.estTurnRate * 3.0,
    `Scout turnRate (${scout.estTurnRate.toFixed(2)}) should be >3× Cargo turnRate (${cargoEmpty.estTurnRate.toFixed(2)})`
  );

  // Clear 6x cargo capacity divergence (12 vs 72 slots)
  assert.equal(scout.cargoCapacity, 12);
  assert.equal(cargoEmpty.cargoCapacity, 72);
  assert.ok(cargoEmpty.cargoCapacity >= scout.cargoCapacity * 4);
});

test('M3 shipPhysics: wind-angle f(sailAngle), Q/R sail-trim math, waypoint steering & collision pushback', () => {
  // Exact GDD Section 8.3 point-of-sail efficiencies at optimal trim
  const fDownwind = computeSailEfficiency(0, 0, getOptimalSailTrimDeg(0, 0));
  const fBeam = computeSailEfficiency(0, Math.PI / 2, getOptimalSailTrimDeg(0, Math.PI / 2));
  const fHeadwind = computeSailEfficiency(0, Math.PI, getOptimalSailTrimDeg(0, Math.PI));
  const fClose45 = computeSailEfficiency(0, (135 * Math.PI) / 180, getOptimalSailTrimDeg(0, (135 * Math.PI) / 180));

  assert.ok(Math.abs(fDownwind - 1.0) < 1e-6, `downwind should be 1.0, got ${fDownwind}`);
  assert.ok(Math.abs(fBeam - 0.8) < 1e-6, `beam should be 0.8, got ${fBeam}`);
  assert.ok(Math.abs(fHeadwind - 0.15) < 1e-6, `headwind should be 0.15, got ${fHeadwind}`);
  assert.ok(Math.abs(fClose45 - 0.15) < 1e-6, `within 45° headwind should be 0.15, got ${fClose45}`);
  assert.ok(fDownwind > fBeam && fBeam > fHeadwind);

  // Beam reach Q/R sail trim sensitivity: optimal +45° beats wrong -45° trim!
  const fBeamGoodTrim = computeSailEfficiency(0, Math.PI / 2, 45);
  const fBeamBadTrim = computeSailEfficiency(0, Math.PI / 2, -45);
  assert.ok(fBeamGoodTrim > fBeamBadTrim * 2.0, 'correct Q/R sail trim should substantially outperform bad trim');

  // Verify Q/R input moves sailTrimDeg and increases thrust in stepModularShip
  const scoutStats = evaluateShipStats(SCOUT_BOAT_BLUEPRINT);
  const beamEnv = { windSpeed: 5.0, windDirRad: Math.PI / 2 };

  const stateBad = createShipState({ yaw: 0, sailTrimDeg: -45 });
  const stateTrimmed = createShipState({ yaw: 0, sailTrimDeg: 0 });
  // Hold R (`trimRight: true`) to rotate sail toward optimal +45°
  for (let i = 0; i < 42; i++) {
    stepModularShip(stateTrimmed, scoutStats, { trimRight: true }, beamEnv, 1 / 60);
    stepModularShip(stateBad, scoutStats, {}, beamEnv, 1 / 60);
  }
  assert.ok(stateTrimmed.sailTrimDeg > 35 && stateTrimmed.sailTrimDeg <= 50, `R key should trim sail near +45°, got ${stateTrimmed.sailTrimDeg}`);
  assert.ok(stateTrimmed.speed > stateBad.speed * 1.4, 'Q/R trimmed ship should sail significantly faster on beam reach');

  // Downwind > Beam > Headwind actual steady-state speed
  const runHeading = (windDirRad, trimDeg) => {
    const st = createShipState({ yaw: 0, sailTrimDeg: trimDeg });
    for (let i = 0; i < 180; i++) {
      stepModularShip(st, scoutStats, {}, { windSpeed: 5.0, windDirRad }, 1 / 30);
    }
    return st.speed;
  };
  const vDown = runHeading(0, 0);
  const vBeam = runHeading(Math.PI / 2, 45);
  const vHead = runHeading(Math.PI, 75);
  assert.ok(vDown > vBeam && vBeam > vHead, `expected vDown(${vDown.toFixed(2)}) > vBeam(${vBeam.toFixed(2)}) > vHead(${vHead.toFixed(2)})`);

  // Smooth click-to-sail waypoint steering reaches target and clears waypoint
  const wpState = createShipState({ x: 0, z: 0, yaw: 0 });
  const target = { x: 8, z: -12 };
  let reached = false;
  for (let i = 0; i < 450; i++) {
    const res = stepModularShip(wpState, scoutStats, i === 0 ? { waypoint: target } : {}, { windSpeed: 4.5, windDirRad: Math.atan2(12, 8) }, 1 / 30);
    if (res.arrived) {
      reached = true;
      break;
    }
  }
  assert.equal(reached, true, 'click-to-sail waypoint steering should smoothly navigate to target');
  assert.equal(wpState.waypoint, null);
  assert.ok(Math.hypot(wpState.x - target.x, wpState.z - target.z) < 2.2);

  // 2D collision pushback keeps ship outside obstacle radius
  const colState = createShipState({ x: 0, z: 0, yaw: 0, speed: 4.0 });
  const obstacle = { x: 2.2, z: 0, radius: 1.5 };
  let sawCollision = false;
  for (let i = 0; i < 40; i++) {
    const res = stepModularShip(colState, scoutStats, { throttle: 1 }, { windSpeed: 4.0, windDirRad: 0, colliders: [obstacle] }, 1 / 30);
    if (res.collided) sawCollision = true;
  }
  assert.equal(sawCollision, true, 'ship should collide and push back from 2D collider');
  assert.ok(Math.hypot(colState.x - obstacle.x, colState.z - obstacle.z) >= obstacle.radius + 0.5);

  // Underballasted (d < 0.4) flag & crosswind drift + nested tides.js wind object compatibility
  const pontoonHeavy = createShipGrid({
    tier: 1,
    modules: [
      { gx: 1, gz: 1, layer: 0, moduleId: 'wood_hull' }, // M=3, B=6
      { gx: 0, gz: 1, layer: 0, moduleId: 'pontoon' },   // M=1, B=8
      { gx: 2, gz: 1, layer: 0, moduleId: 'pontoon' },   // M=1, B=8 => M=6, B=22, d=0.273 < 0.4
      { gx: 1, gz: 1, layer: 1, moduleId: 'oar_seat' },  // M=1
    ],
  });
  const lightStats = evaluateShipStats(pontoonHeavy);
  assert.equal(lightStats.underballasted, true);
  assert.equal(lightStats.canLaunch, true);

  // Nested tides.js wind shape (`{ wind: { vx: 0, vz: 1.5, multiplier: 1.5 } }`) blows toward +Z (starboard crosswind)
  const driftLight = createShipState({ x: 0, z: 0, yaw: 0 });
  const driftHeavy = createShipState({ x: 0, z: 0, yaw: 0 });
  const cargoStats = evaluateShipStats(CARGO_SHIP_BLUEPRINT);
  const tidesEnv = { wind: { vx: 0, vz: 1.5, multiplier: 1.5 } };
  for (let i = 0; i < 30; i++) {
    stepModularShip(driftLight, lightStats, {}, tidesEnv, 1 / 30);
    stepModularShip(driftHeavy, cargoStats, {}, tidesEnv, 1 / 30);
  }
  assert.ok(driftLight.z > driftHeavy.z * 3.0, 'underballasted ship should drift much more under crosswind');
});

test('M3 shipGrid codec: YOISLAND_SHIP: share-code round-trip & strict tamper rejection', () => {
  for (const preset of [STARTER_RAFT_BLUEPRINT, SCOUT_BOAT_BLUEPRINT, CARGO_SHIP_BLUEPRINT]) {
    const code = encodeShipBlueprint(preset);
    assert.ok(code.startsWith(SHIP_CODE_PREFIX), 'share code must start with YOISLAND_SHIP:');

    const decoded = decodeShipBlueprint(code);
    assert.equal(decoded.ok, true, `round-trip decode failed for ${preset.id}: ${decoded.error}`);
    assert.equal(decoded.validation.valid, true);
    assert.equal(decoded.design.name, preset.name);
    assert.equal(decoded.design.tier, preset.tier);
    assert.equal(decoded.design.modules.length, preset.modules.length);

    // Physics stats match identically after round-trip
    const sBefore = evaluateShipStats(preset);
    const sAfter = evaluateShipStats(decoded.design);
    assert.equal(sAfter.totalMass, sBefore.totalMass);
    assert.equal(sAfter.totalBuoyancy, sBefore.totalBuoyancy);
    assert.equal(sAfter.cargoCapacity, sBefore.cargoCapacity);
    assert.ok(Math.abs(sAfter.estMaxSpeed - sBefore.estMaxSpeed) < 1e-9);
  }

  // Tamper rejection checks
  const validCode = encodeShipBlueprint(SCOUT_BOAT_BLUEPRINT);

  // 1) Flip a character inside the Base64URL payload
  const lastChar = validCode[validCode.length - 2];
  const flipped = lastChar === 'A' ? 'B' : 'A';
  const tamperedPayload = validCode.slice(0, -2) + flipped + validCode.slice(-1);
  assert.equal(decodeShipBlueprint(tamperedPayload).ok, false);

  // 2) Flip a hex digit in the 8-char checksum
  const prefixLen = SHIP_CODE_PREFIX.length;
  const badHex = validCode[prefixLen] === '0' ? 'f' : '0';
  const tamperedChecksum = validCode.slice(0, prefixLen) + badHex + validCode.slice(prefixLen + 1);
  const badCheckRes = decodeShipBlueprint(tamperedChecksum);
  assert.equal(badCheckRes.ok, false);
  assert.ok(badCheckRes.error.includes('校验'));

  // 3) Wrong prefix or garbage rejected
  assert.equal(decodeShipBlueprint('STILLWATER3:12345678:e30').ok, false);
  assert.equal(decodeShipBlueprint('YOISLAND_SHIP:short').ok, false);
  assert.equal(decodeShipBlueprint('').ok, false);
});

test('M3 shipRender: dynamic THREE.Group build, live sailTrimDeg rotation, cargo fill & dock drop world pos', () => {
  const rig = createModularShipMesh(SCOUT_BOAT_BLUEPRINT);
  assert.ok(rig.group instanceof THREE.Group);
  assert.equal(rig.sailPivots.length, 2, 'Scout Boat has 2 small_sail masts');
  assert.equal(rig.rudderPivots.length, 1, 'Scout Boat has 1 stern rudder');
  assert.equal(rig.lanternLights.length, 1, 'Scout Boat has 1 bow lantern light');
  assert.equal(rig.cargoCrateSlots.length, 4, '1 cargo_box renders 4 progressive cargo crate props');

  // Cargo boxes start empty (0 visible), then visibly fill when loaded
  assert.equal(rig.cargoCrateSlots.filter((m) => m.visible).length, 0);
  rig.setCargoFill(6, 12); // 50% full -> 2 visible props
  assert.equal(rig.cargoCrateSlots.filter((m) => m.visible).length, 2);
  rig.setCargoFill(12, 12); // 100% full -> 4 visible props
  assert.equal(rig.cargoCrateSlots.filter((m) => m.visible).length, 4);

  // Move ship in world space and verify live motion + getCargoDropWorldPos()
  rig.group.position.set(24.5, 0, -18.25);
  rig.group.rotation.y = Math.PI / 4;
  rig.applyVisualMotion(1.25, 3.8, 8.0, 0.55, 30, { rudderAngleDeg: -15 });

  // Sails rotate live with sailTrimDeg (30° -> -π/6 rad)
  const expectedSailRad = (-30 * Math.PI) / 180;
  assert.ok(Math.abs(rig.sailPivots[0].pivot.rotation.y - expectedSailRad) < 1e-6);
  assert.ok(Math.abs(rig.rudderPivots[0].rotation.y - (-15 * Math.PI) / 180) < 1e-6);

  const dropPos = rig.getCargoDropWorldPos();
  assert.ok(dropPos instanceof THREE.Vector3);
  assert.ok(Number.isFinite(dropPos.x) && Number.isFinite(dropPos.y) && Number.isFinite(dropPos.z));
  assert.ok(Math.hypot(dropPos.x - 24.5, dropPos.z - -18.25) < 3.0, 'cargo drop pos should sit on moored ship');
  assert.ok(dropPos.y > 0.2, 'cargo drop pos should sit above deck level');

  const dockAnchor = rig.getDockCargoAnchor();
  assert.equal(dockAnchor.wx, dropPos.x);
  assert.equal(dockAnchor.wy, dropPos.y);
  assert.equal(dockAnchor.wz, dropPos.z);
  assert.ok(dockAnchor.radius >= 1.8);

  // Hot-rebuild into Cargo Ship (6 cargo boxes = 24 visual cargo props) & clean dispose
  rig.rebuild(CARGO_SHIP_BLUEPRINT);
  assert.equal(rig.cargoCrateSlots.length, 24);
  rig.dispose();
});
