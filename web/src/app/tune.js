// What is heard under a photo or a video. The whole app has one player, so only one sound is ever heard: whoever starts another takes it over.
import { useEffect, useRef } from 'react';
import { api, media, upload } from '../shared/api.js';
import { isIOS, native } from '../shared/util.js';
import { canCut, voiceOf } from './cut.jsx';

// The players of clips: whoever is heard has one, and the sound of the clip that comes next lies ready in another. Only one is ever heard
const pool = []; let a = null, boss = null, held = false;
const MANY = native || !isIOS ? 4 : 1; // a page in Safari may only let that player sound which somebody has touched: there it stays with one
const seat = (url) => { let i = pool.findIndex((p) => p.url === url); if (i < 0) { if (pool.length < MANY) i = pool.push({ url: '', el: Object.assign(new Audio(), { preload: 'auto' }) }) - 1; else for (i = pool.length - 1; i > 0 && pool[i].el === a;) i--; } pool.unshift(...pool.splice(i, 1)); return pool[0]; };
const fill = (p, url, from) => { p.url = url; p.el.src = `${url}#t=${from.toFixed(2)}`; };
document.addEventListener('visibilitychange', () => { if (!a) return; if (document.hidden) { held = !a.paused; a.pause(); } else if (held && boss) a.play().catch(() => {}); }); // nothing goes on sounding from a page that is out of sight
export const soundUrl = (s) => media(s.media) + (s.k ? `?k=${s.k}` : ''), soundFile = (s) => `/media/${s.media}` + (s.k ? `?k=${s.k}` : ''); // the second one is for reading it into the page: always through our own server, for a store at another address (R2) lets a page play a file and not read it
const fullUrl = (s) => new URL(soundUrl(s), location.href).href, begins = (s) => Math.max(0, s.at || 0);
/** the sound of the clip that comes next: fetched by playing it unheard, as an iPhone fetches nothing before it plays, and stopped at its first tone */
export function warm(s) { const url = fullUrl(s), from = begins(s); if (MANY < 2 || pool.some((p) => p.url === url)) return; const p = seat(url), e = p.el; e.onended = e.onloadedmetadata = null; e.muted = true; fill(p, url, from); e.play().then(() => { if (a !== e && p.url === url) { e.pause(); if (Math.abs(e.currentTime - from) > 0.05) e.currentTime = from; } }).catch(() => {}); }
// s: { media, at, secs, k? }. It goes round between «at» and its end until stop(); end: called instead of going round
export function hear(s, { muted = false, end } = {}) {
  const my = (boss = {}), from = begins(s), url = fullUrl(s), seat_ = seat(url), p = seat_.el, mine = () => boss === my, go = () => { if (mine()) p.play().catch(() => {}); }, seek = (t) => { if (mine()) try { p.currentTime = t; } catch { /* not known yet: the address says where to begin */ } };
  if (a && a !== p) a.pause(); a = p; let stopped = false; p.muted = muted; p.onended = () => { if (!mine()) return; if (end) end(); else { seek(from); go(); } }; p.onloadedmetadata = () => { if (mine() && Math.abs(p.currentTime - from) > 0.25) seek(from); };
  if (seat_.url !== url) fill(seat_, url, from); else if (Math.abs(p.currentTime - from) > 0.05) seek(from); go();
  // mute: a browser that would not let it begin does so once somebody touches the speaker
  return { stop: () => { if (mine()) { p.pause(); boss = null; } }, pause: () => { stopped = true; if (mine() && !p.paused) p.pause(); }, go: () => { stopped = false; if (mine() && p.paused) go(); }, seek, mute: (v) => { if (!mine()) return; p.muted = v; if (!v && p.paused && !stopped) go(); }, get t() { return mine() ? p.currentTime : 0; }, get still() { return !mine() || p.paused; }, from };
}
// An iPhone puts its loudspeaker to sleep as soon as nothing sounds, and that takes it half a second; a sound that begins meanwhile has to wait, and the whole page with it: in a recording of his (27 December)
// the next picture came 0.6 s after the finger. So a silence that goes round keeps it awake as long as clips are looked at; the picture comes first and its sound right after; and whoever touches on and on hears nothing until he stays
let quietly = 0, last = 0, base = null, sleepless = 0; export const touched = () => { const t = performance.now(); quietly = t + (t - last < 650 ? 260 : 34); last = t; };
export const soon = (fn) => { const d = quietly - performance.now(); if (d <= 0) { fn(); return () => {}; } const t = setTimeout(fn, d); return () => clearTimeout(t); };
const nothing = () => { const n = 80000, b = new DataView(new ArrayBuffer(44 + n)), w = (o, x) => [...x].forEach((c, i) => b.setUint8(o + i, c.charCodeAt(0))); w(0, 'RIFF'); b.setUint32(4, 36 + n, true); w(8, 'WAVEfmt '); b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 1, true); b.setUint32(24, 8000, true); b.setUint32(28, 8000, true); b.setUint16(32, 1, true); b.setUint16(34, 8, true); w(36, 'data'); b.setUint32(40, n, true); for (let i = 0; i < n; i++) b.setUint8(44 + i, 128); return URL.createObjectURL(new Blob([b], { type: 'audio/wav' })); };
export function awake() { if (!isIOS) return () => {}; if (!base) { base = Object.assign(new Audio(nothing()), { loop: true }); base.onpause = () => { if (sleepless && !document.hidden) setTimeout(() => { if (sleepless && !document.hidden) base.play().catch(() => {}); }, 80); }; /* a video that begins aloud stops every other sound there */ } sleepless++; base.play().catch(() => {}); let on = true; return () => { if (on) { on = false; sleepless--; if (!sleepless) base.pause(); } }; }
document.addEventListener('visibilitychange', () => { if (!sleepless) return; if (document.hidden) base.pause(); else base.play().catch(() => {}); });
export const silence = () => { boss = null; a?.pause(); };
// A sound with the picture it lies under. on: the picture is being looked at. v: the video it keeps step with, and clock: how far that is, if not simply its time
export function useTune(s, { on, muted = false, v, clock, still = false }) { // still: it is only held for a while, and goes on from there
  const h = useRef(null), t = useRef(clock), m = useRef(muted), q = useRef(still); t.current = clock; m.current = muted; q.current = still; const key = s && s.in !== 1 ? `${s.id}|${s.media}|${s.at || 0}` : '';
  useEffect(() => {
    if (!key || !on) return undefined; let done = () => {}; const cancel = soon(() => {
      const p = hear(s, { muted: m.current }), e = v?.current; h.current = p; if (q.current) p.pause(); if (!e) { done = () => p.stop(); return; }
      const len = Math.max(0.5, (s.secs || 600) - p.from), at = () => p.from + ((t.current ? t.current(e) : e.currentTime) % len), step = (sure) => { if (e.paused || e.readyState < 3 || e.seeking) { p.pause(); return; } if (sure || Math.abs(p.t - at()) > 0.35) p.seek(at()); p.go(); }, L = { playing: () => step(true), seeked: () => step(true), pause: () => p.pause(), waiting: () => p.pause(), timeupdate: () => step(false) };
      step(true); for (const [k, f] of Object.entries(L)) e.addEventListener(k, f); done = () => { for (const [k, f] of Object.entries(L)) e.removeEventListener(k, f); p.stop(); };
    }); return () => { cancel(); h.current = null; done(); };
  }, [key, on]);
  useEffect(() => { h.current?.mute(muted); }, [muted]); useEffect(() => { if (v?.current) return; if (still) h.current?.pause(); else h.current?.go(); }, [still]); return h;
}

