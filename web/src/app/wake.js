// «يا سيف»: whoever has switched it on calls Saif or Qamar by name, and nobody touches anything. The app from version 13 on listens for it (ios/App/Wake.swift) and hands over what it made of the words; whether somebody was called is decided in orders.js.
import { EN } from '../shared/lang.js';
import { keep, native } from '../shared/util.js';
import { WORDS, called } from './orders.js';
import { sharp, wakes } from './voice.js';

const phone = (native?.v || 0) >= 13 ? native : null, LANG = EN ? 'en-US' : 'ar-SA';
export const canWake = () => !!phone;
export const wakeOn = () => canWake() && !!keep.get('wake');
/** may what is said near the phone go to Apple, where the phone does not know the language by itself? */
const far = () => !!keep.get('wakefar');

let ear = null, asked = null; // asked: somebody has been called, and is still speaking
const loud = () => [...document.querySelectorAll('video, audio')].some((v) => !v.paused && !v.muted && v.volume > 0), typing = () => /^(?:INPUT|TEXTAREA)$/.test(document.activeElement?.tagName || '');
wakes((e) => {
  if (e.k === 'near') { const c = called(e.text) || (e.or || []).map(called).find(Boolean); if (asked) { asked.near(c || asked.last); return; } if (!c || !ear) return; phone.voice('got'); let ok, t = 0; const a = { who: c.who, last: c, done: new Promise((r) => { ok = r; }), near: (x) => { a.last = x; clearTimeout(t); t = setTimeout(() => a.end(x), 5000); a.on?.(x.rest); }, end: (x) => { clearTimeout(t); if (asked === a) asked = null; ok(x); } }; asked = a; a.near(c); ear.call(a); }
  else if (e.k === 'called' && asked) { const a = asked, c = called(e.text) || a.last, or = (e.or || []).map((x) => called(x)?.rest).filter((x) => x && x !== c.rest); if (e.pcm && c.rest) { a.near(c); sharp(e.pcm).then((x) => { const y = x && (called(x)?.rest || ''); a.end(y ? { ...c, rest: y, or: [c.rest, ...or].filter((z) => z !== y) } : { ...c, or }); }); } else a.end({ ...c, or }); }
  else if (e.k === 'slept' && asked) asked.end(asked.last);
  else if (e.k === 'far') { keep.set('wake', 0); keep.set('wakepoor', 1); ear?.lost(); }
});
/** Listens for a name for as long as it may. call(a): somebody was called; a.on(words) while they speak on, a.done: { who, rest, or }. → stop() */
export function listenFor({ call, lost }) {
  const me = { call, lost }; ear = me; let off = false; const words = EN ? ['Saif', 'Qamar', 'Hey Saif', 'Hey Qamar'] : [...(/* ar */ 'يا سيف|مرحبا سيف|هلا سيف|يا قمر|مرحبا قمر|هلا قمر'.split('|')), ...WORDS];
  const look = async () => { if (off || asked) return; if (document.hidden) return; if (typing() || (far() && loud())) { phone.voice('nowait'); return; } const r = await phone.voice('wait', { lang: LANG, words, far: far(), raw: keep.get('earok', null) === 1 }); if (off) { if (!asked && ear === null) phone.voice('nowait'); return; } if (r?.err === 'denied' || r?.err === 'none') { off = true; clearInterval(k); } else if (r?.err === 'far') { off = true; clearInterval(k); keep.set('wake', 0); keep.set('wakepoor', 1); lost(); } };
  const k = setInterval(look, 3000), soon = setTimeout(look, 350), focus = () => setTimeout(look, 60); addEventListener('focusin', focus); document.addEventListener('visibilitychange', focus);
  return () => { off = true; if (ear === me) ear = null; clearInterval(k); clearTimeout(soon); removeEventListener('focusin', focus); document.removeEventListener('visibilitychange', focus); if (!asked) phone.voice('nowait'); };
}
/** does the phone know the language by itself? */
export const alone = async () => !keep.get('wakepoor') && !!(await phone.voice('can', { lang: LANG }))?.here;
