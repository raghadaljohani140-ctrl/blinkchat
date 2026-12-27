// Recording a voice with the microphone, for a voice note or for a sound under a picture. It never goes on once the app is out of sight: what was said until then stays, to be sent or thrown away.
// A phone needs up to a second before its microphone hears anything, and whoever began to speak at once lost the first word. So the bar is there at the touch, and its clock runs, with a knock
// under the finger, from the moment on when something is really heard. The iPhone app from version 9 on records by itself (ios/App/Ear.swift): there that takes hardly any time
import { useEffect, useState } from 'react';
import { PiMicrophoneBold } from 'react-icons/pi';
import { buzz, mmss, native } from '../shared/util.js';
import { audio } from './state.js';
import { bytes } from './lens.js';

export function RecTime({ r }) { const [, tick] = useState(0); useEffect(() => { const t = setInterval(() => tick((x) => x + 1), 100); return () => clearInterval(t); }, []); return <span className="rect" data-soon={r.t0 ? undefined : ''}><PiMicrophoneBold /><b>{mmss(r.t0 ? ((r.over() || Date.now()) - r.t0) / 1000 : 0)}</b><span className="wavef">{r.wave.slice(-34).map((v, i) => <i key={i} className="on" style={{ height: `${14 + v * 86}%` }} />)}</span></span>; }
const wait = (ms) => new Promise((ok) => setTimeout(ok, ms)), forty = (w) => { const n = 40; return Array.from({ length: Math.min(n, w.length) }, (_, i) => Math.max(0, ...w.slice(Math.floor((i * w.length) / n), Math.max(Math.floor((i * w.length) / n) + 1, Math.floor(((i + 1) * w.length) / n))))); };

// the microphone of the browser. heard: told once it hears something, level: how loud it is, ten times a second
async function web({ gone, heard, level }) {
  const s = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }), shut = () => s.getTracks().forEach((t) => t.stop()); if (gone()) { shut(); return null; }
  const mime = ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm', 'audio/ogg'].find((m) => MediaRecorder.isTypeSupported(m)), r = new MediaRecorder(s, { mimeType: mime, audioBitsPerSecond: 48e3 }), parts = [], a = audio(), an = a.createAnalyser(), src = a.createMediaStreamSource(s), buf = new Float32Array(512); an.fftSize = 512; src.connect(an); r.ondataavailable = (e) => e.data.size && parts.push(e.data);
  const loud = () => { an.getFloatTimeDomainData(buf); let m = 0; for (const v of buf) m = Math.max(m, Math.abs(v)); return m; }; for (const t0 = performance.now(); !gone() && loud() === 0 && performance.now() - t0 < 1200;) await wait(15); // at first it gives nothing at all, not even the hum of the room
  if (gone()) { src.disconnect(); shut(); return null; } r.start(500); heard(); const k = setInterval(() => level(Math.min(1, loud() * 1.83)), 100);
  return { halt: () => { clearInterval(k); if (r.state === 'recording') r.stop(); shut(); }, get: () => new Promise((ok) => { const end = () => { clearInterval(k); src.disconnect(); shut(); ok(new Blob(parts, { type: (r.mimeType || 'audio/webm').split(';')[0] })); }; if (r.state === 'inactive') end(); else { r.onstop = end; r.stop(); } }) };
}
// that of the app
async function own({ gone, heard, level }) {
  const x = await native.ear('start'); if (x.err === 'denied') throw new Error('denied'); if (x.err) return web({ gone, heard, level }); if (gone()) { native.ear('drop'); return null; } heard(); const k = setInterval(() => native.ear('level').then((l) => level(Math.min(1, l.v || 0))), 100); let kept = null;
  const stop = () => { clearInterval(k); kept ||= native.ear('stop').then((r) => new Blob([bytes(r.data || '')], { type: 'audio/mp4' })); return kept; }; return { halt: stop, get: stop };
}
/** Begins at once: ready is kept when the microphone hears, and broken when it may not. ping: called ten times a second. */
export function startRec(ping, max = 300) {
  const wave = []; let over = 0, gone = false, h = null; const halt = () => { if (over || !h) return; over = Date.now(); h.halt(); }, away = () => { if (!document.hidden) return; if (h) halt(); else gone = true; }; document.addEventListener('visibilitychange', away);
  const out = { t0: 0, wave, over: () => over }, how = { gone: () => gone, heard: () => { out.t0 = Date.now(); buzz(); }, level: (v) => { if (over) return; wave.push(v); ping(); if (Date.now() - out.t0 > max * 1000) halt(); } };
  out.ready = (native?.ear ? own : web)(how).then((x) => { h = x; return !!x; }); out.ready.catch(() => document.removeEventListener('visibilitychange', away));
  out.stop = async () => { document.removeEventListener('visibilitychange', away); if (!h) { gone = true; return { blob: new Blob([]), secs: 0, wave: [] }; } const last = over || Date.now(); over = last; return { blob: await h.get(), secs: (last - out.t0) / 1000, wave: forty(wave) }; };
  return out;
}
