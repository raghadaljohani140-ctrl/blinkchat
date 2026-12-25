import { useEffect, useState } from 'react';
import { PiMagnifyingGlassBold, PiMapPinBold, PiNavigationArrowBold } from 'react-icons/pi';
import { api } from '../shared/api.js';
import { Btn, Empty, Spin } from '../shared/ui.jsx';
import { CAT1, dist } from '../shared/util.js';
import { useGeo } from './bits.jsx';
export function PlacePick({ close, clear }) {
  const [s, set] = useState(''), [l, setL] = useState(null), { geo, get, error } = useGeo(true);
  useEffect(() => { let on = true; const t = setTimeout(() => api(`/api/places?q=${encodeURIComponent(s)}${geo ? `&lat=${geo.lat}&lng=${geo.lng}&km=${s ? 100 : 5}` : ''}`).then((r) => on && setL(r.list)).catch(() => on && setL([])), 220); return () => { on = false; clearTimeout(t); }; }, [s, geo]);
  return <div className="sharebox"><h3>اختر المكان</h3><div className="findw"><PiMagnifyingGlassBold /><input className="in find" type="search" placeholder="بحث" aria-label="ابحث باسم المكان" value={s} onChange={(e) => set(e.target.value)} /></div>{!geo && <Btn cls="soft small" icon={<PiNavigationArrowBold />} onClick={() => get().catch(() => {})}>الأماكن القريبة مني</Btn>}{error && <p className="note">{error.message}</p>}{clear && <button className="link" onClick={() => close(null)}>إزالة المكان</button>}<div className="sharelist">{!l ? <div className="center"><Spin /></div> : l.length ? l.map((p) => <button key={p.id} className="prow" onClick={() => close({ id: p.id, name: p.name })}><span className="pinic"><PiMapPinBold /></span><span className="prow-t"><b>{p.name}</b><small>{CAT1[p.category]}{p.city ? ` · ${p.city}` : ''}{p.km !== undefined ? ` · ${dist(p.km)}` : ''}</small></span></button>) : <Empty icon={<PiMapPinBold />} title="ما لقينا مكان بهذا الاسم" />}</div></div>;
}
