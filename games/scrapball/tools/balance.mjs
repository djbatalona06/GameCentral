// Is it still fair? The computer plays both sides: every club against every other, then each shop player added to every club.
// node tools/balance.mjs [games per pairing, default 36]
import { availableParallelism } from 'node:os';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { SIGNED, clubs, shop } from '../src/rules.js';
import { playGame } from '../tests/cpu.js';

const IDS = Object.keys(clubs), EACH = +process.argv[2] || 36, SOME = Math.ceil(EACH / 3), OPEN = [0.43, 0.54], LIFT = 0.06;
const value = (p) => p.power + p.contact + (p.speed + p.glove + p.arm) / 3;
// Where a player from the shop helps the most: instead of the weakest starter.
const spot = (id) => { const all = clubs[id].lineup.map(value); return all.indexOf(Math.min(...all)); };
if (isMainThread) {
  const jobs = [];
  for (const home of IDS) for (const away of IDS) if (home !== away) for (let who = -1; who < shop.players.length; who++) jobs.push([home, away, who]);
  const n = Math.max(1, availableParallelism() >> 1), wins = {}, club = Object.fromEntries(IDS.map((id) => [id, [0, 0]]));
  await Promise.all(Array.from({ length: n }, (_, i) => new Promise((ok, no) => {
    const w = new Worker(new URL(import.meta.url), { workerData: jobs.filter((_, j) => j % n === i), argv: [EACH] });
    w.on('error', no).on('exit', ok).on('message', ([home, away, who, won, some]) => {
      wins[who] = (wins[who] ?? 0) + some;
      if (who < 0) { club[home][0] += won; club[away][0] += EACH - won; club[home][1] += EACH; club[away][1] += EACH; }
    });
  })));
  let bad = 0; const pct = (x) => `${(x * 100).toFixed(1)}%`, say = (name, x, ok, more = '') => { bad += !ok; console.log(name.padEnd(14), pct(x), more, ok ? '' : '  <-- OUT OF RANGE'); };
  for (const id of IDS) { const x = club[id][0] / club[id][1], luck = 1 / Math.sqrt(club[id][1]); say(id, x, x >= OPEN[0] - luck && x <= OPEN[1] + luck); } // luck: two standard errors
  const all = SOME * 56; console.log(`\nhome side wins ${pct(wins[-1] / all)} as they are; with a shop player instead of the weakest starter:`);
  shop.players.forEach((p, i) => { const x = wins[i] / all, up = x - wins[-1] / all; say(p.name, x, Math.abs(up) <= LIFT, `(${up < 0 ? '' : '+'}${(up * 100).toFixed(1)})`); });
  process.exitCode = bad ? 1 : 0;
} else for (const [home, away, who] of workerData) {
  let won = 0; const nine = [0, 1, 2, 3, 4, 5, 6, 7, 8]; if (who >= 0) nine[spot(home)] = SIGNED + who;
  let some = 0; // the same seeds with and without the new player
  for (let g = 0; g < (who < 0 ? EACH : SOME); g++) { const { s } = playGame((IDS.indexOf(home) * 8 + IDS.indexOf(away)) * 1000 + g * 7919 + 3, away, home, null, { nine }), us = s.score[1] > s.score[0]; won += us; some += us && g < SOME; }
  parentPort.postMessage([home, away, who, won, some]);
}