// ---- a sound out of a file of the phone
const read = async (blob, rate) => { const C = window.OfflineAudioContext || window.webkitOfflineAudioContext, buf = await blob.arrayBuffer(); for (const r of [rate, 44100]) { try { return await new C(1, 1, r).decodeAudioData(buf.slice(0)); } catch (e) { if (r === 44100) throw e; } } return null; };
export function waveOf(d, n = 100) { const c = d.getChannelData(0), k = Math.max(1, Math.floor(c.length / n)), o = Array.from({ length: n }, (_, i) => { let s = 0; const z = Math.max(1, Math.floor(k / 400)); let m = 0; for (let j = i * k; j < (i + 1) * k; j += z) { s += c[j] * c[j]; m++; } return Math.sqrt(s / m); }), top = Math.max(...o, 1e-4); return o.map((x) => Math.max(4, Math.round((x / top) * 99))); }
function wav(d, secs) { const n = Math.min(d.length, Math.round(secs * d.sampleRate)), b = new DataView(new ArrayBuffer(44 + n * 2)), w = (o, s) => [...s].forEach((c, i) => b.setUint8(o + i, c.charCodeAt(0))), L = d.getChannelData(0), R = d.numberOfChannels > 1 ? d.getChannelData(1) : L; w(0, 'RIFF'); b.setUint32(4, 36 + n * 2, true); w(8, 'WAVEfmt '); b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 1, true); b.setUint32(24, d.sampleRate, true); b.setUint32(28, d.sampleRate * 2, true); b.setUint16(32, 2, true); b.setUint16(34, 16, true); w(36, 'data'); b.setUint32(40, n * 2, true); for (let i = 0; i < n; i++) b.setInt16(44 + i * 2, Math.max(-1, Math.min(1, (L[i] + R[i]) / 2)) * 32600, true); return new Blob([b], { type: 'audio/wav' }); }
const BAD = 'تعذّرت قراءة صوت من هذا الملف';
export async function fromPhone(f) { // music, a recording, or the voice of a video
  const film = /^video\//.test(f.type) || /\.(mp4|mov|m4v)$/i.test(f.name || ''); if (film && f.size > 80 * 1048576) throw new Error('الفيديو كبير (الحد 80 ميجابايت)'); if (!film && f.size > 10 * 1048576) throw new Error('الملف كبير (الحد 10 ميجابايت)');
  let blob = f; if (film && canCut) blob = (await voiceOf(f)).blob; const d = await read(blob, 16000).catch(() => null); if (!d) throw new Error(film && native && !canCut ? 'أخذ الصوت من فيديو يحتاج إلى أحدث نسخة من التطبيق' : BAD); if (d.duration < 0.4) throw new Error('الصوت قصير'); if (d.duration > 600) throw new Error('الصوت طويل (الحد 10 دقائق)');
  if (film && !canCut) blob = wav(await read(f, 32000), 60); return { blob, secs: film && !canCut ? Math.min(60, d.duration) : d.duration, wave: waveOf(d), title: film ? 'صوت من فيديو' : (f.name || '').replace(/\.[a-z0-9]{2,4}$/i, '').replace(/[_]+/g, ' ').trim().slice(0, 60) };
}
export async function keepSound({ blob, secs, wave, title, story, keep }, onProgress) { const m = await upload(blob, 'audio', { secs, onProgress }); return (await api('/api/sounds', { media: m.id, secs, wave, title, story, keep })).sound; }
// The voice of a video of mine that I want saved, where the server could not read the file: this page takes it out and hands it over
export async function ownVoice(blob, story, title) { const x = await fromPhone(new File([blob], 'v', { type: /^video\//.test(blob.type) ? blob.type : 'video/webm' })); return keepSound({ ...x, title, story, keep: true }); }
// a sound that the server took out of a video comes without its wave: whoever wants to choose a part of it draws it for themselves
const drawn = new Map(); export async function waveFor(s) { if (!drawn.has(s.id)) drawn.set(s.id, waveOf(await read(await (await fetch(soundFile(s))).blob(), 16000))); return drawn.get(s.id); }
