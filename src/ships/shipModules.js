/**
 * YOIsland (YourOwnIsland) v4.0-alpha — M3 Modular Ship Module Catalog & Presets
 * Calibrated 1:1 to `docs/GDD_V4_TIDECRAFT.md` Section 8.2 (8 M3 Ship Modules).
 *
 * Coordinate convention (0.5m grid):
 *   - gx ∈ [0, width - 1]  : Port (-Z) -> Starboard (+Z)
 *   - gz ∈ [0, length - 1] : Stern (-X) -> Bow (+X)
 *   - layer 0              : Floating base layer (raft_plank, wood_hull, pontoon)
 *   - layer 1              : Deck / mast / stern facilities
 */

export const SHIP_CELL_SIZE = 0.5;

export const SHIPYARD_TIERS = Object.freeze({
  1: Object.freeze({
    tier: 1,
    id: 'wood_shipyard',
    nameZh: '木制造船台',
    nameEn: 'Wood Shipyard',
    width: 4,
    length: 8,
    cellSize: SHIP_CELL_SIZE,
  }),
  2: Object.freeze({
    tier: 2,
    id: 'copper_shipyard',
    nameZh: '铜钉造船台',
    nameEn: 'Copper Shipyard',
    width: 6,
    length: 12,
    cellSize: SHIP_CELL_SIZE,
  }),
  3: Object.freeze({
    tier: 3,
    id: 'drydock',
    nameZh: '大型船坞',
    nameEn: 'Drydock',
    width: 8,
    length: 20,
    cellSize: SHIP_CELL_SIZE,
  }),
});

/**
 * Cozy Ghibli hand-painted wooden maritime palette aligned with `src/boat.js`.
 */
export const SHIP_PALETTE = Object.freeze({
  raftLog: 0xb7844c,
  raftLashing: 0xd9c28e,
  hullCoral: 0xc84b34,
  hullCream: 0xf1e5ce,
  deckHoney: 0xdfb170,
  deckWalnut: 0x9c6832,
  pontoonWood: 0xc98a4a,
  pontoonBand: 0x5c4738,
  pontoonStripe: 0xf2e6cf,
  sailCloth: 0xf8efda,
  sailStripe: 0xc84b34,
  mastWood: 0x8d5b2e,
  brass: 0xb88b42,
  bronzeDark: 0x3f3328,
  cargoCrate: 0xc78f4f,
  cargoTrim: 0x7a4e26,
  lanternGlass: 0xffe482,
  lanternEmissive: 0xffb938,
});

/**
 * Friendly display names for ship crafting materials (aligned 1:1 with `src/sandbox/partRegistry.js`
 * & `src/save/migrateV9toV10.js` inventory IDs).
 */
export const SHIP_MATERIAL_LABELS = Object.freeze({
  wood_log: { nameZh: '原木', icon: '🪵' },
  wood_plank: { nameZh: '木板', icon: '🪚' },
  resin: { nameZh: '松脂', icon: '🍯' },
  wood_barrel: { nameZh: '木桶', icon: '🛢️' },
  hemp_rope: { nameZh: '麻绳', icon: '🪢' },
  wood_pole: { nameZh: '木杆', icon: '🎋' },
  flax_cloth: { nameZh: '麻布', icon: '🧵' },
  glow_float: { nameZh: '发光浮球', icon: '🏮' },
});

/**
 * Complete M3 catalog of all 8 free-assembly ship modules (GDD Section 8.2).
 */
