import { defineConfig } from 'vite';
// base './' lets the game live in any folder; Vite's own default folder rules are enough.
export default defineConfig({ base: './', build: { target: 'es2023', chunkSizeWarningLimit: 1500, assetsInlineLimit: 0 }, server: { host: true } });
