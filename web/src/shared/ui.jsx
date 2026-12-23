import { useCallback, useEffect, useRef, useState } from 'react';
import { PiCaretRight, PiCaretLeft, PiCaretDown, PiCheckBold, PiSealCheckFill, PiStarFill, PiX, PiCheckCircleFill, PiWarningCircleFill } from 'react-icons/pi';
import { createStore } from './store.js';
import { cx } from './util.js';
import { media } from './api.js';
import { Character } from './character.jsx';
import { qr, qrPath } from './qr.js';

// ---- data loading: keeps the last answer on screen while a fresh one is on its way
const cache = new Map();
export function useLoad(key, fn, { every, skip } = {}) {
  const [s, set] = useState(() => ({ d: cache.get(key), e: null, busy: !cache.has(key) })), live = useRef(true), last = useRef(0), f = useRef(fn); f.current = fn;
  const go = useCallback(async () => { if (skip) return undefined; const me = ++last.current; try { const d = await f.current(); cache.set(key, d); if (live.current && me === last.current) set({ d, e: null, busy: false }); return d; } catch (e) { if (live.current && me === last.current) set((p) => ({ ...p, e, busy: false })); return undefined; } }, [key, skip]);
  useEffect(() => { live.current = true; set({ d: cache.get(key), e: null, busy: !cache.has(key) }); go(); const t = every && setInterval(() => !document.hidden && go(), every); return () => { live.current = false; clearInterval(t); }; }, [key, go, every]);
  const patch = useCallback((p) => set((x) => { const d = typeof p === 'function' ? p(x.d) : { ...x.d, ...p }; cache.set(key, d); return { ...x, d }; }), [key]);
  return { ...s, reload: go, patch };
}
export const forgetAll = () => cache.clear();
export const recall = (k) => cache.get(k);
export const remember = (k, v) => cache.set(k, v);

// ---- layers above the page: messages, questions, menus
const top = createStore({ toasts: [], sheets: [] }); let id = 0;
export const clearToasts = () => top.set({ toasts: [] });
export function toast(text, kind = 'ok') { const t = { id: ++id, text: String(text), kind }; top.set((s) => ({ toasts: [...s.toasts.slice(-2), t] })); setTimeout(() => top.set((s) => ({ toasts: s.toasts.filter((x) => x.id !== t.id) })), Math.min(6000, 2200 + t.text.length * 45)); }
export const oops = (e) => { if (e?.code === 'plus' && oops.plus) return oops.plus(e.message); return toast(e?.message || 'صار خطأ', 'bad'); };
export const tryIt = async (fn, done) => { try { const r = await fn(); if (done) toast(done); return r ?? true; } catch (e) { oops(e); return undefined; } };
export function sheet(render, opt = {}) { const k = ++id; let out; const p = new Promise((ok) => { out = ok; }); const close = (v) => { top.set((s) => ({ sheets: s.sheets.filter((x) => x.k !== k) })); out(v); }; top.set((s) => ({ sheets: [...s.sheets, { k, render, close, ...opt }] })); p.close = close; return p; }
export const sheetsOpen = () => top.get().sheets.length;
export const closeSheets = () => top.set({ sheets: [] });
export const closeTop = () => { const s = top.get().sheets.at(-1); if (s && !s.stuck) s.close(undefined); return !!s; };
export const pick = (options, title) => sheet((close) => <div className="menu">{title && <div className="menu-t">{title}</div>}{options.filter(Boolean).map((o, i) => <button key={i} className={cx('menu-i', o.danger && 'danger')} onClick={() => { close(o.value ?? i); o.do?.(); }}>{o.icon && <span className="menu-ic">{o.icon}</span>}<span>{o.label}{o.sub && <small>{o.sub}</small>}</span>{o.on && <PiCheckBold className="menu-ok" />}</button>)}<button className="btn soft wide" onClick={() => close()}>إلغاء</button></div>);
export const ask = (title, text, { ok = 'تأكيد', no = 'إلغاء', danger, field, value = '', placeholder, type = 'text', area, max } = {}) => sheet((close) => <Ask {...{ title, text, ok, no, danger, field, value, placeholder, type, area, max, close }} />, { center: true });
function Ask({ title, text, ok, no, danger, field, value, placeholder, type, area, max, close }) {
  const [v, set] = useState(value), T = area ? 'textarea' : 'input';
  return <form className="ask" onSubmit={(e) => { e.preventDefault(); close(field ? v : true); }}><h3>{title}</h3>{text && <p>{text}</p>}{field && <T autoFocus className="in" type={type} rows={area ? 3 : undefined} maxLength={max} placeholder={placeholder} value={v} onChange={(e) => set(e.target.value)} autoComplete={type === 'password' ? 'current-password' : 'off'} />}<div className="two"><button type="submit" className={cx('btn', danger && 'danger')}>{ok}</button><button type="button" className="btn soft" onClick={() => close(field ? undefined : false)}>{no}</button></div></form>;
}
export function Layers() {
  const s = top.use();
  return <>{s.sheets.map((x) => <SheetBox key={x.k} x={x} />)}<div className="toasts" role="status" aria-live="polite">{s.toasts.map((t) => <div key={t.id} className={cx('toast', t.kind)}>{t.kind === 'bad' ? <PiWarningCircleFill /> : <PiCheckCircleFill />}<span>{t.text}</span></div>)}</div></>;
}
function SheetBox({ x }) {
  const box = useRef(), drag = useRef(null);
  const down = (e) => { if (x.center || x.stuck || (box.current.scrollTop > 0 && !e.target.closest('.grab'))) return; drag.current = { y: e.clientY, d: 0 }; }, move = (e) => { const g = drag.current; if (!g) return; g.d = Math.max(0, e.clientY - g.y); if (g.d > 6) box.current.style.transform = `translateY(${g.d}px)`; }, up = () => { const g = drag.current; drag.current = null; if (!g) return; if (g.d > 110) x.close(undefined); else box.current.style.transform = ''; };
  return <div className={cx('veil', x.center && 'mid', x.tall && 'tall')} onClick={(e) => e.target === e.currentTarget && !x.stuck && x.close(undefined)}><div ref={box} role="dialog" aria-modal="true" className={cx('sheet', x.cls)} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>{!x.center && <div className="grab" />}{x.render(x.close)}</div></div>;
}

