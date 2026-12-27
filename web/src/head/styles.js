// What can be worn on the head, as guides (see hair.js). A hair style: guides, layers of locks, and how the sides are cut.
import { clamp, smooth } from './shape.js'; import { bake, depth, dice, fuzz, ground, guide, heap, hull, laid, locks, region, roots } from './hair.js';

const SIDE = guide([[0, 60, 0, 0, -1, 1, 0], [58, 25, 0, -0.55, -0.6, 1, 0], [62, 0, 0, -1, 0.12, 1, 0], [90, 35, 0, -0.55, -0.85, 1, 0], [115, 10, 0, -0.8, -0.5, 1, 0], [125, -25, -0.1, -1, -0.1, 1, 0], [160, 10, 0, -1, -0.1, 1, 0], [180, -30, 0, -1, 0, 1, 0], [180, 60, 0, -0.6, -1, 1, 0]], { reach: 20 });
/** where long hair begins, by the angle round the head: [front, side, back] */
const edge = ([f, s, b]) => (th) => { const a = Math.abs(th); return a < 40 ? f : a < 75 ? f + (s - f) * smooth(a, 40, 75) : a < 115 ? s : s + (b - s) * smooth(a, 115, 160); };
export const TOPS = {
  sweep: { name: 'سحبة', from: [33, 26, 10], fade: [-0.1, 1.7, 0.95], n: [95, 150, 8], wide: [1.05, 0.62], mirror: false, lean: 0.7, wave: [0.42, 8],
    hero: [ // from the parting on the left across the forehead to the right temple
      [1.15, [27, 40, 0], [18, 48, 2.5], [2, 48, 3.3], [-15, 43, 3], [-32, 37, 2.4], [-46, 28, 1.7], [-52, 20, 1.5]], [1.1, [30, 45, 0], [20, 54, 2.9], [2, 55, 3.8], [-17, 50, 3.6], [-36, 43, 3], [-52, 33, 2.4], [-60, 24, 2.2]], [1, [23, 36, 0], [13, 41, 1.7], [-1, 41, 2.3], [-15, 37, 2.1], [-28, 31, 1.7], [-38, 24, 1.4], [-40, 18, 1.5]],
      [1.1, [30, 52, 0], [18, 62, 3], [-4, 64, 4], [-28, 59, 3.9], [-50, 50, 3.3], [-66, 38, 2.6], [-72, 28, 2.4]], [1.05, [28, 60, 0], [10, 72, 3], [-28, 74, 4], [-58, 66, 3.7], [-76, 54, 3], [-86, 42, 2.2]],
      [0.9, [33, 38, 0], [38, 46, 1.9], [47, 47, 2.4], [58, 42, 2.1], [68, 34, 1.5], [76, 28, 1.1]], [0.95, [32, 46, 0], [41, 55, 2.3], [56, 56, 2.8], [72, 49, 2.4], [84, 40, 1.8], [92, 32, 1.3]], [0.95, [30, 56, 0], [44, 67, 2.4], [70, 67, 3], [92, 57, 2.6], [106, 46, 1.9], [114, 37, 1.4]] ],
    guides: [[0, 36, -1, 0.35, 0.05, 8, 1.8], [-20, 36, -1, 0, 0, 7, 1.8], [-42, 33, -0.4, -0.45, -0.6, 5, 1.3], [18, 37, -0.9, 0.6, 0, 8, 2], [32, 37, 0.5, 0.4, -0.6, 6, 1.6], [48, 30, 0.25, -0.05, -1, 5.5, 1.1], [0, 62, -0.8, 0, -0.45, 8, 2.4], [-90, 58, -0.35, -0.5, -0.75, 5.8, 1.9, 0.9], [90, 58, 0.3, -0.35, -1, 5.8, 1.9, 0.9], [180, 74, -0.25, -0.2, -1, 6, 2.1, 0.85], [180, 44, 0, -1, -0.15, 5.4, 1.4, 0.66], [140, 40, -0.35, -0.9, -0.4, 5, 1.3, 0.66], [-140, 40, 0.35, -0.9, -0.4, 5, 1.3, 0.66], [90, 28, 0, -0.3, -1, 4.6, 0.8, 0.75], [-90, 28, 0, -0.3, -1, 4.6, 0.8, 0.75], [180, 15, 0, -1, 0, 4, 0.7, 0.55]] },
};
/** all that grows on a head: { shade, fuzz } for the skin, { hair, beard } to hang on it */
export function grow(d, P, o) {
  const g = ground(d), R = hull(d, P), r = dice(o.seed || 7), S = TOPS[o.top], out = { fuzz: [], shade: null, hair: null, beard: null }, hair = o.hair || '#2a1b14';
  if (S) {
    const from = edge(S.from), top = new Float32Array(d.n), cut = new Float32Array(d.n), [f0, f1, burn] = S.fade; for (let i = 0; i < d.n; i++) { const e = g.ear[i] ? -1 : g.e[i], b = from(g.th[i]), a = Math.abs(g.th[i]); top[i] = e > 0.02 ? smooth(g.ph[i], b - 1.5, b + 2) : 0; cut[i] = Math.max(top[i], a < 68 && g.ph[i] < 24 ? smooth(e, -0.12, 0.3) * burn * smooth(g.ph[i], -17, -11) : smooth(e, f0, f1)); }
    const F = guide(S.guides, S), p = heap(); if (S.hero) laid(p, { R }, S.hero, { kids: 6, root: 0.5, point: 0.5, fray: 0.5, split: 0.3 }, r); const at = (k, l, h) => (z) => { const q = F(z); return { ...q, l: q.l * l, h: q.h * h }; }, W = { wave: S.wave, lean: S.lean, rise: S.rise ?? 0.3, dip: S.dip ?? 0.3, vary: S.vary ?? 0.45, stray: S.stray ?? 0.12, root: 0.4, curl: S.curl, roll: S.roll, twist: S.twist }, D = (v) => top[v];
    locks(p, { R }, roots(d, P, S.n[0], D, 1.1, r), { ...W, field: at(0, 1, 1), wide: S.wide[0], kids: S.kids ?? 6, steps: S.steps ?? 14 }, r); locks(p, { R }, roots(d, P, 70, (v) => (Math.abs(g.th[v]) < 52 && g.e[v] > 0 && g.e[v] < 0.9 ? top[v] : 0), 0.7, r), { ...W, field: at(1, 0.85, 0.85), wide: 0.7, kids: 4, root: 0.25, steps: 12, sides: 5 }, r); locks(p, { R }, roots(d, P, S.n[1], D, 0.7, r), { ...W, field: at(1, 0.6, 0.55), wide: S.wide[1], kids: 3, stray: 0.24, steps: 9, sides: 5 }, r); if (S.n[2]) locks(p, { R }, roots(d, P, S.n[2], D, 1.5, r), { ...W, field: at(2, 0.92, 1.16), wide: 0.12, kids: 1, wave: [0.6, 4.5], stray: 0.4 }, r);
    // the cut sides: many small ones that lie close
    const low = (v) => (Math.abs(g.th[v]) < 70 && g.ph[v] < 24 ? 0 : (1 - top[v]) * smooth(cut[v], 0.6, 1)); locks(p, { R }, roots(d, P, 700, low, 0.26, r), { field: (z) => { const q = SIDE(z); return { v: q.v, l: 1.3, h: 0.1, w: 1 }; }, wide: 0.1, kids: 1, steps: 3, sides: 3, vary: 0.6, stray: 0.16, rise: 0.5, dip: 1, fine: 1 }, r);
    out.hair = bake(depth(p, R)); out.shade = cut.map((v, i) => clamp(Math.max(top[i], v ** 1.4 * 0.9))); out.fuzz.push({ list: fuzz(d, P, 14000, (v) => cut[v] * (1 - top[v] * 0.7), SIDE, { len: 0.7, wide: 0.036 }, r), col: hair, a: 0.78 });
  }
  return out;
}
