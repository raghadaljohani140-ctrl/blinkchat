// While somebody talks with Saif or Qamar nothing else is heard: every clip and every sound under it goes on unheard, and comes back by itself (buddy.jsx). Whoever sets a player's «muted» meanwhile, or starts another one, sets what will hold afterwards.
import { isIOS, native } from './util.js';

const P = window.HTMLMediaElement?.prototype, D = P && Object.getOwnPropertyDescriptor(P, 'muted'), can = !!D?.set && (!!native || !isIOS); // a page in Safari stops a clip that is to sound again without a finger
const all = new Set(), want = new WeakMap(); let quiet = false; // all: every player that has been started, as long as there is one
const each = (f) => { for (const r of all) { const e = r.deref(); if (e) f(e); else all.delete(r); } };
if (can) {
  Object.defineProperty(P, 'muted', { configurable: true, enumerable: D.enumerable, get() { return quiet && want.has(this) ? want.get(this) : D.get.call(this); }, set(v) { if (quiet) { want.set(this, !!v); D.set.call(this, true); } else D.set.call(this, v); } });
  const known = new WeakSet(), play = P.play; P.play = function (...x) { if (!known.has(this)) { known.add(this); all.add(new WeakRef(this)); } if (quiet) still(this); return play.apply(this, x); };
}
const still = (e) => { if (!want.has(e)) want.set(e, D.get.call(e)); D.set.call(e, true); };
export function hush(on) {
  if (!can || quiet === !!on) return;
  if (on) { quiet = true; each(still); document.querySelectorAll('video, audio').forEach(still); }
  else { const l = new Set(document.querySelectorAll('video, audio')); each((e) => l.add(e)); quiet = false; l.forEach((e) => { if (want.has(e)) { D.set.call(e, want.get(e)); want.delete(e); } }); }
}
