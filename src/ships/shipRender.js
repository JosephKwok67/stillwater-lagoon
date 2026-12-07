/**
 * YOIsland (YourOwnIsland) v4.0-alpha — M3 Dynamic 3D Modular Ship Renderer (`src/ships/shipRender.js`)
 *
 * Builds a cozy Ghibli / Animal Crossing hand-painted Three.js `THREE.Group` dynamically from any
 * `ShipGrid` or blueprint design:
 *  - Honey wood planks, coral-red outer hull strakes & cream gunwale trim fused across neighbors
 *  - Lashed driftwood raft logs & cedar barrel pontoons with automatic outrigger struts
 *  - Cream linen sails that rotate live with `sailTrimDeg` and billow with speed
 *  - Brass-hinged stern rudder pivot & glowing amber bow lantern
 *  - Cargo boxes whose wooden crates/sacks visibly fill as cargo loads
 *  - Exposes `applyVisualMotion(elapsed, speed, heelDeg, draftRatio, sailTrimDeg)` &
 *    `getCargoDropWorldPos()` for dock wood-chute cargo loading.
 *
 * Direct hardware MSAA rendering only (no post-processing composer), and fully safe to instantiate in headless Node tests.
 */

import * as THREE from 'three';
import { createWoodPlankTexture } from '../textures.js';
import { SHIP_CELL_SIZE, SHIP_PALETTE } from './shipModules.js';
import { cellKey, normalizeShipDesign } from './shipGrid.js';

const HULL_DECK_Y = 0.24;
const RAFT_DECK_Y = 0.14;

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function tryCreateWoodTexture() {
  if (typeof document === 'undefined' || typeof document.createElement !== 'function') {
    return null;
  }
  try {
    return createWoodPlankTexture();
  } catch {
    return null;
  }
}

/**
 * Builds a softly billowing square-rigged linen sail BufferGeometry (curved along +X wind belly).
 */
