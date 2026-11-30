import * as THREE from 'three';

const SLOT_COLORS = [0xd77c52, 0xf2cc73, 0x57aa9b, 0xb895ca];
const CHARTER_COLORS = { neutral: 0xf3dfb1, open_trade: 0x66bfdb, guild_industry: 0xc65c49, civic_livelihood: 0x82bb73 };
const OFFSHORE_BERTHS = [
  [[142, 0, 66], [112, 0, 32], [91, 0, 1], [76, 0, -25], [70.5, 0, -40]],
  [[148, 0, 68], [123, 0, 33], [97, 0, 6], [80, 0, -19], [76, 0, -34]],
];

export function getFleetPlacement(ship, day, minute) {
  if (!ship?.unlocked) return null;
  if (ship.status !== 'sailing' || !ship.voyage) return ship.portId === 'stillwater' ? { berth: true } : null;
  const { fromPort, toPort, travelDays, arrivalDay } = ship.voyage;
  const start = arrivalDay - travelDays + 0.75;
  const end = arrivalDay + 7 / 24;
  const progress = THREE.MathUtils.clamp((day + minute / 1440 - start) / Math.max(end - start, 0.5), 0, 1);
  if (fromPort === 'stillwater') return { position: 1 - progress, backwards: true };
  if (toPort === 'stillwater') return { position: progress, backwards: false };
  return { position: 0.04 + progress * 0.21, backwards: false };
}

export function createHarborFleet(group, berths = []) {
  const entries = [];
  const colliders = Array.from({ length: 8 }, () => ({ x: 1000, z: 1000, radius: 0 }));
  const point = new THREE.Vector3();
  const tangent = new THREE.Vector3();
  let clock = { ships: [], charter: 'neutral', day: 1, minute: 420 };

  function attach(model) {
    if (!berths.length) return false;
    for (const entry of entries) {
      entry.flag.geometry.dispose();
      for (const material of entry.flagMaterial) material.dispose();
    }
    entries.length = 0;
    group.clear();
    for (let slot = 0; slot < 4; slot++) {
      const points = berths[slot]?.approachWaypoints || OFFSHORE_BERTHS[slot - 2];
      if (!points?.length) continue;
      const curve = new THREE.CatmullRomCurve3(points.map(([x, y, z], i) =>
        new THREE.Vector3(x + (slot === 1 && i < points.length - 1 ? 3.4 : 0), y, z)));
      const root = new THREE.Group();
      root.name = `Schooner_Slot_${slot + 1}`;
      root.visible = false;
      const hull = model.clone(true);
      let sails;
      hull.traverse((child) => { if (child.isMesh && /ship_sails/i.test(child.name)) sails = child; });

      const pennant = new THREE.BufferGeometry();
      pennant.setAttribute('position', new THREE.Float32BufferAttribute([
        0, 0, 0, -0.72, -0.19, 0, 0, -0.38, 0,
        0, 0, 0, -0.23, -0.061, 0, -0.23, -0.319, 0, 0, 0, 0, -0.23, -0.319, 0, 0, -0.38, 0,
      ], 3));
      pennant.addGroup(0, 3, 0);
      pennant.addGroup(3, 6, 1);
      const flagMaterial = [new THREE.MeshBasicMaterial({ color: 0xf3dfb1, side: THREE.DoubleSide }),
        new THREE.MeshBasicMaterial({ color: SLOT_COLORS[slot], side: THREE.DoubleSide })];
      const flag = new THREE.Mesh(pennant, flagMaterial);
      flag.position.set(0.96, 4, 0);
      root.add(hull, flag);
      group.add(root);
      entries.push({ root, sails, flag, curve, slot, mode: null, flagMaterial });
    }
    sync(clock.ships, clock.charter, clock.day, clock.minute);
    return true;
  }

  function sync(ships = [], charter = 'neutral', day = 1, minute = 420) {
    clock = { ships, charter, day, minute };
    for (const entry of entries) {
      entry.mode = getFleetPlacement(ships.find((s) => s.slot === entry.slot + 1), day, minute);
      entry.flagMaterial[0].color.setHex(CHARTER_COLORS[charter] ?? CHARTER_COLORS.neutral);
      if (!entry.mode) {
        entry.root.visible = false;
        colliders[entry.slot * 2].radius = colliders[entry.slot * 2 + 1].radius = 0;
      }
    }
  }

  function update(dt, elapsed) {
    for (const entry of entries) {
      const { root, mode, slot, curve } = entry;
      if (!mode) continue;
      const u = mode.berth ? 1 : mode.position;
      curve.getPoint(u, point);
      curve.getTangent(u, tangent);
      if (mode.backwards) tangent.negate();
      const yaw = Math.atan2(-tangent.z, tangent.x);
      const f = root.visible ? Math.min(1, dt * 1.8) : 1;
      root.position.x += (point.x - root.position.x) * f;
      root.position.z += (point.z - root.position.z) * f;
      root.position.y = 0.045 + Math.sin(elapsed * 1.35 + slot) * 0.055;
      root.rotation.y += Math.atan2(Math.sin(yaw - root.rotation.y), Math.cos(yaw - root.rotation.y)) * f;
      root.rotation.x = Math.sin(elapsed * 1.15 + slot) * 0.036;
      root.rotation.z = Math.cos(elapsed * 0.95 + slot) * 0.022;
      const sailOpen = mode.berth ? 0.36 : 0.97;
      if (entry.sails) entry.sails.scale.y = THREE.MathUtils.lerp(entry.sails.scale.y, sailOpen, f);
      entry.flag.rotation.y = Math.sin(elapsed * 2.4 + slot) * 0.3;
      root.visible = true;
      for (let hull = 0; hull < 2; hull++) {
        const collider = colliders[slot * 2 + hull];
        const side = hull === 0 ? -1.55 : 1.55;
        collider.x = root.position.x + Math.cos(root.rotation.y) * side;
        collider.z = root.position.z - Math.sin(root.rotation.y) * side;
        collider.radius = 1.65;
      }
    }
  }
  return { attach, sync, update, colliders };
}
