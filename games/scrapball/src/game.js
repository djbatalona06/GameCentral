// The show: takes the rulebook's answers and turns them into people, cameras, sound and thumbs.
// Each part of a game is an async function that waits on the game clock, so the whole evening reads top to bottom.
import * as THREE from 'three';
import * as R from './rules.js';
import { DT, HELD, LivePlay, LOOSE, THROWN, runnerAt } from './live.js';
import { Person, TALL, kitFor } from './people.js';
import { CONTACT_AT, RELEASE_AT } from './poses.js';
import * as Account from './account.js';
import { say } from './booth.js';
import { bush } from './bush.js';
import { aim as frameUp, seat, seats, CAMS } from './cameras.js';
import { Career } from './career.js';
import { Dog } from './dogs.js';
import { Dugout } from './dugout.js';
import { Link } from './link.js';
import { PreGame } from './pregame.js';
import { CITIES } from './skyline.js';
import { Props, tantrum } from './tantrums.js';

const { clamp, lerp, tuning, field } = R;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
// The strike zone in feet: half width, half height, middle.
const ZW = 1.15, ZH = 1.4, ZY = 3.55, MOUND = 0.75;
const zone = (x, y, z = 0) => V(x * ZW, ZY + y * ZH, z);
const NUMBERS = [7, 23, 44, 99, 12, 21, 8, 5, 17, 27, 36, 2], ARMS = [31, 42, 55];
// What you can say and do from the field between pitches. None of it changes the game.
const FANS = { words: ['Let’s go!', 'Nice catch!', 'You good out there?', 'Louder!'], acts: [['wave', 'WAVE'], ['tip', 'TIP CAP'], ['flex', 'FLEX'], ['point', 'POINT']] };
const TIMING = 0.7; // where the shrinking ring should be tapped, as a share of its life
const GOLD = '#ffd257', RED = '#b43c22', TEAL = '#28586a';
const copy = (x) => JSON.parse(JSON.stringify(x)), seed = () => Math.floor(Math.random() * 2 ** 31);

