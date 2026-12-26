// The face filters themselves. bend: ovals of the face that swell or move, [middle, half width, half height, right, down, swell across, swell down] in the face's own directions;
// skin: hair or freckles that lie on it; eyes: their colour; wear: glasses. Sizes are in widths of the face, so a filter fits near and far.
import { at } from './face.js';

const mix = (p, ...i) => { const s = [0, 0, 0]; for (const k of i) { const q = at(p, k); s[0] += q[0]; s[1] += q[1]; s[2] += q[2]; } return s.map((v) => v / i.length); };
const off = (f, c, x, y) => [c[0] + (f.ax[0] * x - f.ax[1] * y) * f.w, c[1] + (f.ax[1] * x + f.ax[0] * y) * f.w, c[2]];
const swell = (f, c, rx, ry, sx, sy = sx) => [c, rx * f.w, ry * f.w, 0, 0, sx, sy], move = (f, c, rx, ry, x, y) => [c, rx * f.w, ry * f.w, x * f.w, y * f.w, 0], both = (f, i, j, rx, ry, x, y) => [move(f, at(f.p, i), rx, ry, -x, y), move(f, at(f.p, j), rx, ry, x, y)];
const H = '/face/1/';
const SHADES = { a: 2.78, b: 2.2, n: 3.1, flare: 0.07, lift: 0.22, thick: 0.42, brow: 0.35, depth: 0.24, side: 0.27, bridge: 0.26, z: 5.95, rim: [0.05, 0.045, 0.05, 0.12], tint: [0.035, 0.035, 0.05, 0.9] };

// What people see: the face a little better, nothing laid over it (beauty.js). How much of each, from 0 to 1
export const LOOKS = [
  { k: 'plain', name: 'طبيعي', look: { smooth: 0.55, even: 0.25, light: 0.22, eyes: 0.25, under: 0.45 } },
  { k: 'soft', name: 'ناعم', look: { smooth: 0.78, even: 0.45, light: 0.35, eyes: 0.3, under: 0.6 } },
  { k: 'glow', name: 'إشراقة', look: { smooth: 0.65, even: 0.4, light: 0.6, eyes: 0.55, under: 0.7, warm: 0.7 } },
  { k: 'touch', name: 'مكياج خفيف', look: { smooth: 0.65, even: 0.4, light: 0.35, eyes: 0.4, under: 0.65, lips: 0.42, rouge: [0.74, 0.31, 0.34], blush: 0.42, line: 0.6 } },
  { k: 'peach', name: 'خوخي', look: { smooth: 0.65, even: 0.4, light: 0.45, eyes: 0.4, under: 0.65, lips: 0.45, rouge: [0.86, 0.42, 0.33], blush: 0.5, line: 0.35, warm: 0.4 } },
];

