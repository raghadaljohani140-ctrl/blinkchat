"""The app's own sounds: written and played by this program, so nobody else holds a right to them.
python3 server/sounds/make.py [name ...]  ->  server/sounds/NAME.mp3 and list.json (needs numpy, scipy and ffmpeg)
Every piece runs in a circle: what rings on at its end sounds at its beginning, so a longer video can go round it."""
import json, os, subprocess, sys
import numpy as np
from scipy.signal import butter, lfilter, sosfilt

SR = 44100
HERE = os.path.dirname(os.path.abspath(__file__))
rng = np.random.default_rng(11)
hz = lambda m: 440.0 * 2 ** ((m - 69) / 12)
T = lambda secs: np.arange(int(secs * SR)) / SR
noise = lambda secs: rng.standard_normal(int(secs * SR))


def band(x, lo=None, hi=None, order=2):
    if lo and hi: return sosfilt(butter(order, [lo, hi], 'band', fs=SR, output='sos'), x)
    return sosfilt(butter(order, lo or hi, 'high' if lo else 'low', fs=SR, output='sos'), x)


def shape(n, a=0.004, r=0.03):
    e = np.ones(n); i = max(1, int(a * SR)); j = max(1, int(r * SR))
    e[:i] = np.linspace(0, 1, i)[:n]; e[-j:] *= np.linspace(1, 0, j)[-n:]
    return e


class Mix:
    def __init__(s, secs): s.n = int(round(secs * SR)); s.dry = np.zeros((2, s.n)); s.wet = np.zeros((2, s.n)); s.secs = secs

    def add(s, t, x, g=1.0, pan=0.0, send=0.0):
        i = int(round(t * SR)) % s.n; a = (pan + 1) * np.pi / 4; l, r = g * np.cos(a) * 1.414, g * np.sin(a) * 1.414
        while len(x):
            k = min(len(x), s.n - i); y = x[:k]
            s.dry[0, i:i + k] += y * l; s.dry[1, i:i + k] += y * r
            if send: s.wet[0, i:i + k] += y * l * send; s.wet[1, i:i + k] += y * r * send
            x = x[k:]; i = 0

    def room(s, secs=1.8, dark=5200, g=1.0):  # a hall, heard in a circle
        n = min(s.n, int(secs * 1.6 * SR)); t = np.arange(n) / SR; out = np.zeros((2, s.n))
        for c in (0, 1):
            ir = band(rng.standard_normal(n), hi=dark) * np.exp(-6.9 * t / secs) * np.minimum(1, t / 0.012); ir /= np.sqrt((ir ** 2).sum())
            out[c] = np.fft.irfft(np.fft.rfft(s.wet[c]) * np.fft.rfft(ir, s.n), s.n)
        s.dry += out * g; s.wet[:] = 0; return s

    def duck(s, times, depth=0.65, back=0.26):
        e = np.ones(s.n); k = int(back * SR); c = 1 - depth * (1 - np.linspace(0, 1, k) ** 1.4)
        for t in times:
            i = int(t * SR) % s.n; idx = (i + np.arange(k)) % s.n; e[idx] = np.minimum(e[idx], c)
        s.dry *= e; s.wet *= e; return s

    def into(s, o, g=1.0): o.dry += s.dry * g; o.wet += s.wet * g


# ---- things that are played
def string(f, secs, bright=0.5, ring=1.0, pick=0.18, soft=0.0):  # a plucked string: a short noise that goes round and round in a loop, a little duller each time
    p = SR / f; N = max(2, int(round(p))); k = N / p; n = int(secs * SR * k) + 4; x = np.zeros(n); b = rng.uniform(-1, 1, N)
    b = lfilter([1 - soft], [1, -soft], b) if soft else b; d = max(1, int(N * pick)); b = b - 0.9 * np.roll(b, d); x[:N] = b - b.mean()
    g = 0.5 ** (1 / max(1.0, f * 0.42 * ring)); s = 0.5 * (1 - bright); a = np.zeros(N + 2); a[0] = 1; a[N] = -g * (1 - s); a[N + 1] = -g * s
    y = lfilter([1.0], a, x); y = np.interp(np.arange(int(secs * SR)) * k, np.arange(n), y); return y / (np.abs(y).max() + 1e-9) * shape(len(y), 0.001, 0.06)


def oud(m, secs, v=1.0):
    f = hz(m); y = string(f, secs, 0.42, 0.75, 0.13, 0.35) + 0.8 * string(f * 1.0018, secs, 0.36, 0.7, 0.16, 0.45); t = T(secs)
    y = y + 0.25 * band(noise(secs), 900, 3200) * np.exp(-t * 160); y = y + 0.5 * band(y, 110, 330); return band(y, hi=5200) * v * 0.6


def guitar(m, secs, v=1.0): y = string(hz(m), secs, 0.62, 1.25, 0.22, 0.2); return (y + 0.35 * band(y, 90, 260)) * v * 0.7
def uke(m, secs, v=1.0): return string(hz(m), secs, 0.45, 0.5, 0.3, 0.3) * v * 0.75
def qanun(m, secs, v=1.0): f = hz(m); return (string(f, secs, 0.85, 1.1, 0.1) + string(f * 1.003, secs, 0.8, 1.0, 0.1)) * v * 0.42


def keys(m, secs, v=1.0):  # an electric piano
    t = T(secs); f = hz(m); w = 2 * np.pi * f * t; y = np.sin(w + (1.1 * v + 0.2) * np.exp(-t * 3.2) * np.sin(w)) * np.exp(-t * 0.95) + 0.13 * np.sin(14 * w) * np.exp(-t * 16) * (f < 1200)
    return y * (1 + 0.12 * np.sin(2 * np.pi * 4.6 * t)) * shape(len(t), 0.004, 0.12) * v


def piano(m, secs, v=1.0):
    t = T(secs); f = hz(m); y = np.zeros(len(t))
    for k in range(1, 15):
        fk = k * f * np.sqrt(1 + 0.0004 * k * k)
        if fk > 11000: break
        a = (1 / k ** (1.25 + 0.5 * (1 - v))) * (1 if k % 7 else 0.3); d = 0.55 + 0.33 * k + f / 700
        for q in (0.9994, 1.0007): y += a * np.sin(2 * np.pi * fk * q * t + k) * (0.75 * np.exp(-t * d * 1.6) + 0.25 * np.exp(-t * d * 0.45))
    return (y * 0.33 + 0.05 * band(noise(secs), 300, 2500) * np.exp(-t * 90)) * shape(len(t), 0.002, 0.18) * v


def stack(m, secs, cut=2200, voices=5, spread=0.006, a=0.5, r=0.6, vib=0.0, even=1.0, move=None):  # many bows, or many oscillators
    t = T(secs); f = hz(m); y = np.zeros(len(t))
    for q in np.linspace(-1, 1, voices):
        ph = 2 * np.pi * f * (1 + q * spread) * t + (vib * 6 * np.sin(2 * np.pi * (5.1 + q * 0.5) * t + q * 3) * np.minimum(1, t / 0.5) if vib else 0) + rng.uniform(0, 6.28)
        for k in range(1, 40):
            if k * f > cut * 3 or k * f > 15000: break
            y += np.sin(k * ph) / k * (even if k % 2 == 0 else 1) / (1 + (k * f / cut) ** 4) ** 0.5
    return y / voices * shape(len(t), a, r)


