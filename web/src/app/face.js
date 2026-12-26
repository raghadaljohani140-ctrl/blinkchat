// The face filters. Google's face model (MediaPipe, Apache 2.0) finds the face inside the phone and facegl.js draws on it: no picture leaves the phone for this.
import { canvas, cover } from '../shared/picture.js';
import { painter } from './facegl.js';

const HOME = '/face/1/', SIZE = { 'vision.wasm': 13793926, 'face.task': 3758596 }; // a new number when anything in that folder changes: phones keep these files for good
const POINTS = 478, FOV = 1 / Math.tan((63 / 2) * (Math.PI / 180)), T = 16 / 9;

// ---- what has to be fetched first: once, about 6 MB
let kit = null, tried = 0, part = {}; const ears = new Set(), tell = () => { const all = Object.values(SIZE).reduce((a, b) => a + b), p = Object.values(part).reduce((a, b) => a + b, 0) / all; ears.forEach((f) => f(Math.min(0.97, p))); };
async function bytes(name) {
  const r = await fetch(HOME + name); if (!r.ok) throw new Error(`${name} ${r.status}`); const out = new Uint8Array(SIZE[name]); let n = 0; if (!r.body?.getReader) return new Uint8Array(await r.arrayBuffer());
  for (const rd = r.body.getReader(); ;) { const { done, value } = await rd.read(); if (done) break; out.set(value, n); n += value.length; part[name] = n; tell(); } if (n !== out.length) throw new Error(`${name} ${n}`); return out;
}
async function load() {
  part = {}; const [lib, wasm, task, mesh] = await Promise.all([import(/* its own file, only when somebody wants a filter */ HOME + 'vision.mjs' + (tried ? `?${tried}` : '') /* an iPhone does not ask again for one that failed */), bytes('vision.wasm'), bytes('face.task'), fetch(HOME + 'mesh.json').then((r) => r.json())]);
  self.Module = { wasmBinary: wasm }; // it is here already: the loader shall not fetch it again
  const find = await lib.FaceLandmarker.createFromOptions({ wasmLoaderPath: HOME + 'vision_wasm.js', wasmBinaryPath: HOME + 'vision.wasm' }, { baseOptions: { modelAssetBuffer: task, delegate: 'CPU' }, runningMode: 'VIDEO', numFaces: 2, minFaceDetectionConfidence: 0.5, minFacePresenceConfidence: 0.5, minTrackingConfidence: 0.5, outputFacialTransformationMatrixes: true, outputFaceBlendshapes: false });
  return { find, mesh };
}
const able = () => { try { return WebAssembly.validate(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11])); } catch { return false; } }; // iPhones from iOS 16.4 on
export function faceKit(on) {
  if (!able()) return Promise.reject(new Error('فلاتر الوجه تحتاج نظام أحدث. حدّث جوالك (آيفون: iOS 16.4 أو أعلى).')); if (on) ears.add(on);
  kit ||= load().catch((e) => { tried++; console.warn('faces', e); return new Promise((ok) => { setTimeout(ok, 700); }).then(load); }).catch((e) => { tried++; kit = null; console.warn('faces', e); throw new Error('ما قدرنا نجهّز الفلاتر. تأكد من النت وجرّب مرة ثانية.'); }); return kit.finally(() => ears.delete(on));
}
export function dropKit() { const k = kit; kit = null; k?.then((x) => x.find.close()).catch(() => {}); } // it broke: the next one begins anew

