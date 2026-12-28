import { readFileSync } from "node:fs";
import { defineConfig } from "vitest/config";
import { VitePWA } from "vite-plugin-pwa";

// Test with the same browser security rules the live site gets.
const everyPage = readFileSync(new URL("./public/_headers", import.meta.url), "utf8").split(/\n(?=\/)/)[0];
const headers = Object.fromEntries(everyPage.split("\n").slice(1).filter(Boolean).map((l) => l.trim().split(/: (.*)/) as [string, string]));

export default defineConfig({
  base: "./",
  build: { target: "es2022", chunkSizeWarningLimit: 2000 },
  server: { host: true },
  preview: { headers },
  plugins: [
    VitePWA({
      registerType: "prompt",
      strategies: "generateSW",
      workbox: { globPatterns: ["**/*.{js,css,html,webp,png,woff2}"], maximumFileSizeToCacheInBytes: 6e6, cleanupOutdatedCaches: true },
      manifest: {
        name: "Low Ceiling", short_name: "Low Ceiling", description: "A rooftop stealth game in a rainy, half-flooded city in 2041.",
        id: "./", start_url: "./", scope: "./", display: "fullscreen", display_override: ["fullscreen", "standalone"], orientation: "landscape",
        background_color: "#141d24", theme_color: "#141d24", categories: ["games"],
        icons: [
          { src: "icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "icon-512.png", sizes: "512x512", type: "image/png" },
          { src: "icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
      },
    }),
  ],
  test: { include: ["tests/unit/**/*.test.ts"], environment: "node", testTimeout: 60_000 },
});
