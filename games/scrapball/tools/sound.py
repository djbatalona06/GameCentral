"""Makes every sound in the game from maths, then packs them as OGG. Run: python3 tools/sound.py
Needs numpy and ffmpeg. The results are committed, so a normal build never runs this."""
import os, subprocess, wave
import numpy as np

R = 44100
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "assets", "audio")
rng = np.random.default_rng(4)


def t(sec): return np.arange(int(R * sec)) / R
def noise(sec): return rng.uniform(-1, 1, int(R * sec))
def decay(x, rate): return x * np.exp(-np.arange(len(x)) / R * rate)
def attack(x, sec): n = min(len(x), int(R * sec)); x = x.copy(); x[:n] *= np.linspace(0, 1, n); return x
def sweep(f0, f1, sec): return np.sin(2 * np.pi * np.cumsum(np.geomspace(f0, f1, int(R * sec))) / R)
def grit(x, by): return np.tanh(x * by)


def band(x, lo, hi):
    f = np.fft.rfft(x)
    hz = np.fft.rfftfreq(len(x), 1 / R)
    f *= 1 / (1 + (lo / np.maximum(hz, 1)) ** 4) / (1 + (hz / hi) ** 4)
    return np.fft.irfft(f, len(x))


def mix(sec, *parts):
    out = np.zeros(int(R * sec))
    for at, x in parts:
        i = int(at * R)
        n = min(len(x), len(out) - i)
        if n > 0:
            out[i:i + n] += x[:n]
    return out


