// The dugout: the computer plays for you while you play four little games. The stars you win lift your bats next time up.
import * as R from './rules.js';

const W = 640, H = 420, INK = '#17110d', CREAM = '#f7ead0', GOLD = '#f0b429', RED = '#b43c22', TEAL = '#3b8294', FLOOR = '#7a5638';
const $ = (id) => document.getElementById(id), pick = (n) => Math.floor(Math.random() * n), { clamp } = R;

// Small drawings shared by the games. Everything has the same thick painted outline.
const disc = (g, x, y, r, c) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
const shape = (g, fill, draw, w = 6) => { g.beginPath(); draw(); g.lineJoin = 'round'; g.lineWidth = w; g.strokeStyle = INK; g.stroke(); g.fillStyle = fill; g.fill(); };
const limb = (g, pts, w, c) => { g.lineCap = g.lineJoin = 'round'; for (const [k, s] of [[w + 9, INK], [w, c]]) { g.lineWidth = k; g.strokeStyle = s; g.beginPath(); pts.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](...p)); g.stroke(); } };
const baseball = (g, x, y, r) => { shape(g, '#fffaf0', () => g.arc(x, y, r, 0, 7), 5); g.lineWidth = 2.5; g.strokeStyle = '#c0341d'; for (const s of [-1, 1]) { g.beginPath(); g.arc(x + s * r * 1.15, y, r * 0.95, s < 0 ? -0.8 : Math.PI - 0.8, s < 0 ? 0.8 : Math.PI + 0.8); g.stroke(); } };
const floor = (g) => { g.fillStyle = FLOOR; g.fillRect(0, 398, W, 22); g.fillStyle = INK; g.fillRect(0, 395, W, 5); };
// A club player from the side. swing runs from 0 (waiting) to 1 (all the way round).
function player(g, x, color, swing, bat = true) {
  limb(g, [[x - 14, 300], [x - 34, 352], [x - 30, 392]], 30, '#e9dcc0'); limb(g, [[x + 14, 300], [x + 40, 350], [x + 44, 392]], 30, '#e9dcc0');
  limb(g, [[x - 34, 393], [x - 14, 393]], 13, INK); limb(g, [[x + 40, 393], [x + 62, 393]], 13, INK);
  shape(g, CREAM, () => g.roundRect(x - 38, 186, 76, 122, 26)); g.fillStyle = color; g.fillRect(x - 35, 238, 70, 12);
  const a = -2.2 + swing * 2.5, hx = x + 26 + swing * 36, hy = 214 + swing * 12;
  if (bat) limb(g, [[hx, hy], [hx + Math.cos(a) * 118, hy + Math.sin(a) * 118]], 15, '#d9a65a');
  limb(g, [[x + 6, 210], [x + 20 + swing * 10, 238], [hx, hy]], 20, color);
  shape(g, '#d99e73', () => g.arc(x + 4, 146, 38, 0, 7)); disc(g, x + 24, 142, 5, INK); limb(g, [[x + 22, 164], [x + 34, 161]], 1, INK);
  shape(g, color, () => { g.arc(x + 2, 136, 41, Math.PI, 0); g.closePath(); }); shape(g, color, () => g.roundRect(x + 24, 128, 44, 12, 6), 5);
}
const cap = (g, x, y, c) => { shape(g, c, () => g.ellipse(x, y + 28, 92, 20, 0, 0, 7), 7); shape(g, c, () => { g.moveTo(x - 66, y + 24); g.bezierCurveTo(x - 66, y - 74, x + 66, y - 74, x + 66, y + 24); g.quadraticCurveTo(x, y + 44, x - 66, y + 24); }, 7); g.strokeStyle = '#0003'; g.lineWidth = 4; g.beginPath(); g.moveTo(x, y - 48); g.lineTo(x, y + 32); g.stroke(); disc(g, x, y - 50, 8, GOLD); };