// The first ones: beards, glasses, bent faces. They are not shown any more
export const FACES = [
  { k: 'beard', name: 'دقن كثيف', skin: [{ src: H + 'beard.webp', hang: 2.6 }] },
  { k: 'short', name: 'دقن خفيف', skin: [{ src: H + 'short.webp', hang: 2.6 }] },
  { k: 'goatee', name: 'سكسوكة', skin: [{ src: H + 'goatee.webp', hang: 2.6 }] },
  { k: 'tash', name: 'شنب', skin: [{ src: H + 'tash.webp' }] },
  { k: 'curl', name: 'شنب مبروم', skin: [{ src: H + 'curl.webp' }] },
  { k: 'old', name: 'شايب', skin: [{ src: H + 'beard.webp', hang: 2.6, tint: [0.8, 0.79, 0.77, 0.96] }] },
  { k: 'brows', name: 'حواجب كثيفة', skin: [{ src: H + 'brows.webp' }] },
  { k: 'boss', name: 'فخم', skin: [{ src: H + 'beard.webp', hang: 2.6 }], wear: SHADES },
  { k: 'shades', name: 'نظارة شمسية', wear: SHADES },
  { k: 'gold', name: 'نظارة طيار', wear: { a: 2.75, b: 2.0, n: 2.5, flare: 0.1, drop: 0.22, thick: 0.13, depth: 0.09, side: 0.09, twin: 0.62, bridge: 0.07, arch: 0.12, nose: 0.3, arm: 0.6, rim: [0.72, 0.5, 0.18, 0.55], tint: [0.1, 0.075, 0.05, 0.78] } },
  { k: 'specs', name: 'نظارة نظر', wear: { a: 2.45, b: 2.35, n: 2, thick: 0.17, depth: 0.12, side: 0.1, bridge: 0.09, arch: 0.36, nose: 0.3, arm: 0.35, rim: [0.1, 0.09, 0.1, 0.35], tint: [0.8, 0.85, 0.9, 0.05] } },
  { k: 'bigeyes', name: 'عيون كبيرة', bend: (f) => [[33, 133, 159, 145], [263, 362, 386, 374]].map((e) => swell(f, mix(f.p, ...e), 0.23, 0.22, 0.44)) },
  { k: 'bigmouth', name: 'فم كبير', bend: (f) => [swell(f, mix(f.p, 13, 14), 0.42, 0.33, 0.45)] },
  { k: 'bignose', name: 'خشم كبير', bend: (f) => [swell(f, mix(f.p, 1, 4), 0.27, 0.28, 0.48)] },
  { k: 'baby', name: 'بيبي', bend: (f) => [swell(f, mix(f.p, 9, 151), 0.62, 0.42, 0.1, 0.16), ...[[33, 133, 159, 145], [263, 362, 386, 374]].map((e) => swell(f, mix(f.p, ...e), 0.23, 0.22, 0.32)), swell(f, mix(f.p, 1, 2), 0.26, 0.27, -0.3), swell(f, mix(f.p, 13, 14), 0.32, 0.24, -0.2), move(f, mix(f.p, 152), 0.6, 0.34, 0, -0.075), ...[50, 280].map((i) => swell(f, mix(f.p, i, i === 50 ? 192 : 416), 0.26, 0.26, 0.16))] },
  { k: 'sad', name: 'زعلان', bend: (f) => [...both(f, 61, 291, 0.19, 0.18, 0.012, 0.075), move(f, mix(f.p, 13, 14), 0.24, 0.17, 0, -0.035), ...both(f, 107, 336, 0.15, 0.16, -0.012, -0.05), ...both(f, 46, 276, 0.17, 0.17, 0.004, 0.05), ...both(f, 33, 263, 0.13, 0.12, 0, 0.03)] },
  { k: 'glad', name: 'ابتسامة عريضة', bend: (f) => [...both(f, 61, 291, 0.25, 0.22, 0.075, -0.05), move(f, mix(f.p, 17), 0.32, 0.17, 0, 0.02), ...both(f, 50, 280, 0.2, 0.18, 0.012, -0.03)] },
  { k: 'cross', name: 'معصّب', bend: (f) => [...both(f, 107, 336, 0.16, 0.17, -0.02, 0.055), ...both(f, 105, 334, 0.14, 0.13, 0, -0.025), ...both(f, 61, 291, 0.17, 0.15, -0.015, 0.04), swell(f, mix(f.p, 1), 0.2, 0.17, 0.18)] },
  { k: 'tiny', name: 'ملامح صغيرة', bend: (f) => [swell(f, off(f, mix(f.p, 6, 2), 0, 0.02), 0.52, 0.62, -0.42)] },
  { k: 'long', name: 'وجه طويل', bend: (f) => [swell(f, mix(f.p, 2), 0.95, 1.1, 0.02, 0.34)] },
  { k: 'wide', name: 'وجه عريض', bend: (f) => [swell(f, mix(f.p, 2), 1.05, 1.05, 0.3, 0)] },
  { k: 'bighead', name: 'راس كبير', bend: (f) => [swell(f, off(f, mix(f.p, 6), 0, -0.05), 1.05, 1.15, 0.34)] },
  { k: 'blue', name: 'عيون زرقا', eyes: [[0.33, 0.57, 0.82], [0.6, 0.76, 0.84]] },
  { k: 'green', name: 'عيون خضرا', eyes: [[0.34, 0.56, 0.36], [0.68, 0.66, 0.36]] },
  { k: 'honey', name: 'عيون عسلية', eyes: [[0.7, 0.45, 0.17], [0.88, 0.64, 0.27]] },
  { k: 'grey', name: 'عيون رمادية', eyes: [[0.52, 0.56, 0.6], [0.72, 0.74, 0.74]] },
  { k: 'freckles', name: 'نمش', skin: [{ src: H + 'freckles.webp', lit: 0.8 }] },
];
export const faceOf = (k) => LOOKS.find((f) => f.k === k) || FACES.find((f) => f.k === k) || null;