def sub(m, secs, v=1.0, drive=1.6): t = T(secs); f = hz(m); y = np.sin(2 * np.pi * f * t) + 0.28 * np.sin(4 * np.pi * f * t) + 0.1 * np.sin(6 * np.pi * f * t); return np.tanh(y * drive) / drive * np.exp(-t * 0.8) * shape(len(t), 0.006, 0.05) * v


def deep(m, secs, v=1.0, drive=2.2, to=None):  # the long low drum of trap
    t = T(secs); f = hz(m) * np.ones(len(t)); f = f + hz(m) * 1.6 * np.exp(-t * 55)
    if to is not None: f = np.where(t > secs * 0.55, hz(m) + (hz(to) - hz(m)) * np.minimum(1, (t - secs * 0.55) / 0.09), f)
    y = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 1.35); return np.tanh(y * drive) / np.tanh(drive) * shape(len(t), 0.002, 0.05) * v


def bell(m, secs, v=1.0, ratio=3.5, bite=1.4): t = T(secs); w = 2 * np.pi * hz(m) * t; return (np.sin(w + bite * np.exp(-t * 7) * np.sin(ratio * w)) * np.exp(-t * 2.6) + 0.3 * np.sin(2 * w) * np.exp(-t * 5)) * shape(len(t), 0.001, 0.1) * v
def marimba(m, secs, v=1.0): t = T(secs); w = 2 * np.pi * hz(m) * t; return (np.sin(w) * np.exp(-t * 6.5) + 0.32 * np.sin(3.93 * w) * np.exp(-t * 26) + 0.1 * np.sin(9.2 * w) * np.exp(-t * 60)) * shape(len(t), 0.001, 0.05) * v
def square(m, secs, v=1.0, duty=0.5, vib=0.0): t = T(secs); ph = hz(m) * t + vib * np.sin(2 * np.pi * 6 * t) / 6; y = sum(np.sin(2 * np.pi * k * ph) * np.sin(np.pi * k * duty) / k for k in range(1, int(min(28, 13000 / hz(m))) + 1)); return y * 0.6 * shape(len(t), 0.002, 0.012) * v
def tri(m, secs, v=1.0): t = T(secs); return 2 / np.pi * np.arcsin(np.sin(2 * np.pi * hz(m) * t)) * shape(len(t), 0.002, 0.02) * v


def line(notes, beat, voice, glide=0.045):  # one voice that slides from note to note: [(midi or None, beats)]
    total = sum(b for _, b in notes) * beat; n = int(total * SR); f = np.zeros(n); g = np.zeros(n); at = 0; last = None
    for m, b in notes:
        k = int(b * beat * SR); j = min(n, at + k)
        if m is not None: f[at:j] = hz(m); g[at:max(at, j - int(0.03 * SR))] = 1; last = hz(m)
        else: f[at:j] = last or 200
        at += k
    f[at:] = f[at - 1]; c = np.exp(-1 / (glide * SR)); f = np.exp(lfilter([1 - c], [1, -c], np.log(np.maximum(f, 20)) - np.log(max(f[0], 20)))) * max(f[0], 20)
    g = lfilter([1 - 0.9993], [1, -0.9993], g); t = np.arange(n) / SR; vib = 1 + 0.0055 * np.sin(2 * np.pi * 5.2 * t) * np.clip(lfilter([1 - 0.99996], [1, -0.99996], g), 0, 1); ph = 2 * np.pi * np.cumsum(f * vib) / SR
    if voice == 'ney': b = band(rng.standard_normal(n), 900, 5200); return (np.sin(ph) + 0.33 * np.sin(2 * ph + 0.4) + 0.2 * np.sin(3 * ph) + 0.06 * np.sin(4 * ph) + 0.16 * b * (0.6 + 0.4 * np.sin(ph))) * g * 0.6
    if voice == 'saw': y = sum(np.sin(k * ph * (1 + d)) / k * np.exp(-k * 0.12) for k in range(1, 16) for d in (-0.002, 0.002)); return y * g * 0.32
    return sum(np.sin(k * ph) / k ** 1.1 for k in range(1, 9)) * g * 0.4


def both(a, b): n = max(len(a), len(b)); return np.pad(a, (0, n - len(a))) + np.pad(b, (0, n - len(b)))


# ---- drums
def kick(v=1.0, f=47, up=150, d=7.5): t = T(0.42); y = np.sin(2 * np.pi * np.cumsum(f + up * np.exp(-t * 38)) / SR) * np.exp(-t * d) + 0.25 * band(noise(0.42), 1500) * np.exp(-t * 300); return np.tanh(y * 1.7) * 0.62 * shape(len(t), 0.0008, 0.05) * v
def snare(v=1.0, d=17, tone=190): t = T(0.32); return (band(noise(0.32), 1100, 8500) * np.exp(-t * d) * 0.55 + (np.sin(2 * np.pi * tone * t) + 0.5 * np.sin(2 * np.pi * tone * 1.62 * t)) * np.exp(-t * 26) * 0.5) * v
def clap(v=1.0): t = T(0.3); e = sum(np.where(t > o, np.exp(-(t - o) * 170), 0) for o in (0, 0.011, 0.021)) + np.where(t > 0.03, np.exp(-(t - 0.03) * 24), 0) * 0.85; return band(noise(0.3), 850, 3600) * e * 0.62 * v
def hat(v=1.0, d=75): t = T(min(0.5, 6 / d + 0.03)); return band(noise(len(t) / SR + 1e-6)[:len(t)], 7200) * np.exp(-t * d) * 0.5 * v
def shake(v=1.0): t = T(0.09); return band(noise(0.09), 4200, 11000) * np.minimum(1, t / 0.022) * np.exp(-t * 38) * 0.6 * v
def rim(v=1.0): t = T(0.08); return (np.sin(2 * np.pi * 1720 * t) + 0.7 * np.sin(2 * np.pi * 2480 * t)) * np.exp(-t * 85) * 0.4 * v
def snap(v=1.0): t = T(0.16); return band(noise(0.16), 1500, 4200) * np.exp(-t * 48) * 0.75 * v
def crash(v=1.0, secs=2.6): t = T(secs); y = band(noise(secs), 3200) * np.exp(-t * 1.9) + sum(np.sin(2 * np.pi * f * t + f) for f in (3170, 4210, 5390, 6870, 8410)) * 0.09 * np.exp(-t * 2.6); return y * 0.42 * v
def doum(v=1.0): t = T(0.5); y = np.sin(2 * np.pi * np.cumsum(84 + 46 * np.exp(-t * 30)) / SR) * np.exp(-t * 9) + 0.35 * np.sin(2 * np.pi * 176 * t) * np.exp(-t * 20) + 0.2 * band(noise(0.5), 300, 1600) * np.exp(-t * 90); return y * 0.85 * v
def tek(v=1.0): t = T(0.17); return (band(noise(0.17), 1500, 7000) * np.exp(-t * 60) * 0.8 + np.sin(2 * np.pi * 940 * t) * np.exp(-t * 48) * 0.4 + np.sin(2 * np.pi * 1530 * t) * np.exp(-t * 70) * 0.25) * 0.8 * v
def riq(v=1.0): t = T(0.2); return (sum(np.sin(2 * np.pi * f * t + f) for f in (5210, 6730, 7990, 9480, 11200)) * 0.14 + band(noise(0.2), 6000) * 0.4) * np.exp(-t * 30) * 0.6 * v
def duff(v=1.0): t = T(0.7); return (np.sin(2 * np.pi * np.cumsum(98 + 26 * np.exp(-t * 24)) / SR) * np.exp(-t * 7) + 0.45 * np.sin(2 * np.pi * 212 * t) * np.exp(-t * 13) + 0.22 * band(noise(0.7), 400, 2600) * np.exp(-t * 60)) * 0.85 * v
def taiko(v=1.0): t = T(1.3); return (np.sin(2 * np.pi * np.cumsum(58 + 52 * np.exp(-t * 17)) / SR) * np.exp(-t * 3.6) + 0.5 * np.sin(2 * np.pi * 121 * t) * np.exp(-t * 7) + 0.4 * band(noise(1.3), 120, 1400) * np.exp(-t * 26)) * v
def cow(m, v=1.0): t = T(0.34); f = hz(m); y = sum(np.sign(np.sin(2 * np.pi * f * r * t)) for r in (1.0, 1.482)); return band(y, f * 0.8, min(9000, f * 5)) * (np.exp(-t * 9) * 0.6 + np.exp(-t * 60) * 0.6) * shape(len(t), 0.001, 0.03) * 0.42 * v