// Each game has rounds and a score, and answers to press, drag and lift. hint() tells the play test where to press.
const teeToss = (color, say) => {
  const FALLS = [1.15, 0.95, 1.05, 0.8, 0.7], BAND = 248, CLOSE = 0.075; let n = 0, t = -0.9, swung = false, hit = -1;
  const right = () => FALLS[n] * Math.sqrt(BAND / 450), y = () => 450 * clamp(t / FALLS[n], 0, 1) ** 2;
  return {
    how: 'Tap as the ball drops through the blue band', rounds: 5, score: 0,
    step(dt) { t += dt; if (t > FALLS[n] + 0.35) { swung = false; hit = -1; t = -0.55; if (++n === 5) { n = 4; this.over = true; } } },
    press() { if (swung || t < 0) return; swung = true; const off = t - right(); if (Math.abs(off) <= CLOSE) { this.score++; hit = t; say('CRACK!', 'crack'); } else say(off < 0 ? 'EARLY' : 'LATE', 'off'); },
    hint: () => (!swung && t > right() - 0.03 && t < right() + CLOSE ? [320, 200] : null),
    draw(g) {
      const v = (2 * BAND) / right(); g.fillStyle = `${TEAL}99`; g.fillRect(300, BAND - v * CLOSE, 190, v * CLOSE * 2); g.fillStyle = CREAM; g.fillRect(300, BAND - 2, 190, 5);
      floor(g); player(g, 190, color, swung ? Math.min(1, hit >= 0 ? (t - hit) * 9 + 0.5 : 1) : 0);
      shape(g, '#d99e73', () => g.roundRect(368, -20, 54, 40, 14));
      if (hit >= 0) { const k = t - hit; if (k < 0.12) for (let i = 0; i < 8; i++) limb(g, [[395 + Math.cos(i * 0.785) * 30, BAND + Math.sin(i * 0.785) * 30], [395 + Math.cos(i * 0.785) * 58, BAND + Math.sin(i * 0.785) * 58]], 5, GOLD); baseball(g, 395 + k * 1500, BAND - k * 700, 19); } else baseball(g, 395, t < 0 ? 30 : Math.max(30, y()), 19);
    },
  };
};
const pineTar = (color, say) => {
  const LONG = 9, NEAR = 52; let clock = 0, x = 320, held = false, on = 0, used = 0, rub = 0;
  const mark = () => 320 + 205 * Math.sin(clock * 1.5 + clock * clock * 0.06);
  return {
    how: 'Hold the rag and follow the gold mark, side to side', rounds: 5, score: 0,
    step(dt) { clock += dt; if (clock < 1.2) return; used += dt; if (held && Math.abs(x - mark()) < NEAR) { on += dt; if ((rub -= dt) <= 0) { rub = 0.3; say('', 'tick'); } } this.score = Math.min(5, Math.floor(((on / LONG) * 5) / 0.85)); if (used >= LONG) this.over = true; },
    press(px) { held = true; x = clamp(px, 60, 580); }, drag(px) { x = clamp(px, 60, 580); }, lift() { held = false; },
    hint: () => [mark(), 230],
    draw(g) {
      shape(g, '#d9a65a', () => { g.moveTo(-10, 196); g.lineTo(560, 212); g.quadraticCurveTo(612, 200, 612, 236); g.quadraticCurveTo(612, 272, 560, 256); g.lineTo(-10, 272); }, 8);
      g.globalAlpha = 0.3 + on / 14; g.fillStyle = '#3a2210'; g.fillRect(70, 203, 480, 60); g.globalAlpha = 1;
      const m = mark(), good = held && Math.abs(x - m) < NEAR; g.lineWidth = 8; g.strokeStyle = good ? GOLD : CREAM; g.strokeRect(m - NEAR, 160, NEAR * 2, 140);
      shape(g, RED, () => { g.moveTo(x - 46, 190); g.quadraticCurveTo(x, 168, x + 46, 192); g.lineTo(x + 40, 282); g.quadraticCurveTo(x + 6, 262, x - 40, 286); }, 7); shape(g, '#d99e73', () => g.roundRect(x - 30, 208, 60, 44, 20));
      g.fillStyle = INK; g.fillRect(40, 366, 560, 22); g.fillStyle = TEAL; g.fillRect(44, 370, 552 * clamp(1 - used / LONG, 0, 1), 14);
    },
  };
};
const seedSpit = (color, say) => {
  const MOUTH = [232, 160], RIM = 330, CUPS = [470, 390, 560, 340, 510], down = []; let n = 0, aim = null, seed = null, rest = 0, v = [0, 0];
  const cup = () => CUPS[Math.min(n, 4)], throwTo = ([x, y]) => { const a = (x - MOUTH[0]) * 2.2, b = (y - MOUTH[1]) * 2.2, k = Math.min(1, 900 / Math.max(1, Math.hypot(a, b))); return [a * k, b * k]; };
  const husk = (g, x, y, turn) => { g.save(); g.translate(x, y); g.rotate(turn); shape(g, CREAM, () => g.ellipse(0, 0, 11, 6, 0, 0, 7), 5); g.restore(); };
  return {
    how: 'Drag to aim, let go to spit. Get it in the cup', rounds: 5, score: 0,
    step(dt) {
      if (rest > 0) { if ((rest -= dt) <= 0) { seed = null; if (++n === 5) this.over = true; } return; }
      if (!seed) return;
      const y0 = seed[1]; v[1] += 900 * dt; seed[0] += v[0] * dt; seed[1] += v[1] * dt;
      if (y0 < RIM && seed[1] >= RIM && Math.abs(seed[0] - cup()) < 38) { this.score++; say('PLINK!', 'good'); rest = 0.5; seed = null; } else if (seed[1] > 396 || seed[0] > W + 20 || seed[0] < -20) { down.push([seed[0], 392]); say(seed[0] < cup() ? 'SHORT' : 'LONG', 'off'); rest = 0.5; seed = null; }
    },
    press(x, y) { this.drag(x, y); }, drag(x, y) { if (!seed && rest <= 0) aim = [x, y]; }, lift() { if (aim && !seed && rest <= 0) { v = throwTo(aim); seed = MOUTH.slice(); say('', 'tick'); } aim = null; },
    hint: () => { if (seed || rest > 0) return null; const up = 300, air = (up + Math.sqrt(up * up + 1800 * (RIM - MOUTH[1]))) / 900; return [MOUTH[0] + (cup() - MOUTH[0]) / air / 2.2, MOUTH[1] - up / 2.2]; },
    draw(g) {
      floor(g); player(g, 170, color, 0, false); for (const [x, y] of down) husk(g, x, y, x);
      const x = cup(); shape(g, RED, () => { g.moveTo(x - 40, RIM); g.lineTo(x + 40, RIM); g.lineTo(x + 28, 396); g.lineTo(x - 28, 396); g.closePath(); }, 7); g.fillStyle = CREAM; g.fillRect(x - 35, RIM + 14, 70, 12);
      if (aim) { const [a, b] = throwTo(aim); for (let i = 1; i < 8; i++) { const t = i * 0.055; disc(g, MOUTH[0] + a * t, MOUTH[1] + b * t + 450 * t * t, 7 - i * 0.5, INK); } }
      if (seed) husk(g, seed[0], seed[1], seed[0] * 0.05);
    },
  };
};
const capShuffle = (color, say) => {
  const PLACES = [120, 320, 520], SWAPS = [4, 6, 8], PACE = [0.44, 0.33, 0.25], where = [0, 1, 2], ball = pick(3); let n = 0, now = 'look', t = 0, swap = [0, 1], done = 0, chose = -1;
  const smooth = (a, b, v) => { const k = clamp((v - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
  const next = () => { const still = pick(3); swap = [(still + 1) % 3, (still + 2) % 3]; say('', 'tick'); };
  return {
    how: 'Keep your eye on the ball, then tap its cap', rounds: 3, score: 0,
    step(dt) {
      t += dt;
      if (now === 'look' && t > 1.1) { now = 'mix'; t = done = 0; next(); } else if (now === 'mix' && t > PACE[n]) { [where[swap[0]], where[swap[1]]] = [where[swap[1]], where[swap[0]]]; t = 0; if (++done === SWAPS[n]) now = 'pick'; else next(); } else if (now === 'show' && t > 1.1) { t = 0; chose = -1; now = 'look'; if (++n === 3) { n = 2; this.over = true; } }
    },
    press(x) { if (now !== 'pick') return; const c = where.findIndex((p) => Math.abs(x - PLACES[p]) < 95); if (c < 0) return; chose = c; now = 'show'; t = 0; if (c === ball) this.score++; say(c === ball ? 'FOUND IT!' : 'NOPE', c === ball ? 'good' : 'off'); },
    hint: () => (now === 'pick' ? [PLACES[where[ball]], 280] : null),
    draw(g) {
      g.fillStyle = FLOOR; g.fillRect(0, 330, W, 90); g.fillStyle = INK; g.fillRect(0, 327, W, 6);
      const lift = now === 'look' ? smooth(0, 0.2, t) * (1 - smooth(0.75, 1, t)) : now === 'show' ? smooth(0, 0.2, t) : 0;
      if (lift > 0 || this.over) baseball(g, PLACES[where[ball]], 318, 24);
      for (let c = 0; c < 3; c++) { let x = PLACES[where[c]], y = 292; const i = now === 'mix' ? swap.indexOf(c) : -1; if (i >= 0) { const k = smooth(0, 1, t / PACE[n]); x += (PLACES[where[swap[1 - i]]] - x) * k; y += Math.sin(k * Math.PI) * (i ? -42 : 42); } if (c === ball || c === chose) y -= lift * 110; cap(g, x, y, color); }
    },
  };
};
const GAMES = [teeToss, pineTar, seedSpit, capShuffle];
// Good tries to stars. All of them earns three.
export const stars = (score, rounds) => clamp(score - rounds + 3, +(score * 2 >= rounds), 3);

export class Dugout {
  constructor(game) {
    this.game = game; this.box = $('dugout'); this.canvas = $('drill'); this.g = this.canvas.getContext('2d'); this.g.scale(2, 2);
    const at = (e) => { const r = this.canvas.getBoundingClientRect(); return [((e.clientX - r.left) / r.width) * W, ((e.clientY - r.top) / r.height) * H]; }; let finger = null;
    const tell = (what, e) => { if (this.now && !this.now.over && !this.game.paused) this.now[what]?.(...at(e)); };
    this.canvas.addEventListener('pointerdown', (e) => { if (finger !== null) return; finger = e.pointerId; this.canvas.setPointerCapture(finger); tell('press', e); });
    this.canvas.addEventListener('pointermove', (e) => { if (e.pointerId === finger) tell('drag', e); });
    for (const up of ['pointerup', 'pointercancel']) this.canvas.addEventListener(up, (e) => { if (e.pointerId === finger) { finger = null; tell('lift', e); } });
  }
  get open() { return !this.box.hidden; }
  show(practice = false) { this.practice = practice; this.box.hidden = false; this.box.classList.toggle('practice', practice); document.body.classList.toggle('dugout', true); this.now = null; this.news(); this.menu(); }
  hide() { this.box.hidden = true; document.body.classList.remove('dugout'); this.now = null; }
  // The score and the last play, in the corner over the real game.
  news() {
    const { s, me } = this.game; if (!this.open) return;
    $('dug-news').textContent = this.practice ? 'Just for fun. Nothing counts.' : `${R.club(s, 0).abbr} ${s.score[0]}, ${R.club(s, 1).abbr} ${s.score[1]}. ${s.half ? 'Bottom' : 'Top'} of ${s.inning}, ${s.outs} out. ${s.lastPlay}`;
    $('dug-leave').textContent = this.practice ? 'Done' : s.phase === R.BREAK ? 'Up to bat' : s.half === me ? 'Grab a bat' : 'Take the field';
  }
  menu() {
    const { s, me } = this.game; this.which = -1; this.canvas.hidden = true;
    $('dug-how').textContent = this.practice ? 'Pick a game to practise.' : 'Win stars to boost your bats next time up. One try each.';
    $('drills').innerHTML = R.DRILLS.map(([name, stat], i) => { const done = !this.practice && s.drills[me][i]; return `<button data-act="drill" data-value="${i}" class="plate ${done ? '' : 'gold'}" ${done ? 'disabled' : ''}>${name}<small>${done ? `${'★'.repeat(s.buffs[me][i])}${'☆'.repeat(3 - s.buffs[me][i])}` : `helps ${stat}`}</small></button>`; }).join('');
  }
  play(i) {
    this.which = i; this.canvas.hidden = false; $('drills').innerHTML = '';
    this.now = GAMES[i](R.clubs[this.game.s?.clubs[this.game.me] ?? this.game.pick.you].color, (text, noise) => { if (text) { this.word = text; this.till = 0.7; } this.game.sound.play(noise, 0.7); });
    this.word = ''; this.till = 0; this.end = 0; $('dug-how').textContent = this.now.how;
  }
  update(dt) {
    const { now, g } = this;
    if (!now || !this.open) return;
    if (!now.over) now.step(dt); else if (!this.end) { this.end = 1.2; const won = stars(now.score, now.rounds); this.word = ['NO LUCK', 'NOT BAD', 'NICE!', 'PERFECT!'][won]; this.till = 9; this.game.sound.play(won > 2 ? 'rally' : won ? 'good' : 'off'); } else if ((this.end -= dt) <= 0) { this.now = null; this.game.earned(this.which, stars(now.score, now.rounds)); this.menu(); return; }
    this.till -= dt;
    g.fillStyle = '#d8c79c'; g.fillRect(0, 0, W, H); now.draw(g);
    for (let i = 0; i < now.rounds; i++) { disc(g, W - 30 - (now.rounds - 1 - i) * 34, 34, 13, INK); disc(g, W - 30 - (now.rounds - 1 - i) * 34, 34, 9, i < now.score ? GOLD : CREAM); }
    if (this.till > 0) { g.font = '58px "Bowlby One", sans-serif'; g.textAlign = 'center'; g.lineJoin = 'round'; g.lineWidth = 16; g.strokeStyle = CREAM; g.strokeText(this.word, W / 2, 112); g.fillStyle = RED; g.fillText(this.word, W / 2, 112); }
  }
}
