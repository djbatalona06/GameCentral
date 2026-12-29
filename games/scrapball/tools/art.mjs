// Draws all of the game's pictures from code and packs them. Run: npm run art
// Needs Playwright with Chromium. The results are committed, so a normal build never runs this.
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const { chromium } = createRequire(import.meta.url)('playwright');
const browser = await chromium.launch();
const page = await browser.newPage();
page.on('pageerror', (e) => { console.error(e); process.exitCode = 1; });
page.on('console', (m) => console.log(m.text()));

const font = (file) => `url(data:font/woff2;base64,${readFileSync(join(root, 'assets/fonts', file)).toString('base64')})`;
await page.setContent('<!doctype html><title>art</title>');
await page.addStyleTag({ content: `
  @font-face { font-family: Slab; src: ${font('alfa-slab-one.woff2')}; }
  @font-face { font-family: Barlow; font-weight: 700; src: ${font('barlow-condensed-700.woff2')}; }` });
await page.evaluate(() => Promise.all([document.fonts.load('20px Slab'), document.fonts.load('700 20px Barlow')]));
await page.evaluate((d) => { window.DATA = d; }, {
  clubs: JSON.parse(readFileSync(join(root, 'src/data/clubs.json'))),
  field: JSON.parse(readFileSync(join(root, 'src/data/field.json'))),
});
for (const f of ['people.js', 'dogs.js', 'things.js', 'ballpark.js', 'cities.js']) await page.addScriptTag({ path: join(here, f) });

const save = (file, data) => {
  mkdirSync(dirname(join(root, file)), { recursive: true });
  writeFileSync(join(root, file), Buffer.from(data.split(',')[1], 'base64'));
};
const only = process.argv[2];
if (!only || only === 'atlas') {
  const atlas = await page.evaluate(() => makeAtlas());
  save('assets/atlas.png', atlas.image);
  writeFileSync(join(root, 'assets/atlas.json'), JSON.stringify(atlas.frames));
}
if (!only || only === 'park') for (const view of Object.keys(JSON.parse(readFileSync(join(root, 'src/data/field.json'))).views)) for (const [name, data] of Object.entries(await page.evaluate((v) => makePark(v), view))) save(`assets/${name}`, data);
if (!only || only === 'cities') for (const id of await page.evaluate(() => CITIES)) save(`assets/city/${id}.webp`, await page.evaluate((c) => makeCity(c), id));
if (!only || only === 'icons') for (const [name, data] of Object.entries(await page.evaluate(() => makeIcons()))) save(name, data);
await browser.close();
