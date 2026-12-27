import { useEffect, useMemo, useRef, useState } from 'react';
import { PiCopyBold, PiMegaphoneBold, PiMagnifyingGlassBold, PiMapPinBold, PiNavigationArrowBold, PiPlusBold, PiShareNetworkBold, PiStorefrontBold, PiXBold } from 'react-icons/pi';
import { api } from '../shared/api.js';
import { Btn, Chips, IconBtn, Seg, Spin, oops, sheet, toast, useLoad } from '../shared/ui.jsx';
import { OFFER_KINDS, copy, cx, date, dist, fromDay, keep, ymd } from '../shared/util.js';
import { DAYS, WEEK, WHOLE, clock, daysText, hoursText, nextDay, today, weekday } from '../../../server/lib/when.js';
import { StreetMap } from '../shared/map.jsx';
import { bus, me, useConfig } from './state.js';
import { go } from './nav.jsx';
import { useGeo } from './bits.jsx';
import { openMaps } from './places.jsx';
import { openShare } from './share.jsx';
import { Ads } from './ads.jsx';

// ---- an offer: its pin, its card, everything about it
const few = (d) => d !== WHOLE && [0, 1, 2, 3, 4, 5, 6].filter((k) => (d >> k) & 1).length < 4;
export const Pin = ({ o, on, n, onClick }) => <button className={cx('opin', on && 'on')} aria-label={`${o.title}، ${o.place.name}`} onClick={onClick}>{o.pin}{n > 1 && <b>{n}</b>}</button>;
export const When = ({ o }) => <span className="ochips"><i className="tag">{daysText(o.days)}{few(o.days) && ' فقط'}</i>{o.from !== null && <i className="tag">{hoursText(o)}</i>}{o.fresh && <i className="tag new">جديد</i>}</span>;
const where = (o) => o.place.name + (o.place.km !== undefined ? `، يبعد ${dist(o.place.km)}` : '');
const Line = ({ o, onClick }) => <article className="ocard">{onClick && <button className="hit" aria-label={`${o.title}، ${where(o)}`} onClick={onClick} />}<b className={cx('bigp', o.pin.length > 4 && 'long')}>{o.pin}</b><div><h3>{o.title}</h3><p>{where(o)}</p><When o={o} /></div></article>;
export const openOffer = (o) => sheet((close) => <div className="report osheet"><Line o={o} />{o.details && <p className="advb">{o.details}</p>}<p className="sub">ساري حتى {date(fromDay(o.ends))}</p>
  {o.code && <button className="codeb" onClick={async () => toast((await copy(o.code)) ? 'انتسخ الكود' : o.code)}><span>كود الخصم</span><b>{o.code}</b><PiCopyBold /></button>}
  <div className="two"><Btn icon={<PiStorefrontBold />} onClick={() => { close(); go('place', { id: o.place.id }); }}>صفحة المكان</Btn><Btn cls="soft" icon={<PiMapPinBold />} onClick={() => { close(); openMaps(o.place); }}>الاتجاهات</Btn></div><Btn cls="soft wide" icon={<PiShareNetworkBold />} onClick={() => { close(); openShare({ kind: 'place', ref: o.place.id, url: `/p/${o.place.id}`, text: `${o.title}، ${o.place.name}` }); }}>مشاركة</Btn></div>);
export function addOffer(offer) { const m = me()?.merchant; if (m?.state === 'live') go('addoffer', { offer }); else if (m && m.state !== 'rejected') toast('تضيف عروضك بعد اعتماد الإدارة لحسابك', 'bad'); else go('merchant'); }

// above the chats: the nearest offer that is on now. Only for whoever lets the app know where they are, and it can be put away for the day
export function NearOffer({ here }) {
  const [off, hide] = useState(() => keep.get('nooffer') === ymd()), { geo } = useGeo(here && !off), at = geo && `lat=${geo.lat.toFixed(3)}&lng=${geo.lng.toFixed(3)}`, q = useLoad('nearoffer' + at, () => api(`/api/offers?${at}&km=15&take=1`), { skip: !at || off, every: 300e3 }), o = q.d?.list[0]; if (!o || off || !at) return null;
  return <article className="noffer"><button className="hit" aria-label={`${o.title}، ${where(o)}`} onClick={() => openOffer(o)} /><b className={cx(o.pin.length > 4 && 'long')}>{o.pin}</b><span><b>{o.title}</b><small>{where(o)}{o.from !== null && `، إلى ${clock(o.to)}`}</small></span><IconBtn label="إخفاء اليوم" onClick={() => { keep.set('nooffer', ymd()); hide(true); }}><PiXBold /></IconBtn></article>;
}