export class Game {
  constructor({ view, park, hud, sound, fx, store }) {
    Object.assign(this, { view, park, hud, sound, fx, store, settings: store.settings });
    this.time = 0; this.rate = 1; this.freeze = 0; this.tasks = []; this.run = 0; this.mode = null; this.steer = [0, 0];
    this.people = new Map(); this.on = []; this.tape = []; const { you, them, level, full } = this.settings, known = (id, or) => (Object.hasOwn(R.clubs, id) ? id : or);
    this.pick = { you: known(you, 'grifters'), them: known(them, 'haymakers'), level: [0, 1, 2].includes(level) ? level : 1, full }; if (this.pick.you === this.pick.them) this.pick.them = R.clubs[this.pick.you].rival;
    this.orbit = 0; this.camera = null; this.ump = new Person({ name: 'UMP' }, null, { role: 'ump' }); view.scene.add(this.ump.root);
    // me: the side this phone plays. 1 is the home team and pitches first. kind: quick, career, practice or link.
    this.me = 1; this.kind = 'quick'; this.link = null; this.outfit = null; this.colors = Object.fromEntries(Object.entries(R.clubs).map(([id, c]) => [id, c.color]));
    this.props = new Props(view.scene); this.dogs = [0, 1].map(() => [new Dog('bowey'), new Dog('dolly')]);
    for (const d of this.dogs.flat()) view.scene.add(d.root);
    this.dugout = new Dugout(this); this.career = new Career(this); this.pregame = new PreGame(this); this.career.wear();
    bush.onopen = (host) => this.linked(host); bush.oncancel = () => { if (this.link) this.dropped(); };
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
  stop() { this.run++; this.tasks = []; this.mode = this.L = this.pitch = this.reel = this.camera = null; this.rate = 1; this.freeze = 0; this.paused = false; this.fx.show(false); this.hud.buttons([]); this.hud.tip(''); this.hud.replay(false); this.hud.map(null); this.hud.tools(false); this.hud.signs(null); this.dugout.hide(); this.hud.hush(); this.props.clear(); this.words = this.free = this.party = this.jog = this.loose = null; this.hold = 0; this.quiet = false; }
  set(key, value) { this.settings[key] = value; this.store.save(); this.sound.mix(); this.view.calm = this.settings.calm; if (key === 'city' && this.s) this.visit(); if (key.startsWith('cam')) { this.camAge = 0; if (this.nine && ['plate', 'mound'].includes(this.shot)) this.seat(); } }
  // Something a quest may be waiting for. at overrides the game being played.
  note(what, n = 1, at = {}) {
    const { store, s } = this, a = store.account; Account.refresh(a, Date.now());
    const won = Account.count(a, what, n, { mode: this.kind, full: !!s?.fullScrap, ...at });
    if (won.length) { this.sound.play('rally', 0.7); this.hud.toast(`Quest done: ${won.map((q) => `${q.text}. +${q.xp} XP, +${q.coins} coins`).join('. ')}`); if (store.career) Account.bankXp(a, store.career); }
    store.save();
  }
  buzz(ms) { if (this.settings.buzz) navigator.vibrate?.(ms); }
  asked() { return new Promise((r) => { this.next = r; }); }

  menu(act, value) {
    const { hud, pick, sound } = this;
    if (act === 'pause') {
      if (document.body.dataset.screen !== 'play' || hud.open || !this.s || this.s.phase === R.OVER) return;
      this.timeOut(true);
      hud.panel(`<h2>Time out</h2>${hud.score(this.s)}<div class="row"><button data-act="resume" class="plate red">Play on</button><button data-act="settings" class="plate">Settings</button><button data-act="help" class="plate">How to play</button><button data-act="home" class="plate">${{ practice: 'Done', link: 'Leave the game' }[this.kind] ?? 'Leave (saved)'}</button></div>`);
      return;
    }
    sound.play('press', 0.7);
    if (this.career.menu(act, value) || this.pregame.menu(act, value)) return;
    if (act === 'resume' || act === 'close') { hud.panel(''); if (this.paused && act === 'close') { this.paused = false; this.menu('pause'); } else if (this.paused) this.timeOut(false); }
    if (act === 'settings') { const s = this.settings, tick = (key, text) => `<label>${text}<input type="checkbox" ${s[key] ? 'checked' : ''} data-set="${key}"></label>`, slide = (key, text) => `<label>${text}<input type="range" min="0" max="1" step="0.05" value="${s[key]}" data-set="${key}"></label>`;
      hud.panel(`<h2>Settings</h2>${slide('music', 'Music')}${slide('sfx', 'Sounds')}
      <label>City behind the fence<select data-set="city">${Object.entries(CITIES).map(([id, name]) => `<option value="${id}" ${s.city === id ? 'selected' : ''}>${name}</option>`).join('')}</select></label>
      <label>Batting camera${this.camPick('bat')}</label><label>Pitching camera${this.camPick('pitch')}</label>
      ${tick('marker', 'Show where the pitch will cross')}${tick('replays', 'Show replays')}${tick('buzz', 'Buzz the phone on big hits')}${tick('calm', 'Calm camera (less shaking and flashing)')}
      <div class="row"><button data-act="close" class="plate red">Done</button><a class="plate small" href="./licences.txt" target="_blank" rel="noopener">Credits</a></div>`); }
    if (act === 'help') hud.panel(`<h2>How to play</h2><ul>
      <li><b>Pitch.</b> Pick a pitch and drag to aim. Hold THROW for speed, let go, then tap when the ring meets the gold circle.</li>
      <li><b>Bat.</b> Drag the sight to where the ball will cross. Swing as the ring closes. CONTACT is easy, POWER is risky.</li>
      <li><b>Field.</b> Your players chase the ball. Drag to run one yourself. Tap a base to throw there. Gold means hurry.</li>
      <li><b>Run.</b> GO sends everybody, BACK calls them home. STEAL before the pitch.</li>
      <li><b>Full Scrap.</b> LOAD UP the ball, LEAN IN to a pitch, TAKE OUT the fielder at second. It all fills Bad Blood, and when that is full, everybody fights.</li>
      <li><b>Bench.</b> Swap a tired hitter for a fresh one. Whoever comes out stays out.</li>
      <li><b>Dugout.</b> Open while you bat. Tap any hitter to send them up next, or play four little games for stars. Stars lift your bats until the half is over.</li>
      <li><b>Fans.</b> In the field, between pitches, FANS lets any fielder shout or wave to the crowd. It is only for fun.</li>
      <li><b>Sign Lift.</b> Copy the catcher's signs before you bat and you will know the first pitch.</li>
      <li><b>Career.</b> Win games to earn XP, and spend it on the players you choose. The top four reach the playoffs.</li>
      <li><b>Quests and shop.</b> New quests every day and every Monday pay XP and coins. Coins buy clothes for good, and new players for this career.</li>
      <li><b>Two phones.</b> Sit side by side on the same Wi-Fi or hotspot and play each other.</li>
      <li><b>Keys.</b> Mouse to aim, click or Space to throw and swing. Z contact, C power, 1 2 3 4 bases, G go, B back, T steal, L dirty trick, M dugout, Shift switch or fans.</li></ul>
      <div class="row"><button data-act="close" class="plate red">Got it</button></div>`);
    if (act === 'home') { hud.panel(''); sound.hush(false); if (this.link) { this.link = null; bush.hangUp(); } this.title(); }
    if (act === 'solo') { this.link = null; bush.hangUp(); hud.panel(''); sound.hush(false); this.s = this.kept; this.s.humans[1 - this.me] = false; this.begin(); }
    if (act === 'relink') { hud.panel(''); bush.again(); }
    if (act === 'phones') bush.show();
    if (act === 'practice') hud.panel(`<h2>Practice</h2><p>No score, and nothing to lose. Stay as long as you like.</p><div class="row">${['Pitching', 'Hitting', 'Dugout games', 'Sign lift'].map((t, i) => `<button data-act="yard" data-value="${i}" class="plate ${i ? '' : 'red'}">${t}</button>`).join('')}<button data-act="close" class="plate small">Back</button></div>`);
    if (act === 'yard') { hud.panel(''); if (value === '2') this.dugoutYard(); else if (value === '3') this.signYard(); else this.pregame.open('practice', +value); }
    if (act === 'drill') this.dugout.play(+value);
    if (act === 'dugout') { if (this.s?.phase === R.BREAK) this.next?.('dugout'); else if (this.canVisit()) this.visitDugout(); }
    if (act === 'field' && this.dugout.open) { if (this.dugout.practice) { this.title(); this.menu('practice'); } else this.dugout.hide(); }
    if (act === 'call-up' && this.dugout.open && R.callUp(this.s, this.me, +value)) { this.link?.say('up', { slot: +value }); this.dugout.reorder(); }
    if (act === 'fans') this.fansCard(+value);
    if (act === 'fan-say' || act === 'fan-do') { hud.panel(''); this.playToFans(act === 'fan-say' ? { text: FANS.words[+value] } : { clip: FANS.acts[+value][0] }); }
    if (act === 'bench' && this.quiet && !hud.open) { this.timeOut(true); this.out = null; this.benchCard(); }
    if (act === 'out') { this.out = +value; this.benchCard(); }
    if (act === 'in') this.swapIn(this.out, +value);
    if (act === 'sign' || act === 'skip') this.next?.(act === 'skip' ? 'skip' : +value);
    if (act === 'play') this.setup();
    if (act === 'continue') { this.s = copy(this.store.match); this.begin(); }
    if (act === 'club' && this.link) { if (value !== pick.them) { pick.you = value; this.link.say('club', { club: pick.you, level: pick.level, full: pick.full }); this.setup(); } } else if (act === 'club') { pick.you = value; if (pick.them === value) pick.them = R.clubs[value].rival; if (pick.them === value) pick.them = Object.keys(R.clubs).find((c) => c !== value); this.setup(); }
    if (act === 'rival') { const ids = Object.keys(R.clubs).filter((c) => c !== pick.you); pick.them = ids[(ids.indexOf(pick.them) + 1) % ids.length]; this.setup(); }
    if (act === 'level') pick.level = +value;
    if (act === 'rules') pick.full = !!value;
    if (act === 'level' || act === 'rules') { hud.picks(pick.level, pick.full); this.link?.say('club', { club: pick.you, level: pick.level, full: pick.full }); }
    if ((act === 'start' || act === 'again') && !this.link) { hud.panel(''); this.pregame.open('quick'); } else if (act === 'start' || act === 'again') {
      hud.panel('');
      this.s = R.newMatch({ seed: seed(), fullScrap: pick.full, home: pick.you, away: pick.them, humans: [!!this.link, true], difficulty: pick.level });
      this.link.start(); this.link.say('go', { s: this.s, fresh: true });
      this.begin(true);
    }
    if (act === 'next') this.next?.('next');
  }

  camPick(job) { const key = job === 'bat' ? 'camBat' : 'camPitch', now = seat(this.settings[key], job); return `<select data-set="${key}" aria-label="${job === 'bat' ? 'Batting' : 'Pitching'} camera">${seats(job).map((id) => `<option value="${id}" ${CAMS[id] === now ? 'selected' : ''}>${CAMS[id].name}</option>`).join('')}</select>`; }

  title() {
    this.stop(); this.show([]); this.hud.screen('title'); this.hud.panel('');
    document.querySelector('[data-act=continue]').hidden = !this.store.match; document.querySelector('#title [data-act=career]').textContent = this.store.career ? 'My career' : 'Career';
    this.career.wear(); this.park.visit(this.settings.city === 'home' ? R.clubs[this.store.career?.club ?? this.pick.you].city : this.settings.city); this.seatDogs();
    this.sound.loop('song', 1); this.sound.loop('crowd', 0.12);
    this.camera = (t) => { const a = this.orbit = t * 0.045 + 0.4; this.view.go([Math.sin(a) * 150, 34 + Math.sin(t * 0.13) * 12, Math.cos(a) * 95 - 60], [Math.sin(a) * -30 - 10, 24, -170], 44, this.time < 0.1 ? 0 : 2); };
    this.view.light(0, -90, 150);
    this.park.board.say({ rows: [], shout: 'SCRAPBALL', color: '#7d2c19' });
  }

  // The two star hitters square up at the plate while you choose.
  setup() {
    this.stop();
    const { hud, pick } = this; if (this.link) { R.repaint(); this.outfit = null; } else this.career.wear(pick.you);
    hud.screen('setup'); hud.versus(pick.you, pick.them); hud.picks(pick.level, pick.full); hud.guest(this.link && !this.link.host, !this.link);
    this.faceOff(pick.you, pick.them);
  }
  faceOff(you, them) {
    const star = (c) => R.clubs[c].lineup.toSorted((a, b) => b.power + b.contact - a.power - a.contact)[0], pick = { you, them };
    this.hud.colors(R.clubs[you].color, R.clubs[them].color);
    const pair = [[you, true, -3.6], [them, false, 3.6]].map(([c, home, x]) => { const p = this.cast(c, home, 'bat', { ...star(c), number: NUMBERS[R.clubs[c].lineup.indexOf(star(c))] }, 512); p.base = 'waggle'; p.bat.visible = true; p.place(x, 4); p.facing(x * 0.3 + 5 * Math.sign(p.hand === 'L' ? -1 : 1) * 0.25, -14); p.look3 = V(x * 0.4, 6, 14); p.snap(); return p; });
    this.show(pair);
    this.camera = (t) => this.view.go([Math.sin(t * 0.3) * 0.8, 5.2, 19], [0, 3.7, -4], 25, this.camAge < 0.1 ? 0 : 3);
    this.camAge = 0; this.view.light(0, -4, 22);
    this.park.board.say({ rows: [], shout: 'TONIGHT', color: R.clubs[pick.them].color });
    this.sound.loop('song', 1);
  }

  // Behind the career pages: your best hitter, or whoever you are looking at, wearing whatever you just picked.
  stage(club, fresh, who, aside = 0) {
    const best = who ?? R.clubs[club].lineup.toSorted((a, b) => b.power + b.contact - a.power - a.contact)[0], hits = 'bats' in best;
    this.hud.screen('career'); this.hud.colors(R.clubs[club].color, R.clubs[R.clubs[club].rival].color);
    const p = this.cast(club, true, hits ? 'bat' : 'field', { ...best, number: best.number ?? (hits ? NUMBERS[best.skill] : ARMS[best.skill - R.SIGNED]) }, 512);
    p.base = hits ? 'waggle' : 'idle'; if (hits) p.bat.visible = true; p.place(aside, 4); p.facing(hits ? -7 : 0, hits ? -12 : -14); p.snap(); this.show([p]); p.look3 = V(-1, 5.6, 14);
    this.camera = (t) => this.view.go([Math.sin(t * 0.3) * 0.7, 5.6, 19], [0, 4.1, -4], 32, this.camAge < 0.1 ? 0 : 3);
    if (fresh) this.camAge = 0;
    this.view.light(0, -4, 22); this.sound.loop('song', 1); this.sound.loop('crowd', 0.12);
    this.park.visit(this.settings.city === 'home' ? R.clubs[club].city : this.settings.city);
    this.park.board.say({ rows: [], shout: R.clubs[club].short, color: R.clubs[club].color });
  }

  // ---------------------------------------------------------------- two phones

  linked(host) {
    if (this.link && this.kept) { this.link.host = host; if (host) { this.s = copy(this.kept); this.link.start(); this.link.say('go', { s: this.s }); this.begin(); } return; } // found each other again
    this.link = new Link(this, host); this.wire = { bush }; this.hud.panel(''); this.setup();
    this.link.say('club', { club: this.pick.you, level: this.pick.level, full: this.pick.full });
  }
  // The other phone picked a club. If it is ours too, the guest moves over.
  lobby() {
    const { pick, link } = this, { club, level, full } = link.lobby;
    if (document.body.dataset.screen !== 'setup') return;
    pick.them = club;
    if (!link.host) Object.assign(pick, { level, full });
    if (pick.you === club && !link.host) { pick.you = R.clubs[club].rival; link.say('club', { club: pick.you, level, full }); }
    if (pick.you === club) pick.them = R.clubs[club].rival; // for the moment it takes them to move
    this.setup();
  }
  dropped() {
    if (!this.link) return;
    if (!this.kept || this.s?.phase === R.OVER) { this.link = null; this.hud.toast('The other phone left.'); if (document.body.dataset.screen !== 'title') this.title(); return; }
    this.paused = true; this.sound.hush(true);
    this.hud.panel('<h2>The link dropped</h2><p>Your game is safe. Keep both phones close, on the same Wi-Fi or hotspot.</p><div class="row"><button data-act="relink" class="plate red">Find them again</button><button data-act="solo" class="plate">Let the computer play</button><button data-act="home" class="plate small">Leave</button></div>');
  }
  timeOut(on, tell = true) {
    if (tell) this.link?.say('time', { on });
    if (!tell && document.body.dataset.screen !== 'play') return;
    if (on && !tell) this.hud.panel('<h2>Time out</h2><p>The other dugout called time.</p><div class="row"><button data-act="resume" class="plate red">Play on</button></div>');
    if (!on) this.hud.panel('');
    this.paused = on; this.sound.hush(on);
  }

  // ---------------------------------------------------------------- the bench and the dugout

  // Only while you bat, before the pitcher starts. Two phones share one clock, so there it waits for the break between halves.
  canVisit() { return this.quiet && !this.link && !this.hud.open && !this.dugout.open && this.kind !== 'practice' && this.s.half === this.me; }
  // The pitcher waits. Afterwards the evening picks up from the same count.
  async visitDugout() { this.stop(); const id = this.run; this.shot = ''; await this.inDugout(); if (this.run === id) this.begin(); }
  async inDugout(practice = false) {
    this.mode = null; this.hud.tools(false); this.hud.hideCard(); this.hud.buttons([]);
    await this.cut(() => this.dugout.show(practice)); await this.until(() => !this.dugout.open);
  }
  earned(which, stars) { if (this.dugout.practice || !R.finishDrill(this.s, this.me, which, stars)) return; this.link?.say('drill', { which, stars }); if (stars) this.note('star', stars); }
  async dugoutYard() {
    this.stop(); const { pick, hud } = this; this.s = R.newMatch({ seed: seed(), home: pick.you, away: pick.them }); Object.assign(this.s, { half: 1, practice: true }); this.me = 1; this.kind = 'practice';
    this.career.wear(pick.you); hud.screen('play'); hud.bug(this.s); await this.inDugout(true);
  }

  // ---------------------------------------------------------------- playing to the crowd

  // The switch button's other job, while the ball is dead. First who, then what.
  fansCard(spot) {
    const { s, me, hud } = this, picked = Number.isInteger(spot); this.fan = picked ? spot : null;
    hud.panel(picked ? `<h2>${R.fielder(s, me, spot).name}</h2><p>Say something…</p><div class="outs">${FANS.words.map((w, i) => `<button data-act="fan-say" data-value="${i}" class="plate small gold">${w}</button>`).join('')}</div><p>…or do something.</p><div class="outs">${FANS.acts.map(([, name], i) => `<button data-act="fan-do" data-value="${i}" class="plate small">${name}</button>`).join('')}</div><div class="row"><button data-act="close" class="plate red">Back to the game</button></div>`
      : `<h2>Play to the fans</h2><p>Who is showing off?</p><div class="outs">${field.spots.map((x, i) => `<button data-act="fans" data-value="${i}" class="plate small">${x.pos}: ${R.fielder(s, me, i).name}</button>`).join('')}</div><div class="row"><button data-act="close" class="plate red">Back to the game</button></div>`);
  }
  // A quick look at that fielder, and back to the catcher's glove. The rules never hear about any of it.
  async playToFans({ text, clip }) {
    const { mode, camera, view, sound, hud, park } = this, p = this.nine[this.fan];
    if (!p || this.shot !== 'mound' || !this.quiet || !mode?.release) return;
    const old = { base: p.base, face: p.face, look3: p.look3 }, ghost = p.ghost.value, run = this.run;
    this.mode = {}; hud.buttons([]); hud.tip(''); hud.hideCard(); p.ghost.value = 0; p.look3 = null; p.base = 'idle'; p.face = Math.atan2(p.at.x > 0 ? 0.7 : -0.7, 0.8);
    const [dx, dz] = [Math.sin(p.face), Math.cos(p.face)], from = [p.at.x + dx * 15 + dz * 2, 6.4, p.at.z + dz * 15 - dx * 2];
    this.camAge = 0; this.camera = () => view.go(from, [p.at.x, 5.6, p.at.z], 32, this.camAge < 0.05 ? 0 : 3); view.light(p.at.x, p.at.z, 26);
    if (text) { p.play('point'); this.words = { p, text, till: this.time + 1.9 }; } else p.play(clip);
    sound.play('cheer', 0.5); park.cheer(0.6);
    await this.wait(1.95);
    if (this.run !== run) return;
    Object.assign(p, old); p.stop(); p.snap(); p.ghost.value = ghost; this.words = null; this.camera = camera; this.camAge = 0; this.mode = mode; view.light(0, -28, 46); hud.card(this.s); mode.redraw();
  }
  benchCard() {
    const { s, me, hud } = this, up = s.half === me, slots = up ? [s.batIndex[me], ...s.bases].map((slot, i) => [slot, ['Batter', 'On 1st', 'On 2nd', 'On 3rd'][i]]).filter(([slot]) => slot >= 0) : field.spots.map((x, i) => [R.slotAt(s, me, i), x.pos]).slice(1);
    this.out ??= slots[0][0];
    const stats = (p) => [['HIT', 'power'], ['MEET', 'contact'], ['RUN', 'speed'], ['GLOVE', 'glove'], ['ARM', 'arm']].map(([n, k]) => `${n} ${Math.round(p[k] * 10)}`).join(' &nbsp;');
    const now = R.batterAt(s, me, this.out);
    hud.panel(`<h2>The bench</h2><p><b>1. Who comes out?</b> They cannot come back this game.</p><div class="outs">${slots.map(([slot, job]) => `<button data-act="out" data-value="${slot}" class="plate small ${slot === this.out ? 'gold' : ''}">${job}: ${R.batterAt(s, me, slot).name}</button>`).join('')}</div>
      <p><b>2. Who goes in for ${now.name}?</b> ${stats(now)}</p><div class="ins">${[9, 10, 11].map((n) => { const p = R.player(s.clubs[me], n), ok = R.canSub(s, me, this.out, n); return `<button data-act="in" data-value="${n}" class="plate small" ${ok ? '' : 'disabled'}><b>${p.name}</b> ${ok ? stats(p) : 'Already played'}</button>`; }).join('')}</div><div class="row"><button data-act="resume" class="plate red">Close</button></div>`);
  }
  swapIn(slot, who) {
    const { s, me, link } = this, up = s.half === me;
    this.timeOut(false);
    if (!R.canSub(s, me, slot, who)) return;
    if (link && up) link.say('sub?', { slot, who }); // the pitching phone decides, because it knows if the ball has gone
    else { link?.say('sub', { slot, who }); this.swapped(me, slot, who); }
  }
  // The other phone wants a new batter. Only the pitching phone knows if there is still time.
  theirSub() {
    const { s, link } = this, m = link?.take('sub?');
    if (m && R.canSub(s, s.half, m.slot, m.who)) { link.say('sub', { up: true, slot: m.slot, who: m.who }); this.swapped(s.half, m.slot, m.who); }
  }
  swapped(side, slot, who) {
    const { s, hud } = this;
    if (!R.sub(s, side, slot, who)) return;
    this.setField(); this.seat(); hud.card(s); hud.call(R.batterAt(s, side, slot).name, side === s.half ? 'now batting' : 'into the field', TEAL); this.sound.play('rally', 0.6);
  }

  // ---------------------------------------------------------------- the cast

  cast(club, home, role, who, size = 256) {
    const key = `${club}:${home}:${role}:${who.name}`, wear = this.outfit?.club === club ? this.outfit : {}, fit = `${R.clubs[club].color}${JSON.stringify(wear)}`;
    let p = this.people.get(key);
    if (p && p.fit !== fit) { p.dispose(); this.people.delete(key); p = null; } // new clothes
    if (!p) {
      p = new Person(who, kitFor(R.clubs[club], home, wear), { role, left: role === 'bat' && who.bats === 'L', size }); p.fit = fit;
      this.people.set(key, p); p.root.visible = false; this.view.scene.add(p.root);
    }
    return p;
  }
  fielderAt(side, spot) {
    const s = this.s, n = spot ? s.lineup[side][R.slotAt(s, side, spot)] : -1, who = R.fielder(s, side, spot);
    return this.cast(s.clubs[side], side === 1, spot === 1 ? 'catch' : 'field', { ...who, number: n < 0 ? ARMS[R.onMound(s, side)] : NUMBERS[n] ?? who.number });
  }
  hitter(side, slot) { const who = R.batterAt(this.s, side, slot); return this.cast(this.s.clubs[side], side === 1, 'bat', { ...who, number: NUMBERS[this.s.lineup[side][slot]] ?? who.number }); }
  // Home dogs sit by first base, visiting dogs by third.
  seatDogs(ids = [this.pick.them, this.pick.you]) { this.dogs.forEach((pair, side) => pair.forEach((d, i) => { d.dress(R.clubs[ids[side]]); d.sit((side ? 1 : -1) * (50 - i * 3.6), 2.5 - i * 3.4, side ? -0.95 : 0.95); })); }
  visit() { this.park.visit(this.settings.city === 'home' ? R.club(this.s, 1).city : this.settings.city); }
  show(list) {
    for (const p of [...this.people.values(), this.ump]) { p.root.visible = list.includes(p); p.ghost.value = 0; p.stop(); p.speed = 0; p.lift = 0; p.at.y = 0; p.look3 = null; p.grab = {}; }
    this.on = list;
  }

  // Everybody to their places for the next pitch.
  setField() {
    this.props.clear();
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
    const id = this.run, { hud, s, park, sound, link } = this, me = this.me = link ? +link.host : +s.humans[1];
    this.kind = link ? 'link' : s.practice ? 'practice' : s.career >= 0 ? 'career' : 'quick'; this.kept = null;
    if (link) { R.repaint(); this.outfit = null; hud.frame = ''; } else this.career.wear(s.clubs[me]);
    if (this.kind !== 'career') this.pick = { you: s.clubs[me], them: s.clubs[1 - me], level: s.difficulty, full: s.fullScrap || this.kind === 'practice' };
    const colors = [R.club(s, 0).color, R.club(s, 1).color];
    hud.me = me; hud.panel(''); hud.screen('play'); hud.colors(colors[me], colors[1 - me]); park.dress(colors); this.visit(); this.seatDogs(s.clubs);
    hud.bug(s); hud.hideCard();
    sound.loop('song', 0); sound.loop('crowd', 0.5);
    const yard = s.half;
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
      if (link) { await link.sync(s); this.kept = copy(s); }
      hud.bug(s); this.board();
      if (s.phase === R.OVER) return this.result();
      if (this.kind === 'quick') { this.store.match = copy(s); this.store.save(); }
      if (this.kind === 'career') { this.store.careerMatch = copy(s); this.store.save(); }
      if (s.phase === R.BREAK) await this.interval();
      else if (s.phase === R.SIGNS) await this.signs();
      else if (s.phase === R.SCRAP) await this.scrap();
      else await this.onePitch();
      if (s.practice) Object.assign(s, R.practice(s, yard));
    }
  }
  board(foot) { const s = this.s; this.park.board.say({ title: `INNING ${s.inning}`, foot, rows: [0, 1].map((side) => ({ name: R.club(s, side).short, color: R.club(s, side).color, line: [...[0, 1, 2].map((i) => s.line[side][s.line[0].length > 3 ? i + s.line[0].length - 3 : i] ?? ''), s.score[side]] })) }); }