// ---- small pieces
export const Arrow = () => <svg viewBox="0 0 24 24" width="1em" height="1em" aria-hidden="true"><path d="M4.2 3.6L21 12L4.2 20.4L8 12Z" fill="currentColor" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" /></svg>; // «send», level, as in the list of chats
export const Spin = ({ big }) => <span className={cx('spin', big && 'big')} role="progressbar" aria-label="جاري التحميل" />;
export function Btn({ children, busy, icon, cls, ...p }) { const [b, set] = useState(false); const click = async (e) => { if (!p.onClick) return; const r = p.onClick(e); if (r?.then) { set(true); try { await r; } finally { set(false); } } }; return <button type="button" {...p} className={cx('btn', cls)} disabled={p.disabled || b || busy} onClick={click}>{b || busy ? <Spin /> : icon}{children && <span>{children}</span>}</button>; }
export const IconBtn = ({ children, label, cls, ...p }) => <button type="button" aria-label={label} title={label} className={cx('ib', cls)} {...p}>{children}</button>;
export const Empty = ({ icon, title, text, children }) => <div className="empty">{icon && <div className="empty-i">{icon}</div>}<h3>{title}</h3>{text && <p>{text}</p>}{children}</div>;
export function Wait({ q, children, skeleton }) { if (q.d) return children(q.d); if (q.busy) return skeleton || <div className="center"><Spin big /></div>; return <Empty title={q.e?.message || 'ما قدرنا نحمّل'}><Btn cls="small" onClick={q.reload}>إعادة المحاولة</Btn></Empty>; }
export const Seg = ({ value, onChange, items, cls }) => <div className={cx('seg', cls)} role="tablist">{items.map((i) => <button key={i.v} type="button" role="tab" aria-selected={value === i.v} className={cx(value === i.v && 'on')} onClick={() => onChange(i.v)}>{i.icon}<span>{i.label}</span>{i.n ? <b className="bub">{i.n}</b> : null}</button>)}</div>;
export const Chips = ({ value, onChange, items, multi }) => <div className="chips">{items.filter(Boolean).map((i) => { const on = multi ? value.includes(i.v) : value === i.v; return <button key={i.v} type="button" aria-pressed={on} className={cx('chip', on && 'on')} onClick={() => onChange(multi ? (on ? value.filter((x) => x !== i.v) : [...value, i.v]) : i.v)}>{i.icon}{i.label}</button>; })}</div>;
export const Switch = ({ on, onChange, label, disabled }) => <button type="button" role="switch" aria-checked={!!on} aria-label={label} disabled={disabled} className={cx('sw', on && 'on')} onClick={(e) => { e.stopPropagation(); onChange(!on); }}><i /></button>;
export const Row = ({ icon, title, sub, onClick, end, danger, on, onChange, href, cls }) => { const T = onChange ? 'div' : href ? 'a' : 'button'; return <T type={T === 'button' ? 'button' : undefined} href={href} target={href ? '_blank' : undefined} rel={href ? 'noopener' : undefined} className={cx('row', danger && 'danger', cls)} onClick={onChange ? () => onChange(!on) : onClick}>{icon && <span className="row-i">{icon}</span>}<span className="row-t"><b>{title}</b>{sub && <small>{sub}</small>}</span>{onChange ? <Switch on={on} onChange={onChange} label={typeof title === 'string' ? title : undefined} /> : end !== undefined ? <span className="row-e">{end}</span> : (onClick || href) && <PiCaretLeft className="row-c" />}</T>; };
export const Group = ({ title, children, note }) => <section className="group">{title && <h2>{title}</h2>}<div className="card list">{children}</div>{note && <p className="note">{note}</p>}</section>;
export const Field = ({ label, hint, bad, children }) => <label className="field"><span>{label}</span>{children}{(bad || hint) && <small className={cx(bad && 'bad')}>{bad || hint}</small>}</label>;
export const In = ({ onText, ...p }) => <input className="in" {...p} onChange={(e) => (onText ? onText(e.target.value) : p.onChange?.(e))} />;
export const Area = ({ onText, ...p }) => <textarea className="in" rows={3} {...p} onChange={(e) => onText(e.target.value)} />;
export const Pick = ({ value, onChange, items, empty, ...p }) => <span className="pick"><select className="in" value={value ?? ''} onChange={(e) => onChange(e.target.value)} {...p}>{empty !== undefined && <option value="">{empty}</option>}{items.map((i) => (Array.isArray(i) ? <option key={i[0]} value={i[0]}>{i[1]}</option> : <option key={i} value={i}>{i}</option>))}</select><PiCaretDown /></span>;
export const Stars = ({ value = 0, size, onChange }) => <span className={cx('stars', onChange && 'pickable')} style={size ? { fontSize: size } : undefined} role={onChange ? 'radiogroup' : 'img'} aria-label={onChange ? 'اختر التقييم' : `${value} من 5`}>{[1, 2, 3, 4, 5].map((i) => (onChange ? <button key={i} type="button" role="radio" aria-checked={value === i} aria-label={`${i} من 5`} onClick={() => onChange(i)}><PiStarFill className={cx(i <= value && 'on')} /></button> : <PiStarFill key={i} className={cx(i <= Math.round(value) && 'on')} />))}</span>;
export const Meter = ({ v, max, kind }) => <span className={cx('meter', kind)}><i style={{ width: `${Math.min(100, Math.max(0, (v / (max || 1)) * 100))}%` }} /></span>;