function createBillowingSailGeometry(width = 0.88, height = 1.38) {
  const geo = new THREE.PlaneGeometry(width, height, 8, 8);
  // PlaneGeometry lies in XY facing +Z; orient so sail spans port-starboard (Z) and billows toward +X bow!
  geo.rotateY(Math.PI / 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const u = z / (width * 0.5); // -1..1 across sail beam
    const v = y / (height * 0.5); // -1..1 vertically
    const belly = Math.cos(u * Math.PI * 0.48) * Math.cos(v * Math.PI * 0.48) * 0.16;
    pos.setX(i, pos.getX(i) + belly);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Creates shared cozy painted-wood materials for one modular ship instance.
 */
function createShipMaterials(woodTex, hullPaintHex = SHIP_PALETTE.hullCoral) {
  const ownedTextures = woodTex ? [woodTex] : [];
  const materials = {
    hullCoral: new THREE.MeshStandardMaterial({
      color: hullPaintHex,
      roughness: 0.66,
      metalness: 0.02,
    }),
    hullCream: new THREE.MeshStandardMaterial({
      color: SHIP_PALETTE.hullCream,
      roughness: 0.62,
      metalness: 0.0,
    }),
    deckHoney: new THREE.MeshStandardMaterial({
      map: woodTex || null,
      color: SHIP_PALETTE.deckHoney,
      roughness: 0.78,
      metalness: 0.0,
    }),
    deckWalnut: new THREE.MeshStandardMaterial({
      map: woodTex || null,
      color: SHIP_PALETTE.deckWalnut,
      roughness: 0.82,
      metalness: 0.0,
    }),
    raftLog: new THREE.MeshStandardMaterial({
      map: woodTex || null,
      color: SHIP_PALETTE.raftLog,
      roughness: 0.85,
      metalness: 0.0,
    }),
    raftLashing: new THREE.MeshStandardMaterial({
      color: SHIP_PALETTE.raftLashing,
      roughness: 0.9,
      metalness: 0.0,
    }),
    pontoonWood: new THREE.MeshStandardMaterial({
      map: woodTex || null,
      color: SHIP_PALETTE.pontoonWood,
      roughness: 0.76,
      metalness: 0.0,
    }),
    pontoonBand: new THREE.MeshStandardMaterial({
      color: SHIP_PALETTE.pontoonBand,
      roughness: 0.52,
      metalness: 0.35,
    }),
    sailCloth: new THREE.MeshStandardMaterial({
      color: SHIP_PALETTE.sailCloth,
      roughness: 0.86,
      metalness: 0.0,
      side: THREE.DoubleSide,
    }),
    sailStripe: new THREE.MeshStandardMaterial({
      color: SHIP_PALETTE.sailStripe,
      roughness: 0.82,
      metalness: 0.0,
      side: THREE.DoubleSide,
    }),
    mastWood: new THREE.MeshStandardMaterial({
      color: SHIP_PALETTE.mastWood,
      roughness: 0.78,
      metalness: 0.0,
    }),
    brass: new THREE.MeshStandardMaterial({
      color: SHIP_PALETTE.brass,
      roughness: 0.42,
      metalness: 0.58,
    }),
    bronzeDark: new THREE.MeshStandardMaterial({
      color: SHIP_PALETTE.bronzeDark,
      roughness: 0.48,
      metalness: 0.5,
    }),
    cargoCrate: new THREE.MeshStandardMaterial({
      map: woodTex || null,
      color: SHIP_PALETTE.cargoCrate,
      roughness: 0.8,
      metalness: 0.0,
    }),
    cargoTrim: new THREE.MeshStandardMaterial({
      color: SHIP_PALETTE.cargoTrim,
      roughness: 0.82,
      metalness: 0.05,
    }),
    cargoSack: new THREE.MeshStandardMaterial({
      color: 0xe8d5b0,
      roughness: 0.92,
      metalness: 0.0,
    }),
    cargoSpice: new THREE.MeshStandardMaterial({
      color: 0xc95b3c,
      roughness: 0.75,
      metalness: 0.0,
    }),
    lanternGlass: new THREE.MeshStandardMaterial({
      color: SHIP_PALETTE.lanternGlass,
      emissive: SHIP_PALETTE.lanternEmissive,
      emissiveIntensity: 1.45,
      roughness: 0.25,
      metalness: 0.0,
    }),
  };

  return {
    materials,
    dispose() {
      for (const m of Object.values(materials)) m.dispose();
      for (const t of ownedTextures) t.dispose();
    },
  };
}

function addShadows(mesh) {
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/**
 * Builds a single Layer 0 `raft_plank` cell: 3 lashed driftwood logs + rope crossbars.
 */
function buildRaftPlankCell(mats) {
  const g = new THREE.Group();
  const logGeo = new THREE.CylinderGeometry(0.072, 0.078, SHIP_CELL_SIZE * 0.98, 8);
  logGeo.rotateZ(Math.PI / 2);

  for (const dz of [-0.155, 0, 0.155]) {
    const log = addShadows(new THREE.Mesh(logGeo, mats.raftLog));
    log.position.set(0, 0.06, dz);
    g.add(log);
  }

  // Transverse binding slats & rope lashings
  const crossGeo = new THREE.BoxGeometry(0.055, 0.028, SHIP_CELL_SIZE * 0.92);
  for (const dx of [-0.16, 0.16]) {
    const cross = addShadows(new THREE.Mesh(crossGeo, mats.deckWalnut));
    cross.position.set(dx, 0.128, 0);
    g.add(cross);

    const rope = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.036, SHIP_CELL_SIZE * 0.95), mats.raftLashing);
    rope.position.set(dx, 0.125, 0);
    g.add(rope);
  }
  return g;
}

/**
 * Builds a seam-aware Layer 0 `wood_hull` cell with painted coral outer strakes,
 * cream gunwale caps on exposed perimeter edges, and honey-wood inner deck planks.
 */
function buildWoodHullCell(gx, gz, baseMap, mats) {
  const g = new THREE.Group();
  const s = SHIP_CELL_SIZE;

  const isHull = (x, z) => baseMap.get(cellKey(x, z, 0))?.moduleId === 'wood_hull';
  const openPort = !isHull(gx - 1, gz);
  const openStarboard = !isHull(gx + 1, gz);
  const openStern = !isHull(gx, gz - 1);
  const openBow = !isHull(gx, gz + 1);

  // Lower hull timber core + keel
  const core = addShadows(new THREE.Mesh(new THREE.BoxGeometry(s, 0.36, s), mats.hullCoral));
  core.position.set(0, 0.02, 0);
  g.add(core);

  // Honey wood planked top deck
  const deck = addShadows(new THREE.Mesh(new THREE.BoxGeometry(s * 0.98, 0.05, s * 0.98), mats.deckHoney));
  deck.position.set(0, HULL_DECK_Y - 0.025, 0);
  g.add(deck);

  // Exposed outer gunwale rails (coral bulwark + cream top accent)
  const railH = 0.12;
  const railT = 0.055;

  if (openPort) {
    const rail = addShadows(new THREE.Mesh(new THREE.BoxGeometry(s + 0.02, railH, railT), mats.hullCoral));
    rail.position.set(0, HULL_DECK_Y + railH * 0.45, -s * 0.5 + railT * 0.5);
    g.add(rail);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(s + 0.025, 0.026, railT + 0.015), mats.hullCream);
    cap.position.set(0, HULL_DECK_Y + railH - 0.005, -s * 0.5 + railT * 0.5);
    g.add(cap);
  }
  if (openStarboard) {
    const rail = addShadows(new THREE.Mesh(new THREE.BoxGeometry(s + 0.02, railH, railT), mats.hullCoral));
    rail.position.set(0, HULL_DECK_Y + railH * 0.45, s * 0.5 - railT * 0.5);
    g.add(rail);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(s + 0.025, 0.026, railT + 0.015), mats.hullCream);
    cap.position.set(0, HULL_DECK_Y + railH - 0.005, s * 0.5 - railT * 0.5);
    g.add(cap);
  }
  if (openStern) {
    const rail = addShadows(new THREE.Mesh(new THREE.BoxGeometry(railT, railH, s + 0.02), mats.hullCoral));
    rail.position.set(-s * 0.5 + railT * 0.5, HULL_DECK_Y + railH * 0.45, 0);
    g.add(rail);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(railT + 0.015, 0.026, s + 0.025), mats.hullCream);
    cap.position.set(-s * 0.5 + railT * 0.5, HULL_DECK_Y + railH - 0.005, 0);
    g.add(cap);
  }
  if (openBow) {
    // Cozy gently pointed wooden prow cap at forwardmost exposed bow cells
    const prow = addShadows(new THREE.Mesh(new THREE.CylinderGeometry(0.03, s * 0.46, 0.34, 4), mats.hullCoral));
    prow.rotation.z = -Math.PI / 2;
    prow.rotation.x = Math.PI / 4;
    prow.scale.set(1.0, 0.75, 0.92);
    prow.position.set(s * 0.5 + 0.09, 0.08, 0);
    g.add(prow);

    const bowLip = new THREE.Mesh(new THREE.BoxGeometry(railT + 0.02, 0.03, s * 0.96), mats.hullCream);
    bowLip.position.set(s * 0.5 - 0.01, HULL_DECK_Y + 0.06, 0);
    g.add(bowLip);
  }

  return g;
}

