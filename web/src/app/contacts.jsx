// Friends out of the phone's address book, in the iPhone app (ios/App/Book.swift): who of them is here already, and whom to invite. The names stay on the
// phone; the numbers and addresses are looked up by our server, which writes none of them down (server/routes/social.js).
import { useEffect, useMemo, useRef, useState } from 'react';
import { PiAddressBookBold, PiChatTextBold, PiCheckBold, PiMagnifyingGlassBold, PiPhoneBold, PiWhatsappLogoBold, PiXBold } from 'react-icons/pi';
import { Fwd } from '../shared/side.jsx';
import { email, phone } from '../../../server/lib/tel.js';
import { api } from '../shared/api.js';
import { createStore } from '../shared/store.js';
import { Avatar, Btn, Empty, IconBtn, Name, Row, Spin, ask, oops, pick, toast, tryIt } from '../shared/ui.jsx';
import { cx, keep, native } from '../shared/util.js';
import { loadReqs, useMe } from './state.js';
import { back, go } from './nav.jsx';
import { Screen } from './bits.jsx';
import { FriendBtn, saveMe } from './profile.jsx';

export const canBook = !!native?.book;
const leave = createStore({ may: undefined }); // ask: not asked yet; no: refused; some: only those they have picked (iOS 18); all
const call = async (a, o) => { const r = (await native.book(a, o)) || {}; if (r.may) leave.set({ may: r.may }); return r; };
const fold = (s) => s.toLowerCase().replace(/[\u064b-\u065f\u0640]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي');

// one row for one person, with their numbers as the server knows them; whoever has none that could be reached is left out
export function people(list, me) {
  const had = new Set([me.phone, me.email]), out = [];
  for (const c of list) { const t = [...new Set(c.t.map(phone))].filter((x) => x && !had.has(x)), m = [...new Set(c.m.map(email))].filter((x) => x && !had.has(x)); if (!t.length && !m.length) continue; t.concat(m).forEach((x) => had.add(x)); out.push({ k: out.length, n: c.n.trim() || t[0] || m[0], t, m }); }
  return out;
}
let last = { key: '', at: 0, found: null };
async function whoIsHere(l) { // asked again after ten minutes, or when the address book has changed
  const tel = l.flatMap((x) => x.t), mail = l.flatMap((x) => x.m), key = `${tel.join()}|${mail.join()}`; if (last.key === key && Date.now() - last.at < 600e3) return last.found; const found = new Map(), N = 2000;
  for (let i = 0; i < Math.max(tel.length, mail.length); i += N) for (const r of (await api('/api/people/contacts', { tel: tel.slice(i, i + N), mail: mail.slice(i, i + N) })).list) found.set(r.by, r.user);
  last = { key, at: Date.now(), found }; return found;
}

// the phone was asked and said no, or let us see some of them only: what to choose in its settings
const openSettings = () => { keep.set('bookback', Date.now()); native.settings('app'); };
export const backToBook = () => { const t = keep.get('bookback', 0); if (t) keep.set('bookback', 0); return canBook && Date.now() - t < 300e3; }; // iOS ends an app whose leave was changed: it opens on the same page again
function Whole() {
  const three = +(/OS (\d+)_/.exec(navigator.userAgent)?.[1] || 18) > 17;
  return <section className="bookw"><div className="bookw-o" aria-hidden="true">{three ? <><span>لا أحد</span><span>وصول محدود</span><span>وصول كامل<PiCheckBold /></span></> : <span>جهات الاتصال<i className="sw on"><i /></i></span>}</div><h3>{three ? 'اختر «وصول كامل» لتجد أصدقاءك' : 'فعّل «جهات الاتصال» لتجد أصدقاءك'}</h3><Btn cls="wide" onClick={openSettings}>افتح الإعدادات</Btn></section>;
}
const link = (me) => `${location.origin}/u/${me.username}`, words = (me) => `أضفني على بلينك شات، اسم المستخدم: ${me.username}\n${link(me)}`;
const askPhone = async () => { const v = await ask('رقم الجوال', '', { field: true, type: 'tel', placeholder: '05xxxxxxxx', ok: 'حفظ' }); if (v) await saveMe({ phone: v }, 'تم الحفظ'); };

export function Contacts({ first }) { // first: right after signing up
  const me = useMe(), may = leave.use((s) => s.may), [list, setL] = useState(null), [found, setF] = useState(null), [s, setS] = useState(''), [many, more] = useState(60), [out, setOut] = useState(() => keep.get('invited', {})), foot = useRef(null);
  const read = () => call('read').then(async (r) => { const l = people(r.list || [], me); setL(l); setF(await whoIsHere(l).catch((e) => { oops(e); return new Map(); })); });
  useEffect(() => { call('may'); const again = () => { if (!document.hidden) call('may'); }; document.addEventListener('visibilitychange', again); return () => document.removeEventListener('visibilitychange', again); }, []);
  useEffect(() => { if (may === 'all' || may === 'some') read(); else if (may === 'no' && first) back(); }, [may]); // a new account that says no goes on to the app: Apple wants one way on from here, and the answer given to the phone
  useEffect(() => { const e = foot.current; if (!e) return undefined; const o = new IntersectionObserver((x) => x[0].isIntersecting && more((n) => n + 120), { root: e.closest('.body'), rootMargin: '900px' }); o.observe(e); return () => o.disconnect(); }, [list, found, s, many]);
  const [here, rest] = useMemo(() => { if (!list || !found) return [[], []]; const q = fold(s.trim()), a = [], b = [], had = new Set(); for (const x of list) { const u = [...x.t, ...x.m].map((k) => found.get(k)).find(Boolean); if (u && had.has(u.id)) continue; if (u) had.add(u.id); if (q && !fold(x.n).includes(q) && !x.t.some((k) => k.includes(q.replace(/^0/, ''))) && !u?.username.includes(q)) continue; if (u) a.push({ ...x, u }); else if (x.t.length) b.push(x); } return [a, b]; }, [list, found, s]);
  const rel = (u) => (r) => setF((m) => { const n = new Map(m); for (const [k, x] of n) if (x.id === u.id) n.set(k, { ...x, rel: r }); last.found = n; return n; }), fresh = here.filter((x) => x.u.rel.friend === 'none');
  const addAll = async () => { for (const x of fresh.slice(0, 50)) { const r = await tryIt(() => api(`/api/friends/${x.u.id}`, { sure: true })); if (!r) break; rel(x.u)(r.rel); } loadReqs(); };
  const sent = (x) => setOut((o) => { const n = { ...o, [x.t[0]]: 1 }; keep.set('invited', n); return n; });
  const invite = (x) => pick([{ icon: <PiWhatsappLogoBold />, label: 'واتساب', do: () => { window.open(`https://wa.me/${x.t[0].slice(1)}?text=${encodeURIComponent(words(me))}`, '_blank'); sent(x); } }, { icon: <PiChatTextBold />, label: 'رسالة نصية', do: async () => { const r = await call('text', { to: [x.t[0]], body: words(me) }); if (r.sent) sent(x); else if (r.cannot) toast('الرسائل النصية غير مفعّلة على هذا الجوال', 'bad'); } }], x.n);
  const head = { title: first ? 'أصدقاؤك' : 'جهات الاتصال', cls: cx('book', first && 'bookfirst'), onBack: first ? null : undefined, foot: first && list && <Btn cls="wide" onClick={back}>متابعة</Btn> };
  if (may === undefined || (first && may === 'no')) return <Screen {...head}><div className="center"><Spin big /></div></Screen>;
  if (may === 'ask') return <Screen {...head}><div className="bookask"><i className="ringed"><PiAddressBookBold /></i><h2>أصدقاؤك من جهات الاتصال</h2><p>نقارن الأرقام فقط، ولا نحفظها.</p><Btn cls="wide" onClick={() => call('ask')}>متابعة</Btn></div></Screen>;
  if (may === 'no') return <Screen {...head}><div className="pad"><Whole /></div></Screen>;
  return <Screen {...head}><div className="pad">{may === 'some' && <Whole />}{!list || !found ? <div className="center"><Spin big /></div> : <>
    {(list.length > 0 || s) && <div className="findw"><PiMagnifyingGlassBold /><input className="in find" type="search" placeholder="بحث" aria-label="ابحث في جهات الاتصال" value={s} onChange={(e) => { setS(e.target.value); more(60); }} /></div>}
    {!me.phone && !s && <div className="card list"><Row icon={<PiPhoneBold />} title="أضف رقمك ليجدك أصدقاؤك" onClick={askPhone} /></div>}
    {here.length > 0 && <section className={cx('group', fresh.length > 1 && !s && 'withall')}><h2>لديهم بلينك شات</h2>{fresh.length > 1 && !s && <Btn cls="small addall" onClick={addAll}>إضافة الكل ({fresh.length})</Btn>}<div className="card list">{here.map((x) => <div key={x.k} className="prow"><Avatar u={x.u} s={48} onClick={() => go('user', { name: x.u.username })} /><button className="prow-t" onClick={() => go('user', { name: x.u.username })}><b><Name u={{ ...x.u, name: x.n }} tag={false} /></b><small><bdi dir="ltr">{x.u.username}</bdi></small></button><FriendBtn u={x.u} small sure onChange={rel(x.u)} /></div>)}</div></section>}
    {rest.length > 0 && <section className="group"><h2>ادعُهم</h2><div className="card list">{rest.slice(0, many).map((x) => <div key={x.k} className="prow"><Avatar u={{ id: x.k, name: x.n }} s={48} /><span className="prow-t"><b><Name u={{ name: x.n }} /></b><small><bdi dir="ltr">{x.t[0].replace(/^\+966/, '0')}</bdi></small></span><Btn cls={cx('small soft', out[x.t[0]] && 'done')} icon={out[x.t[0]] ? <PiCheckBold /> : undefined} onClick={() => { invite(x); }}>{out[x.t[0]] ? 'أُرسلت' : 'دعوة'}</Btn></div>)}</div>{rest.length > many && <div className="center" ref={foot}><Spin /></div>}</section>}
    {!here.length && !rest.length && (s ? <Empty icon={<PiMagnifyingGlassBold />} title="لم نجد أحدًا بهذا الاسم" /> : may === 'all' && <Empty icon={<PiAddressBookBold />} title="لا توجد أرقام في جهات الاتصال" />)}</>}</div></Screen>;
}
// the way there: a line above the chats until the whole address book is open to us or they put it away, and one among the ways to add a friend
export function BookBar({ here }) {
  const may = leave.use((s) => s.may), [off, hide] = useState(() => Date.now() - keep.get('nobook', 0) < 30 * 864e5); useEffect(() => { if (here && canBook) call('may'); }, [here]); if (!canBook || off || !may || may === 'all') return null;
  return <article className="noffer bookbar"><button className="hit" aria-label="أصدقاؤك من جهات الاتصال" onClick={() => go('contacts')} /><i className="ringed"><PiAddressBookBold /></i><span><b>أصدقاؤك من جهات الاتصال</b></span><IconBtn label="إخفاء" onClick={() => { keep.set('nobook', Date.now()); hide(true); }}><PiXBold /></IconBtn></article>;
}
export const BookRow = () => canBook && <button className="mapban" onClick={() => go('contacts')}><span className="mappin"><PiAddressBookBold /></span><span><b>من جهات الاتصال</b></span><Fwd /></button>;
