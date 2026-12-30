// The show: takes the rulebook's answers and turns them into people, cameras, sound and thumbs.
// Each part of a game is an async function that waits on the game clock, so the whole evening reads top to bottom.
import * as THREE from 'three';
import * as R from './rules.js';
import { DT, HELD, LivePlay, LOOSE, THROWN, runnerAt } from './live.js';
import { Person, TALL, kitFor } from './people.js';
import { CONTACT_AT, RELEASE_AT } from './poses.js';
import { say } from './booth.js';

const { clamp, lerp, tuning, field } = R;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
// The strike zone in feet: half width, half height, middle.
const ZW = 1.15, ZH = 1.4, ZY = 3.55, MOUND = 0.75;
const zone = (x, y, z = 0) => V(x * ZW, ZY + y * ZH, z);
const NUMBERS = [7, 23, 44, 99, 12, 21, 8, 5, 17], ARMS = [31, 42, 55];
const TIMING = 0.7; // where the shrinking ring should be tapped, as a share of its life
const GOLD = '#ffd257';

export class Game {
  constructor({ view, park, hud, sound, fx, store }) {
    Object.assign(this, { view, park, hud, sound, fx, store, settings: store.settings });
    this.time = 0; this.rate = 1; this.freeze = 0; this.tasks = []; this.run = 0; this.mode = null; this.steer = [0, 0];
    this.people = new Map(); this.on = []; this.tape = []; this.pick = { you: 'grifters', them: 'haymakers', level: 1, full: true };
    this.orbit = 0; this.camera = null; this.ump = new Person({ name: 'UMP' }, null, { role: 'ump' }); view.scene.add(this.ump.root);
    this.title();
  }

  // ---------------------------------------------------------------- waiting, input, menus

  until(test) { return new Promise((resolve) => this.tasks.push({ test, resolve })); }
  wait(sec) { const end = this.time + sec; return this.until(() => this.time >= end); }
  // Like wait, but a tap gets on with it.
  beat(sec) { this.skip = false; const end = this.time + sec, soon = this.time + 0.35; return this.until(() => this.time >= end || (this.skip && this.time > soon)); }
  wake() { this.sound.unlock(); }
  tap() { this.skip = true; }
  press(act) { this.tap(); if (!this.paused) this.mode?.press?.(act); }
  release(act) { if (!this.paused) this.mode?.release?.(act); }
  stop() { this.run++; this.tasks = []; this.mode = this.L = this.pitch = this.reel = this.camera = null; this.rate = 1; this.freeze = 0; this.paused = false; this.fx.show(false); this.hud.buttons([]); this.hud.tip(''); this.hud.replay(false); this.hud.map(null); }
  set(key, value) { this.settings[key] = value; this.store.save(); this.sound.mix(); this.view.calm = this.settings.calm; }

  menu(act, value) {
    const { hud, pick, sound } = this;
    if (act === 'pause') {
      if (document.body.dataset.screen !== 'play' || hud.open || !this.s || this.s.phase === R.OVER) return;
      this.paused = true; sound.hush(true);
      hud.panel(`<h2>Time out</h2>${hud.score(this.s)}<div class="row"><button data-act="resume" class="plate red">Play on</button><button data-act="settings" class="plate">Settings</button><button data-act="help" class="plate">How to play</button><button data-act="home" class="plate">Leave (saved)</button></div>`);
      return;
    }
    sound.play('press', 0.7);
    if (act === 'resume' || act === 'close') { hud.panel(''); if (this.paused && act === 'close') { this.paused = false; this.menu('pause'); } else { this.paused = false; sound.hush(false); } }
    if (act === 'settings') hud.panel(`<h2>Settings</h2>
      <label>Music<input type="range" min="0" max="1" step="0.05" value="${this.settings.music}" data-set="music"></label>
      <label>Sounds<input type="range" min="0" max="1" step="0.05" value="${this.settings.sfx}" data-set="sfx"></label>
      <label>Show replays<input type="checkbox" ${this.settings.replays ? 'checked' : ''} data-set="replays"></label>
      <label>Calm camera (less shaking and flashing)<input type="checkbox" ${this.settings.calm ? 'checked' : ''} data-set="calm"></label>
      <div class="row"><button data-act="close" class="plate red">Done</button></div>`);
    if (act === 'help') hud.panel(`<h2>How to play</h2><ul>
      <li><b>Pitch.</b> Pick a pitch and drag to aim. Hold THROW for speed, let go, then tap when the ring meets the gold circle.</li>
      <li><b>Bat.</b> Drag the sight to where the ball will cross. Swing as the ring closes. CONTACT is easy, POWER is risky.</li>
      <li><b>Field.</b> Your players chase the ball. Drag to run one yourself. Tap a base to throw there. Gold means hurry.</li>
      <li><b>Run.</b> GO sends everybody, BACK calls them home. STEAL before the pitch.</li>
      <li><b>Full Scrap.</b> LOAD UP the ball, LEAN IN to a pitch, TAKE OUT the fielder at second. It all fills Bad Blood, and when that is full, everybody fights.</li>
      <li><b>Keys.</b> Mouse to aim, click or Space to throw and swing. Z contact, C power, 1 2 3 4 bases, G go, B back, T steal, L dirty trick.</li></ul>
      <div class="row"><button data-act="close" class="plate red">Got it</button></div>`);
    if (act === 'home') { hud.panel(''); sound.hush(false); this.title(); }
    if (act === 'play') this.setup();
    if (act === 'continue') { this.s = this.store.match; this.begin(); }
    if (act === 'club') { pick.you = value; if (pick.them === value) pick.them = R.clubs[value].rival; if (pick.them === value) pick.them = Object.keys(R.clubs).find((c) => c !== value); this.setup(); }
    if (act === 'rival') { const ids = Object.keys(R.clubs).filter((c) => c !== pick.you); pick.them = ids[(ids.indexOf(pick.them) + 1) % ids.length]; this.setup(); }
    if (act === 'level') { pick.level = +value; hud.picks(pick.level, pick.full); }
    if (act === 'rules') { pick.full = !!value; hud.picks(pick.level, pick.full); }
    if (act === 'start' || act === 'again') {
      hud.panel('');
      this.s = R.newMatch({ seed: Math.floor(Math.random() * 2 ** 31), fullScrap: pick.full, home: pick.you, away: pick.them, humans: [false, true], difficulty: pick.level });
      this.begin(true);
    }
    if (act === 'next') this.next?.();
  }

  title() {
    this.stop(); this.show([]); this.hud.screen('title'); this.hud.panel('');
    document.querySelector('[data-act=continue]').hidden = !this.store.match;
    this.sound.loop('song', 1); this.sound.loop('crowd', 0.12);
    this.camera = (t) => { const a = this.orbit = t * 0.045 + 0.4; this.view.go([Math.sin(a) * 150, 34 + Math.sin(t * 0.13) * 12, Math.cos(a) * 95 - 60], [Math.sin(a) * -30 - 10, 24, -170], 44, this.time < 0.1 ? 0 : 2); };
    this.view.light(0, -90, 150);
    this.park.board.say({ rows: [], shout: 'SCRAPBALL', color: '#7d2c19' });
  }

  // The two star hitters square up at the plate while you choose.
  setup() {
    this.stop();
    const { hud, pick } = this, star = (c) => R.clubs[c].lineup.toSorted((a, b) => b.power + b.contact - a.power - a.contact)[0];
    hud.screen('setup'); hud.versus(pick.you, pick.them); hud.picks(pick.level, pick.full); hud.colors(R.clubs[pick.you].color, R.clubs[pick.them].color);
    const pair = [[pick.you, true, -3.6], [pick.them, false, 3.6]].map(([c, home, x]) => { const p = this.cast(c, home, 'bat', { ...star(c), number: NUMBERS[R.clubs[c].lineup.indexOf(star(c))] }, 512); p.base = 'waggle'; p.bat.visible = true; p.place(x, 4); p.facing(x * 0.3 + 5 * Math.sign(p.hand === 'L' ? -1 : 1) * 0.25, -14); p.look3 = V(x * 0.4, 6, 14); p.snap(); return p; });
    this.show(pair);
    this.camera = (t) => this.view.go([Math.sin(t * 0.3) * 0.8, 5.2, 19], [0, 3.7, -4], 25, this.camAge < 0.1 ? 0 : 3);
    this.camAge = 0; this.view.light(0, -4, 22);
    this.park.board.say({ rows: [], shout: 'TONIGHT', color: R.clubs[pick.them].color });
    this.sound.loop('song', 1);
  }

