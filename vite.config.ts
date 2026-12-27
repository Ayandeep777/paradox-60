import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Base path "./" works cleanly on both GitHub Pages subpaths (/paradox-60/) and local preview.
export default defineConfig({
  base: './',
  plugins: [react()],
  build: {
    outDir: 'dist',
    assetsDir: 'assets',
    target: 'es2020',
  },
});
