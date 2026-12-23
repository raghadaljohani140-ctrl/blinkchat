import { useEffect, useRef, useState } from 'react';
import { PiCheckCircleFill, PiWarningCircleFill, PiEyeBold, PiEyeSlashBold, PiShieldCheckBold, PiLifebuoyBold, PiClockBold } from 'react-icons/pi';
import { api } from '../shared/api.js';
import { Back, Btn, Field, IconBtn, In, Logo, Seg, clearToasts, oops, tryIt, sheet, Face } from '../shared/ui.jsx';
import { cx, digits, ymd } from '../shared/util.js';
import { setMe, start, useConfig } from './state.js';
import { nav } from './nav.jsx';
import { Legal } from './legal.jsx';

export function NameCheck({ value, onChange, onState, mine }) {
  const [r, set] = useState(null), t = useRef();
  useEffect(() => { clearTimeout(t.current); onState?.(null); const v = value.trim(); if (!v) { set(null); return undefined; } set((x) => (x?.name === v.toLowerCase() ? x : { busy: true })); t.current = setTimeout(() => api('/api/names/check?name=' + encodeURIComponent(v)).then((x) => { set(x); onState?.(x); }).catch(() => set(null)), 280); return () => clearTimeout(t.current); }, [value]);
  const ok = r && !r.busy && (r.ok || (mine && r.state === 'approval')), wait = ok && !r.ok;
  return <div className="namecheck"><div className={cx('in-wrap', r && !r.busy && (wait ? 'wait' : ok ? 'ok' : 'no'))}><input className="in ltr" value={value} onChange={(e) => onChange(digits(e.target.value).replace(/\s/g, '').toLowerCase())} placeholder="m7md" autoCapitalize="none" autoCorrect="off" spellCheck="false" maxLength={32} aria-label="اليوزر" />{r && !r.busy && (ok ? wait ? <PiClockBold /> : <PiCheckCircleFill /> : <PiWarningCircleFill />)}</div>{r && !r.busy && <div className={cx('namestate', wait ? 'wait' : ok ? 'ok' : 'no')} role="status">{ok && !wait && <PiCheckCircleFill />}{wait && <PiClockBold />}{r.message}</div>}</div>;
}
export function Pass({ value, onChange, placeholder, auto = 'current-password', ...p }) { const [show, set] = useState(false); return <div className="in-wrap"><input className="in" type={show ? 'text' : 'password'} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} autoComplete={auto} {...p} /><button type="button" className="eye" aria-label={show ? 'إخفاء' : 'إظهار'} onClick={() => set(!show)}>{show ? <PiEyeSlashBold /> : <PiEyeBold />}</button></div>; }
const Page = ({ title, sub, back, children }) => <div className="auth"><header>{back && <IconBtn label="رجوع" onClick={back}><Back /></IconBtn>}<Logo h={24} /></header><div className="auth-b"><h1>{title}</h1>{sub && <p className="sub">{sub}</p>}{children}</div></div>;
const enter = (r) => { clearToasts(); setMe(r.user); start(); history.replaceState({ d: 0 }, '', '/'); };