  async onePitch() {
    const { s, me } = this;
    const pitching = s.half !== me, look = pitching ? 'mound' : 'plate';
    this.steal = 0;
    if (this.shot === look && this.settled) this.setField();
    else await this.cut(() => { this.setField(); });
    this.shot = look; this.settled = true;
    this.hud.card(s); this.sound.loop('crowd', 0.42); this.hud.tools(!s.practice, !pitching && !this.link);
    this.view.light(0, pitching ? -28 : -26, 46);
    this.camera = () => {
      const cam = this.cam(), [at, to, fov] = frameUp(cam, R.sideSign(s), innerHeight < 500), b = this.fx.ball.position;
      if (cam.follow && this.pitch) for (const [i, v] of [b.x, b.y, b.z].entries()) to[i] = lerp(to[i], v, cam.follow);
      this.view.go(at, to, fov, this.camAge < 0.05 ? 0 : 3);
    };
    this.seat(); this.camAge = 0; this.quiet = true;
    const flight = await (pitching ? this.throwIt() : this.faceIt());
    this.quiet = false;
    await this.settle(...flight);
  }
  cam() { return this.shot === 'plate' ? seat(this.settings.camBat, 'bat') : seat(this.settings.camPitch, 'pitch'); }
  // From behind the plate, the catcher and the umpire are faded out.
  seat() { const cam = this.cam(), back = cam.at[2] > 0; this.far = !back; this.nine[1].ghost.value = back ? cam.hide : 0; this.ump.ghost.value = back ? 1.1 : 0; }

