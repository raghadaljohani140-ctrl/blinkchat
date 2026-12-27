// The looks for a face. Google's face model (MediaPipe, Apache 2.0) finds the face inside the phone and facegl.js draws on it: no picture leaves the phone for this.
import { canvas, cover } from '../shared/picture.js';
import { painter } from './facegl.js';
import { maskKit } from './mask.js';
import { SCENES, place } from './scenes.js';

const HOME = '/face/1/', SIZE = { 'vision.wasm': 13793926, 'face.task': 3758596 }; // a new number when anything in that folder changes: phones keep these files for good
const POINTS = 478;

// ---- what has to be fetched first: once, about 6 MB
let kit = null, tried = 0, part = {}; const ears = new Set(), tell = () => { const all = Object.values(SIZE).reduce((a, b) => a + b), p = Object.values(part).reduce((a, b) => a + b, 0) / all; ears.forEach((f) => f(Math.min(0.97, p))); };
async function bytes(name) {
  const r = await fetch(HOME + name); if (!r.ok) throw new Error(`${name} ${r.status}`); const out = new Uint8Array(SIZE[name]); let n = 0; if (!r.body?.getReader) return new Uint8Array(await r.arrayBuffer());
  for (const rd = r.body.getReader(); ;) { const { done, value } = await rd.read(); if (done) break; out.set(value, n); n += value.length; part[name] = n; tell(); } if (n !== out.length) throw new Error(`${name} ${n}`); return out;
}
async function load() {
  part = {}; const [lib, wasm, task] = await Promise.all([import(/* its own file, only when somebody wants a filter */ HOME + 'vision.mjs' + (tried ? `?${tried}` : '') /* an iPhone does not ask again for one that failed */), bytes('vision.wasm'), bytes('face.task')]);
  self.Module = { wasmBinary: wasm }; // it is here already: the loader shall not fetch it again
  const find = await lib.FaceLandmarker.createFromOptions({ wasmLoaderPath: HOME + 'vision_wasm.js', wasmBinaryPath: HOME + 'vision.wasm' }, { baseOptions: { modelAssetBuffer: task, delegate: 'CPU' }, runningMode: 'VIDEO', numFaces: 2, minFaceDetectionConfidence: 0.5, minFacePresenceConfidence: 0.5, minTrackingConfidence: 0.5, outputFacialTransformationMatrixes: false, outputFaceBlendshapes: false });
  return { find };
}
const able = () => { try { return WebAssembly.validate(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11])); } catch { return false; } }; // iPhones from iOS 16.4 on
export function faceKit(on) {
  if (!able()) return Promise.reject(new Error('فلاتر الوجه تحتاج إلى نظام أحدث. حدّث جوالك (آيفون: iOS 16.4 أو أعلى).')); if (on) ears.add(on);
  kit ||= load().catch((e) => { tried++; console.warn('faces', e); return new Promise((ok) => { setTimeout(ok, 700); }).then(load); }).catch((e) => { tried++; kit = null; console.warn('faces', e); throw new Error('تعذّر تجهيز الفلاتر. تأكد من اتصالك وحاول مرة أخرى.'); }); return kit.finally(() => ears.delete(on));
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
const gap = (p, i, j) => Math.hypot(p[i * 3] - p[j * 3], p[i * 3 + 1] - p[j * 3 + 1], p[i * 3 + 2] - p[j * 3 + 2]);
// p: its points; w: how wide it is; ax: from one eye to the other; mid: its middle; look: where its skin is seen best
export const known = (p) => { const e = [p[263 * 3] - p[33 * 3], p[263 * 3 + 1] - p[33 * 3 + 1]], l = Math.hypot(...e) || 1; return { p, w: gap(p, 234, 454), ax: [e[0] / l, e[1] / l], mid: [(p[6 * 3] + p[17 * 3]) / 2, (p[6 * 3 + 1] + p[17 * 3 + 1]) / 2], look: [50, 280, 151, 6].flatMap((i) => [p[i * 3], p[i * 3 + 1]]) }; };

// ---- the picture on the screen: a canvas over the element that plays the camera, with the look on it
export function faceEye({ sorry, lost, note } = {}) {
  let cv = null, art = null, tools = null, filter = null, worn = null, play = null, since = 0, front = false, v = null, turn = 0, held = [], faces = [], big = true, cost = 0, count = 0, failed = 0, W = 1080, H = 1920;
  const size = (on) => { W = on || !big ? 720 : 1080; H = (W * 16) / 9; };
  const find = (t) => {
    const w = v.videoWidth, h = v.videoHeight, [cx, cy, cw, ch] = art.crop(), t0 = performance.now(); if (cost > 48 && count % 2 && faces.length) { count++; return; } // a slow phone looks at every second picture
    tools.stamp = Math.max((tools.stamp || 0) + 1, Math.round(t)); let r; try { r = tools.find.detectForVideo(v, tools.stamp); failed = 0; } catch (e) { if (++failed > 5) throw e; return; }
    cost += (performance.now() - t0 - cost) * (count++ < 8 ? 0.3 : 0.06); const wide = cw * w, tall = ch * h, free = [...held]; faces = [];
    (r.faceLandmarks || []).forEach((l) => { const p = new Float32Array(POINTS * 3); if (l.length < POINTS) return; for (let j = 0; j < POINTS; j++) { p[j * 3] = (l[j].x - cx) / cw; p[j * 3 + 1] = ((l[j].y - cy) / ch) * (tall / wide); p[j * 3 + 2] = (l[j].z * w) / wide; }
      let s = free.filter((q) => q.near(p) < gap(p, 234, 454) * 0.8).sort((a, b) => a.near(p) - b.near(p))[0]; if (s) free.splice(free.indexOf(s), 1); else held.push((s = steady())); faces.push(known(s.go(p, t))); });
    held = held.filter((q) => t - q.at() < 700);
  };
  let last = [], lastT = 0; // a picture with a room of its own (mask.js, place) does not open and close when the face is missed for a moment
  const turned = () => front && !!play?.words, draw = (t) => { if (faces.length) { last = faces; lastT = t; } const seen = worn?.m.place && !faces.length && t - lastT < 1200 ? last : faces; art.draw(filter ? seen : [], filter, worn); if (!play) return; const f = (worn?.m.place && seen.length && worn.placed) || faces.reduce((a, b) => (a && a.w >= b.w ? a : b), null), m = turned(); if (f && !since) since = t; art.scene(f ? play.frame(place(f, m), (t - since) / 1000) : [], m, play.tone); }, show = () => cv?.classList.toggle('plain', turned());
  // in a picture with a room of its own the face must be where it was found: a slow phone leaves out a picture there, and not only the looking
  const paint = (t = performance.now()) => { if (!v?.videoWidth || !art || art.lost()) return false; if (worn?.m.place && cost > 48 && count % 2 && faces.length) { count++; return true; } art.size(W, H); art.take(v, v.videoWidth, v.videoHeight, !!filter?.look); if (filter) find(t); draw(t); return true; };
  const run = (my) => {
    let last = 0, idle = 0; const step = () => { if (my !== turn) return; if (art.lost()) { turn++; lost?.(); return; } const t = performance.now(); if (!v.requestVideoFrameCallback && t - last < 27) { again(); return; } last = t; idle = 0; try { paint(t); } catch (e) { turn++; sorry?.(e); return; } if (big && cost > 34 && count > 40) { big = false; if (W > 720) size(); } again(); };
    const again = () => { if (v.requestVideoFrameCallback) v.requestVideoFrameCallback(step); else requestAnimationFrame(step); }, dog = setInterval(() => { if (my !== turn) clearInterval(dog); else if (++idle > 2 && v.readyState >= 2 && !document.hidden) { idle = 0; step(); } }, 300); again(); // some phones forget to say that there is a new picture
  };
  return {
    on(canvas, video, kit) { if (cv === canvas && art?.lost()) { lost?.(); return; } if (cv !== canvas) { art?.end(); cv = canvas; art = painter(cv); if (!art) throw new Error('جوالك لا يدعم الفلاتر'); } v = video; tools = kit; failed = 0; size(); held = []; faces = []; cv.info = this.info; show(); /* for the tests: how long it takes to look */ run(++turn); },
    off() { turn++; v = null; held = []; faces = []; },
    set(f, she) { if (f === filter) return; filter = f; worn = null; play = f?.scene ? SCENES[f.scene](she) : null; since = 0; show(); if (f?.mask) maskKit(f.mask).then((o) => { if (filter === f) worn = o; }, (e) => { if (filter === f) note?.(e); }); },
    still(w, h, mirror) { if (!art || !v) return null; const a = W, b = H; W = w; H = h; count += count % 2; /* a slow phone leaves out every second look: never the one for a photo */ const ok = paint(), c = ok && canvas(w, h); if (c) cover(c.getContext('2d'), cv, w, h, mirror && !turned()); W = a; H = b; if (ok) { art.size(W, H); draw(performance.now()); } return c || null; },
    again() { if (play) { play.again(); since = 0; } }, side(s) { front = s === 'user'; show(); }, // the lots are drawn anew; which camera it is
    film(on) { size(on); if (on) this.again(); return !!art && paint(); }, // a film is recorded at 720 × 1280
    stream: () => cv.captureStream(30), info: () => ({ cost: Math.round(cost * 10) / 10, count, faces: faces.length, W, big }), end() { turn++; art?.end(); art = null; cv = null; },
  };
}

/** For the games that are played with the face: where it is and what it does, on a board 1080 wide. look() gives what it saw last as long as the camera has no new picture, and nothing when nobody is there */
export function faceWatch(kit) {
  let held = steady(), was = -1, seen = null, last = 0; const far = (l, i, j) => Math.hypot(l[i].x - l[j].x, (l[i].y - l[j].y) * far.k);
  return { look(v, mirror) {
    if (!v?.videoWidth || v.readyState < 2) return null; if (v.currentTime === was) return seen; was = v.currentTime; const t = performance.now(), w = v.videoWidth, h = v.videoHeight, cw = Math.min(w, (h * 9) / 16), ch = (cw * 16) / 9, x0 = (w - cw) / 2, y0 = (h - ch) / 2; kit.stamp = Math.max((kit.stamp || 0) + 1, Math.round(t)); const r = kit.find.detectForVideo(v, kit.stamp);
    far.k = h / w; const l = (r.faceLandmarks || []).filter((q) => q.length >= POINTS).sort((a, b) => far(b, 234, 454) - far(a, 234, 454))[0]; if (!l) { if (t - last > 350) seen = null; return seen; } last = t; const p = new Float32Array(POINTS * 3); for (let j = 0; j < POINTS; j++) { p[j * 3] = (l[j].x * w - x0) / cw; p[j * 3 + 1] = (l[j].y * h - y0) / cw; p[j * 3 + 2] = (l[j].z * w) / cw; }
    const q = held.go(p, t), at = (...i) => { const x = i.reduce((s, k) => s + q[k * 3], 0) / i.length, y = i.reduce((s, k) => s + q[k * 3 + 1], 0) / i.length; return [(mirror ? 1 - x : x) * 1080, y * 1080]; }, a = at(33, 133), b = at(263, 362), [left, right] = a[0] < b[0] ? [a, b] : [b, a];
    seen = { nose: at(4), mouth: at(13, 14), top: at(10), chin: at(152), left, right, w: gap(q, 234, 454) * 1080, roll: Math.atan2(right[1] - left[1], right[0] - left[0]), open: far(l, 13, 14) / Math.max(1e-6, far(l, 78, 308)), eyes: ((far(l, 159, 145) + far(l, 158, 153)) / 2 / far(l, 33, 133) + (far(l, 386, 374) + far(l, 385, 380)) / 2 / far(l, 263, 362)) / 2 }; return seen; // eyes and mouth as they are in this picture: a wink is over before anything smoothed has followed it
  } };
}
