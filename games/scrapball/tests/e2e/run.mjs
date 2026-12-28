// Opens the built game in phone-sized browsers and plays it with real touches.
// npm run test:e2e            everything, several at once
// npm run test:e2e -- link    only the scenes with "link" in their name
import assert from 'node:assert/strict';
import { mkdirSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';
import { serve } from '../../scripts/serve.mjs';
import { launch, PHONE, play, Player, sleep } from './helpers.mjs';

const shots = resolve(import.meta.dirname, 'screenshots');
rmSync(shots, { recursive: true, force: true });
mkdirSync(shots, { recursive: true });
const base = 4190;
const site = `http://localhost:${base}`;
const server = await serve(base);
const browser = await launch();

let houses = 0;

// Each scene gets its own way to open phones, in its own "house" so scenes never find each other's games.
const phones = () => {
  const players = [];
  const house = `203.0.113.${++houses}`;
  const player = async ({ url = `${site}/?test=1`, ip = house, ...more } = {}) => {
    const c = await browser.newContext({ ...PHONE, extraHTTPHeaders: { 'x-test-ip': ip }, ...more });
    const p = new Player(await c.newPage(), shots);
    players.push(p);
    if (url) await p.open(url);
    return p;
  };
  return { player, players };
};
const start = async (p) => {
  await p.tap('PLAY BALL');
  await p.tap('START GAME');
  return (await p.until((g) => g.mode === 1, 'the first pitch')).s;
};
const ready = (g) => g.mode === 1;
const offlineReady = (page) => page.evaluate(async () => {
  await navigator.serviceWorker.ready;
  while (!navigator.serviceWorker.controller) await new Promise((ok) => setTimeout(ok, 50));
});

async function link(host, guest) {
  await host.tap('BUSH CONNECT');
  await host.page.tap('#do-host');
  await host.page.waitForFunction(() => /^[A-Z]{4}$/.test(document.getElementById('host-code').textContent));
  await guest.tap('BUSH CONNECT');
  await guest.page.tap('#do-join');
  await guest.page.tap('#near button');
  await linked(host, guest);
}
async function linked(host, guest) {
  await guest.until((g) => g.menu === 'waiting', 'the guest to link');
  await host.until((g) => g.menu === 'setup', 'the host to link');
  await host.tap('START GAME');
  await Promise.all([host.until(ready, 'host ready'), guest.until(ready, 'guest ready')]);
}
const same = async (a, b) => {
  await sleep(400);
  assert.deepEqual((await a.peek()).s, (await b.peek()).s, 'both phones must agree');
};

const scenes = {
  async 'menus and settings'(player) {
    const p = await player();
    await p.shot('title');
    await p.tap('HOW TO PLAY');
    for (let i = 0; i < 6; i++) { await p.shot(`help-${i + 1}`); await p.tap('NEXT'); }
    await p.shot('help-7');
    await p.tap('DONE');
    await p.tap('SETTINGS');
    await p.tap('OFF'); // reduce motion on
    await p.shot('settings');
    await p.tap('CREDITS');
    await p.tap('DONE');
    await p.tap('DONE');
    await p.tap('PLAY BALL');
    await p.tap('Boiler Bay Haymakers');
    await p.tap('CLEAN');
    await p.shot('setup');
    await p.tap('START GAME');
    const g = await p.until(ready, 'the first pitch');
    assert.equal(g.s.clubs[1], 'haymakers');
    assert.equal(g.s.full_scrap, false);
    assert.equal(await p.call('point', 'LOAD UP'), '', 'no dirty tricks in Clean');
    await p.tap('Pause');
    await p.shot('pause');
    await p.tap('SETTINGS');
    assert.ok(await p.call('point', 'ON'), 'reduce motion is remembered');
    await p.tap('DONE');
    await p.tap('QUIT');
    await p.until((x) => x.menu === 'title', 'the title');
    await p.stored('save_', 'PRE_PITCH');
    await p.reload();
    await p.tap('CONTINUE');
    await p.until(ready, 'the saved game');
  },

  async 'pitching half'(player) {
    const p = await player();
    await start(p);
    await p.tap('HOOK');
    await p.tap('LOAD UP');
    await p.until((g) => g.s.loaded === 5, 'a loaded ball');
    await p.shot('pitching');
    const busy = await p.peek();
    assert.ok(busy.draws < 150, `${busy.draws} draw calls`);
    await play(p, (g) => g.card === 'break' || g.special || g.s.half === 1, 'three outs', 55);
  },

  async 'batting half and the sign lift'(player) {
    const p = await player();
    const s = await start(p);
    await p.jump({ ...s, half: 1, line: [[0], []], phase: 'HALF_INNING_BREAK' });
    await p.shot('break');
    await p.tap('CONTINUE');
    const g = await p.peek();
    if (g.special === 'SignLift') { await p.tap('READ THE SIGNS'); await sleep(700); await p.shot('sign-lift'); await p.tap('SKIP'); }
    await play(p, (x) => x.s.half === 0 || x.s.outs === 2 || x.s.bat_index[1] >= 2, 'two batters to finish', 50); // good hitters may never make an out
  },

  async 'batting sight follows the thumb after the pitch is let go'(player) {
    const p = await player();
    const s = await start(p);
    await p.jump({ ...s, half: 1, line: [[0], [0]], phase: 'PRE_PITCH_BATTING' });
    await p.until(ready, 'the batter');
    await p.touch('touchStart', [{ x: 200, y: 250 }]);
    await p.until((g) => g.mode === 3 && g.t > 0.05, 'the pitch');
    const before = (await p.peek()).aim[0];
    await p.touch('touchMove', [{ x: 240, y: 250 }]);
    const after = await p.until((g) => g.aim[0] !== before || g.mode !== 3, 'the sight to move', 3);
    assert.ok(after.mode === 3 && after.aim[0] > before + 0.3, `the sight must keep moving: ${before} to ${after.aim[0]}`);
    await p.shot('batting');
    await p.touch('touchEnd', []);
  },

  async 'a mouse can point and click to hit'(player) {
    const p = await player({ viewport: { width: 1280, height: 960 }, hasTouch: false, isMobile: false });
    for (const text of ['PLAY BALL', 'START GAME']) { const at = await p.find(text); await p.page.mouse.click(at.x, at.y); await sleep(150); }
    const { s } = await p.until(ready, 'the first pitch');
    await p.jump({ ...s, half: 1, line: [[0], [0]], phase: 'PRE_PITCH_BATTING' });
    await p.until(ready, 'the batter');
    await sleep(900);
    const { size: [wide, high] } = await p.peek();
    let swung = false;
    for (let end = Date.now() + 25000; Date.now() < end && !swung;) {
      const g = await p.peek();
      if (g.mode !== 3) { await sleep(20); continue; }
      await p.page.mouse.move(g.screen[0] / wide * 1280, g.screen[1] / high * 960);
      if (g.t > g.flight.time - 0.12) { await p.page.mouse.down(); await p.page.mouse.up(); swung = (await p.peek()).swung; }
    }
    assert.ok(swung, 'the click must swing');
    await p.shot('mouse');
  },

  async 'scrap'(player) {
    const p = await player();
    const s = await start(p);
    await p.jump({ ...s, half: 1, inning: 2, grudge: 100, line: [[1, 0], [2]], score: [1, 2], phase: 'SCRAP' });
    await sleep(1200);
    await p.shot('scrap');
    for (let end = Date.now() + 40000; Date.now() < end && (await p.peek()).special === 'Scrap';) { await p.tap('TAP!').catch(() => {}); await sleep(300); }
    const after = await p.until((g) => g.special !== 'Scrap', 'the scrap to end', 5);
    assert.ok(after.s.fired_side >= 0, 'somebody is fired up');
    assert.equal(after.s.grudge, 0);
  },

  async 'result and play again'(player) {
    const p = await player();
    const s = await start(p);
    await p.jump({ ...s, half: 1, inning: 3, line: [[1, 0, 2], [2, 1, 1]], score: [3, 4], phase: 'GAME_OVER', highlights: ['ROOK doubles in two runs.'] });
    await p.shot('result');
    await p.tap('PLAY AGAIN');
    const g = await p.until(ready, 'a new game');
    assert.deepEqual(g.s.score, [0, 0]);
  },

  async 'plays with no internet after one visit'(player) {
    const p = await player();
    await offlineReady(p.page);
    await start(p);
    await p.page.context().setOffline(true);
    await p.reload();
    await p.shot('offline');
    await p.tap('CONTINUE');
    await play(p, (g) => g.s.balls + g.s.strikes + g.s.outs > 0 || g.s.bases.some((b) => b >= 0), 'a pitch, offline');
    await p.tap('Pause');
    await p.tap('QUIT');
    if ((await p.peek()).menu === 'leave') await p.tap('QUIT');
    await p.tap('BUSH CONNECT');
    await p.page.tap('#do-host');
    await p.page.waitForFunction(() => /camera/i.test(document.querySelector('.view.on [data-status]').textContent));
    p.errors = p.errors.filter((e) => !/ERR_INTERNET_DISCONNECTED/.test(e));
  },

  async 'a new version waits for the next launch'(player) {
    let edition = '';
    const other = await serve(base + 1, (_, text) => text.replace(/const BUILD = '(\w+)'/, `const BUILD = '$1${edition}'`));
    const url = `http://localhost:${base + 1}/?test=1`;
    const caches = (page) => page.evaluate(async () => (await window.caches.keys()).filter((k) => k.startsWith('scrapball')));
    const p = await player({ url });
    await offlineReady(p.page);
    const [old] = await caches(p.page);
    edition = 'b';
    await p.page.evaluate(async () => {
      const r = await navigator.serviceWorker.getRegistration();
      await r.update();
      while (!r.waiting) await new Promise((ok) => setTimeout(ok, 50));
    });
    assert.ok((await caches(p.page)).includes(old), 'the running game keeps its files');
    await p.reload();
    assert.deepEqual(await caches(p.page), [`${old}b`]);
    other.closeAllConnections();
    other.close();
  },

  async 'turning the phone or leaving the app pauses'(player) {
    const p = await player();
    await start(p);
    await p.page.setViewportSize({ width: 390, height: 844 });
    await p.until((g) => g.paused, 'the pause');
    await p.shot('portrait');
    await p.page.setViewportSize({ width: 844, height: 390 });
    await p.tap('RESUME');
    await p.until((g) => !g.paused, 'play');
    await p.page.evaluate(() => scrapball.onhide());
    await p.until((g) => g.paused && g.menu === 'pause', 'the pause');
  },

  async 'link: near you, play, pause, drop, reconnect'(player) {
    const [host, guest] = await Promise.all([player(), player()]);
    await link(host, guest);
    await host.shot('link-host');
    await guest.shot('link-guest');
    const pitched = (g) => g.mode === 1 && (g.s.balls + g.s.strikes + g.s.outs > 0 || g.s.bases.some((b) => b >= 0));
    await Promise.all([play(host, pitched, 'a pitch, host'), play(guest, pitched, 'a pitch, guest')]);
    await same(host, guest);
    await guest.tap('Pause');
    await host.until((g) => g.paused, 'the host to pause too');
    assert.equal(await host.call('point', 'RESUME'), '', 'only the phone that paused can carry on');
    await guest.tap('RESUME');
    await host.until((g) => !g.paused, 'play again');
    await Promise.all([host.page.evaluate(() => bush.hangUp()), guest.page.evaluate(() => bush.hangUp())]);
    await host.page.evaluate(() => bush.onclose());
    await guest.page.evaluate(() => bush.onclose());
    const back = (g) => g.mode === 1 && !g.paused && g.menu === '';
    await host.shot('link-lost');
    await Promise.all([host.tap('RECONNECT'), guest.tap('RECONNECT')]);
    await Promise.all([host.until(back, 'host back', 25), guest.until(back, 'guest back', 25)]);
    await same(host, guest);
    guest.errors = guest.errors.filter((e) => !/409/.test(e)); // asking for the old code before the host reopens it
  },

  async 'link: scrap together, then a friend leaves'(player) {
    const [host, guest] = await Promise.all([player(), player()]);
    await link(host, guest);
    const s = (await host.peek()).s;
    await host.jump({ ...s, half: 1, inning: 2, grudge: 100, line: [[1, 0], [2]], score: [1, 2], phase: 'SCRAP' });
    await guest.until((g) => g.special === 'Scrap', 'the scrap on both');
    const brawl = async (p) => { for (let end = Date.now() + 40000; Date.now() < end && (await p.peek()).special === 'Scrap';) { await p.tap('TAP!').catch(() => {}); await sleep(250); } };
    await Promise.all([brawl(host), brawl(guest)]);
    await same(host, guest);
    assert.ok((await host.peek()).s.fired_side >= 0);
    await guest.page.close();
    await host.until((g) => g.menu === 'lost', 'the host to notice', 15);
    await host.tap('LET CPU PLAY');
    await host.until((g) => g.role === 0 && !g.paused, 'the CPU to step in');
  },

  async 'link: by code typed in, from another house'(player) {
    const [host, guest] = await Promise.all([player(), player({ ip: '198.51.100.7' })]);
    await host.tap('BUSH CONNECT');
    await host.page.tap('#do-host');
    await host.page.waitForFunction(() => /^[A-Z]{4}$/.test(document.getElementById('host-code').textContent));
    await host.shot('bush-host');
    const code = await host.page.textContent('#host-code');
    await guest.tap('BUSH CONNECT');
    await guest.shot('bush-menu');
    await guest.page.tap('#do-join');
    await guest.page.waitForFunction(() => /No games near/.test(document.getElementById('near-title').textContent));
    await guest.page.fill('#join-code', code.toLowerCase());
    await guest.page.tap('#join-form button[type=submit]');
    await linked(host, guest);
  },

  async 'link: two squares, no internet'(player) {
    // The camera is a drawing of whatever the other phone shows; the squares, reading and linking are real.
    const camera = () => {
      const c = Object.assign(document.createElement('canvas'), { width: 720, height: 540 });
      const g = c.getContext('2d');
      const seen = new Image();
      setInterval(() => { g.fillStyle = '#887'; g.fillRect(0, 0, 720, 540); if (seen.width) { g.translate(360, 270); g.rotate(0.12); g.drawImage(seen, -210, -210, 420, 420); g.resetTransform(); } }, 60);
      window.lookAt = (url) => { seen.src = url; };
      navigator.mediaDevices.getUserMedia = async () => c.captureStream(15);
    };
    // Closing the server is the "no internet" part: the test browser's own offline switch would also cut phone from phone.
    const gone = await serve(base + 2);
    const make = async () => {
      const p = await player({ url: null, permissions: ['camera'] });
      await p.page.addInitScript(camera);
      await p.open(`http://localhost:${base + 2}/?test=1`);
      await offlineReady(p.page);
      return p;
    };
    const [host, guest] = await Promise.all([make(), make()]);
    gone.closeAllConnections();
    gone.close();
    for (const p of [host, guest]) {
      await p.reload();
      await p.tap('BUSH CONNECT');
      await p.page.tap('#do-offline');
    }
    const show = async (from, to) => {
      await from.page.waitForFunction(() => document.querySelector('[data-view=show].on') && document.getElementById('show-square').dataset.text);
      await to.page.evaluate((url) => lookAt(url), await from.page.evaluate(() => document.getElementById('show-square').toDataURL()));
    };
    await host.page.tap('#off-host');
    await show(host, guest);
    await host.shot('bush-square');
    await guest.page.tap('#off-join');
    await sleep(300);
    await guest.shot('bush-scan');
    await show(guest, host);
    await host.page.tap('#show-next');
    await linked(host, guest);
    const pitched = (g) => g.mode === 1 && (g.s.balls + g.s.strikes + g.s.outs > 0 || g.s.bases.some((b) => b >= 0));
    await Promise.all([play(host, pitched, 'a pitch, host'), play(guest, pitched, 'a pitch, guest')]);
    await same(host, guest);
  },
};

const wanted = Object.entries(scenes).filter(([name]) => name.includes(process.argv[2] ?? ''));
const lanes = Number(process.env.LANES) || 2;
await Promise.all(Array.from({ length: lanes }, async () => {
  for (let next; (next = wanted.shift());) {
    const [name, scene] = next;
    const began = Date.now();
    const { player, players } = phones();
    try {
      await scene(player);
      assert.deepEqual(players.flatMap((p) => p.errors), [], 'the page reported errors');
      console.log(`ok   ${name} (${((Date.now() - began) / 1000).toFixed(0)}s)`);
    } catch (error) {
      process.exitCode = 1;
      console.log(`FAIL ${name}\n${error.stack}`);
      for (const [i, p] of players.entries()) await p.shot(`fail-${name.replace(/\W+/g, '-')}-${i}`).catch(() => {});
    }
    for (const p of players) await p.page.context().close();
  }
}));
await browser.close();
server.closeAllConnections();
server.close();
