// Sound and vibration. Every sound is made live by the Web Audio API: no files to download or license.
let ctx: AudioContext | null = null;
let out: GainNode;
let noise: AudioBuffer;
export const feel = { sound: true, buzz: true };

/** Browsers only allow sound after a tap, so this is called from the first one. */
export function wakeAudio() {
  if (!feel.sound) return void ctx?.suspend();
  if (ctx) return void ctx.resume();
  try {
    ctx = new AudioContext();
  } catch {
    return;
  }
  out = ctx.createGain();
  out.gain.value = 0.55;
  const squash = ctx.createDynamicsCompressor(); // stops a big win from crackling
  out.connect(squash).connect(ctx.destination);
  noise = ctx.createBuffer(1, ctx.sampleRate * 0.4, ctx.sampleRate);
  noise.getChannelData(0).forEach((_, i, d) => (d[i] = Math.random() * 2 - 1));
  // The room: two low notes slightly out of tune, slowly beating against each other.
  for (const f of [55, 55.35, 82.4]) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.value = f; g.gain.value = 0.035;
    o.connect(g).connect(out); o.start();
  }
}
document.addEventListener("visibilitychange", () => (document.hidden ? ctx?.suspend() : wakeAudioIfOpen()));
const wakeAudioIfOpen = () => ctx && wakeAudio();

function tone(freq: number, dur: number, type: OscillatorType, vol: number, to = freq, delay = 0) {
  if (!ctx || !feel.sound) return;
  const t = ctx.currentTime + delay, o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  o.frequency.exponentialRampToValueAtTime(to, t + dur);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(out);
  o.start(t); o.stop(t + dur);
}
function hiss(dur: number, vol: number, cut: number, delay = 0) {
  if (!ctx || !feel.sound) return;
  const t = ctx.currentTime + delay, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = noise; f.type = "lowpass"; f.frequency.value = cut;
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f).connect(g).connect(out);
  s.start(t); s.stop(t + dur);
}
const buzz = (p: number | number[]) => { if (feel.buzz) navigator.vibrate?.(p); };

export const play = {
  tap: () => { tone(620, 0.05, "triangle", 0.12, 480); buzz(5); },
  pull: () => { hiss(0.22, 0.35, 900); tone(170, 0.22, "sawtooth", 0.1, 70); buzz(18); },
  /** `heat` 0 to 1 raises the pitch as a close reel slows down. */
  tick: (heat: number) => { tone(900 + heat * 1100, 0.025, "square", 0.035 + heat * 0.05); if (heat) buzz(6); },
  stop: (reel: number) => { hiss(0.09, 0.5, 600); tone(150 + reel * 28, 0.12, "triangle", 0.35, 80); buzz(14); },
  tension: (sec: number) => { tone(180, sec, "sawtooth", 0.07, 760); tone(182, sec, "sine", 0.16, 764); },
  line: (n: number) => { [523, 659, 784, 1047, 1319].slice(0, n + 2).forEach((f, i) => tone(f, 0.28, "triangle", 0.2, f, i * 0.06)); buzz([12, 30, 12]); },
  jackpot: () => { for (let i = 0; i < 18; i++) tone([523, 659, 784, 1047, 1319, 1568][i % 6] * (i > 11 ? 2 : 1), 0.4, "triangle", 0.2, undefined, i * 0.07); buzz([40, 40, 40, 40, 120]); },
  hit: (n: number) => { hiss(0.18, 0.7, 1400); tone(210, 0.2, "square", 0.16, 60); buzz(Math.min(60, 15 + n)); },
  hurt: () => { hiss(0.25, 0.6, 500); tone(110, 0.3, "sawtooth", 0.25, 45); buzz([30, 30, 50]); },
  block: () => { tone(1250, 0.2, "square", 0.07, 1180); tone(1870, 0.25, "sine", 0.1); buzz(10); },
  bolt: () => { tone(1400, 0.35, "sawtooth", 0.14, 120); hiss(0.3, 0.5, 3000); buzz([10, 10, 50]); },
  coin: () => { [988, 1319].forEach((f, i) => tone(f, 0.25, "square", 0.07, f, i * 0.08)); buzz(12); },
  lose: () => [330, 262, 196, 131].forEach((f, i) => tone(f, 0.45, "triangle", 0.2, f * 0.97, i * 0.17)),
};