  // ---------------------------------------------------------------- the cast

  cast(club, home, role, who, size = 256) {
    const key = `${club}:${home}:${role}:${who.name}`;
    let p = this.people.get(key);
    if (!p) {
      p = new Person(who, kitFor(R.clubs[club], home), { role, left: role === 'bat' && who.bats === 'L', size });
      this.people.set(key, p); p.root.visible = false; this.view.scene.add(p.root);
    }
    return p;
  }
  fielderAt(side, spot) {
    const s = this.s, who = R.fielder(s, side, spot), i = R.club(s, side).lineup.findIndex((p) => p.name === who.name);
    return this.cast(s.clubs[side], side === 1, spot === 1 ? 'catch' : 'field', { ...who, number: i < 0 ? ARMS[s.pitcherIndex[side]] : NUMBERS[i] });
  }
  hitter(side, slot) { return this.cast(this.s.clubs[side], side === 1, 'bat', { ...R.batterAt(this.s, side, slot), number: NUMBERS[slot] }); }
  show(list) {
    for (const p of [...this.people.values(), this.ump]) { p.root.visible = list.includes(p); p.ghost.value = 0; p.stop(); p.speed = 0; p.lift = 0; p.at.y = 0; p.look3 = null; }
    this.on = list;
  }

  // Everybody to their places for the next pitch.
  setField() {
    const s = this.s, side = 1 - s.half, watch = this.fx.ball.position;
    this.nine = field.spots.map((_, i) => this.fielderAt(side, i));
    this.bat = this.hitter(s.half, s.batIndex[s.half]);
    this.runners = new Map([[s.batIndex[s.half], this.bat]]);
    const men = s.bases.map((slot, i) => { if (slot < 0) return null; const p = this.hitter(s.half, slot); this.runners.set(slot, p); return { p, i }; }).filter(Boolean);
    this.show([...this.nine, this.bat, this.ump, ...men.map((m) => m.p)]);
    this.nine.forEach((p, i) => { const [x, y] = i === 1 ? [0, -8] : field.spots[i].at; p.base = ['set', 'squat'][i] ?? 'ready'; p.place(x, y); p.facing(0, i === 1 ? 60 : 0); p.look3 = i ? watch : zone(0, 0); });
    this.nine[0].at.y = MOUND; this.nine[0].root.position.y = MOUND;
    const sign = R.sideSign(s);
    this.bat.base = 'stance'; this.bat.bat.visible = true; this.bat.place(-4.3 * sign, -0.5); this.bat.facing(5 * sign, -0.5); this.bat.look3 = V(0, 6, -58);
    for (const { p, i } of men) { const [x, y] = runnerAt(i + 1.09); p.base = 'ready'; p.bat.visible = false; p.place(x, y); p.facing(...field.bases[i + 2]); p.look3 = V(0, 6, -58); }
    this.ump.base = 'umpire'; this.ump.place(1.7 * -sign, -13.5); this.ump.facing(0, 60);
    for (const p of this.on) p.snap();
    this.fx.show(false);
  }
  async cut(fn) { this.hud.wipe(); this.sound.play('whoosh', 0.35); if (!this.settings.calm) await this.wait(0.24); fn(); this.camAge = 0; }

  // ---------------------------------------------------------------- the evening

  async begin(fresh) {
    this.stop();
    const id = this.run, { hud, s, park, sound } = this;
    this.pick = { you: s.clubs[1], them: s.clubs[0], level: s.difficulty, full: s.fullScrap };
    const colors = [R.club(s, 0).color, R.club(s, 1).color];
    hud.screen('play'); hud.colors(colors[1], colors[0]); park.dress(colors);
    hud.bug(s); hud.hideCard();
    sound.loop('song', 0); sound.loop('crowd', 0.5);
    if (fresh) {
      this.board('TONIGHT AT SCRAP PARK');
      const nine = field.spots.map((_, i) => this.fielderAt(1, i));
      this.show(nine);
      nine.forEach((p, i) => { p.base = i % 3 ? 'idle' : 'cheer'; p.place((i - 4) * 4.4, 22 + Math.abs(i - 4) * 1.4); p.facing((i - 4) * 2, -30); p.snap(); });
      this.view.light(0, -24, 34);
      this.camera = () => { const k = Math.min(1, this.camAge / 3.6); this.view.go([lerp(-17, 13, k), lerp(4.5, 7.5, k), 14], [lerp(-9, 6, k), 5.4, -24], 26, this.camAge < 0.05 ? 0 : 6); };
      this.camAge = 0;
      hud.call(R.club(s, 1).short, `${R.club(s, 0).name} are in town`, R.club(s, 1).color); hud.booth(say('start')); sound.play('cheer', 0.8); park.cheer(1);
      await this.beat(3.6);
    }
    while (this.run === id) {
      hud.bug(s); this.board();
      if (s.phase === R.OVER) return this.result();
      this.store.match = JSON.parse(JSON.stringify(s)); this.store.save();
      if (s.phase === R.BREAK) await this.interval();
      else if (s.phase === R.SCRAP) await this.scrap();
      else await this.onePitch();
    }
  }
  board(foot) { const s = this.s; this.park.board.say({ title: `INNING ${s.inning}`, foot, rows: [0, 1].map((side) => ({ name: R.club(s, side).short, color: R.club(s, side).color, line: [...[0, 1, 2].map((i) => s.line[side][s.line[0].length > 3 ? i + s.line[0].length - 3 : i] ?? ''), s.score[side]] })) }); }

  async onePitch() {
    const s = this.s, pitching = s.phase === R.PITCHING, look = pitching ? 'mound' : 'plate';
    this.steal = 0;
    if (this.shot === look && this.settled) this.setField();
    else await this.cut(() => { this.setField(); });
    this.shot = look; this.settled = true;
    this.hud.card(s); this.sound.loop('crowd', 0.42);
    this.view.light(0, pitching ? -28 : -26, 46);
    if (pitching) this.camera = () => this.view.go([-6.6, 12.4, -101], [1.7, 4.5, 0], innerHeight < 500 ? 9.4 : 11.4, this.camAge < 0.05 ? 0 : 2.4);
    else { this.camera = () => this.view.go([1.6 * R.sideSign(s), 8.6, 25.5], [0.5 * R.sideSign(s), 4.7, -20], 25, this.camAge < 0.05 ? 0 : 3); this.nine[1].ghost.value = 0.62; this.ump.ghost.value = 1.1; }
    this.camAge = 0;
    const flight = pitching ? await this.throwIt() : await this.faceIt();
    await this.settle(...flight);
  }

  // ---------------------------------------------------------------- you pitch