// ---- a face, in widths of the picture (see facegl.js), held still without lagging behind: a one-euro filter, as in MediaPipe
const rate = (hz, dt) => { const r = 2 * Math.PI * hz * dt; return r / (r + 1); };
function steady() {
  let x = null, v = null, raw = null, last = 0; return {
    near: (p) => (x ? Math.hypot(p[3] - x[3], p[4] - x[4]) : 9), at: () => last,
    go(p, t) {
      const dt = Math.min(0.2, Math.max(0.004, (t - last) / 1000)); if (!x || t - last > 400) { x = Float32Array.from(p); raw = Float32Array.from(p); v = new Float32Array(p.length); last = t; return x; } last = t;
      const size = Math.max(0.05, Math.hypot(p[234 * 3] - p[454 * 3], p[234 * 3 + 1] - p[454 * 3 + 1], p[234 * 3 + 2] - p[454 * 3 + 2])), a = rate(1, dt), k = 2 * Math.PI * dt, inv = 1 / (size * dt);
      for (let i = 0; i < p.length; i++) { v[i] += a * ((p[i] - raw[i]) * inv - v[i]); raw[i] = p[i]; const r = k * (0.4 + 120 * Math.abs(v[i])); x[i] += (r / (r + 1)) * (p[i] - x[i]); } return x;
    },
  };
}
const at = (p, i) => [p[i * 3], p[i * 3 + 1], p[i * 3 + 2]], gap = (p, i, j) => Math.hypot(p[i * 3] - p[j * 3], p[i * 3 + 1] - p[j * 3 + 1], p[i * 3 + 2] - p[j * 3 + 2]);
// p: its points; m: how MediaPipe says the standard face is turned and placed; focal: of the camera it assumes, in widths of the picture
function known(p, m, focal, mesh) {
  const eyes = [p[263 * 3] - p[33 * 3], p[263 * 3 + 1] - p[33 * 3 + 1]], l = Math.hypot(...eyes) || 1, f = { p, w: gap(p, 234, 454), ax: [eyes[0] / l, eyes[1] / l], mid: [(p[6 * 3] + p[17 * 3]) / 2, (p[6 * 3 + 1] + p[17 * 3 + 1]) / 2], look: [50, 280, 151, 6].flatMap((i) => [p[i * 3], p[i * 3 + 1]]) };
  const s = Math.hypot(m[0], m[1], m[2]) || 1, N = new Float32Array([0, 1, 2, 4, 5, 6, 8, 9, 10].map((i) => m[i] / s)), turn = (v) => [N[0] * v[0] + N[3] * v[1] + N[6] * v[2], N[1] * v[0] + N[4] * v[1] + N[7] * v[2], N[2] * v[0] + N[5] * v[1] + N[8] * v[2]];
  const c = (i) => [mesh.pos[i * 3], mesh.pos[i * 3 + 1], mesh.pos[i * 3 + 2]], cg = (i, j) => { const a = c(i), b = c(j); return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]); }, root = [168, 6].map(c), X = root[0].map((v, i) => (v + root[1][i]) / 2), rx = turn(X), z = rx[2] * s + m[14];
  const cm = (0.5 * gap(p, 33, 263)) / cg(33, 263) + (0.5 * gap(p, 127, 356)) / cg(127, 356), k = (cm * -z) / focal, a = at(p, 168), b = at(p, 6), A = [(((a[0] + b[0]) / 2 - 0.5) * -z) / focal, (-((a[1] + b[1]) / 2 - T / 2) * -z) / focal, z]; // the bridge of the nose is where it is seen
  f.cm = cm; f.turn = turn; f.N = N; f.M = new Float32Array([N[0] * k, N[1] * k, N[2] * k, 0, N[3] * k, N[4] * k, N[5] * k, 0, N[6] * k, N[7] * k, N[8] * k, 0, A[0] - rx[0] * k, A[1] - rx[1] * k, A[2] - rx[2] * k, 1]);
  const n = 1, g = 400; f.S = new Float32Array([2 * focal, 0, 0, 0, 0, (2 * focal) / T, 0, 0, 0, 0, -(g + n) / (g - n), -1, 0, 0, (-2 * g * n) / (g - n), 0]); return f;
}