export const B = ({ s = 18 }) => <span className="bmark" style={{ width: s, height: s }} title="BLINKCHAT PLUS"><img src="/brand/b-mark.svg" alt="PLUS" /></span>;
export const Name = ({ u, tag = true }) => <span className="name"><span>{u?.name}</span>{u?.verified && <PiSealCheckFill className="seal" title="موثق" />}{u?.plus && <B />}{tag && u?.demo && <em className="demo">تجريبي</em>}</span>;
const HUES = ['#8d1f3c', '#a8632a', '#6b2f5c', '#36566f', '#7c4a1e', '#4d6b46'];
export function Avatar({ u, src, s = 44, ring, online, onClick, icon }) {
  const im = src || (u?.avatar && media(u.avatar, true)), [bad, set] = useState(false); useEffect(() => set(false), [im]);
  const T = onClick ? 'button' : 'span';
  return <T type={onClick ? 'button' : undefined} aria-label={onClick ? u?.name : undefined} className={cx('av', ring && 'ring-' + ring)} style={{ width: s, height: s }} onClick={onClick}><span className="av-in" style={!im && !u?.look ? { background: `linear-gradient(145deg, ${HUES[(u?.id || 0) % 6]}, #2a0810)`, fontSize: s * 0.42 } : undefined}>{im && !bad ? <img src={im} alt="" loading="lazy" onError={(e) => { if (e.target.src.endsWith('/thumb')) e.target.src = e.target.src.slice(0, -6); else set(true); }} /> : u?.look ? <Character v={u.look} /> : icon || [...(u?.name || '؟')][0]}</span>{online && <i className="dot" title="متصل الآن" />}</T>;
}
export const Logo = ({ h = 26 }) => <span className="logo" style={{ height: h }} role="img" aria-label="BLINKCHAT"><img className="l" src="/brand/wordmark.svg" alt="" /><img className="d" src="/brand/wordmark-dark.svg" alt="" /></span>;
export const Qr = ({ text, s = 220 }) => { const m = qr(text), k = m.length; return <svg className="qr" width={s} height={s} viewBox={`-3 -3 ${k + 6} ${k + 6}`} shapeRendering="crispEdges" role="img" aria-label="رمز QR"><rect x="-3" y="-3" width={k + 6} height={k + 6} rx="2" fill="#fff" /><path d={qrPath(m)} fill="#4a0010" /></svg>; };