  async throwIt() {
    const { s, hud, sound, fx } = this, level = tuning.difficulty[s.difficulty], arm = this.nine[0];
    let type = 'heat', aim = [0, 0], stage = 'aim', from = 0, power = 0, error = 1;
    const life = tuning.meter.fall / level.meter, ink = { heat: '#b43c22', hook: '#28586a', change: '#6b5a1c' };
    const draw = () => {
      const list = R.PITCHES.map((p, i) => ({ go: p, label: tuning.pitches[p].label, x: 122 + i * 84, y: i === 1 ? 16 : i ? 8 : 0, s: 74, k: ink[p], on: p === type, off: stage !== 'aim' }));
      list.push({ go: 'go', label: stage === 'aim' ? 'THROW' : stage === 'power' ? 'LET GO' : 'TAP!', small: stage === 'aim' ? 'hold' : '', x: 0, y: 0, s: 112, k: '#b43c22' });
      if (s.fullScrap) list.push({ go: 'dirty', label: s.loaded ? `LOADED ×${s.loaded}` : 'LOAD UP', x: 128, y: 104, bar: true, w: 118, k: '#3a2a14', off: !R.canLoad(s) || stage !== 'aim' });
      if (R.canChangePitcher(s)) list.push({ go: 'relief', label: 'NEW ARM', x: 0, y: 124, bar: true, w: 112, off: stage !== 'aim' });
      hud.buttons(list);
    };
    const throwing = () => (this.time - from) / life;
    this.mode = {
      press: (act) => {
        const pick = { k1: 'heat', k2: 'hook', k3: 'change' }[act] ?? act;
        if (stage === 'aim') {
          if (R.PITCHES.includes(pick)) { type = pick; sound.play('tick'); }
          if (act === 'dirty' && R.canLoad(s)) { R.loadUp(s); sound.play('jar'); fx.burst('oil', ...arm.handAt('r', V()).toArray(), { scale: 4 }); hud.booth(say('loaded')); hud.bug(s); }
          if (act === 'relief' && R.canChangePitcher(s)) { R.changePitcher(s); sound.play('rally', 0.6); this.setField(); this.nine[1].ghost.value = 0; hud.card(s); hud.call(R.pitcher(s).name, 'now pitching', '#28586a'); }
          if (act === 'go') { stage = 'power'; from = this.time; this.nine[0].base = 'peek'; }
          draw();
        } else if (stage === 'ring' && act === 'go') { error = clamp((throwing() - TIMING) / 0.5, -1, 1); stage = 'gone'; }
      },
      release: (act) => { if (stage === 'power' && act === 'go') { stage = 'ring'; power = this.power; from = this.time; this.nine[0].play('windup', { rate: RELEASE_AT / (life + 0.04), then: 'land' }); draw(); } },
      drag: (dx, dy) => { if (stage === 'aim' || stage === 'power') aim = this.nudge(aim, dx, dy, 1.6); },
      point: (x, y) => { if (stage === 'aim') aim = this.zoneAt(x, y, 1.6); },
      frame: (dt) => { if (this.keysAim && stage === 'aim') aim = [clamp(aim[0] - this.steer[0] * dt * 2.2, -1.6, 1.6), clamp(aim[1] + this.steer[1] * dt * 2.2, -1.6, 1.6)]; const w = ((this.time - from) / tuning.meter.rise) % 2; this.power = stage === 'power' ? (w > 1 ? 2 - w : w) : power; },
      paint: (g) => {
        this.drawZone(g);
        const [x, y] = this.px(zone(...aim)), u = Math.abs(this.px(zone(1, 0))[0] - this.px(zone(0, 0))[0]), r = Math.max(15, u * 0.3), band = R.sweetBand(s, this.power) * 0.5;
        const ring = (p) => r * (p < TIMING ? 1 + (TIMING - p) * 4.2 : 1 - (p - TIMING) * 2.6);
        g.lineCap = 'round';
        if (stage === 'aim' || stage === 'power') {
          const [bx, by] = this.px(zone(aim[0] + tuning.pitches[type].break_x, aim[1] - tuning.pitches[type].break_y));
          g.setLineDash([3, 7]); this.line(g, [[bx, by - 0.01], [(x + bx) / 2, by - (by - y) * 0.2], [x, y]], '#f7ead0cc', 3); g.setLineDash([]);
        }
        if (stage === 'ring') { this.circle(g, x, y, r, `#ffd257`, Math.max(4, ring(TIMING - band) - ring(TIMING + band)), 0.55); this.circle(g, x, y, Math.max(1, ring(throwing())), '#fff', 4); } else this.circle(g, x, y, r, s.loaded ? '#e2a05a' : '#fff', 3.5);
        this.disc(g, x, y, 3.5, '#fff');
        if (stage === 'power') { g.strokeStyle = '#0b1416cc'; g.lineWidth = 11; g.beginPath(); g.arc(x, y, r + 15, Math.PI * 0.75, Math.PI * 2.25); g.stroke(); g.strokeStyle = this.power > 0.8 ? '#e2562f' : GOLD; g.lineWidth = 7; g.beginPath(); g.arc(x, y, r + 15, Math.PI * 0.75, Math.PI * (0.75 + 1.5 * this.power)); g.stroke(); }
      },
    };
    draw();
    hud.tip(this.lesson('pitch', 'Drag to aim. Hold THROW, let go, then tap when the ring turns gold'));
    await this.until(() => stage === 'gone' || (stage === 'ring' && throwing() >= 1));
    const good = Math.abs(error) <= R.sweetBand(s, power);
    sound.play(good ? 'good' : 'off', 0.7);
    hud.buttons([]); hud.tip('');
    this.mode = { paint: (g) => this.drawZone(g) };
    await this.until(() => throwing() >= 1.04);
    const from2 = R.cpuSteal(s), f = R.deliver(s, type, aim, error, power), act = R.cpuBat(s, f);
    this.letGo(f);
    const at = f.time + act.t * R.swingWindow(s);
    if (act.do === 'swing') this.later(at - CONTACT_AT, () => { this.bat.play('swing'); sound.play('whoosh', 0.6); });
    if (act.do === 'lean') this.later(f.time - 0.14, () => this.bat.play('leanIn'));
    await this.wait(act.do === 'swing' && Math.abs(act.t) < 1 ? Math.max(0.1, at) : f.time);
    return [f, act, from2];
  }

  // ---------------------------------------------------------------- you bat

