// A robot plays a whole game in a real browser. Photographs every kind of scene into shots/ and fails on any error.
// Needs the built game on http://localhost:4191 and: npm install --no-save playwright
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const out = new URL('../shots/', import.meta.url).pathname; mkdirSync(out, { recursive: true });
const scenes = ['', 'parade', 'pitch', 'bat', 'field', 'run', 'homer', 'scrap', 'break', 'result']; // same order as Scene in src/show.rs
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const errors = [];
const visit = async (names) => {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  page.on('pageerror', (e) => errors.push(String(e))); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto('http://localhost:4191/?robot=3'); await page.waitForFunction(() => window.until);
  for (const name of names) {
    await page.evaluate((n) => window.until(n), scenes.indexOf(name)); // races ahead without drawing until the scene starts
    await page.evaluate(() => new Promise((done) => { let n = 0; const count = () => (++n > 24 ? done() : requestAnimationFrame(count)); count(); })); await page.screenshot({ path: `${out}${name}.png` });
  }
  await page.close();
};
await Promise.all([visit(['parade', 'pitch', 'bat', 'run']), visit(['field', 'homer', 'break']), visit(['scrap', 'result'])]);
await browser.close();
if (errors.length) { console.error(errors.join('\n')); process.exit(1); }
console.log('A whole game, no errors. Pictures are in shots/.');
