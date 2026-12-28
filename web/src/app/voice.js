// The ears and the voice of the character (buddy.jsx). Its ears are the phone's own (ios/App/Voice.swift, from version 11 of the app on) or the browser's. Its voice comes from our server (server/lib/tongue.js), where a company of voices
// makes it: the Arabic voice of a phone sounds like a machine, so without that one the character only moves its lips, and what it says stands there. In English the phone's own voice will do.
import { EN } from '../shared/lang.js';
import { native } from '../shared/util.js';
import { app, audio } from './state.js';

const phone = native?.voice ? native : null, Ear = !native && (window.SpeechRecognition || window.webkitSpeechRecognition), LANG = EN ? 'en-US' : 'ar-SA'; let on = null, turn = 0;
window.blinkVoice = (e) => on?.(e);
export const canHear = () => !!(phone || Ear);
/** Listens until somebody has finished a sentence. words: names that may come. → stop() */
export function hear({ words = [], onStart, onText, onLevel, onEnd, onErr }) {
  const my = ++turn, mine = () => my === turn; let last = '';
  if (phone) { on = (e) => { if (!mine()) return; if (e.k === 'heard') { last = e.text; onText?.(last); } else if (e.k === 'level') onLevel?.(e.v); else if (e.k === 'end') { on = null; onEnd?.(e.text || last); } }; phone.voice('hear', { lang: LANG, words }).then((r) => { if (!mine()) return; if (r?.err) { on = null; onErr?.(r.err); } else onStart?.(); }); return () => { if (mine()) { turn++; on = null; phone.voice('stop'); } }; }
  if (!Ear) { onErr?.('none'); return () => {}; } const r = new Ear(); r.lang = LANG; r.interimResults = true; r.maxAlternatives = 1; r.onstart = () => mine() && onStart?.(); r.onresult = (e) => { if (!mine()) return; last = [...e.results].map((x) => x[0].transcript).join(' '); onText?.(last); }; r.onerror = (e) => { if (!mine() || ['no-speech', 'aborted'].includes(e.error)) return; turn++; onErr?.(e.error === 'not-allowed' || e.error === 'service-not-allowed' ? 'denied' : 'busy'); }; r.onend = () => { if (mine()) { turn++; onEnd?.(last); } }; try { r.start(); } catch { onErr?.('busy'); } return () => { if (mine()) { turn++; try { r.abort(); } catch { /* it was over already */ } } };
}
/** Whoever listens has heard enough */
export const enough = () => phone?.voice('enough');

// ---- the voice from our server: mu-law, 24000 numbers a second
const LAW = Float32Array.from({ length: 256 }, (_, i) => { const u = ~i & 255, e = (u >> 4) & 7, s = (((u & 15) << 3) + 132 << e) - 132; return (u & 128 ? -s : s) / 32768; }), kept = new Map();
export const cloud = () => app.get().config?.tongue || 0;
/** what is said, as numbers. own: one of our own sentences, the same for everybody */
function sound(text, her, own) {
  const k = `${her ? 1 : 0}${text}`; if (kept.has(k)) return kept.get(k); const stop = new AbortController(), t = setTimeout(() => stop.abort(), 9000);
  const p = fetch('/api/buddy/voice', { method: 'POST', headers: { 'x-blink': '1', 'content-type': 'application/json' }, body: JSON.stringify({ text, her: !!her, own: !!own }), credentials: 'same-origin', signal: stop.signal }).then(async (r) => { if (!r.ok) throw new Error('mute'); const b = new Uint8Array(await r.arrayBuffer()), f = new Float32Array(b.length); for (let i = 0; i < b.length; i++) f[i] = LAW[b[i]]; return f; }).finally(() => clearTimeout(t));
  kept.set(k, p); p.catch(() => kept.delete(k)); if (kept.size > 30) kept.delete(kept.keys().next().value); return p;
}
/** has a sentence ready before it is needed */
export const ahead = (text, her) => { if (cloud()) sound(text, her, true).catch(() => {}); };
/** plays it. onLevel: how loud it is just now, for the lips. → stop() */
function play(f, { onStart, onLevel, onDone }) {
  const a = audio(), up = cloud() || 1, s = a.createBufferSource(), g = a.createGain(), b = a.createBuffer(1, f.length, 24000); b.getChannelData(0).set(f); s.buffer = b; s.playbackRate.value = up; g.gain.value = 1.25; s.connect(g).connect(a.destination); const secs = f.length / 24000 / up; let t0 = a.currentTime, over = false, raf = 0; const at = Date.now();
  const end = () => { if (over) return; over = true; cancelAnimationFrame(raf); clearTimeout(late); onDone(); }, late = setTimeout(end, secs * 1000 + 700), look = () => { if (over) return; const i = Math.floor((a.state === 'running' ? a.currentTime - t0 : (Date.now() - at) / 1000) * up * 24000); let m = 0; for (let q = Math.max(0, i - 400); q < Math.min(f.length, i + 800); q += 5) m += Math.abs(f[q]); onLevel?.(Math.min(1, (m / 240) * 9)); raf = requestAnimationFrame(look); };
  s.onended = end; s.start(); onStart?.(secs); look(); return () => { if (over) return; over = true; cancelAnimationFrame(raf); clearTimeout(late); try { s.stop(); } catch { /* it had not begun */ } };
}

