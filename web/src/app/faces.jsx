// The row under the picture of the camera, as in Snapchat: it stands there from the start. In the ring lies the plain picture; whatever is pushed into it is on the face, or is played.
import { PiXBold } from 'react-icons/pi';
import { cx } from '../shared/util.js';
import { Dot, useRow } from './row.jsx';

const PITCH = 60, ASIDE = 18; // from one circle to the next; the ring in the middle needs more room than they do, so those beside it step back
const lay = (el, d) => { if (!el.dataset.k && el.previousElementSibling) { const a = el.previousElementSibling.style, far = Math.abs(d); a.opacity = Math.max(0, 1 - far / 44); a.pointerEvents = far > 22 ? 'none' : ''; } const i = el.firstElementChild, k = Math.max(0, 1 - Math.abs(d) / PITCH); i.style.transform = `translateX(${Math.max(-1, Math.min(1, d / PITCH)) * ASIDE}px) scale(${1 + 0.44 * k})`; };
/** value: which one is on, '' for none; press: what the shutter does; held: the row stands still while something is recorded; aside: what stands to the left of the ring as long as nothing is on, and goes along with the row */
export function LensRow({ list, value, onPick, press, held, off, ring, aside }) {
  const all = [{ k: '', name: '' }, ...list], { box, near, gap, to, scroll } = useRow(value, onPick, { still: () => held || press.held(), lay });
  return <div className={cx('flt', held && 'held')}>{near && <button className="fc-off" aria-label="بدون فلتر" onClick={() => to('')}><PiXBold /></button>}
    <div className="fc-row" dir="ltr" ref={box} onScroll={scroll}>{aside && <span className="fc-aside">{aside}</span>}{all.map((f) => { const mid = f.k === near; return <button key={f.k} data-k={f.k} className={cx(mid && 'on', !f.k && 'none')} aria-label={mid ? 'التقاط' : f.name || 'بدون فلتر'} aria-pressed={mid} disabled={mid && off} onContextMenu={(e) => e.preventDefault()} onPointerDown={(e) => { if (mid && Math.abs(gap(e.currentTarget)) < 12) press.down(e); }} onPointerMove={press.slide} onPointerUp={press.up} onPointerCancel={press.drop} onClick={() => { if (!mid) to(f.k); }}><i>{f.k && <Dot en={f.en} p={f.p} of={f.of} />}</i></button>; })}</div>{ring}</div>;
}
