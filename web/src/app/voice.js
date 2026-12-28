// The ears and the voices of Saif and Qamar (buddy.jsx). Their ears are the phone's own (ios/App/Voice.swift, from version 11 of the app on) or the browser's. Their voices come from our server, where nearly all they say lies
// as somebody from here has spoken it (server/lib/pack.js): the Arabic voice of a phone sounds like a machine, so without those they only move their lips, and what they say stands there. In English the phone's own voice will do.
import { EN } from '../shared/lang.js';
import { native } from '../shared/util.js';
import { app, audio } from './state.js';

const phone = native?.voice ? native : null, Ear = !native && (window.SpeechRecognition || window.webkitSpeechRecognition), LANG = EN ? 'en-US' : 'ar-SA'; let on = null, turn = 0;
const CALLS = new Set(['near', 'called', 'slept', 'far']); let caller = null; window.blinkVoice = (e) => (CALLS.has(e.k) ? caller : on)?.(e);
/** whoever is told that somebody may have been called (wake.js) */
export const wakes = (f) => { caller = f; };
export const canHear = () => !!(phone || Ear);
/** Listens until somebody has finished a sentence. words: names that may come. → stop() */
/** the app from version 12 on can hand over what it heard as sound, too */
export const canSharp = () => (phone?.v || 0) >= 12 && !!app.get().config?.ear;
/** Sound → words, made by the company of the voices, which hardly ever gets one wrong. Only with the leave of whoever speaks (buddy.jsx) */
export async function sharp(pcm) { const s = atob(pcm), b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i); const stop = new AbortController(), t = setTimeout(() => stop.abort(), 5000); try { const r = await fetch(`/api/buddy/ear${EN ? '?l=en' : ''}`, { method: 'POST', headers: { 'x-blink': '1', 'content-type': 'application/octet-stream' }, body: b, credentials: 'same-origin', signal: stop.signal }); return r.ok ? (await r.json()).text || '' : ''; } catch { return ''; } finally { clearTimeout(t); } }
/** raw: hand over the sound as well */
export function hear({ words = [], raw, onStart, onText, onLevel, onEnd, onErr }) {
  const my = ++turn, mine = () => my === turn; let last = '', or = [];
  if (phone) { on = (e) => { if (!mine()) return; if (e.k === 'heard') { last = e.text; onText?.(last); } else if (e.k === 'level') onLevel?.(e.v); else if (e.k === 'end') { on = null; or = (e.or || []).filter((x) => x && x !== e.text); onEnd?.(e.text || last, or, e.pcm); } }; phone.voice('hear', { lang: LANG, words, raw: !!raw }).then((r) => { if (!mine()) return; if (r?.err) { on = null; onErr?.(r.err); } else onStart?.(); }); return () => { if (mine()) { turn++; on = null; phone.voice('stop'); } }; }
  if (!Ear) { onErr?.('none'); return () => {}; } const r = new Ear(); r.lang = LANG; r.interimResults = true; r.maxAlternatives = 1; r.onstart = () => mine() && onStart?.(); r.onresult = (e) => { if (!mine()) return; last = [...e.results].map((x) => x[0].transcript).join(' '); onText?.(last); }; r.onerror = (e) => { if (!mine() || ['no-speech', 'aborted'].includes(e.error)) return; turn++; onErr?.(e.error === 'not-allowed' || e.error === 'service-not-allowed' ? 'denied' : 'busy'); }; r.onend = () => { if (mine()) { turn++; onEnd?.(last); } }; try { r.start(); } catch { onErr?.('busy'); } return () => { if (mine()) { turn++; try { r.abort(); } catch { /* it was over already */ } } };
}
/** Whoever listens has heard enough */
export const enough = () => phone?.voice('enough');

