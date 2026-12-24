# Draws the beards and moustaches of the face filters, hair by hair, on the map of Google's canonical face model (Apache 2.0), and writes that map as mesh.json.
# python3 tools/face/hair.py canonical_face_model.obj OUTDIR. The map lies in the middle of the picture (0.8 of it); the rim around it is hair that hangs over the jaw.
import json, sys
import cv2, numpy as np
from PIL import Image
OBJ, OUT = sys.argv[1], sys.argv[2]; N = 2048; rng = np.random.default_rng(7)
V, T, F, FT = [], [], [], []
for l in open(OBJ):
    p = l.split()
    if not p: continue
    if p[0] == 'v': V.append([float(c) for c in p[1:4]])
    elif p[0] == 'vt': T.append([float(c) for c in p[1:3]])
    elif p[0] == 'f': q = [c.split('/') for c in p[1:4]]; F.append([int(c[0]) - 1 for c in q]); FT.append([int(c[1]) - 1 for c in q])
V, T, F, FT = np.array(V), np.array(T), np.array(F), np.array(FT); UV = np.zeros((468, 2)); UV[F.ravel()] = T[FT.ravel()]; UV[:, 1] = 1 - UV[:, 1]; A = 0.5 + 0.8 * (UV - 0.5)
JAW = [127, 234, 93, 132, 58, 172, 136, 150, 149, 176, 148, 152, 377, 400, 378, 379, 365, 397, 288, 361, 323, 454, 356]; C = np.array([0.5, 0.5]); RIM = 1.24
OUTW = np.stack([V[JAW][:, 0], V[JAW][:, 1] + 1.0, np.zeros(len(JAW))], 1); OUTW /= np.linalg.norm(OUTW, axis=1)[:, None]; OUTW[:, 2] = -0.28 + 0.2 * np.clip(-OUTW[:, 1], 0, 1) # which way hair grows out over the jaw
json.dump({'uv': [round(float(c), 5) for c in A.ravel()], 'pos': [round(float(c), 3) for c in V.ravel()], 'tri': F.ravel().tolist(), 'jaw': JAW, 'out': [round(float(c), 3) for c in OUTW.ravel()], 'rim': RIM}, open(f'{OUT}/mesh.json', 'w'), separators=(',', ':'))
LIPS = [61, 185, 40, 39, 37, 0, 267, 269, 270, 409, 291, 375, 321, 405, 314, 17, 84, 181, 91, 146]
def soft(v, a, b): t = np.clip((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
line = lambda x, pts: np.interp(x, [p[0] for p in pts], [p[1] for p in pts])
CHEEK = [(2.4, -3.0), (3.0, -3.35), (3.8, -3.25), (4.6, -2.75), (5.4, -1.9), (6.2, -0.8), (6.9, 0.5), (7.3, 1.5), (7.8, 2.4)]
MO_TOP = [(0, -2.62), (0.5, -2.42), (1.2, -2.4), (1.9, -2.7), (2.5, -3.2), (3.0, -4.0), (3.3, -5.0)]; MO_LOW = [(0, -3.42), (0.5, -3.25), (1.2, -3.5), (1.9, -3.95), (2.4, -4.4), (2.7, -5.2)]
def beard(x, y, low=0.0): # the whole beard: under the cheek line, thinner beside the soul patch
    a = np.abs(x); d = soft(line(a, CHEEK) - low - y, -0.15, 0.75) * soft(a, 2.2, 2.75); u = soft(-5.35 - y, 0, 0.35) * soft(2.9 - a, 0, 0.5); side = soft(a, 0.45, 0.85) * soft(2.35 - a, 0, 0.4) * soft(y, -6.75, -6.2); return np.clip(np.maximum(d, u * (1 - 0.82 * side)), 0, 1)
def tash(x, y, wide=0.0): a = np.abs(x) / (1 + wide); return soft(line(a, MO_TOP) - y, 0, 0.28) * soft(y - line(a, MO_LOW) + 0.1, 0, 0.16) * soft(3.1 - a, 0, 0.5) * (0.72 + 0.28 * soft(a, 0.05, 0.3))
def goat(x, y): a = np.abs(x); ring = soft(3.75 - a, 0, 0.8) * soft(a, 2.3, 2.75) * soft(-3.6 - y, 0, 0.6); chin = soft(-5.35 - y, 0, 0.35) * soft(3.5 - a, 0, 0.9); side = soft(a, 0.45, 0.85) * soft(2.35 - a, 0, 0.4) * soft(y, -6.75, -6.2); return np.clip(np.maximum(ring, chin * (1 - 0.82 * side)), 0, 1)
def chinstrap(x, y): return beard(x, y, 1.3)
P0, P1, P2 = V[F[:, 0]], V[F[:, 1]], V[F[:, 2]]; E1, E2 = P1 - P0, P2 - P0; NO = np.cross(E1, E2); AR = np.linalg.norm(NO, axis=1) / 2; NO /= np.linalg.norm(NO, axis=1)[:, None]; NO[NO[:, 2] < 0] *= -1
def roots(n, dens, up=2.7): # places on the skin, as many as the density asks for
    w = AR * (np.minimum(np.minimum(P0[:, 1], P1[:, 1]), P2[:, 1]) < up); t = rng.choice(len(F), n * 3, p=w / w.sum()); r = rng.random((n * 3, 2)); m = r.sum(1) > 1; r[m] = 1 - r[m]; p = P0[t] + E1[t] * r[:, :1] + E2[t] * r[:, 1:]; k = rng.random(n * 3) < dens(p[:, 0], p[:, 1]); return t[k][:n], r[k][:n], p[k][:n]
def to_map(t, r): a = A[F[t]]; return a[:, 0] + (a[:, 1] - a[:, 0]) * r[:, :1] + (a[:, 2] - a[:, 0]) * r[:, 1:]
def step(t, d): # a direction in space as a direction on the map
    d = d - (d * NO[t]).sum(1)[:, None] * NO[t]; e1, e2 = E1[t], E2[t]; g11, g12, g22 = (e1 * e1).sum(1), (e1 * e2).sum(1), (e2 * e2).sum(1); b1, b2 = (d * e1).sum(1), (d * e2).sum(1); q = g11 * g22 - g12 ** 2; a = (g22 * b1 - g12 * b2) / q; b = (g11 * b2 - g12 * b1) / q; m = A[F[t]]; return (m[:, 1] - m[:, 0]) * a[:, None] + (m[:, 2] - m[:, 0]) * b[:, None]
class Paint:
    def __init__(s): s.c = np.zeros((N, N, 3), np.float32); s.a = np.zeros((N, N), np.float32)
    def over(s, m, col): s.c = s.c * (1 - m[..., None]) + np.float32(col) * m[..., None]; s.a = s.a * (1 - m) + m
    def hairs(s, base, d, col, spread, alpha, thick, groups=26, curl=0.25): # curved strokes, a group at a time in its own shade
        n = len(base); L = np.linalg.norm(d, axis=1, keepdims=True) + 1e-9; per = np.stack([-d[:, 1], d[:, 0]], 1); bend = rng.normal(0, curl, (n, 1)); ts = np.linspace(0, 1, 7)[:, None, None]; pts = (base + d * ts + per * bend * ts ** 2); pts = np.transpose(pts, (1, 0, 2)) * N * 16; idx = np.array_split(rng.permutation(n), groups)
        for g in idx:
            m = np.zeros((N, N), np.uint8); cv2.polylines(m, [p for p in np.round(pts[g]).astype(np.int32)], False, 255, int(rng.choice(thick)), cv2.LINE_AA, 4); k = rng.normal(0, 1); s.over(m.astype(np.float32) / 255 * alpha * rng.uniform(0.75, 1), np.clip(np.array(col) + spread * k, 4, 235))
def lay(dens): # the shade under the hair, over the whole map
    y, x = np.mgrid[0:512, 0:512]; img = np.zeros((512, 512), np.float32); g = np.stack([(x.ravel() + 0.5) / 512, (y.ravel() + 0.5) / 512], 1)
    pos = np.full((512, 512, 2), np.nan, np.float32) # which place of the face each point of the map is
    for f in F:
        a = A[f] * 512; b0 = np.floor(a.min(0)).astype(int); b1 = np.ceil(a.max(0)).astype(int); yy, xx = np.mgrid[b0[1]:b1[1] + 1, b0[0]:b1[0] + 1]; q = np.stack([xx.ravel() + 0.5, yy.ravel() + 0.5], 1) - a[0]; M = np.stack([a[1] - a[0], a[2] - a[0]], 1); w = q @ np.linalg.inv(M).T; ok = (w[:, 0] >= -0.02) & (w[:, 1] >= -0.02) & (w.sum(1) <= 1.02); p = V[f[0]] + (V[f[1]] - V[f[0]]) * w[:, :1] + (V[f[2]] - V[f[0]]) * w[:, 1:]; Y, X = yy.ravel()[ok], xx.ravel()[ok]; s = (Y >= 0) & (Y < 512) & (X >= 0) & (X < 512); pos[Y[s], X[s]] = p[ok][s][:, :2]
    k = ~np.isnan(pos[..., 0]); img[k] = dens(pos[k][:, 0], pos[k][:, 1]); return img, k
def rim(level): # the shade over the jaw: strong at the edge of the face, gone at the ends of the hair
    y, x = np.mgrid[0:512, 0:512]; p = np.stack([(x + 0.5) / 512, (y + 0.5) / 512], -1); jaw = A[JAW]; ang = np.unwrap(np.arctan2(jaw[:, 1] - 0.5, jaw[:, 0] - 0.5)); rad = np.linalg.norm(jaw - C, axis=1); an = np.arctan2(p[..., 1] - 0.5, p[..., 0] - 0.5); an = np.where(an < -0.6, an + 2 * np.pi, an); o = np.argsort(ang); R = np.interp(an, ang[o], rad[o], left=np.nan, right=np.nan); f = np.linalg.norm(p - C, axis=-1) / R; return np.nan_to_num(np.where(f > 0.985, level(np.interp(an, ang[o], ang[o]), f), 0)).astype(np.float32), f
def make(name, dens, n, length, col=(27, 21, 19), spread=5, under=0.7, thick=(1, 1, 2), alpha=0.8, over=None, mo=None, chin=False, rimlen=1.0, many=0.55):
    P = Paint(); sh, k = lay(lambda x, y: np.maximum(dens(x, y), mo(x, y) if mo else 0)); sh = cv2.GaussianBlur(np.where(k, sh, 0), (0, 0), 2.2)
    near = (lambda an: soft(0.62 - np.abs(an - np.pi / 2), 0, 0.2)) if chin else (lambda an: 1) # a goatee hangs from the chin only
    if over: r, f = rim(lambda an, f: over * near(an) * soft(1 + 0.13 * rimlen - f, 0, 0.13 * rimlen)); sh = np.maximum(sh, cv2.GaussianBlur(r, (0, 0), 1.6))
    sh = cv2.resize(sh, (N, N), interpolation=cv2.INTER_CUBIC); grain = cv2.GaussianBlur(rng.normal(0, 1, (N // 2, N // 2)).astype(np.float32), (0, 0), 1.6); grain = cv2.resize(grain / grain.std(), (N, N)); P.over(np.clip(sh * under * (1 + 0.16 * grain), 0, 1), col)
    parts = [(dens, n, 0)] + ([(mo, n // 4, 1)] if mo else [])
    for den, cnt, up in parts:
        if den is none: continue
        t, r, p = roots(cnt, den); a = np.sign(p[:, 0]); x = np.abs(p[:, 0])
        if up: d = np.stack([a * (0.95 - 0.12 * x), -0.42 - 0.24 * x, 0 * x], 1); ln = length[0] * 0.75 + rng.random(len(p)) * (length[1] - length[0]) * 0.6
        else: d = np.stack([a * np.where(p[:, 1] < -5.4, 0.02 * x, 0.10), -np.ones_like(x), -0.12 * np.ones_like(x)], 1); ln = length[0] + rng.random(len(p)) * (length[1] - length[0])
        th = rng.normal(0, 0.24, len(p)); d = np.stack([d[:, 0] * np.cos(th) - d[:, 1] * np.sin(th), d[:, 0] * np.sin(th) + d[:, 1] * np.cos(th), d[:, 2]], 1); d /= np.linalg.norm(d, axis=1)[:, None]; P.hairs(to_map(t, r), step(t, d) * ln[:, None], col, spread, alpha, thick)
        k = rng.random(len(p)) < 0.06; P.hairs(to_map(t[k], r[k]), step(t[k], d[k]) * ln[k][:, None], np.array(col) + 52, 9, alpha * 0.5, (1,), 6) # some catch the light
    if over: # hair that hangs over the jaw
        jaw = A[JAW]; ang = np.unwrap(np.arctan2(jaw[:, 1] - 0.5, jaw[:, 0] - 0.5)); rad = np.linalg.norm(jaw - C, axis=1); o = np.argsort(ang); cnt = int(n * many); q = rng.uniform(ang[o][1], ang[o][-2], cnt); q = q[rng.random(cnt) < near(q)]; cnt = len(q); f = 1.04 - 0.2 * rng.random(cnt) ** 1.5; R = np.interp(q, ang[o], rad[o]); out = np.stack([np.cos(q), np.sin(q)], 1); mid = np.sin(np.clip((q - ang[o][0]) / (ang[o][-1] - ang[o][0]), 0, 1) * np.pi); ln = R * (0.05 + 0.13 * mid * rng.random(cnt) ** 0.7) * rimlen; d = out * 0.8 + np.array([0, 0.55]); d /= np.linalg.norm(d, axis=1)[:, None]; P.hairs(C + out * (R * f)[:, None], d * ln[:, None], col, spread, alpha * 0.85, thick, 22, 0.4); k = rng.random(cnt) < 0.07; P.hairs((C + out * (R * f)[:, None])[k], (d * ln[:, None])[k], np.array(col) + 48, 9, alpha * 0.45, (1,), 6, 0.4)
    m = np.zeros((N, N), np.uint8); cv2.fillPoly(m, [np.round(A[LIPS] * N * 16).astype(np.int32)], 255, cv2.LINE_AA, 4); k = 1 - cv2.GaussianBlur(cv2.erode(m, np.ones((5, 5))), (0, 0), 3).astype(np.float32) / 255; P.a *= k; P.c *= k[..., None]; save(P, name, col) # the lips stay free
none = lambda x, y: 0 * x
GX, GY, GS = -7.9, -9.9, 0.04; TAB = None
def seat(p): # places of the face, seen from the front, as places on the map
    global TAB
    if TAB is None:
        nx, ny = int(15.8 / GS) + 1, int(18.4 / GS) + 1; g = np.stack(np.meshgrid(GX + np.arange(nx) * GS, GY + np.arange(ny) * GS), -1).reshape(-1, 2); out = np.full((len(g), 2), np.nan, np.float32)
        for f in F:
            a, b, c = V[f][:, :2]
            if np.cross(V[f[1]] - V[f[0]], V[f[2]] - V[f[0]])[2] <= 1e-6: continue
            lo, hi = V[f][:, :2].min(0) - 0.01, V[f][:, :2].max(0) + 0.01; k0 = np.where((g[:, 0] >= lo[0]) & (g[:, 0] <= hi[0]) & (g[:, 1] >= lo[1]) & (g[:, 1] <= hi[1]))[0]; w = (g[k0] - a) @ np.linalg.inv(np.stack([b - a, c - a], 1)).T; k = (w[:, 0] >= -1e-4) & (w[:, 1] >= -1e-4) & (w.sum(1) <= 1 + 1e-4); m = A[f]; out[k0[k]] = m[0] + (m[1] - m[0]) * w[k, :1] + (m[2] - m[0]) * w[k, 1:]
        TAB = out.reshape(ny, nx, 2)
    q = (np.asarray(p) - [GX, GY]) / GS; i = np.floor(q).astype(int); f = q - i; ok = (i[:, 0] >= 0) & (i[:, 1] >= 0) & (i[:, 0] < TAB.shape[1] - 1) & (i[:, 1] < TAB.shape[0] - 1); i = np.where(ok[:, None], i, 0); T_ = lambda dx, dy: TAB[i[:, 1] + dy, i[:, 0] + dx]; r = (T_(0, 0) * (1 - f[:, :1]) + T_(1, 0) * f[:, :1]) * (1 - f[:, 1:]) + (T_(0, 1) * (1 - f[:, :1]) + T_(1, 1) * f[:, :1]) * f[:, 1:]; r[~ok] = np.nan; return r
def save(P, name, col):
    pre = cv2.resize(np.dstack([P.c, P.a * 255]), (1024, 1024), interpolation=cv2.INTER_AREA); al = pre[..., 3:] / 255; rgb = np.where(al > 0.004, pre[..., :3] / np.maximum(al, 0.004), np.array(col)); Image.fromarray(np.dstack([np.clip(rgb, 0, 255), pre[..., 3]]).round().astype(np.uint8), 'RGBA').save(f'{OUT}/{name}.webp', quality=86, alpha_quality=88, method=6, exact=True); print(name, 'done', flush=True)
def swept(name, way, wd, n, reach, col=(27, 21, 19), rise=0.0, under=0.9, spread=0.46, lips=True): # hair along a line that thins out: a moustache with its ends turned up, or brows
    way, wd = np.array(way), np.array(wd); t = np.linspace(0, 1, len(way)); tt = np.linspace(0, 1, 160); pc = np.stack([np.interp(tt, t, way[:, 0]), np.interp(tt, t, way[:, 1])], 1); k = np.ones(23) / 23; pad = np.pad(pc, ((11, 11), (0, 0)), 'edge'); pc = np.stack([np.convolve(pad[:, j], k, 'valid') for j in (0, 1)], 1); w = np.interp(tt, t, wd); d = np.gradient(pc, axis=0); d /= np.linalg.norm(d, axis=1)[:, None]; no = np.stack([-d[:, 1], d[:, 0]], 1); P = Paint(); sh = np.zeros((N, N), np.uint8)
    for m in (1, -1):
        for i in range(159):
            q = seat(np.array([pc[i] + no[i] * w[i] * 0.84, pc[i + 1] + no[i + 1] * w[i + 1] * 0.84, pc[i + 1] - no[i + 1] * w[i + 1] * 0.84, pc[i] - no[i] * w[i] * 0.84]) * [m, 1])
            if not np.isnan(q).any(): cv2.fillPoly(sh, [np.round(q * N * 16).astype(np.int32)], 255, cv2.LINE_AA, 4)
    P.over(cv2.GaussianBlur(sh, (0, 0), 5).astype(np.float32) / 255 * under, col); lines = []; f = lambda arr, ix: np.stack([np.interp(ix, np.arange(160), arr[:, j]) for j in (0, 1)], 1)
    for _ in range(n):
        a = rng.uniform(-0.02, 0.95); b = min(1, a + rng.uniform(*reach)); u = np.clip(rng.normal(0, spread), -1.1, 1.1); ix = np.linspace(max(0, a), b, 9) * 159; drift = np.linspace(0, rng.normal(rise, 0.14), 9); q = seat((f(pc, ix) + f(no, ix) * (np.interp(ix, np.arange(160), w) * np.clip(u + drift, -1.25, 1.25))[:, None]) * [rng.choice((1, -1)), 1]); q = q[~np.isnan(q).any(1)]
        if len(q) > 2: lines.append(np.round(q * N * 16).astype(np.int32))
    for g in np.array_split(rng.permutation(len(lines)), 26):
        m = np.zeros((N, N), np.uint8)
        for i in g: cv2.polylines(m, [lines[i]], False, 255, int(rng.choice((1, 1, 2))), cv2.LINE_AA, 4)
        P.over(m.astype(np.float32) / 255 * 0.75, np.clip(np.array(col) + (40 if rng.random() < 0.16 else rng.normal(0, 7)), 4, 235))
    if lips: m = np.zeros((N, N), np.uint8); cv2.fillPoly(m, [np.round(A[LIPS] * N * 16).astype(np.int32)], 255, cv2.LINE_AA, 4); k = 1 - cv2.GaussianBlur(cv2.erode(m, np.ones((21, 21))), (0, 0), 4).astype(np.float32) / 255; P.a *= k; P.c *= k[..., None]
    save(P, name, col)
def spots(name, n=430):
    P = Paint(); d = lambda x, y: np.clip(0.95 * np.exp(-((np.abs(x) - 2.9) / 1.7) ** 2 - ((y + 0.15) / 1.25) ** 2) + 0.8 * np.exp(-(x / 1.5) ** 2 - ((y - 0.7) / 1.5) ** 2) + 0.05 * (y < 7), 0, 1); t, r, p = roots(n, d, 9); q = to_map(t, r)
    for g in np.array_split(rng.permutation(len(q)), 14):
        m = np.zeros((N, N), np.uint8)
        for i in g: a = 3 + 7 * rng.random() ** 2.2; cv2.ellipse(m, tuple(int(c) for c in np.round(q[i] * N * 16)), (int(a * 16), int(a * rng.uniform(0.7, 1) * 16)), float(rng.uniform(0, 180)), 0, 360, 255, -1, cv2.LINE_AA, 4)
        P.over(cv2.GaussianBlur(m, (0, 0), 1.7).astype(np.float32) / 255 * rng.uniform(0.3, 0.62), np.array([138, 78, 48]) + rng.normal(0, 12, 3))
    save(P, name, (138, 78, 48))
make('beard', beard, 30000, (0.5, 1.05), under=0.74, over=0.8, mo=tash)
make('short', beard, 26000, (0.14, 0.3), under=0.4, thick=(1,), alpha=0.6, over=0.3, mo=tash, rimlen=0.24, many=0.3)
make('goatee', goat, 17000, (0.45, 0.95), under=0.74, over=0.8, mo=tash, chin=True)
make('tash', none, 34000, (0.7, 1.2), under=0.82, mo=tash)
swept('curl', [[0.12, -2.86], [0.9, -2.8], [1.8, -3.12], [2.7, -3.62], [3.55, -3.78], [4.35, -3.42], [4.68, -2.72], [4.4, -2.2], [3.95, -2.34]], [0.3, 0.44, 0.44, 0.36, 0.25, 0.17, 0.12, 0.085, 0.05], 5200, (0.1, 0.24))
swept('brows', [[0.95, 4.2], [1.9, 4.45], [3.2, 4.85], [4.5, 4.78], [5.4, 4.3], [6.05, 3.7]], [0.5, 0.62, 0.62, 0.5, 0.34, 0.14], 4200, (0.12, 0.24), rise=0.35, under=0.62, lips=False)
spots('freckles')