  async faceIt() {
    const { s, hud, sound } = this, level = tuning.difficulty[s.difficulty], b = tuning.batting, plan = R.cpuPitch(s);
    if (plan.load) { R.loadUp(s); hud.booth(say('loaded')); }
    if (this.nine[0] !== this.fielderAt(0, 0)) { this.setField(); hud.card(s); hud.call(R.pitcher(s).name, 'now pitching', '#28586a'); this.nine[1].ghost.value = 0.62; this.ump.ghost.value = 1.1; }
    let aim = [0, 0], action = null, f = null, t0 = 0;
    const now = () => this.time - t0, canLean = () => s.fullScrap;
    const draw = () => {
      const off = !!action, list = [
        { go: 'swing', label: 'SWING', x: 0, y: 0, s: 112, k: '#b43c22', off }, { go: 'contact', label: 'EASY', small: 'contact', x: 122, y: 0, s: 80, k: '#28586a', off }, { go: 'power', label: 'POWER', small: 'risky', x: 88, y: 92, s: 80, k: '#6b5a1c', off },
      ];
      if (canLean()) list.push({ go: 'dirty', label: 'LEAN IN', x: 0, y: 124, s: 76, k: '#3a2a14', off });
      for (const base of [2, 1]) if (R.canSteal(s, base) && !f) { list.push({ go: 'steal', label: this.steal ? 'STEALING' : `STEAL ${base === 1 ? '2ND' : '3RD'}`, x: 212, y: 14, bar: true, w: 108, on: !!this.steal }); break; }
      hud.buttons(list);
    };
    const swing = (kind) => { if (!f || action) return; action = { do: 'swing', kind, at: now(), aim: aim.slice() }; this.bat.play('swing'); sound.play('whoosh', 0.7); draw(); };
    this.mode = {
      press: (act) => {
        if (act === 'go' || act === 'swing') swing(0);
        if (act === 'contact') swing(1);
        if (act === 'power') swing(2);
        if (act === 'dirty' && canLean() && f && !action) { action = { do: 'lean', at: now() }; this.bat.play('leanIn'); draw(); }
        if (act === 'steal' && !f) { const from = [2, 1].find((x) => R.canSteal(s, x)); this.steal = this.steal ? 0 : from ?? 0; sound.play('tick'); draw(); }
      },
      drag: (dx, dy) => { if (!action) aim = this.nudge(aim, dx, dy, 1.5); },
      point: (x, y) => { if (!action) aim = this.zoneAt(x, y, 1.5); },
      frame: (dt) => { if (this.keysAim && !action) aim = [clamp(aim[0] + this.steer[0] * dt * 2.8, -1.5, 1.5), clamp(aim[1] + this.steer[1] * dt * 2.8, -1.5, 1.5)]; },
      paint: (g) => {
        this.drawZone(g);
        const w = R.reach(s, 0) * b.oval, h = R.reach(s, 0) / b.oval, a = action?.aim ?? aim, [x, y] = this.px(zone(...a)), rx = Math.abs(this.px(zone(a[0] + w, a[1]))[0] - x), ry = Math.abs(this.px(zone(a[0], a[1] + h))[1] - y);
        g.lineWidth = 4; g.strokeStyle = '#0b1416aa'; g.beginPath(); g.ellipse(x, y + 2, rx, ry, 0, 0, 7); g.stroke();
        g.lineWidth = 3; g.strokeStyle = GOLD; g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, 7); g.stroke();
        this.disc(g, x, y, 4, GOLD); this.circle(g, x, y, 11, GOLD, 2, 0.8);
        // The ring says where, and shrinks onto the ball to say when.
        if (!f || now() > f.time + 0.05) return;
        const u = now() / f.time, seen = clamp((u - level.marker) / b.marker_settle, 0, 1);
        if (!seen) return;
        const [bx, by] = this.px(zone(f.x, f.y)), r = Math.max(9, rx * 0.17);
        this.circle(g, bx, by, r + (1 - u) * r * 9, '#ffffff', 3, seen * 0.9); this.circle(g, bx, by, r, '#ffffff', 3, seen);
      },
    };
    draw();
    hud.tip(this.lesson('bat', 'Drag the gold sight onto the white ring. Swing as the big ring closes'));
    this.fx.show(false);
    await this.wait(tuning.pace.cpu_ready * 0.62);
    this.nine[0].base = 'peek';
    await this.wait(tuning.pace.cpu_ready * 0.38);
    this.nine[0].play('windup', { then: 'land' });
    await this.wait(RELEASE_AT);
    f = R.deliver(s, plan.type, [plan.x, plan.y], plan.error, plan.power); t0 = this.time;
    this.letGo(f); draw();
    // Good timing meets the ball when it crosses. A late swing still gets its chance.
    const late = R.swingWindow(s) * 1.25;
    await this.until(() => (action?.do === 'swing' ? now() >= Math.max(action.at + CONTACT_AT, f.time - late) : now() >= f.time + (action ? 0 : late - CONTACT_AT)) || (!action && now() >= f.time + late - CONTACT_AT));
    hud.buttons([]); hud.tip('');
    const a = action ?? { do: 'take' };
    if (a.do === 'swing') {
      a.t = (a.at + CONTACT_AT - f.time) / R.swingWindow(s); [a.x, a.y] = a.aim;
      const off = Math.abs(a.t) / b.swings[a.kind].window;
      this.verdict = off < b.perfect ? 'Right on time' : off < 1 ? (a.t < 0 ? 'A touch early' : 'A touch late') : a.t < 0 ? 'Too early' : 'Too late';
    } else if (a.do === 'lean') a.t = (a.at + 0.1 - f.time) / b.lean_window;
    return [f, a, this.steal];
  }
  // Coaching shows for the first few goes and then gets out of the way.
  lesson(key, text) { const n = this.settings[key] = (this.settings[key] ?? 0) + 1; if (n > 5) return ''; this.store.save(); return text; }

  // ---------------------------------------------------------------- the ball

  later(sec, fn) { this.wait(sec).then(fn); }
  letGo(f) {
    const from = this.nine[0].handAt('r', V());
    this.pitch = { f, from, t0: this.time };
    this.fx.drop(from); this.fx.show(true); this.fx.tail.material.uniforms.color.value.set(f.loaded ? '#a87a3a' : { heat: '#ffb27a', hook: '#a9d8e0', change: '#f3e2a0' }[f.type]);
    this.sound.play('throw', 0.8);
    this.later(f.time - 0.42, () => { if (!this.bat.clip) this.bat.play('stride', { then: 'load' }); });
  }
  pitchAt(u) {
    const { f, from } = this.pitch, bend = Math.pow(u, 2.2);
    const to = zone(f.x - f.breakX, f.y - f.breakY, 0), p = from.clone().lerp(to, u);
    p.x += f.breakX * ZW * bend; p.y += f.breakY * ZH * bend;
    if (u > 1) { const e = zone(f.x, f.y, 0); p.set(e.x * 1.1, e.y - (u - 1) * 2, (u - 1) * 60); }
    return p;
  }

  // One pitch gets its answer: a call, a foul or a ball in play.
  async settle(f, action, stealFrom) {
    const { s, hud, sound, fx, view } = this, mine = s.humans[s.half], out = R.plate(s, f, action, stealFrom);
    this.mode = { paint: (g) => { this.drawZone(g, f); } };
    let { events } = out;
    if (out.call === 'in_play' || out.call === 'foul') {
      const p = this.fx.ball.position.clone();
      const good = out.contact?.speed ?? 60, big = clamp((good - 60) / 45, 0, 1);
      this.freeze = tuning.pace.hit_stop * (0.6 + big); view.shake(0.25 + big * 0.9); view.hit(big * 0.8);
      fx.burst('spark', p.x, p.y, p.z, { scale: 0.5 + big }); sound.play(out.call === 'foul' ? 'tink' : 'crack', 0.7 + big * 0.4, 1.1 - big * 0.2);
      this.pitch = null;
      if (out.call === 'foul') {
        const v = V((Math.random() - 0.5) * 60, 48, 40 + Math.random() * 30); if (Math.random() < 0.5) v.set(Math.sign(action.t || 1) * -R.sideSign(s) * 95, 30, -20);
        this.loose = { v }; if (mine) hud.booth(`${this.verdict}. Fouled off.`);
        hud.call('Foul', '', '#28586a'); await this.beat(1.1); this.loose = null;
      } else {
        this.mode = null;
        events = await this.inPlay(out, stealFrom, action);
      }
    } else {
      const caught = this.time;
      await this.until(() => !this.pitch || this.pitchAt((this.time - this.pitch.t0) / f.time).z > 6 || this.time > caught + 0.5);
      sound.play('pop', 0.9); fx.show(false); this.pitch = null; fx.burst('dust', f.x, 3.4, 7.5, { scale: 0.2 });
      this.nine[1].play('glove');
      await this.announce(out, events, mine, f);
    }
    R.afterPlay(s, events);
    this.hud.bug(s);
  }

  async announce(out, events, mine, f) {
    const { s, hud, sound, park, ump, bat } = this, has = (e) => events.find((x) => x.e === e), nice = (yes) => (yes === mine ? '#4d7a3a' : '#b43c22');
    hud.bug(s);
    const k = has('strikeout'), walk = has('walk'), hit = has('hbp'), steal = has('steal');
    let hold = tuning.pace.hold_pitch;
    if (k) { ump.ghost.value = 0; ump.play('punchOut'); bat.play(s.grudge > 45 ? 'slam' : 'slump', { then: 'slump' }); hud.call('Struck out', k.who, nice(false)); hud.booth(say('strikeout', k)); sound.play('stamp'); sound.play(mine ? 'groan' : 'cheer', 0.8); if (!mine) park.cheer(0.9); hold = 1.7; }
    else if (hit) { sound.play('ouch'); this.view.shake(0.5); bat.play('leanIn'); hud.call(out.events[0]?.ok ? 'Wore one' : 'Hit batter', `${hit.who} takes first`, nice(true)); hud.booth(say('hbp', hit)); hold = 1.6; }
    else if (walk) { hud.call('Ball four', `${walk.who} walks`, nice(true)); hud.booth(say('walk', walk)); sound.play('stamp', 0.7); hold = 1.4; }
    else if (has('ball')) { hud.call('Ball', this.missed(f), '#28586a'); sound.play('stamp', 0.5); }
    else { hud.call(out.call === 'whiff' ? 'Swing and a miss' : 'Strike', mine && out.call === 'whiff' ? this.verdict : '', nice(false)); sound.play('stamp', 0.8); if (!mine) park.cheer(0.35); if (out.events[0]?.e === 'lean') hud.booth('Leaned too late. The umpire saw that.'); }
    if (steal) {
      await this.beat(0.45);
      hud.call(steal.ok ? 'Stolen' : 'Caught stealing', steal.who, nice(steal.ok)); hud.booth(say('steal', steal)); sound.play('skid'); if (steal.ok === mine) park.cheer(0.7); hold = 1.4;
    }
    if (has('wild_pitch')) { await this.beat(0.4); hud.call('Wild pitch', 'Everybody moves up', nice(true)); hud.booth(say('wild_pitch')); hold = 1.4; }
    if (has('runs')) park.cheer(mine ? 1 : 0.3);
    await this.beat(hold);
  }
  missed(f) { const x = Math.abs(f.x) - R.tuning.pitching.zone, y = Math.abs(f.y) - R.tuning.pitching.zone; return y > x ? (f.y > 0 ? 'high' : 'low') : f.x * R.sideSign(this.s) < 0 ? 'inside' : 'outside'; }

  // ---------------------------------------------------------------- the ball is in play

  async inPlay(out, stealFrom, action) {
    const { s, hud, sound, fx, park, view } = this, c = out.contact, mine = s.humans[s.half], colors = [R.club(s, s.half).color, R.club(s, 1 - s.half).color];
    const L = this.L = new LivePlay(s, c, stealFrom); this.side = R.sideSign(s);
    const start = this.time;
    this.acc = 0; this.was = L.ball.slice(); this.lastHolder = -1; this.lastMode = LOOSE; this.shot = 'live'; this.told = 0; this.settled = this.flew = false;
    hud.hideCard(); fx.tail.material.uniforms.color.value.set('#fff0c8'); fx.tail.material.uniforms.power.value = c.hard ? 1 : 0.6;
    this.nine[1].ghost.value = 0; this.ump.ghost.value = 0;
    this.later(0.34, () => { this.bat.bat.visible = false; });
    for (const p of this.nine) if (p.base !== 'land') p.base = 'ready';
    this.nine[0].base = 'ready';
    if (c.perfect) hud.call('Perfect', `${Math.round(c.speed)} mph`, '#b57f10'); else if (mine) hud.booth(`${this.verdict}. ${Math.round(c.speed)} mph off the bat.`);
    if (c.hard) { park.cheer(0.7); sound.play('cheer', 0.35); }
    const buttons = () => {
      if (L.humanField) {
        const best = L.bestThrow(), at = { k1: [0, 62], k2: [70, 124], k3: [140, 62], k4: [70, 0] };
        hud.buttons([...Object.entries(at).map(([go, [x, y]], i) => ({ go, label: ['1ST', '2ND', '3RD', 'HOME'][i], x, y, s: 74, k: '#28586a' })), { go: 'switch', label: 'SWITCH', x: 226, y: 4, bar: true, w: 92 }]);
        for (let i = 1; i < 5; i++) hud.mark(`k${i}`, 'best', best === i);
      } else if (L.homer) { hud.buttons([]); hud.tip(''); } else if (L.humanBat) {
        const due = L.slideDue >= 0 && !L.slideTried;
        hud.buttons(due ? [{ go: 'dirty', label: 'TAKE OUT!', x: 20, y: 30, s: 136, k: '#b43c22' }] : [{ go: 'run', label: 'GO', x: 0, y: 0, s: 104, k: '#4d7a3a' }, { go: 'back', label: 'BACK', x: 116, y: 0, s: 88, k: '#28586a' }]);
      }
    };
    this.mode = {
      stick: L.humanField,
      press: (act) => {
        const n = +/^k(\d)$/.exec(act)?.[1];
        if (L.humanField) {
          if (n) { L.throwTo(n); sound.play('tick'); }
          if (act === 'go') { const b = L.bestThrow(); if (b) L.throwTo(b); }
          if (act === 'switch') { L.takeOver(L.nextBest()); sound.play('tick'); }
        } else if (L.humanBat) {
          if ((act === 'dirty' || act === 'go') && L.slideDue >= 0) L.slide((this.time - start - L.slideDue) / tuning.field.slide_window);
          else if (act === 'run' || act === 'back') { for (const r of L.runners) L.command(r.slot, act === 'run'); sound.play('tick'); }
        }
      },
      frame: () => { L.steer = L.humanField ? this.steer : [0, 0]; buttons(); },
      paint: (g) => {
        if (L.humanBat && L.slideDue >= 0 && !L.slideTried) {
          const p = this.runners.get(L.runners.find((r) => r.from === 1)?.slot); if (!p) return;
          const [x, y] = this.px(p.at.clone().setY(4)), k = (L.slideDue - L.time) / 0.8;
          this.circle(g, x, y, 24, GOLD, 5); this.circle(g, x, y, 24 + Math.max(0, k) * 70, '#fff', 4);
        }
      },
    };
    hud.tip(L.humanField ? this.lesson('field', 'Tap a base to throw. Gold is your best chance') : this.lesson('run', 'GO sends your runners. BACK stops them'));
    const v0 = { homer: L.homer };
    this.camera = () => this.follow(L, start);
    view.light(0, -60, 60);
    await this.until(() => L.over || (v0.homer && this.time - start > 0.4 && L.homer === false));
    if (L.homer) await this.until(() => L.over);
    L.close();
    hud.buttons([]); hud.tip(''); this.mode = null; this.steer = [0, 0];
    const events = R.finishLive(s, L);
    hud.bug(s);
    if (L.homer) await this.homeRun(L, events, mine, start); else await this.report(L, events, mine, start);
    hud.map(null); this.L = null; fx.show(false); fx.ring.visible = fx.tag.visible = false;
    return events;
  }

  // Chases the ball like a camera on a wire, but keeps some infield in the picture.
  follow(L, start) {
    const [x, y, z] = L.ball, far = Math.hypot(x, y), t = this.time - start, hug = this.view;
    if (t < (L.humanField ? 0.42 : 0.16)) return;
    const jump = L.humanField && !this.flew; this.flew = true; // from the mound seat, cut across instead of swinging round
    if (L.homer && t > 0.75) { const d = Math.max(1, far), b = Math.min(d - 46, 262); hug.go([(x / d) * b, clamp(z * 0.72 + 5, 9, 62), -(y / d) * b], [x + (x / d) * 40, Math.max(z, 12) * 0.92 + 6, -(y + (y / d) * 40)], 42, 4.5); hug.light(x * 0.8, -y * 0.8, 70); return; }
    // Aim between the ball and the runner who matters most.
    const lead = L.runners.filter((r) => !r.out && !r.done && r.p < r.goal).sort((a, b) => b.p - a.p)[0], [rx, ry] = lead ? runnerAt(Math.min(4, lead.goal)) : [x, y], k = L.mode === LOOSE ? 0.12 : 0.45;
    const cx = lerp(x, rx, k), cy = lerp(y, ry, k), wide = Math.hypot(x - rx, y - ry) * (L.mode === LOOSE ? 0.12 : 0.5), up = 40 + wide * 0.42 + clamp(z, 0, 90) * 0.35;
    hug.go([cx * 0.72, up, -cy + 84 + wide * 0.72], [cx, clamp(z, 0, 90) * 0.4 + 2, -cy + 3], 33, jump ? 0 : t < 0.6 ? 3.6 : 3);
    hug.light(cx, -cy + 8, 64);
  }

  // Everything that happened on a play that stayed in the park.
  async report(L, events, mine, start) {
    const { s, hud, sound, park, view } = this, has = (e) => events.find((x) => x.e === e), good = (yes) => (yes ? '#4d7a3a' : '#b43c22');
    const best = ['double_play', 'triple', 'double', 'single', 'catch', 'tag', 'force', 'error'].map(has).find(Boolean), runs = has('runs');
    const names = { double_play: 'Double play', triple: 'Triple', double: 'Double', single: 'Base hit', error: 'Error', catch: 'Caught', tag: 'Tagged out', force: 'Out' };
    if (best) {
      const forBat = ['triple', 'double', 'single', 'error'].includes(best.e), nice = forBat === mine;
      hud.call(names[best.e], runs ? `${runs.n} ${runs.n > 1 ? 'runs come' : 'run comes'} home` : best.who ?? best.by, good(nice));
      hud.booth(say(best.e, best)); sound.play('stamp', 0.8); sound.play(nice ? 'cheer' : 'groan', nice ? 0.9 : 0.6); park.cheer(nice ? 1 : 0.15);
      if (!forBat) { this.ump.place(-12, 20); this.ump.play('punchOut'); }
    }
    for (const [slot, p] of this.runners) { const r = L.runners.find((x) => x.slot === slot); if (r) p.base = r.out ? 'slump' : r.done ? 'cheer' : 'idle'; }
    await this.beat(tuning.pace.hold_play);
    if (this.settings.replays && has('double_play')) await this.replay(start, 'second');
  }
  async homeRun(L, events, mine, start) {
    const { s, hud, sound, park, fx, view } = this, run = events.find((e) => e.e === 'runs'), colors = [R.club(s, s.half).color, '#f0b429', '#f5e6c4'];
    hud.map(null); let i = L.stepNo - L.pathFrom; // the ball keeps flying after the rules stop caring
    this.free = (dt) => { i = Math.min(L.rest, i + dt * 60); const p = L.path[Math.floor(i)]; fx.ball.position.set(p[0], p[2], -p[1]); L.ball = p; };
    hud.call('Home run', `${L.runners[0].name}. ${run.n > 1 ? `${run.n} runs` : 'Just the one'}.`, '#b57f10'); hud.booth(say('home_run', L.runners[0]));
    sound.play('cheer', mine ? 1 : 0.4); if (mine) sound.play('rally', 0.8); else sound.play('groan', 0.8);
    park.cheer(mine ? 1 : 0.3); fx.fireworks(colors, mine ? 12 : 4);
    this.park.board.say({ rows: [], shout: 'GONE!', color: colors[0] });
    await this.beat(1.7);
    await this.cut(() => {
      this.free = null; fx.show(false);
      const p = this.bat; p.base = 'cheer'; p.place(40, 40); this.jog = [p, [63.6, 63.6]];
      this.camera = () => view.go([p.at.x + 13, 4.2, p.at.z - 15], [p.at.x + 1, 6.2, p.at.z + 4], 32, this.camAge < 0.05 ? 0 : 8); view.light(50, -50, 34);
      fx.burst('confetti', 55, 26, -52, { scale: 1.6 });
    });
    await this.beat(1.7); this.jog = null;
    if (this.settings.replays) await this.replay(start, 'bat');
  }

  // Plays the tape back, slowly, from a better seat.
  async replay(start, seat) {
    const tape = this.tape.filter((f) => f.t > start - 0.55 && f.t < start + (seat === 'bat' ? 2.1 : 5));
    if (tape.length < 20) return;
    const { view, hud, sound, fx } = this, cast = new Set(tape.flatMap((f) => f.cast.map((c) => c[0])));
    await this.cut(() => { this.show([...cast]); this.reel = { tape, t: tape[0].t }; });
    hud.replay(true); hud.map(null); this.mode = {};
    const side = this.side, turn = seat === 'second' ? tape.findIndex((f) => f.t > start + 1.2) : 0;
    if (turn > 0) this.reel.t = tape[turn].t;
    let cracked = false;
    this.camera = () => {
      const t = this.reel.t - start, b = fx.ball.position;
      this.rate = seat === 'second' ? 0.5 : t < 0.35 ? 0.22 : 0.7;
      if (seat === 'second') view.go([17, 6.5, -96], [0, 3, -122], 34, this.camAge < 0.05 ? 0 : 4);
      else if (t < 0.4) view.go([6.6 * side, 3.4, -7.4], [-1.8 * side, 4.6, 0], 36, this.camAge < 0.05 ? 0 : 3);
      else view.go([2, 6, 14], [b.x, b.y, b.z], 34, 3.4);
      if (t > 0 && !cracked && seat === 'bat') { cracked = true; sound.play('crack', 1, 0.6); view.shake(0.5); view.hit(0.7); fx.burst('spark', b.x, b.y, b.z, { scale: 1.2 }); }
    };
    view.light(seat === 'second' ? 0 : -1, seat === 'second' ? -120 : 0, 30);
    this.skip = false; this.fx.show(true);
    await this.until(() => !this.reel || this.reel.t >= tape.at(-1).t || (this.skip && this.camAge > 0.4));
    this.reel = this.camera = null; this.rate = 1; hud.replay(false); fx.show(false); this.mode = null;
  }

  // Moves every body to where the rules say it is.
  playLive(dt) {
    const { L, sound, fx } = this;
    if (!L.over) {
      this.acc += dt;
      while (this.acc >= DT && !L.over) { this.was = L.ball; L.step(); this.acc -= DT; }
      const k = clamp(this.acc / DT, 0, 1), b = L.ball, w = this.was;
      fx.ball.position.set(lerp(w[0], b[0], k), Math.max(0.24, lerp(w[2], b[2], k)), -lerp(w[1], b[1], k));
    }
    L.fielders.forEach((f, i) => {
      const p = this.nine[i], held = L.holder === i;
      p.at.y = i === 0 ? Math.max(0, MOUND * (1 - Math.hypot(f.at[0], f.at[1] - 60.5) / 9)) : 0;
      p.run(f.at[0], f.at[1], dt);
      if (p.speed < 1 && !held) p.facing(L.ball[0], L.ball[1]);
      if (f.stun > 0.6 && !p.clip) p.play('scoop');
    });
    if (L.holder !== this.lastHolder && L.holder >= 0) {
      const p = this.nine[L.holder], low = this.was[2] < 2.2;
      p.play(this.was[2] > 6 ? 'reachUp' : low ? 'scoop' : 'glove'); sound.play('pop', 0.8);
      if (low) fx.burst('dust', L.ball[0], 0.4, -L.ball[1], { scale: 0.5 });
    }
    if (L.mode === THROWN && this.lastMode === HELD) { const p = this.nine[this.lastHolder]; p.facing(...field.bases[L.throwBase]); p.play('toss', { rate: 2 }); sound.play('throw', 0.9); }
    if (L.mode === HELD && L.holder >= 0 && !L.over) this.nine[L.holder].handAt('l', fx.ball.position);
    if (L.landed > 0 && !this.bounced && L.stepNo >= L.landed) { this.bounced = true; sound.play('thump', 0.5); fx.burst(Math.hypot(...L.ball) > 150 ? 'grass' : 'dust', L.ball[0], 0.3, -L.ball[1], { scale: 0.7 }); }
    if (L.stepNo < 3) this.bounced = false;
    this.lastHolder = L.holder >= 0 ? L.holder : this.lastHolder; if (L.mode === LOOSE) this.lastHolder = -1; this.lastMode = L.mode;
    for (const r of L.runners) {
      const p = this.runners.get(r.slot);
      if (r.out && L.over) continue;
      if (r.out || r.done) { if (r.done && !L.homer) p.base = 'cheer'; continue; }
      const [x, y] = runnerAt(r.p), left = r.goal - r.p, close = left > 0 && left < 0.13 && r.goal > 1 && (L.mode !== LOOSE || L.hard < 0.3);
      if (close && p.base !== 'slide') { p.base = 'slide'; p.stop(); sound.play('skid', 0.6); fx.burst('dust', x, 0.4, -y, { scale: 1.2 }); }
      if (left <= 0 && p.base === 'slide') p.base = 'idle';
      if (r.from === 0 && this.time - this.swungAt < 0.3) continue;
      p.run(x, y, dt);
    }
    // The gold ring marks who you are; the white one, where a fly ball comes down.
    const me = L.humanField && L.selected >= 0 ? this.nine[L.selected] : null, down = L.path[Math.max(0, L.landed - L.pathFrom)];
    fx.tag.visible = !!me && !L.over; if (me) { fx.tag.position.set(me.at.x, 0.12, me.at.z); fx.tag.scale.setScalar(2.1); fx.tag.material.color.set(GOLD); }
    fx.ring.visible = L.mode === LOOSE && L.landed > L.stepNo && !L.homer && !L.over && !!down;
    if (fx.ring.visible) { fx.ring.position.set(down[0], 0.12, -down[1]); fx.ring.scale.setScalar(3 + (L.landed - L.stepNo) * 0.05); fx.ring.material.color.set('#ffffff'); }
    this.hud.map(L, [R.club(this.s, this.s.half).color, R.club(this.s, 1 - this.s.half).color]);
    const slid = L.events.find((e) => e.e === 'takeout');
    if (slid && !this.told) { this.told = 1; this.hud.call(slid.ok ? 'Taken out' : 'Slid too soon', slid.ok ? 'No throw to first' : '', '#b43c22'); this.hud.booth(say('takeout')); sound.play('punch'); this.view.shake(0.8); fx.burst('dust', 0, 1, -127, { scale: 2 }); }
  }

  // ---------------------------------------------------------------- between halves, fights and the end

  async interval() {
    const { s, hud, sound } = this;
    this.shot = ''; this.sound.loop('song', 0.7);
    await this.cut(() => { this.show([]); this.fx.show(false); this.camera = (t) => this.view.go([Math.sin(t * 0.1) * 60, 30, 60], [Math.sin(t * 0.1) * -20, 28, -200], 40, this.camAge < 0.05 ? 0 : 2); this.view.light(0, -90, 150); });
    hud.hideCard(); hud.booth(say('break'));
    const mine = s.humans[s.half];
    hud.panel(`<h2>${s.half ? 'Bottom' : 'Top'} of inning ${s.inning}</h2>${hud.score(s)}<p style="margin-top:14px">${mine ? 'You are up to bat.' : 'You take the field.'}${s.highlights.length ? ` ${s.highlights.at(-1)}.` : ''}</p><div class="row"><button data-act="next" class="plate red">${mine ? 'Grab a bat' : 'Grab a glove'}</button></div>`);
    await new Promise((r) => { this.next = r; });
    hud.panel(''); sound.loop('song', 0);
    R.leaveBreak(s);
  }

  // Tap as the ring lands. Best of five.
  async scrap() {
    const { s, hud, sound, fx, view, park } = this, cpu = R.scrapCpu(s), rows = [[], []], t = tuning.scrap;
    this.shot = '';
    const fighters = [this.fielderAt(0, 2), this.fielderAt(1, 2)], ring = [0, 1].flatMap((side) => [3, 4, 5, 6, 7, 8].map((i) => [this.fielderAt(side, i), side]));
    await this.cut(() => {
      this.show([...fighters, ...ring.map((r) => r[0]), this.ump]);
      fighters.forEach((p, i) => { p.base = 'guard'; p.place(i ? -2.3 : 2.3, 34); p.facing(i ? 5 : -5, 34); p.snap(); });
      ring.forEach(([p, side], i) => { const a = 0.1 + (i / (ring.length - 1)) * 2.94, r = 10.5 + (i % 2) * 3.4; // behind the fight, so nobody blocks the camera
        p.base = i % 4 === 0 ? 'cheer' : 'guard'; p.place(Math.cos(a) * r, 34 + Math.sin(a) * r); p.facing(0, 34); p.snap(); });
      this.ump.base = 'safe'; this.ump.place(0, 41); this.ump.facing(0, 0); this.ump.snap();
      this.camera = (T) => { const a = Math.sin(T * 0.35) * 0.5; view.go([Math.sin(a) * 15, 6.2, -34 + Math.cos(a) * 15], [0, 4.4, -34], 34, this.camAge < 0.05 ? 0 : 3); };
      view.light(0, -34, 24);
    });
    hud.hideCard(); sound.play('bell'); sound.loop('crowd', 1); park.cheer(1); hud.call('Scrap!', 'Tap when the ring lands', '#b43c22'); hud.booth(say('scrap'));
    park.board.say({ rows: [], shout: 'SCRAP!', color: '#7d2c19' });
    await this.beat(1.6);
    let winner = -1;
    for (let i = 0; winner < 0; i++) {
      const life = t.ring_time - t.ring_faster * i, from = this.time + 0.25 + Math.random() * 0.5; let hit = null;
      this.mode = {
        press: (act) => { if (hit === null && this.time > from - 0.2) hit = (this.time - from - life) / t.good; },
        paint: (g) => {
          const x = innerWidth / 2, y = innerHeight * 0.47, k = (from + life - this.time) / life;
          rows.forEach((row, side) => row.forEach((e, n) => this.disc(g, x + (side ? -1 : 1) * (70 + n * 26), innerHeight * 0.14, 9, Math.abs(e) <= 1 ? GOLD : '#0b1416aa')));
          this.circle(g, x, y, 44, GOLD, 12, 0.75); if (k < 1 && hit === null) this.circle(g, x, y, Math.max(1, 44 + k * 170), '#fff', 6);
        },
      };
      hud.buttons([{ go: 'go', label: 'SWING', x: 6, y: 20, s: 128, k: '#b43c22' }]);
      await this.until(() => hit !== null || this.time > from + life + t.good * 2);
      const mine = hit ?? 3; rows[1].push(mine); rows[0].push(cpu[i]);
      const a = Math.abs(mine) <= 1, b = Math.abs(cpu[i]) <= 1;
      const land = (p, q, left) => { p.play(left ? 'jabLeft' : 'jab', { then: 'guard' }); q.play('reel', { then: 'guard' }); fx.burst('spark', q.at.x, 5.2, q.at.z, { scale: 0.7 }); fx.burst('sweat', q.at.x, 5.4, q.at.z); };
      if (a) land(fighters[1], fighters[0], i % 2);
      if (b) { await this.wait(a ? 0.16 : 0); land(fighters[0], fighters[1], i % 2); }
      if (a || b) { this.freeze = 0.07; view.shake(0.9); view.hit(0.7); sound.play('punch', 1, a && !b ? 1 : 0.85); park.cheer(1); } else sound.play('whoosh');
      hud.call(a && b ? 'Both land' : a ? 'You land one' : b ? 'That hurt' : 'Two misses', '', a ? '#4d7a3a' : '#b43c22');
      winner = R.scrapScore(rows[0], rows[1]).winner;
      await this.wait(0.75);
    }
    this.mode = null; hud.buttons([]);
    const mine = s.humans[winner];
    fighters[winner].base = 'cheer'; fighters[1 - winner].base = 'slump'; fighters[1 - winner].play('reel', { then: 'slump' });
    ring.forEach(([p, side]) => { p.base = side === winner ? 'cheer' : 'slump'; });
    sound.play('bell'); sound.play(mine ? 'cheer' : 'groan'); park.cheer(mine ? 1 : 0.4); if (mine) fx.burst('confetti', 0, 14, -34, { scale: 1.5 });
    hud.call(mine ? 'You won the scrap' : 'They won the scrap', mine ? 'Your bats are fired up' : 'Their bats are fired up', mine ? '#4d7a3a' : '#b43c22');
    R.finishScrap(s, winner); hud.bug(s);
    await this.beat(2.4);
  }

  async result() {
    const { s, hud, sound, fx, park } = this, won = s.score[1] > s.score[0];
    this.store.match = null; this.store.save(); this.shot = '';
    await this.cut(() => {
      const nine = field.spots.map((_, i) => this.fielderAt(won ? 1 : 0, i));
      this.show(nine);
      nine.forEach((p, i) => { p.base = i % 4 === 3 ? 'idle' : 'cheer'; const a = (i / 9) * 6.283; p.place(Math.cos(a) * 5.5, 46 + Math.sin(a) * 4); p.facing(0, 0); p.snap(); });
      this.view.light(0, -46, 24);
      this.camera = (t) => this.view.go([Math.sin(t * 0.25) * 9, 5, -22], [0, 8.5, -52], 38, this.camAge < 0.05 ? 0 : 2);
      this.party = (t) => { for (const [i, p] of nine.entries()) if (i % 4 !== 3) p.lift = Math.max(0, Math.sin(t * 7 + i * 1.7)) * 0.7; };
    });
    hud.hideCard(); sound.play(won ? 'win' : 'lose'); sound.loop('song', 0.8); park.cheer(1); fx.fireworks([R.club(s, won ? 1 : 0).color, '#f0b429', '#f5e6c4'], won ? 18 : 5);
    park.board.say({ rows: [], shout: won ? 'WINNERS' : 'FINAL', color: R.club(s, won ? 1 : 0).color });
    hud.call(won ? 'You win' : 'You lose', `${s.score[1]} to ${s.score[0]}`, won ? '#4d7a3a' : '#b43c22');
    await this.beat(3.4);
    hud.panel(`<h2>${won ? 'That is the ball game' : 'They got away with it'}</h2>${hud.score(s)}${s.highlights.length ? `<ul style="margin-top:14px">${s.highlights.map((h) => `<li>${h}</li>`).join('')}</ul>` : ''}<div class="row"><button data-act="again" class="plate red">Play again</button><button data-act="play" class="plate">Change clubs</button><button data-act="home" class="plate">Front gate</button></div>`);
  }

  // ---------------------------------------------------------------- drawing on the glass

  px(v) { const p = v.clone().project(this.view.camera); return [(p.x * 0.5 + 0.5) * innerWidth, (0.5 - p.y * 0.5) * innerHeight]; }
  axes() { const o = this.px(zone(0, 0)), a = this.px(zone(1, 0)), b = this.px(zone(0, 1)); return { o, ux: a[0] - o[0], uy: b[1] - o[1] }; }
  zoneAt(x, y, max) { const { o, ux, uy } = this.axes(); return [clamp((x - o[0]) / ux, -max, max), clamp((y - o[1]) / uy, -max, max)]; }
  nudge(aim, dx, dy, max) { const { ux, uy } = this.axes(), k = Math.max(1, 80 / Math.abs(ux)); return [clamp(aim[0] + dx / (ux * k) * 1.15, -max, max), clamp(aim[1] + dy / (uy * k) * 1.15, -max, max)]; }
  circle(g, x, y, r, color, w, alpha = 1) { g.globalAlpha = alpha * 0.5; g.strokeStyle = '#0b1416'; g.lineWidth = w + 3; g.beginPath(); g.arc(x, y, r, 0, 7); g.stroke(); g.globalAlpha = alpha; g.strokeStyle = color; g.lineWidth = w; g.beginPath(); g.arc(x, y, r, 0, 7); g.stroke(); g.globalAlpha = 1; }
  disc(g, x, y, r, color) { g.fillStyle = color; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
  line(g, pts, color, w) { g.strokeStyle = color; g.lineWidth = w; g.beginPath(); pts.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](...p)); g.stroke(); }
  drawZone(g, landed) {
    const q = [[-1, 1], [1, 1], [1, -1], [-1, -1]].map(([x, y]) => this.px(zone(x, y)));
    g.lineJoin = 'round'; g.setLineDash([]);
    this.line(g, [...q, q[0], q[1]], '#0b141680', 6); this.line(g, [...q, q[0], q[1]], '#f7ead0', 2.5);
    g.globalAlpha = 0.28; for (const t of [-1 / 3, 1 / 3]) { this.line(g, [this.px(zone(t, 1)), this.px(zone(t, -1))], '#f7ead0', 1.5); this.line(g, [this.px(zone(-1, t)), this.px(zone(1, t))], '#f7ead0', 1.5); } g.globalAlpha = 1;
    if (landed) { const [x, y] = this.px(zone(landed.x, landed.y)); this.disc(g, x, y, 9, '#0b1416'); this.disc(g, x, y, 7, R.isStrike(landed) ? GOLD : '#a9d8e0'); }
  }

  // ---------------------------------------------------------------- every frame

  update(real) {
    const { view, park, fx, hud } = this;
    let dt = this.paused ? 0 : Math.min(real, 0.05);
    if (this.freeze > 0) { this.freeze -= dt; dt = 0; }
    this.camAge += dt; this.time += dt;
    const slow = dt * this.rate, scale = (innerHeight * Math.min(devicePixelRatio, 2) * view.scale) / (2 * Math.tan((view.camera.fov * Math.PI) / 360));
    if (!this.paused) this.mode?.frame?.(dt);
    if (this.pitch && dt) fx.ball.position.copy(this.pitchAt((this.time - this.pitch.t0) / this.pitch.f.time));
    if (this.pitch?.f.loaded && Math.random() < dt * 40) fx.burst('oil', ...fx.ball.position.toArray());
    if (this.loose) { this.loose.v.y -= 32 * dt; fx.ball.position.addScaledVector(this.loose.v, dt); }
    if (this.reel) this.roll(slow);
    else {
      if (this.L && !this.free) this.playLive(dt);
      this.free?.(dt); this.party?.(this.time);
      if (this.jog) { const [p, to] = this.jog, x = p.at.x, y = -p.at.z, d = Math.hypot(to[0] - x, to[1] - y); if (d > 1) p.run(x + ((to[0] - x) / d) * 15 * dt, y + ((to[1] - y) / d) * 15 * dt, dt); }
      if (dt) for (const p of this.on) p.update(dt, this.time);
      if (dt && (this.pitch || this.L)) this.record();
    }
    this.camera?.(this.time);
    if (dt) this.tasks = this.tasks.filter((t) => { if (!t.test()) return true; t.resolve(); return false; });
    park.update(dt, this.time, scale); view.update(dt || 0.0001, this.time);
    fx.update(slow, view.camera, scale, () => this.sound.play('thump', 0.6, 0.6));
    hud.ctx.clearRect(0, 0, innerWidth, innerHeight);
    if (!this.paused && !hud.open) this.mode?.paint?.(hud.ctx);
  }
  record() {
    this.tape.push({ t: this.time, ball: this.fx.ball.position.clone(), cast: this.on.map((p) => [p, p.at.x, p.at.y, p.at.z, p.turn, p.pose.slice(), p.bat?.visible]) });
    if (this.tape.length > 720) this.tape.splice(0, 60);
  }
  roll(dt) {
    const r = this.reel, i = r.tape.findIndex((f) => f.t > r.t), b = r.tape[i], a = r.tape[Math.max(0, i - 1)];
    r.t += dt;
    if (!b) return;
    const k = clamp((r.t - dt - a.t) / Math.max(1e-4, b.t - a.t), 0, 1);
    this.fx.ball.position.lerpVectors(a.ball, b.ball, k);
    b.cast.forEach(([p, x, y, z, turn, pose, bat], n) => {
      const o = a.cast[n]?.[0] === p ? a.cast[n] : b.cast[n];
      p.root.position.set(lerp(o[1], x, k), lerp(o[2], y, k), lerp(o[3], z, k)); p.turn = turn; p.root.rotation.y = turn; p.look3 = null;
      for (let j = 0; j < pose.length; j++) p.pose[j] = lerp(o[5][j], pose[j], k);
      if (p.bat) p.bat.visible = bat;
      p.solve();
    });
  }
}
