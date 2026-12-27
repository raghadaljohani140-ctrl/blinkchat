// «نجوم بلينك» (server/lib/earn.js): there only for whom the owner has opened it, as a strip on their own page with the number of their stars. They come down when a month is over and
// its income divided; a touch opens a small sheet where they become riyals
import { useEffect, useState } from 'react';
import {  } from 'react-icons/pi';
import { Fwd } from '../shared/side.jsx';
import { api } from '../shared/api.js';
import { Btn, Field, In, Row, Star, Wait, sheet, toast, tryIt, useLoad } from '../shared/ui.jsx';
import { cx, date, full, keep, plural, sar } from '../shared/util.js';
import { bus, useMe } from './state.js';
import { go } from './nav.jsx';

const STATE = { pending: ['قيد التحويل', 'gold'], paid: ['تم التحويل', 'ok'], rejected: ['لم يتم', 'bad'], cancelled: ['ملغى', ''] }, Tag = ({ s }) => <em className={cx('tag', STATE[s][1])}>{STATE[s][0]}</em>;
const word = (n) => plural(n, 'نجمة', 'نجمتان', 'نجوم', 'نجمة').replace(/^\d+ /, ''), digits = (v) => v.replace(/[٠-٩]/g, (x) => '٠١٢٣٤٥٦٧٨٩'.indexOf(x)).replace(/\D/g, '').slice(0, 12);
// a number that runs up from what it was to what it is
function useRun(to, from) {
  const [v, set] = useState(from); useEffect(() => { if (v === to || matchMedia('(prefers-reduced-motion: reduce)').matches) { set(to); return undefined; } const t0 = performance.now(), a = v; let id; const f = (t) => { const k = Math.min(1, Math.max(0, t - t0) / 1200); set(Math.round(a + (to - a) * (1 - (1 - k) ** 3))); if (k < 1) id = requestAnimationFrame(f); }; id = requestAnimationFrame(f); return () => cancelAnimationFrame(id); }, [to]); return v;
}
/** The strip: how many there are, and how many came since they last looked. */
export function StarStrip() {
  const me = useMe(), key = 'stars' + me.id, [was] = useState(() => keep.get(key, me.stars)), v = useRun(me.stars, Math.min(was, me.stars)), more = me.stars - was; useEffect(() => { keep.set(key, me.stars); }, [me.stars]);
  return <button className="starbar card" aria-label={`نجوم بلينك: ${full(me.stars)}`} onClick={openStars}><Star /><b>نجوم بلينك</b>{more > 0 && <em>+{full(more)}</em>}<strong>{full(v)}</strong><Fwd /></button>;
}
export const openStars = () => { sheet((close) => <Stars close={close} />); };
function Stars({ close }) {
  const q = useLoad('earn', () => api('/api/earn')), [out, set] = useState(false); useEffect(() => bus.on('me', () => q.reload()), []); return <div className="report starsheet"><Wait q={q}>{(d) => (out ? <Out d={d} close={close} done={() => { set(false); q.reload(); }} /> : <Have d={d} out={() => set(true)} />)}</Wait></div>;
}
function Have({ d, out }) {
  const wait = d.payouts.find((p) => p.state === 'pending'), able = d.stars >= d.least, [all, set] = useState(false), log = [...d.months.map((m) => ({ k: m.month, t: `${m.month.slice(0, 4) === String(new Date().getFullYear()) ? m.name : `${m.name} ${m.month.slice(0, 4)}`}`, sub: m.ten > 0 ? `منها توب 10: ${full(m.ten)}` : undefined, end: <b className="starplus">+{full(m.stars)}</b> }))];
  return <><div className="starhas"><Star /><b>{full(d.stars)}</b><small>{word(d.stars)}{d.stars >= d.worth / 100 && <> · {sar(Math.floor((d.stars * 100) / d.worth) / 100)}</>}</small></div>
    {wait ? <div className="starwait card"><span><b>{sar(wait.amount)}</b><small>{full(wait.stars)} {word(wait.stars)}</small></span><Tag s="pending" /></div> : <Btn cls="wide" disabled={!able} onClick={out}>{able ? 'تحويل إلى ريال' : `التحويل من ${full(d.least)} نجمة`}</Btn>}
    {(log.length > 0 || d.payouts.length > 0) && (all ? <div className="card list starlog">{log.map((r) => <Row key={r.k} title={r.t} sub={r.sub} end={r.end} />)}{d.payouts.filter((p) => p.state !== 'pending').map((p) => <Row key={p.id} title={sar(p.amount)} sub={`${full(p.stars)} ${word(p.stars)} · ${date(p.at)}`} end={<Tag s={p.state} />} onClick={p.state === 'rejected' && p.reply ? () => toast(p.reply) : undefined} />)}</div> : <button className="link mid2" onClick={() => set(true)}>السجل</button>)}</>;
}
function Out({ d, close, done }) { // so many of them, and what that is in riyals
  const unit = d.worth / 100, [n, setN] = useState(''), [who, setW] = useState(d.last?.holder || ''), [no, setI] = useState(d.last?.iban || ''), k = Number(n) - (Number(n) % unit), sum = k / d.worth, ok = k >= d.least && k <= d.stars && who.trim().length > 4 && no.replace(/\s/g, '').length >= 24;
  return <><h3>تحويل النجوم</h3><Field label="كم نجمة؟"><div className="starin"><In value={n && full(n)} onText={(v) => setN(digits(v))} className="in ltr" inputMode="numeric" autoComplete="off" /><button onClick={() => setN(String(d.stars - (d.stars % unit)))}>الكل</button></div></Field>
    <p className={cx('starsum', k > d.stars && 'bad')}>{k > d.stars ? `لديك ${full(d.stars)} ${word(d.stars)}` : k > 0 && k < d.least ? `أقل عدد ${full(d.least)} نجمة` : <b>{sar(sum)}</b>}</p>
    <Field label="اسم صاحب الحساب"><In value={who} onText={setW} maxLength={80} autoComplete="name" /></Field><Field label="الآيبان"><In value={no} onText={(v) => setI(v.toUpperCase())} className="in ltr" autoCapitalize="characters" autoCorrect="off" autoComplete="off" maxLength={34} /></Field>
    <p className="note">بطلب التحويل توافق على <button className="link" onClick={() => { close(); go('settings', { page: 'rewards' }); }}>شروط نجوم بلينك</button>.</p><Btn cls="wide" disabled={!ok} onClick={async () => { if (await tryIt(() => api('/api/earn/out', { stars: k, holder: who, iban: no }), 'وصلنا طلبك')) done(); }}>{ok ? `تحويل ${sar(sum)}` : 'تحويل'}</Btn></>;
}
