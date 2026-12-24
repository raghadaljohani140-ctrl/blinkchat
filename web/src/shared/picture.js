// Everything that happens to a photo or video on the phone before it is uploaded.
import { upload } from './api.js';
export const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = Math.round(w); c.height = Math.round(h); return c; };
export const toBlob = (c, type = 'image/jpeg', q = 0.86) => new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('ما قدرنا نجهز الصورة'))), type, q));
export async function bitmap(file) { try { return await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch { const u = URL.createObjectURL(file); try { const i = new Image(); i.src = u; await i.decode(); return i; } catch { throw new Error('الصورة غير مدعومة'); } finally { setTimeout(() => URL.revokeObjectURL(u), 4000); } } }
export const size = (x) => [x.videoWidth || x.naturalWidth || x.width, x.videoHeight || x.naturalHeight || x.height];
export function cover(ctx, src, W, H, flip) { const [w, h] = size(src), k = Math.max(W / w, H / h); ctx.save(); if (flip) { ctx.translate(W, 0); ctx.scale(-1, 1); } ctx.drawImage(src, (W - w * k) / 2, (H - h * k) / 2, w * k, h * k); ctx.restore(); }
// a picture from the gallery on a tall page: filling it, or whole over a soft enlarged copy of itself
export function fitTall(src, W = 1080, H = 1920, fill = false) { const c = canvas(W, H), x = c.getContext('2d'), [w, h] = size(src), r = w / h; if (fill || Math.abs(r - W / H) < 0.02) cover(x, src, W, H); else { const s = canvas(27, 48); cover(s.getContext('2d'), src, 27, 48); x.imageSmoothingQuality = 'high'; x.drawImage(s, -60, -100, W + 120, H + 200); x.fillStyle = 'rgba(0,0,0,.28)'; x.fillRect(0, 0, W, H); const k = Math.min(W / w, H / h); x.drawImage(src, (W - w * k) / 2, (H - h * k) / 2, w * k, h * k); } return c; }

// the same colours as the CSS filters of the preview, written into the picture itself (canvas filters do not exist on iPhones)
function matrix(list) {
  let m = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0]; const mul = (a, b) => { const o = []; for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) o.push(a[r * 4] * b[c] + a[r * 4 + 1] * b[4 + c] + a[r * 4 + 2] * b[8 + c] + (c === 3 ? a[r * 4 + 3] : 0)); return o; };
  for (const [f, v] of list) { let k;
    if (f === 'brightness') k = [v, 0, 0, 0, 0, v, 0, 0, 0, 0, v, 0]; else if (f === 'contrast') { const t = 127.5 * (1 - v); k = [v, 0, 0, t, 0, v, 0, t, 0, 0, v, t]; } else if (f === 'saturate') k = [0.213 + 0.787 * v, 0.715 - 0.715 * v, 0.072 - 0.072 * v, 0, 0.213 - 0.213 * v, 0.715 + 0.285 * v, 0.072 - 0.072 * v, 0, 0.213 - 0.213 * v, 0.715 - 0.715 * v, 0.072 + 0.928 * v, 0];
    else if (f === 'grayscale') { const s = 1 - v; k = [0.2126 + 0.7874 * s, 0.7152 - 0.7152 * s, 0.0722 - 0.0722 * s, 0, 0.2126 - 0.2126 * s, 0.7152 + 0.2848 * s, 0.0722 - 0.0722 * s, 0, 0.2126 - 0.2126 * s, 0.7152 - 0.7152 * s, 0.0722 + 0.9278 * s, 0]; } else if (f === 'sepia') { const s = 1 - v; k = [0.393 + 0.607 * s, 0.769 - 0.769 * s, 0.189 - 0.189 * s, 0, 0.349 - 0.349 * s, 0.686 + 0.314 * s, 0.168 - 0.168 * s, 0, 0.272 - 0.272 * s, 0.534 - 0.534 * s, 0.131 + 0.869 * s, 0]; }
    else { const a = (v * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a); k = [0.213 + c * 0.787 - s * 0.213, 0.715 - c * 0.715 - s * 0.715, 0.072 - c * 0.072 + s * 0.928, 0, 0.213 - c * 0.213 + s * 0.143, 0.715 + c * 0.285 + s * 0.14, 0.072 - c * 0.072 - s * 0.283, 0, 0.213 - c * 0.213 - s * 0.787, 0.715 - c * 0.715 + s * 0.715, 0.072 + c * 0.928 + s * 0.072, 0]; }
    m = mul(k, m); }
  return m;
}
export function bake(ctx, W, H, list) { if (!list) return; const d = ctx.getImageData(0, 0, W, H), a = d.data, [A, B, C, D, E, F, G, I, J, K, L, M] = matrix(list); for (let i = 0; i < a.length; i += 4) { const r = a[i], g = a[i + 1], b = a[i + 2]; a[i] = A * r + B * g + C * b + D; a[i + 1] = E * r + F * g + G * b + I; a[i + 2] = J * r + K * g + L * b + M; } ctx.putImageData(d, 0, 0); }
export function small(src, w = 480) { const [a, b] = size(src), k = Math.min(1, w / a), c = canvas(a * k, b * k), x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(src, 0, 0, c.width, c.height); return toBlob(c, 'image/jpeg', 0.74); }
// A video file: its size, its length and a still picture of it. An iPhone reads no more than the size and the length until the video is asked to play, and a video that is
// not in the page may wait for ever: so it is put there, too small to be seen, and played without a sound until its first picture has come
const until = (v, name, level, ms) => new Promise((ok, no) => { const end = (f, x) => { clearTimeout(t); v.removeEventListener(name, yes); v.removeEventListener('error', bad); f(x); }, yes = () => end(ok), bad = () => end(no, new Error('هذا الفيديو غير مدعوم')), t = setTimeout(() => (v.readyState >= level ? yes() : end(no, new Error('ما قدرنا نفتح الفيديو'))), ms); v.addEventListener(name, yes); v.addEventListener('error', bad); if (v.readyState >= level) yes(); });
export async function videoInfo(blob, most = 15e3) {
  const u = URL.createObjectURL(blob), v = document.createElement('video'); v.muted = v.defaultMuted = true; v.playsInline = true; v.setAttribute('playsinline', ''); v.preload = 'auto'; v.style.cssText = 'position:fixed;top:0;left:0;width:4px;height:4px;opacity:.01;pointer-events:none;z-index:-1'; v.src = u; document.body.append(v);
  try {
    await until(v, 'loadedmetadata', 1, most); v.play()?.catch(() => {}); await until(v, 'loadeddata', 2, most / 2); v.pause(); const len = Number.isFinite(v.duration) ? v.duration : 0;
    await new Promise((ok) => { v.onseeked = ok; v.currentTime = Math.min(0.15, (len || 1) / 2); setTimeout(ok, 2500); }); return { w: v.videoWidth, h: v.videoHeight, secs: len, thumb: await small(v) };
  } finally { v.pause(); v.remove(); v.removeAttribute('src'); v.load(); URL.revokeObjectURL(u); }
}
// uploads the file and its small preview; returns the server's description of it
export async function send(blob, kind, { w, h, secs, thumb, onProgress } = {}) { const m = await upload(blob, kind, { w, h, secs, onProgress }); if (thumb) { try { return await upload(thumb, 'image', { path: `/api/media/${m.id}/thumb` }); } catch { /* the full picture is used instead */ } } return m; }
export async function sendImage(file, { max = 1600, square, onProgress } = {}) { const b = await bitmap(file), [w, h] = size(b); let c; if (square) { c = canvas(Math.min(max, w, h), Math.min(max, w, h)); cover(c.getContext('2d'), b, c.width, c.height); } else { const k = Math.min(1, max / Math.max(w, h)); c = canvas(w * k, h * k); const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.imageSmoothingQuality = 'high'; x.drawImage(b, 0, 0, c.width, c.height); } return send(await toBlob(c), 'image', { thumb: await small(c, 420), onProgress }); }
export async function sendVideo(file, o = {}) { if (file.size > 60 * 1048576) throw new Error('الفيديو كبير (الحد 60 ميجا)'); const i = await videoInfo(file); if (i.secs > 180) throw new Error('الفيديو طويل (الحد 3 دقائق)'); return send(file, 'video', { ...i, ...o }); }
export const choose = (accept, multiple) => new Promise((ok) => { const i = document.createElement('input'); i.type = 'file'; i.accept = accept; i.multiple = !!multiple; i.style.display = 'none'; i.onchange = () => { ok([...i.files]); i.remove(); }; i.oncancel = () => { ok([]); i.remove(); }; document.body.append(i); i.click(); });