def beat(m, bpm, bars, tracks, steps=16, swing=0.0, human=0.004):  # {(drum, gain, pan, send): 'x..o'}; X loud, x normal, o soft
    s = 240 / bpm / steps
    for (d, g, pan, send), pat in tracks:
        pat = pat.replace(' ', '')
        for i in range(bars * steps):
            c = pat[i % len(pat)]
            if c != '.': m.add(i * s + (swing * s if i % 2 else 0) + abs(rng.normal(0, human)), d({'X': 1.12, 'x': 0.92, 'o': 0.5, '-': 0.3}[c] * rng.uniform(0.92, 1.06)), g, pan, send)


# ---- the pieces: each gives back a Mix
def lofi():
    bpm = 74; b = 60 / bpm; m = Mix(8 * 4 * b); ch = [([50], [65, 69, 72, 76]), ([43], [65, 71, 76, 81]), ([48], [64, 67, 71, 74]), ([45], [67, 72, 76, 79])] * 2
    for i, (lo, hi) in enumerate(ch):
        t = i * 4 * b
        for at, L, v in ((0, 2.6, 0.62), (2.5, 1.4, 0.42)):
            for k, x in enumerate(hi): m.add(t + at * b + k * 0.014, keys(x - (12 if x > 77 else 0), L * b, v), 0.21, (k - 1.5) * 0.22, 0.35)
        m.add(t, sub(lo[0] - 12, 1.7 * b), 0.42); m.add(t + 2.5 * b, sub(lo[0] - 12 + (7 if i % 2 else 0), 1.2 * b), 0.36)
    for t, x, L in [(1, 76, 1), (2, 79, .5), (2.5, 76, 1.5), (5, 74, 1), (6, 76, 2), (9, 79, .5), (9.5, 83, 1), (10.5, 81, .5), (11, 79, 2), (13, 76, 1), (14, 72, 2), (17, 81, 1), (18, 79, .5), (18.5, 76, 1.5), (21, 74, .5), (21.5, 76, .5), (22, 79, 2), (25, 83, .75), (25.75, 81, .75), (26.5, 79, 1.5), (29, 76, .5), (29.5, 74, .5), (30, 72, 2)]: m.add(t * b, guitar(x - 12, L * b + 0.5, 0.8), 0.26, 0.25, 0.5)
    beat(m, bpm, 8, [((kick, .74, 0, 0), 'x......o..x..... x......o..x...o.'), ((snare, .4, .05, .25), '....x.......x...'), ((hat, .2, .3, 0), 'x.o.x.o.x.o.x.oo'), ((rim, .12, -.4, .3), '.......o......o.')], swing=0.26, human=0.007)
    c = np.zeros(m.n); c[rng.integers(0, m.n, 260)] = rng.exponential(0.22, 260) * rng.choice([-1, 1], 260); m.add(0, band(c, 700, 6500) * 1.4 + band(rng.standard_normal(m.n), 300, 5000) * 0.0035, 1); return m.room(1.3, 4200, 0.8)


def morning():
    bpm = 98; b = 60 / bpm; m = Mix(12 * 4 * b); C = {'C': [48, 55, 60, 64, 67], 'G': [47, 55, 59, 62, 67], 'Am': [45, 57, 60, 64, 69], 'F': [41, 53, 60, 65, 69], 'Em': [40, 52, 59, 64, 67]}
    for i, c in enumerate(['C', 'G', 'Am', 'F', 'C', 'G', 'F', 'G', 'C', 'Em', 'F', 'G']):
        n = C[c]
        for k, s in enumerate([0, 2, 3, 1, 4, 2, 3, 1]): m.add((i * 4 + k * 0.5) * b + rng.uniform(0, .006), guitar(n[s], 1.5 * b + .3, .95 if k % 4 == 0 else .7), 0.36, -0.25 + 0.1 * s, 0.22)
        for k in (0, 1.5, 2, 3.5): m.add((i * 4 + k) * b, np.sum([np.pad(uke(x + 12, .5, .5), (int(j * 0.009 * SR), 0))[:int(.5 * SR)] for j, x in enumerate(n[1:])], 0), 0.13, 0.35, 0.15)
        m.add(i * 4 * b, sub(n[0] - (0 if n[0] < 44 else 12), 1.4 * b), 0.34); m.add((i * 4 + 2) * b, sub(n[0] - (0 if n[0] < 44 else 12), 1.2 * b), 0.28)
    for t, x in [(16, 76), (16.5, 79), (17, 84), (18, 83), (18.5, 79), (19, 74), (20, 76), (20.5, 77), (21, 79), (22.5, 74), (23, 71), (24, 72), (24.5, 77), (25, 81), (26, 79), (26.5, 77), (27, 76), (28, 74), (29, 79), (30, 83), (31, 79), (32, 84), (33, 79), (34, 76), (35, 79), (36, 83), (37, 79), (38, 76), (40, 81), (41, 77), (42, 84), (43, 81), (44, 79), (45, 83), (46, 86), (47, 83)]: m.add(t * b, bell(x + 12, .9, .8, 4.0, .5), 0.12, .2, .45)
    beat(m, bpm, 12, [((snap, .42, .1, .3), '....x.......x...'), ((shake, .24, -.35, .05), 'x-o-x-o-x-o-x-oo'), ((kick, .42, 0, 0), 'x.......x.o.....')]); return m.room(1.1, 6500, 0.75)


