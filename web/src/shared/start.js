// An iPhone that saves its battery (وضع توفير الطاقة) lets no video begin by itself, not even a silent one: each waits for a finger, and a page that knows nothing of it stands still.
// What the iPhone app calls in the page counts as a finger. So a video that was refused is begun once more from inside an answer of the app, which it is asked for at once: nobody sees anything
// of all that. In a browser it begins with the next touch, and wears a sign for that long (.shot:has(> video[data-wait]) in styles/stage.css).
import { native } from './util.js';

const P = HTMLMediaElement.prototype, play = P.play, pause = P.pause, wanted = new WeakSet(), refused = (e) => e?.name === 'NotAllowedError'; let held = [], asked = 0, by = -1e4;
const sign = (v, on) => v.toggleAttribute('data-wait', !!on), ask = () => { if (asked) return; asked = setTimeout(() => { asked = 0; }, 900); native.vid('wake'); }; // it knows no such thing, and says so: that is the answer
function begin() {
  const l = held; held = []; for (const h of l) {
    if (!wanted.has(h.v)) { sign(h.v); h.no(new DOMException('it is not wanted any more', 'AbortError')); continue; }
    play.call(h.v).then(() => { sign(h.v); h.ok(); }, (e) => { if (!refused(e) || !wanted.has(h.v)) { sign(h.v); h.no(e); return; } held.push(h); if (native?.vid && ++h.k < 3) ask(); else sign(h.v, true); });
  }
}
const hold = (v) => new Promise((ok, no) => { held.push({ v, ok, no, k: 0 }); if (native?.vid) ask(); else sign(v, true); });
P.play = function () {
  wanted.add(this); const p = play.call(this); if (!p?.catch || !(this instanceof HTMLVideoElement)) return p;
  return p.catch((e) => { if (!refused(e) || !wanted.has(this) || (!native?.vid && !this.muted)) throw e; return hold(this); }); // aloud, in a browser: whoever asked tries it silently first
};
P.pause = function () { wanted.delete(this); return pause.call(this); };
/** Begins a video as soon as it may, aloud or not: with the next touch at the latest. */
export const starts = (v) => { v?.play().catch((e) => { if (refused(e) && wanted.has(v)) hold(v).catch(() => {}); }); };

if (native?.vid && window.__blink) { const said = window.__blink; window.__blink = (id, x) => { clearTimeout(asked); asked = 0; if (held.length) begin(); said(id, x); }; }
for (const t of ['click', 'touchend', 'keydown']) window.addEventListener(t, () => { if (held.length) { by = performance.now(); begin(); } }, true);
/** It was this touch that began a video: then it means nothing else. */
export const justBegan = () => performance.now() - by < 700;