/**
 * Builds a Layer 0 `pontoon` cell: cedar barrel float with iron hoops, cream buoyancy stripe,
 * and automatic outrigger struts bridging toward adjacent hull cells.
 */
function buildPontoonCell(gx, gz, baseMap, mats) {
  const g = new THREE.Group();
  const s = SHIP_CELL_SIZE;

  const drum = addShadows(new THREE.Mesh(new THREE.CylinderGeometry(0.165, 0.165, s * 0.96, 12), mats.pontoonWood));
  drum.rotation.z = Math.PI / 2;
  drum.position.set(0, 0.04, 0);
  g.add(drum);

  // Cream buoyancy band around barrel middle
  const stripe = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.11, 12), mats.hullCream);
  stripe.rotation.z = Math.PI / 2;
  stripe.position.set(0, 0.04, 0);
  g.add(stripe);

  // Iron barrel hoops
  for (const dx of [-0.15, 0.15]) {
    const hoop = new THREE.Mesh(new THREE.CylinderGeometry(0.174, 0.174, 0.032, 12), mats.pontoonBand);
    hoop.rotation.z = Math.PI / 2;
    hoop.position.set(dx, 0.04, 0);
    g.add(hoop);
  }

  // Automatic wooden outrigger struts linking to neighboring non-pontoon hull cells
  const neighbors = [
    [-1, 0, 0, -s * 0.42],
    [1, 0, 0, s * 0.42],
    [0, -1, -s * 0.42, 0],
    [0, 1, s * 0.42, 0],
  ];
  for (const [dgx, dgz, ox, oz] of neighbors) {
    const nb = baseMap.get(cellKey(gx + dgx, gz + dgz, 0));
    if (nb && nb.moduleId !== 'pontoon') {
      const isLateral = dgx !== 0;
      const strutGeo = isLateral
        ? new THREE.BoxGeometry(0.075, 0.055, s * 0.56)
        : new THREE.BoxGeometry(s * 0.56, 0.055, 0.075);
      const strut = addShadows(new THREE.Mesh(strutGeo, mats.deckWalnut));
      strut.position.set(ox, 0.19, oz);
      g.add(strut);
    }
  }

  return g;
}

/**
 * Builds a Layer 1 `oar_seat`: cozy honey-wood rowing bench + twin animated oars on brass locks.
 */
function buildOarSeatModule(mats, oarPivots) {
  const g = new THREE.Group();

  // Bench plank + side supports
  const seat = addShadows(new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.055, 0.44), mats.deckHoney));
  seat.position.set(0, 0.16, 0);
  g.add(seat);

  for (const dz of [-0.17, 0.17]) {
    const leg = addShadows(new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.15, 0.045), mats.deckWalnut));
    leg.position.set(0, 0.075, dz);
    g.add(leg);
  }

  // Pair of compact stylized wooden oars mounted on brass oarlocks
  for (const side of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(0.02, 0.2, side * 0.25);

    const lock = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.05, 8), mats.brass);
    pivot.add(lock);

    const shaft = addShadows(new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.02, 1.05, 7), mats.deckHoney));
    shaft.rotation.x = Math.PI / 2;
    shaft.position.z = side * 0.38;
    pivot.add(shaft);

    const blade = addShadows(new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.018, 0.34), mats.hullCream));
    blade.position.z = side * 0.85;
    pivot.add(blade);

    const tip = new THREE.Mesh(new THREE.BoxGeometry(0.114, 0.02, 0.09), mats.hullCoral);
    tip.position.z = side * 0.98;
    pivot.add(tip);

    g.add(pivot);
    oarPivots.push({ pivot, side });
  }

  return g;
}