export const SHIP_MODULES = Object.freeze([
  Object.freeze({
    id: 'raft_plank',
    nameZh: '木筏板',
    nameEn: 'Raft Plank',
    icon: '🪵',
    layer: 0,
    placementRule: 'base',
    mass: 2,
    buoyancy: 4,
    thrust: 0,
    sailArea: 0,
    turnPower: 0,
    cargoSlots: 0,
    lightRadius: 0,
    supportsDeck: false,
    allowedDeckModules: Object.freeze(['oar_seat', 'rudder']),
    materials: Object.freeze({ wood_log: 2 }),
    unlockStage: 'S1',
    colorHex: '#b7844c',
    accentHex: '#d9c28e',
    descZh: '最轻便实惠的绑扎原木底层，可放船桨座与船尾舵。',
  }),
  Object.freeze({
    id: 'wood_hull',
    nameZh: '木船体格',
    nameEn: 'Wood Hull',
    icon: '🚤',
    layer: 0,
    placementRule: 'base',
    mass: 3,
    buoyancy: 6,
    thrust: 0,
    sailArea: 0,
    turnPower: 0,
    cargoSlots: 0,
    lightRadius: 0,
    supportsDeck: true,
    allowedDeckModules: Object.freeze(['oar_seat', 'small_sail', 'rudder', 'cargo_box', 'bow_lantern']),
    materials: Object.freeze({ wood_plank: 3, resin: 1 }),
    unlockStage: 'S3',
    colorHex: '#c84b34',
    accentHex: '#dfb170',
    descZh: '涂刷珊瑚红与蜂蜜木甲板的标准船体格，可承托全部甲板设施与风帆。',
  }),
  Object.freeze({
    id: 'pontoon',
    nameZh: '浮筒',
    nameEn: 'Pontoon',
    icon: '🛟',
    layer: 0,
    placementRule: 'base',
    mass: 1,
    buoyancy: 8,
    thrust: 0,
    sailArea: 0,
    turnPower: 0,
    cargoSlots: 0,
    lightRadius: 0,
    supportsDeck: false,
    allowedDeckModules: Object.freeze([]),
    materials: Object.freeze({ wood_barrel: 1, hemp_rope: 1 }),
    unlockStage: 'S3',
    colorHex: '#d49a58',
    accentHex: '#f2e6cf',
    descZh: '轻质量高浮力的侧舷浮筒，不可摆放任何甲板设施。',
  }),
  Object.freeze({
    id: 'oar_seat',
    nameZh: '船桨座',
    nameEn: 'Oar Seat',
    icon: '🚣',
    layer: 1,
    placementRule: 'deck',
    mass: 1,
    buoyancy: 0,
    thrust: 2,
    sailArea: 0,
    turnPower: 0,
    cargoSlots: 0,
    lightRadius: 0,
    allowedBases: Object.freeze(['wood_hull', 'raft_plank']),
    materials: Object.freeze({ wood_plank: 2 }),
    unlockStage: 'S1',
    colorHex: '#dfb170',
    accentHex: '#9c6832',
    descZh: '亲手划桨推进（推力 2），可安放在木船体格或木筏板上。',
  }),
  Object.freeze({
    id: 'small_sail',
    nameZh: '小帆桅杆',
    nameEn: 'Small Sail Mast',
    icon: '⛵',
    layer: 1,
    placementRule: 'mast',
    mass: 2,
    buoyancy: 0,
    thrust: 0,
    sailArea: 2,
    turnPower: 0,
    cargoSlots: 0,
    lightRadius: 0,
    allowedBases: Object.freeze(['wood_hull']),
    materials: Object.freeze({ wood_pole: 2, flax_cloth: 4 }),
    unlockStage: 'S3',
    colorHex: '#f8efda',
    accentHex: '#c84b34',
    descZh: '提供帆面积 2，可用 Q/R 调节帆角借风加速，必须落在木船体格上。',
  }),
  Object.freeze({
    id: 'rudder',
    nameZh: '舵',
    nameEn: 'Rudder',
    icon: '🧭',
    layer: 1,
    placementRule: 'stern',
    mass: 1,
    buoyancy: 0,
    thrust: 0,
    sailArea: 0,
    turnPower: 3,
    cargoSlots: 0,
    lightRadius: 0,
    allowedBases: Object.freeze(['wood_hull', 'raft_plank']),
    materials: Object.freeze({ wood_plank: 3 }),
    unlockStage: 'S3',
    colorHex: '#b88b42',
    accentHex: '#7a4e26',
    descZh: '提供转向力 3，必须吸附于船尾边缘。',
  }),
  Object.freeze({
    id: 'cargo_box',
    nameZh: '货箱',
    nameEn: 'Cargo Box',
    icon: '📦',
    layer: 1,
    placementRule: 'deck',
    mass: 2,
    buoyancy: 0,
    thrust: 0,
    sailArea: 0,
    turnPower: 0,
    cargoSlots: 12,
    lightRadius: 0,
    allowedBases: Object.freeze(['wood_hull']),
    materials: Object.freeze({ wood_plank: 6 }),
    unlockStage: 'S3',
    colorHex: '#c78f4f',
    accentHex: '#7a4e26',
    descZh: '提供 12 格海运货舱容量，停泊码头时可由木滑槽直装入箱。',
  }),
  Object.freeze({
    id: 'bow_lantern',
    nameZh: '船头灯',
    nameEn: 'Bow Lantern',
    icon: '🏮',
    layer: 1,
    placementRule: 'deck',
    mass: 1,
    buoyancy: 0,
    thrust: 0,
    sailArea: 0,
    turnPower: 0,
    cargoSlots: 0,
    lightRadius: 8,
    allowedBases: Object.freeze(['wood_hull']),
    materials: Object.freeze({ glow_float: 1 }),
    unlockStage: 'S4',
    colorHex: '#ffe482',
    accentHex: '#ffb938',
    descZh: '暖光黄铜船灯，拓展夜航视野并在航行时微微吸引海鱼。',
  }),
]);

