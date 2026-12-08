import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  server: {
    host: '127.0.0.1',
    port: 5173,
    watch: {
      ignored: ['**/tools/**', '**/references/**', '**/art_pipeline/**', '**/backups/**'],
    },
  },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 600,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/three/examples/')) return 'vendor-three-addons';
          if (id.includes('node_modules/three/')) return 'vendor-three';
          if (/\/(cookingCatalog|cookingSystem|cookingModal)\.(js|css)$/.test(id)) return 'app-cooking';
          if (id.endsWith('/src/ui/islandMinimap.js')) return 'app-island-map';
          if (id.endsWith('/src/core/photoMode.js')) return 'app-photo';
          if (id.endsWith('/src/core/introFlyover.js')) return 'app-flyover';
          if (id.endsWith('/src/town/plazaDecorPanel.js')) return 'app-decor-panel';
          if (
            id.endsWith('/src/ui/economyModal.js') ||
            id.endsWith('/src/ui/economyModal.css') ||
            id.includes('/src/economy/ui/')
          ) {
            return 'app-economy-panel';
          }
          if (id.endsWith('/src/ui/homeDecorModal.js') || id.endsWith('/src/ui/homeDecorModal.css')) return 'app-home-decor';
          if (id.endsWith('/src/sandbox/buildModeUI.js') || id.endsWith('/src/sandbox/buildModeUI.css')) return 'app-build-mode-ui';
          if (id.endsWith('/src/sandbox/craftingModal.js') || id.endsWith('/src/sandbox/craftingModal.css')) return 'app-crafting-ui';
          if (id.endsWith('/src/ships/shipyardUI.js') || id.endsWith('/src/ships/shipyardUI.css')) return 'app-shipyard-ui';
          if (id.includes('/src/ships/')) return 'app-ships';
          if (
            id.includes('/src/world/chunks/') ||
            id.endsWith('/src/world/worldSeed.js') ||
            id.endsWith('/src/world/FloatingOrigin.js') ||
            id.includes('/src/save/')
          ) {
            return 'app-world-chunks';
          }
          if (id.includes('/src/sandbox/') || id.includes('/src/sim/')) return 'app-sandbox-sim';
          if (id.endsWith('/src/ui/compendiumModal.js') || id.endsWith('/src/data/achievementsCatalog.js')) return 'app-compendium';
          if (id.endsWith('/src/ui/farmModal.js')) return 'app-farm-panel';
          if (
            id.includes('/src/noise.js') ||
            id.includes('/src/data/farmCatalog.js') ||
            id.includes('/src/data/homeDecorCatalog.js') ||
            id.includes('/src/data/outerReefsCatalog.js') ||
            id.includes('/src/systems/farmSystem.js') ||
            id.includes('/src/systems/homeDecorSystem.js') ||
            id.includes('/src/systems/seasonSystem.js') ||
            id.includes('/src/systems/longTermEcologySystem.js') ||
            id.includes('/src/data/seasonPalettes.js') ||
            id.includes('/src/world/seasonalParticles.js') ||
            id.includes('/src/world/coralReef.js') ||
            id.includes('/src/core/lightPool.js') ||
            id.includes('/src/core/bakeVertexAO.js')
          ) {
            return 'app-seasons';
          }
          if (
            id.includes('/src/data/economyCatalog.js') ||
            id.includes('/src/systems/economyEngine.js') ||
            id.includes('/src/economy/config/') ||
            id.includes('/src/economy/core/')
          ) {
            return 'app-economy';
          }
          if (id.includes('/src/audio/')) return 'app-audio';
          if (id.includes('/src/fishCatalog.js') || id.includes('/src/ui/')) return 'app-ui-catalog';
        },
      },
    },
  },
});