/**
 * Builds a Layer 1 `small_sail`: tapered wooden mast + pivoting yardarm & billowing cream cloth sail
 * that rotates live with `sailTrimDeg`.
 */
function buildSmallSailModule(mats, sailPivots) {
  const g = new THREE.Group();

  // Brass mast deck collar
  const collar = addShadows(new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.115, 0.09, 10), mats.brass));
  collar.position.set(0, 0.045, 0);
  g.add(collar);

  // Main wooden mast
  const mastH = 2.35;
  const mast = addShadows(new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.062, mastH, 10), mats.mastWood));
  mast.position.set(0, mastH * 0.5, 0);
  g.add(mast);

  // Pivoting sail rig (rotates around Y with Q/R sailTrimDeg!)
  const sailPivot = new THREE.Group();
  sailPivot.name = 'SailPivot';
  sailPivot.position.set(0, 1.28, 0);

  // Upper yardarm & lower boom (spanning port-starboard along Z)
  const yardGeo = new THREE.CylinderGeometry(0.024, 0.024, 1.12, 8);
  yardGeo.rotateX(Math.PI / 2);
  const upperYard = addShadows(new THREE.Mesh(yardGeo, mats.mastWood));
  upperYard.position.set(0.06, 0.68, 0);
  sailPivot.add(upperYard);

  const lowerBoom = addShadows(new THREE.Mesh(yardGeo, mats.mastWood));
  lowerBoom.position.set(0.06, -0.68, 0);
  sailPivot.add(lowerBoom);

  // Cream linen billowing sail canvas
  const sailMesh = addShadows(new THREE.Mesh(createBillowingSailGeometry(0.98, 1.32), mats.sailCloth));
  sailMesh.position.set(0.07, 0, 0);
  sailPivot.add(sailMesh);

  // Painted coral nautical stripe across the sail belly
  const stripeMesh = new THREE.Mesh(createBillowingSailGeometry(0.99, 0.24), mats.sailStripe);
  stripeMesh.position.set(0.074, 0.08, 0);
  sailPivot.add(stripeMesh);

  g.add(sailPivot);

  // Masthead coral pennant flag
  const pennantPivot = new THREE.Group();
  pennantPivot.position.set(0, mastH - 0.04, 0);
  const pennant = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.36, 3), mats.sailStripe);
  pennant.rotation.z = Math.PI / 2;
  pennant.position.set(-0.18, 0, 0);
  pennantPivot.add(pennant);
  g.add(pennantPivot);

  sailPivots.push({ pivot: sailPivot, sailMesh, stripeMesh, pennantPivot });
  return g;
}

/**
 * Builds a Layer 1 `rudder`: brass stern transom hinge + pivoting wooden rudder blade & tiller.
 */
function buildRudderModule(mats, rudderPivots) {
  const g = new THREE.Group();

  // Stern transom brass pintle housing at -X edge
  const mount = addShadows(new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.16, 0.14), mats.brass));
  mount.position.set(-SHIP_CELL_SIZE * 0.44, 0.05, 0);
  g.add(mount);

  // Pivoting rudder assembly
  const rudderPivot = new THREE.Group();
  rudderPivot.name = 'RudderPivot';
  rudderPivot.position.set(-SHIP_CELL_SIZE * 0.5, 0.04, 0);

  // Vertical rudder post
  const post = addShadows(new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.032, 0.66, 8), mats.deckWalnut));
  post.position.set(-0.04, -0.14, 0);
  rudderPivot.add(post);

  // Submerged wooden rudder blade
  const blade = addShadows(new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.44, 0.042), mats.deckHoney));
  blade.position.set(-0.16, -0.26, 0);
  rudderPivot.add(blade);

  // Brass reinforcement strap on blade
  const strap = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.045, 0.052), mats.brass);
  strap.position.set(-0.14, -0.15, 0);
  rudderPivot.add(strap);

  // Wooden tiller handle extending forward onto deck (+X)
  const tiller = addShadows(new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.026, 0.42, 8), mats.deckHoney));
  tiller.rotation.z = Math.PI / 2;
  tiller.position.set(0.18, 0.16, 0);
  rudderPivot.add(tiller);

  g.add(rudderPivot);
  rudderPivots.push(rudderPivot);
  return g;
}

/**
 * Builds a Layer 1 `cargo_box`: wooden slatted hold frame with 4 tiered internal crates/sacks
 * that toggle visible as ship cargo fills!
 */