  // Somebody else's pitch: the computer's, or the one the other phone is about to throw.
  async theirPitch() {
    const { s, hud, link, fx } = this, arm = () => this.nine[0];
    const load = () => { R.loadUp(s); this.sound.play('jar', 0.6); hud.booth(say('loaded')); hud.bug(s); };
    if (link && s.half === this.me) {
      for (;;) {
        const m = await link.expect('load', 'relief', 'sub', 'windup');
        if (m.t === 'load' && R.canLoad(s)) load();
        if (m.t === 'relief' && R.canChangePitcher(s)) { R.changePitcher(s); this.setField(); this.seat(); hud.card(s); hud.call(R.pitcher(s).name, 'now pitching', TEAL); }
        if (m.t === 'sub') this.swapped(m.up ? s.half : 1 - s.half, m.slot, m.who);
        if (m.t !== 'windup') continue;
        const life = clamp(+m.life || 1, 0.4, 3), end = this.time + life;
        this.quiet = false; if (s.signReward && R.PITCHES.includes(m.type)) hud.tip(`FIRST PITCH: ${tuning.pitches[m.type].label}`);
        arm().play('windup', { rate: RELEASE_AT / life, then: 'land' });
        const p = await link.expect('pitch');
        s.rng = p.rng >>> 0;
        await this.until(() => this.time >= end);
        return Link.pitch(p);
      }
    }
    this.theirSub();
    const was = s.pitcherIndex[1 - s.half], plan = R.cpuPitch(s);
    if (plan.load) { load(); link?.say('load'); }
    if (was !== s.pitcherIndex[1 - s.half]) { link?.say('relief'); this.setField(); this.seat(); hud.card(s); hud.call(R.pitcher(s).name, 'now pitching', TEAL); }
    if (s.signReward) hud.tip(`FIRST PITCH: ${tuning.pitches[plan.type].label}`);
    await this.wait(tuning.pace.cpu_ready * 0.62);
    arm().base = 'peek';
    await this.wait(tuning.pace.cpu_ready * 0.38);
    this.quiet = false; link?.say('windup', { life: RELEASE_AT, type: plan.type }); link?.say('pitch', { ...plan, rng: s.rng });
    arm().play('windup', { then: 'land' });
    await this.wait(RELEASE_AT);
    return plan;
  }
  // Somebody else's swing.
  async answer(f) {
    const { s, link } = this, now = () => this.time - this.pitch.t0; let act, from;
    if (link && s.half !== this.me) {
      this.hold = f.time; // their answer needs a moment to get here, so the ball slows down a little on the way
      const m = await link.expect('bat');
      this.hold = 0; act = Link.bat(m.act); from = [1, 2].includes(m.from) ? m.from : 0; s.rng = m.rng >>> 0;
    } else { from = R.cpuSteal(s); act = R.cpuBat(s, f); }
    const at = f.time + act.t * R.swingWindow(s), meet = act.do === 'swing' && Math.abs(act.t) < 1;
    if (act.do === 'swing') this.later(at - CONTACT_AT - now(), () => { this.bat.play('swing'); this.sound.play('whoosh', 0.6); });
    if (act.do === 'lean') this.later(f.time - 0.14 - now(), () => this.bat.play('leanIn'));
    await this.wait(Math.max(meet ? 0.1 : 0, (meet ? Math.max(0.1, at) : f.time) - now()));
    return [f, act, from];
  }