export const SHIP_MODULES_BY_ID = Object.freeze(
  Object.fromEntries(SHIP_MODULES.map((m) => [m.id, m]))
);

export const BASE_MODULE_IDS = Object.freeze(
  SHIP_MODULES.filter((m) => m.layer === 0).map((m) => m.id)
);

export const DECK_MODULE_IDS = Object.freeze(
  SHIP_MODULES.filter((m) => m.layer === 1).map((m) => m.id)
);

export function getShipModule(moduleId) {
  return SHIP_MODULES_BY_ID[moduleId] || null;
}

export function getShipyardTierSpec(tier = 1) {
  const t = Number(tier);
  return SHIPYARD_TIERS[t] || SHIPYARD_TIERS[1];
}

/**
 * Helper to build clean frozen preset module lists.
 */
function rectModules(gx0, gx1, gz0, gz1, layer, moduleId) {
  const out = [];
  for (let gz = gz0; gz <= gz1; gz++) {
    for (let gx = gx0; gx <= gx1; gx++) {
      out.push({ gx, gz, layer, moduleId });
    }
  }
  return out;
}

/**
 * Starter Raft Preset (S1 · Lv1 Wood Shipyard 4×8):
 * 3×3 lashed driftwood raft (1.5m × 1.5m) with centered oar seat.
 * Mass = 19, Buoyancy = 36, Draft = 0.528 (balanced starter raft).
 */
export const STARTER_RAFT_BLUEPRINT = Object.freeze({
  version: 1,
  id: 'starter_raft',
  name: '静水初航木筏',
  tier: 1,
  modules: Object.freeze([
    ...rectModules(0, 2, 2, 4, 0, 'raft_plank'),
    { gx: 1, gz: 3, layer: 1, moduleId: 'oar_seat' },
  ]),
});

/**
 * Sample Scout Boat Preset (轻快探险艇 · fits Lv1 4×8 shipyard!):
 * Sleek narrow 3×8 (1.5m × 4.0m) center wood_hull spine with twin side pontoons,
 * 2 small sails, 1 stern rudder, 1 oar seat, 1 cargo box (12 slots), and bow lantern.
 * Mass = 37, Buoyancy = 80, Draft = 0.463, L/W = 2.67 — fast, agile, nimble through reefs!
 */