const voices = () => { const l = window.speechSynthesis?.getVoices?.() || [], two = LANG.slice(0, 2); return l.filter((v) => v.lang?.toLowerCase().startsWith(two)); };
try { window.speechSynthesis?.getVoices?.(); } catch { /* none here */ }
/** Says it. her: a woman's voice. quiet: only the lips move. onAt(i): so many letters are said. → stop() */
export function tell(text, { her, quiet, own, onStart, onAt, onLevel, onDone } = {}) {
  const my = ++turn, mine = () => my === turn, done = () => { if (mine()) { turn++; on = null; onDone?.(); } }; let t = 0; const mute = () => { onStart?.(); t = setTimeout(done, 350 + text.length * 72); return () => { if (mine()) { turn++; clearTimeout(t); } }; };
  if (!quiet && cloud()) { let halt = null, dead = false; sound(text, her, own).then((f) => { if (dead || !mine()) return; halt = play(f, { onStart, onLevel, onDone: done }); }).catch(() => { if (!dead && mine()) halt = mute(); }); return () => { dead = true; halt?.(); if (mine()) turn++; }; }
  if (quiet || !EN) return mute();
  if (phone) { on = (e) => { if (!mine()) return; if (e.k === 'said') onStart?.(); else if (e.k === 'at') onAt?.(e.i); else if (e.k === 'done') done(); }; phone.voice('say', { text, lang: LANG, her: !!her, rate: 1.04, pitch: 1.12 }); t = setTimeout(done, 5000 + text.length * 160); return () => { if (mine()) { turn++; on = null; clearTimeout(t); phone.voice('hush'); } }; }
  const s = window.speechSynthesis, l = s ? voices() : []; if (!s || (!l.length && !native)) return mute(); s.cancel(); const u = new SpeechSynthesisUtterance(text), v = l.find((x) => x.lang.replace('_', '-') === LANG) || l[0]; if (v) u.voice = v; u.lang = LANG; u.pitch = her ? 1.45 : 1.15; u.rate = 1.03; let began = false; u.onstart = () => { began = true; if (mine()) onStart?.(); }; u.onboundary = (e) => mine() && onAt?.(e.charIndex); u.onend = done; u.onerror = done; s.speak(u);
  setTimeout(() => { if (!began && mine()) { s.cancel(); onStart?.(); t = setTimeout(done, text.length * 72); } }, 1600); return () => { if (mine()) { turn++; clearTimeout(t); s.cancel(); } }; // a voice that never begins does not hold anything up
}
