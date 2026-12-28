// The ears and the voice of the character (buddy.jsx). In the iPhone app, from its version 11 on, both are the phone's own (ios/App/Voice.swift); in a browser they are the browser's, where it has any.
import { EN } from '../shared/lang.js';
import { native } from '../shared/util.js';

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

const voices = () => { const l = window.speechSynthesis?.getVoices?.() || [], two = LANG.slice(0, 2); return l.filter((v) => v.lang?.toLowerCase().startsWith(two)); };
try { window.speechSynthesis?.getVoices?.(); } catch { /* none here */ }
/** Says it. her: a woman's voice. quiet: only the lips move. onAt(i): so many letters are said. → stop() */
export function tell(text, { her, quiet, onStart, onAt, onDone } = {}) {
  const my = ++turn, mine = () => my === turn, done = () => { if (mine()) { turn++; on = null; onDone?.(); } }; let t = 0; const mute = () => { onStart?.(); t = setTimeout(done, 350 + text.length * 72); return () => { if (mine()) { turn++; clearTimeout(t); } }; }; if (quiet) return mute();
  if (phone) { on = (e) => { if (!mine()) return; if (e.k === 'said') onStart?.(); else if (e.k === 'at') onAt?.(e.i); else if (e.k === 'done') done(); }; phone.voice('say', { text, lang: LANG, her: !!her, rate: 1.04, pitch: 1.12 }); t = setTimeout(done, 5000 + text.length * 160); return () => { if (mine()) { turn++; on = null; clearTimeout(t); phone.voice('hush'); } }; }
  const s = window.speechSynthesis, l = s ? voices() : []; if (!s || (!l.length && !native)) return mute(); s.cancel(); const u = new SpeechSynthesisUtterance(text), v = l.find((x) => x.lang.replace('_', '-') === LANG) || l[0]; if (v) u.voice = v; u.lang = LANG; u.pitch = her ? 1.45 : 1.15; u.rate = 1.03; let began = false; u.onstart = () => { began = true; if (mine()) onStart?.(); }; u.onboundary = (e) => mine() && onAt?.(e.charIndex); u.onend = done; u.onerror = done; s.speak(u);
  setTimeout(() => { if (!began && mine()) { s.cancel(); onStart?.(); t = setTimeout(done, text.length * 72); } }, 1600); return () => { if (mine()) { turn++; clearTimeout(t); s.cancel(); } }; // a voice that never begins does not hold anything up
}
