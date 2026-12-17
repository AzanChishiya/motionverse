/// <reference types="vitest" />
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: { host: '0.0.0.0', port: 3000 },
  build: {
    target: 'es2020',
    chunkSizeWarningLimit: 1200,
    rollupOptions: {
      output: {
        // Split large vendors into long-cacheable chunks. MediaPipe is imported dynamically
        // only when the user enables the camera, so its chunk is never part of first load.
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined;
          if (id.includes('@mediapipe')) return 'vendor-mediapipe';
          if (id.includes('node_modules/three')) return 'vendor-three';
          if (id.includes('react') || id.includes('scheduler')) return 'vendor-react';
          if (id.includes('zustand')) return 'vendor-state';
          return 'vendor-misc';
        },
      },
    },
  },
  test: {
    environment: 'jsdom',
    globals: false,
    setupFiles: ['./src/tests/setup.ts'],
    include: ['src/tests/**/*.test.{ts,tsx}'],
    css: false,
  },
});
