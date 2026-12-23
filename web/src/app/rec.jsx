// Recording a voice with the microphone, for a voice note or for a sound under a picture
import { useEffect, useState } from 'react';
import { PiMicrophoneBold } from 'react-icons/pi';
import { mmss } from '../shared/util.js';
import { audio } from './state.js';

export function RecTime({ r }) { const [, tick] = useState(0); useEffect(() => { const t = setInterval(() => tick((x) => x + 1), 100); return () => clearInterval(t); }, []); return <span className="rect"><PiMicrophoneBold /><b>{mmss((Date.now() - r.t0) / 1000)}</b><span className="wavef">{r.wave.slice(-34).map((v, i) => <i key={i} className="on" style={{ height: `${14 + v * 86}%` }} />)}</span></span>; }
export async function startRec(ping, max = 300) { // ping: called ten times a second
  const s = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }), mime = ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm', 'audio/ogg'].find((m) => MediaRecorder.isTypeSupported(m)), r = new MediaRecorder(s, { mimeType: mime, audioBitsPerSecond: 48e3 }), parts = [], wave = [], a = audio(), an = a.createAnalyser(), src = a.createMediaStreamSource(s), buf = new Uint8Array(512); an.fftSize = 512; src.connect(an); r.ondataavailable = (e) => e.data.size && parts.push(e.data); const t0 = Date.now(), k = setInterval(() => { an.getByteTimeDomainData(buf); let m = 0; for (const v of buf) m = Math.max(m, Math.abs(v - 128)); wave.push(Math.min(1, m / 70)); ping(); if (Date.now() - t0 > max * 1000 && r.state === 'recording') r.stop(); }, 100); r.start(500);
  return { t0, wave, stop: () => new Promise((ok) => { const end = () => { clearInterval(k); src.disconnect(); s.getTracks().forEach((t) => t.stop()); const n = 40, o = Array.from({ length: Math.min(n, wave.length) }, (_, i) => { const x = wave.slice(Math.floor((i * wave.length) / n), Math.max(Math.floor((i * wave.length) / n) + 1, Math.floor(((i + 1) * wave.length) / n))); return Math.max(0, ...x); }); ok({ blob: new Blob(parts, { type: (r.mimeType || 'audio/webm').split(';')[0] }), secs: (Date.now() - t0) / 1000, wave: o }); }; if (r.state === 'inactive') end(); else { r.onstop = end; r.stop(); } }) };
}
