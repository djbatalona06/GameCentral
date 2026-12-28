// Every sound is made by the browser while you play: no recordings. Rain, footsteps, warnings and a score
// that gets busier as guards get closer to finding you.
import type { Settings } from "./save";
import type { GameEvent } from "./sim/sim";

export type Mood = "off" | "calm" | "uneasy" | "chase";
const hz = (n: number) => 440 * 2 ** ((n - 69) / 12);
// D minor, four chords, two bars each: bass note, then the notes above it.
const CHORDS = [[38, 57, 60, 64, 65], [34, 53, 57, 60, 62], [41, 55, 57, 60, 64], [36, 52, 55, 59, 62]];
const TUNE = [74, 0, 0, 72, 0, 69, 0, 0, 65, 0, 0, 67, 0, 0, 69, 0]; // sparse bell line, moved to fit each chord

export class Audio {
  ctx: AudioContext | null = null;
  private bus!: Record<"music" | "sound" | "rain", GainNode>; private hiss!: AudioBuffer;
  private layer!: Record<"pad" | "bell" | "pulse" | "drums", GainNode>;
  private rainGain!: GainNode; private rainTone!: BiquadFilterNode; private drip!: GainNode;
  private mood: Mood = "off"; private next = 0; private step = 0;
  onStuck: (stuck: boolean) => void = () => {};

  constructor(private settings: () => Settings) {
    // iPhones only allow sound after a tap, and can stop it again after a call or app switch, so every tap tries again.
    for (const t of ["pointerup", "touchend", "keydown"]) addEventListener(t, () => this.wake(), { passive: true });
    const back = () => { if (!document.hidden && this.ctx && this.ctx.state !== "running") { this.ctx.resume().catch(() => {}); setTimeout(() => this.onStuck(this.ctx!.state !== "running"), 400); } };
    document.addEventListener("visibilitychange", () => (document.hidden ? this.ctx?.suspend().catch(() => {}) : back()));
    addEventListener("pageshow", back);
    setInterval(() => this.compose(), 60);
  }

  wake() {
    if (!this.ctx) this.build();
    const c = this.ctx!;
    if (c.state !== "running") c.resume().then(() => this.onStuck(false)).catch(() => {});
  }

  private build() {
    const nav = navigator as Navigator & { audioSession?: { type: string } };
    if (nav.audioSession) nav.audioSession.type = "playback"; // keep playing with the iPhone's silent switch on
    const c = (this.ctx = new AudioContext({ latencyHint: "interactive" }));
    const comp = new DynamicsCompressorNode(c, { threshold: -14, ratio: 4 }); comp.connect(c.destination);
    const g = (v: number, to: AudioNode) => { const n = new GainNode(c, { gain: v }); n.connect(to); return n; };
    this.bus = { music: g(0, comp), sound: g(0, comp), rain: g(0, comp) };
    const echo = new DelayNode(c, { delayTime: 0.42, maxDelayTime: 1 }), fb = g(0.38, echo); echo.connect(fb); echo.connect(g(0.35, this.bus.music));
    this.layer = { pad: g(0, this.bus.music), bell: g(0, this.bus.music), pulse: g(0, this.bus.music), drums: g(0, this.bus.music) };
    this.layer.bell.connect(echo); this.layer.pad.connect(echo);
    this.hiss = c.createBuffer(1, c.sampleRate * 3, c.sampleRate);
    const d = this.hiss.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    // Rain: a soft roar underneath and a brighter patter on top.
    const loop = () => { const s = new AudioBufferSourceNode(c, { buffer: this.hiss, loop: true }); s.start(0, Math.random() * 2); return s; };
    this.rainGain = g(0, this.bus.rain); this.rainTone = new BiquadFilterNode(c, { type: "lowpass", frequency: 900 }); loop().connect(this.rainTone).connect(this.rainGain);
    this.drip = g(0, this.bus.rain); loop().connect(new BiquadFilterNode(c, { type: "bandpass", frequency: 4200, Q: 0.6 })).connect(this.drip);
    this.levels(); this.setMood(this.mood);
  }

  levels() { if (!this.ctx) return; const s = this.settings(), t = this.ctx.currentTime; for (const k of ["music", "sound", "rain"] as const) this.bus[k].gain.setTargetAtTime(s[k] ** 1.6 * (k === "music" ? 0.8 : 1), t, 0.05); }