function buildCargoBoxModule(mats, cargoCrateSlots) {
  const g = new THREE.Group();

  // Base pallet floor
  const floor = addShadows(new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.04, 0.44), mats.cargoTrim));
  floor.position.set(0, 0.02, 0);
  g.add(floor);

  // Low wooden slatted box walls
  const wallH = 0.22;
  const wallT = 0.032;
  const wallNS = new THREE.BoxGeometry(0.44, wallH, wallT);
  const wallEW = new THREE.BoxGeometry(wallT, wallH, 0.44);

  const w1 = addShadows(new THREE.Mesh(wallNS, mats.cargoCrate));
  w1.position.set(0, wallH * 0.5 + 0.02, -0.205);
  const w2 = addShadows(new THREE.Mesh(wallNS, mats.cargoCrate));
  w2.position.set(0, wallH * 0.5 + 0.02, 0.205);
  const w3 = addShadows(new THREE.Mesh(wallEW, mats.cargoCrate));
  w3.position.set(-0.205, wallH * 0.5 + 0.02, 0);
  const w4 = addShadows(new THREE.Mesh(wallEW, mats.cargoCrate));
  w4.position.set(0.205, wallH * 0.5 + 0.02, 0);
  g.add(w1, w2, w3, w4);

  // Corner brass brackets
  const postGeo = new THREE.BoxGeometry(0.05, wallH + 0.04, 0.05);
  for (const sx of [-0.2, 0.2]) {
    for (const sz of [-0.2, 0.2]) {
      const post = new THREE.Mesh(postGeo, mats.cargoTrim);
      post.position.set(sx, wallH * 0.5 + 0.03, sz);
      g.add(post);
    }
  }

  // 4 tiered visible cargo props inside the box (appear progressively as cargo fills!)
  const itemSpecs = [
    { geo: new THREE.BoxGeometry(0.16, 0.14, 0.16), mat: mats.deckHoney, pos: [-0.08, 0.11, -0.08], rotY: 0.08 },
    { geo: new THREE.SphereGeometry(0.095, 8, 7), mat: mats.cargoSack, pos: [0.09, 0.11, -0.07], scale: [1, 0.85, 1.1] },
    { geo: new THREE.BoxGeometry(0.16, 0.14, 0.15), mat: mats.cargoSpice, pos: [-0.07, 0.12, 0.09], rotY: -0.12 },
    { geo: new THREE.BoxGeometry(0.18, 0.15, 0.18), mat: mats.deckWalnut, pos: [0.06, 0.24, 0.04], rotY: 0.24 },
  ];

  for (const item of itemSpecs) {
    const m = addShadows(new THREE.Mesh(item.geo, item.mat));
    m.position.set(...item.pos);
    if (item.rotY) m.rotation.y = item.rotY;
    if (item.scale) m.scale.set(...item.scale);
    m.visible = false;
    g.add(m);
    cargoCrateSlots.push(m);
  }

  return g;
}

/**
 * Builds a Layer 1 `bow_lantern`: warm brass davit post + glowing amber glass lantern + PointLight.
 */
function buildBowLanternModule(mats, lanternLights) {
  const g = new THREE.Group();

  // Wooden mounting plinth + brass davit post
  const plinth = addShadows(new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.06, 8), mats.deckWalnut));
  plinth.position.set(0, 0.03, 0);
  g.add(plinth);

  const post = addShadows(new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.03, 0.56, 8), mats.bronzeDark));
  post.position.set(-0.04, 0.31, 0);
  g.add(post);

  const arm = addShadows(new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.028, 0.028), mats.bronzeDark));
  arm.position.set(0.06, 0.57, 0);
  g.add(arm);

  // Hanging lantern body
  const lantern = new THREE.Group();
  lantern.position.set(0.15, 0.38, 0);

  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.095, 0.08, 6), mats.brass);
  cap.position.y = 0.14;
  const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.06, 0.16, 6), mats.lanternGlass);
  glass.position.y = 0.03;
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.085, 0.04, 6), mats.brass);
  base.position.y = -0.06;
  lantern.add(cap, glass, base);

  const light = new THREE.PointLight(0xffcb66, 0.9, 6.5, 1.8);
  light.position.set(0, 0.03, 0);
  lantern.add(light);
  lanternLights.push(light);

  g.add(lantern);
  return g;
}

/**
 * Disposes every BufferGeometry inside a Three.js Object3D subtree.
 */
function disposeSubtreeGeometries(root) {
  const seen = new Set();
  root.traverse((obj) => {
    if (obj.geometry && !seen.has(obj.geometry)) {
      seen.add(obj.geometry);
      obj.geometry.dispose();
    }
  });
}

