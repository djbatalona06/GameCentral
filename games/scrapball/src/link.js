// Two phones, one game. Both run the same rulebook, so they only tell each other what the players did.
// Before every pitch the host sends the whole game, so the two can never drift apart for long.
// While the ball is in play the host counts the steps: every tap is given a step number and both phones obey it on that step.
import { bush } from './bush.js';
import * as R from './rules.js';

const num = (v, a, b) => (Number.isFinite(v) ? Math.min(b, Math.max(a, v)) : 0);

export class Link {
  constructor(game, host) {
    Object.assign(this, { game, host, inbox: [], lobby: null });
    this.start();
    bush.onmessage = (text) => this.hear(text);
    bush.onclose = () => game.dropped();
  }
  start() { this.k = 0; this.inbox = []; this.fresh(); }
  fresh() { this.live = { n: 0, q: [] }; this.log = []; this.sent = 0; this.pushed = [0, 0]; }
  say(t, more = {}) { bush.send(JSON.stringify({ t, k: this.k, ...more })); }

  // What arrives is only ever believed after a check: it may come from an old version, or somebody playing tricks.
  hear(text) {
    const { game } = this, them = 1 - game.me;
    let m;
    try { m = JSON.parse(text); } catch { return; }
    if (typeof m?.t !== 'string' || !Number.isInteger(m.k)) return;
    if (m.t === 'club' && Object.hasOwn(R.clubs, m.club)) { this.lobby = { club: m.club, level: num(m.level, 0, 2) | 0, full: !!m.full }; game.lobby(); }
    else if (m.t === 'go' && !this.host && R.legal(m.s) && m.s.humans.every(Boolean)) { this.start(); game.s = m.s; game.begin(!!m.fresh); }
    else if (m.t === 'time') game.timeOut(!!m.on, false);
    else if (m.t === 'do' && this.host && game.L && m.k === this.k && Array.isArray(m.a)) this.order(them, m.a);
    else if (m.t === 'live' && !this.host && m.k === this.k && Array.isArray(m.q)) { this.live.n = Math.max(this.live.n, num(m.n, 0, 1e5)); this.live.q.push(...m.q.filter(Array.isArray)); }
    else if (m.t === 'drill' && game.s) R.finishDrill(game.s, them, m.which, num(m.stars, 0, 3));
    else if (m.t === 'up' && game.s?.phase === R.BREAK) R.callUp(game.s, them, m.slot);
    else if (this.inbox.length < 60) this.inbox.push(m);
  }
  take(...types) {
    this.inbox = this.inbox.filter((m) => m.k >= this.k);
    const i = this.inbox.findIndex((m) => types.includes(m.t));
    return i < 0 ? null : this.inbox.splice(i, 1)[0];
  }
  async expect(...types) {
    let m = null; const since = this.game.time;
    await this.game.until(() => { m = this.take(...types); if (!m && this.game.time - since > 5) { this.slow = true; this.game.hud.tip('Waiting for the other phone…'); } return m; });
    if (this.slow) { this.slow = false; this.game.hud.tip(''); }
    return m;
  }
  async sync(s) {
    if (this.host) { this.k++; this.fresh(); this.say('sync', { s }); return; }
    const m = await this.expect('sync');
    this.k = m.k; this.fresh();
    if (R.legal(m.s)) Object.assign(s, m.s);
  }

  // A pitch and a swing, cut down to sensible numbers.
  static pitch(m) { return { type: R.PITCHES.includes(m.type) ? m.type : 'heat', x: num(m.x, -2, 2), y: num(m.y, -2, 2), error: num(m.error, -1, 1), power: num(m.power, 0, 1) }; }
  static bat(a) { return a?.do === 'swing' ? { do: 'swing', t: num(a.t, -9, 9), x: num(a.x, -9, 9), y: num(a.y, -9, 9), kind: num(a.kind, 0, 2) | 0 } : a?.do === 'lean' ? { do: 'lean', t: num(a.t, -9, 9) } : { do: 'take' }; }

  // ---------------------------------------------------------------- while the ball is in play

  // Our own tap. The host gives it a step at once; the guest asks, and obeys when it comes back.
  tap(...a) { if (this.host) this.order(this.game.me, a); else this.say('do', { a }); }
  order(side, a) { this.log.push([this.game.L.stepNo, side, ...a]); this.game.obey(this.game.L, side, a); }
  steer([x, y]) { const [a, b] = this.pushed; if (Math.hypot(x - a, y - b) > 0.12 || (!x && !y && (a || b))) { this.pushed = [x, y]; this.tap('steer', x, y); } }
  ready(L) { return this.host || L.stepNo < this.live.n; }
  before(L) { if (!this.host) for (; this.live.q[0]?.[0] <= L.stepNo;) { const [, side, ...a] = this.live.q.shift(); this.game.obey(L, side === 1 ? 1 : 0, a); } }
  // The host is already done with this play and our phone is behind: run the rest of it at once, so nobody misses how it ended.
  catchUp(L) { while (!this.host && !L.over && this.ready(L)) { this.before(L); L.step(); } }
  after(L) { if (this.host && (this.log.length || L.stepNo - this.sent >= 3 || (L.over && L.stepNo > this.sent))) { this.say('live', { n: L.stepNo, q: this.log }); this.log = []; this.sent = L.stepNo; } }
}