// ---- «Around you»: the offers on a map, by day and by kind; beside it the page of ads
let part = 'map'; // what was open the last time
export function Around({ here, live, words }) { // words: it lies behind a word above the chats, and the page of ads is a button on the map
  const [v, set] = useState(part), seen = useRef(false); if (here) seen.current = true; if (words) return <OffersMap on={seen.current} live={live} head={words} ads />; const head = (first) => <Seg cls="quiet around-seg" value={v} onChange={(x) => { part = x; set(x); }} items={[{ v: 'map', label: first }, { v: 'ads', label: 'الإعلانات' }]} />;
  return v === 'ads' ? <Ads here={here} title={head('العروض')} /> : <OffersMap on={seen.current} live={live} head={head('عروض حولك')} />;
}
const NONE = [], TOP = 178, KM = 111;
function OffersMap({ on, live, head, ads }) { // on: the page has been looked at; before that it asks for nothing
  const cfg = useConfig(), wd = weekday(today()), [day, setDay] = useState(wd), [kind, setKind] = useState(''), { geo, get } = useGeo(on && live, true), [sel, setSel] = useState(0), [more, setMore] = useState(null), map = useRef(), row = useRef(), view = useRef(null), hand = useRef(false), first = useRef(true);
  const url = `/api/offers?take=200${geo ? `&lat=${geo.lat.toFixed(4)}&lng=${geo.lng.toFixed(4)}` : ''}${day === wd ? '' : '&day=' + day}${kind ? '&kind=' + kind : ''}`, q = useLoad('around' + url, () => api(url), { skip: !on, every: live && 120e3 }), full = q.d?.full;
  const list = useMemo(() => { const l = q.d?.list || NONE; if (more?.url !== url) return l; const has = new Set(l.map((o) => o.id)); return [...l, ...more.list.filter((o) => !has.has(o.id))]; }, [q.d, more, url]), cur = list.find((o) => o.id === sel) || list[0], again = useRef(q); again.current = q;
  const want = useRef(0); useEffect(() => bus.on('offers', () => again.current.reload()), []); useEffect(() => bus.on('newoffer', (o) => { want.current = o.id; setKind(''); setSel(o.id); setDay(o.on ? weekday(today()) : weekday(nextDay(o) ?? today())); }), []); // the one that was just written: its day is chosen, and the map goes there
  // more offers than one answer holds: the others come for the part of the map that is looked at
  const rest = async (v) => { if (!full || !v) return; try { const r = await api(`${url}&n=${v.n}&s=${v.s}&e=${v.e}&w=${v.w}`); if (view.current === v) setMore({ url, list: r.list }); } catch { /* the first ones are there */ } };
  const move = (v) => { view.current = v; rest(v); }; useEffect(() => { rest(view.current); }, [q.d]);
  const show = (o, far) => { setSel(o.id); if (far) map.current?.go(o.place.lat, o.place.lng, Math.max(13, map.current.at().z)); };
  // the first look: where the person is, or as far away as the nearest offers are
  useEffect(() => { if (geo) { first.current = true; map.current?.go(geo.lat, geo.lng, 14); } }, [!!geo]);
  useEffect(() => {
    if (!q.d || !map.current || (geo && list[0]?.place.km === undefined && list.length)) return; /* a list from before it was known where I am */ const m = map.current, mine = list.find((o) => o.id === want.current); if (mine) { want.current = 0; first.current = false; show(mine, true); return; } const o = list.find((x) => x.id === sel) || list[0]; if (!o) return; // until a pin is touched the nearest one is the chosen one
    const v = view.current, in_ = ({ place: p }) => v && p.lat < v.n - (v.n - v.s) * 0.28 && p.lat > v.s + (v.n - v.s) * 0.08 && p.lng < v.e && p.lng > v.w, near = list.slice(0, 4).map((x) => x.place); if (!first.current && in_(o)) return; const begin = first.current; first.current = false;
    if (geo && begin && list[0].place.km < 2) m.go(geo.lat, geo.lng, 14); else m.fit(geo && o.place.km < 60 ? [geo, o.place, ...(begin ? near : [])] : begin ? near.filter((p) => Math.hypot(p.lat - near[0].lat, p.lng - near[0].lng) * KM < 40) : [o.place]);
  }, [q.d]);
  // the cards below: drawn aside by the finger, the pin of the next one is chosen; a pin that is touched brings its card
  // (the browser snaps the row to a card of its own choice when the cards change, so the place is looked at again once it rests)
  const at = list.indexOf(cur), now = useRef(); now.current = { list, cur, at }; const still = useRef(0), had = useRef(list), drawn = () => { hand.current = true; }; // only a finger that moves holds the row: one that taps a card lets go of it
  const align = (how) => { const b = row.current, i = now.current.at; if (b && i >= 0) b.scrollTo({ left: -i * b.clientWidth, behavior: how }); };
  const settle = (ms) => { clearTimeout(still.current); still.current = setTimeout(() => { const b = row.current, n = now.current; if (!b) return; const o = n.list[Math.round(Math.abs(b.scrollLeft) / b.clientWidth)]; if (hand.current) { hand.current = false; if (o && o !== n.cur) show(o, true); } else if (o && o !== n.cur) align('instant'); }, ms); };
  useEffect(() => { const b = row.current, same = had.current === list; had.current = list; if (!b || hand.current || at < 0) return; align(same && Math.abs(Math.abs(b.scrollLeft) / b.clientWidth - at) < 4 ? 'smooth' : 'instant'); settle(600); }, [at, list]);
  const pins = useMemo(() => { const by = new Map(); list.forEach((o) => by.set(o.place.id, [...(by.get(o.place.id) || []), o])); const out = [...by.values()].map((l) => { const i = l.indexOf(cur), o = l[Math.max(0, i)], here = i >= 0; return { key: 'o' + o.place.id, lat: o.place.lat, lng: o.place.lng, z: here ? 9 : 2, soft: !here, room: [66, 44], node: <Pin o={o} on={here} n={l.length} onClick={() => { hand.current = false; show(here ? l[(i + 1) % l.length] : o); }} /> }; }); if (geo) out.push({ key: 'me', lat: geo.lat, lng: geo.lng, z: 1, free: true, node: <span className="mepin"><i /></span> }); return out; }, [list, cur, geo]);
  const locate = async () => { try { const g = await get(); map.current?.go(g.lat, g.lng, 14); } catch (e) { oops(e); } }; useEffect(() => bus.on('recenter', () => { if (geo) map.current?.go(geo.lat, geo.lng, 14); }), [geo]);
  return <div className="around">{on ? <StreetMap ref={map} tiles={cfg.map.tiles} credit={cfg.map.credit} center={geo || cfg.map} zoom={geo ? 14 : cfg.map.zoom} pad={[TOP, 40]} pins={pins} onMove={move} /> : <div className="map" />}<i className="clockbg" /><i className="arfade" />
    <header className="arhead"><IconBtn label="بحث" onClick={() => go('search')}><PiMagnifyingGlassBold /></IconBtn>{head}<IconBtn label="أضف عرضك" cls="add" onClick={() => addOffer()}><PiPlusBold /></IconBtn></header>
    <div className="week" role="radiogroup" aria-label="اليوم">{WEEK.map((k) => <button key={k} role="radio" aria-checked={day === k} aria-label={DAYS[k]} className={cx(day === k && 'on', k === wd && 'now')} onClick={() => setDay(k)}>{DAYS[k].slice(2)}</button>)}</div>
    <section className="arsheet"><IconBtn label="موقعي" cls="arme" onClick={locate}><PiNavigationArrowBold /></IconBtn>{ads && <button className="arads" onClick={() => go('adlist')}><PiMegaphoneBold />الإعلانات</button>}<Chips value={kind} onChange={setKind} items={[{ v: '', label: 'الكل' }, ...Object.entries(OFFER_KINDS).map(([v, label]) => ({ v, label }))]} />
      {list.length ? <div className="arrow" ref={row} onScroll={() => settle(110)} onTouchStart={() => clearTimeout(still.current)} onTouchMove={drawn} onWheel={drawn} onTouchEnd={() => settle(160)} onTouchCancel={() => settle(160)}>{list.map((o) => <Line key={o.id} o={o} onClick={() => openOffer(o)} />)}</div>
        : <div className="arnone">{q.d ? <><b>{day === wd ? 'ما فيه عروض شغالة الحين' : `ما فيه عروض يوم ${DAYS[day]}`}</b><small>{kind ? 'جرّب نوع ثاني أو يوم ثاني.' : 'جرّب يوم ثاني، أو أضف عرض محلك من زر +'}</small></> : q.e ? <><b>{q.e.message}</b><Btn cls="small soft" onClick={() => q.reload()}>إعادة المحاولة</Btn></> : <Spin big />}</div>}</section></div>;
}
