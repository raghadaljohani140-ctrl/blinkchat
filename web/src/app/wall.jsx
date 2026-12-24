// The trend, laid out as Snapchat lays out its Discover: two equal cards side by side and close together, row after row without an end. The videos that can be
// seen play inside their cards one after the other, without a sound, and the one that comes next is ready by then. A touch opens the clip.
import { memo, useCallback, useEffect, useRef, useState } from 'react';
import { PiEyeBold, PiPlayBold, PiSpeakerSlashFill } from 'react-icons/pi';
import { sheetsOpen } from '../shared/ui.jsx';
import { cx, n } from '../shared/util.js';
import { useMe } from './state.js';
import { Shot, Thumb } from './bits.jsx';

const EACH = 6000, SLOW = 9000; // how long one plays before the next has its turn, and how long one that does not come is waited for
const Big = memo(function Big({ x, on, near, alone, ready, done }) {
  const { s } = x, film = s.kind === 'video', [ok, setOk] = useState(false), plays = on && ok; useEffect(() => { if (!on && !near) setOk(false); }, [on, near]);
  useEffect(() => { if (!on) return undefined; if (ok) ready(x.k); const t = setTimeout(() => done(x.k), ok ? EACH : SLOW); return () => clearTimeout(t); }, [on, ok]);
  return <button className="scard big" data-k={x.k} data-film={film || undefined} onClick={x.open}><Thumb m={s.media} fx={s.fx} overlay={s.overlay} />{(on || near) && <span className={cx('inplay', plays && 'on')}><Shot m={s.media} fx={s.fx} overlay={s.overlay} play={on} near={near} muted loop={alone} onReady={() => setOk(true)} onEnd={() => done(x.k)} /></span>}
    {x.parts > 1 && <span className="parts" aria-hidden="true">{Array.from({ length: Math.min(x.parts, 9) }, (_, i) => <i key={i} />)}</span>}{film && !plays && <i className="canplay"><PiPlayBold /></i>}{plays && <i className="hushed"><PiSpeakerSlashFill /></i>}
    <span className="sc"><b>{x.title}</b>{(x.by || x.views > 0) && <small>{x.by}{x.views > 0 && <span><PiEyeBold />{n(x.views)}</span>}</small>}</span></button>;
});
/** items: { k, s, title, by, views, parts, open }. live: this page is what the person sees. tail: what closes a row that would end with a hole */
export function Wall({ items, live, tail }) {
  const box = useRef(), [st, set] = useState({ on: '', next: '' }), saver = useMe().prefs.saver, [open, setOpen] = useState(!document.hidden), can = live && open && !saver && !matchMedia('(prefers-reduced-motion: reduce)').matches;
  useEffect(() => { const v = () => setOpen(!document.hidden); document.addEventListener('visibilitychange', v); return () => document.removeEventListener('visibilitychange', v); }, []);
  const seen = useCallback(() => { // the videos whose cards can be seen nearly whole, in the order one reads them
    const b = box.current, R = b?.closest('.body')?.getBoundingClientRect(); if (!R) return []; const bar = document.querySelector('.tabbar')?.getBoundingClientRect().top || innerHeight, foot = Math.min(R.bottom, bar);
    return [...b.children].filter((c) => { if (!c.dataset.film) return false; const r = c.getBoundingClientRect(); return Math.min(r.bottom, foot) - Math.max(r.top, R.top) > r.height * 0.7; }).map((c) => c.dataset.k);
  }, []), after = (l, k) => l[(l.indexOf(k) + 1) % l.length] || '';
  const look = useCallback(() => set((o) => { const l = seen(); return l.includes(o.on) ? o : { on: l[0] || '', next: '' }; }), [seen]), ready = useCallback((k) => set((o) => { if (o.on !== k) return o; const x = after(seen(), k); return x === k || x === o.next ? o : { on: k, next: x }; }), [seen]);
  const done = useCallback((k) => set((o) => { if (o.on !== k || sheetsOpen()) return o; const x = after(seen(), k); return x === k ? o : { on: x, next: '' }; }), [seen]);
  useEffect(() => { // it starts when the finger rests, and goes on with what is on the screen by then
    if (!can) { set({ on: '', next: '' }); return undefined; } const b = box.current.closest('.body'); let t = setTimeout(look, 350); const on = () => { clearTimeout(t); t = setTimeout(look, 180); }; b.addEventListener('scroll', on, { passive: true }); return () => { clearTimeout(t); b.removeEventListener('scroll', on); };
  }, [can, look, items.length > 0]);
  return <div className="wall" ref={box}>{items.map((x) => <Big key={x.k} x={x} on={st.on === x.k} near={st.next === x.k} alone={st.on === x.k && !st.next} ready={ready} done={done} />)}{tail}</div>;
}