def night_oud():
    bpm = 76; b = 60 / bpm; m = Mix(8 * 4 * b); N = [(62, 1), (63, .5), (66, .5), (67, 1), (69, 1), (70, .5), (69, .5), (67, .5), (66, .5), (67, 1), (66, .25), (63, .25), (62, .5), (69, 1.5), (70, .5), (72, .5), (70, .5), (69, 1), (67, .5), (66, .5), (63, .5), (66, .5), (62, 2), (74, 1), (72, .5), (70, .5), (69, 1), (70, .5), (69, .5), (67, .5), (69, .5), (70, .5), (69, .5), (67, .5), (66, .5), (63, 1), (62, .5), (63, .5), (66, .5), (67, .5), (69, .5), (67, .5), (66, .5), (63, .5), (62, 4)]; t = 0
    for x, L in N:
        if L >= 1.5:  # the quick repeated strokes a long note is held with
            k = int(L / 0.125)
            for j in range(k): m.add((t + j * .125) * b, oud(x - 12, .34, .42 + .4 * np.sin(np.pi * (j + 1) / (k + 1))), .5, -.08, .32)
        else: m.add(t * b + rng.uniform(0, .01), oud(x - 12, L * b + .55, .95 if t % 1 == 0 else .78), .6, -.08, .32)
        t += L
    for i, r in enumerate([38, 38, 43, 38, 38, 43, 45, 38]): m.add(i * 4 * b, oud(r, 2.6, .9), .42, .1, .3); m.add((i * 4 + 2) * b, oud(r + 7, 1.6, .55), .3, .1, .3)
    for i, r in enumerate([50, 50, 55, 50, 50, 55, 57, 50]):
        for x in (r, r + 7): m.add(i * 4 * b - .3, stack(x, 4 * b + .8, 900, 4, .004, .7, .7), .085, .2 if x == r else -.3, .5)
    beat(m, bpm, 8, [((doum, .34, 0, .15), 'x.......x.......'), ((tek, .16, .25, .25), '..o...x.....x.o.'), ((riq, .1, -.35, .2), 'o.-.o.-.o.-.o.--')]); return m.room(2.1, 4300, 0.85)


def tabla():
    bpm = 108; m = Mix(12 * 240 / bpm); A = 'X..x..x.X...x..o'; B = 'X.x...x.X...x.x.'; C = 'X.x.X...X...x.oo'
    beat(m, bpm, 12, [((doum, .82, 0, .14), ('X.....o.X.......' * 3 + 'X...X...X..x....') * 3), ((tek, .56, .12, .16), ('..x...x...o.x.o.' * 3 + '..x...x.o.x.xxxx') + ('..x.o.x...o.x.oo' * 3 + '..xo.ox.xoxoxxxx') + ('.ox.o.x.o.o.x.oo' * 3 + 'x.xxx.xxxxxxXxXx')), ((riq, .3, -.3, .1), 'x-o-x-o-x-o-x-oo'), ((clap, .3, .3, .22), '.' * 64 + '....x.......x...' * 8), ((duff, .4, -.12, .2), '.' * 128 + 'x.....x...x.....' * 4)], human=.005); return m.room(0.9, 6000, 0.6)


def khaliji():
    bpm = 100; b = 60 / bpm; m = Mix(12 * 4 * b); s = b / 2
    R = [[57, 57, 60, 62, 64, None, 62, 60], [62, None, 60, 58, 57, None, None, 57], [57, 57, 60, 62, 64, None, 65, 64], [62, 60, 58, 60, 57, None, None, None]]
    for i in range(12):
        for k, x in enumerate(R[i % 4]):
            if x is not None and not (4 <= i < 8 and i % 2): m.add((i * 8 + k) * s, oud(x, s + .35, .95 if k % 2 == 0 else .75), .5, -.2, .2)
        root = [45, 50, 45, 46][i % 4]
        for k in (0, 1.5, 3): m.add((i * 4 + k) * b, sub(root - 12 if root > 45 else root - 12, .55), .5)
        for x in ([57, 64], [58, 62], [57, 64], [58, 65])[i % 4]: m.add(i * 4 * b, stack(x, 4 * b, 1500, 5, .006, .12, .25), .07, .3, .3)
    for i in (4, 6, 8, 9, 10, 11): m.add(i * 4 * b, line([(69, 1), (67, .5), (65, .5), (64, 1), (65, .5), (64, .5)] if i % 2 == 0 else [(62, .5), (64, .5), (65, .5), (64, .5), (62, .5), (60, .5), (58, .5), (57, .5)], b, 'str'), .17, .15, .4); m.add(i * 4 * b, stack(69 if i % 2 == 0 else 62, 1.2 * b, 2600, 7, .008, .06, .2, .05), .1, .35, .4)
    beat(m, bpm, 12, [((doum, .8, 0, .1), 'X..x....X..x....'), ((tek, .46, .15, .15), '......x.......x.' + '..o...x...o...xo'), ((clap, .34, -.25, .2), '.' * 32 + 'x.xx.x.xx.xx.x.x' * 10), ((riq, .24, .35, .1), 'x-o-x-o-x-o-x-o-'), ((duff, .32, -.1, .2), 'x.....x.x.....x.')]); return m.room(1.2, 5200, 0.7)


def happy():
    bpm = 118; b = 60 / bpm; m = Mix(12 * 4 * b); C = [[48, 60, 64, 67], [43, 59, 62, 67], [45, 60, 64, 69], [41, 60, 65, 69]] * 3; Q = [0, .75, 1.5, 2, 2.75, 3.5]
    for i, n in enumerate(C):
        for k in Q: m.add((i * 4 + k) * b, np.sum([np.pad(uke(x + 0, .42, .62), (int(j * .007 * SR), 0))[:int(.42 * SR)] for j, x in enumerate(n[1:] + [n[1] + 12])], 0), .2, .28, .12)
        for k in np.arange(0, 4, .5): m.add((i * 4 + k) * b, sub(n[0] - 12 + (12 if k % 1 else 0), .4 * b, .8), .4)
    A = [(0, 79), (.5, 76), (1, 79), (1.5, 84), (2.5, 83), (3, 79), (4, 78 - 1), (4.5, 74), (5, 79), (5.5, 83), (6.5, 81), (7, 79), (8, 81), (8.5, 76), (9, 81), (9.5, 84), (10.5, 83), (11, 81), (12, 81), (12.5, 77), (13, 81), (13.5, 84), (14.5, 86), (15, 84)]
    for r in range(3):
        for t, x in A: m.add((r * 16 + t) * b, marimba(x, .6, .95), .36, -.15, .22); r and m.add((r * 16 + t) * b, bell(x + 12, .5, .5, 4, .4), .1, .3, .3)
    beat(m, bpm, 12, [((kick, .72, 0, 0), 'x...x...x...x...'), ((clap, .44, .05, .2), '....x.......x...'), ((hat, .22, .3, 0), '..x...x...x...x.'), ((shake, .2, -.35, 0), 'o-x-o-x-o-x-o-x-'), ((snap, .25, -.2, .3), '.' * 64 + '....x.......x..x' * 8)]); return m.room(.9, 7000, .6)


