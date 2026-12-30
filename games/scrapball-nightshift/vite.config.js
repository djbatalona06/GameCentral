import { defineConfig } from 'vite';
// base './' lets the game live in any folder; allow '..' because the rules' numbers, sounds and crests come from the original game.
export default defineConfig({ base: './', build: { target: 'es2023', chunkSizeWarningLimit: 1500, assetsInlineLimit: 0 }, server: { host: true, fs: { allow: ['..'] } } });