def organ(midi, sec, level=1.0):
    f = 440 * 2 ** ((midi - 69) / 12)
    k = t(sec)
    trem = 1 + 0.12 * np.sin(2 * np.pi * 6.3 * k)
    x = sum(a * np.sin(2 * np.pi * f * m * k) for m, a in [(0.5, .5), (1, 1), (2, .6), (3, .35), (4, .25), (6, .12)]) * trem
    edge = min(len(x) // 3, int(R * 0.012))
    x[:edge] *= np.linspace(0, 1, edge)
    x[-edge:] *= np.linspace(1, 0, edge)
    return x * level * 0.22


def clap(): return mix(0.16, *[(d, decay(band(noise(0.1), 900, 4200), 60)) for d in (0, .011, .021)]) * 1.6
def kick(): return decay(sweep(140, 45, 0.2), 20) * 1.1


def crowd(sec, lo, hi, tone=0.0):
    x = band(noise(sec), lo, hi) * 3
    for f in rng.uniform(190, 620, 26):
        wob = np.sin(2 * np.pi * rng.uniform(.2, .9) * t(sec) + rng.uniform(0, 6))
        x += tone * np.sin(2 * np.pi * f * t(sec) + 5 * wob) * (0.5 + 0.5 * wob) * 0.16
    return x


def swell(x, up, down):
    n = len(x) / R
    k = t(n)[:len(x)]
    return x * np.minimum(1, k / up) * np.minimum(1, (n - k) / down)


def seamless(x, sec=0.8):
    n = int(sec * R)
    ramp = np.linspace(0, 1, n)
    x[:n] = x[:n] * np.sqrt(ramp) + x[-n:] * np.sqrt(1 - ramp)
    return x[:-n]


S = {
    "tick": decay(np.sin(2 * np.pi * 1900 * t(.05)), 90) * .5,
    "press": mix(.12, (0, decay(sweep(420, 180, .1), 45)), (0, decay(band(noise(.04), 1500, 6000), 120) * .6)),
    "pop": mix(.22, (0, decay(band(noise(.2), 180, 1500), 38) * 3), (0, decay(sweep(260, 90, .12), 32))),
    "crack": mix(.5, (0, decay(band(noise(.05), 1400, 7500), 85) * 4), (0, decay(np.sin(2 * np.pi * 1130 * t(.25)), 30) * .9), (0, decay(np.sin(2 * np.pi * 2310 * t(.2)), 42) * .5), (0, decay(sweep(330, 120, .2), 26))),
    "tink": mix(.25, (0, decay(np.sin(2 * np.pi * 1480 * t(.2)), 34) * .7), (0, decay(band(noise(.03), 2000, 8000), 130) * 2)),
    "thump": decay(sweep(150, 60, .16), 28),
    "whoosh": swell(band(noise(.26), 500, 2600), .1, .14) * 2.4,
    "throw": swell(band(noise(.18), 900, 3600), .04, .13) * 1.6,
    "stamp": mix(.5, (0, decay(sweep(190, 48, .3), 14) * 1.3), (0, decay(band(noise(.1), 300, 2400), 45) * 2), (.03, grit(decay(np.sin(2 * np.pi * 98 * t(.4)) + np.sin(2 * np.pi * 147 * t(.4)), 8), 5) * .35)),
    "jar": mix(.55, (0, decay(np.sin(2 * np.pi * 2630 * t(.4)), 13) * .5), (.09, decay(np.sin(2 * np.pi * 3140 * t(.4)), 15) * .4), (.2, decay(sweep(210, 80, .2), 24))),
    "skid": swell(band(noise(.55), 350, 1900), .03, .45) * 2.4,
    "good": mix(.35, (0, decay(organ(76, .12), 6)), (.08, decay(organ(83, .25), 7))) * 1.6,
    "off": mix(.35, (0, organ(58, .13)), (.12, organ(53, .2))) * 1.5,
    "punch": mix(.3, (0, decay(sweep(230, 60, .2), 19) * 1.3), (0, decay(band(noise(.09), 250, 1700), 42) * 2.6)),
    "ouch": mix(.3, (0, decay(sweep(330, 150, .24), 13) * .8), (0, decay(band(noise(.08), 200, 900), 40) * 1.5)),
    "cheer": swell(crowd(2.1, 420, 2600, 1.0), .16, 1.6) * .9,
    "groan": swell(crowd(1.5, 160, 720, 1.1), .16, 1.2),
    "bell": mix(.9, (0, decay(np.sin(2 * np.pi * 880 * t(.9)), 5)), (0, decay(np.sin(2 * np.pi * 2217 * t(.9)), 8) * .5)) * .7,
}
for i, m in enumerate((65, 69, 72, 77)):
    S[f"sign{i}"] = organ(m, .26) * 1.7
# A short organ call when the player's side comes up, and one for winning and losing.
S["rally"] = mix(1.7, *[(at, organ(m, d)) for at, m, d in [(0, 65, .15), (.17, 69, .15), (.34, 72, .15), (.51, 77, .32), (.86, 74, .15), (1.03, 77, .6)]]) * 1.3
S["win"] = mix(2.6, *[(at, sum(organ(m, d) for m in ms)) for at, ms, d in [(0, (65, 69), .2), (.22, (65, 69), .2), (.44, (67, 72), .2), (.66, (69, 77), .5), (1.2, (70, 74, 79), .28), (1.5, (69, 72, 77, 81), 1.0)]]) * .8
S["lose"] = mix(2.0, *[(at, organ(m, d)) for at, m, d in [(0, 65, .3), (.33, 64, .3), (.66, 63, .3), (1.0, 57, .9)]]) * 1.3


def song():
    """Eight bars of ballpark organ over claps and a fuzzy bass, written for this game."""
    beat = 60 / 126
    bars = [(41, (65, 69, 72)), (41, (65, 69, 74)), (46, (65, 70, 74)), (43, (67, 70, 76)), (41, (65, 69, 72)), (38, (66, 69, 72)), (43, (67, 70, 74)), (36, (64, 70, 72))]
    tune = [[(0, 77, .5), (.75, 76, .25), (1, 77, .5), (2, 81, .5), (3, 79, .5)], [(0, 77, 1), (1.5, 74, .5), (2, 72, 1.5)],
            [(0, 74, .5), (.5, 77, .5), (1, 82, 1), (2.5, 81, .5), (3, 79, .75)], [(0, 76, 1), (1.5, 79, .5), (2, 82, 1.5)],
            [(0, 81, .5), (.75, 79, .25), (1, 81, .5), (2, 84, .5), (3, 81, .5)], [(0, 78, 1), (1.5, 81, .5), (2, 84, 1.5)],
            [(0, 82, .5), (.5, 81, .5), (1, 79, .5), (1.5, 77, .5), (2, 79, .5), (3, 74, .5)], [(0, 76, .5), (1, 79, .5), (2, 82, .5), (2.5, 79, .5), (3, 76, .75)]]
    parts = []
    for b, (root, chord) in enumerate(bars):
        at = b * 4 * beat
        for i, step in enumerate((0, 7, 12, 7)):
            f = 440 * 2 ** ((root + step - 69) / 12)
            parts.append((at + i * beat, decay(grit(np.sin(2 * np.pi * f * t(beat * .9)) + .4 * np.sin(4 * np.pi * f * t(beat * .9)), 2.6), 4.5) * .34))
            parts.append((at + i * beat, kick() * (.5 if i % 2 == 0 else 0)))
            if i % 2:
                parts.append((at + i * beat, clap() * .5))
                parts += [(at + i * beat, organ(m, beat * .32, .42)) for m in chord]
            parts.append((at + (i + .5) * beat, decay(band(noise(.05), 5000, 12000), 90) * .5))
            parts += [(at + (i + .5) * beat, organ(m, beat * .3, .3)) for m in chord]
        parts += [(at + p * beat, organ(m, d * beat * .92, .8)) for p, m, d in tune[b]]
    return mix(32 * beat, *parts)


S["song"] = song()
S["crowd"] = seamless(crowd(9.8, 220, 1400, .35)) * .8

os.makedirs(OUT, exist_ok=True)
for name, x in S.items():
    x = x / max(1e-9, np.abs(x).max()) * (.5 if name in ("song", "crowd", "tick") else .8)
    tmp = os.path.join(OUT, name + ".wav")
    with wave.open(tmp, "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(R)
        w.writeframes((np.clip(x, -1, 1) * 32767).astype("<i2").tobytes())
    q = "3" if name in ("song", "crowd") else "4"
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", tmp, "-c:a", "libvorbis", "-q:a", q, "-map_metadata", "-1", "-fflags", "+bitexact", tmp[:-3] + "ogg"], check=True)
    os.remove(tmp)
print(len(S), "sounds,", sum(os.path.getsize(os.path.join(OUT, f)) for f in os.listdir(OUT) if f.endswith("ogg")) // 1024, "KB")
