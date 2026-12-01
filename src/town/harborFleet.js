import * as THREE from 'three';
import { SHIP_CRESTS_BY_ID } from '../economy/config/expansionConfig.js';

const SLOT_COLORS = [0xd77c52, 0xf2cc73, 0x57aa9b, 0xb895ca];
const CHARTER_COLORS = { neutral: 0xf3dfb1, open_trade: 0x66bfdb, guild_industry: 0xc65c49, civic_livelihood: 0x82bb73 };
const OFFSHORE_BERTHS = [
  [[142, 0, 66], [112, 0, 32], [91, 0, 1], [76, 0, -25], [70.5, 0, -40]],
  [[148, 0, 68], [123, 0, 33], [97, 0, 6], [80, 0, -19], [76, 0, -34]],
];

const crestTextureCache = new Map();

function getSailCrestTexture(crestId) {
  if (typeof document === 'undefined') return null;
  const key = crestId && SHIP_CRESTS_BY_ID[crestId] ? crestId : 'crest_stillwater_wave';
  if (crestTextureCache.has(key)) return crestTextureCache.get(key);

  const spec = SHIP_CRESTS_BY_ID[key] || { id: key, primary: '#2e8b80', accent: '#f6d888' };
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  // Warm parchment pennant backdrop + painted gouache medallion
  ctx.clearRect(0, 0, 256, 256);
  ctx.beginPath();
  ctx.arc(128, 128, 114, 0, Math.PI * 2);
  ctx.fillStyle = '#fdf4df';
  ctx.fill();
  ctx.lineWidth = 10;
  ctx.strokeStyle = '#6c411d';
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(128, 128, 96, 0, Math.PI * 2);
  ctx.fillStyle = spec.primary;
  ctx.fill();

  ctx.beginPath();
  ctx.arc(128, 128, 82, 0, Math.PI * 2);
  ctx.setLineDash([10, 8]);
  ctx.lineWidth = 4;
  ctx.strokeStyle = 'rgba(255, 250, 236, 0.55)';
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.strokeStyle = spec.accent;
  ctx.fillStyle = spec.accent;
  ctx.lineWidth = 14;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (key === 'crest_sakura_petal') {
    for (const [cx, cy] of [[128, 94], [96, 128], [160, 128], [128, 158]]) {
      ctx.beginPath();
      ctx.arc(cx, cy, 24, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#f7c85c';
    ctx.beginPath();
    ctx.arc(128, 128, 16, 0, Math.PI * 2);
    ctx.fill();
  } else if (key === 'crest_coral_sun') {
    ctx.beginPath();
    ctx.arc(128, 128, 36, 0, Math.PI * 2);
    ctx.fill();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(128 + Math.cos(a) * 48, 128 + Math.sin(a) * 48);
      ctx.lineTo(128 + Math.cos(a) * 68, 128 + Math.sin(a) * 68);
      ctx.stroke();
    }
  } else if (key === 'crest_whitecliff_anchor') {
    ctx.beginPath();
    ctx.moveTo(128, 76);
    ctx.lineTo(128, 178);
    ctx.moveTo(92, 106);
    ctx.lineTo(164, 106);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(128, 146, 40, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();
  } else if (key === 'crest_royal_star') {
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? 64 : 28;
      const a = -Math.PI * 0.5 + (i * Math.PI) / 5;
      const x = 128 + Math.cos(a) * r;
      const y = 128 + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();
  } else if (key === 'crest_aurora_whale') {
    ctx.beginPath();
    ctx.ellipse(116, 134, 48, 28, -0.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(160, 126);
    ctx.lineTo(192, 102);
    ctx.moveTo(160, 126);
    ctx.lineTo(192, 148);
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.moveTo(64, 124);
    ctx.bezierCurveTo(90, 90, 120, 90, 144, 124);
    ctx.bezierCurveTo(164, 150, 180, 146, 196, 118);
    ctx.stroke();
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(78, 156);
    ctx.bezierCurveTo(106, 130, 138, 130, 168, 156);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  crestTextureCache.set(key, tex);
  return tex;
}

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

export function createHarborFleet(group, berths = [], warmLights = null) {
  const entries = [];
  const colliders = Array.from({ length: 8 }, () => ({ x: 1000, z: 1000, radius: 0 }));
  const point = new THREE.Vector3();
  const tangent = new THREE.Vector3();
  let clock = { ships: [], charter: 'neutral', day: 1, minute: 420, merchantFleetExt: null };

  function attach(model) {
    if (!berths.length) return false;
    for (const entry of entries) {
      entry.flag.geometry.dispose();
      for (const material of entry.flagMaterial) material.dispose();
      entry.crestBanner?.geometry?.dispose();
      entry.crestBanner?.material?.dispose();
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

      // Warm golden nautical masthead lantern for Starry Night harbor reflection!
      const lantern = new THREE.PointLight(0xffcb66, 1.35, 13, 1.5);
      lantern.position.set(-1.6, 2.25, 0);
      lantern.visible = false;
      root.add(lantern);
      if (Array.isArray(warmLights)) {
        warmLights.push({ light: lantern, base: 1.35, essential: false });
      }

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

      // Double-sided painted watercolor sail crest medallion suspended cleanly on main mast below charter pennant!
      const crestGeo = new THREE.CircleGeometry(0.54, 24);
      const crestMat = new THREE.MeshBasicMaterial({
        map: getSailCrestTexture('crest_stillwater_wave'),
        transparent: true,
        alphaTest: 0.12,
        side: THREE.DoubleSide,
      });
      const crestBanner = new THREE.Mesh(crestGeo, crestMat);
      crestBanner.position.set(0.96, 3.22, 0);
      crestBanner.rotation.y = Math.PI * 0.32;
      crestBanner.name = `Schooner_Crest_${slot + 1}`;

      root.add(hull, flag, crestBanner);
      group.add(root);
      entries.push({ root, sails, flag, crestBanner, crestId: 'crest_stillwater_wave', lantern, curve, slot, mode: null, flagMaterial });
    }
    sync(clock.ships, clock.charter, clock.day, clock.minute, clock.merchantFleetExt);
    return true;
  }

  function sync(ships = [], charter = 'neutral', day = 1, minute = 420, merchantFleetExt = null) {
    clock = { ships, charter, day, minute, merchantFleetExt };
    const anyUnlocked = ships.some((s) => s?.unlocked);
    for (const entry of entries) {
      let mode = getFleetPlacement(ships.find((s) => s.slot === entry.slot + 1), day, minute);
      // Days 1-4 before player unlocks Ship 1: show a live visiting archipelago merchant schooner on Berth 01
      // so East Deepwater Harbor & 4K Photo Mode are never an empty bay!
      if (!anyUnlocked && entry.slot === 0) {
        mode = { visiting: true };
      }
      entry.mode = mode;
      entry.flagMaterial[0].color.setHex(CHARTER_COLORS[charter] ?? CHARTER_COLORS.neutral);

      const nextCrestId = merchantFleetExt?.[String(entry.slot + 1)]?.mods?.crestId || 'crest_stillwater_wave';
      if (entry.crestBanner && entry.crestId !== nextCrestId) {
        entry.crestId = nextCrestId;
        const tex = getSailCrestTexture(nextCrestId);
        if (tex) {
          entry.crestBanner.material.map = tex;
          entry.crestBanner.material.needsUpdate = true;
        }
      }
      if (!entry.mode) {
        entry.root.visible = false;
        if (entry.lantern) entry.lantern.visible = false;
        colliders[entry.slot * 2].radius = colliders[entry.slot * 2 + 1].radius = 0;
      }
    }
  }

  function update(dt, elapsed) {
    for (const entry of entries) {
      const { root, mode, slot, curve } = entry;
      if (!mode) continue;
      let u = mode.berth ? 1 : mode.position;
      let backwards = Boolean(mode.backwards);
      let sailOpen = mode.berth ? 0.36 : 0.97;
      if (mode.visiting) {
        // Gentle 96s visiting harbor cycle: approach -> dock loading -> depart
        const cyc = (elapsed + 28) % 96;
        if (cyc < 36) {
          const p = cyc / 36;
          u = 1 - Math.pow(1 - p, 1.35);
          backwards = false;
          sailOpen = p > 0.85 ? 1 - ((p - 0.85) / 0.15) * 0.62 : 1;
        } else if (cyc < 56) {
          u = 1;
          backwards = false;
          sailOpen = 0.36;
        } else if (cyc < 92) {
          const p = (cyc - 56) / 36;
          u = 1 - Math.pow(p, 1.35);
          backwards = true;
          sailOpen = p < 0.14 ? 0.36 + (p / 0.14) * 0.64 : 1;
        } else {
          u = 0.01;
          backwards = false;
          sailOpen = 0.95;
        }
      }
      u = Math.max(0.001, Math.min(0.999, u));
      curve.getPoint(u, point);
      curve.getTangent(u, tangent);
      if (backwards) tangent.negate();
      const yaw = Math.atan2(-tangent.z, tangent.x);
      const f = root.visible ? Math.min(1, dt * 1.8) : 1;
      root.position.x += (point.x - root.position.x) * f;
      root.position.z += (point.z - root.position.z) * f;
      root.position.y = 0.045 + Math.sin(elapsed * 1.35 + slot) * 0.055;
      root.rotation.y += Math.atan2(Math.sin(yaw - root.rotation.y), Math.cos(yaw - root.rotation.y)) * f;
      root.rotation.x = Math.sin(elapsed * 1.15 + slot) * 0.036;
      root.rotation.z = Math.cos(elapsed * 0.95 + slot) * 0.022;
      if (entry.sails) entry.sails.scale.y = THREE.MathUtils.lerp(entry.sails.scale.y, sailOpen, f);
      entry.flag.rotation.y = Math.sin(elapsed * 2.4 + slot) * 0.3;
      if (entry.crestBanner) {
        entry.crestBanner.rotation.y = Math.PI * 0.32 + Math.sin(elapsed * 1.9 + slot * 1.3) * 0.16;
      }
      root.visible = true;
      if (entry.lantern) entry.lantern.visible = true;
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
