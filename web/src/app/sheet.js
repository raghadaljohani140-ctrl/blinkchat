// What goes before everybody is looked at first (server/lib/guard.js). The server cannot open a video, so the phone lays a few stills of it on one sheet, each with what was
// written and drawn on it, small enough to be sent in a moment. Of a photo there is one. If it cannot be made, the server looks at the small preview instead
import { bitmap, canvas, cover, size, toBlob } from '../shared/picture.js';

const after = (v, name, ms) => new Promise((ok) => { const f = () => { clearTimeout(t); v.removeEventListener(name, f); ok(); }, t = setTimeout(f, ms); v.addEventListener(name, f); });
export async function sheetOf(r) {
  const over = r.overlay ? await bitmap(r.overlay).catch(() => null) : null; if (r.kind !== 'video') { const b = r.canvas || (await bitmap(r.blob)), [w, h] = size(b), k = Math.min(1, 480 / w), c = canvas(w * k, h * k), x = c.getContext('2d'); x.drawImage(b, 0, 0, c.width, c.height); if (over) x.drawImage(over, 0, 0, c.width, c.height); return toBlob(c, 'image/jpeg', 0.72); }
  const u = URL.createObjectURL(r.blob), v = document.createElement('video'); v.muted = v.defaultMuted = true; v.playsInline = true; v.setAttribute('playsinline', ''); v.preload = 'auto'; v.style.cssText = 'position:fixed;top:0;left:0;width:4px;height:4px;opacity:.01;pointer-events:none;z-index:-1'; v.src = u; document.body.append(v);
  try {
    v.play()?.catch(() => {}); if (v.readyState < 2) await after(v, 'loadeddata', 6000); v.pause(); if (!v.videoWidth) throw new Error('no picture'); const secs = Number.isFinite(v.duration) && v.duration > 0 ? v.duration : r.secs || 1, n = secs < 5 ? 3 : secs < 40 ? 6 : 9, W = 240, H = Math.round(Math.min(W * 1.78, (W * v.videoHeight) / v.videoWidth)), c = canvas(W * 3, H * Math.ceil(n / 3)), x = c.getContext('2d');
    for (let i = 0; i < n; i++) { const done = after(v, 'seeked', 1600); v.currentTime = ((i + 0.5) / n) * secs; await done; x.save(); x.translate((i % 3) * W, Math.floor(i / 3) * H); x.beginPath(); x.rect(0, 0, W, H); x.clip(); cover(x, v, W, H); if (over) x.drawImage(over, 0, 0, W, H); x.restore(); }
    return await toBlob(c, 'image/jpeg', 0.7);
  } finally { v.pause(); v.remove(); v.removeAttribute('src'); v.load(); URL.revokeObjectURL(u); }
}
