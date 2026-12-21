import { defineConfig } from "vitest/config";

export default defineConfig({
  base: "./",
  // Drawings are packed into the script so the whole game is saved for offline play in one go.
  build: { target: "es2022", assetsInlineLimit: (file) => file.endsWith(".svg") },
  server: { host: true },
  test: { include: ["tests/unit/**/*.test.ts"], environment: "node", testTimeout: 600_000 },
});
