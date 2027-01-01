import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  build: {
    target: 'es2020',
    sourcemap: false,
    chunkSizeWarningLimit: 600,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules')) {
            if (id.includes('node_modules/recharts')) {
              return 'recharts';
            }
            if (id.includes('/d3-') || id.includes('victory-vendor')) {
              return 'chart-vendor';
            }
            if (id.includes('topojson') || id.includes('world-atlas')) {
              return 'map-data';
            }
          }
          return undefined;
        },
      },
    },
  },
  server: {
    port: 5173,
    host: true,
    watch: {
      ignored: ['**/globe-3d/.next/**', '**/globe-3d/out/**', '**/globe-3d/node_modules/**'],
    },
  },
});
