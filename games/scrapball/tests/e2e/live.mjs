// Is the published game working? Opens the real web address on a phone-sized screen and throws a pitch.
// Usage: node tests/e2e/live.mjs   (set SITE to check a different address)
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { launch, PHONE, play, Player } from './helpers.mjs';

const site = process.env.SITE ?? 'https://gamecentral-scrapball.vercel.app/';
const shots = resolve(import.meta.dirname, 'screenshots');
mkdirSync(shots, { recursive: true });

const browser = await launch();
try {
  const page = await (await browser.newContext(PHONE)).newPage();
  const reply = await page.goto(site);
  // The host sometimes asks visitors to prove they are people. A robot cannot see the game then.
  assert.notEqual(reply.headers()['x-vercel-mitigated'], 'challenge', `${site} is there, but Vercel is blocking robots (Security Checkpoint), so this check cannot see the game`);
  assert.ok(reply.ok(), `${site} is not there (it answered ${reply.status()})`);
  const p = new Player(page, shots);
  await p.open(`${site}?test=1`);
  await p.tap('PLAY BALL');
  await p.tap('START GAME');
  await play(p, (g) => g.s && g.s.balls + g.s.strikes + g.s.outs + g.s.bat_index[0] > 0, 'the first pitch to count');
  await p.shot('live');
  assert.deepEqual(p.errors, [], 'the game reported errors');
  console.log('ok   the published game loads and a pitch counts');
} finally {
  await browser.close();
}