export const SCOUT_BOAT_BLUEPRINT = Object.freeze({
  version: 1,
  id: 'scout_boat',
  name: '轻快探险艇',
  tier: 1,
  modules: Object.freeze([
    // Center wood hull spine (gx = 1, gz = 0..7)
    ...rectModules(1, 1, 0, 7, 0, 'wood_hull'),
    // Symmetric side buoyancy pontoons (port gx = 0, starboard gx = 2, gz = 3..4)
    { gx: 0, gz: 3, layer: 0, moduleId: 'pontoon' },
    { gx: 0, gz: 4, layer: 0, moduleId: 'pontoon' },
    { gx: 2, gz: 3, layer: 0, moduleId: 'pontoon' },
    { gx: 2, gz: 4, layer: 0, moduleId: 'pontoon' },
    // Deck facilities along centerline (perfect lateral balance)
    { gx: 1, gz: 0, layer: 1, moduleId: 'rudder' },
    { gx: 1, gz: 1, layer: 1, moduleId: 'oar_seat' },
    { gx: 1, gz: 2, layer: 1, moduleId: 'cargo_box' },
    { gx: 1, gz: 3, layer: 1, moduleId: 'small_sail' },
    { gx: 1, gz: 5, layer: 1, moduleId: 'small_sail' },
    { gx: 1, gz: 7, layer: 1, moduleId: 'bow_lantern' },
  ]),
});

/**
 * Sample Heavy Cargo Ship Preset (重型贸易货轮 · Lv2 Copper Shipyard 6×12):
 * Broad 5×10 (2.5m × 5.0m) full timber freighter with tapered bow, 6 cargo boxes (72 slots),
 * 2 small sails, 1 stern rudder, 1 oar seat, and bow lantern.
 * Empty Mass = 163, Buoyancy = 288, Draft = 0.566 — huge cargo headroom, deliberate heavy handling!
 */
export const CARGO_SHIP_BLUEPRINT = Object.freeze({
  version: 1,
  id: 'cargo_ship',
  name: '重型贸易货轮',
  tier: 2,
  modules: Object.freeze([
    // Broad 5×9 hull body (gx = 0..4, gz = 0..8)
    ...rectModules(0, 4, 0, 8, 0, 'wood_hull'),
    // Gently tapered bow (gx = 1..3, gz = 9)
    ...rectModules(1, 3, 9, 9, 0, 'wood_hull'),
    // Deck facilities (symmetric about gx = 2)
    { gx: 2, gz: 0, layer: 1, moduleId: 'rudder' },
    { gx: 2, gz: 1, layer: 1, moduleId: 'oar_seat' },
    { gx: 2, gz: 4, layer: 1, moduleId: 'small_sail' },
    { gx: 2, gz: 7, layer: 1, moduleId: 'small_sail' },
    { gx: 2, gz: 9, layer: 1, moduleId: 'bow_lantern' },
    // 6 symmetrically placed cargo boxes = 72 cargo slots
    { gx: 1, gz: 2, layer: 1, moduleId: 'cargo_box' },
    { gx: 3, gz: 2, layer: 1, moduleId: 'cargo_box' },
    { gx: 1, gz: 5, layer: 1, moduleId: 'cargo_box' },
    { gx: 3, gz: 5, layer: 1, moduleId: 'cargo_box' },
    { gx: 1, gz: 6, layer: 1, moduleId: 'cargo_box' },
    { gx: 3, gz: 6, layer: 1, moduleId: 'cargo_box' },
  ]),
});

export const SHIP_PRESETS = Object.freeze({
  starter_raft: STARTER_RAFT_BLUEPRINT,
  scout_boat: SCOUT_BOAT_BLUEPRINT,
  cargo_ship: CARGO_SHIP_BLUEPRINT,
});