  setRain(on: boolean, heavy: boolean) {
    if (!this.ctx) return; const t = this.ctx.currentTime, slow = 0.9;
    this.rainGain.gain.setTargetAtTime(!on ? 0 : heavy ? 0.5 : 0.13, t, slow); this.rainTone.frequency.setTargetAtTime(heavy ? 2600 : 900, t, slow); this.drip.gain.setTargetAtTime(!on ? 0 : heavy ? 0.09 : 0.03, t, slow);
  }

  setMood(m: Mood) {
    this.mood = m; if (!this.ctx) return;
    const mix = { off: [0, 0, 0, 0], calm: [0.5, 0.5, 0, 0], uneasy: [0.4, 0.2, 0.55, 0.12], chase: [0.3, 0, 0.8, 0.8] }[m];
    (["pad", "bell", "pulse", "drums"] as const).forEach((k, i) => this.layer[k].gain.setTargetAtTime(mix[i], this.ctx!.currentTime, m === "chase" ? 0.08 : 1.2));
  }

  private tone(to: AudioNode, type: OscillatorType, f: number, at: number, len: number, vol: number, o: { to?: number; attack?: number; cut?: number } = {}) {
    const c = this.ctx!, osc = new OscillatorNode(c, { type, frequency: f }), g = new GainNode(c, { gain: 0 });
    if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, at + len);
    g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(vol, at + (o.attack ?? 0.008)); g.gain.exponentialRampToValueAtTime(0.0008, at + len);
    let out: AudioNode = osc; if (o.cut) out = osc.connect(new BiquadFilterNode(c, { type: "lowpass", frequency: o.cut }));
    out.connect(g).connect(to); osc.start(at); osc.stop(at + len + 0.02);
  }
  private puff(to: AudioNode, type: BiquadFilterType, f: number, at: number, len: number, vol: number, q = 1, end = f) {
    const c = this.ctx!, s = new AudioBufferSourceNode(c, { buffer: this.hiss }), fl = new BiquadFilterNode(c, { type, frequency: f, Q: q }), g = new GainNode(c, { gain: vol });
    fl.frequency.setValueAtTime(f, at); fl.frequency.exponentialRampToValueAtTime(end, at + len);
    g.gain.setValueAtTime(vol, at); g.gain.exponentialRampToValueAtTime(0.0008, at + len);
    s.connect(fl).connect(g).connect(to); s.start(at, Math.random() * 2, len + 0.05);
  }

  /** Writes the score a fraction of a second ahead of time. */
  private compose() {
    const c = this.ctx; if (!c || c.state !== "running" || this.mood === "off") { this.next = 0; return; }
    const six = 60 / 88 / 4; if (!this.next || this.next < c.currentTime - 0.2) this.next = c.currentTime + 0.05;
    for (; this.next < c.currentTime + 0.16; this.next += six, this.step++) {
      const t = this.next, s = this.step % 32, ch = CHORDS[Math.floor(this.step / 32) % 4], L = this.layer;
      if (s === 0) for (const n of ch.slice(1)) for (const d of [-0.06, 0.06]) this.tone(L.pad, "sawtooth", hz(n + d), t, six * 34, 0.035, { attack: 1.4, cut: 700 });
      const b = TUNE[(s + Math.floor(this.step / 32) * 5) % 16];
      if (b && (this.step * 7) % 5 < 3) { const near = [...ch.slice(1)].map((n) => n + 12).sort((p, q) => Math.abs(p - b) - Math.abs(q - b))[0]; this.tone(L.bell, "sine", hz(near + 12), t, 1.6, 0.09); this.tone(L.bell, "sine", hz(near + 31), t, 0.4, 0.02); }
      if (s % 2 === 0) this.tone(L.pulse, "triangle", hz(ch[0] + (s % 8 === 6 ? 12 : 0)), t, 0.2, 0.3, { cut: 500 });
      if (this.mood === "chase") this.tone(L.pulse, "square", hz(ch[1 + (this.step % 4)] + 12), t, 0.09, 0.05, { cut: 1800 });
      if (s % 8 === 0 || (this.mood === "chase" && s % 8 === 5)) this.tone(L.drums, "sine", 130, t, 0.22, 0.7, { to: 42 });
      if (s % 8 === 4) this.puff(L.drums, "bandpass", 1900, t, 0.14, 0.4, 0.7);
      if (s % 2 === 0) this.puff(L.drums, "highpass", 7000, t, 0.04, s % 4 ? 0.16 : 0.07);
    }
  }

  tap() { if (this.ctx?.state === "running") this.tone(this.bus.sound, "sine", 520, this.ctx.currentTime, 0.07, 0.12, { to: 700 }); }

  /** Sounds for one thing that happened. `far` is 0 next to the player and 1 at the edge of hearing. */
  play(e: GameEvent, far: number) {
    const c = this.ctx; if (!c || c.state !== "running") return;
    const t = c.currentTime, v = Math.max(0, 1 - far), b = this.bus.sound;
    switch (e.kind) {
      case "step": this.puff(b, "bandpass", e.id === "loud" ? 1500 : 620 + Math.random() * 160, t, e.id === "loud" ? 0.13 : 0.06, 0.34 * e.size, e.id === "loud" ? 0.6 : 1.4); if (e.id === "loud") this.tone(b, "sine", 210, t, 0.08, 0.06 * e.size); break;
      case "vault": case "mantle": this.puff(b, "bandpass", 900, t, 0.16, 0.24, 0.8, 400); break;
      case "leap": this.puff(b, "bandpass", 500, t, 0.3, 0.2, 0.8, 1600); break;
      case "land": this.tone(b, "sine", 120, t, 0.13, 0.22 + e.size * 0.08, { to: 55 }); this.puff(b, "lowpass", 900, t, 0.09, 0.22); break;
      case "climb": case "climbDown": for (let i = 0; i < 4; i++) this.tone(b, "triangle", 330 + (i % 2) * 60, t + i * 0.16, 0.07, 0.07); break;
      case "huh": this.tone(b, "triangle", 440, t, 0.12, 0.24 * v); this.tone(b, "triangle", 587, t + 0.12, 0.2, 0.24 * v); break;
      case "alert": for (const n of [62, 65, 68, 74]) this.tone(b, "sawtooth", hz(n), t, 0.6, 0.11, { cut: 2400 }); this.tone(b, "sine", 90, t, 0.4, 0.5, { to: 40 }); break;
      case "shot": this.puff(b, "highpass", 2500, t, 0.16, 0.3 * v); this.tone(b, "square", 1400, t, 0.12, 0.09 * v, { to: 200, cut: 3000 }); break;
      case "hurt": this.tone(b, "sawtooth", 200, t, 0.3, 0.3, { to: 70, cut: 900 }); this.puff(b, "lowpass", 1500, t, 0.18, 0.4); break;
      case "caught": [62, 60, 57, 50].forEach((n, i) => this.tone(b, "triangle", hz(n), t + i * 0.22, 0.6, 0.24)); break;
      case "takedown": this.tone(b, "sine", 170, t, 0.18, 0.5, { to: 50 }); this.puff(b, "bandpass", 700, t + 0.04, 0.24, 0.24, 0.8, 300); break;
      case "hide": case "unhide": this.puff(b, "bandpass", 420, t, 0.2, 0.3, 0.7, 260); this.tone(b, "sine", 140, t + 0.12, 0.1, 0.16); break;
      case "lure": this.puff(b, "bandpass", 700, t, 0.22, 0.12, 1, 2000); break;
      case "chirp": for (let i = 0; i < 5; i++) this.tone(b, "sine", 2300 + (i % 2) * 500, t + i * 0.09, 0.07, 0.16 * (0.4 + v * 0.6), { to: 3300 }); break;
      case "tamper": for (let i = 0; i < 5; i++) this.puff(b, "bandpass", 2600 + i * 200, t + i * 0.11, 0.03, 0.2, 4); break;
      case "objective": [69, 74, 77, 81].forEach((n, i) => this.tone(b, "sine", hz(n), t + i * 0.09, 0.8, 0.17)); break;
      case "letter": [81, 86].forEach((n, i) => this.tone(b, "sine", hz(n), t + i * 0.1, 0.7, 0.15)); break;
      case "downpour": this.puff(b, "lowpass", 190, t, 3.2, 1.1, 0.6, 50); this.tone(b, "sine", 48, t, 2.4, 0.4, { to: 30, attack: 0.15 }); break;
      case "wallrun": case "swing": this.puff(b, "bandpass", 600, t, 0.4, 0.24, 0.8, 2000); if (e.kind === "swing") this.tone(b, "triangle", 520, t + 0.1, 0.12, 0.1); break;
      case "zip": this.tone(b, "sawtooth", 300, t, 0.9, 0.07, { to: 900, cut: 1600 }); this.puff(b, "bandpass", 2400, t, 0.9, 0.12, 3, 4200); break;
      case "hang": case "roll": this.puff(b, "lowpass", 600, t, 0.16, 0.3, 0.8, 250); break;
      case "dodge": this.puff(b, "bandpass", 900, t, 0.18, 0.22, 0.8, 2600); break;
      case "jab": case "sweep": case "kick": this.puff(b, "bandpass", e.kind === "jab" ? 1800 : 1100, t, e.kind === "jab" ? 0.09 : 0.18, 0.2, 0.9, 500); break;
      case "windup": if (e.id === "heavy") { this.tone(b, "sawtooth", 150, t, 0.5, 0.3 * v, { to: 300, cut: 1200 }); this.tone(b, "sawtooth", 158, t, 0.5, 0.3 * v, { to: 312, cut: 1200 }); } else this.tone(b, "triangle", 620, t, 0.12, 0.2 * v, { to: 820 }); break; // the two sound different on purpose
      case "hit": this.tone(b, "sine", 190, t, 0.12, 0.5, { to: 60 }); this.puff(b, "bandpass", 1300, t, 0.06, 0.4, 0.8); break;
      case "block": case "read": this.puff(b, "lowpass", 900, t, 0.08, 0.35); this.tone(b, "triangle", 240, t, 0.08, 0.16); break;
      case "parry": this.tone(b, "triangle", 1250, t, 0.16, 0.22); this.puff(b, "highpass", 4000, t, 0.05, 0.25); break;
      case "perfect": for (const n of [86, 93]) this.tone(b, "sine", hz(n), t, 0.7, 0.2); this.puff(b, "highpass", 5000, t, 0.08, 0.3); break;
      case "open": this.tone(b, "sine", 880, t, 0.25, 0.14, { to: 1320 }); break;
      case "slam": this.tone(b, "sine", 110, t, 0.3, 0.6, { to: 38 }); this.puff(b, "lowpass", 1400, t, 0.3, 0.5, 0.7, 200); break;
      case "splash": this.puff(b, "bandpass", 700, t, 0.6, 0.6, 0.6, 2600); this.puff(b, "lowpass", 500, t + 0.1, 0.5, 0.4); break;
      case "heal": this.tone(b, "sine", hz(69), t, 0.5, 0.1, { attack: 0.1 }); break;
      case "flee": for (let i = 0; i < 4; i++) this.tone(b, "triangle", 500 + Math.random() * 400, t + i * 0.05, 0.2, 0.07 * v, { to: 400 }); break;
      case "wanted": for (let i = 0; i < 3; i++) { this.tone(b, "square", 780, t + i * 0.3, 0.14, 0.07, { cut: 1800 }); this.tone(b, "square", 590, t + 0.15 + i * 0.3, 0.14, 0.07, { cut: 1800 }); } break;
      case "clear": [69, 74].forEach((n, i) => this.tone(b, "sine", hz(n), t + i * 0.14, 0.6, 0.14)); break;
      case "ask": this.tone(b, "sine", 700, t, 0.12, 0.2, { to: 1200 }); this.tone(b, "sine", 900, t + 0.16, 0.16, 0.2, { to: 1500 }); break;
      case "jobfound": [74, 77].forEach((n, i) => this.tone(b, "triangle", hz(n), t + i * 0.12, 0.4, 0.16)); break;
      case "jobdone": [69, 74, 78, 81].forEach((n, i) => this.tone(b, "triangle", hz(n), t + i * 0.09, 0.7, 0.18)); break;
      case "joblost": [65, 62].forEach((n, i) => this.tone(b, "triangle", hz(n), t + i * 0.16, 0.4, 0.16)); break;
      case "dash": this.tone(b, "square", 990, t, 0.35, 0.09, { cut: 2600 }); break;
      case "won": [62, 69, 74, 77, 81, 86].forEach((n, i) => this.tone(b, "triangle", hz(n), t + i * 0.12, 1.4, 0.15)); break;
    }
  }
}
