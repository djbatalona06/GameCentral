// Plays a whole game in a real browser: taps the menus, then a robot pitches, bats, fields and fights until somebody wins.
// Run `npm run build && npm run preview` first, then `npm run test:play`. Pictures land in shots/.
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright');
const url = process.env.URL ?? 'http://localhost:4190/', wide = { width: 844, height: 390 };
mkdirSync('shots', { recursive: true });
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await (await browser.newContext({ viewport: wide, hasTouch: true, isMobile: true })).newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.stack));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
const shot = (name) => page.waitForTimeout(500).then(() => page.screenshot({ path: `shots/${name}.png` }));

await page.goto(url);
await page.waitForFunction('window.scrapball', null, { timeout: 60000 });
await shot('1-title');
await page.tap('text=How to play'); await shot('2-help'); await page.tap('text=Got it');
await page.tap('text=Play ball');
await page.tap('[data-value=comets]'); await page.tap('text=ROOKIE'); await shot('3-clubs');
await page.tap('text=Take the field');
await page.waitForFunction('document.body.dataset.screen === "play"');

// From here the robot drives the clock itself, so a slow computer plays the same game as a fast one.
await page.evaluate(() => {
  const g = window.scrapball, real = g.update.bind(g);
  g.update = () => real(0.0001);
  window.tick = async (sec) => { for (let t = 0; t < sec; t += 1 / 60) { real(1 / 60); await null; await null; await null; } };
  let from = 0, pitch = null, seen = {};
  // One robot thought per frame.
  window.think = () => {
    const { s, mode, L } = g;
    if (document.querySelector('[data-act=next]')) { g.next(); g.next = null; return 'break'; }
    if (!mode?.press) return '';
    if (L) {
      if (L.humanField && L.mode === 1) { const b = L.bestThrow(); if (b) g.press(`k${b}`); return 'field'; }
      if (L.humanBat && L.slideDue >= 0 && L.time >= L.slideDue) { g.press('dirty'); return 'slide'; }
      if (L.humanBat) return 'run';
      return '';
    }
    if (s.phase === 'scrap') { if (!from) from = g.time; if (g.time - from > 1.5) { g.press('go'); from = 0; } return 'scrap'; }
    if (s.phase === 'pitching' && mode.release) {
      if (!from) { mode.drag((Math.random() - 0.5) * 60, (Math.random() - 0.5) * 60); if (s.fullScrap && Math.random() < 0.1) g.press('dirty'); g.press('go'); from = g.time; }
      else if (from > 0 && g.time - from > 0.4) { g.release('go'); from = -g.time; }
      else if (from < 0 && g.time + from > 0.73) { g.press('go'); from = 0; }
      return 'pitch';
    }
    if (s.phase === 'batting') {
      if (g.pitch && g.pitch !== pitch) { const f = g.pitch.f; if (g.time - g.pitch.t0 >= f.time - 0.11 + (Math.random() - 0.5) * 0.24) { pitch = g.pitch; const [x, y] = g.px(g.pitchAt(1)); mode.point(x + (Math.random() - 0.5) * 90, y + (Math.random() - 0.5) * 90); if (Math.abs(f.x) < 1.2 && Math.abs(f.y) < 1.2) g.press(['go', 'contact', 'power'][Math.floor(Math.random() * 3)]); } }
      return 'bat';
    }
    return '';
  };
  window.playTo = async (stop, max) => { for (let n = 0; n < max * 60; n++) { await tick(1 / 61); const k = think(); seen[k] = (seen[k] ?? 0) + 1; if (stop(g, k)) return { ok: true, seen }; } return { ok: false, seen, phase: g.s.phase, time: g.time }; };
});
const until = (stop, max = 400) => page.evaluate(`playTo((g, k) => ${stop}, ${max})`);
assert.ok((await until('k === "pitch"')).ok); await shot('4-pitch');
assert.ok((await until('g.L && g.time - g.L.t0 > 9 || g.L?.time > 1')).ok); await shot('5-field');
const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('scrapball-nightshift')).match);
assert.equal(saved.v, 1, 'the game is saved as you go');
assert.ok((await until('g.s.phase === "batting" && g.pitch && g.time - g.pitch.t0 > 0.55')).ok); await shot('6-bat');
let end = { ok: false };
for (let i = 0; i < 40 && !end.ok; i++) end = await until('g.s.phase === "over"', 60);
assert.ok(end.ok, `the game ends: ${JSON.stringify(end)}`);
await page.evaluate(() => tick(5)); await shot('7-result');
const s = await page.evaluate(() => window.scrapball.s);
assert.notEqual(s.score[0], s.score[1]);
assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('scrapball-nightshift')).match), null, 'a finished game is cleared');
assert.deepEqual(errors, []);
console.log('final', s.score.join('-'), 'hits', s.hits.join('-'), end.seen);
await browser.close();
