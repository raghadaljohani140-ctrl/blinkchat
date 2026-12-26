// A row that is pushed along and comes to rest with one of its buttons in the middle: that one is chosen. The filters on a face, the games and the filters of a picture stand in such rows.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { buzz } from '../shared/util.js';

// each button carries its name in data-k. still: tells whether the row has to stand still just now
export function useRow(value, onPick, still = () => false) {
  const box = useRef(), wait = useRef(0), at = useRef(value), [near, setNear] = useState(value), rests = useRef(false), stop = useRef(); stop.current = still;
  const gap = (el) => { const r = box.current.getBoundingClientRect(), q = el.getBoundingClientRect(); return q.left + q.width / 2 - r.left - r.width / 2; }, els = () => [...box.current.querySelectorAll('button')], to = (k) => { const el = els().find((e) => e.dataset.k === k); if (el) box.current.scrollTo({ left: box.current.scrollLeft + gap(el), behavior: 'smooth' }); };
  // it opens with the last one in the ring. On an iPhone a row that has only just been laid out comes to rest one further, which would put another face on after every shot: it is set right until it stands
  const open = (n) => { const b = box.current, el = b && els().find((e) => e.dataset.k === at.current); if (!el) { rests.current = true; return; } const g = gap(el); if (Math.abs(g) > 1) b.scrollLeft += g; if (n > 0) requestAnimationFrame(() => open(Math.abs(g) > 1 ? n - 1 : Math.min(n - 1, 2))); else { rests.current = true; scroll(); } };
  useLayoutEffect(() => { open(12); }, []); useEffect(() => { const b = box.current, no = (e) => { if (stop.current()) e.preventDefault(); }; b.addEventListener('touchmove', no, { passive: false }); return () => { b.removeEventListener('touchmove', no); clearTimeout(wait.current); }; }, []);
  useEffect(() => { if (rests.current && value !== at.current) to(value); }, [value]); // chosen somewhere else
  const scroll = () => { if (!rests.current) return; let best = null, d = 1e9; for (const e of els()) { const x = Math.abs(gap(e)); if (x < d) { d = x; best = e.dataset.k; } } if (best !== at.current) { at.current = best; setNear(best); buzz('notch'); } clearTimeout(wait.current); wait.current = setTimeout(() => { if (at.current !== value) onPick(at.current); }, 110); };
  return { box, near, gap, to, scroll };
}
