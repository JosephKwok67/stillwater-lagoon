import { createFishRunSystem } from './fishRun.js';
import { createNpcRelationsSystem } from './npcRelations.js';
import { createDailyRequestsSystem } from './dailyRequests.js';
import { createDexRewardsSystem } from './dexRewards.js';
import { createLagoonRestorationSystem } from './lagoonRestoration.js';
import { createFarmSystem } from './farmSystem.js';
import { createEconomyEngine } from './economyEngine.js';
import { createHomeDecorSystem } from './homeDecorSystem.js';

/**
 * Single clean installation entry for all zero-Three.js gameplay systems.
 * Keeps `main.js` thin and clean per architectural blueprint!
 */
export function installGameplaySystems({
  eventBus,
  gameState,
  speciesCatalog,
  adapters = {},
}) {
  const npcRelations = createNpcRelationsSystem({ gameState, eventBus });
  const fishRun = createFishRunSystem({ gameState, eventBus, speciesCatalog, adapters });
  const dailyRequests = createDailyRequestsSystem({
    gameState,
    eventBus,
    speciesCatalog,
    npcRelations,
  });
  const dexRewards = createDexRewardsSystem({ gameState, eventBus });
  const lagoonRestoration = createLagoonRestorationSystem({ gameState, eventBus, adapters });
  const farm = createFarmSystem({ gameState, eventBus, adapters });
  const economy = createEconomyEngine({
    gameState,
    eventBus,
    farmSystem: farm,
    evaluateFishValue: (fish) => {
      const base = Math.max(8, Math.round(fish?.price || 24));
      const bonus = npcRelations.getMarketPriceMultiplier ? npcRelations.getMarketPriceMultiplier() : 1.0;
      return Math.round(base * bonus);
    },
  });
  economy.initializeOnBoot();
  const homeDecor = createHomeDecorSystem({
    gameState,
    eventBus,
    economyEngine: economy,
    adapters,
  });

  return {
    npcRelations,
    fishRun,
    dailyRequests,
    dexRewards,
    lagoonRestoration,
    farm,
    economy,
    homeDecor,
  };
}
