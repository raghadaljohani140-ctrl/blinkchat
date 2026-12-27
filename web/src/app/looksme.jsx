import { useEffect, useRef, useState } from 'react';
import { PiLockSimpleFill, PiXBold } from 'react-icons/pi';
import { canvas } from '../shared/picture.js';
import { IconBtn, Spin, oops } from '../shared/ui.jsx';
import { buzz } from '../shared/util.js';
import { read } from './facelook.js';
import { faceKit } from './face.js';

// A look into the camera: what is on the face decides which pieces are chosen. It is looked at on the phone; no picture is kept.
const sleep = (ms) => new Promise((r) => { setTimeout(r, ms); }), mid = (l) => [...l].sort((a, b) => a - b)[l.length >> 1], NEED = 12;
export function LookAtMe({ onDone, onClose }) {
  const video = useRef(null), [at, setAt] = useState({ wait: true, part: 0, n: 0, hint: '' });
  useEffect(() => {
    let gone = false, stream = null, seen = [], best = null, told = 0; const set = (p) => !gone && setAt((x) => ({ ...x, ...p })), open = async (k = 0) => { try { return await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false }); } catch (e) { if (e?.name === 'NotAllowedError' || k > 3) throw e; await sleep(450); return open(k + 1); } }; // the app's own camera may still be on its way out
    const say = (h, t) => { if (t - told > 500) { told = t; set({ hint: h }); } }, c0 = canvas(64, 80), g0 = c0.getContext('2d', { willReadFrequently: true });
    const sharp = (v, l) => { const w = v.videoWidth, h = v.videoHeight, x0 = l[234].x * w, x1 = l[454].x * w, y0 = l[10].y * h, y1 = l[152].y * h; g0.drawImage(v, Math.min(x0, x1), y0, Math.abs(x1 - x0), y1 - y0, 0, 0, 64, 80); const d = g0.getImageData(0, 0, 64, 80).data; let m = 0, e = 0; const q = new Float32Array(5120); for (let i = 0; i < 5120; i++) { q[i] = 0.3 * d[i * 4] + 0.59 * d[i * 4 + 1] + 0.11 * d[i * 4 + 2]; m += q[i]; } m /= 5120; for (let y = 1; y < 79; y++) for (let x = 1; x < 63; x++) { const i = y * 64 + x; e += Math.abs(4 * q[i] - q[i - 1] - q[i + 1] - q[i - 64] - q[i + 64]); } return [m, e / 5120 / Math.max(20, m)]; };
    (async () => {
      try {
        const kit = await faceKit((p) => set({ part: p })); if (gone) return; stream = await open(); if (gone) { stream.getTracks().forEach((t) => t.stop()); return; } const v = video.current; v.srcObject = stream; await v.play().catch(() => {}); set({ wait: false });
        while (!gone) { await new Promise((r) => requestAnimationFrame(r)); const t = performance.now(), w = v.videoWidth, h = v.videoHeight; if (!w || v.readyState < 2) continue; kit.stamp = Math.max((kit.stamp || 0) + 1, Math.round(t)); const l = kit.find.detectForVideo(v, kit.stamp).faceLandmarks?.[0]; if (!l) { say('لا أرى وجهك', t); continue; }
          const tall = l[152].y - l[10].y, turn = (l[1].x - l[234].x) / (l[454].x - l[234].x || 1), nod = (l[1].y - l[10].y) / (tall || 1), [m, e] = sharp(v, l), hint = m < 42 ? 'الإضاءة ضعيفة' : tall < 0.22 ? 'قرّب الجوال' : tall > 0.78 ? 'أبعد الجوال' : Math.abs(turn - 0.5) > 0.1 || nod < 0.42 || nod > 0.72 ? 'انظر إلى الكاميرا' : ''; say(hint, t); if (hint) continue;
          if (!best || e > best.e * 1.03) { const k = Math.min(1, 900 / Math.max(w, h)), c = best?.c || canvas(w * k, h * k); c.getContext('2d', { willReadFrequently: true }).drawImage(v, 0, 0, c.width, c.height); best = { c, e, p: l.map((z) => [z.x * c.width, z.y * c.height]) }; }
          const P = l.map((z) => [z.x * w, z.y * h]), d = (a, b) => Math.hypot(P[a][0] - P[b][0], P[a][1] - P[b][1]), fw = d(234, 454), fh = d(10, 152); seen.push({ nose: d(129, 358) / fw, nlen: d(168, 2) / fh, mouth: d(61, 291) / fw, eye: (d(33, 133) + d(263, 362)) / 2 / fw, gap: d(133, 362) / fw, jaw: d(172, 397) / fw }); set({ n: seen.length }); await sleep(70); if (seen.length < NEED) continue;
          const x = best.c.getContext('2d', { willReadFrequently: true }), r = read(x.getImageData(0, 0, best.c.width, best.c.height), best.p); for (const k in seen[0]) r.shape[k] = mid(seen.map((s) => s[k])); stream.getTracks().forEach((s) => s.stop()); buzz('firm'); if (!gone) onDone(r); return; }
      } catch (e) { if (!gone) { oops(e?.name === 'NotAllowedError' ? { message: 'اسمح بالكاميرا من الإعدادات' } : { message: 'تعذّر فتح الكاميرا. حاول مرة أخرى.' }); onClose(); } }
    })(); return () => { gone = true; stream?.getTracks().forEach((t) => t.stop()); };
  }, []);
  return <div className="lk-me"><IconBtn label="إلغاء" onClick={onClose}><PiXBold /></IconBtn><b aria-live="polite">{at.wait ? 'لحظة' : at.hint || 'ابقَ ثابتًا'}</b><div className="lk-eye"><video ref={video} muted playsInline /><svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="48" /><circle className="on" cx="50" cy="50" r="48" pathLength="100" strokeDasharray={`${(at.n / NEED) * 100} 100`} /></svg>{at.wait && <Spin big />}</div><small><PiLockSimpleFill />على جوالك فقط، ولا تُحفظ صورتك</small></div>;
}
