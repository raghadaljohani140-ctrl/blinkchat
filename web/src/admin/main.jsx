import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { clock } from '../shared/overhead.js';
import { PiHouse, PiUsersThree, PiAt, PiStorefront, PiMapPin, PiMegaphone, PiTag, PiStar, PiPlayCircle, PiCreditCard, PiWaveform, PiChartBar, PiFlag, PiBell, PiHeadset, PiUserGear, PiListMagnifyingGlass, PiHardDrives, PiCloudArrowUp, PiGear, PiMagnifyingGlass, PiList, PiX, PiCrownFill, PiSignOut, PiDeviceMobile, PiLockKey, PiMusicNotes, PiTrophy, PiSparkle, PiCamera, PiShieldCheck } from 'react-icons/pi';
import { api, live, onSignedOut } from '../shared/api.js';
import { Btn, Empty, Field, In, Layers, Spin, pick } from '../shared/ui.jsx';
import { cx, digits } from '../shared/util.js';
import { A, Avatar, ad, loadWaiting, may, nav, oops, readUrl } from './kit.jsx';
import { Overview, waitItems } from './overview.jsx';
import { Names, Team, Users } from './people.jsx';
import { AdsAdmin, Merchants, OffersAdmin, PlacesAdmin, ReviewsAdmin } from './shops.jsx';
import { Broadcast, Content, Reports, Tickets } from './posts.jsx';
import { SoundsAdmin } from './sounds.jsx';
import { EarnAdmin } from './earn.jsx';
import { PrizeAdmin } from './prize.jsx';
import { LammaAdmin } from './lamma.jsx';
import { Guard } from './guard.jsx';
import { TongueAdmin } from './tongue.jsx';
import { Audit, Backups, Payments, Settings, Stats, System } from './system.jsx';

const MENU = [['home', 'الرئيسية', PiHouse, null, Overview], ['users', 'المستخدمون', PiUsersThree, 'users', Users], ['names', 'اليوزرات', PiAt, 'users', Names, 'names'], ['-', 'BLINK PLACES'], ['merchants', 'التجار والأعمال', PiStorefront, 'merchants', Merchants, 'merchants', 'docs'], ['places', 'الأماكن', PiMapPin, 'places', PlacesAdmin, 'places'], ['ads', 'الإعلانات', PiMegaphone, 'ads', AdsAdmin, 'ads'], ['offers', 'العروض والخصومات', PiTag, 'places', OffersAdmin], ['reviews', 'التقييمات والمراجعات', PiStar, 'places', ReviewsAdmin], ['-', 'المحتوى والناس'], ['content', 'البلينكسات (المحتوى)', PiPlayCircle, 'content', Content], ['guard', 'فحص المحتوى', PiShieldCheck, 'content', Guard, 'guard'], ['lamma', 'لمّة', PiCamera, 'content', LammaAdmin], ['sounds', 'الأصوات', PiMusicNotes, 'content', SoundsAdmin], ['tongue', 'صوت سيف وقمر', PiWaveform, 'settings', TongueAdmin], ['reports', 'البلاغات', PiFlag, 'reports', Reports, 'reports'], ['tickets', 'الدعم الفني', PiHeadset, 'support', Tickets, 'tickets'], ['broadcast', 'الإشعارات العامة', PiBell, 'broadcast', Broadcast], ['-', 'المال والأرقام'], ['payments', 'الإيرادات والمدفوعات', PiCreditCard, 'finance', Payments, 'payments'], ['earn', 'نجوم بلينك', PiSparkle, 'finance', EarnAdmin, 'earn'], ['prizes', 'بلينكات الشهر', PiTrophy, 'finance', PrizeAdmin, 'prizes'], ['stats', 'التقارير والإحصائيات', PiChartBar, null, Stats], ['-', 'النظام'], ['team', 'المشرفون والصلاحيات', PiUserGear, 'admins', Team], ['audit', 'سجل العمليات', PiListMagnifyingGlass, 'system', Audit], ['system', 'النظام والطوارئ', PiHardDrives, 'system', System], ['backups', 'النسخ الاحتياطي', PiCloudArrowUp, 'system', Backups], ['settings', 'إعدادات التطبيق', PiGear, 'settings', Settings]];
const allowed = ([k, , , p]) => k !== '-' && (!p || may(p) || (k === 'settings' && (may('finance') || may('system'))));

