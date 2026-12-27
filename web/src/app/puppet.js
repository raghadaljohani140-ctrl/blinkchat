// The character at the head of a page moves. All there is of it is one picture (512 × 1080), but every character is made on the same body, so it is known where the hips, the knees and the shoulders are:
// a small program on the graphics chip bends the picture there, as if it were cut out of card and jointed. Measures are those of the picture; y runs downwards.
const VERT = 'attribute vec2 a; varying vec2 p; uniform vec4 box; void main() { p = box.xy + vec2(a.x * .5 + .5, .5 - a.y * .5) * box.zw; gl_Position = vec4(a, 0., 1.); }';
const FRAG = `precision highp float; varying vec2 p; uniform sampler2D T;
uniform float S, B, W, NB, NH, L1, L2, A1, A2, K1, K2, H, E, D, U, Y; uniform vec3 I; uniform float G1[8], G2[8];
const float HIP = 640., KNEE = 800., SIT = 112.;
vec4 at(vec2 q) { vec2 u = q / vec2(512., 1080.); if (u.x < 0. || u.x > 1. || u.y < 0. || u.y > 1.) return vec4(0.); vec4 c = texture2D(T, u); if (q.y > 1002. && c.a < .62) c *= smoothstep(.45, .62, c.a); return c; } // the shadow in the picture stays out: there is one on the ground
float bell(float u) { return max(0., 1. - u * u); }
// how far down a point of the picture is by now, asked the other way round: the thighs come towards us when it sits, a lifted leg is shorter
float down(float y, float l) { float s = S * SIT - B, a = HIP + s, b = KNEE - l; return y < a ? y - s : y < b ? HIP + (y - a) * (KNEE - HIP) / (b - a) : y + l; }
vec2 lean(vec2 q) { q.x -= W * clamp((1040. - q.y) / 900., 0., 1.); return q; }
// where an arm ends and the body begins, eight times down the side, 30 apart from 440 on
float side(float g[8], float y) { float t = (y - 440.) / 30., v = mix(188., g[0], clamp((y - 340.) / 100., 0., 1.)); for (int i = 0; i < 7; i++) v = mix(v, mix(g[i], g[i + 1], clamp(t - float(i), 0., 1.)), step(float(i), t)); return v; }
float arm(vec2 q, float s_) { if (U < .5 || q.y < 336. || q.y > Y) return 0.; float x = s_ < 0. ? q.x : 512. - q.x, soft = mix(15., 1.6, smoothstep(398., 442., q.y)); return 1. - smoothstep(-soft, soft, x - (s_ < 0. ? side(G1, q.y) : side(G2, q.y))); }
vec2 look(vec2 q) { // the trunk and the head are turned a little to one side: what is in the middle goes further than the edges
  float h = 1. - smoothstep(288., 345., q.y), m = 1. - smoothstep(560., 760., q.y); vec2 n = vec2(256., 318.), d = q - n; float c = cos(H * h), s = sin(H * h); q = n + vec2(c * d.x + s * d.y, c * d.y - s * d.x);
  q.x = 256. + (q.x - 256.) / (1. - .075 * abs(NB) * (1. - h)); q.x -= mix(NB * 13. * m * bell((q.x - 256.) / 96.), NH * 21. * bell((q.x - 256.) / 86.) + NB * 3., h);
  if (E > .01 && I.z > 0.) for (int k = 0; k < 2; k++) { vec2 e = q - vec2(k == 0 ? I.x : I.y, I.z + 2.5 * E); float w = 1. - smoothstep(.62, 1., abs(e.x) / 23.), o = 8.5 * (1. - .9 * E * w), y = abs(e.y); if (w > 0. && y < 15.5) q.y = I.z + 2.5 * E + sign(e.y) * (y < o ? y * 8.5 / o : 8.5 + (y - o) * 7. / (15.5 - o)) - 2.5 * E * step(o, y) * 0.; }
  return q; }
vec4 limb(float side) { // an arm turns about its shoulder
  float t = side < 0. ? A1 : A2, k = side < 0. ? K1 : K2; vec2 q = lean(p); q.y -= S * SIT - B; vec2 o = vec2(256. + side * 70., 372.), d = q - o; float c = cos(t), s = sin(t); d = vec2(c * d.x + side * s * d.y, c * d.y - side * s * d.x); d.y /= k; q = o + d; float m = arm(q, side) * smoothstep(338., 372., q.y); if (m <= 0.) return vec4(0.); q.x -= NB * 5.; return at(q) * m; }
vec4 over(vec4 a, vec4 b) { return a + b * clamp((1. - a.a) / max(b.a, 1e-4), 0., 1.); }
void main() {
  vec2 q = lean(p); float side = smoothstep(-1., 1., (q.x - 256.) / mix(7., 70., D)), l = mix(L1, L2, side); vec4 c;
  if (D < .5) { q.y = down(q.y, l); float f = smoothstep(640., 800., q.y); q.x -= (side * 2. - 1.) * 9. * S * f; c = at(look(q)); }
  else { vec2 r = q; r.x = 256. + (q.x - 256.) / (1. + .13 * S * bell((q.y - 806.) / 150.)); r.y = down(q.y, l * .16); r.x += sin(r.y * .011 - 6.) * (L2 - L1) * .22 * smoothstep(700., 980., r.y); vec4 cloth = at(look(r)) * step(r.y, 991.); vec2 g = q; g.y += l; vec4 shoe = at(g) * step(989., g.y); c = over(cloth, shoe); }
  vec2 z = q; z.y = D < .5 ? q.y : down(q.y, 0.); vec2 up = 48. * clamp(vec2(-A1, -A2) * 3., 0., 1.); c *= 1. - max(arm(z, -1.) * smoothstep(354. + up.x, 390. + up.x, z.y), arm(z, 1.) * smoothstep(354. + up.y, 390. + up.y, z.y)); // the shoulder itself stays with the body, and what an arm that is stretched out covers
  c = over(limb(-1.), over(limb(1.), c)); gl_FragColor = c;
}`;
const NAMES = ['S', 'B', 'W', 'NB', 'NH', 'L1', 'L2', 'A1', 'A2', 'K1', 'K2', 'H', 'E'], REST = { S: 0, B: 0, W: 0, NB: 0, NH: 0, L1: 0, L2: 0, A1: 0, A2: 0, K1: 1, K2: 1, H: 0, E: 0 };
export const BOX = [-104, 0, 720, 1080]; // the part of the plane that is seen: an arm that is stretched out leaves the picture's own frame. As far on one side as on the other