export function Auth() {
  const [at, go] = useState(/^\/setup/.test(location.pathname) ? 'setup' : /^\/forgot/.test(location.pathname) ? 'code' : 'hello'), config = useConfig();
  useEffect(() => { if (at === 'setup' && config?.ready) go('hello'); }, [config]);
  const props = { back: () => go('hello'), go };
  if (at === 'join') return <Join {...props} />; if (at === 'login') return <Login {...props} />; if (at === 'forgot' || at === 'code') return <Forgot direct={at === 'code'} back={() => go('login')} />; if (at === 'setup') return <Setup />;
  return <div className="hello"><div className="hello-t"><Face cls="alive" /><span className="logo-w"><img src="/brand/wordmark.svg" alt="BLINKCHAT" /></span><p>تواصل <i>•</i> اكتشف <i>•</i> قيّم <i>•</i> قريب منك</p></div><div className="hello-b">{config && !config.ready ? <><p>التطبيق جاهز وينتظر حساب المالك.</p><Btn cls="deep wide" onClick={() => go('setup')}>إعداد حساب المالك</Btn></> : <><Btn cls="deep wide" onClick={() => go('join')}>إنشاء حساب</Btn><Btn cls="white wide" onClick={() => go('login')}>تسجيل الدخول</Btn></>}<div className="tiny"><button onClick={() => sheet(() => <Legal page="terms" />, { tall: true })}>شروط الاستخدام</button><button onClick={() => sheet(() => <Legal page="privacy" />, { tall: true })}>سياسة الخصوصية</button></div></div></div>;
}
function Join({ back }) {
  const config = useConfig(), [step, set] = useState(0), [f, put] = useState({ name: '', birth: '', gender: '', username: '', contact: '', pass: '', terms: false }), [nm, setNm] = useState(null), up = (k) => (v) => put((x) => ({ ...x, [k]: v })), min = config?.minAge || 13;
  const ok = [f.name.trim().length > 1 && !!f.birth, !!nm?.ok, f.contact.trim().length > 5 && f.pass.length > 7 && f.terms][step];
  const next = async () => { if (step < 2) return set(step + 1); try { const r = await api('/api/auth/register', f); nav.set({ hold: true }); enter(r); } catch (e) { oops(e); if (/^name_/.test(e.code)) set(1); if (e.code === 'too_young') set(0); } return undefined; };
  return <Page title={['عرّفنا عليك', 'اختر يوزرك', 'أمّن حسابك'][step]} sub={['اسمك يظهر لأصدقائك، وتاريخ ميلادك ما يشوفه أحد.', 'من 4 إلى 24 خانة: حروف إنجليزية وأرقام ونقطة وشرطة سفلية.', 'برقم الجوال أو الإيميل فقط.'][step]} back={() => (step ? set(step - 1) : back())}>
    <div className="steps">{[0, 1, 2].map((i) => <i key={i} className={cx(i <= step && 'on')} />)}</div>
    <form onSubmit={(e) => { e.preventDefault(); if (ok) next(); }}>
      {step === 0 && <><Field label="الاسم"><In value={f.name} onText={up('name')} maxLength={40} autoComplete="name" autoFocus placeholder="محمد الشهري" /></Field><Field label="تاريخ الميلاد" hint={`التطبيق لعمر ${min} سنة وأكبر`}><In type="date" value={f.birth} onText={up('birth')} min="1920-01-01" max={ymd()} /></Field><Field label="الجنس (اختياري)"><Seg value={f.gender} onChange={(v) => up('gender')(v === f.gender ? '' : v)} items={[{ v: 'm', label: 'ذكر' }, { v: 'f', label: 'أنثى' }]} /></Field></>}
      {step === 1 && <Field label="اليوزر"><NameCheck value={f.username} onChange={up('username')} onState={setNm} /></Field>}
      {step === 2 && <><Field label="رقم الجوال أو الإيميل"><In value={f.contact} onText={up('contact')} className="in ltr" inputMode="email" autoCapitalize="none" autoComplete="username" placeholder="05xxxxxxxx" autoFocus /></Field><Field label="كلمة المرور" hint="8 خانات على الأقل"><Pass value={f.pass} onChange={up('pass')} auto="new-password" /></Field><label className="check"><input type="checkbox" checked={f.terms} onChange={(e) => up('terms')(e.target.checked)} /><span>أوافق على <button type="button" onClick={() => sheet(() => <Legal page="terms" />, { tall: true })}>شروط الاستخدام</button> و<button type="button" onClick={() => sheet(() => <Legal page="privacy" />, { tall: true })}>سياسة الخصوصية</button></span></label></>}
      <Btn cls="wide" type="submit" disabled={!ok} onClick={(e) => { e.preventDefault(); return next(); }}>{step < 2 ? 'التالي' : 'إنشاء الحساب'}</Btn>
    </form></Page>;
}
function Login({ back, go }) {
  const [login, setL] = useState(''), [pass, setP] = useState(''), [code, setC] = useState(''), [need, setN] = useState(false);
  const send = async () => { try { enter(await api('/api/auth/login', { login, pass, code: need ? code : undefined })); } catch (e) { if (e.code === 'need_code') setN(true); else oops(e); } };
  return <Page title="أهلًا بعودتك" sub="ادخل باليوزر أو الجوال أو الإيميل." back={back}><form onSubmit={(e) => { e.preventDefault(); send(); }}>
    {!need ? <><Field label="اليوزر أو الجوال أو الإيميل"><In value={login} onText={setL} className="in ltr" autoCapitalize="none" autoCorrect="off" autoComplete="username" autoFocus /></Field><Field label="كلمة المرور"><Pass value={pass} onChange={setP} /></Field></> : <Field label="رمز تطبيق المصادقة" hint="افتح تطبيق المصادقة واكتب الأرقام الستة"><In value={code} onText={(v) => setC(digits(v).replace(/\D/g, '').slice(0, 6))} className="in ltr codein" inputMode="numeric" autoComplete="one-time-code" autoFocus /></Field>}
    <Btn cls="wide" type="submit" disabled={!login || !pass || (need && code.length < 6)} onClick={(e) => { e.preventDefault(); return send(); }}>تسجيل الدخول</Btn><button type="button" className="link" onClick={() => go('forgot')}>نسيت كلمة المرور؟</button></form></Page>;
}
// «direct»: the code is already in hand (the owner got it from the server)
function Forgot({ back, direct }) {
  const config = useConfig(), [login, setL] = useState(''), [by, setBy] = useState(direct ? 'code' : null), [code, setC] = useState(''), [pass, setP] = useState('');
  const ask = () => tryIt(async () => { const r = await api('/api/auth/forgot', { login }); setBy(r.by); }), save = () => tryIt(async () => enter(await api('/api/auth/reset', { login, code, pass })));
  return <Page title="استعادة الحساب" sub={!by ? 'اكتب اليوزر أو الجوال أو الإيميل المسجل.' : by === 'code' ? 'اكتب اليوزر والرمز اللي ظهر لك، ثم كلمة مرور جديدة.' : by === 'email' ? 'إذا كان الحساب مسجل بإيميل، وصلك رمز من 6 أرقام.' : 'تواصل مع الدعم، يتأكدون منك ويعطونك رمز استعادة.'} back={back}><form onSubmit={(e) => e.preventDefault()}>
    {!by ? <><Field label="الحساب"><In value={login} onText={setL} className="in ltr" autoCapitalize="none" autoFocus /></Field><Btn cls="wide" disabled={!login.trim()} onClick={ask}>التالي</Btn></> : <>{by === 'support' && <div className="tip"><PiLifebuoyBold /><span>{config?.support.whatsapp || config?.support.email ? <>للتواصل: {config.support.whatsapp && <a href={`https://wa.me/${config.support.whatsapp.replace(/\D/g, '')}`} target="_blank" rel="noopener">واتساب</a>} {config.support.email && <a href={`mailto:${config.support.email}`} className="ltr">{config.support.email}</a>}</> : 'اطلب رمز الاستعادة من إدارة التطبيق.'}</span></div>}{by === 'code' && <Field label="اليوزر"><In value={login} onText={setL} className="in ltr" autoCapitalize="none" autoCorrect="off" autoFocus /></Field>}<Field label="رمز الاستعادة"><In value={code} onText={(v) => setC(digits(v).replace(/\D/g, '').slice(0, 6))} className="in ltr codein" inputMode="numeric" autoComplete="one-time-code" /></Field><Field label="كلمة مرور جديدة" hint="8 خانات على الأقل"><Pass value={pass} onChange={setP} auto="new-password" /></Field><Btn cls="wide" disabled={!login.trim() || code.length < 6 || pass.length < 8} onClick={save}>حفظ والدخول</Btn></>}</form></Page>;
}
function Setup() {
  const [f, put] = useState({ code: '', name: '', username: '', contact: '', pass: '', demo: true }), up = (k) => (v) => put((x) => ({ ...x, [k]: v })), ok = f.code.length === 6 && f.name.trim().length > 1 && f.username && f.contact.length > 5 && f.pass.length >= 10;
  const send = async () => { try { enter(await api('/api/setup', f)); } catch (e) { oops(e); } };
  return <Page title="حساب المالك" sub="هذا الحساب يدخل التطبيق ولوحة الإدارة، وله كل الصلاحيات."><form onSubmit={(e) => { e.preventDefault(); if (ok) send(); }}>
    <Field label="رمز الإعداد" hint="6 أرقام ظهرت لك في شاشة السيرفر بعد التثبيت"><In value={f.code} onText={(v) => up('code')(digits(v).replace(/\D/g, '').slice(0, 6))} className="in ltr codein" inputMode="numeric" autoFocus /></Field><Field label="الاسم"><In value={f.name} onText={up('name')} maxLength={40} /></Field><Field label="اليوزر" hint="أنت المالك: تقدر تاخذ أي يوزر، حتى الأحادي والثنائي"><In value={f.username} onText={(v) => up('username')(digits(v).replace(/\s/g, '').toLowerCase())} className="in ltr" autoCapitalize="none" autoCorrect="off" maxLength={24} /></Field><Field label="رقم الجوال أو الإيميل"><In value={f.contact} onText={up('contact')} className="in ltr" autoCapitalize="none" autoComplete="username" /></Field><Field label="كلمة المرور" hint="10 خانات على الأقل. لا تعطيها لأحد."><Pass value={f.pass} onChange={up('pass')} auto="new-password" /></Field>
    <label className="check"><input type="checkbox" checked={f.demo} onChange={(e) => up('demo')(e.target.checked)} /><span>حمّل محتوى تجريبي عشان أشوف كل الشاشات شغالة (ينحذف بضغطة من لوحة الإدارة)</span></label><div className="tip"><PiShieldCheckBold /><span>بعد الدخول فعّل «تسجيل الدخول بخطوتين» من الإعدادات.</span></div><Btn cls="wide" type="submit" disabled={!ok} onClick={(e) => { e.preventDefault(); return send(); }}>ابدأ</Btn></form></Page>;
}
