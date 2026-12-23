#!/usr/bin/env python3
# The ringtones for calls that come while the app is closed: the same five as inside the app (web/src/app/state.js, RING), as small sound files.
# Each lasts as long as the server waits before it rings again (server/routes/chats.js).   python3 ios/sounds.py
import math, os, struct
RATE, SECS, EVERY = 16000, 8.4, 2.4
RING = {'classic': ([(784, 0), (988, .18), (784, .36), (988, .54)], 'sine'), 'bells': ([(1046, 0), (1318, .22), (1568, .44), (1318, .66)], 'bell'),
        'oud': ([(294, 0), (311, .16), (370, .32), (392, .48), (370, .64), (311, .8)], 'string'), 'pulse': ([(440, 0), (440, .2), (440, .4), (660, .62)], 'soft'),
        'desert': ([(330, 0), (440, .24), (495, .48), (392, .74)], 'string')}
MIX = {'sine': [(1, 1), (2, .12)], 'bell': [(1, 1), (2.76, .35), (5.4, .14)], 'string': [(1, 1), (2, .5), (3, .28), (4, .12)], 'soft': [(1, 1), (3, .11), (5, .04)]}

def law(x):  # mu-law, 8 bits a sample
    s = max(-32635, min(32635, int(x * 32767))); sign = 0x80 if s < 0 else 0; s = abs(s) + 132; e = 7; m = 0x4000
    while e and not s & m: e -= 1; m >>= 1
    return ~(sign | e << 4 | s >> e + 3 & 0x0F) & 0xFF

for name, (notes, kind) in RING.items():
    n = int(RATE * SECS); out = [0.0] * n
    for k in range(int(SECS / EVERY) + 1):
        for f, at in notes:
            a = int((k * EVERY + at) * RATE); L = int(RATE * (.55 if kind in ('bell', 'string') else .34))
            for i in range(min(L, n - a)):
                t = i / RATE; env = min(1, t / .008) * math.exp(-t * (5.2 if kind in ('bell', 'string') else 7)); out[a + i] += env * sum(v * math.sin(2 * math.pi * f * h * t) for h, v in MIX[kind])
    top = max(map(abs, out)); d = bytes(law(x / top * .82) for x in out)
    with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'App', 'Sounds', f'ring-{name}.wav'), 'wb') as w:
        w.write(b'RIFF' + struct.pack('<I', 50 + len(d)) + b'WAVEfmt ' + struct.pack('<IHHIIHHH', 18, 7, 1, RATE, RATE, 1, 8, 0) + b'fact' + struct.pack('<II', 4, len(d)) + b'data' + struct.pack('<I', len(d)) + d)
