"""Writes the Night Shift theme from nothing but maths: ballpark organ, walking bass and brushes, 16 bars that loop.
Run: python3 tools/song.py   (needs numpy and ffmpeg)"""
import subprocess, wave
from pathlib import Path
import numpy as np

SR, BPM, BARS = 32000, 104, 16
beat = 60 / BPM
total = int(SR * beat * 4 * BARS)
out = np.zeros(total + SR * 3)
rng = np.random.default_rng(7)
note = lambda n: 440 * 2 ** ((n - 69) / 12)

def put(at, sound, gain):
    i = int(at * beat * SR)
    out[i:i + len(sound)] += sound * gain

def tone(freq, beats, partials, attack=0.005, decay=3.0, wobble=0.0):
    t = np.arange(int(beats * beat * SR)) / SR
    phase = 2 * np.pi * freq * t + wobble * np.sin(2 * np.pi * 6.2 * t)
    s = sum(a * np.sin(phase * k) for k, a in partials)
    env = np.minimum(1, t / attack) * np.exp(-decay * t) * np.minimum(1, (t[-1] - t) / 0.02 + 1e-6)
    return s * env

organ = lambda n, b: tone(note(n), b, [(0.5, .5), (1, 1), (2, .55), (3, .4), (4, .22), (8, .1)], 0.008, 0.7, 0.25)
bass = lambda n, b: np.tanh(1.6 * tone(note(n), b, [(1, 1), (2, .35), (3, .12)], 0.004, 3.2))
def noise(beats, decay, bright):
    t = np.arange(int(beats * beat * SR)) / SR
    n = rng.normal(size=len(t))
    return (np.diff(n, prepend=0) if bright else np.convolve(n, np.ones(6) / 6, 'same')) * np.exp(-decay * t)
def kick():
    t = np.arange(int(0.25 * SR)) / SR
    return np.sin(2 * np.pi * (48 * t + 5 * (1 - np.exp(-t * 32)))) * np.exp(-t * 15)

# Em7, A7, Cmaj7, B7: smoky, but it still sounds like a ballpark.
chords = [(40, [55, 59, 62, 67]), (45, [55, 57, 61, 64]), (48, [55, 59, 60, 64]), (47, [54, 57, 59, 63])]
walk = [(0, 3, 7, 10), (0, 4, 7, 9), (0, 4, 7, 11), (0, 4, 7, -1)]
lead = [76, None, 74, 71, None, 69, 71, None, 67, None, 69, 71, 73, None, 69, None, 71, 72, 71, None, 67, 64, None, None, 66, None, 69, 71, None, 75, None, None]
swing = lambda e: e // 2 + (0.64 if e % 2 else 0)

for bar in range(BARS):
    root, voices = chords[bar % 4]
    at = bar * 4
    for i, step in enumerate(walk[bar % 4]):
        put(at + i, bass(root - 12 + step if root > 45 else root + step, 0.9), 0.30)
    for hit in ([1, 2.64] if bar % 2 else [0, 1.64, 3]):
        for v in voices:
            put(at + hit, organ(v, 0.42), 0.036)
    if bar >= 8:
        for v in voices[::2]:
            put(at, organ(v + 12, 3.8), 0.013)
    for e in range(8):
        n = lead[(bar % 4) * 8 + e]
        if n and bar % 8 >= 4 or n and bar >= 12:
            put(at + swing(e), organ(n, 0.5 if e % 2 else 0.7), 0.075)
        put(at + swing(e), noise(0.3, 34 if e % 2 else 20, True), 0.028 if e % 2 else 0.042)
    for b in (0, 2):
        put(at + b, kick(), 0.42)
    for b in (1, 3):
        put(at + b, noise(0.4, 17, False), 0.24)
    if bar % 4 == 3:
        for k in range(3):
            put(at + 3 + k / 3, noise(0.2, 22, False), 0.18)

out[:len(out) - total] += out[total:]  # tails ring over into the start, so the loop has no seam
s = np.tanh(out[:total] * 1.5)
s = (s / np.abs(s).max() * 0.85 * 32767).astype('<i2')
here = Path(__file__).resolve().parent
with wave.open('/tmp/song.wav', 'wb') as w:
    w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes(s.tobytes())
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', '/tmp/song.wav', '-b:a', '64k', str(here.parent / 'public/audio/song.mp3')], check=True)
print(f'{total / SR:.1f} seconds')
