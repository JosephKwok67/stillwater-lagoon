import * as THREE from 'three';
import { getIslandLots } from '../world/islandData.js';

const RESIDENTS = [
  ['npc_exchange', '交易所掌柜 · 沈伯', '沈伯', '四港行情', 'market', 'grand_market_hall', -1.25, 4.65, 0],
  ['npc_mayor', '自治议事长 · 梅姨', '梅姨', '自治与民生', 'civic', 'town_hall', 1.8, 4.35, 0],
  // Stand proudly on the open cobblestone East Harbor avenue west of Customs Wharf (100% clear of bench, bush & signpost!)
  ['npc_harbormaster', '东港港务长 · 雷船长', '雷船长', '商船与海路', 'trade', 'customs_wharf', 0.45, -3.95, -Math.PI],
  ['npc_chef', '海滨主厨 · 小满', '小满', '海滨小灶', 'industry', 'seaside_tavern', -1.65, 4.15, 0],
];

function clearFooting(town, x, z) {
  if (!town.isWalkableLand(x, z)) return false;
  const actual = new THREE.Vector3(x, town.getWalkableElevation(x, z), z);
  town.resolveLandCollisions(actual, 0.34);
  return Math.hypot(actual.x - x, actual.z - z) < 0.035;
}

export function islandResidents(town) {
  const lots = getIslandLots()?.buildingLots || [];
  const residents = [];
  for (const [id, nameZh, shortName, roleLabel, economyTab, lotId, side, front, turn] of RESIDENTS) {
    const lot = lots.find(item => item.id === lotId);
    if (!lot) continue;
    const [lx, , lz] = lot.position;
    const yaw = lot.rotY;
    const x = lx + side * Math.cos(yaw) + front * Math.sin(yaw);
    const z = lz - side * Math.sin(yaw) + front * Math.cos(yaw);
    // Select dry, collision-free footing on the building frontage, including the narrow customs quay.
    const offsets = [[0,0],[-.8,0],[.8,0],[0,.8],[0,-.8],[-1,1],[1,1],[-1,-1],[1,-1]];
    const [dx,dz] = offsets.find(([a,b]) => clearFooting(town,x+a,z+b)) || [0,0];
    const pos = new THREE.Vector3(x+dx,town.getWalkableElevation(x+dx,z+dz),z+dz);
    residents.push({ id, nameZh, shortName, roleLabel, economyTab, lotId, pos, homeYaw:yaw+turn, buildingId:null });
  }
  return residents;
}

export function planPromenade(town, spec) {
  const range = spec.lotId ? 1.1 : spec.buildingId ? .24 : .42;
  for (const length of [range, range * .55]) {
    for (const angle of [0, Math.PI/2, Math.PI/4, -Math.PI/4]) {
      const x = Math.cos(spec.homeYaw+angle) * length;
      const z = -Math.sin(spec.homeYaw+angle) * length;
      let clear = true;
      for (let i=-4; i<=4; i++) {
        if (!clearFooting(town,spec.pos.x+x*i/4,spec.pos.z+z*i/4)) { clear=false; break; }
      }
      if (clear) return { origin:spec.pos.clone(), x, z, along:0 };
    }
  }
  return null;
}

export function walkPromenade(npc, town, dt, elapsed, minute) {
  const route = npc.promenade;
  if (!route) return null;
  const station = minute < 360 || minute >= 1200 ? 0 : minute < 600 ? -.65 : minute < 1020 ? .65 : -.15;
  const day = minute >= 360 && minute < 1200;
  // Pause at either end, then stroll back; station changes after sleep use the same short path.
  const stroll = day ? .30 * THREE.MathUtils.clamp(2*Math.sin(elapsed*.105+npc.phase),-1,1) : 0;
  const difference = station + stroll - route.along;
  const delta = Math.sign(difference) * Math.min(Math.abs(difference),dt*.33/Math.hypot(route.x,route.z));
  if (Math.abs(delta) < .00001) return null;
  const next = route.along+delta;
  const x=route.origin.x+next*route.x, z=route.origin.z+next*route.z;
  route.along=next;
  npc.pos.set(x,npc.buildingId ? route.origin.y : town.getWalkableElevation(x,z),z);
  npc.rig.root.position.copy(npc.pos);
  npc.collider.x=x;
  npc.collider.z=z;
  return Math.atan2(route.x*Math.sign(delta),route.z*Math.sign(delta));
}
