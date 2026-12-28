// What leaves the app carries its sign: the face, the app's name, and whose it is. So whoever sees it elsewhere knows where it is from. In a video it never stands still: it goes round along the edges, and winks.
// Inside the app nothing has it. The phone paints it into a video together with its colours and its writing (cut.jsx); a browser cannot do that, there the video plays once, out of sight, and is written down anew
import { BUBBLE } from '../shared/ui.jsx';
import { bitmap, canvas, matrix, size, toBlob } from '../shared/picture.js';
import { native } from '../shared/util.js';
import { app, audio } from './state.js';
import { FX, fxCss } from './fx.js';
import { letters } from './filters.js';
import { soundFile } from './tune.js';
import { canDye, keepDyed } from './cut.jsx';

const W = 1080, H = 1920, Z = 0.74 /* small: it says where a clip is from, and takes nothing away from it */, lost = () => new Error('تعذّر تجهيز الفيديو. حاول مرة أخرى.');
const drawn = (x, name, k, open) => { // 96 high, from where x stands; open: both eyes, as now and then in a video
  x.shadowColor = 'rgba(0, 0, 0, .45)'; x.shadowBlur = 14 * k; x.save(); x.scale(0.94, 0.94); x.fillStyle = '#ff6a13'; x.fill(new Path2D(BUBBLE)); x.shadowColor = 'transparent'; x.fillStyle = x.strokeStyle = '#2a0f3a'; x.lineWidth = 8; x.lineCap = 'round'; for (const e of open ? [34, 66] : [34]) { x.beginPath(); x.arc(e, 47, 9.5, 0, 7); x.fill(); } if (!open) x.stroke(new Path2D('M56 50q10-14 20 0')); x.restore();
  x.fillStyle = '#fff'; x.textAlign = 'left'; x.direction = 'ltr'; x.textBaseline = 'alphabetic'; x.font = '700 41px Latin'; x.fillText('BLINKCHAT', 108, name ? 41 : 60); if (name) { x.font = '500 33px Latin'; x.fillText('@' + name, 108, 83); }
};
function sign(x, w, h, name) { const k = Math.min(w, h * 1.2) / W; x.save(); x.scale(k, k); x.translate(46, h > w * 1.25 ? (h / k) * 0.11 : (h / k) * 0.06); x.scale(Z, Z); drawn(x, name, k * Z); x.restore(); } // on a picture of this size, whose upper left corner is where x begins
/** By itself, for the app from version 10 on: that one lets it walk along the edges of a video, and wink (ios/App/Video.swift, signed). */
export async function signs(name) { await letters(); const m = canvas(9, 9).getContext('2d'); m.font = '700 41px Latin'; let w = m.measureText('BLINKCHAT').width; if (name) { m.font = '500 33px Latin'; w = Math.max(w, m.measureText('@' + name).width); } return Promise.all([false, true].map((open) => { const c = canvas(Math.ceil((108 + w + 28) * Z), Math.ceil(124 * Z)), x = c.getContext('2d'); x.scale(Z, Z); x.translate(14, 14); drawn(x, name, Z, open); return toBlob(c, 'image/png'); })); }
export const walks = canDye && native.v >= 10, canMark = canDye || !!(window.MediaRecorder && HTMLCanvasElement.prototype.captureStream);
/** The clear sheet that is laid on a video (9:16, on what the page shows of it), with what was written on it already. */
export async function signed(over, w, h, name) {
  await letters(); const c = canvas(W, H), x = c.getContext('2d'), r = w && h ? w / h : 9 / 16, seen = Math.min(H, W / r); if (over) x.drawImage(await bitmap(over), 0, 0, W, H); x.translate(0, r > 0.8 ? (H - seen) / 2 : 0); sign(x, W, r > 0.8 ? seen : H, name); return toBlob(c, 'image/png');
}
// ---- in a browser. Where it is after t seconds on a picture of w × h (a × b: its own size, for one 1080 wide): the way that the app has it go
const way = (t, w, h, a, b) => {
  const tall = h > w * 1.25, see = tall ? Math.min(w, (h * 9) / 16) : w, k = Math.min(see, h * 1.2) / W, X = Math.max(1, see * 0.914 - a * k), Y = Math.max(1, h * (tall ? 0.69 : 0.88) - b * k); let d = (Math.max(0, t) * 170 * k) % (2 * (X + Y));
  const [x, y] = d < X ? [d, 0] : (d -= X) < Y ? [X, d] : (d -= Y) < X ? [X - d, Y] : [0, Y - (d - X)]; return [(w - see) / 2 + see * 0.043 + x, h * (tall ? 0.11 : 0.06) + y, k];
};
const KINDS = ['video/mp4;codecs=avc1.640028,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
async function filmed(r, name, said, off) {
  const u = URL.createObjectURL(r.blob), v = document.createElement('video'), ac = audio(), to = ac.createMediaStreamDestination(), play = []; let q, raf; v.muted = v.playsInline = true; v.preload = 'auto'; v.src = u;
  try {
    await new Promise((ok, no) => { v.onloadeddata = ok; v.onerror = () => no(lost()); setTimeout(() => no(lost()), 2e4); });
    const read = (b) => b.arrayBuffer().then((x) => ac.decodeAudioData(x)).catch(() => null), [marks, over, own, tune] = await Promise.all([signs(name).then((l) => Promise.all(l.map(bitmap))), r.overlay && bitmap(r.overlay), r.tune?.alone ? null : read(r.blob), r.tune && read(r.tune.blob)]);
    const [vw, vh] = size(v), z = Math.min(1, W / Math.min(vw, vh)), w = 2 * Math.round((vw * z) / 2), h = 2 * Math.round((vh * z) / 2), c = canvas(w, h), x = c.getContext('2d', { alpha: false }), dye = fxCss(r.fx), ratio = vw / vh, ow = ratio > 9 / 16 && ratio < 0.8 ? (h * 9) / 16 : w, oh = (ow * 16) / 9;
    const draw = () => { const t = v.currentTime; if (dye) x.filter = dye; x.drawImage(v, 0, 0, w, h); if (dye) x.filter = 'none'; if (over) x.drawImage(over, (w - ow) / 2, (h - oh) / 2, ow, oh); const m = marks[t % 2.4 > 1.9 ? 1 : 0], [a, b, k] = way(t, w, h, m.width, m.height); x.drawImage(m, a, b, m.width * k, m.height * k); };
    draw(); q = new MediaRecorder(new MediaStream([...c.captureStream(30).getVideoTracks(), ...to.stream.getAudioTracks()]), { mimeType: KINDS.find((m) => MediaRecorder.isTypeSupported(m)), videoBitsPerSecond: 8e6, audioBitsPerSecond: 160e3 });
    return await new Promise((ok, no) => {
      const parts = [], bad = () => no(lost()), end = () => { if (q.state !== 'inactive') q.stop(); }; let goes = false;
      const tick = () => { if (off?.() || document.hidden) { bad(); return; } draw(); if (goes) said?.(Math.min(1, v.currentTime / (r.secs || v.duration || 1))); if (v.ended) setTimeout(end, 120); else raf = requestAnimationFrame(tick); };
      const go = () => { if (goes) return; goes = true; v.play().then(() => { for (const [b, at] of [[own, 0], [tune, r.tune?.at || 0]]) if (b) { const s = ac.createBufferSource(); s.buffer = b; s.connect(to); s.start(0, at + v.currentTime); play.push(s); } }, bad); };
      q.ondataavailable = (e) => { if (e.data.size) parts.push(e.data); }; q.onerror = bad; q.onstop = () => (parts.length ? ok(new Blob(parts, { type: q.mimeType.split(';')[0] })) : bad()); q.onstart = go; q.start(500); tick(); setTimeout(go, 600); // it begins with the first pictures it gets: so they are drawn from the start, and the video waits for it at its first one
    });
  } finally { cancelAnimationFrame(raf); for (const s of play) try { s.stop(); } catch { /* it is over */ } if (q) { q.onstop = null; if (q.state !== 'inactive') q.stop(); } v.pause(); v.removeAttribute('src'); URL.revokeObjectURL(u); }
}
const down = (blob, ext) => { const u = URL.createObjectURL(blob), a = document.createElement('a'); a.href = u; a.download = `blinkchat-${Date.now()}.${ext}`; a.click(); setTimeout(() => URL.revokeObjectURL(u), 20e3); };
/** Into the phone's photos. r: { kind, blob, canvas?, w, h, secs, fx, overlay, tune? }, name: whose it is, said: how far it is, off: whether it has been given up */
export async function leave(r, name, said, off) {
  if (r.kind === 'image') { await letters(); const b = r.canvas || (await bitmap(r.blob)), [w, h] = size(b), c = canvas(w, h), x = c.getContext('2d'); x.drawImage(b, 0, 0); if (r.overlay) x.drawImage(await bitmap(r.overlay), 0, 0, w, h); sign(x, w, h, name); down(await toBlob(c, 'image/jpeg', 0.93), 'jpg'); return; }
  if (canDye) { await keepDyed(r.blob, r.secs || 180, { tune: r.tune, off, dye: r.fx && matrix(FX[r.fx][1]), ...(walks ? { over: r.overlay, sign: await signs(name) } : { over: await signed(r.overlay, r.w, r.h, name) }) }, said); return; }
  const f = canMark ? await filmed(r, name, said, off) : r.blob; down(f, /mp4/.test(f.type) ? 'mp4' : /quicktime/.test(f.type) ? 'mov' : 'webm');
}
const file = async (u) => { const q = await fetch(u); if (!q.ok) throw new Error('تعذّر تنزيل المقطع. حاول مرة أخرى.'); return q.blob(); };
/** Something that has been published, or kept in the memories. s: { media, overlay, fx, sound } */
export async function toPhone(s, name) {
  const m = s.media, film = m.kind === 'video', song = film && s.sound && s.sound.in !== 1 && s.sound; let gone = false; const tell = (p) => { if (!gone) app.set({ prep: { ...app.get().prep, p } }); }; audio(); // a browser lets it sound only when it was woken by a touch
  app.set({ prep: { p: 0, film, pic: m.thumb ? `/media/${m.id}/thumb` : film ? undefined : `/media/${m.id}`, wide: m.w / m.h > 0.8, stop: () => { gone = true; app.set({ prep: null }); } } });
  try {
    const [blob, overlay, tune] = await Promise.all([file('/media/' + m.id), s.overlay && file('/media/' + s.overlay), song && file(soundFile(song))]); tell(0.25);
    if (!gone) await leave({ kind: m.kind, blob, overlay, fx: s.fx, w: m.w, h: m.h, secs: m.secs, tune: tune && { blob: tune, at: song.at || 0, alone: !song.in } }, name, (p) => tell(0.25 + p * 0.75), () => gone); // the sound that was laid beside it goes along
  } catch (e) { if (!gone) throw e; } finally { if (!gone) app.set({ prep: null }); }
}
