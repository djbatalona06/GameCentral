import { defineConfig } from "vitest/config";
import vercel from "./vercel.json";

// Test with the same browser security rules the live site gets.
const headers = Object.fromEntries(vercel.headers[0].headers.map((h) => [h.key, h.value]));

export default defineConfig({
  base: "./",
  // Drawings are packed into the script so the whole game is saved for offline play in one go.
  build: { target: "es2022", assetsInlineLimit: (file) => file.endsWith(".svg") },
  server: { host: true },
  preview: { headers },
  test: { include: ["tests/unit/**/*.test.ts"], environment: "node", testTimeout: 600_000 },
});
