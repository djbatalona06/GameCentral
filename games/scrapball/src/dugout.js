// The dugout, while your side bats. All nine hitters stand in their batting order: tap one to call them up.
// Four little games are played right there, by whoever is up, and the stars they win last until the half is over.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import * as R from './rules.js';
import { batShape } from './people.js';

const { clamp } = R, $ = (id) => document.getElementById(id), pick = (n) => Math.floor(Math.random() * n), V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const GOLD = '#f0b429', CREAM = '#f7ead0', RED = '#b43c22', TAR = '#1d120a', LINE = -13, WIDE = 28; // LINE: how far behind the games the hitters wait. WIDE: the view of all nine
const smooth = (a, b, v) => { const k = clamp((v - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
const mat = (color, more) => new THREE.MeshStandardMaterial({ color, roughness: 0.6, ...more });
const glow = (color, opacity = 1) => new THREE.MeshBasicMaterial({ color, transparent: opacity < 1, opacity });
const tube = (r0, r1, h, sides = 20) => new THREE.CylinderGeometry(r1, r0, h, sides);
const ringShape = (r, w = 0.05) => new THREE.TorusGeometry(r, w, 8, 32);
const capShape = () => mergeGeometries([new THREE.SphereGeometry(0.84, 22, 12, 0, 7, 0, 1.57), tube(0.8, 0.74, 0.08, 20).scale(1, 1, 1.2).translate(0, 0.04, 0.5)].map((g) => g.toNonIndexed()));

// Each game is a small set of rules in its own flat picture, 640 by 420, plus a build() that stands it up in the dugout and a draw() that moves it.
// scale and base turn that picture into feet. hint() tells the play test where to press.
const teeToss = (say) => {
  const FALLS = [1.15, 0.95, 1.05, 0.8, 0.7], BAND = 248, CLOSE = 0.075; let n = 0, t = -0.9, swung = false, hit = -1;
  const right = () => FALLS[n] * Math.sqrt(BAND / 450), y = () => 450 * clamp(t / FALLS[n], 0, 1) ** 2;
  return {
    how: 'Tap as the ball drops through the gold rings', rounds: 5, score: 0, scale: 42, base: 396, view: [[0.6, 5.4, 15], [0.6, 4.1, 0], 34],
    step(dt) { t += dt; if (t > FALLS[n] + 0.75) { swung = false; hit = -1; t = -0.55; if (++n === 5) { n = 4; this.over = true; } } },
    press() { if (swung || t < 0) return; swung = true; this.actor.play('swing', { then: 'waggle' }); const off = t - right(); if (Math.abs(off) <= CLOSE) { this.score++; hit = t; say('CRACK!', 'crack'); } else say(off < 0 ? 'EARLY' : 'LATE', off < 0 ? 'whoosh' : 'off'); },
    hint: () => (!swung && t > right() - 0.03 && t < right() + CLOSE ? [320, 200] : null),
    build(d) {
      const way = this.way = this.actor.hand === 'L' ? -1 : 1, x = this.x = 1.15 * way, high = d.up(BAND);
      d.stand(this.actor, 0, -4.7, 0); this.actor.base = 'waggle'; this.actor.bat.visible = true;
      d.add(tube(0.55, 0.45, 0.2), mat('#24413c'), x, 0.1, 0); d.add(tube(0.12, 0.09, high - 0.5), mat('#17130f'), x, (high - 0.5) / 2 + 0.2, 0);
      this.rings = [-1, 1].map(() => { const r = d.add(ringShape(0.62), glow(GOLD), x, high, 0); r.rotation.x = Math.PI / 2; return r; });
      this.ball = d.add(new THREE.SphereGeometry(0.24, 18, 12), mat('#fffaf0', { emissive: '#fff4dc', emissiveIntensity: 0.3 }), x, 9, 0);
    },
    draw(d) {
      const v = (2 * BAND) / right(), k = hit < 0 ? -1 : t - hit - 0.09;
      this.rings.forEach((r, i) => { r.position.y = d.up(BAND) + ((i * 2 - 1) * v * CLOSE) / this.scale; });
      if (k < 0) this.ball.position.set(this.x, Math.max(0.24, hit < 0 ? d.up(t < 0 ? 30 : Math.max(30, y())) - Math.max(0, t - FALLS[n]) * 6 : d.up(BAND)), 0);
      else this.ball.position.set(this.x + this.way * 62 * k, d.up(BAND) + 34 * k - 16 * k * k, -36 * k); // off it goes, over the bullpen
    },
  };
};
const pineTar = (say) => {
  const LONG = 9, NEAR = 52; let clock = 0, x = 320, held = false, on = 0, used = 0, rub = 0;
  const mark = () => 320 + 205 * Math.sin(clock * 1.5 + clock * clock * 0.06), good = () => held && Math.abs(x - mark()) < NEAR;
  return {
    how: 'Hold the rag and follow the gold ring along the bat', rounds: 5, score: 0, scale: 120, base: 230 + 4.3 * 120, view: [[0, 5.6, 9.5], [0, 4.7, 0], 34],
    step(dt) { clock += dt; if (clock < 1.2) return; used += dt; if (good()) { on += dt; if ((rub -= dt) <= 0) { rub = 0.3; say('', 'tick'); } } this.score = Math.min(5, Math.floor(((on / LONG) * 5) / 0.85)); if (used >= LONG) this.over = true; },
    press(px) { held = true; x = clamp(px, 60, 580); }, drag(px) { x = clamp(px, 60, 580); }, lift() { held = false; },
    hint: () => [mark(), 230],
    build(d) {
      const y = 4.3; d.stand(this.actor, 0, -1.9, 0); this.actor.base = 'idle'; this.actor.bat.visible = false;
      const bat = d.add(batShape().clone().translate(0, -1.2, 0), this.actor.bat.material, 0, y, 0); bat.rotation.z = Math.PI / 2; bat.scale.setScalar(1.45);
      this.tar = d.add(tube(0.2, 0.17, 3.1), mat(TAR, { transparent: true, opacity: 0, roughness: 0.25 }), -0.1, y, 0); this.tar.rotation.z = Math.PI / 2;
      this.ring = d.add(ringShape(0.5, 0.055), glow(CREAM), 0, y, 0); this.ring.rotation.y = Math.PI / 2;
      this.rag = d.add(tube(0.29, 0.31, 0.62, 10), mat(RED, { roughness: 1 }), 0, y, 0); this.rag.rotation.z = Math.PI / 2;
      this.actor.grab.l = d.world(1.75, y, -0.05);
    },
    draw(d) {
      const at = d.along(x); this.rag.position.x = at; this.rag.rotation.x = held ? used * 14 : 0; this.actor.grab.r = d.world(at, this.rag.position.y, -0.12);
      this.ring.position.x = d.along(mark()); this.ring.material.color.set(good() ? GOLD : CREAM); this.ring.scale.setScalar(good() ? 1.12 : 1); this.tar.material.opacity = 0.15 + (on / LONG) * 0.8;
    },
  };
};
const seedSpit = (say) => {
  const MOUTH = [232, 160], RIM = 330, CUPS = [470, 390, 560, 340, 510]; let n = 0, aim = null, seed = null, rest = 0, v = [0, 0];
  const cup = () => CUPS[Math.min(n, 4)], throwTo = ([x, y]) => { const a = (x - MOUTH[0]) * 2.2, b = (y - MOUTH[1]) * 2.2, k = Math.min(1, 900 / Math.max(1, Math.hypot(a, b))); return [a * k, b * k]; };
  return {
    how: 'Drag to aim, let go to spit. Get it in the cup', rounds: 5, score: 0, scale: 38, base: 396, view: [[1, 5.2, 15.5], [1, 3.9, 0], 34],
    step(dt) {
      if (rest > 0) { if ((rest -= dt) <= 0) { seed = null; if (++n === 5) this.over = true; } return; }
      if (!seed) return;
      const y0 = seed[1]; v[1] += 900 * dt; seed[0] += v[0] * dt; seed[1] += v[1] * dt;
      if (y0 < RIM && seed[1] >= RIM && Math.abs(seed[0] - cup()) < 38) { this.score++; say('PLINK!', 'good'); rest = 0.5; seed = null; } else if (seed[1] > 396 || seed[0] > 660 || seed[0] < -20) { this.drop = seed[0]; say(seed[0] < cup() ? 'SHORT' : 'LONG', 'off'); rest = 0.5; seed = null; }
    },
    press(x, y) { this.drag(x, y); }, drag(x, y) { if (!seed && rest <= 0) aim = [x, y]; }, lift() { if (aim && !seed && rest <= 0) { v = throwTo(aim); seed = MOUTH.slice(); this.actor.play('spit'); say('', 'tick'); } aim = null; },
    hint: () => { if (seed || rest > 0) return null; const up = 300, air = (up + Math.sqrt(up * up + 1800 * (RIM - MOUTH[1]))) / 900; return [MOUTH[0] + (cup() - MOUTH[0]) / air / 2.2, MOUTH[1] - up / 2.2]; },
    build(d) {
      d.stand(this.actor, d.along(MOUTH[0]) - 1, 0, Math.PI / 2); this.actor.base = 'idle'; this.actor.bat.visible = false;
      this.husk = new THREE.SphereGeometry(0.17, 10, 6).scale(1.5, 0.8, 0.7); this.shell = mat(CREAM);
      const deep = d.up(RIM); this.cup = d.add(mergeGeometries([tube(0.72, 1, deep, 24).translate(0, deep / 2, 0), ringShape(1, 0.07).rotateX(Math.PI / 2).translate(0, deep, 0).toNonIndexed()].map((g) => (g.index ? g.toNonIndexed() : g))), mat(RED), 0, 0, 0);
      d.add(new THREE.CircleGeometry(0.9, 24).rotateX(-Math.PI / 2), glow('#120a06'), 0, deep + 0.01, 0, this.cup);
      this.dots = Array.from({ length: 7 }, (_, i) => d.add(new THREE.SphereGeometry(0.15 - i * 0.012, 8, 6), glow(CREAM), 0, -9, 0));
      this.seed = d.add(this.husk, this.shell, 0, -9, 0);
    },
    draw(d) {
      this.cup.position.x += (d.along(cup()) - this.cup.position.x) * (seed || rest > 0 ? 0 : 0.2);
      const [a, b] = aim ? throwTo(aim) : [0, 0]; this.dots.forEach((dot, i) => { const t = (i + 1) * 0.055; dot.visible = !!aim; dot.position.set(d.along(MOUTH[0] + a * t), d.up(MOUTH[1] + b * t + 450 * t * t), 0); });
      this.seed.visible = !!seed; if (seed) { this.seed.position.set(d.along(seed[0]), d.up(seed[1]), 0); this.seed.rotation.z = -seed[0] * 0.05; }
      if (this.drop !== undefined) { d.add(this.husk, this.shell, d.along(this.drop), 0.1, 0).rotation.y = this.drop; this.drop = undefined; }
    },
  };
};
const capShuffle = (say) => {
  const PLACES = [120, 320, 520], SWAPS = [4, 6, 8], PACE = [0.44, 0.33, 0.25], TOP = 3.1, where = [0, 1, 2], ball = pick(3); let n = 0, now = 'look', t = 0, swap = [0, 1], done = 0, chose = -1;
  const next = () => { const still = pick(3); swap = [(still + 1) % 3, (still + 2) % 3]; say('', 'tick'); };
  return {
    how: 'Keep your eye on the ball, then tap its cap', rounds: 3, score: 0, scale: 84, base: 292 + (TOP + 0.5) * 84, view: [[0, 8.2, 11.5], [0, 3.9, 0], 34],
    step(dt) {
      t += dt;
      if (now === 'look' && t > 1.1) { now = 'mix'; t = done = 0; next(); } else if (now === 'mix' && t > PACE[n]) { [where[swap[0]], where[swap[1]]] = [where[swap[1]], where[swap[0]]]; t = 0; if (++done === SWAPS[n]) now = 'pick'; else next(); } else if (now === 'show' && t > 1.1) { t = 0; chose = -1; now = 'look'; if (++n === 3) { n = 2; this.over = true; } }
    },
    press(x) { if (now !== 'pick') return; const c = where.findIndex((p) => Math.abs(x - PLACES[p]) < 95); if (c < 0) return; chose = c; now = 'show'; t = 0; if (c === ball) this.score++; say(c === ball ? 'FOUND IT!' : 'NOPE', c === ball ? 'good' : 'off'); },
    hint: () => (now === 'pick' ? [PLACES[where[ball]], 280] : null),
    build(d) {
      d.stand(this.actor, 0, -2.5, 0); this.actor.base = 'idle'; this.actor.bat.visible = false;
      d.add(new THREE.BoxGeometry(7.6, 0.25, 2.9), mat('#8a5a2c'), 0, TOP - 0.13, 0); for (const [x, z] of [[-3.5, -1.2], [3.5, -1.2], [-3.5, 1.2], [3.5, 1.2]]) d.add(new THREE.BoxGeometry(0.25, TOP - 0.2, 0.25), mat('#5b4630'), x, (TOP - 0.2) / 2, z);
      this.ball = d.add(new THREE.SphereGeometry(0.34, 18, 12), mat('#fffaf0'), 0, TOP + 0.34, 0);
      const shape = capShape(), cloth = mat(this.actor.kit.cap, { side: THREE.DoubleSide }); this.caps = where.map(() => d.add(shape, cloth, 0, TOP, 0));
    },
    draw(d) {
      const held = []; this.ball.position.x = d.along(PLACES[where[ball]]);
      this.caps.forEach((cap, c) => {
        let x = d.along(PLACES[where[c]]), z = 0; const i = now === 'mix' ? swap.indexOf(c) : -1;
        if (i >= 0) { const k = smooth(0, 1, t / PACE[n]); x += (d.along(PLACES[where[swap[1 - i]]]) - x) * k; z = Math.sin(k * Math.PI) * (i ? -0.95 : 0.95); held.push([x, z]); }
        // Flipped up in the air, over once, and back down where it was.
        const flip = c === ball || c === chose ? (now === 'look' && !this.over ? smooth(0, 0.3, t) * (1 - smooth(0.7, 1, t)) : now === 'show' ? smooth(0, 0.35, t) * (1 - smooth(0.75, 1.1, t)) : +!!this.over) : 0;
        cap.position.set(x, TOP + flip * 2.1, z - flip * 0.5); cap.rotation.x = now === 'show' && flip ? smooth(0, 1.1, t) * Math.PI * 2 : -flip * 0.7;
      });
      const rest = [[-1.6, -1.3], [1.6, -1.3]], [l, r] = held.length ? held.toSorted((a, b) => b[0] - a[0]) : rest.toReversed(); this.actor.grab.l = d.world(l[0], TOP + (held.length ? 0.8 : 0.1), l[1]); this.actor.grab.r = d.world(r[0], TOP + (held.length ? 0.8 : 0.1), r[1]);
    },
  };
};
const GAMES = [teeToss, pineTar, seedSpit, capShuffle];
// Good tries to stars. All of them earns three.
export const stars = (score, rounds) => clamp(score - rounds + 3, +(score * 2 >= rounds), 3);

export class Dugout {
  constructor(game) {
    this.game = game; this.box = $('dugout'); this.stage = new THREE.Group(); game.view.scene.add(this.stage); this.room = this.build(); game.view.scene.add(this.room); this.nine = []; this.now = null; this.practice = false;
    let finger = null; const ray = new THREE.Raycaster(), wall = new THREE.Plane(), hit = V();
    // Where a finger is in the flat picture the game thinks in: straight through the glass onto the wall the game stands on.
    const at = (e) => { ray.setFromCamera({ x: (e.clientX / innerWidth) * 2 - 1, y: 1 - (e.clientY / innerHeight) * 2 }, game.view.camera); wall.setFromNormalAndCoplanarPoint(V(0, 0, 1).applyAxisAngle(V(0, 1, 0), this.turn), this.stage.position); if (!ray.ray.intersectPlane(wall, hit)) return null; const p = this.stage.worldToLocal(hit); return [320 + p.x * this.now.scale, this.now.base - p.y * this.now.scale]; };
    const tell = (what, e) => { if (!this.now || this.now.over || game.paused) return; const p = at(e); if (p) this.now[what]?.(...p); };
    this.box.addEventListener('pointerdown', (e) => { if (finger !== null || !this.now || e.target.closest('button')) return; finger = e.pointerId; this.box.setPointerCapture(finger); tell('press', e); });
    this.box.addEventListener('pointermove', (e) => { if (e.pointerId === finger) tell('drag', e); });
    for (const up of ['pointerup', 'pointercancel']) this.box.addEventListener(up, (e) => { if (e.pointerId === finger) { finger = null; tell('lift', e); } });
  }
  get open() { return !this.box.hidden; }

  // Behind the hitters: a back wall, the bench, a roof on posts, the bat rack, the helmets and the cooler.
  build() {
    const room = new THREE.Group(), wood = mat('#8a5a2c'), dark = mat('#1b2a27'), green = mat('#24413c'), post = mat('#e0a92c'), steel = mat('#8b979a', { metalness: 0.4 }), back = LINE - 6; this.trim = mat('#ffffff');
    const box = (w, h, d, x, y, z, skin) => this.add(new THREE.BoxGeometry(w, h, d), skin, x, y, z, room);
    box(64, 11, 0.5, 0, 5.5, back, green); box(64, 0.9, 0.2, 0, 3.4, back + 0.3, this.trim); box(64, 0.2, 7, 0, 0.05, back + 3.4, dark); box(44, 0.35, 1.7, 0, 1.75, back + 1.4, wood); box(44, 1.1, 0.25, 0, 3, back + 0.6, wood);
    for (let x = -20; x <= 20; x += 8) box(0.4, 1.6, 1.4, x, 0.8, back + 1.4, dark);
    const roof = box(64, 0.5, 8.4, 0, 11.1, back + 4, dark), front = box(64, 1.3, 0.3, 0, 11, back + 8.3, this.trim); roof.castShadow = front.castShadow = false; // or everybody stands in the dark
    for (const x of [-17.5, 17.5]) box(0.4, 11, 0.4, x, 5.5, back + 7.9, post).castShadow = false;
    box(9, 0.25, 1.3, 14.5, 6.1, back + 0.9, wood); const cap = capShape(); for (let i = 0; i < 4; i++) this.add(cap, this.trim, 11.3 + i * 2.1, 6.25, back + 0.9, room);
    box(6, 0.3, 0.8, -14.5, 5.2, back + 0.8, steel); for (let i = 0; i < 6; i++) { const b = this.add(batShape(), wood, -16.8 + i * 0.95, 2.3, back + 1, room); b.rotation.x = -0.12; b.scale.setScalar(1.2); }
    this.add(tube(0.95, 0.95, 2.1), mat('#d8662c'), 21, 3, back + 1.5, room); this.add(tube(1, 1, 0.35), mat('#f7ead0'), 21, 4.2, back + 1.5, room);
    room.visible = false;
    return room;
  }
  // Feet from the middle of the stage: x to the right, y up, z towards the camera.
  world(x, y, z) { return this.stage.localToWorld(V(x, y, z)); }
  along(px) { return (px - 320) / this.now.scale; }
  up(px) { return (this.now.base - px) / this.now.scale; }
  add(shape, skin, x, y, z, to = this.stage) { const m = new THREE.Mesh(shape, skin); m.position.set(x, y, z); m.castShadow = m.receiveShadow = !skin.isMeshBasicMaterial; to.add(m); return m; }
  stand(p, x, z, turn) { const at = this.world(x, 0, z); p.at.set(at.x, 0, at.z); p.face = this.turn + turn; p.snap(); }
  look([from, to, fov], ease = 3.2) { const a = this.world(...from), b = this.world(...to), { game } = this; game.camera = () => game.view.go(a.toArray(), b.toArray(), fov, game.camAge < 0.05 ? 0 : ease); }

  // In front of the batting side's dugout, looking in from the grass.
  show(practice = false) {
    const { game } = this, { s } = game, w = s.half ? 1 : -1;
    this.practice = practice; this.box.hidden = false; document.body.classList.add('dugout'); this.now = null;
    this.stage.position.set(w * 44, 0, -14); this.turn = this.stage.rotation.y = Math.atan2(-0.841 * w, -0.541); this.stage.updateMatrixWorld();
    this.room.position.copy(this.stage.position); this.room.rotation.y = this.turn; this.room.visible = true; this.trim.color.set(R.club(s, s.half).color);
    game.fx.show(false); game.view.light(w * 50, -8, 34);
    this.nine = R.upcoming(s, s.half).map((slot) => ({ slot, p: game.hitter(s.half, slot) }));
    game.show(this.nine.map((h) => h.p));
    this.menu(); this.nine.forEach((h, i) => { this.stand(h.p, this.spot(i), LINE, 0); });
    game.camAge = 0;
  }
  hide() { this.box.hidden = true; document.body.classList.remove('dugout'); this.room.visible = false; this.strike(); this.nine = []; this.now = null; }
  // Takes the last game's things away.
  strike() { this.stage.traverse((m) => { if (m.isMesh && m.geometry !== batShape()) m.geometry.dispose(); }); this.stage.clear(); for (const { p } of this.nine) p.grab = {}; }
  // The hitters stand right above their names, whatever the shape of the screen.
  spot(i) { return (i - 4) * ((2 * (30 - 4.5) * Math.tan((WIDE * Math.PI) / 360) * Math.max(1.6, innerWidth / innerHeight)) / 9.4); }

  menu() {
    const { game } = this, { s, me } = game, mine = s.half;
    this.which = -1; this.strike(); this.now = null; $('dug-score').innerHTML = $('dug-word').textContent = ''; this.till = 0;
    $('dug-leave').textContent = this.practice ? 'Done' : 'Grab a bat';
    $('dug-how').textContent = this.practice ? 'Pick a game to practise. Nothing counts.' : `Tap a hitter to send them up next. Stars from the games last until this half is over.`;
    $('drills').innerHTML = R.DRILLS.map(([name, stat], i) => { const done = !this.practice && s.drills[me][i]; return `<button data-act="drill" data-value="${i}" class="plate small ${done ? '' : 'gold'}" ${done ? 'disabled' : ''}>${name}<small>${done ? `${'★'.repeat(s.buffs[me][i])}${'☆'.repeat(3 - s.buffs[me][i])}` : `helps ${stat}`}</small></button>`; }).join('');
    $('dug-nine').innerHTML = this.practice ? '' : this.nine.map(({ slot }, i) => {
      const who = R.batterAt(s, mine, slot), base = s.bases.indexOf(slot), job = i === 0 ? 'UP NOW' : base >= 0 ? ['ON 1ST', 'ON 2ND', 'ON 3RD'][base] : i === 1 ? 'ON DECK' : s.batted.includes(slot) ? 'BATTED' : '';
      return `<button data-act="call-up" data-value="${slot}" class="${i ? (i === 1 ? 'deck' : '') : 'now'}" ${R.canCallUp(s, mine, slot) ? '' : 'disabled'}><b>${who.name}</b><small>${job || `${Math.round(who.power * 10)} hit, ${Math.round(who.contact * 10)} meet`}</small></button>`;
    }).join('');
    this.nine.forEach(({ p }, i) => { p.base = i ? (i === 1 ? 'waggle' : 'idle') : 'waggle'; p.bat.visible = i < 2; p.stop(); });
    this.look([[0, 7.4, 17], [0, 4.9, LINE], WIDE]);
  }
  // Somebody new is up: everybody shuffles along to their new place.
  reorder() { const { s } = this.game, order = R.upcoming(s, s.half); this.nine.sort((a, b) => order.indexOf(a.slot) - order.indexOf(b.slot)); this.menu(); }

  play(i) {
    if (!this.open || this.now || !GAMES[i] || !(this.practice || R.canDrill(this.game.s, this.game.me, i))) return;
    this.which = i; $('drills').innerHTML = $('dug-nine').innerHTML = '';
    const now = this.now = GAMES[i]((text, noise) => { if (text) this.shout(text, 0.7); this.game.sound.play(noise, 0.7); });
    now.actor = this.nine[0].p; now.actor.look3 = null; now.build(this); now.draw(this); this.end = 0; this.look(now.view);
    $('dug-how').textContent = now.how;
  }
  shout(text, sec) { const w = $('dug-word'); w.textContent = text; w.classList.remove('on'); void w.offsetWidth; w.classList.add('on'); this.till = sec; }
  update(dt) {
    if (!this.open || !dt) return;
    const { now, game } = this;
    if ((this.till -= dt) <= 0) $('dug-word').classList.remove('on');
    // Whoever is out of place walks to where they belong.
    this.nine.forEach(({ p }, i) => {
      if (now && !i) return;
      const to = this.world(this.spot(i), 0, LINE), dx = to.x - p.at.x, dz = to.z - p.at.z, d = Math.hypot(dx, dz);
      if (d > 0.05) { const go = Math.min(1, (dt * 15) / d); p.run(p.at.x + dx * go, -(p.at.z + dz * go), dt); } else p.face = this.turn;
    });
    if (!now) return;
    if (!now.over) now.step(dt);
    else if (!this.end) { this.end = 1.4; const won = stars(now.score, now.rounds); this.shout(['NO LUCK', 'NOT BAD', 'NICE!', 'PERFECT!'][won] + (this.practice ? '' : ` ${'★'.repeat(won)}`), 9); now.actor.base = won ? 'cheer' : 'slump'; now.actor.grab = {}; game.sound.play(won > 2 ? 'rally' : won ? 'good' : 'off'); }
    else if ((this.end -= dt) <= 0) { const { which } = this; game.earned(which, stars(now.score, now.rounds)); this.menu(); return; }
    if (!this.end) now.draw(this);
    const pips = `${now.score}/${now.rounds}`;
    if (this.pips !== pips || !$('dug-score').innerHTML) { this.pips = pips; $('dug-score').innerHTML = Array.from({ length: now.rounds }, (_, i) => `<i class="${i < now.score ? 'on' : ''}"></i>`).join(''); }
  }
}