/** What is to be known of this picture: between arm and body there is nothing (then the arms can move), between the legs too (or it is a long garment), and where the eyes are. */
export function measure(pic) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 1080; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(pic, 0, 0, 512, 1080); const d = x.getImageData(0, 0, 512, 1080).data, a = (i, j) => d[(j * 512 + i) * 4 + 3];
  const gap = (y, flip) => { const f = (i) => a(flip ? 511 - i : i, y); let i = 60; while (i < 190 && f(i) < 128) i++; while (i < 200 && f(i) >= 128) i++; const from = i; while (i < 210 && f(i) < 128) i++; return i < 210 && i - from > 2 ? (from + i) / 2 : null; };
  const rows = Array.from({ length: 8 }, (_, i) => 440 + i * 30), sides = [false, true].map((flip) => { const l = rows.map((y) => gap(y, flip)), n = l.findIndex((v) => v !== null); if (n < 0 || l.filter((v) => v !== null).length < 3) return null; // higher up the arm touches the body, further down there is none: there the line goes on as it did
    for (let i = n - 1; i >= 0; i--) l[i] = Math.min(186, l[i + 1] + 5); for (let i = n; i < 8; i++) l[i] ??= l[i - 1] - 3; return l; });
  let hand = 640; for (let y = 600; y < 700; y++) if (gap(y, false) !== null || gap(y, true) !== null) hand = y + 2; // as far down as there is something beside the body
  let open = 0; for (const y of [760, 850, 930]) { let n = 0; for (let i = 236; i < 276; i++) if (a(i, y) < 90) n++; if (n > 2) open++; }
  let sy = 0, n = 0; const eye = [0, 0], cnt = [0, 0]; for (let y = 184; y < 232; y++) for (let i = 206; i < 306; i++) { const k = (y * 512 + i) * 4, [r, g, b] = [d[k], d[k + 1], d[k + 2]]; if (b < 175 || r - b > 42 || Math.abs(r - g) > 34) continue; const e = i < 256 ? 0 : 1; if (Math.abs(i - 256) < 8) continue; eye[e] += i; cnt[e]++; sy += y; n++; }
  const eyes = cnt[0] > 14 && cnt[1] > 14 && n < 900 ? [eye[0] / cnt[0], eye[1] / cnt[1], sy / n] : null; return { arms: sides[0] && sides[1] ? sides : null, hand, long: open < 2, eyes };
}
/** pic: the loaded picture; high: how many points of the screen it is high. → draw(pose), null when the phone cannot do it */
export function puppet(canvas, pic, high) {
  const g = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, powerPreference: 'low-power' }); if (!g) return null; const m = measure(pic), k = Math.min(1, high / 1080);
  const made = (t, s) => { const o = g.createShader(t); g.shaderSource(o, s); g.compileShader(o); if (!g.getShaderParameter(o, g.COMPILE_STATUS)) throw new Error(g.getShaderInfoLog(o)); return o; }, P = g.createProgram(); g.attachShader(P, made(g.VERTEX_SHADER, VERT)); g.attachShader(P, made(g.FRAGMENT_SHADER, FRAG)); g.linkProgram(P); g.useProgram(P);
  const u = (n) => g.getUniformLocation(P, n), at = Object.fromEntries(NAMES.map((n) => [n, u(n)])); g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer()); g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), g.STATIC_DRAW); const a = g.getAttribLocation(P, 'a'); g.enableVertexAttribArray(a); g.vertexAttribPointer(a, 2, g.FLOAT, false, 0, 0);
  const t = document.createElement('canvas'); t.width = Math.round(512 * k); t.height = Math.round(1080 * k); const x = t.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(pic, 0, 0, t.width, t.height); // as large as it is shown: then nothing glitters
  g.bindTexture(g.TEXTURE_2D, g.createTexture()); g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, t); for (const [n, v] of [[g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE], [g.TEXTURE_MIN_FILTER, g.LINEAR], [g.TEXTURE_MAG_FILTER, g.LINEAR]]) g.texParameteri(g.TEXTURE_2D, n, v);
  canvas.height = Math.round(high); canvas.width = Math.round((high * BOX[2]) / BOX[3]); g.viewport(0, 0, canvas.width, canvas.height); g.uniform4f(u('box'), ...BOX); g.uniform1f(u('D'), m.long ? 1 : 0); g.uniform1f(u('U'), m.arms ? 1 : 0); g.uniform1f(u('Y'), m.hand); g.uniform3f(u('I'), ...(m.eyes || [0, 0, 0])); if (m.arms) { g.uniform1fv(u('G1'), m.arms[0]); g.uniform1fv(u('G2'), m.arms[1]); }
  return { ...m, draw(pose) { const v = { ...REST, ...pose }; for (const n of NAMES) g.uniform1f(at[n], v[n]); g.clearColor(0, 0, 0, 0); g.clear(g.COLOR_BUFFER_BIT); g.drawArrays(g.TRIANGLE_STRIP, 0, 4); return !g.isContextLost(); }, free() { g.getExtension('WEBGL_lose_context')?.loseContext(); } };
}
