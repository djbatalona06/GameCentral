// Renders public/icon.svg to the PNG icons phones need (192 and 512 px). Uses the Playwright
// Chromium that is already installed for the smoke test.
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const here = (p) => fileURLToPath(new URL(p, import.meta.url));
const svg = readFileSync(here("../public/icon.svg"), "utf8");
// Playwright is resolved the CommonJS way so a globally installed copy is found too.
const { chromium } = createRequire(import.meta.url)("playwright");
const browser = await chromium.launch();
for (const size of [192, 512]) {
  const page = await browser.newPage({ viewport: { width: size, height: size } });
  await page.setContent(`<style>html,body{margin:0;background:#0f1517}svg{width:${size}px;height:${size}px;display:block}</style>${svg.replace('rx="12"', 'rx="0"')}`);
  await page.screenshot({ path: here(`../public/icon-${size}.png`) });
  await page.close();
}
await browser.close();
console.log("icons written");
