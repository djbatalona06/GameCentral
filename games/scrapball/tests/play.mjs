// Plays Scrapball in a real browser the way people do. Four plays run side by side:
//   quick   a whole game with the bench, the dugout games and the signs, until somebody wins
//   career  a season, with the page closed and opened half way, and a saved copy brought back
//   phones  two phones play each other, lose the link, find each other again, and must agree on every pitch
//   yard    practice, all ten tantrums, no internet, and a career from the first Scrapball
// Run `npm run build` first, then `npm run test:play`. Pictures land in shots/.
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { serve } from '../scripts/serve.mjs';
import * as Season from '../src/season.js';

const { chromium } = createRequire(import.meta.url)('playwright');
const port = Number(process.env.PORT) || 4191, url = `http://localhost:${port}/`, server = await serve(port), robot = readFileSync(new URL('./robot.js', import.meta.url), 'utf8');
mkdirSync('shots', { recursive: true });
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), errors = [], doing = {}, pages = {};
let queue = Promise.resolve(); // one picture at a time: painting without a graphics card can freeze the other pages for longer than a link may be quiet

async function open(name, worker = 'block') {
  const context = await browser.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, serviceWorkers: worker, acceptDownloads: true }), page = pages[name] = await context.newPage();
  page.on('pageerror', (e) => errors.push(`${name}: ${e.stack}`));
  page.on('console', (m) => m.type() === 'error' && !/409|ERR_INTERNET/.test(m.text()) && errors.push(`${name}: ${m.text()}`)); // 409: that code is not ready yet, ask again
  page.start = async () => { await page.goto(url); await page.waitForFunction(() => window.scrapball, null, { timeout: 90000 }); await page.evaluate(robot); };
  page.shot = async (n) => {
    await page.waitForTimeout(400); doing[name] = `picture ${n}`;
    const mine = queue.then(async () => {
      await page.evaluate(() => new Promise((ok) => { const go = () => { paint(); ok(); }; requestAnimationFrame(go); setTimeout(go, 1000); }));
      await page.screenshot({ path: `shots/${name}-${n}.png` });
    });
    queue = mine.catch(() => {}); await mine;
  };
  page.act = (act, value) => page.evaluate(([a, v]) => window.scrapball.menu(a, v), [act, value]);
  page.go = (q) => page.evaluate((s) => document.querySelector(s).click(), q);
  page.play = (sec) => page.evaluate((s) => tick(s), sec);
  // Plays in short stretches until stop is true.
  page.until = async (stop, max = 300) => { doing[name] = `playing until ${stop}`; let r; for (let t = 0; t < max; t += 60) { r = await page.evaluate(`playTo((g, k) => ${stop}, 60)`); if (r.ok) return r; } assert.fail(`${name} never got to ${stop}: ${JSON.stringify(r)}`); };
  await page.start();
  return page;
}
const plays = {
  async quick() {
    const p = await open('quick'), saved = () => p.evaluate(() => JSON.parse(localStorage.getItem('scrapball-3')).match);
    await p.shot('1-title');
    await p.tap('text=How to play'); await p.shot('2-help'); await p.tap('text=Got it');
    await p.tap('text=Settings'); await p.selectOption('#panel select', 'tokyo'); await p.shot('3-settings'); await p.tap('text=Done');
    await p.tap('text=Quick game'); await p.tap('[data-value=comets]'); await p.tap('text=ROOKIE'); await p.shot('4-clubs'); await p.tap('text=Take the field');
    await p.until('k === "pitch"'); await p.shot('5-pitch');
    await p.tap('#tools [data-act=bench]'); await p.shot('6-bench'); await p.tap('[data-act=in]:not(:disabled)');
    assert.equal(await p.evaluate(() => window.scrapball.s.used[1].length), 1, 'a bench player came in');
    await p.until('g.L?.time > 1'); await p.shot('7-field');
    await p.until('!g.L && k === "pitch"'); await p.tap('#tools [data-act=dugout]');
    await p.until('g.dugout.now?.score > 1'); await p.shot('8-dugout'); await p.until('!g.dugout.open');
    assert.ok((await p.evaluate(() => window.scrapball.s.buffs[1])).reduce((a, b) => a + b) > 5, 'the dugout games give stars');
    await p.until('document.querySelector(".pads")', 900); await p.shot('9-signs'); await p.until('g.s.phase === "batting"');
    assert.ok(await p.evaluate(() => window.scrapball.s.signReward), 'the right signs give away the first pitch');
    await p.until('g.pitch && g.time - g.pitch.t0 > 0.5'); await p.shot('10-bat');
    assert.equal((await saved()).v, 2, 'the game is saved as you go');
    const end = await p.until('g.s.phase === "over"', 3000); await p.play(5); await p.shot('11-result');
    const s = await p.evaluate(() => window.scrapball.s);
    assert.notEqual(s.score[0], s.score[1]); assert.equal(await saved(), null, 'a finished game is cleared');
    return `${s.score.join('-')} ${JSON.stringify(end.seen)}`;
  },
  async career() {
    const p = await open('career'), career = () => p.evaluate(() => JSON.parse(localStorage.getItem('scrapball-3')).career);
    await p.tap('text=Career'); await p.shot('1-new'); await p.tap('[data-act=career-club][data-value=owls]'); await p.tap('text=Start career'); await p.play(1); await p.shot('2-team');
    await p.tap('text=Play next game'); await p.until('g.s.outs === 1');
    const finish = (us, them) => p.evaluate(async ([a, b]) => { const g = window.scrapball; Object.assign(g.s, { score: [b, a], phase: 'over' }); g.begin(); await tick(6); }, [us, them]);
    await p.start(); assert.equal(await p.textContent('#title [data-act=career]'), 'My career'); await p.tap('text=My career'); await p.tap('#career [data-act=season]'); await p.play(1);
    await finish(6, 2); await p.shot('3-result'); await p.tap('text=Back to the club');
    let c = await career(); assert.deepEqual([c.played, c.progress, c.table.flat().length > 0], [1, Season.points(true, 6, 0) + (Season.isRival(c, c.results[0][0]) ? Season.career.rival_win : 0), true], 'a win counts once');
    for (let i = 1; i < 16 && await p.$('[data-act=season]'); i++) { await p.act('season'); await p.play(0.2); await finish(9, i % 6 ? 2 : 10); await p.act('career'); }
    c = await career(); assert.equal(c.trophies.length, 1, 'the season ends with a trophy shelf'); await p.shot('4-trophies');
    for (const t of ['SCHEDULE', 'RANKINGS']) { await p.tap(`[role=tab]:has-text("${t}")`); await p.shot(`5-${t.toLowerCase()}`); }
    await p.tap('[role=tab]:has-text("TEAM")'); await p.tap('[data-act=upgrade]'); await p.tap('[data-act=paint][data-value="2"]'); await p.tap('[data-act=wear][data-value=shades]'); await p.play(1); await p.shot('6-dressed');
    await p.tap('[role=tab]:has-text("TROPHIES")'); const [file] = await Promise.all([p.waitForEvent('download'), p.tap('text=Save a copy')]), text = readFileSync(await file.path(), 'utf8');
    const kept = await career(); await p.act('year'); assert.equal((await career()).year, 2);
    await p.evaluate((t) => window.scrapball.career.open(t.replace('owls', 'strays')), text); assert.equal((await career()).year, 2, 'a damaged copy changes nothing');
    await p.evaluate((t) => window.scrapball.career.open(t), text); await p.tap('text=Open it'); assert.deepEqual({ ...(await career()), revision: 0 }, { ...kept, revision: 0 }, 'a good copy brings everything back');
    return `year 1: won ${kept.table[Season.rowOf('owls')][Season.WON]}`;
  },
  async phones() {
    const [a, b] = await Promise.all([open('host'), open('guest')]), both = (fn) => Promise.all([a, b].map(fn));
    await a.tap('text=Two phones'); await a.tap('#do-host'); await a.waitForFunction(() => /[A-Z]{4}/.test(document.querySelector('#host-code').textContent)); await a.shot('1-code');
    await b.tap('text=Two phones'); await b.tap('#do-join'); await b.fill('#join-code', await a.textContent('#host-code')); await b.tap('#join-form [type=submit]');
    await both((p) => p.waitForFunction(() => document.body.dataset.screen === 'setup', null, { timeout: 15000 }));
    await b.act('club', 'comets'); await a.waitForFunction(() => window.scrapball.pick.them === 'comets'); await b.shot('1-lobby');
    // Before each pitch the host sends the whole game. The guest's own copy must already be the same.
    await b.evaluate(() => { const l = window.scrapball.link, sync = l.sync.bind(l), flat = (o) => JSON.stringify(o, (k, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort()) : v)); window.pitches = 0; window.drift = []; l.sync = async (s) => { const was = flat(s); await sync(s); window.pitches++; if (was !== flat(s)) window.drift.push([was, flat(s)]); }; });
    await b.evaluate(() => { window.pace = 0.5; }); // the guest's phone is slow while the ball is in play
    await a.act('start'); await both((p) => p.waitForFunction(() => document.body.dataset.screen === 'play'));
    await Promise.all([a.until('g.L?.time > 1.1', 900), b.until('g.L?.time > 0.8', 900)]); await both((p) => p.shot('2-live'));
    await both((p) => p.until('g.s.phase === "break"', 900));
    await a.evaluate(() => { window.scrapball.wire.bush.hangUp(); window.scrapball.dropped(); }); await b.waitForSelector('text=Find them again'); await b.shot('3-lost');
    await a.act('relink'); await b.act('relink'); await both((p) => p.waitForFunction(() => !document.querySelector('#bush').open && !window.scrapball.paused, null, { timeout: 30000 }));
    await both((p) => p.until('g.s.phase === "over"', 3000)); await both((p) => p.play(5)); await both((p) => p.shot('4-over'));
    const [x, y] = await both((p) => p.evaluate(() => window.scrapball.s.score)), [pitches, drift] = await b.evaluate(() => [window.pitches, window.drift]);
    assert.deepEqual(x, y); assert.ok(pitches > 20); assert.deepEqual(drift, [], 'both phones always agree');
    return `${x.join('-')} after ${pitches} pitches`;
  },
  async yard() {
    const p = await open('yard', 'allow');
    for (const [i, k] of [[0, 'pitch'], [1, 'bat'], [3, 'signs']]) { await p.act('yard', String(i)); await p.until(`k === "${k}"`); await p.until(k === 'signs' ? 'document.querySelector(".pads")' : 'g.L?.time > 0.5', 600); await p.act('home'); }
    await p.act('yard', '2'); await p.shot('1-dugout'); await p.until('g.dugout.which === 3 && g.dugout.now?.score === 3', 200); await p.act('field'); await p.act('close');
    assert.equal(await p.evaluate(() => window.scrapball.store.match), null, 'practice is never saved');
    await p.act('start'); await p.play(1);
    for (let n = 0; n < 10; n++) { await p.evaluate((i) => { const g = window.scrapball; g.stop(); g.setField(); window.calm = false; g.rage(i, g.bat).then(() => { window.calm = true; }); }, n); await p.play(1.9); await p.shot(`2-tantrum-${n}`); await p.play(3.5); assert.ok(await p.evaluate(() => window.calm), `tantrum ${n} ends`); }
    // A career the first Scrapball left on this device comes along, and then the internet goes away.
    const old = Season.start({ seed: 5, club: 'comets', full: true, level: 1 }); old.revision = 3;
    await p.evaluate((text) => new Promise((ok) => { localStorage.clear(); const r = indexedDB.open('/userfs', 21); r.onupgradeneeded = () => r.result.createObjectStore('FILE_DATA'); r.onsuccess = () => { const t = r.result.transaction('FILE_DATA', 'readwrite'); t.objectStore('FILE_DATA').put({ contents: new TextEncoder().encode(text) }, '/userfs/career_a.json'); t.oncomplete = () => { r.result.close(); ok(); }; }; }), await Season.toText(old));
    await p.waitForFunction(async () => (await (await caches.open('scrapball-3-1')).keys()).length > 20);
    await p.context().setOffline(true); await p.start(); await p.shot('3-offline');
    assert.equal(await p.evaluate(() => window.scrapball.store.career?.club), 'comets', 'the old career came over');
    await p.act('start'); await p.until('k === "pitch"');
    return 'fine without internet';
  },
};
const only = process.argv.slice(2), began = Date.now(), sec = () => Math.round((Date.now() - began) / 1000);
// GitHub shows ::error:: lines next to the check, so a failure explains itself.
const report = (text) => { console.log(process.env.CI ? `::error::${text.replaceAll('\n', '%0A')}` : text); process.exitCode = 1; };
const where = async () => JSON.stringify(Object.fromEntries(await Promise.all(Object.entries(pages).map(async ([n, p]) => [n, await Promise.race([p.evaluate(() => where()).catch(String), new Promise((ok) => setTimeout(ok, 5000, 'busy'))])]))));
const late = setTimeout(async () => { report(`Not finished after ${sec()}s. ${JSON.stringify(doing)} ${await where()} ${errors.join('; ')}`); process.exit(); }, (Number(process.env.LIMIT) || 300) * 1000);
await Promise.all(Object.entries(plays).filter(([n]) => !only.length || only.includes(n)).map(async ([n, play]) => { try { const said = await play(); console.log(`${n} (${sec()}s): ${said}`); } catch (e) { report(`${n}: ${e.stack}\n${await where()}`); } }));
if (errors.length) report(errors.join('\n'));
clearTimeout(late); await browser.close(); server.close();