function Side() {
  const { at, waiting: w, menu } = ad.use(), items = MENU.filter((m, i) => (m[0] === '-' ? MENU.slice(i + 1, MENU.findIndex((x, j) => j > i && x[0] === '-') + 1 || undefined).some(allowed) : allowed(m)));
  return <><div className={cx('a-veil', menu && 'on')} onClick={() => ad.set({ menu: false })} /><aside className={cx('a-side', menu && 'on')}><button className="ib a-close" aria-label="إغلاق القائمة" onClick={() => ad.set({ menu: false })}><PiX /></button><nav aria-label="أقسام اللوحة">{items.map(([k, l, I, , , ...c], i) => { if (k === '-') return <h4 key={i}>{l}</h4>; const n = c.reduce((a, x) => a + (w[x] || 0), 0); return <button key={k} className={cx(at === k && 'on')} aria-current={at === k ? 'page' : undefined} onClick={() => nav(k)}><I /><span>{l}</span>{n > 0 && <b className="bub">{n}</b>}</button>; })}</nav></aside></>;
}
function Head() {
  const { me, waiting: w } = ad.use(), [s, set] = useState(''), list = waitItems(w), n = list.reduce((a, [k]) => a + w[k], 0);
  return <header className="a-head"><button className="ib a-burger" aria-label="القائمة" onClick={() => ad.set({ menu: true })}><PiList /></button><button className="a-logo" onClick={() => nav('home')}><img src="/brand/icon.svg" alt="" /><span><b>BLINKCHAT <em>ADMIN</em></b><small>لوحة التحكم الرئيسية</small></span></button>{may('users') && <form className="findw a-search" onSubmit={(e) => { e.preventDefault(); if (s.trim()) { ad.set({ find: s.trim() }); nav('users'); set(''); } }}><PiMagnifyingGlass /><input className="in find" type="search" value={s} onChange={(e) => set(e.target.value)} placeholder="ابحث عن مستخدم باليوزر أو الجوال" /></form>}
    <div className="a-me"><button className="ib" aria-label={`${n} بانتظارك`} onClick={() => (list.length ? pick(list.map(([k, l, i, to]) => ({ icon: i, label: l, sub: String(w[k]), do: () => nav(to) })), 'بانتظار قرارك') : pick([{ label: 'ما فيه شي ينتظرك' }]))}><PiBell />{n > 0 && <b className="bub">{n}</b>}</button><button className="a-user" onClick={() => pick([{ icon: <PiDeviceMobile />, label: 'فتح التطبيق', do: () => { location.href = '/'; } }, { icon: <PiLockKey />, label: 'قفل اللوحة', sub: 'تطلب كلمة المرور مرة ثانية', do: async () => { await A('leave', {}).catch(() => {}); ad.set({ me: { ...me, open: false } }); } }, { icon: <PiSignOut />, label: 'تسجيل الخروج', danger: true, do: async () => { await api('/api/auth/logout', {}).catch(() => {}); location.href = '/'; } }])}><Avatar u={me.user} s={38} ring="gold" /><span><b>{me.user.name}</b><small>{me.role === 'owner' ? <><PiCrownFill />مالك التطبيق</> : 'مشرف'}</small></span></button></div></header>;
}
function Door({ me }) {
  const [p, set] = useState(''), [c, setC] = useState(''); const go = async () => { try { await A('enter', { pass: p, code: c || undefined }); const m = await A('me'); ad.set({ me: m }); } catch (e) { oops(e); } };
  return <div className="a-door"><form className="card" onSubmit={(e) => { e.preventDefault(); go(); }}><img src="/brand/icon.svg" alt="" width="76" /><h1>BLINKCHAT <em>ADMIN</em></h1><p>أهلًا {me.user.name}، أكّد كلمة مرورك للدخول.</p><Field label="كلمة المرور"><In type="password" value={p} onText={set} autoFocus autoComplete="current-password" /></Field>{me.totp && <Field label="رمز تطبيق المصادقة"><In value={c} onText={(v) => setC(digits(v).replace(/\D/g, '').slice(0, 6))} className="in ltr codein" inputMode="numeric" autoComplete="one-time-code" /></Field>}<Btn cls="wide" type="submit" disabled={!p || (me.totp && c.length < 6)} onClick={(e) => { e.preventDefault(); return go(); }}>دخول</Btn><a className="link" href="/">رجوع للتطبيق</a></form></div>;
}
function Root() {
  const { me, at, arg } = ad.use(), [err, bad] = useState(null), start = () => { bad(null); api('/api/admin/me').then((m) => ad.set({ me: m })).catch((e) => (e.status === 401 || e.status === 403 ? ad.set({ me: null }) : bad(e))); }; useEffect(() => { readUrl(); start(); }, []);
  useEffect(() => { if (!me?.open) return undefined; loadWaiting(); live((e) => { if (['admin', 'note'].includes(e.t)) loadWaiting(); }); const t = setInterval(() => !document.hidden && loadWaiting(), 45e3); return () => clearInterval(t); }, [me?.open]);
  useEffect(() => { const t = [60, 700].map((ms) => setTimeout(clock, ms)); return () => t.forEach(clearTimeout); }, [me, at, arg]);
  if (err) return <div className="a-door"><Empty title={err.message}><Btn onClick={start}>إعادة المحاولة</Btn></Empty></div>; if (me === undefined) return <div className="a-door"><Spin big /></div>;
  if (me === null) return <div className="a-door"><Empty icon={<PiLockKey />} title="اللوحة للإدارة فقط" text="سجّل الدخول في التطبيق بحساب المالك أو مشرف، ثم افتح اللوحة من «حسابي»."><a className="btn" href="/">فتح التطبيق</a></Empty></div>; if (!me.open) return <><Door me={me} /><Layers /></>;
  const m = MENU.find((x) => x[0] === at) || MENU.find((x) => x[0] === 'home'), P = allowed(m) ? m[4] : null; return <div className="a-app"><Head /><Side /><main className="a-main">{P ? <P key={at + arg} id={arg} /> : <Empty title="هذا القسم مو ضمن صلاحياتك"><Btn onClick={() => nav('home')}>الرئيسية</Btn></Empty>}</main><Layers /></div>;
}
onSignedOut(() => ad.set({ me: null })); createRoot(document.getElementById('root')).render(<Root />);