def streets():
    bpm = 100; b = 60 / bpm; m = Mix(12 * 4 * b); p = Mix(m.secs); C = [[45, 57, 60, 64], [41, 57, 60, 65], [48, 55, 60, 64], [43, 55, 59, 62]] * 3
    for i, n in enumerate(C):
        for x in n[1:]: p.add(i * 4 * b, stack(x, 4 * b + .3, 1700, 6, .007, .05, .3), .15, (x - 60) * .06, .35)
        for k in range(16): m.add((i * 4 + k / 4) * b, stack(n[0] - 12 + (12 if k % 4 == 2 else 0), b / 4, 520, 2, .003, .003, .05), .42)
        for k, j in enumerate([1, 2, 3, 2, 1, 2, 3, 2] * 2): p.add((i * 4 + k / 4) * b, square(n[j] + 12 + (12 if k % 8 > 3 else 0), b / 4 * .85, .5, .25), .1, .5 if k % 2 else -.5, .4)
    for r, L in ((4, [(76, 1.5), (74, .5), (72, 1), (71, 1), (72, 3), (None, 1), (67, 1), (72, 1), (74, 1), (76, 1), (74, 3), (None, 1)]), (8, [(76, 1.5), (79, .5), (81, 2), (79, 1), (77, 1), (76, 2), (72, 1.5), (74, .5), (76, 1), (79, 1), (74, 4)])): m.add(r * 4 * b, line(L, b, 'saw', .03), .26, 0, .45)
    ks = [i * 2 * b for i in range(24)]; p.duck(ks, .5, .22); p.into(m)
    beat(m, bpm, 12, [((kick, .8, 0, 0), 'x.......x.......'), ((snare, .62, 0, .7), '....X.......X...'), ((hat, .2, .25, 0), 'x.o.x.o.x.o.x.o.')]); return m.room(1.5, 5600, .75)


def drift():
    bpm = 132; b = 60 / bpm; m = Mix(16 * 4 * b); s = b / 4; A = [(0, 65), (3, 65), (6, 68), (8, 65), (11, 63), (14, 60), (16, 65), (19, 65), (22, 70), (24, 68), (27, 65), (30, 63)]; B = [(0, 65), (3, 72), (6, 70), (8, 68), (11, 65), (14, 63), (16, 61), (19, 61), (22, 65), (24, 63), (27, 60), (30, 63)]
    for i in range(8):
        for t, x in (A, A, B, A)[i % 4]: m.add((i * 32 + t) * s, cow(x + 12), .62, .08, .22); i >= 4 and m.add((i * 32 + t) * s, cow(x + 24, .6), .3, -.3, .3)
        for t, x, L in ((0, 29, 5), (6, 29, 2), (8, 32, 6), (16, 29, 5), (22, 34, 2), (24, 27, 7)) if i % 4 != 2 else ((0, 29, 5), (6, 29, 2), (8, 32, 6), (16, 25, 7), (24, 24, 7)): m.add((i * 32 + t) * s, deep(x + 3, L * s * 1.25, 1, 5.5), .62)
    beat(m, bpm, 16, [((kick, .8, 0, 0), 'X..x....x.X.....'), ((clap, .5, 0, .16), '....x.......x...'), ((snare, .3, 0, .1), '....x.......x...'), ((hat, .3, .2, 0), 'x.x.x.x.x.x.xxxx'), ((hat, .14, -.35, .1), '..o...o...o...o.')]); m.room(.8, 5000, .5); m.dry = np.tanh(m.dry * 1.5) * .8; return m


def heavy():
    bpm = 142; b = 60 / bpm; m = Mix(16 * 4 * b); s = b / 4
    M = [(0, 74), (4, 77), (8, 81), (12, 77), (16, 74), (20, 77), (24, 82), (28, 81), (32, 72), (36, 77), (40, 81), (44, 77), (48, 73), (52, 76), (56, 81), (60, 79)]
    for i in range(4):
        for t, x in M: m.add((i * 64 + t) * s, bell(x, 1.5, .85, 1.41 if t % 8 else 3.5, .9), .22, .25 if t % 8 else -.25, .55); m.add((i * 64 + t + 3) * s, bell(x + 12, .7, .4, 3.5, .5), .08, -.4, .6)
        for t, x, L, to in ((0, 38, 10, None), (11, 38, 4, None), (16, 38, 8, 41), (32, 36, 10, None), (43, 36, 4, None), (48, 33, 9, 38), (58, 37, 5, None)): m.add((i * 64 + t) * s, deep(x, L * s * 1.2, 1, 2.6, to), .74)
        for x, t in ((50, 0), (48, 32)): m.add((i * 64 + t) * s, stack(x + 12, 32 * s, 700, 5, .01, .4, .4), .08, .3, .4)
    beat(m, bpm, 16, [((kick, .7, 0, 0), 'x.....x...x..... x..x......x.....'), ((snare, .5, 0, .2), '........x.......'), ((clap, .42, 0, .25), '........x.......'), ((hat, .3, .18, 0), 'x.x.x.x.x.x.x.x. x.x.x.xxx.x.x.x.')], human=.001)
    for i in range(1, 16, 2):
        for k in range(6): m.add((i * 16 + 12 + k * 2 / 3) * s, hat(.4 + k * .1, 90), .3, .18)
    return m.room(1.7, 4800, .7)


def quiet_piano():
    bpm = 66; b = 60 / bpm; m = Mix(8 * 4 * b); C = [[45, 52, 57, 60, 64], [41, 48, 53, 57, 60], [48, 55, 60, 64, 67], [43, 50, 55, 59, 62]] * 2
    for i, n in enumerate(C):
        for k, j in enumerate([0, 1, 2, 3, 4, 3, 2, 1]): m.add((i * 4 + k / 2) * b + rng.uniform(0, .014), piano(n[j], 2.4, .5 if k else .66), .4, -.25 + j * .1, .4)
    for t, x, L, v in [(0, 76, 3, .85), (3, 74, 1, .7), (4, 72, 3, .8), (7, 69, 1, .66), (8, 67, 2, .78), (10, 72, 2, .8), (12, 71, 3.5, .8), (15.5, 69, .5, .6), (16, 76, 2, .88), (18, 81, 2, .92), (20, 79, 1, .8), (21, 77, 1, .75), (22, 72, 2, .78), (24, 76, 2, .85), (26, 74, 1, .72), (27, 72, 1, .7), (28, 74, 4, .8)]: m.add(t * b + rng.uniform(0, .012), piano(x, L * b + 1.4, v), .52, .15, .5)
    for i, n in enumerate(C):
        for x in n[2:]: m.add(i * 4 * b - .4, stack(x, 4 * b + 1, 900, 5, .005, 1.2, 1.1), .035, .1, .6)
    return m.room(2.8, 4200, .95)


