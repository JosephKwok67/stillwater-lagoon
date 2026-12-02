import * as THREE from 'three';

/**
 * v3.1 Standalone Animation QA Studio — Metric Environment Fixtures.
 * Provides accurate local contact frames (flat 10cm grid, 12° stone ramp, pitching wave boat deck,
 * and Exchange Market doorway/counter) with deterministic `dispose()`.
 */

export const FIXTURE_LIST = [
  { id: 'flat_metric', label: '米制平地（10cm 网格）' },
  { id: 'exchange_counter', label: '交易所门口与算盘柜台' },
  { id: 'boat_deck_waves', label: '随浪晃动木船甲板' },
  { id: 'slope_12deg', label: '12° 石板斜坡' },
];

function createMetricGridTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#EAE2CF';
  ctx.fillRect(0, 0, 512, 512);
  // 10cm subgrid (10 cells per 1m tile)
  ctx.strokeStyle = 'rgba(92, 74, 52, 0.22)';
  ctx.lineWidth = 1;
  for (let i = 0; i <= 10; i++) {
    const p = Math.round((i / 10) * 512);
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, 512);
    ctx.moveTo(0, p);
    ctx.lineTo(512, p);
    ctx.stroke();
  }
  // 1m bold border
  ctx.strokeStyle = 'rgba(47, 138, 128, 0.65)';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, 508, 508);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 8);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createEnvironmentFixture(fixtureId) {
  const root = new THREE.Group();
  root.name = `fixture_${fixtureId}`;
  const actorMount = new THREE.Group();
  actorMount.name = 'fixture_actor_mount';
  root.add(actorMount);

  const disposables = [];
  const track = (obj) => {
    disposables.push(obj);
    return obj;
  };

  const gridTex = track(createMetricGridTexture());
  let updateFn = () => {};
  let surfaceY = 0;

  if (fixtureId === 'slope_12deg') {
    const slopeRad = THREE.MathUtils.degToRad(12);
    const rampGeo = track(new THREE.BoxGeometry(5.5, 0.24, 6.0));
    const rampMat = track(new THREE.MeshStandardMaterial({ map: gridTex, roughness: 0.88 }));
    const ramp = new THREE.Mesh(rampGeo, rampMat);
    ramp.rotation.x = -slopeRad;
    ramp.position.set(0, -0.12, 0);
    ramp.receiveShadow = true;
    root.add(ramp);
    actorMount.rotation.x = -slopeRad;
  } else if (fixtureId === 'boat_deck_waves') {
    // Sea plane below
    const seaGeo = track(new THREE.PlaneGeometry(18, 18));
    const seaMat = track(new THREE.MeshStandardMaterial({ color: 0x2f8a80, roughness: 0.35, metalness: 0.05 }));
    const sea = new THREE.Mesh(seaGeo, seaMat);
    sea.rotation.x = -Math.PI / 2;
    sea.position.y = -0.32;
    sea.receiveShadow = true;
    root.add(sea);

    // Floating boat hull & deck moving in local wave frame
    const boatGroup = new THREE.Group();
    const hullGeo = track(new THREE.BoxGeometry(1.75, 0.34, 3.2));
    const hullMat = track(new THREE.MeshStandardMaterial({ color: 0xb64b35, roughness: 0.84 }));
    const hull = new THREE.Mesh(hullGeo, hullMat);
    hull.position.y = -0.20;
    hull.castShadow = true;
    hull.receiveShadow = true;
    boatGroup.add(hull);

    const deckGeo = track(new THREE.BoxGeometry(1.52, 0.06, 2.85));
    const deckMat = track(new THREE.MeshStandardMaterial({ color: 0xd9a86c, roughness: 0.82 }));
    const deck = new THREE.Mesh(deckGeo, deckMat);
    deck.position.y = -0.02;
    deck.receiveShadow = true;
    boatGroup.add(deck);

    // Wooden seat bench inside boat
    const benchGeo = track(new THREE.BoxGeometry(1.42, 0.08, 0.36));
    const benchMat = track(new THREE.MeshStandardMaterial({ color: 0xb78044, roughness: 0.85 }));
    const bench = new THREE.Mesh(benchGeo, benchMat);
    bench.position.set(0, 0.24, -0.15);
    boatGroup.add(bench);

    boatGroup.add(actorMount);
    root.add(boatGroup);

    updateFn = (elapsedSec) => {
      boatGroup.position.y = Math.sin(elapsedSec * 1.9) * 0.06;
      boatGroup.rotation.z = Math.sin(elapsedSec * 1.4) * 0.055;
      boatGroup.rotation.x = Math.cos(elapsedSec * 1.1) * 0.035;
    };
  } else {
    // flat_metric or exchange_counter
    const floorGeo = track(new THREE.PlaneGeometry(8, 8));
    const floorMat = track(new THREE.MeshStandardMaterial({ map: gridTex, roughness: 0.9 }));
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    root.add(floor);

    // 2 cm (green) & 5 cm (red) concentric tolerance reference rings around origin
    const ring2Geo = track(new THREE.RingGeometry(0.18, 0.195, 36));
    const ring2Mat = track(new THREE.MeshBasicMaterial({ color: 0x2f8a80, side: THREE.DoubleSide }));
    const ring2 = new THREE.Mesh(ring2Geo, ring2Mat);
    ring2.rotation.x = -Math.PI / 2;
    ring2.position.y = 0.003;
    root.add(ring2);

    if (fixtureId === 'exchange_counter') {
      // Exchange wooden desk & brass ledger rail in front of Shen Bo (+Z) + stone threshold behind
      const deskGeo = track(new THREE.BoxGeometry(1.7, 0.72, 0.52));
      const deskMat = track(new THREE.MeshStandardMaterial({ color: 0x9c6839, roughness: 0.84 }));
      const desk = new THREE.Mesh(deskGeo, deskMat);
      desk.position.set(0, 0.36, 0.74);
      desk.castShadow = true;
      desk.receiveShadow = true;
      root.add(desk);

      // Reference wooden abacus block on desk surface (height = 0.75m)
      const abGeo = track(new THREE.BoxGeometry(0.32, 0.05, 0.18));
      const abMat = track(new THREE.MeshStandardMaterial({ color: 0x5c371c, roughness: 0.78 }));
      const abacus = new THREE.Mesh(abGeo, abMat);
      abacus.position.set(0.08, 0.745, 0.66);
      abacus.castShadow = true;
      root.add(abacus);

      // Doorway frame reference behind (-Z = -0.85m, height = 2.05m)
      const frameMat = track(new THREE.MeshStandardMaterial({ color: 0x7b4f2b, roughness: 0.86 }));
      const postGeo = track(new THREE.BoxGeometry(0.14, 2.05, 0.16));
      const postL = new THREE.Mesh(postGeo, frameMat);
      postL.position.set(-0.72, 1.025, -0.85);
      const postR = new THREE.Mesh(postGeo, frameMat);
      postR.position.set(0.72, 1.025, -0.85);
      const lintelGeo = track(new THREE.BoxGeometry(1.58, 0.16, 0.2));
      const lintel = new THREE.Mesh(lintelGeo, frameMat);
      lintel.position.set(0, 2.05, -0.85);
      root.add(postL, postR, lintel);
    }
  }

  return {
    id: fixtureId,
    root,
    actorMount,
    surfaceY,
    update: updateFn,
    dispose() {
      for (const item of disposables) {
        item?.dispose?.();
      }
    },
  };
}
