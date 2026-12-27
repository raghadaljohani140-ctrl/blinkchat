// A row that is pushed along and comes to rest with one of its buttons in the middle: that one is chosen. The filters on a face, the games and the filters of a picture stand in such rows.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { buzz } from '../shared/util.js';
import { fxCss } from './fx.js';

// what is seen of each of them: a small picture of nature with its name on it. p: which of the pictures in /pics/1.jpg (10 in a row, 4 rows); fx: colours that lie on it; of: a picture of what is worn (/fx/1/dots.jpg, 4 in a row, 3 rows)
export const Dot = ({ en, p, fx, of }) => <><span className={`dot${of === undefined ? '' : ' of'}`} style={{ backgroundPosition: of === undefined ? `${((p % 10) * 100) / 9}% ${(Math.floor(p / 10) * 100) / 3}%` : `${((of % 4) * 100) / 3}% ${(Math.floor(of / 4) * 100) / 2}%`, filter: fxCss(fx) }} /><b className={`dot-n n${Math.min(5, Math.max(3, en.length))}`} dir="ltr">{en}</b></>;

// each button carries its name in data-k. still: tells whether the row has to stand still just now; lay(button, how far it is from the middle): moves what is in it
export function useRow(value, onPick, { still = () => false, lay } = {}) {
  const box = useRef(), wait = useRef(0), at = useRef(value), [near, setNear] = useState(value), rests = useRef(false), now = useRef(); now.current = { still, value, onPick };
  const gap = (el) => { const r = box.current.getBoundingClientRect(), q = el.getBoundingClientRect(); return q.left + q.width / 2 - r.left - r.width / 2; }, els = () => [...box.current.querySelectorAll('[data-k]')], to = (k) => { const el = els().find((e) => e.dataset.k === k); if (el) box.current.scrollTo({ left: box.current.scrollLeft + gap(el), behavior: 'smooth' }); };
  // it opens with the last one in the ring. On an iPhone a row that has only just been laid out comes to rest one further, which would put another face on after every shot: it is set right until it stands
  const open = (n) => { const b = box.current, el = b && els().find((e) => e.dataset.k === at.current); if (!el) { rests.current = true; return; } const g = gap(el); if (Math.abs(g) > 1) b.scrollLeft += g; if (lay) for (const e of els()) lay(e, gap(e)); if (n > 0) requestAnimationFrame(() => open(Math.abs(g) > 1 ? n - 1 : Math.min(n - 1, 2))); else { rests.current = true; scroll(); } };
  useLayoutEffect(() => { open(12); }, []); useEffect(() => { const b = box.current, no = (e) => { if (now.current.still()) e.preventDefault(); }; b.addEventListener('touchmove', no, { passive: false }); return () => { b.removeEventListener('touchmove', no); clearTimeout(wait.current); }; }, []);
  useEffect(() => { if (rests.current && value !== at.current) to(value); }, [value]); // chosen somewhere else
  const scroll = () => { if (!rests.current) return; let best = null, d = 1e9; for (const e of els()) { const g = gap(e), x = Math.abs(g); lay?.(e, g); if (x < d) { d = x; best = e.dataset.k; } } if (best !== at.current) { at.current = best; setNear(best); buzz('notch'); } clearTimeout(wait.current); wait.current = setTimeout(() => { if (at.current !== now.current.value) now.current.onPick(at.current); }, 110); };
  return { box, near, gap, to, scroll };
}