// ---- the picture on the screen: a canvas over the element that plays the camera, with the filter on it. seen: tells whether there is a face to put it on
export function faceEye({ seen, sorry, lost } = {}) {
  let cv = null, art = null, tools = null, filter = null, v = null, turn = 0, held = [], faces = [], stamp = 0, big = true, cost = 0, count = 0, none = 0, shown = true, failed = 0, W = 1080, H = 1920;
  const told = (x) => { if (x !== shown) { shown = x; seen?.(x); } }, size = (on) => { W = on || !big ? 720 : 1080; H = (W * 16) / 9; };
  const find = (t) => {
    const w = v.videoWidth, h = v.videoHeight, [cx, cy, cw, ch] = art.crop(), t0 = performance.now(); if (cost > 48 && count % 2 && faces.length) { count++; return; } // a slow phone looks at every second picture
    stamp = Math.max(stamp + 1, Math.round(t)); let r; try { r = tools.find.detectForVideo(v, stamp); failed = 0; } catch (e) { if (++failed > 5) throw e; return; }
    cost += (performance.now() - t0 - cost) * (count++ < 8 ? 0.3 : 0.06); const wide = cw * w, tall = ch * h, focal = (FOV * h) / 2 / wide, free = [...held]; faces = [];
    (r.faceLandmarks || []).forEach((l, i) => { const p = new Float32Array(POINTS * 3), m = r.facialTransformationMatrixes?.[i]?.data; if (!m || l.length < POINTS) return; for (let j = 0; j < POINTS; j++) { p[j * 3] = (l[j].x - cx) / cw; p[j * 3 + 1] = ((l[j].y - cy) / ch) * (tall / wide); p[j * 3 + 2] = (l[j].z * w) / wide; }
      let s = free.filter((q) => q.near(p) < gap(p, 234, 454) * 0.8).sort((a, b) => a.near(p) - b.near(p))[0]; if (s) free.splice(free.indexOf(s), 1); else held.push((s = steady())); faces.push(known(s.go(p, t), m, focal, tools.mesh)); });
    held = held.filter((q) => t - q.at() < 700); if (faces.length) { none = 0; told(true); } else { none ||= t; if (t - none > 1200) told(false); }
  };
  const paint = (t = performance.now()) => { if (!v?.videoWidth || !art || art.lost()) return false; art.size(W, H); art.take(v, v.videoWidth, v.videoHeight, !!(filter && (filter.skin || filter.wear || filter.look))); if (filter) find(t); art.draw(filter ? faces : [], filter, t); return true; };
  const run = (my) => {
    let last = 0, idle = 0; const step = () => { if (my !== turn) return; if (art.lost()) { turn++; lost?.(); return; } const t = performance.now(); if (!v.requestVideoFrameCallback && t - last < 27) { again(); return; } last = t; idle = 0; try { paint(t); } catch (e) { turn++; sorry?.(e); return; } if (big && cost > 34 && count > 40) { big = false; if (W > 720) size(); } again(); };
    const again = () => { if (v.requestVideoFrameCallback) v.requestVideoFrameCallback(step); else requestAnimationFrame(step); }, dog = setInterval(() => { if (my !== turn) clearInterval(dog); else if (++idle > 2 && v.readyState >= 2 && !document.hidden) { idle = 0; step(); } }, 300); again(); // some phones forget to say that there is a new picture
  };
  return {
    on(canvas, video, kit) { if (cv === canvas && art?.lost()) { lost?.(); return; } if (cv !== canvas) { art?.end(); cv = canvas; art = painter(cv, kit.mesh); if (!art) throw new Error('جوالك ما يدعم الفلاتر'); } v = video; tools = kit; failed = 0; size(); held = []; faces = []; filter?.skin?.forEach((s) => art.hair(s.src)); cv.info = this.info; /* for the tests: how long it takes to look */ run(++turn); },
    off() { turn++; v = null; held = []; faces = []; none = 0; told(true); },
    set(f) { filter = f; f?.skin?.forEach((s) => art?.hair(s.src)); if (!f) told(true); },
    still(w, h, mirror) { if (!art || !v) return null; const a = W, b = H; W = w; H = h; const ok = paint(), c = ok && canvas(w, h); if (c) cover(c.getContext('2d'), cv, w, h, mirror); W = a; H = b; if (ok) { art.size(W, H); art.draw(filter ? faces : [], filter, performance.now()); } return c || null; },
    film(on) { size(on); return !!art && paint(); }, // a film is recorded at 720 × 1280
    stream: () => cv.captureStream(30), info: () => ({ cost: Math.round(cost * 10) / 10, count, faces: faces.length, W, big }), end() { turn++; art?.end(); art = null; cv = null; },
  };
}
export { at, gap };
