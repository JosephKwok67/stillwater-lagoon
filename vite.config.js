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
          if (id.endsWith('/src/town/plazaDecorPanel.js')) return 'app-decor-panel';
          if (id.includes('/src/data/economyCatalog.js') || id.includes('/src/systems/economyEngine.js')) {
            return 'app-economy';
          }
          if (id.includes('/src/fishCatalog.js') || id.includes('/src/ui/')) return 'app-ui-catalog';
        },
      },
    },
  },
});
