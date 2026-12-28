// What leaves the app carries its sign: the face, the app's name, and whose it is. So whoever sees it elsewhere knows where it is from. Small, on the upper left, below what other apps lay over the top of a clip.
// Inside the app nothing has it. The phone paints it into a video together with its colours and its writing (cut.jsx); a browser cannot, there a video goes out as it is
import { BUBBLE } from '../shared/ui.jsx';
import { bitmap, canvas, matrix, size, toBlob } from '../shared/picture.js';
import { native } from '../shared/util.js';
import { app } from './state.js';
import { FX } from './fx.js';
import { letters } from './filters.js';
import { canDye, keepDyed } from './cut.jsx';

const W = 1080, H = 1920;
const drawn = (x, name, k, open) => { // 96 high, from where x stands; open: both eyes, as now and then in a video
  x.shadowColor = 'rgba(0, 0, 0, .45)'; x.shadowBlur = 14 * k; x.save(); x.scale(0.94, 0.94); x.fillStyle = '#ff6a13'; x.fill(new Path2D(BUBBLE)); x.shadowColor = 'transparent'; x.fillStyle = x.strokeStyle = '#2a0f3a'; x.lineWidth = 8; x.lineCap = 'round'; for (const e of open ? [34, 66] : [34]) { x.beginPath(); x.arc(e, 47, 9.5, 0, 7); x.fill(); } if (!open) x.stroke(new Path2D('M56 50q10-14 20 0')); x.restore();
  x.fillStyle = '#fff'; x.textAlign = 'left'; x.direction = 'ltr'; x.textBaseline = 'alphabetic'; x.font = '700 41px Latin'; x.fillText('BLINKCHAT', 108, name ? 41 : 60); if (name) { x.font = '500 33px Latin'; x.fillText('@' + name, 108, 83); }
};
function sign(x, w, h, name) { const k = Math.min(w, h * 1.2) / W; x.save(); x.scale(k, k); x.translate(46, h > w * 1.25 ? (h / k) * 0.11 : (h / k) * 0.06); drawn(x, name, k); x.restore(); } // on a picture of this size, whose upper left corner is where x begins
/** By itself, for the app from version 10 on: that one lets it walk along the edges of a video, and wink (ios/App/Video.swift, signed) */
export async function signs(name) { await letters(); const m = canvas(9, 9).getContext('2d'); m.font = '700 41px Latin'; let w = m.measureText('BLINKCHAT').width; if (name) { m.font = '500 33px Latin'; w = Math.max(w, m.measureText('@' + name).width); } return Promise.all([false, true].map((open) => { const c = canvas(Math.ceil(108 + w + 28), 124), x = c.getContext('2d'); x.translate(14, 14); drawn(x, name, 1, open); return toBlob(c, 'image/png'); })); }
export const walks = canDye && native.v >= 10;
/** The clear sheet that is laid on a video (9:16, on what the page shows of it), with what was written on it already. */
export async function signed(over, w, h, name) {
  await letters(); const c = canvas(W, H), x = c.getContext('2d'), r = w && h ? w / h : 9 / 16, seen = Math.min(H, W / r); if (over) x.drawImage(await bitmap(over), 0, 0, W, H); x.translate(0, r > 0.8 ? (H - seen) / 2 : 0); sign(x, W, r > 0.8 ? seen : H, name); return toBlob(c, 'image/png');
}
const down = (blob, ext) => { const u = URL.createObjectURL(blob), a = document.createElement('a'); a.href = u; a.download = `blinkchat-${Date.now()}.${ext}`; a.click(); setTimeout(() => URL.revokeObjectURL(u), 20e3); };
/** Into the phone's photos. r: { kind, blob, canvas?, w, h, secs, fx, overlay }, name: whose it is, said: how far it is */
export async function leave(r, name, said) {
  if (r.kind === 'image') { await letters(); const b = r.canvas || (await bitmap(r.blob)), [w, h] = size(b), c = canvas(w, h), x = c.getContext('2d'); x.drawImage(b, 0, 0); if (r.overlay) x.drawImage(await bitmap(r.overlay), 0, 0, w, h); sign(x, w, h, name); down(await toBlob(c, 'image/jpeg', 0.93), 'jpg'); return; }
  if (!canDye) { down(r.blob, /mp4/.test(r.blob.type) ? 'mp4' : /quicktime/.test(r.blob.type) ? 'mov' : 'webm'); return; }
  await keepDyed(r.blob, r.secs || 180, { dye: r.fx && matrix(FX[r.fx][1]), ...(walks ? { over: r.overlay, sign: await signs(name) } : { over: await signed(r.overlay, r.w, r.h, name) }) }, said);
}
const file = async (id) => { const q = await fetch('/media/' + id); if (!q.ok) throw new Error('تعذّر تنزيل المقطع. حاول مرة أخرى.'); return q.blob(); };
/** Something that has been published, or kept in the memories. s: { media, overlay, fx } */
export async function toPhone(s, name) {
  const m = s.media, film = m.kind === 'video'; let gone = false; const tell = (p) => { if (!gone) app.set({ prep: { ...app.get().prep, p } }); }; app.set({ prep: { p: 0, film, pic: m.thumb ? `/media/${m.id}/thumb` : undefined, wide: m.w / m.h > 0.8, stop: () => { gone = true; app.set({ prep: null }); } } });
  try { const [blob, overlay] = await Promise.all([file(m.id), s.overlay && file(s.overlay)]); tell(0.25); if (!gone) await leave({ kind: m.kind, blob, overlay, fx: s.fx, w: m.w, h: m.h, secs: m.secs }, name, (p) => tell(0.25 + p * 0.75)); } finally { if (!gone) app.set({ prep: null }); }
}
