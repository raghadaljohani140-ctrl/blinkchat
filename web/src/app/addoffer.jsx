import { useState } from 'react';
import { api, put } from '../shared/api.js';
import { Area, Btn, Chips, Field, In, Wait, oops, toast, useLoad } from '../shared/ui.jsx';
import { EN } from '../shared/lang.js';
import { OFFER_KINDS, cx, date, fromDay, low, ymd } from '../shared/util.js';
import { DAYS, KIND, WEEK, WHOLE, clock, daysText, hoursText, nextDay, onNow, pinOf, today, weekday } from '../../../server/lib/when.js';
import { StreetMap } from '../shared/map.jsx';
import { bus, useConfig } from './state.js';
import { back } from './nav.jsx';
import { Screen } from './bits.jsx';

const mins = (t) => { const m = /^(\d{1,2}):(\d{2})/.exec(t || ''); return m ? +m[1] * 60 + +m[2] : null; }, hhmm = (m) => (m === null || m === undefined ? '' : `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`), day = (d) => ymd(fromDay(d));
// when somebody will see it, for whoever has just written it and for the list of a merchant's offers
export const nextText = (o) => { if (onNow(o)) return 'ظاهر الآن'; const d = nextDay(o); if (d === null || o.ends < today()) return 'انتهى'; const far = d - today(); return `يظهر ${far === 0 ? 'اليوم' : far === 1 ? 'غدًا' : far < 7 ? DAYS[weekday(d)] : date(fromDay(d))}${o.from === null ? '' : ` ${clock(o.from)}`}`; };

// «Add your offer»: how its pin will look comes first, then what it is, its days and its hours; what an offer had before stands below
export function AddOffer({ offer }) {
  const cfg = useConfig(), q = useLoad('merchant', () => api('/api/merchant')), [f, set] = useState(() => (offer ? { title: offer.title, pin: offer.pin === pinOf({ percent: offer.percent, title: offer.title }) ? '' : offer.pin /* only what was written: the rest follows the discount and the title */, kind: offer.kind || '', days: offer.days === WHOLE ? 0 : offer.days, from: hhmm(offer.from), to: hhmm(offer.to), percent: offer.percent || '', code: offer.code, starts: day(offer.starts), ends: day(offer.ends), details: offer.details }
    : { title: '', pin: '', kind: '', days: 0, from: '', to: '', percent: '', code: '', starts: ymd(), ends: ymd(Date.now() + 30 * 864e5), details: '' })), up = (k) => (v) => set((x) => ({ ...x, [k]: v }));
  let from = mins(f.from), to = mins(f.to); if (from !== null && to === null) to = 0; if (to !== null && from === null) from = 0; if (from === to) from = to = null; const days = f.days || WHOLE, some = days !== WHOLE, hours = hoursText({ from, to }), pin = pinOf({ pin: f.pin.trim(), percent: +f.percent || 0, title: f.title });
  const note = `يظهر ${low(daysText(days))}${hours ? `، ${hours}` : ''}${some && hours ? '، ويختفي بقية الوقت.' : some ? '، ويختفي بقية الأيام.' : hours ? '، ويختفي بقية اليوم.' : '.'}`;
  const save = async () => { try { const b = { title: f.title, pin: f.pin.trim(), kind: f.kind, days, from, to, percent: f.percent, code: f.code, starts: f.starts, ends: f.ends, details: f.details }, d = offer ? await put('/api/merchant/offers/' + offer.id, b) : await api('/api/merchant/offers', b), o = offer ? d.offers.find((x) => x.id === offer.id) : d.offers[0]; bus.emit('offers', d); if (o) bus.emit('newoffer', o); toast(o?.on ? (offer ? 'تم حفظ العرض' : 'تم نشر العرض، وهو ظاهر الآن') : `تم حفظ العرض، و${nextText(o)}`); back(); } catch (e) { oops(e); } };
  return <Screen title={offer ? 'تعديل العرض' : 'أضف عرضك'} cls="addoff" foot={<Btn cls="wide" disabled={f.title.trim().length < 3} onClick={save}>{offer ? 'احفظ التعديل' : 'انشر العرض'}</Btn>}><Wait q={q}>{(d) => { const p = d.places.find((x) => x.id === (offer?.place || d.merchant?.place)) || d.places[0], kind = f.kind || KIND[p?.category] || 'other'; return <div className="pad">
    <div className="offprev">{p && <StreetMap fixed tiles={cfg.map.tiles} credit={cfg.map.credit} center={p} zoom={16} pins={[{ key: 'p', lat: p.lat, lng: p.lng, node: <span className="opin on">{pin}</span> }]} pad={[0, 26]} />}<b>هكذا يظهر عرضك للناس</b></div>
    <div className="offrow"><Field label="ما العرض؟"><In value={f.title} onText={up('title')} maxLength={80} /></Field><Field label="على الدبوس"><In value={f.pin} onText={up('pin')} maxLength={6} placeholder={pin} /></Field></div>
    <section className="offset"><h2>نوع النشاط</h2><Chips value={kind} onChange={up('kind')} items={Object.entries(OFFER_KINDS).map(([v, label]) => ({ v, label }))} /></section>
    <section className="offset"><h2>أيام العرض</h2><div className="offdays" role="group" aria-label="أيام العرض">{WEEK.map((k) => { const on = !!((f.days >> k) & 1); return <button key={k} type="button" aria-pressed={on} aria-label={DAYS[k]} className={cx(on && 'on')} onClick={() => up('days')((f.days ^ (1 << k)) === WHOLE ? 0 : f.days ^ (1 << k))}>{EN ? DAYS[k].slice(0, 3) : DAYS[k].slice(2)}</button>; })}</div></section>
    <div className="two"><Field label="من الساعة"><In type="time" value={f.from} onText={up('from')} /></Field><Field label="إلى الساعة"><In type="time" value={f.to} onText={up('to')} /></Field></div>
    <p className="offnote" role="status">{note}{!f.days && !hours && <small>اختر أيامًا أو ساعات إذا أردت أن يظهر في وقت محدد فقط.</small>}</p>
    <div className="two"><Field label="من تاريخ"><In type="date" value={f.starts} onText={up('starts')} /></Field><Field label="إلى تاريخ"><In type="date" value={f.ends} onText={up('ends')} min={f.starts} /></Field></div>
    <div className="two"><Field label="نسبة الخصم %"><In value={f.percent} onText={up('percent')} inputMode="numeric" maxLength={2} /></Field><Field label="رمز الخصم (اختياري)"><In value={f.code} onText={(v) => up('code')(v.toUpperCase())} className="in ltr" maxLength={20} /></Field></div>
    <Field label="التفاصيل والشروط"><Area value={f.details} onText={up('details')} maxLength={400} /></Field></div>; }}</Wait></Screen>;
}