// a button beside a text field that leaves the keyboard open: an iPhone takes the focus away with the mouse events it makes up after a touch
export const keyed = (fn) => ({ onTouchEnd: (e) => { const t = e.changedTouches[0], r = e.currentTarget.getBoundingClientRect(); if (e.cancelable) e.preventDefault(); if (t.clientX > r.left - 8 && t.clientX < r.right + 8 && t.clientY > r.top - 8 && t.clientY < r.bottom + 8) fn(e); }, onMouseDown: (e) => e.preventDefault(), onClick: fn });
// press and hold (the browser's own menu is kept out of the way)
export function useHold(fn, tap) { const t = useRef(), fired = useRef(false), p = useRef(null); const stop = () => clearTimeout(t.current); useEffect(() => stop, []); return { onPointerDown: (e) => { if (e.button) return; fired.current = false; p.current = [e.clientX, e.clientY]; stop(); t.current = setTimeout(() => { fired.current = true; navigator.vibrate?.(12); fn(); }, 420); }, onPointerMove: (e) => { if (p.current && Math.hypot(e.clientX - p.current[0], e.clientY - p.current[1]) > 9) stop(); }, onPointerUp: stop, onPointerCancel: stop, onPointerLeave: stop, onContextMenu: (e) => { e.preventDefault(); if (!fired.current) { stop(); fired.current = true; fn(); } }, onClick: (e) => { if (fired.current) { e.preventDefault(); e.stopPropagation(); fired.current = false; } else tap?.(e); } }; }
export function useEsc(fn) { useEffect(() => { const k = (e) => e.key === 'Escape' && fn(); addEventListener('keydown', k); return () => removeEventListener('keydown', k); }, [fn]); }
export function useTick(ms) { const [, set] = useState(0); useEffect(() => { const t = setInterval(() => set((x) => x + 1), ms); return () => clearInterval(t); }, [ms]); }
export function useInfinite(path, key, map = (r) => r) { // pages of a list, loaded as the person scrolls
  const [s, set] = useState({ list: [], next: 0, more: true, busy: false, first: true, extra: null, e: null }), ver = useRef(0), busy = useRef(false);
  const load = useCallback(async (reset) => { if (busy.current && !reset) return; busy.current = true; const v = reset ? ++ver.current : ver.current; if (reset) set((x) => ({ ...x, busy: true, e: null })); else set((x) => ({ ...x, busy: true })); try { const at = reset ? 0 : stateRef.current.next, r = map(await path(at)); if (v !== ver.current) return; set((x) => ({ list: reset ? r.list : [...x.list, ...r.list.filter((a) => !x.list.some((b) => b.id === a.id))], next: r.next ?? at + r.list.length, more: r.more, busy: false, first: false, extra: reset ? r : x.extra, e: null })); } catch (e) { if (v === ver.current) set((x) => ({ ...x, busy: false, first: false, more: false, e })); } finally { if (v === ver.current) busy.current = false; } }, [key]);
  const stateRef = useRef(s); stateRef.current = s; useEffect(() => { set((x) => ({ ...x, list: [], first: true })); load(true); }, [load]);
  const end = useRef(); useEffect(() => { const el = end.current; if (!el) return undefined; const o = new IntersectionObserver((x) => x[0].isIntersecting && stateRef.current.more && !stateRef.current.busy && !stateRef.current.first && load(), { rootMargin: '500px' }); o.observe(el); return () => o.disconnect(); });
  return { ...s, reload: () => load(true), grow: () => load(), set: (f) => set((x) => ({ ...x, list: f(x.list) })), end: <div ref={end} className="center">{s.busy && !s.first && <Spin />}</div> };
}
export { PiCaretRight as Back, PiX as X };