  // ---------------------------------------------------------------- you pitch

  async throwIt() {
    const { s, hud, sound, fx, link } = this, level = tuning.difficulty[s.difficulty], arm = this.nine[0];
    let type = 'heat', aim = [0, 0], stage = 'aim', from = 0, power = 0, error = 1;
    const life = tuning.meter.fall / level.meter, ink = { heat: '#b43c22', hook: '#28586a', change: '#6b5a1c' };
    const draw = () => {
      const list = R.PITCHES.map((p, i) => ({ go: p, label: tuning.pitches[p].label, x: 122 + i * 84, y: i === 1 ? 16 : i ? 8 : 0, s: 74, k: ink[p], on: p === type, off: stage !== 'aim' }));
      list.push({ go: 'go', label: stage === 'aim' ? 'THROW' : stage === 'power' ? 'LET GO' : 'TAP!', small: stage === 'aim' ? 'hold' : '', x: 0, y: 0, s: 112, k: '#b43c22' });
      if (s.fullScrap) list.push({ go: 'dirty', label: s.loaded ? `LOADED ×${s.loaded}` : 'LOAD UP', x: 128, y: 104, bar: true, w: 118, k: '#3a2a14', off: !R.canLoad(s) || stage !== 'aim' });
      if (R.canChangePitcher(s)) list.push({ go: 'relief', label: 'NEW ARM', x: 0, y: 124, bar: true, w: 112, off: stage !== 'aim' });
      if (stage === 'aim') list.push({ go: 'switch', label: 'FANS', x: 252, y: 104, bar: true, w: 92 }); // SWITCH, while the ball is dead
      hud.buttons(list);
    };
    const throwing = () => (this.time - from) / life;
    this.mode = {
      redraw: draw,
      press: (act) => {
        const pick = { k1: 'heat', k2: 'hook', k3: 'change' }[act] ?? act;
        if (stage === 'aim') {
          if (R.PITCHES.includes(pick)) { type = pick; sound.play('tick'); }
          if (act === 'dirty' && R.canLoad(s)) { R.loadUp(s); link?.say('load'); sound.play('jar'); fx.burst('oil', ...arm.handAt('r', V()).toArray(), { scale: 4 }); hud.booth(say('loaded')); hud.bug(s); }
          if (act === 'relief' && R.canChangePitcher(s)) { R.changePitcher(s); link?.say('relief'); sound.play('rally', 0.6); this.setField(); this.seat(); hud.card(s); hud.call(R.pitcher(s).name, 'now pitching', '#28586a'); }
          if (act === 'go') { stage = 'power'; from = this.time; this.nine[0].base = 'peek'; }
          if (act === 'switch') { sound.play('press', 0.7); this.fansCard(); }
          draw();
        } else if (stage === 'ring' && act === 'go') { error = clamp((throwing() - TIMING) / 0.5, -1, 1); stage = 'gone'; }
      },
      release: (act) => { if (stage === 'power' && act === 'go') { stage = 'ring'; this.quiet = false; power = this.power; from = this.time; link?.say('windup', { life: life * 1.04, type }); this.nine[0].play('windup', { rate: RELEASE_AT / (life + 0.04), then: 'land' }); draw(); } },
      drag: (dx, dy) => { if (stage === 'aim' || stage === 'power') aim = this.nudge(aim, dx, dy, 1.6); },
      point: (x, y) => { if (stage === 'aim') aim = this.zoneAt(x, y, 1.6); },
      frame: (dt) => { if (stage === 'aim') this.theirSub(); if (this.keysAim && stage === 'aim') aim = [clamp(aim[0] + Math.sign(this.axes().ux) * this.steer[0] * dt * 2.2, -1.6, 1.6), clamp(aim[1] + this.steer[1] * dt * 2.2, -1.6, 1.6)]; const w = ((this.time - from) / tuning.meter.rise) % 2; this.power = stage === 'power' ? (w > 1 ? 2 - w : w) : power; },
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
    link?.say('pitch', { type, x: aim[0], y: aim[1], error, power, rng: s.rng });
    const good = Math.abs(error) <= R.sweetBand(s, power);
    sound.play(good ? 'good' : 'off', 0.7);
    hud.buttons([]); hud.tip('');
    this.mode = { paint: (g) => this.drawZone(g) };
    await this.until(() => throwing() >= 1.04);
    const f = R.deliver(s, type, aim, error, power);
    this.letGo(f);
    return this.answer(f);
  }

  // ---------------------------------------------------------------- you bat

  async faceIt() {
    const { s, hud, sound, link } = this, level = tuning.difficulty[s.difficulty], b = tuning.batting, early = level.marker - b.marker_vision * s.buffs[s.half][2];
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
        if (!f || !this.settings.marker || now() > f.time + 0.05) return;
        const u = now() / f.time, seen = clamp((u - early) / b.marker_settle, 0, 1);
        if (!seen) return;
        const [bx, by] = this.px(zone(f.x, f.y)), r = Math.max(9, rx * 0.17);
        this.circle(g, bx, by, r + (1 - u) * r * 9, '#ffffff', 3, seen * 0.9); this.circle(g, bx, by, r, '#ffffff', 3, seen);
      },
    };
    draw();
    hud.tip(this.lesson('bat', 'Drag the gold sight onto the white ring. Swing as the big ring closes'));
    this.fx.show(false);
    const plan = await this.theirPitch();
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
      const met = Math.hypot((f.x - a.x) / b.oval, (f.y - a.y) * b.oval) / R.reach(s, a.kind);
      hud.swing({ t: (Math.sign(a.t) || 1) * off, x: f.x - a.x, y: f.y - a.y, reach: R.reach(s, a.kind), met: R.quality(off, met), perfect: off < b.perfect && met < b.perfect });
    } else if (a.do === 'lean') a.t = (a.at + 0.1 - f.time) / b.lean_window;
    link?.say('bat', { act: a, from: this.steal, rng: s.rng });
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
    const { s, hud, sound, fx, view } = this, mine = s.half === this.me, out = R.plate(s, f, action, stealFrom);
    this.mode = { paint: (g) => { this.drawZone(g, f); } };
    let { events } = out;
    if (out.call === 'in_play' || out.call === 'foul') {
      const p = this.fx.ball.position.clone();
      const good = out.contact?.speed ?? 60, big = clamp((good - 60) / 45, 0, 1);
      this.freeze = tuning.pace.hit_stop * (0.6 + big); view.shake(0.25 + big * 0.9); view.hit(big * 0.8);
      fx.burst('spark', p.x, p.y, p.z, { scale: 0.5 + big }); this.buzz(20 + big * 60); sound.play(out.call === 'foul' ? 'tink' : 'crack', 0.7 + big * 0.4, 1.1 - big * 0.2);
      this.pitch = null;
      if (out.call === 'foul') {
        const v = V((Math.random() - 0.5) * 60, 48, 40 + Math.random() * 30); if (Math.random() < 0.5) v.set(Math.sign(action.t || 1) * -R.sideSign(s) * 95, 30, -20);
        this.loose = { v }; if (mine && this.shot === 'plate') hud.booth(`${this.verdict}. Fouled off.`);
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
    const many = (...kinds) => events.filter((e) => kinds.includes(e.e)).length;
    for (const [what, n] of mine ? [['home_run', many('home_run')], ['hit', many('single', 'double', 'triple', 'home_run')], ['run', events.find((e) => e.e === 'runs')?.n], ['steal', events.some((e) => e.e === 'steal' && e.ok)]] : [['strikeout', many('strikeout')]]) if (n) this.note(what, +n, { game: s.ks[this.me].reduce((a, b) => a + b) });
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
    if (k?.rage >= 0) await this.rage(k.rage, bat);
  }
  rage(which, p) { return tantrum(this, which, p, this.s.half); }
  missed(f) { const x = Math.abs(f.x) - R.tuning.pitching.zone, y = Math.abs(f.y) - R.tuning.pitching.zone; return y > x ? (f.y > 0 ? 'high' : 'low') : f.x * R.sideSign(this.s) < 0 ? 'inside' : 'outside'; }

  // ---------------------------------------------------------------- the ball is in play

  async inPlay(out, stealFrom, action) {
    const { s, hud, sound, fx, park, view, link, me } = this, c = out.contact, mine = s.half === me, glove = !mine, colors = [R.club(s, s.half).color, R.club(s, 1 - s.half).color];
    const L = this.L = new LivePlay(s, c, stealFrom); this.side = R.sideSign(s);
    const start = this.time;
    this.acc = 0; this.was = L.ball.slice(); this.lastHolder = -1; this.lastMode = LOOSE; this.shot0 = this.shot; this.shot = 'live'; this.told = 0; this.settled = this.flew = false;
    hud.hideCard(); hud.tools(false); fx.tail.material.uniforms.color.value.set('#fff0c8'); fx.tail.material.uniforms.power.value = c.hard ? 1 : 0.6;
    this.nine[1].ghost.value = 0; this.ump.ghost.value = 0;
    this.later(0.34, () => { // the bat is dropped, and Bowey is on his way
      const { bat, props } = this; bat.bat.visible = false;
      const b = props.fling(props.add('bat', bat.at.x, 3, bat.at.z), Math.sign(bat.at.x) * 3, 4, 2, 6);
      if (!this.settings.calm) this.dogs[s.half][0].fetch(bat.at.x + Math.sign(bat.at.x) * 1.5, -bat.at.z, () => { b.visible = false; });
    });
    const hands = () => (glove ? L.humanField : L.humanBat), tap = (...a) => (link ? link.tap(...a) : this.obey(L, me, a));
    for (const p of this.nine) if (p.base !== 'land') p.base = 'ready';
    this.nine[0].base = 'ready';
    if (c.perfect) hud.call('Perfect', `${Math.round(c.speed)} mph`, '#b57f10'); else if (mine && this.shot0 === 'plate') hud.booth(`${this.verdict}. ${Math.round(c.speed)} mph off the bat.`);
    if (c.hard) { park.cheer(0.7); sound.play('cheer', 0.35); }
    const buttons = () => {
      if (!hands()) hud.buttons([]);
      else if (glove) {
        const best = L.bestThrow(), at = { k1: [0, 62], k2: [70, 124], k3: [140, 62], k4: [70, 0] };
        hud.buttons([...Object.entries(at).map(([go, [x, y]], i) => ({ go, label: ['1ST', '2ND', '3RD', 'HOME'][i], x, y, s: 74, k: '#28586a' })), { go: 'switch', label: 'SWITCH', x: 252, y: 104, bar: true, w: 92 }]);
        for (let i = 1; i < 5; i++) hud.mark(`k${i}`, 'best', best === i);
      } else if (L.homer) { hud.buttons([]); hud.tip(''); } else {
        const due = L.slideDue >= 0 && !L.slideTried;
        hud.buttons(due ? [{ go: 'dirty', label: 'TAKE OUT!', x: 20, y: 30, s: 136, k: '#b43c22' }] : [{ go: 'run', label: 'GO', x: 0, y: 0, s: 104, k: '#4d7a3a' }, { go: 'back', label: 'BACK', x: 116, y: 0, s: 88, k: '#28586a' }]);
      }
    };
    this.mode = {
      stick: glove,
      press: (act) => {
        const n = +/^k(\d)$/.exec(act)?.[1];
        if (!hands()) return;
        if (glove) {
          if (n) { tap('throw', n); sound.play('tick'); }
          if (act === 'go') { const b = L.bestThrow(); if (b) tap('throw', b); }
          if (act === 'switch') { tap('switch'); sound.play('tick'); }
        } else if ((act === 'dirty' || act === 'go') && L.slideDue >= 0) tap('slide', (L.time - L.slideDue) / tuning.field.slide_window);
        else if (act === 'run' || act === 'back') { tap('send', act === 'run'); sound.play('tick'); }
      },
      frame: () => { if (glove && hands()) link ? link.steer(this.steer) : L.steer = this.steer; buttons(); },
      paint: (g) => {
        if (!glove && hands() && L.slideDue >= 0 && !L.slideTried) {
          const p = this.runners.get(L.runners.find((r) => r.from === 1)?.slot); if (!p) return;
          const [x, y] = this.px(p.at.clone().setY(4)), k = (L.slideDue - L.time) / 0.8;
          this.circle(g, x, y, 24, GOLD, 5); this.circle(g, x, y, 24 + Math.max(0, k) * 70, '#fff', 4);
        }
      },
    };
    hud.tip(!hands() ? '' : glove ? this.lesson('field', 'Tap a base to throw. Gold is your best chance') : this.lesson('run', 'GO sends your runners. BACK stops them'));
    const v0 = { homer: L.homer };
    this.camera = () => this.follow(L, start);
    view.light(0, -60, 60);
    await this.until(() => L.over || link?.inbox.some((m) => m.t === 'sync') || (v0.homer && this.time - start > 0.4 && L.homer === false));
    if (L.homer) await this.until(() => L.over || link?.inbox.some((m) => m.t === 'sync'));
    link?.catchUp(L); L.close();
    hud.buttons([]); hud.tip(''); this.mode = null; this.steer = [0, 0];
    const events = R.finishLive(s, L);
    hud.bug(s);
    if (L.homer) await this.homeRun(L, events, mine, start); else await this.report(L, events, mine, start);
    hud.map(null); this.L = null; fx.show(false); fx.ring.visible = fx.tag.visible = false;
    return events;
  }

  // One tap from one side, wherever it came from. The rules only listen to the side whose turn it is.
  obey(L, side, [what, a, b]) {
    const glove = side !== this.s.half, n = (v) => clamp(Number.isFinite(v) ? v : 0, -1, 1);
    if (glove && L.humanField) {
      if (what === 'throw' && [1, 2, 3, 4].includes(a)) L.throwTo(a);
      if (what === 'switch') L.takeOver(L.nextBest());
      if (what === 'steer') L.steer = [n(a), n(b)];
    } else if (!glove && L.humanBat) {
      if (what === 'send') for (const r of L.runners) L.command(r.slot, !!a);
      if (what === 'slide' && Number.isFinite(a)) L.slide(a);
    }
  }

  // Chases the ball like a camera on a wire, but keeps some infield in the picture.
  follow(L, start) {
    const [x, y, z] = L.ball, far = Math.hypot(x, y), t = this.time - start, hug = this.view;
    const far0 = this.far;
    if (t < (far0 ? 0.42 : 0.16)) return;
    const jump = far0 && !this.flew; this.flew = true; // from the mound seat, cut across instead of swinging round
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
      const { link } = this;
      if (link && !link.host && link.live.n - L.stepNo > 10) this.acc += dt * 0.5; // behind the other phone: hurry
      while (this.acc >= DT && !L.over && (!link || link.ready(L))) { link?.before(L); this.was = L.ball; L.step(); this.acc -= DT; }
      link?.after(L); this.acc = Math.min(this.acc, DT * 4);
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
    const me = this.s.half !== this.me && L.humanField && L.selected >= 0 ? this.nine[L.selected] : null, down = L.path[Math.max(0, L.landed - L.pathFrom)];
    fx.tag.visible = !!me && !L.over; if (me) { fx.tag.position.set(me.at.x, 0.12, me.at.z); fx.tag.scale.setScalar(2.1); fx.tag.material.color.set(GOLD); }
    fx.ring.visible = L.mode === LOOSE && L.landed > L.stepNo && !L.homer && !L.over && !!down;
    if (fx.ring.visible) { fx.ring.position.set(down[0], 0.12, -down[1]); fx.ring.scale.setScalar(3 + (L.landed - L.stepNo) * 0.05); fx.ring.material.color.set('#ffffff'); }
    this.hud.map(L, [R.club(this.s, this.s.half).color, R.club(this.s, 1 - this.s.half).color]);
    const slid = L.events.find((e) => e.e === 'takeout');
    if (slid && !this.told) { this.told = 1; this.hud.call(slid.ok ? 'Taken out' : 'Slid too soon', slid.ok ? 'No throw to first' : '', '#b43c22'); this.hud.booth(say('takeout')); sound.play('punch'); this.view.shake(0.8); fx.burst('dust', 0, 1, -127, { scale: 2 }); }
  }

  // ---------------------------------------------------------------- between halves, fights and the end

  async interval() {
    const { s, hud, sound, link, me } = this, mine = s.half === me;
    this.shot = ''; sound.loop('song', 0.7); hud.tools(false);
    // A look at the dugout that is about to bat, dogs and all.
    const look = () => this.cut(() => {
      const w = s.half ? 1 : -1, bench = R.upcoming(s, s.half).slice(0, 3).map((slot) => this.hitter(s.half, slot));
      this.show(bench); this.fx.show(false);
      bench.forEach((p, i) => { p.base = ['waggle', 'idle', 'cheer'][i]; p.bat.visible = i === 0; p.place(w * (57 - i), 8 - i * 4.6); p.facing(w * 20, 14); p.snap(); });
      this.camera = (t) => this.view.go([w * (33 + Math.sin(t * 0.2) * 1.6), 5.2, -13], [w * 54, 3.4, 0.5], 40, this.camAge < 0.05 ? 0 : 2); this.view.light(w * 50, -2, 30);
    });
    await look(); hud.hideCard(); hud.booth(say('break'));
    for (;;) {
      hud.panel(`<h2>${s.half ? 'Bottom' : 'Top'} of inning ${s.inning}</h2>${hud.score(s)}<p style="margin-top:14px">${mine ? 'You are up to bat.' : 'You take the field.'}${s.highlights.length ? ` ${s.highlights.at(-1)}.` : ''}</p><div class="row"><button data-act="next" class="plate red">${mine ? 'Grab a bat' : 'Grab a glove'}</button>${mine ? '<button data-act="dugout" class="plate gold">Dugout</button>' : ''}</div>`);
      if ((await this.asked()) !== 'dugout') break;
      hud.panel(''); await this.inDugout(); await look();
    }
    hud.panel(link ? '<h2>Ready</h2><p>Waiting for the other dugout…</p>' : '');
    if (link) { link.say('ready'); await link.expect('ready'); hud.panel(''); }
    sound.loop('song', 0);
    R.leaveBreak(s);
  }

  // Sign Lift: the catcher flashes his signs. Copy them and you know the first pitch.
  async signs() {
    const { s, hud, sound, link } = this, signs = R.signSequence(s), t = tuning.sign_lift, mine = s.half === this.me;
    this.shot = ''; hud.tools(false);
    await this.cut(() => { this.setField(); this.bat.root.visible = false; this.camera = () => this.view.go([2.6, 4.6, -24], [0.4, 2.7, 6], 25, this.camAge < 0.05 ? 0 : 3); this.view.light(0, 4, 20); });
    this.mode = {}; hud.buttons([]); hud.hideCard();
    let taps = [];
    if (!mine) { hud.signs({ title: 'Sign Lift', line: 'The other dugout is trying to read your catcher’s signs…' }); taps = (await link.expect('signs')).taps; } else {
      hud.signs({ title: 'Sign Lift', line: 'Read the catcher’s signs. Get them right and you will know the first pitch.', go: true });
      if ((await this.asked()) !== 'skip') {
        const line = 'Watch closely…'; hud.signs({ line, of: signs.length }); await this.wait(0.35);
        for (const [i, sign] of signs.entries()) { hud.signs({ line, show: sign, of: signs.length, at: i + 1 }); sound.play(`sign${sign}`); this.nine[1].play('glove'); await this.wait(t.show); hud.signs({ line, of: signs.length, at: i + 1 }); await this.wait(0.18); }
        const end = this.time + t.answer_seconds; let tap = null;
        while (taps.length < signs.length) {
          hud.signs({ line: 'Now tap them back in order.', pads: true, of: signs.length, at: taps.length });
          tap = null; this.asked().then((v) => { tap = v; });
          await this.until(() => tap !== null || this.time > end);
          if (typeof tap !== 'number') break;
          taps.push(tap); sound.play(`sign${tap}`);
          if (tap !== signs[taps.length - 1]) break;
        }
      }
      link?.say('signs', { taps });
    }
    const tried = Array.isArray(taps) && taps.length > 0; R.leaveSigns(s, taps); if (mine && s.signReward) this.note('sign');
    if (tried || s.signReward) { hud.signs({ title: s.signReward ? 'Got it!' : 'No read', line: mine ? (s.signReward ? 'You will know the first pitch.' : 'Back to batting.') : s.signReward ? 'They read your signs.' : 'They missed it.' }); sound.play(s.signReward === mine ? 'rally' : 'off', 0.7); await this.beat(1.3); }
    hud.signs(null); this.bat.root.visible = true;
  }
  // Practice: signs, again and again.
  async signYard() {
    this.stop(); const id = this.run, { pick, hud } = this;
    this.s = R.newMatch({ seed: seed(), home: pick.you, away: pick.them, difficulty: pick.level }); Object.assign(this.s, { half: 1, practice: true }); this.me = 1; this.kind = 'practice';
    hud.screen('play'); hud.hideCard(); hud.bug(this.s);
    while (this.run === id) { this.s.rng = seed(); this.s.phase = R.SIGNS; await this.signs(); }
  }

  // Tap as the ring lands. Best of five.
  async scrap() {
    const { s, hud, sound, fx, view, park, link, me } = this, cpu = R.scrapCpu(s), dice = new R.Rng(s.scrapSeed + 7), rows = [[], []], t = tuning.scrap;
    this.shot = ''; hud.tools(false);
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
      const life = t.ring_time - t.ring_faster * i, from = this.time + 0.25 + dice.unit() * 0.5; let hit = null;
      this.mode = {
        press: (act) => { if (hit === null && this.time > from - 0.2) hit = (this.time - from - life) / t.good; },
        paint: (g) => {
          const x = innerWidth / 2, y = innerHeight * 0.47, k = (from + life - this.time) / life;
          rows.forEach((row, side) => row.forEach((e, n) => this.disc(g, x + (side === me ? -1 : 1) * (70 + n * 26), innerHeight * 0.14, 9, Math.abs(e) <= 1 ? GOLD : '#0b1416aa')));
          this.circle(g, x, y, 44, GOLD, 12, 0.75); if (k < 1 && hit === null) this.circle(g, x, y, Math.max(1, 44 + k * 170), '#fff', 6);
        },
      };
      hud.buttons([{ go: 'go', label: 'SWING', x: 6, y: 20, s: 128, k: '#b43c22' }]);
      await this.until(() => hit !== null || this.time > from + life + t.good * 2);
      const mine = clamp(hit ?? 3, -9, 9); link?.say('tap', { v: mine });
      const other = link ? +(await link.expect('tap')).v || 0 : cpu[i]; rows[me].push(mine); rows[1 - me].push(other);
      const a = Math.abs(mine) <= 1, b = Math.abs(other) <= 1;
      const land = (p, q, left) => { p.play(left ? 'jabLeft' : 'jab', { then: 'guard' }); q.play('reel', { then: 'guard' }); fx.burst('spark', q.at.x, 5.2, q.at.z, { scale: 0.7 }); fx.burst('sweat', q.at.x, 5.4, q.at.z); };
      if (a) land(fighters[me], fighters[1 - me], i % 2);
      if (b) { await this.wait(a ? 0.16 : 0); land(fighters[1 - me], fighters[me], i % 2); }
      if (a || b) { this.freeze = 0.07; this.buzz(40); view.shake(0.9); view.hit(0.7); sound.play('punch', 1, a && !b ? 1 : 0.85); park.cheer(1); } else sound.play('whoosh');
      hud.call(a && b ? 'Both land' : a ? 'You land one' : b ? 'That hurt' : 'Two misses', '', a ? '#4d7a3a' : '#b43c22');
      winner = R.scrapScore(rows[0], rows[1]).winner;
      await this.wait(0.75);
    }
    this.mode = null; hud.buttons([]);
    const mine = winner === me;
    fighters[winner].base = 'cheer'; fighters[1 - winner].base = 'slump'; fighters[1 - winner].play('reel', { then: 'slump' });
    ring.forEach(([p, side]) => { p.base = side === winner ? 'cheer' : 'slump'; });
    sound.play('bell'); sound.play(mine ? 'cheer' : 'groan'); park.cheer(mine ? 1 : 0.4); if (mine) fx.burst('confetti', 0, 14, -34, { scale: 1.5 });
    hud.call(mine ? 'You won the scrap' : 'They won the scrap', mine ? 'Your bats are fired up' : 'Their bats are fired up', mine ? '#4d7a3a' : '#b43c22');
    R.finishScrap(s, winner); hud.bug(s); if (mine) this.note('scrap');
    await this.beat(2.4);
  }

  async result() {
    const { s, hud, sound, fx, park, kind, me, link } = this, won = s.score[me] > s.score[1 - me];
    let got = null, extra = ''; this.shot = ''; hud.tools(false);
    if (kind === 'quick') { this.store.match = null; this.store.save(); }
    if (kind === 'career') got = this.career.record(s); else if (won) this.note('win');
    if (got) extra = `<p class="gain"><b>+${got.gained} XP</b> ${[`${won ? 'win' : 'game'} ${got.base}`, got.runs && `runs ${got.runs}`, got.homers && `home runs ${got.homers}`, got.rival && `rival ${got.rival}`].filter(Boolean).join(', ')}${got.levels ? '. <b>LEVEL UP! +${got.coins} coins</b>' : ''}</p>`;
    await this.cut(() => {
      const nine = field.spots.map((_, i) => this.fielderAt(won ? me : 1 - me, i));
      this.show(nine);
      nine.forEach((p, i) => { p.base = i % 4 === 3 ? 'idle' : 'cheer'; const a = (i / 9) * 6.283; p.place(Math.cos(a) * 5.5, 46 + Math.sin(a) * 4); p.facing(0, 0); p.snap(); });
      this.view.light(0, -46, 24);
      this.camera = (t) => this.view.go([Math.sin(t * 0.25) * 9, 5, -22], [0, 8.5, -52], 38, this.camAge < 0.05 ? 0 : 2);
      this.party = (t) => { for (const [i, p] of nine.entries()) if (i % 4 !== 3) p.lift = Math.max(0, Math.sin(t * 7 + i * 1.7)) * 0.7; };
    });
    hud.hideCard(); sound.play(won ? 'win' : 'lose'); sound.loop('song', 0.8); park.cheer(1); fx.fireworks([R.club(s, won ? me : 1 - me).color, '#f0b429', '#f5e6c4'], won ? 18 : 5);
    park.board.say({ rows: [], shout: won ? 'WINNERS' : 'FINAL', color: R.club(s, won ? me : 1 - me).color });
    hud.call(won ? 'You win' : 'You lose', `${s.score[me]} to ${s.score[1 - me]}`, won ? '#4d7a3a' : '#b43c22');
    await this.beat(3.4);
    hud.panel(`<h2>${won ? 'That is the ball game' : 'They got away with it'}</h2>${hud.score(s)}${s.highlights.length ? `<ul style="margin-top:14px">${s.highlights.map((h) => `<li>${h}</li>`).join('')}</ul>` : ''}${extra}<div class="row">${kind === 'career' ? '<button data-act="career" class="plate red">Back to the club</button>' : link && !link.host ? '<p>The host can start another game.</p>' : '<button data-act="again" class="plate red">Play again</button>'}${kind === 'quick' ? '<button data-act="play" class="plate">Change clubs</button>' : ''}<button data-act="home" class="plate">Front gate</button></div>`);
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

  // What somebody is yelling, in words nobody can print.
  shout(g) {
    const [x, y0] = this.px(V().copy(this.words.p.at).setY(this.words.p.base.startsWith('rageDown') ? 4 : 8.6)), y = Math.max(86, y0), k = this.words.text ? 1 : Math.min(1, (this.time - this.words.till + 0.9) * 9), w = Math.max(92, (this.words.text?.length ?? 0) * 11) * k, h = 42 * k;
    g.fillStyle = '#0b1416'; g.beginPath(); g.ellipse(x + 90, y - 34, w + 5, h + 5, 0, 0, 7); g.fill(); g.fillStyle = '#fffaf0'; g.beginPath(); g.ellipse(x + 90, y - 34, w, h, 0, 0, 7); g.fill(); g.beginPath(); g.moveTo(x + 30, y - 14); g.lineTo(x + 12, y + 18); g.lineTo(x + 64, y - 4); g.fill();
    g.font = `${34 * k}px "Bowlby One", sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = RED; g.fillText(this.words.text ?? '@#$%!', x + 90, y - 32, w * 1.75); g.textBaseline = 'alphabetic';
  }

  // ---------------------------------------------------------------- every frame

  update(real) {
    const { view, park, fx, hud } = this;
    let dt = this.paused ? 0 : Math.min(real, 0.05);
    if (this.freeze > 0) { this.freeze -= dt; dt = 0; }
    this.camAge += dt; this.time += dt;
    const slow = dt * this.rate, scale = (innerHeight * Math.min(devicePixelRatio, 2) * view.scale) / (2 * Math.tan((view.camera.fov * Math.PI) / 360));
    if (!this.paused) this.mode?.frame?.(dt);
    if (this.hold && this.pitch && dt) this.pitch.t0 += dt * (this.time - this.pitch.t0 > this.hold * 0.86 ? 0.93 : 0.14);
    if (this.pitch && dt) fx.ball.position.copy(this.pitchAt((this.time - this.pitch.t0) / this.pitch.f.time));
    if (this.pitch?.f.loaded && Math.random() < dt * 40) fx.burst('oil', ...fx.ball.position.toArray());
    if (this.loose) { this.loose.v.y -= 32 * dt; fx.ball.position.addScaledVector(this.loose.v, dt); }
    if (this.reel) this.roll(slow);
    else {
      if (this.L && !this.free) this.playLive(dt);
      this.free?.(dt); this.party?.(this.time);
      if (this.jog) { const [p, to] = this.jog, x = p.at.x, y = -p.at.z, d = Math.hypot(to[0] - x, to[1] - y); if (d > 1) p.run(x + ((to[0] - x) / d) * 15 * dt, y + ((to[1] - y) / d) * 15 * dt, dt); }
      if (dt) for (const p of this.on) p.update(dt, this.time);
      if (dt) { this.props.update(dt); for (const d of this.dogs.flat()) d.update(dt, this.time, this.L ? 0.8 : 0.2); }
      if (dt && (this.pitch || this.L)) this.record();
    }
    this.camera?.(this.time);
    if (dt) this.tasks = this.tasks.filter((t) => { if (!t.test()) return true; t.resolve(); return false; });
    park.update(dt, this.time, scale); view.update(dt || 0.0001, this.time);
    fx.update(slow, view.camera, scale, () => this.sound.play('thump', 0.6, 0.6));
    hud.ctx.clearRect(0, 0, innerWidth, innerHeight);
    this.dugout.update(this.paused ? 0 : Math.min(real, 0.05));
    if (!this.paused && !hud.open && !this.dugout.open) this.mode?.paint?.(hud.ctx);
    if (this.words?.till > this.time) this.shout(hud.ctx);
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
