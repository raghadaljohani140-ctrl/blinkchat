// The glasses of the face filters, built from numbers, in centimetres on the standard face: x to the right of the picture, y up, z towards the camera.
const CX = 3.42, CY = 2.25, N = 44, K = 10; // where the middle of a lens is, points around it, points around its rim
const deep = (x, g) => (g.z ?? 5.5) - 0.03 * x * x; // the front is bent round the face
function line(g) { // the edge of the right-hand lens: point, and the way out from it
  const pts = []; for (let i = 0; i < N; i++) {
    const t = (i / N) * Math.PI * 2, c = Math.cos(t), s = Math.sin(t), e = 2 / g.n, sx = Math.sign(c) * Math.abs(c) ** e, sy = Math.sign(s) * Math.abs(s) ** e; let x = g.a * sx, y = g.b * sy;
    x *= 1 + (g.flare || 0) * (y / g.b); y += (g.lift || 0) * (x / g.a) * Math.max(0, y / g.b); if (g.drop && y < 0) { y *= 1 + g.drop; x = x * (1 - 0.24 * (y / g.b) ** 2 * 0.6) - 0.12 * (y / g.b) ** 2; } pts.push([x, y]);
  }
  return pts.map((p, i) => { const a = pts[(i + N - 1) % N], b = pts[(i + 1) % N], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1; return [...p, dy / l, -dx / l]; });
}
const round = (k) => { const t = (k / K) * Math.PI * 2, c = Math.cos(t), s = Math.sin(t), p = Math.sign(c) * Math.abs(c) ** 0.62, q = Math.sign(s) * Math.abs(s) ** 0.62, l = Math.hypot(c, s); return [p, q, c / l, s / l]; }; // a soft-edged square
const pack = ({ pos, nor, uv, tri }) => ({ pos: new Float32Array(pos), nor: new Float32Array(nor), uv: new Float32Array(uv), tri: new Uint16Array(tri) });
function tube(o, path, closed) { // path: [place, one way across, the other way across, half width, half depth, how far along]
  const at = o.pos.length / 3; for (const [p, u, v, w, d, k = 0] of path) for (let i = 0; i < K; i++) { const [a, b, c, s] = round(i); for (let j = 0; j < 3; j++) { o.pos.push(p[j] + u[j] * a * w + v[j] * b * d); o.nor.push(u[j] * c + v[j] * s); } o.uv.push(0, k); }
  for (let i = 0; i < path.length - (closed ? 0 : 1); i++) for (let k = 0; k < K; k++) { const a = at + i * K + k, b = at + i * K + ((k + 1) % K), n = ((i + 1) % path.length) * K, c = at + n + k, d = at + n + ((k + 1) % K); o.tri.push(a, b, c, b, d, c); }
}
const norm = (v) => { const l = Math.hypot(...v) || 1; return v.map((x) => x / l); }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export function frame(g) {
  const o = { pos: [], nor: [], uv: [], tri: [] }, edge = line(g), t = g.thick / 2;
  for (const m of [1, -1]) {
    tube(o, edge.map(([x, y, nx, ny]) => { const X = CX + x + nx * t, h = t * (1 + (g.brow || 0) * Math.max(0, ny)); return [[m * (CX + x + nx * h), CY + y + ny * h, deep(X, g)], [m * nx, ny, 0], [0, 0, 1], h, g.depth]; }), true);
    const y0 = CY + g.b * (g.arm ?? 0.55), x0 = CX + g.a + t, z0 = deep(x0, g), way = [[x0 - 0.1, y0, z0 - 0.02], [x0 + 0.35, y0, z0 - 0.35], [7.55, y0 + 0.02, 1.6], [7.95, y0 - 0.1, -2.6], [8, y0 - 0.35, -6], [7.9, y0 - 1.2, -8.4]], w = g.side ?? 0.2;
    tube(o, way.map((p, i) => { const a = way[Math.max(0, i - 1)], b = way[Math.min(way.length - 1, i + 1)], f = norm([b[0] - a[0], b[1] - a[1], b[2] - a[2]]), u = norm(cross(f, [1, 0, 0])), v = norm(cross(f, u)), s = i ? 1 : 1.12; return [[m * p[0], p[1], p[2]], [m * u[0], u[1], u[2]], [m * v[0], v[1], v[2]], w * s, Math.max(0.055, g.depth * 0.45), [0, 0.04, 0.4, 0.66, 0.9, 1][i]]; }), false);
  }
  const inner = CX - g.a * (1 - (g.flare || 0) * 0.3), y = CY + g.b * (g.nose ?? 0.42), B = 9; for (const up of g.twin ? [0, g.twin] : [0]) tube(o, Array.from({ length: B }, (_, i) => { const q = (i / (B - 1)) * 2 - 1, x = q * (inner + 0.05), a = 1 - q * q; return [[x, y + up + a * (up ? 0.05 : g.arch ?? 0.32), deep(inner, g) + a * 0.62], [0, 1, 0], [0, 0, 1], (g.bridge ?? t) * (1 - 0.15 * a), g.depth * 0.9]; }), false);
  return pack(o);
}
export function lens(g) { // the glass itself, a little hollow, so that the room bends in it
  const o = { pos: [], nor: [], uv: [], tri: [] }, edge = line(g); for (const m of [1, -1]) {
    const at = o.pos.length / 3, put = (x, y) => { o.pos.push(m * (CX + x), CY + y, deep(CX + x, g) - 0.03); o.nor.push(...norm([m * x * 0.12 + m * 0.18, y * 0.13, 1])); o.uv.push(m * x / g.a, 0.5 - y / (2.1 * g.b)); }; put(0, 0);
    for (const r of [0.5, 1]) for (const [x, y, nx, ny] of edge) put(x * r + nx * 0.04 * r, y * r + ny * 0.04 * r);
    for (let i = 0; i < N; i++) { const j = (i + 1) % N, a = at + 1; o.tri.push(at, a + i, a + j, a + i, a + N + i, a + N + j, a + i, a + N + j, a + j); }
  }
  return pack(o);
}
