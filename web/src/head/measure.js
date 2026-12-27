// The scan: from the points of all accepted moments to the numbers of a face.
import { solve } from './solve.js'; import { spot } from './shape.js';
const EX = ['jawOpen', 'mouthSmile_L', 'mouthSmile_R', 'mouthFrown_L', 'mouthFrown_R', 'mouthPucker', 'mouthPress_L', 'mouthPress_R', 'browInnerUp_L', 'browInnerUp_R', 'browDown_L', 'browDown_R', 'browOuterUp_L', 'browOuterUp_R', 'eyeBlink_L', 'eyeBlink_R', 'eyeWide_L', 'eyeWide_R', 'eyeSquint_L', 'eyeSquint_R'], N = 468;
/** the face model at the points of the tracker only */
export function points(d) {
  return (d.points ||= (() => { const X = new Float64Array(N * 3), B = new Float32Array(d.k * N * 3), E = new Float32Array(EX.length * N * 3), put = (to, o, from, s) => { for (let i = 0; i < N; i++) { const q = spot(d, from, i); for (let c = 0; c < 3; c++) to[o + i * 3 + c] = q[c] * s; } }; put(X, 0, d.V, 1); for (let j = 0; j < d.k; j++) put(B, j * N * 3, d.I.subarray(j * d.n * 3, (j + 1) * d.n * 3), d.Is ? d.Is[j] : 1); EX.forEach((x, j) => { const o = d.names.indexOf(x); put(E, j * N * 3, d.E.subarray(o * d.n * 3, (o + 1) * d.n * 3), d.Es ? d.Es[o] : 1); }); return { n: N, X, B, k: d.k, E, e: EX.length, tri: d.mtri.flat(), sure: new Float32Array(N).fill(1) }; })());
}
/** p: the tracker's points of one picture (0..1 each way), w, h: its size. Upright, in heights of the picture, the middle is 0 */
export const flat = (p, w, h) => { const o = new Float64Array(N * 2); for (let i = 0; i < N; i++) { o[i * 2] = ((p[i].x - 0.5) * w) / h; o[i * 2 + 1] = 0.5 - p[i].y; } return o; };
/** views: [{ P, w }]. The tracker makes every face a little more average than it is; what it takes away was learned from heads that are known exactly (d.M) */
export function measure(d, views, { f } = {}) { const t = performance.now(), s = solve(points(d), views, { f: f || 1.0 }), a = new Array(d.M[0].length).fill(0); for (let i = 0; i < s.a.length; i++) for (let j = 0; j < a.length; j++) a[j] += s.a[i] * d.M[i][j]; return { a: a.map((v, j) => Math.max(-3.2, Math.min(3.2, v + d.M[s.a.length][j]))), f: s.f, views: s.views, ms: Math.round(performance.now() - t) }; }
