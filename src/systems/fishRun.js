import { getDailyForecast } from '../core/worldRng.js';
import { getSpeciesEcology, DEPTH_ZONES } from '../data/speciesEcology.js';

/**
 * Daily Fish Run Director (`src/systems/fishRun.js`).
 * Deterministically picks today's active lagoon fish-run species & habitat spot,
 * then drives world adapters (ecosystem spawn weighting + subtle golden water shimmer ring).
 */
export function createFishRunSystem({ gameState, eventBus, speciesCatalog, adapters }) {
  let activeRun = null;

  function computeRun(day) {
    const forecast = getDailyForecast(gameState.data.worldSeed, day, speciesCatalog);
    const sp = forecast.featured || speciesCatalog[0];
    const eco = getSpeciesEcology(sp.id);
    const zone = DEPTH_ZONES[eco.depthZone] || DEPTH_ZONES.shallow;

    // Pick a crisp navigable center from this species' own zones (preferring closer-to-bay visible water!)
    let center = { x: zone.sampleSpot.x, z: zone.sampleSpot.z };
    if (sp.zones && sp.zones.length) {
      let bestZ = sp.zones[0];
      let bestDist = Infinity;
      for (const zc of sp.zones) {
        const d = Math.hypot(zc.cx, zc.cz + 4);
        if (d < bestDist && d < 22) {
          bestDist = d;
          bestZ = zc;
        }
      }
      center = { x: bestZ.cx, z: bestZ.cz };
    }

    activeRun = {
      day,
      speciesId: sp.id,
      speciesName: sp.nameZh,
      depthZone: eco.depthZone,
      zoneName: zone.nameZh,
      zoneIcon: zone.icon,
      center,
      baitHint: eco.preferredBait,
    };

    adapters.setSpawnModifiers?.({
      runSpeciesId: activeRun.speciesId,
      runCenter: activeRun.center,
      restorationLevel: gameState.data.lagoon?.restorationLevel || 0,
      weatherKey: gameState.data.weather,
    });
    adapters.setFishRunMarker?.(activeRun);
    return activeRun;
  }

  eventBus.on('day:started', ({ day }) => computeRun(day));
  eventBus.on('world:weatherChanged', ({ weather }) => {
    if (!activeRun) return;
    adapters.setSpawnModifiers?.({
      runSpeciesId: activeRun.speciesId,
      runCenter: activeRun.center,
      restorationLevel: gameState.data.lagoon?.restorationLevel || 0,
      weatherKey: weather,
    });
  });
  eventBus.on('lagoon:stageUp', ({ level }) => {
    if (!activeRun) return;
    adapters.setSpawnModifiers?.({
      runSpeciesId: activeRun.speciesId,
      runCenter: activeRun.center,
      restorationLevel: level,
      weatherKey: gameState.data.weather,
    });
  });

  computeRun(gameState.data.day || 1);

  return {
    getActiveRun: () => activeRun,
    refresh: () => computeRun(gameState.data.day || 1),
  };
}