// ---- the voice from our server: what they have by heart lies there as it was spoken once (MP3), what is made anew comes as mu-law, 24000 numbers a second
const LAW = Float32Array.from({ length: 256 }, (_, i) => { const u = ~i & 255, e = (u >> 4) & 7, s = (((u & 15) << 3) + 132 << e) - 132; return (u & 128 ? -s : s) / 32768; }), kept = new Map();
/** how much higher than the voice itself it is played, or 0: there is no voice */
export const cloud = () => app.get().config?.tongue || 0;
/** may this one hear whole answers, which are made anew each time? */
export const free = () => !!app.get().config?.tongueFree;
/** without the silence around it, and as loud as all the others */
function neat(f, rate) {
  let m = 0; for (let i = 0; i < f.length; i += 7) m = Math.max(m, Math.abs(f[i])); if (!m) return f; const low = m * 0.012, n = f.length; let a = 0, b = n - 1; while (a < n && Math.abs(f[a]) < low) a++; while (b > a && Math.abs(f[b]) < low) b--; const g = f.slice(Math.max(0, a - Math.round(rate * 0.03)), Math.min(n, b + Math.round(rate * 0.09)));
  let q = 0, k = 0; const step = Math.max(1, Math.round(rate * 0.02)); for (let i = 0; i + step < g.length; i += step) { let e = 0; for (let j = i; j < i + step; j += 3) e += g[j] * g[j]; e = (e * 3) / step; if (e > m * m * 0.004) { q += e; k++; } } const up = Math.min(0.97 / m, k ? 0.17 / Math.sqrt(q / k) : 1); for (let i = 0; i < g.length; i++) g[i] *= up; return g;
}
const heard = async (raw) => { const C = window.OfflineAudioContext || window.webkitOfflineAudioContext, c = C ? new C(1, 1, 44100) : audio(), b = await new Promise((ok, no) => { const p = c.decodeAudioData(raw, ok, no); p?.then?.(ok, no); }), f = new Float32Array(b.getChannelData(0)); return { f: neat(f, b.sampleRate), rate: b.sampleRate }; };
/** what is said, as numbers. own: one of the sentences they have by heart, the same for everybody */
function sound(text, her, own) {
  const k = `${own ? 1 : 0}${her ? 1 : 0}${text}`; if (kept.has(k)) return kept.get(k); const stop = new AbortController(), t = setTimeout(() => stop.abort(), own ? 7000 : 12000);
  const p = fetch('/api/buddy/voice', { method: 'POST', headers: { 'x-blink': '1', 'content-type': 'application/json' }, body: JSON.stringify({ text, her: !!her, own: !!own }), credentials: 'same-origin', signal: stop.signal }).then(async (r) => { if (!r.ok) throw new Error('mute'); const raw = await r.arrayBuffer(); if (r.headers.get('content-type') === 'audio/mpeg') return heard(raw); const b = new Uint8Array(raw), f = new Float32Array(b.length); for (let i = 0; i < b.length; i++) f[i] = LAW[b[i]]; return { f: neat(f, 24000), rate: 24000 }; }).finally(() => clearTimeout(t));
  kept.set(k, p); p.catch(() => kept.delete(k)); if (kept.size > 30) kept.delete(kept.keys().next().value); return p;
}
/** has a sentence ready before it is needed */
export const ahead = (text, her) => { if (cloud() && !EN) sound(text, her, true).catch(() => {}); };
/** plays it. onLevel: how loud it is just now, for the lips. → stop() */
function play({ f, rate }, { onStart, onLevel, onDone }) {
  const a = audio(), up = cloud() || 1, s = a.createBufferSource(), g = a.createGain(), b = a.createBuffer(1, f.length, rate); b.getChannelData(0).set(f); s.buffer = b; s.playbackRate.value = up; g.gain.value = 1.15; s.connect(g).connect(a.destination); const secs = f.length / rate / up; let t0 = a.currentTime, over = false, raf = 0; const at = Date.now(), one = Math.round(rate / 60), far = Math.round(rate / 30);
  const end = () => { if (over) return; over = true; cancelAnimationFrame(raf); clearTimeout(late); onDone(); }, late = setTimeout(end, secs * 1000 + 700), look = () => { if (over) return; const i = Math.floor((a.state === 'running' ? a.currentTime - t0 : (Date.now() - at) / 1000) * up * rate); let m = 0, n = 0; for (let q = Math.max(0, i - one); q < Math.min(f.length, i + far); q += 7) { m += Math.abs(f[q]); n++; } onLevel?.(n ? Math.min(1, (m / n) * 9) : 0); raf = requestAnimationFrame(look); };
  s.onended = end; s.start(); onStart?.(secs); look(); return () => { if (over) return; over = true; cancelAnimationFrame(raf); clearTimeout(late); try { s.stop(); } catch { /* it had not begun */ } };
}

