// Shared by the tests and tools/balance.mjs.
import assert from 'node:assert/strict';
import * as R from '../src/rules.js';
import { LivePlay } from '../src/live.js';

// Computer against computer until somebody wins.
export function playGame(seed, away, home, log, more) {
  const s = R.newMatch({ seed, away, home, humans: [false, false], ...more });
  const stats = { pitches: 0, scraps: 0, homers: 0, dirty: 0, longest: 0 };
  for (let guard = 0; s.phase !== R.OVER; guard++) {
    assert.ok(guard < 3000, 'the game ends');
    if (s.phase === R.BREAK) { R.leaveBreak(s); continue; }
    if (s.phase === R.SCRAP) { stats.scraps++; R.finishScrap(s, R.scrapScore([0, 0, 0], R.scrapCpu(s)).winner === 0 ? 0 : 1); continue; }
    const p = R.cpuPitch(s);
    if (p.load) R.loadUp(s);
    const from = R.cpuSteal(s), f = R.deliver(s, p.type, [p.x, p.y], p.error, p.power), out = R.plate(s, f, R.cpuBat(s, f), from);
    let events = out.events;
    if (out.call === 'in_play') {
      const live = new LivePlay(s, out.contact, from);
      while (!live.over) live.step();
      live.close();
      stats.longest = Math.max(stats.longest, live.time);
      events = R.finishLive(s, live);
    }
    stats.pitches++;
    stats.homers += events.some((e) => e.e === 'home_run');
    stats.dirty += events.some((e) => e.e === 'lean' || e.e === 'takeout');
    R.afterPlay(s, events);
    assert.ok(s.outs <= 3 && s.balls < 4 && s.strikes < 3, 'the count is legal');
    log?.push(`${s.rng} ${out.call} ${events.map((e) => e.e).join(',')} ${s.score.join('-')} ${s.bases.join(',')} ${s.outs}`);
  }
  for (const side of [0, 1]) assert.equal(s.line[side].reduce((a, b) => a + b, 0), s.score[side], 'the line score adds up');
  assert.notEqual(s.score[0], s.score[1], 'no ties');
  return { s, ...stats };
}
