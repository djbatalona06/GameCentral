// Tiny synthesised sound effects (no audio files to download or license).

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let volume = 0.6;

export function unlockAudio() {
  if (ctx) {
    if (ctx.state === "suspended") ctx.resume().catch(() => undefined);
    return;
  }
  try {
    ctx = new AudioContext();
    master = ctx.createGain();
    master.gain.value = volume;
    master.connect(ctx.destination);
  } catch {
    ctx = null;
  }
}

export function setVolume(v: number) {
  volume = v;
  if (master) master.gain.value = v;
}

function tone(freq: number, dur: number, type: OscillatorType, gain: number, slide = 0, delay = 0) {
  if (!ctx || !master || volume <= 0) return;
  const t = ctx.currentTime + delay;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(master);
  o.start(t);
  o.stop(t + dur + 0.02);
}

export const sfx = {
  hit: () => tone(220, 0.08, "square", 0.12, -90),
  hurt: () => tone(140, 0.14, "sawtooth", 0.12, -60),
  swing: () => tone(520, 0.05, "triangle", 0.05, -200),
  skill: () => { tone(392, 0.12, "triangle", 0.12, 200); tone(587, 0.16, "triangle", 0.08, 100, 0.05); },
  gain: () => tone(880, 0.06, "sine", 0.06, 120),
  defeat: () => { tone(330, 0.1, "square", 0.08, -150); tone(660, 0.12, "sine", 0.07, 0, 0.06); },
  pulse: () => { tone(196, 0.4, "sine", 0.15, 300); tone(294, 0.5, "sine", 0.1, 200, 0.08); },
  summon: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.35, "triangle", 0.1, 0, i * 0.09)),
  levelup: () => [440, 554, 659].forEach((f, i) => tone(f, 0.18, "square", 0.06, 0, i * 0.07)),
  ui: () => tone(660, 0.04, "sine", 0.05),
  denied: () => tone(160, 0.12, "square", 0.08, -40),
};