def longing():
    bpm = 72; b = 60 / bpm; m = Mix(8 * 4 * b); L = [(74, 1.5), (75, .5), (74, .5), (72, .5), (70, 1), (69, 2), (70, .5), (72, .5), (70, 1), (69, .5), (67, .5), (65, 1), (67, .5), (69, .5), (70, 1), (69, 3), (None, 1), (77, 1.5), (75, .5), (74, 1), (72, .5), (74, .5), (72, 1), (70, .5), (69, .5), (70, 2), (69, .5), (70, .5), (69, .5), (67, .5), (65, .5), (67, .5), (63, 1), (62, 3), (None, 1)]
    m.add(0, line(L, b, 'ney', .05), .42, 0, .6); C = [[50, 57, 62, 65], [46, 53, 58, 62], [48, 55, 60, 64 - 1], [50, 57, 62, 65], [53, 57, 60, 65], [46, 53, 58, 62], [43, 55, 58, 62], [50, 57, 62, 65]]
    for i, n in enumerate(C):
        for k, x in enumerate(n): m.add(i * 4 * b - .35, stack(x, 4 * b + .9, 1500, 7, .006, .7, .8, .04), .085, -.45 + .3 * k, .45)
        for k in range(16): m.add((i * 4 + k / 4) * b, qanun(n[1 + (k * 2 + k // 3) % 3] + 12, .9, .3 + .25 * (k % 4 == 0)), .15, .4, .45)
        m.add(i * 4 * b, sub(n[0] - 12, 3.4 * b, .8), .3)
    beat(m, bpm, 8, [((doum, .26, 0, .3), 'x.........x.....'), ((riq, .09, -.3, .3), '..o...o...o...o.')]); return m.room(2.4, 4600, .85)


def epic():
    bpm = 88; b = 60 / bpm; m = Mix(10 * 4 * b); C = [[38, 62, 65, 69], [34, 62, 65, 70], [41, 60, 65, 69], [36, 60, 64, 67], [38, 62, 65, 69], [34, 62, 65, 70], [31, 62, 67, 70], [33, 61, 64, 69], [38, 62, 65, 69], [33, 61, 64, 69]]
    for i, n in enumerate(C):
        g = min(1, .5 + i * .06)
        for k in range(16): m.add((i * 4 + k / 4) * b, stack([n[1], n[1], n[2], n[1], n[3], n[1], n[2], n[1]][k % 8] - 12, .3, 2600, 5, .006, .008, .16), .17 * g * (1.35 if k % 4 == 0 else .9), -.35, .3)
        for x in n[1:]: m.add(i * 4 * b, stack(x, 4 * b + .2, 1300 + i * 170, 6, .005, .35, .35, .03), .115 * g, (x - 65) * .07, .45)
        for x in (n[0], n[0] + 12): m.add(i * 4 * b, stack(x, 4 * b, 700, 4, .004, .08, .3), .24 * g, 0, .25)
        if i >= 4: m.add(i * 4 * b, line([(n[3] + 5 if i % 2 else n[3], 2), (n[2] + 12 if i % 2 else n[3] - 2, 1), (n[1] + 12, 1)], b, 'str'), .17, .2, .5)
    beat(m, bpm, 10, [((taiko, .62, -.1, .4), 'X.....x.X.....xx X...x...X..x..x.'), ((taiko, .3, .35, .4), '..o...o...o...o.'), ((hat, .1, .3, .2), '.' * 64 + 'x.x.x.x.x.x.x.x.' * 6)]); [m.add(i * 4 * b, crash(.9), .28, .1, .4) for i in (0, 4, 8)]; return m.room(2.3, 5200, .8)


def summer():
    bpm = 104; b = 60 / bpm; m = Mix(12 * 4 * b); p = Mix(m.secs); C = [[42, 57, 61, 66], [38, 57, 62, 66], [45, 57, 61, 64], [40, 56, 59, 64]] * 3
    for i, n in enumerate(C):
        for k in (.5, 1.25, 2, 2.75, 3.5):
            for j, x in enumerate(n[1:]): p.add((i * 4 + k) * b, both(marimba(x + 12, .5, .7), .5 * square(x + 12, .16, .5, .3)), .16, (j - 1) * .35, .35)
        for x in n[1:]: p.add(i * 4 * b, stack(x, 4 * b + .2, 1200, 6, .008, .1, .3), .12, (x - 60) * .06, .3)
        for k, L in ((0, .7), (.75, .6), (1.5, 1.2), (3, .8)): p.add((i * 4 + k) * b, sub(n[0] - (12 if n[0] > 43 else 0), L * b, .95), .46)
    for r in (1, 2):
        for t, x in [(0, 78), (.75, 76), (1.5, 73), (2.5, 76), (3.25, 78), (4, 81), (4.75, 78), (5.5, 76), (6.5, 73), (8, 76), (8.75, 73), (9.5, 71), (10.5, 73), (11.25, 76), (12, 71), (12.75, 73), (13.5, 76), (14.5, 80), (15.25, 78)]: m.add((r * 16 + t) * b, both(bell(x, .7, .8, 2, .8), marimba(x + 12, .5, .5)), .26, .1, .45)
    p.duck(np.arange(0, 48) * b, .7, .3); p.into(m); beat(m, bpm, 12, [((kick, .78, 0, 0), 'x...x...x...x...'), ((clap, .36, 0, .25), '....x.......x...'), ((hat, .22, .25, 0), '..x...x...x...x.'), ((shake, .22, -.3, 0), 'o-x-o-x-o-x-o-xo'), ((rim, .13, .4, .3), '...x..x....x..x.')]); return m.room(1.4, 6500, .7)


def dawn():
    m = Mix(30)
    for i, n in enumerate([[50, 57, 61, 66, 69], [43, 55, 59, 62, 69], [47, 57, 62, 66, 69], [45, 57, 61, 64, 71]]):
        for k, x in enumerate(n): m.add(i * 7.5 - 1.6, stack(x, 10.4, 1000 if k else 420, 6, .005, 3.2, 3.6), .15 if k else .24, -.5 + .25 * k, .55)
    P = [74, 78, 81, 83, 86, 90]; t = .6
    while t < 29: x = P[int(rng.integers(0, 6))]; m.add(t, bell(x, 3.2, rng.uniform(.35, .8), 3.0, .35), .13, rng.uniform(-.6, .6), .9); t += rng.choice([.94, 1.41, 1.88, 2.35])
    air = band(rng.standard_normal(m.n), 500, 3500) * (.5 + .5 * np.sin(2 * np.pi * np.arange(m.n) / m.n * 2)) * .006; m.add(0, air, 1, 0, .4); return m.room(4.2, 4200, 1.0)


def game():
    bpm = 150; b = 60 / bpm; m = Mix(16 * 4 * b); s = b / 2; A = [76, 71, 72, 74, 72, 71, 69, 69, 72, 76, 74, 72, 71, None, 72, 74, 76, None, 72, None, 69, None, 69, None, None, 74, None, 77, 81, None, 79, 77]; B = [76, None, 72, None, 74, None, 71, None, 72, None, 69, None, 68, None, 71, None, 76, 79, 84, 79, 83, 79, 76, 74, 72, 74, 76, 77, 79, 77, 76, 74]
    A = [x if x is None else x + d for x, d in zip([72, 76, 79, 84, 79, 76, 72, 76, 74, 77, 81, 86, 81, 77, 74, 77, 71, 74, 79, 83, 79, 74, 71, 74, 72, None, 79, None, 84, None, None, None], [0] * 32)]
    for r in range(4):
        for k, x in enumerate(A if r % 2 == 0 else B):
            if x is not None: m.add((r * 32 + k) * s, square(x, s * .86, .8, .25 if r % 2 == 0 else .5, .0), .3, .12, .08); r > 1 and m.add((r * 32 + k) * s + s * .75, square(x + 12, s * .4, .35, .125), .13, -.35)
        for k in range(32): root = [48, 50, 43, 48][k // 8] if r % 2 == 0 else [45, 41, 43, 48][k // 8]; m.add((r * 32 + k) * s, tri(root + (12 if k % 2 else 0), s * .85), .46)
    lo = lambda v=1.0: np.repeat(rng.choice([-1, 1], int(.06 * SR / 6)), 6)[:int(.055 * SR)] * np.linspace(1, 0, int(.055 * SR)) * .3 * v; hi = lambda v=1.0: rng.choice([-1, 1], int(.02 * SR)) * np.linspace(1, 0, int(.02 * SR)) * .16 * v
    beat(m, bpm, 16, [((kick, .55, 0, 0), 'x.......x.......'), ((lo, .8, 0, 0), '....x.......x...'), ((hi, .8, .2, 0), 'x.x.x.x.x.x.x.xx')], human=0); return m


def suspense():
    m = Mix(24)
    for t in np.arange(0, 24, .5): m.add(t, rim(.9 if t % 1 == 0 else .55), .42, .35 if t % 1 == 0 else -.35, .5)
    for i, x in enumerate([38, 38, 37, 36]): m.add(i * 6 - .8, stack(x, 7.6, 420, 5, .008, .9, .9), .5, 0, .3); m.add(i * 6 - .8, stack(x + 7 - (i == 2), 7.6, 700, 5, .012, 1.8, 1.2), .16, .3, .4)
    for i, x in enumerate([74, 75, 73, 75, 74, 77, 76, 75]): m.add(i * 3, stack(x, 3.4, 3200, 6, .012, 1.1, .7, .09), .05 + i * .007, -.4 + .1 * i, .7)
    for t in np.arange(0, 24, 1.5): m.add(t, kick(.8, 42, 40, 9), .5); m.add(t + .3, kick(.55, 40, 34, 10), .5)
    for t in (5.9, 11.9, 17.9, 23.7): m.add(t, taiko(1), .6, 0, .7)
    return m.room(2.6, 3800, .9)


def duffs():
    bpm = 92; m = Mix(10 * 240 / bpm)
    beat(m, bpm, 10, [((duff, .85, -.12, .3), 'X.....x...x..... X.....x...x...x.'), ((duff, .5, .3, .3), '..o.o.....o.o.o.'), ((tek, .3, .2, .3), '....x.......x..o'), ((clap, .36, -.3, .35), '.' * 32 + '....x..x....x...' * 8), ((riq, .26, .15, .2), 'x.o.x.o.x.o.x.oo')], human=.008); return m.room(1.6, 5200, .75)


# short ones
def applause():
    m = Mix(6); n = 46
    for p in range(n):
        t = rng.uniform(0, .5); per = rng.uniform(.19, .29); f = rng.uniform(800, 2100); pan = rng.uniform(-.9, .9); g = rng.uniform(.4, 1); end = rng.uniform(4.2, 5.9)
        while t < end: k = T(.05); m.add(t, band(noise(.05), f * .7, f * 1.9) * np.exp(-k * rng.uniform(70, 130)), .3 * g * min(1, .35 + t) * min(1, (6 - t) / 1.5), pan, .25); t += per * rng.uniform(.9, 1.1)
    return m.room(.7, 6500, .7)


def drumroll():
    m = Mix(5); t = 0
    while t < 2.6: m.add(t, snare(1, 26, 200), .16 + .3 * (t / 2.6) ** 1.6, .1 * np.sin(t * 40), .15); t += rng.uniform(.036, .044)
    m.add(2.68, crash(1.1, 2.2), .8, 0, .3); m.add(2.68, kick(1.1), .9); m.add(2.68, snare(1.1), .6, 0, .3); return m.room(1.2, 7000, .5)


def oh_no():
    m = Mix(4.6); w = lambda x, L, v: stack(x, L, 1500, 3, .003, .03, .08, .05 if L > 1 else 0) * (1 + .45 * np.sin(2 * np.pi * (3.2 if L < 1 else 5.2) * T(L) - 1.2)) * v
    for t, x, L in ((0, 58, .46), (.5, 57, .46), (1.0, 56, .46), (1.5, 55, 2.1)): m.add(t, w(x, L, 1), .5, 0, .25); m.add(t, w(x - 12, L, 1), .4, 0, .2)
    return m.room(1.1, 4800, .6)


def won():
    m = Mix(3.6)
    for i, x in enumerate([72, 76, 79, 84, 88]): m.add(i * .09, both(bell(x, 1.6, .9, 4, .7), .4 * square(x, .12, .6, .25)), .36, -.3 + .15 * i, .4)
    for x in (72, 76, 79, 84): m.add(.55, stack(x, 1.9, 3200, 5, .006, .02, 1.2), .16, (x - 78) * .06, .4)
    m.add(.55, crash(.8, 2), .3, 0, .3)
    for i in range(14): m.add(.6 + i * .075, bell(96 + [0, 4, 7, 12][int(rng.integers(0, 4))], .5, .4, 3.5, .3), .1, rng.uniform(-.8, .8), .6)
    return m.room(1.4, 8000, .6)


def pulse():
    m = Mix(8)
    for t in np.arange(0, 8, 1): m.add(t, kick(1, 44, 38, 11), .95, 0, .08); m.add(t + .29, kick(.72, 41, 30, 13), .85, 0, .08)
    return m.room(.6, 900, .4)


# out of doors, without music
def rain():
    m = Mix(24); n = m.n
    for c, s in ((0, -.8), (1, .8)): x = rng.standard_normal(n); m.add(0, band(x, 900, 9000) * .06 + band(x, 200, 900) * .05 + band(rng.standard_normal(n), hi=160) * .16, 1, s)
    for _ in range(1500): t = rng.uniform(0, 24); k = T(.03); m.add(t, np.sin(2 * np.pi * rng.uniform(1500, 5200) * k * (1 + k * 6)) * np.exp(-k * rng.uniform(150, 420)), rng.exponential(.07), rng.uniform(-.9, .9), .1)
    k = T(6); th = band(noise(6), hi=140) * np.minimum(1, k / .5) * np.exp(-k * .75) * (1 + .6 * np.sin(2 * np.pi * 1.7 * k) * np.sin(2 * np.pi * .9 * k)); m.add(11, th, .9, .2, .5); return m.room(1.5, 3000, .5)


def sea():
    m = Mix(28); n = m.n; t = np.arange(n) / SR
    for c, s in ((0, -.75), (1, .75)):
        for off, g in ((0, 1.0), (3.4, .6)):
            ph = ((t - off - c * .35) % 7) / 7; e = np.where(ph < .36, (ph / .36) ** 2.2, np.exp(-(ph - .36) * 5.2)); w = rng.standard_normal(n); m.add(0, (band(w, 350, 2600) * e + band(w, 2600, 9000) * e ** 2.4 * .75 + band(w, hi=350) * (.35 + .65 * e) * .9) * g, .2, s)
    return m


def fire():
    m = Mix(24); n = m.n; t = np.arange(n) / SR; m.add(0, band(rng.standard_normal(n), 60, 420) * (.8 + .2 * np.sin(2 * np.pi * t * 7 / 24)) * .16, 1); m.add(0, band(rng.standard_normal(n), 1200, 5000) * .012, 1, .3)
    for _ in range(620): k = T(.022); f = rng.uniform(900, 4200); m.add(rng.uniform(0, 24), band(noise(.022), f * .6, f * 1.8) * np.exp(-k * rng.uniform(180, 520)), min(1.2, rng.exponential(.16)), rng.uniform(-.7, .7), .12)
    for _ in range(26): k = T(.07); m.add(rng.uniform(0, 24), (band(noise(.07), 300, 2600) * np.exp(-k * 80)) , rng.uniform(.5, 1.1), rng.uniform(-.5, .5), .2)
    return m.room(.5, 4500, .5)


def wind():
    m = Mix(26); n = m.n; t = np.arange(n) / n * 2 * np.pi
    for c, s in ((0, -.7), (1, .7)):
        for f, g, a, b_ in ((180, 1.0, 2, .3), (330, .8, 3, 1.4), (560, .5, 5, 2.2), (900, .22, 4, .9), (1500, .07, 7, 2.9)): e = .5 + .5 * np.sin(a * t + b_ * 2 + c * .9) * np.sin((a + 1) * t / 1 + b_); m.add(0, band(rng.standard_normal(n), f * .8, f * 1.25, 1) * np.clip(e, .08, 1) ** 1.6 * g, .5, s)
    return m


def birds():
    m = Mix(26); n = m.n; m.add(0, band(rng.standard_normal(n), 600, 5000) * .006, 1); m.add(0, band(rng.standard_normal(n), 150, 600) * .01, 1)
    def chirp(f0, f1, L, wob=0): k = T(L); f = f0 + (f1 - f0) * k / L + wob * np.sin(2 * np.pi * 38 * k); return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.sin(np.pi * k / L) ** .7
    for bird in range(7):
        pan, g, base, t = rng.uniform(-.9, .9), rng.uniform(.12, .42), rng.uniform(2300, 4600), rng.uniform(0, 3)
        while t < 26:
            kind = bird % 3
            for i in range(int(rng.integers(3, 8))):
                if kind == 0: m.add(t, chirp(base * 1.35, base, .075), g, pan, .5); t += .115
                elif kind == 1: m.add(t, chirp(base, base * 1.2 if i % 2 else base * .86, .15, 160), g * .9, pan, .5); t += .2
                else: m.add(t, chirp(base * 1.1, base * 1.5, .045), g, pan, .5); m.add(t + .05, chirp(base * 1.5, base * .95, .06), g, pan, .5); t += .15
            t += rng.uniform(1.4, 4.6)
    return m.room(1.6, 6000, .6)


PIECES = [  # name, title, kind, how loud (LUFS)
    ('lofi', lofi, 'رايق', 'chill', -15), ('khaliji', khaliji, 'ليلة خليجية', 'arabic', -14), ('drift', drift, 'درفت', 'hype', -13), ('morning', morning, 'قهوة الصباح', 'happy', -15), ('night_oud', night_oud, 'عود الليل', 'arabic', -15), ('summer', summer, 'صيف', 'happy', -14),
    ('duffs', duffs, 'دفوف', 'beat', -14), ('heavy', heavy, 'ثقيل', 'hype', -13.5), ('quiet_piano', quiet_piano, 'بيانو هادي', 'soft', -16), ('fire', fire, 'نار الكشتة', 'nature', -20), ('streets', streets, 'شوارع الليل', 'hype', -14), ('happy', happy, 'فرحة', 'happy', -14),
    ('longing', longing, 'حنين', 'soft', -15.5), ('tabla', tabla, 'طبلة', 'beat', -14), ('epic', epic, 'ملحمة', 'cinema', -14), ('rain', rain, 'مطر', 'nature', -20), ('dawn', dawn, 'فجر', 'chill', -17), ('sea', sea, 'بحر', 'nature', -20), ('game', game, 'لعبة', 'happy', -15), ('suspense', suspense, 'تشويق', 'cinema', -16),
    ('birds', birds, 'عصافير الصباح', 'nature', -21), ('wind', wind, 'هواء البر', 'nature', -21), ('applause', applause, 'تصفيق', 'fx', -17), ('drumroll', drumroll, 'قبل المفاجأة', 'fx', -14), ('oh_no', oh_no, 'يا خسارة', 'fx', -15), ('won', won, 'فزت', 'fx', -15), ('pulse', pulse, 'نبض', 'fx', -17)]


def loud(x):  # as the ear hears it (ITU-R BS.1770, without its gates)
    a = lfilter([1.53512485958697, -2.69169618940638, 1.19839281085285], [1, -1.69065929318241, 0.73248077421585], x); a = lfilter([1, -2, 1], [1, -1.99004745483398, 0.99007225036621], a); p = (a ** 2).mean(1).sum(); return -0.691 + 10 * np.log10(p + 1e-12)


def finish(m, want):
    x = m.dry - m.dry.mean(1, keepdims=True); x = np.stack([band(c, 28) for c in x])
    for _ in range(4): x = x * 10 ** ((want - loud(x)) / 20); p = np.abs(x); x = np.where(p > .7, np.sign(x) * (.7 + .27 * np.tanh((p - .7) / .27)), x)  # peaks are rounded off, not cut
    return x


if __name__ == '__main__':
    only = sys.argv[1:]; book = os.path.join(HERE, 'list.json'); old = {r['key']: r for r in json.load(open(book, encoding='utf8'))} if os.path.exists(book) else {}; out = []
    for key, fn, title, cat, want in PIECES:
        if only and key not in only: out.append(old[key]); continue
        rng = np.random.default_rng(sum(key.encode())); x = finish(fn(), want); secs = x.shape[1] / SR; w = '/tmp/blink-' + key + '.wav'
        import wave as W
        with W.open(w, 'wb') as f: f.setnchannels(2); f.setsampwidth(2); f.setframerate(SR); f.writeframes((np.clip(x.T, -1, 1) * 32700).astype('<i2').tobytes())
        rate = '64k' if cat == 'nature' else '96k'; subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', w, '-map_metadata', '-1', '-c:a', 'libmp3lame', '-b:a', rate, '-joint_stereo', '1', '-id3v2_version', '0', '-write_xing', '1', os.path.join(HERE, key + '.mp3')], check=True); os.remove(w)
        h = np.array([np.sqrt((c ** 2).mean()) for c in np.array_split(np.abs(x).max(0), 100)]); h = np.clip(np.round(h / h.max() * 99), 4, 99).astype(int).tolist()
        out.append({'key': key, 'title': title, 'cat': cat, 'secs': round(secs, 2), 'wave': h}); print(f'{key:12s} {secs:5.1f}s {loud(x):6.1f} LUFS peak {np.abs(x).max():.2f} {os.path.getsize(os.path.join(HERE, key + ".mp3")) // 1024} KB', flush=True)
    json.dump(out, open(book, 'w', encoding='utf8'), ensure_ascii=False, separators=(',', ':'))
