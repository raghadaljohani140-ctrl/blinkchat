// The head: a soft one that is the same for everybody, plus what makes a face somebody's, and then the drawing hand: larger eyes, a rounder skull, a smaller nose, a slim neck.
// All lengths are in centimetres of the model; x to the person's left, y up, z out of the face.

export const mix = (a, b, t) => a + (b - a) * t, clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), smooth = (x, a, b) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
/** the point of the skin that a point of the tracker stands for */
export const spot = (d, P, i) => { const [a, b, c] = d.tr[i], [u, v, w] = d.ba[i]; return [0, 1, 2].map((k) => P[a * 3 + k] * u + P[b * 3 + k] * v + P[c * 3 + k] * w); };
/** a: the numbers of the face; ex: expressions by name; own: how much of what is particular to a face is shown (1: as it is) */
export function build(d, a = [], ex = {}, { own = 1.25 } = {}) {
  const n = d.n * 3, P = Float32Array.from(d.V), eye = d.eye.map((e) => e.slice()); for (let k = 0; k < Math.min(a.length, d.k); k++) { const v = a[k] * own, q = v * (d.Is ? d.Is[k] : 1); if (!v) continue; for (let i = 0, o = k * n; i < n; i++) P[i] += q * d.I[o + i]; for (let e = 0; e < 2; e++) for (let c = 0; c < 4; c++) eye[e][c] += v * d.eyeI[k][e][c]; }
  if (a.length) close(d, P);
  for (const [x, v] of Object.entries(ex)) { const j = d.names.indexOf(x), o = j * n, q = v * (d.Es ? d.Es[j] : 1); if (j >= 0 && v) for (let i = 0; i < n; i++) P[i] += q * d.E[o + i]; } return { P, eye };
}
// The numbers of a face can pull the lips apart, but a face at rest has its mouth closed: spots that touch in the soft head touch in every head.
const near = (d) => {
  if (d.lips) return d.lips; const V = d.V, N = normals(d, V), a = spot(d, V, 61), b = spot(d, V, 291), m = spot(d, V, 13), box = []; for (let i = 0; i < d.n; i++) if (Math.abs(V[i * 3]) < b[0] + 0.9 && Math.abs(V[i * 3 + 1] - m[1]) < 2.4 && V[i * 3 + 2] > a[2] - 1.6) box.push(i);
  const up = [], low = []; for (const i of box) { if (N[i * 3 + 1] > -0.25 || V[i * 3 + 2] < a[2] - 0.5) continue; let best = 0.16, k = -1; for (const j of box) { if (N[j * 3 + 1] < 0.25) continue; const q = Math.hypot(V[i * 3] - V[j * 3], V[i * 3 + 1] - V[j * 3 + 1], V[i * 3 + 2] - V[j * 3 + 2]); if (q < best) { best = q; k = j; } } if (k >= 0) { up.push(i); low.push(k); } }
  const web = links(d), walk = (from) => { const D = new Float32Array(d.n).fill(1e9), q = [...new Set(from)]; q.forEach((i) => { D[i] = 0; }); for (let h = 0; h < q.length; h++) { const i = q[h]; if (D[i] > 2.4) continue; for (let e = web.at[i]; e < web.at[i + 1]; e++) { const j = web.to[e], w = D[i] + Math.hypot(V[i * 3] - V[j * 3], V[i * 3 + 1] - V[j * 3 + 1], V[i * 3 + 2] - V[j * 3 + 2]); if (w < D[j] - 1e-5) { D[j] = w; q.push(j); } } } return D; }, U = walk(up), L = walk(low), out = [];
  for (let i = 0; i < d.n; i++) { const u = U[i], l = L[i], s = u < l ? 1 : -1, g = Math.min(u, l); if (g > 1.7) continue; const w = (1 - smooth(g, 0.1, 1.7)) * clamp(Math.abs(u - l) / 0.5) * s, c = up.map((p, j) => [((V[i * 3] - V[p * 3]) ** 2 + (V[i * 3 + 2] - V[p * 3 + 2]) ** 2) / 0.05, j]).sort((x, y) => x[0] - y[0]).slice(0, 5); let t = 0; const k = c.map(([q, j]) => { const v = Math.exp(-(q - c[0][0])); t += v; return [j, v]; }); if (w) out.push([i, w, k.map(([j, v]) => [j, v / t])]); }
  return (d.lips = { up, low, out });
};
function close(d, P) { const { up, low, out } = near(d), V = d.V, gap = up.map((u, j) => [0, 1, 2].map((c) => P[u * 3 + c] - P[low[j] * 3 + c] - V[u * 3 + c] + V[low[j] * 3 + c])); for (const [i, w, k] of out) for (let c = 0; c < 3; c++) { let g = 0; for (const [j, v] of k) g += (gap[j][c] + (c === 1 ? 0.045 : 0)) * v; P[i * 3 + c] -= g * 0.5 * w; } }
/** the proportions that hair and clothes were made on */
export const WORK = { eye: 1.24, apart: 0.05, low: -0.04, out: 0.1, skull: 0.035, short: 0.97, nose: 0.97, neck: 0.8, ear: 0.92, mouth: 0.98, slim: 1, open: 1 };
/** the drawing hand's own: large open eyes, ears that stand off a little (stand: the angle), a strong neck */
export const TOON = { eye: 1.2, apart: 0.2, low: -0.04, out: 0.14, skull: 0.05, short: 1, nose: 1, neck: 0.95, ear: 1.04, mouth: 1.05, slim: 1, open: 1.3, stand: 0.2 };
/** who is beside whom */
export const links = (d) => (d.next ||= (() => { const n = d.n, s = Array.from({ length: n }, () => new Set()); for (let i = 0; i < d.tri.length; i += 3) { const a = d.map[d.tri[i]], b = d.map[d.tri[i + 1]], c = d.map[d.tri[i + 2]]; s[a].add(b).add(c); s[b].add(a).add(c); s[c].add(a).add(b); } const at = new Uint32Array(n + 1), to = []; s.forEach((x, i) => { to.push(...x); at[i + 1] = to.length; }); return { at, to: Uint32Array.from(to) }; })());
/** takes the edges out that the drawing hand leaves; the rims of eyes and lips stay (d.soft: how much each spot may give) */
export function relax(d, P, times) {
  links(d);
  const { at, to } = d.next, Q = new Float32Array(P.length); for (let t = 0; t < times; t++) { for (let i = 0; i < d.n; i++) { const w = d.soft[i] * 0.55, a = at[i], b = at[i + 1]; let x = 0, y = 0, z = 0; for (let j = a; j < b; j++) { const k = to[j] * 3; x += P[k]; y += P[k + 1]; z += P[k + 2]; } const n = b - a || 1; Q[i * 3] = P[i * 3] + w * (x / n - P[i * 3]); Q[i * 3 + 1] = P[i * 3 + 1] + w * (y / n - P[i * 3 + 1]); Q[i * 3 + 2] = P[i * 3 + 2] + w * (z / n - P[i * 3 + 2]); } P.set(Q); } return P;
}
/** the drawing hand */
export function toon(d, { P, eye }, T = TOON) {
  const nose = spot(d, P, 1), base = spot(d, P, 2), chin = spot(d, P, 152), mouth = spot(d, P, 13), n = d.n, out = new Float32Array(P.length), eyes = eye.map((e, i) => { const s = i ? 1 : -1, x = e[0] < 0 ? -1 : 1; return { c: e.slice(0, 3), r: e[3], to: [e[0] + x * T.apart, e[1] + T.low, e[2] + T.out], R: e[3] * T.eye, s }; }), top = (eyes[0].c[1] + eyes[1].c[1]) / 2, mid = [0, top + 1.2, 1.2];
  const all = (x, y, z) => { // what is true of the whole head
    const up = smooth(y, top - 1.5, top + 5), low = smooth(top - 3.2 - y, 0, 5), back = smooth(3 - z, -4, 7); let X = x * (1 + T.skull * Math.max(up, back * 0.7)) * T.slim, Y = y, Z = z + (z - mid[2]) * T.skull * 0.6 * up; if (y > top) Y = top + (y - top) * (1 + T.skull * 0.8); else if (y > chin[1] - 2) Y = top + (y - top) * mix(1, T.short, smooth(top - y, 0.5, 5)); else { const q = top + (chin[1] - 2 - top) * T.short; Y = q + (y - chin[1] + 2) * 0.92; }
    const nk = smooth(chin[1] + 0.6 - y, 0, 2.6) * smooth(z < 7.5 ? 1 : 9.5 - z, 0, 1); if (nk > 0) { const cz = -0.6, s = mix(1, T.neck, nk); X *= s; Z = cz + (Z - cz) * s; } return [X, Y, Z]; };
  for (let i = 0; i < n; i++) {
    let x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2]; for (const e of eyes) { const dx = x - e.c[0], dy = y - e.c[1], dz = z - e.c[2], q = Math.hypot(dx * 0.86, dy * 1.02, dz * 0.8) / e.r, w = (1 - smooth(q, 1.0, 3.3)) ** 1.5; if (w > 0) { const s = 1 + (T.eye - 1) * w; x += dx * (s - 1) + (e.to[0] - e.c[0]) * w; y += dy * (s - 1) + (e.to[1] - e.c[1]) * w; z += dz * (s - 1) + (e.to[2] - e.c[2]) * w; } }
    { const dx = x - nose[0], dy = y - (nose[1] + 0.35), dz = z - (nose[2] - 1.6), w = 1 - smooth(Math.hypot(dx * 0.95, dy * 0.8, dz * 0.8), 1.3, 3.1); if (w > 0) { x -= dx * (1 - T.nose) * w; y -= dy * (1 - T.nose) * w; z -= dz * (1 - T.nose) * w * 0.8; } } { const dx = x - mouth[0], dy = y - mouth[1], w = (1 - smooth(Math.hypot(dx * 0.7, dy), 1.3, 3.2)) * smooth(z, 6, 8.5); x -= dx * (1 - T.mouth) * w; } if (Math.abs(x) > 6.6 && z < 5 && z > -3 && y < 8 && y > -4) { const s = Math.sign(x), w = smooth(Math.abs(x), 6.6, 7.6); x -= (x - s * 7) * (1 - T.ear) * w; y -= (y - 2.2) * (1 - T.ear) * w; }
    if (T.stand && Math.abs(x) > 6.7 && z < 1.4 && z > -3.6 && y < 7 && y > -4.5) { const g = Math.sign(x), w = smooth(Math.abs(x), 6.9, 7.8) * smooth(z, -3.6, -2.6), c = Math.cos(T.stand * w), n = Math.sin(T.stand * w), X = Math.abs(x) - 6.9, Z = z - 1.4; x = g * (6.9 + X * c - Z * n); z = 1.4 + Z * c + X * n; }
    const q = all(x, y, z); for (const e of eyes) { const dx = x - e.to[0], dy = y - e.to[1], dz = z - e.to[2], g = Math.hypot(dx * 0.9, dy, dz * 0.8) / e.R, w = 1 - smooth(g, 1.05, 2.3); if (w <= 0) continue; e.at ||= all(...e.to); const v = [dx, dy * (1 + (T.open - 1) * w), dz], l = Math.hypot(...v), k = dz > 0 && l < e.R * 1.012 && l > e.R * 0.7 ? (e.R * 1.012) / l : 1; for (let c = 0; c < 3; c++) q[c] += (e.at[c] + v[c] * k - q[c]) * w; } out[i * 3] = q[0]; out[i * 3 + 1] = q[1]; out[i * 3 + 2] = q[2];
  }
  relax(d, out, 14); return { P: out, eyes: eyes.map((e) => { const q = all(...e.to); return { c: q, r: e.R }; }), all };
}
/** which way every spot looks */
export function normals(d, P) { const N = new Float32Array(P.length), t = d.tri, m = d.map; for (let i = 0; i < t.length; i += 3) { const a = m[t[i]] * 3, b = m[t[i + 1]] * 3, c = m[t[i + 2]] * 3, ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; for (const q of [a, b, c]) { N[q] += x; N[q + 1] += y; N[q + 2] += z; } } for (let i = 0; i < N.length; i += 3) { const l = Math.hypot(N[i], N[i + 1], N[i + 2]) || 1; N[i] /= l; N[i + 1] /= l; N[i + 2] /= l; } return N; }