/**
 * Dynamically builds a complete hand-painted modular Three.js ship rig from any `ShipGrid` or blueprint.
 *
 * Returns:
 *   {
 *     group,              // Root THREE.Group (place in scene; set .position / .rotation.y)
 *     root,               // Alias for group
 *     visualRoot,         // Inner motion group (bobbing, draft sink, heel roll, speed pitch)
 *     seatMount,          // Standardized PlayerAvatar mount (+X bow aligned via rotation.y = PI/2)
 *     sailPivots,         // Live rotating sail rigs
 *     rudderPivots,       // Live pivoting rudder rigs
 *     lanternLights,      // Bow lantern point lights
 *     rebuild(design),    // Hot-rebuilds ship meshes from an updated blueprint
 *     applyVisualMotion(elapsed, speed, heelDeg, draftRatio, sailTrimDeg, extraOpts),
 *     getCargoDropWorldPos(targetVec, boxIndex),
 *     getAllCargoDropWorldPositions(),
 *     setCargoFill(filledSlotsOrRatio, totalCapacity),
 *     setNightGlow(level),
 *     setHullPaint(hullHex),
 *     getBoundingRadius(),
 *     dispose(),
 *   }
 */
export function createModularShipMesh(shipDesign, options = {}) {
  const group = new THREE.Group();
  group.name = 'ModularShipRoot';

  const visualRoot = new THREE.Group();
  visualRoot.name = 'ModularShipVisual';
  group.add(visualRoot);

  const modulesRoot = new THREE.Group();
  modulesRoot.name = 'ModularShipModules';
  visualRoot.add(modulesRoot);

  // Standardized player seat mount (matches `src/boat.js`: rotates +Z avatar forward onto +X bow)
  const seatMount = new THREE.Group();
  seatMount.name = 'ModularShipSeatMount';
  seatMount.rotation.y = Math.PI / 2;
  visualRoot.add(seatMount);

  const woodTex = options.woodTexture ?? tryCreateWoodTexture();
  const matBundle = createShipMaterials(woodTex, options.hullPaintHex ?? SHIP_PALETTE.hullCoral);
  const { materials } = matBundle;

  let sailPivots = [];
  let rudderPivots = [];
  let oarPivots = [];
  let lanternLights = [];
  let cargoCrateSlots = [];
  let cargoDropLocalAnchors = [];
  let deckCenterLocal = new THREE.Vector3(0, HULL_DECK_Y + 0.35, 0);
  let boundingRadius = 1.2;
  let nightGlowLevel = 0.25;
  let currentCargoRatio = 0;

  function applyCargoVisibility(ratio) {
    currentCargoRatio = clamp(Number(ratio) || 0, 0, 1);
    const totalProps = cargoCrateSlots.length;
    if (totalProps === 0) return;
    const visibleCount = currentCargoRatio <= 0 ? 0 : Math.max(1, Math.round(currentCargoRatio * totalProps));
    for (let i = 0; i < totalProps; i++) {
      cargoCrateSlots[i].visible = i < visibleCount;
    }
  }

  function rebuild(nextDesign) {
    // Clean old geometry cleanly without leaking
    disposeSubtreeGeometries(modulesRoot);
    while (modulesRoot.children.length > 0) {
      modulesRoot.remove(modulesRoot.children[0]);
    }

    sailPivots = [];
    rudderPivots = [];
    oarPivots = [];
    lanternLights = [];
    cargoCrateSlots = [];
    cargoDropLocalAnchors = [];

    const design = normalizeShipDesign(nextDesign);
    const baseMap = new Map();
    let minGx = Infinity;
    let maxGx = -Infinity;
    let minGz = Infinity;
    let maxGz = -Infinity;

    for (const mod of design.modules) {
      if (mod.gx < minGx) minGx = mod.gx;
      if (mod.gx > maxGx) maxGx = mod.gx;
      if (mod.gz < minGz) minGz = mod.gz;
      if (mod.gz > maxGz) maxGz = mod.gz;
      if (mod.layer === 0) {
        baseMap.set(cellKey(mod.gx, mod.gz, 0), mod);
      }
    }

    const hasMods = design.modules.length > 0 && Number.isFinite(minGx);
    const centerGx = hasMods ? (minGx + maxGx) * 0.5 : 0;
    const centerGz = hasMods ? (minGz + maxGz) * 0.5 : 0;

    const spanX = hasMods ? (maxGz - minGz + 1) * SHIP_CELL_SIZE : 1.0;
    const spanZ = hasMods ? (maxGx - minGx + 1) * SHIP_CELL_SIZE : 1.0;
    boundingRadius = Math.max(0.75, Math.hypot(spanX, spanZ) * 0.5);

    let firstSeatPos = null;
    let baseDeckY = HULL_DECK_Y;

    // 1. Build Layer 0 floating base
    for (const mod of design.modules) {
      if (mod.layer !== 0) continue;
      const lx = (mod.gz - centerGz) * SHIP_CELL_SIZE;
      const lz = (mod.gx - centerGx) * SHIP_CELL_SIZE;

      let cellMesh = null;
      if (mod.moduleId === 'raft_plank') {
        cellMesh = buildRaftPlankCell(materials);
        baseDeckY = RAFT_DECK_Y;
      } else if (mod.moduleId === 'wood_hull') {
        cellMesh = buildWoodHullCell(mod.gx, mod.gz, baseMap, materials);
      } else if (mod.moduleId === 'pontoon') {
        cellMesh = buildPontoonCell(mod.gx, mod.gz, baseMap, materials);
      }
      if (cellMesh) {
        cellMesh.position.set(lx, 0, lz);
        modulesRoot.add(cellMesh);
      }
    }

    // 2. Build Layer 1 deck / mast / stern facilities
    for (const mod of design.modules) {
      if (mod.layer !== 1) continue;
      const lx = (mod.gz - centerGz) * SHIP_CELL_SIZE;
      const lz = (mod.gx - centerGx) * SHIP_CELL_SIZE;
      const baseUnder = baseMap.get(cellKey(mod.gx, mod.gz, 0));
      const supportY = baseUnder?.moduleId === 'raft_plank' ? RAFT_DECK_Y : HULL_DECK_Y;

      let deckMesh = null;
      if (mod.moduleId === 'oar_seat') {
        deckMesh = buildOarSeatModule(materials, oarPivots);
        if (!firstSeatPos) {
          firstSeatPos = new THREE.Vector3(lx, supportY + 0.08, lz);
        }
      } else if (mod.moduleId === 'small_sail') {
        deckMesh = buildSmallSailModule(materials, sailPivots);
      } else if (mod.moduleId === 'rudder') {
        deckMesh = buildRudderModule(materials, rudderPivots);
      } else if (mod.moduleId === 'cargo_box') {
        deckMesh = buildCargoBoxModule(materials, cargoCrateSlots);
        cargoDropLocalAnchors.push(new THREE.Vector3(lx, supportY + 0.34, lz));
      } else if (mod.moduleId === 'bow_lantern') {
        deckMesh = buildBowLanternModule(materials, lanternLights);
      }

      if (deckMesh) {
        deckMesh.position.set(lx, supportY, lz);
        modulesRoot.add(deckMesh);
      }
    }

    deckCenterLocal.set(0, baseDeckY + 0.34, 0);
    if (firstSeatPos) {
      seatMount.position.copy(firstSeatPos);
    } else {
      seatMount.position.set(0, baseDeckY + 0.06, 0);
    }

    applyCargoVisibility(currentCargoRatio);
    return rig;
  }

  /**
   * Animates floating draft sink, wave bobbing, heel roll, speed pitch, live Q/R sail trim,
   * rudder pivot, oar sweeps, and bow lantern warmth.
   */
  function applyVisualMotion(
    elapsed = 0,
    speed = 0,
    heelDeg = 0,
    draftRatio = 0.55,
    sailTrimDeg = 0,
    extra = {}
  ) {
    const safeElapsed = Number(elapsed) || 0;
    const safeSpeed = Number(speed) || 0;
    const safeHeel = Number(heelDeg) || 0;
    const safeDraft = clamp(Number.isFinite(draftRatio) ? draftRatio : 0.55, 0.15, 1.2);
    const safeTrim = Number(sailTrimDeg) || 0;
    const tideLevel = Number(extra.tideLevel) || 0;
    const waveIntensity = Number.isFinite(extra.waveIntensity) ? extra.waveIntensity : 1.0;
    const rudderAngleDeg = Number(extra.rudderAngleDeg) || 0;
    const rowPhase = Number(extra.rowPhase) || 0;
    const rowEffort = Number.isFinite(extra.rowEffort) ? clamp(extra.rowEffort, 0, 1) : 0;

    if (Number.isFinite(extra.nightGlow)) {
      nightGlowLevel = clamp(extra.nightGlow, 0, 1);
    }

    // Deeper draft visibly sits lower in the water; gentle wave heave adds cozy life
    const draftSink = -(safeDraft - 0.5) * 0.3;
    const waveBob =
      (Math.sin(safeElapsed * 1.65) * 0.028 + Math.cos(safeElapsed * 1.18) * 0.016) *
      waveIntensity;
    visualRoot.position.y = tideLevel + draftSink + waveBob;

    // Heel roll around X (+heelDeg dips starboard +Z downward) + subtle wave rock
    const heelRad = (safeHeel * Math.PI) / 180;
    visualRoot.rotation.x = heelRad + Math.sin(safeElapsed * 1.32) * 0.022 * waveIntensity;

    // Gentle bow lift / speed pitch around Z
    const speedPitch = clamp(safeSpeed * 0.015, -0.08, 0.12);
    visualRoot.rotation.z = speedPitch + Math.cos(safeElapsed * 1.5) * 0.016 * waveIntensity;

    // Live sail boom rotation matching Q/R `sailTrimDeg` + wind puffing
    const sailYawRad = (-safeTrim * Math.PI) / 180;
    const billowScale = 1.0 + clamp(Math.abs(safeSpeed) * 0.08, 0, 0.35) + Math.sin(safeElapsed * 3.1) * 0.03;
    for (const sp of sailPivots) {
      sp.pivot.rotation.y = sailYawRad;
      sp.sailMesh.scale.x = billowScale;
      sp.stripeMesh.scale.x = billowScale;
      sp.pennantPivot.rotation.y = sailYawRad * 0.5 + Math.sin(safeElapsed * 5.2) * 0.14;
    }

    // Live brass rudder pivot
    const rudderRad = (rudderAngleDeg * Math.PI) / 180;
    for (const rp of rudderPivots) {
      rp.rotation.y = rudderRad;
    }

    // Live rowing oar sweeps
    for (const op of oarPivots) {
      if (rowEffort > 0.05) {
        const sweep = Math.sin(rowPhase) * 0.52 * rowEffort;
        const dip = -0.22 + Math.cos(rowPhase) * 0.16 * rowEffort;
        op.pivot.rotation.y = op.side < 0 ? -0.18 + sweep : 0.18 - sweep;
        op.pivot.rotation.x = op.side < 0 ? -dip : dip;
      } else {
        op.pivot.rotation.y = op.side < 0 ? -0.68 : 0.68;
        op.pivot.rotation.x = op.side < 0 ? 0.05 : -0.05;
      }
    }

    // Warm bow lantern pulse
    const glowIntensity =
      0.8 +
      nightGlowLevel * 2.2 +
      Math.sin(safeElapsed * 4.4) * 0.08 +
      Math.cos(safeElapsed * 6.9) * 0.05;
    for (const l of lanternLights) {
      l.intensity = glowIntensity;
    }
    materials.lanternGlass.emissiveIntensity = 1.0 + nightGlowLevel * 2.0;
  }

  /**
   * Returns the world-space 3D coordinate right above the moored ship's cargo box hold
   * so dock wood chutes (`itemTransport`) can visually drop cargo straight into the ship!
   */
  function getCargoDropWorldPos(targetVec = new THREE.Vector3(), boxIndex = 0) {
    group.updateMatrixWorld(true);
    const localAnchor =
      cargoDropLocalAnchors.length > 0
        ? cargoDropLocalAnchors[((boxIndex % cargoDropLocalAnchors.length) + cargoDropLocalAnchors.length) % cargoDropLocalAnchors.length]
        : deckCenterLocal;
    targetVec.copy(localAnchor);
    visualRoot.localToWorld(targetVec);
    return targetVec;
  }

  function getAllCargoDropWorldPositions() {
    group.updateMatrixWorld(true);
    if (cargoDropLocalAnchors.length === 0) {
      return [getCargoDropWorldPos(new THREE.Vector3(), 0)];
    }
    return cargoDropLocalAnchors.map((anchor) => {
      const out = anchor.clone();
      visualRoot.localToWorld(out);
      return out;
    });
  }

  /**
   * Returns `{ wx, wy, wz, radius }` directly compatible with
   * `itemTransport.registerDockCargoReceiver({ id, wx, wy, wz, radius, onDeposit })`.
   */
  function getDockCargoAnchor(boxIndex = 0) {
    const pos = getCargoDropWorldPos(new THREE.Vector3(), boxIndex);
    return {
      wx: pos.x,
      wy: pos.y,
      wz: pos.z,
      radius: Math.max(1.8, boundingRadius + 0.5),
    };
  }

  /**
   * Updates visible stacked cargo crates inside all cargo boxes.
   * Accepts either `(ratio)` in `[0, 1]` or `(usedSlots, totalCapacity)`.
   */
  function setCargoFill(usedOrRatio = 0, totalCapacity = null) {
    const ratio =
      Number.isFinite(totalCapacity) && totalCapacity > 0
        ? usedOrRatio / totalCapacity
        : usedOrRatio;
    applyCargoVisibility(ratio);
  }

  function setNightGlow(level = 0.25) {
    nightGlowLevel = clamp(Number(level) || 0, 0, 1);
  }

  function setHullPaint(hullHex = SHIP_PALETTE.hullCoral, trimHex = SHIP_PALETTE.hullCream) {
    materials.hullCoral.color.setHex(hullHex);
    materials.hullCream.color.setHex(trimHex);
  }

  function dispose() {
    disposeSubtreeGeometries(modulesRoot);
    matBundle.dispose();
  }

  const rig = {
    group,
    root: group,
    visualRoot,
    seatMount,
    get sailPivots() {
      return sailPivots;
    },
    get rudderPivots() {
      return rudderPivots;
    },
    get lanternLights() {
      return lanternLights;
    },
    get cargoCrateSlots() {
      return cargoCrateSlots;
    },
    rebuild,
    applyVisualMotion,
    getCargoDropWorldPos,
    getAllCargoDropWorldPositions,
    getDockCargoAnchor,
    setCargoFill,
    setNightGlow,
    setHullPaint,
    getBoundingRadius: () => boundingRadius,
    dispose,
  };

  rebuild(shipDesign);
  return rig;
}

export const buildModularShipGroup = createModularShipMesh;