/** A short word while the answer is under way. Whatever is told next waits until it is said */
let hum = null;
export function murmur(text, her, { onStart, onLevel, onDone } = {}) {
  let halt = null, over = false, ok; const h = { over: new Promise((r) => { ok = r; }) }, end = () => { if (over) return; over = true; if (hum === h) hum = null; onDone?.(); ok(); }; h.stop = () => { if (over) return; halt?.(); end(); }; hum = h;
  sound(text, her, true).then((f) => { if (!over) halt = play(f, { onStart, onLevel, onDone: end }); }).catch(end); return h;
}
export const unhum = () => hum?.stop();

const voices = () => { const l = window.speechSynthesis?.getVoices?.() || [], two = LANG.slice(0, 2); return l.filter((v) => v.lang?.toLowerCase().startsWith(two)); };
try { window.speechSynthesis?.getVoices?.(); } catch { /* none here */ }
/** Says it. her: a woman's voice. quiet: only the lips move. onAt(i): so many letters are said. → stop() */
export function tell(text, { her, quiet, own, or, onStart, onAt, onLevel, onDone } = {}) {
  const my = ++turn, mine = () => my === turn, done = () => { if (mine()) { turn++; on = null; onDone?.(); } }; let t = 0; const mute = () => { onStart?.(); t = setTimeout(done, 350 + text.length * 72); return () => { if (mine()) { turn++; clearTimeout(t); } }; };
  if (!quiet && cloud() && /[\u0600-\u06ff]/.test(text)) { let halt = null, dead = false; sound(text, her, own).catch((e) => { if (or) return sound(or, her, own); throw e; }).then(async (f) => { await hum?.over; if (dead || !mine()) return; halt = play(f, { onStart, onLevel, onDone: done }); }).catch(() => { if (!dead && mine()) halt = mute(); }); return () => { dead = true; halt?.(); if (mine()) turn++; }; }
  if (quiet || !EN) return mute();
  if (phone) { on = (e) => { if (!mine()) return; if (e.k === 'said') onStart?.(); else if (e.k === 'at') onAt?.(e.i); else if (e.k === 'done') done(); }; phone.voice('say', { text, lang: LANG, her: !!her, rate: 1.04, pitch: 1.12 }); t = setTimeout(done, 5000 + text.length * 160); return () => { if (mine()) { turn++; on = null; clearTimeout(t); phone.voice('hush'); } }; }
  const s = window.speechSynthesis, l = s ? voices() : []; if (!s || (!l.length && !native)) return mute(); s.cancel(); const u = new SpeechSynthesisUtterance(text), v = l.find((x) => x.lang.replace('_', '-') === LANG) || l[0]; if (v) u.voice = v; u.lang = LANG; u.pitch = her ? 1.45 : 1.15; u.rate = 1.03; let began = false; u.onstart = () => { began = true; if (mine()) onStart?.(); }; u.onboundary = (e) => mine() && onAt?.(e.charIndex); u.onend = done; u.onerror = done; s.speak(u);
  setTimeout(() => { if (!began && mine()) { s.cancel(); onStart?.(); t = setTimeout(done, text.length * 72); } }, 1600); return () => { if (mine()) { turn++; clearTimeout(t); s.cancel(); } }; // a voice that never begins does not hold anything up
}
