// What stands at the foot of a picture that was just taken, as in Snapchat: the row of filters, and for a video the small strip that it is cut from.
import { useEffect, useState } from 'react';
import { PiCrownSimpleFill } from 'react-icons/pi';
import { cx, mmss } from '../shared/util.js';
import { canvas, cover } from '../shared/picture.js';
import { oops } from '../shared/ui.jsx';
import { FILTERS } from './filters.js';
import { Dot, useRow } from './row.jsx';

export function FilterRow({ value, onPick, plus }) {
  const [say, setSay] = useState(false), pick = (k) => { if (FILTERS.find((f) => f.k === k)?.plus && !plus) { oops({ code: 'plus', message: 'هذا الفلتر ضمن BLINKCHAT PLUS' }); to(value); } else onPick(k); }, { box, near, to, scroll } = useRow(value, pick), f = FILTERS.find((x) => x.k === near);
  useEffect(() => { if (!near) { setSay(false); return undefined; } setSay(true); const t = setTimeout(() => setSay(false), 1500); return () => clearTimeout(t); }, [near]);
  return <div className="fxr"><span className={cx('fxr-n', say && 'on')} aria-hidden="true">{f?.k ? f.name : ''}</span><i className="fxr-ring" />
    <div className="fxr-row" ref={box} onScroll={scroll}>{FILTERS.map((x) => <button key={x.k} data-k={x.k} className={cx(x.k === near && 'on')} aria-label={x.name} aria-pressed={x.k === near} onClick={() => to(x.k)}>{x.k && <i><Dot en={x.en} p={x.p} fx={x.fx} />{x.plus && !plus && <em><PiCrownSimpleFill /></em>}</i>}</button>)}</div></div>;
}
// a video as a small square: three of its pictures, taken while it plays for the first time, and how long it is. A touch opens the strip
export function Clip({ v, pic, from, to, len, on, onClick }) {
  const [bits, setBits] = useState([]);
  useEffect(() => { const x = v.current; if (!x) return undefined; const take = () => { if (x.readyState < 2 || !x.videoWidth) return; const i = [0.62, 0.3, 0.02].findIndex((k) => x.currentTime >= from + (to - from) * k), n = 2 - i; if (i < 0) return; setBits((b) => { if (b[n]) return b; const c = canvas(40, 112); cover(c.getContext('2d'), x, 40, 112); const o = [...b]; try { o[n] = c.toDataURL('image/jpeg', 0.7); } catch { /* then the first picture stays */ } return o; }); }; x.addEventListener('timeupdate', take); return () => x.removeEventListener('timeupdate', take); }, [from, to]);
  useEffect(() => { setBits([]); }, [from, to]); return <button className={cx('clipbit', on && 'on')} aria-label="قص" onClick={onClick}>{[0, 1, 2].map((i) => <span key={i} style={{ backgroundImage: `url(${bits[i] || pic || ''})` }} />)}<b>{mmss(Math.max(1, Math.round(len)))}</b></button>;
}
