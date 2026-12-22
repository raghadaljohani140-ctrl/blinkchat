import { useEffect, useState } from 'react';
import { PiMagnifyingGlass, PiCaretRight, PiDownloadSimple } from 'react-icons/pi';
import { api, del } from '../shared/api.js';
import { createStore, bus } from '../shared/store.js';
import { Avatar, Btn, Chips, Empty, Name, Spin, ask, forgetAll, oops, sheet, toast, tryIt, useInfinite } from '../shared/ui.jsx';
import { cx } from '../shared/util.js';

export { bus };
export const ad = createStore({ me: undefined, at: 'home', arg: '', waiting: {}, menu: false });
export const nav = (at, arg = '') => { ad.set({ at, arg, menu: false }); history.pushState(null, '', at === 'home' ? '/admin' : `/admin/${at}${arg ? '/' + arg : ''}`); document.querySelector('.a-main')?.scrollTo(0, 0); };
export const readUrl = () => { const [, , at = 'home', arg = ''] = location.pathname.split('/'); ad.set({ at: at || 'home', arg: decodeURIComponent(arg) }); };
addEventListener('popstate', readUrl);
export const A = (path, body, method) => api('/api/admin/' + path, body, method).catch((e) => { if (e.code === 'admin_signin') ad.set((s) => ({ me: { ...s.me, open: false } })); throw e; });
export const drop = (path, body) => del('/api/admin/' + path, body);
export const loadWaiting = () => A('waiting').then((waiting) => ad.set({ waiting })).catch(() => {});
export const may = (p) => { const m = ad.get().me; return m?.role === 'owner' || m?.perms.includes(p); };
export const Page = ({ title, sub, end, children }) => <section className="a-page"><header className="a-ph"><div><h1>{title}</h1>{sub && <p>{sub}</p>}</div>{end && <div className="a-end">{end}</div>}</header>{children}</section>;
export const Card = ({ title, icon, end, children, cls }) => <section className={cx('card a-card', cls)}>{title && <header><h2>{icon}{title}</h2>{end}</header>}{children}</section>;
export const Find = ({ value, onChange, placeholder }) => <div className="findw a-find"><PiMagnifyingGlass /><input className="in find" type="search" value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} /></div>;
// a list that grows as you scroll; `row` draws one line, `cols` are the headings on a wide screen
export function useList(path, map = (x) => x) { const [s, set] = useState(''), [f, setF] = useState(''), [w, setW] = useState(''); useEffect(() => { const t = setTimeout(() => setW(s.trim()), 280); return () => clearTimeout(t); }, [s]); const q = useInfinite((off) => A(`${path}?off=${off}&f=${f}&q=${encodeURIComponent(w)}`), `${path}|${f}|${w}`, (r) => ({ ...r, list: r.list.map(map) })); return { ...q, s, set, f, setF }; }
export const List = ({ q, row, empty = 'ما فيه شي هنا', icon }) => (q.first ? <div className="center"><Spin big /></div> : q.list.length ? <><div className="card list a-list">{q.list.map(row)}</div>{q.end}</> : <Empty icon={icon} title={q.e?.message || empty}>{q.e && <Btn cls="small" onClick={q.reload}>إعادة المحاولة</Btn>}</Empty>);
export const Tabs = ({ q, items }) => <Chips value={q.f} onChange={q.setF} items={items.map(([v, label]) => ({ v, label }))} />;
export const Who = ({ u, sub, s = 42, onClick }) => <button className="a-who" onClick={onClick || (() => u && may('users') && nav('users', String(u.id)))}><Avatar u={u} s={s} /><span><b>{u ? <Name u={u} /> : 'حساب محذوف'}</b><small>{sub || (u && <span className="ltr">{u.username}</span>)}</small></span></button>;
// ask why, do it, then say it is done
export const why = async (title, text, go, { ok = 'تأكيد', danger = true, done = 'تم', must = true, value = '' } = {}) => { const v = await ask(title, text, { field: true, area: true, max: 200, ok, danger, value, placeholder: 'السبب (يوصل للمستخدم)' }); if (v === undefined) return false; if (must && v.trim().length < 3) { toast('اكتب السبب', 'bad'); return false; } return tryIt(async () => { await go(v.trim()); loadWaiting(); }, done); };
export const act = (fn, done = 'تم') => tryIt(async () => { const r = await fn(); loadWaiting(); return r; }, done);
export const Csv = ({ what }) => <a className="btn soft small" href={`/api/admin/export/${what}`} onClick={() => toast('جاري التنزيل')}><PiDownloadSimple />تنزيل Excel</a>;
export const Info = ({ items }) => <dl className="a-info">{items.filter((x) => x && x[1] !== undefined && x[1] !== null && x[1] !== false && x[1] !== '').map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>;
export const Bar = ({ label, v, max, note }) => <div className="a-bar"><span><b>{label}</b><small>{note ?? v}</small></span><i><u style={{ width: `${max ? Math.max(1.5, (v / max) * 100) : 0}%` }} /></i></div>;
export const BackTo = ({ to, children }) => <button className="link a-back" onClick={() => nav(to)}><PiCaretRight />{children}</button>;
export { Avatar, Btn, Empty, Name, Spin, ask, forgetAll, oops, sheet, toast, tryIt };
