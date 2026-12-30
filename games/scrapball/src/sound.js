// Every sound is a small file loaded once. Nothing plays until the first tap, because browsers insist.
const NAMES = ['bell', 'cheer', 'crack', 'crowd', 'good', 'groan', 'jar', 'lose', 'off', 'ouch', 'pop', 'press', 'punch', 'rally', 'skid', 'stamp', 'throw', 'thump', 'tick', 'tink', 'whoosh', 'win', 'song', 'sign0', 'sign1', 'sign2', 'sign3'];

export class Sound {
  constructor(settings) { this.settings = settings; this.clips = {}; this.loops = {}; }
  unlock() {
    if (this.ctx) { if (this.ctx.state !== 'running') this.ctx.resume(); return; }
    const Ctx = window.AudioContext ?? window.webkitAudioContext;
    if (!Ctx) return;
    this.ctx = new Ctx();
    this.sfx = this.ctx.createGain(); this.music = this.ctx.createGain();
    this.sfx.connect(this.ctx.destination); this.music.connect(this.ctx.destination);
    this.mix();
    for (const n of NAMES) fetch(`./audio/${n}.mp3`).then((r) => r.arrayBuffer()).then((b) => this.ctx.decodeAudioData(b)).then((b) => { this.clips[n] = b; if (this.waiting?.has(n)) this.loop(n, this.waiting.get(n)); }).catch(() => {});
  }
  mix() { if (!this.ctx) return; this.sfx.gain.value = this.settings.sfx; this.music.gain.value = this.settings.music * 0.5; }
  play(name, volume = 1, rate = 1) {
    const b = this.clips[name];
    if (!b) return;
    const s = this.ctx.createBufferSource(), g = this.ctx.createGain();
    s.buffer = b; s.playbackRate.value = rate * (0.97 + Math.random() * 0.06); g.gain.value = volume;
    s.connect(g).connect(this.sfx); s.start();
  }
  // Loops fade in and out; asking for one that is still loading starts it when it lands.
  loop(name, volume) {
    (this.waiting ??= new Map()).set(name, volume);
    if (!this.clips[name]) return;
    let l = this.loops[name];
    if (!l) {
      if (!volume) return;
      const s = this.ctx.createBufferSource(), g = this.ctx.createGain();
      s.buffer = this.clips[name]; s.loop = true; s.loopStart = 0.03; s.loopEnd = s.buffer.duration - 0.03; g.gain.value = 0;
      s.connect(g).connect(name === 'song' ? this.music : this.sfx); s.start();
      l = this.loops[name] = g;
    }
    l.gain.setTargetAtTime(volume, this.ctx.currentTime, 0.4);
  }
  hush(yes) { if (this.ctx) yes ? this.ctx.suspend() : this.ctx.resume(); }
}
