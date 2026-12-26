import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { PiCaretRightBold, PiCaretLeftBold, PiCaretDownBold, PiCheckBold, PiSealCheckFill, PiStarFill, PiXBold, PiCheckCircleFill, PiProhibitBold, PiWarningCircleFill, PiWifiSlashBold } from 'react-icons/pi';
import { createStore } from './store.js';
import { buzz, cx } from './util.js';
import { media, noLine } from './api.js';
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
// without a connection there is no alarm: one small word, once, and only for what somebody has just asked for (sending, saving). What a page fetches by itself says nothing
export const oops = (e) => { if (e?.code === 'plus' && oops.plus) return oops.plus(e.message); if (noLine(e)) return top.get().toasts.some((t) => t.kind === 'net') ? undefined : toast(e.message, 'net'); return toast(e?.message || 'صار خطأ', 'bad'); };
export const tryIt = async (fn, done) => { try { const r = await fn(); if (done) toast(done); return r ?? true; } catch (e) { oops(e); return undefined; } };
const BYE = 190; // a sheet that is closed goes down first; whoever waits for its answer goes on at once
export function sheet(render, opt = {}) {
  const k = ++id; let out, shut = false; const p = new Promise((ok) => { out = ok; });
  const close = (v) => { if (shut) return; shut = true; top.set((s) => ({ sheets: s.sheets.map((x) => (x.k === k ? { ...x, bye: true } : x)) })); setTimeout(() => top.set((s) => ({ sheets: s.sheets.filter((x) => x.k !== k) })), BYE); out(v); };
  top.set((s) => ({ sheets: [...s.sheets, { k, render, close, ...opt }] })); p.close = close; return p;
}
const open = () => top.get().sheets.filter((x) => !x.bye);
export const sheetsOpen = () => open().length;
export const useSheetsOpen = () => top.use(() => open().length > 0);
export const closeSheets = () => top.set({ sheets: [] });
export const closeTop = () => { const s = open().at(-1); if (s && !s.stuck) s.close(undefined); return !!s; };
export const pick = (options, title) => sheet((close) => <div className="menu">{title && <div className="menu-t">{title}</div>}{options.filter(Boolean).map((o, i) => <button key={i} className={cx('menu-i', o.danger && 'danger')} onClick={() => { close(o.value ?? i); o.do?.(); }}>{o.icon && <span className="menu-ic">{o.icon}</span>}<span>{o.label}{o.sub && <small>{o.sub}</small>}</span>{o.on && <PiCheckBold className="menu-ok" />}</button>)}<button className="btn soft wide" onClick={() => close()}>إلغاء</button></div>);
export const ask = (title, text, { ok = 'تأكيد', no = 'إلغاء', danger, field, value = '', placeholder, type = 'text', area, max } = {}) => sheet((close) => <Ask {...{ title, text, ok, no, danger, field, value, placeholder, type, area, max, close }} />, { center: true });
function Ask({ title, text, ok, no, danger, field, value, placeholder, type, area, max, close }) {
  const [v, set] = useState(value), T = area ? 'textarea' : 'input';
  return <form className="ask" onSubmit={(e) => { e.preventDefault(); close(field ? v : true); }}><h3>{title}</h3>{text && <p>{text}</p>}{field && <T autoFocus className={cx('in', ['email', 'tel'].includes(type) && 'ltr')} type={type} rows={area ? 3 : undefined} maxLength={max} placeholder={placeholder} value={v} onChange={(e) => set(e.target.value)} autoComplete={type === 'password' ? 'current-password' : 'off'} />}<div className="two"><button type="submit" className={cx('btn', danger && 'danger')}>{ok}</button><button type="button" className="btn soft" onClick={() => close(field ? undefined : false)}>{no}</button></div></form>;
}
export function Layers() {
  const s = top.use();
  return <>{s.sheets.map((x) => <SheetBox key={x.k} x={x} />)}<div className="toasts" role="status" aria-live="polite">{s.toasts.map((t) => <div key={t.id} className={cx('toast', t.kind)}>{t.kind === 'bad' ? <PiWarningCircleFill /> : t.kind === 'no' ? <PiProhibitBold /> : t.kind === 'net' ? <PiWifiSlashBold /> : <PiCheckCircleFill />}<span>{t.text}</span></div>)}</div></>;
}
function SheetBox({ x }) {
  const box = useRef(), put = useRef(x); put.current = x; useEffect(() => (x.center || x.stuck ? undefined : pullSheet(box.current, () => put.current.close(undefined))), []); useLayoutEffect(() => { if (x.bye) box.current.style.animation = box.current.style.transform = box.current.style.transition = ''; }, [x.bye]); // what the finger left behind gives way to the movement out
  return <div className={cx('veil', x.center && 'mid', x.tall && 'tall', x.bye && 'bye')} inert={!!x.bye} onPointerDown={() => { x.met = true; }} onClick={(e) => x.met && e.target === e.currentTarget && !x.stuck && x.close(undefined)}><div ref={box} role="dialog" aria-modal="true" className={cx('sheet', x.cls)}>{!x.center && !x.stuck && <div className="grab" />}{x.render(x.close)}</div></div>;
}
// A sheet follows the finger down from anywhere on it, as long as nothing under the finger can still be scrolled back; let go low or fast, it closes
function pullSheet(el, gone) {
  let p = null; const free = (n) => { for (; n && n !== el.parentElement; n = n.parentElement) if (n.scrollTop > 0 || n.matches?.('textarea, input[type=range], .nodrag, .map, .spark, .sndwave')) return false; return true; };
  const start = (x, y, on) => { p = free(on) ? { x, y, d: 0, log: [] } : null; };
  const move = (x, y, e) => {
    if (!p) return; const dx = x - p.x, dy = y - p.y; if (!p.on) { if (Math.hypot(dx, dy) < 8) return; if (dy <= 0 || Math.abs(dx) > dy) { p = null; return; } p.on = true; p.y0 = dy; el.style.transition = el.style.animation = 'none'; if (el.contains(document.activeElement)) document.activeElement.blur(); }
    if (e.cancelable) e.preventDefault(); p.d = Math.max(0, dy - p.y0); el.style.transform = `translate3d(0,${p.d}px,0)`; p.log.push([e.timeStamp, y]); if (p.log.length > 5) p.log.shift();
  };
  const end = () => {
    const q = p; p = null; if (!q?.on) return; const [a, b] = [q.log[0], q.log.at(-1)], v = b[0] > a[0] ? (b[1] - a[1]) / (b[0] - a[0]) : 0;
    if ((v > 0.45 && q.d > 24) || q.d > el.clientHeight * 0.36) { el.style.setProperty('--from', `${q.d}px`); gone(); } else { el.style.transition = 'transform .24s cubic-bezier(.32, .72, 0, 1)'; el.style.transform = ''; }
  };
  const L = { touchstart: (e) => { const t = e.touches[0]; if (e.touches.length === 1) start(t.clientX, t.clientY, e.target); else p = null; }, touchmove: (e) => move(e.touches[0].clientX, e.touches[0].clientY, e), touchend: end, touchcancel: end }, hard = { passive: false };
  const down = (e) => { if (e.pointerType !== 'mouse' || !e.target.closest?.('.grab')) return; start(e.clientX, e.clientY, e.target); const m = (x) => move(x.clientX, x.clientY, x), up = () => { removeEventListener('pointermove', m); removeEventListener('pointerup', up); end(); }; addEventListener('pointermove', m); addEventListener('pointerup', up); };
  for (const [k, f] of Object.entries(L)) el.addEventListener(k, f, hard); el.addEventListener('pointerdown', down); return () => { for (const [k, f] of Object.entries(L)) el.removeEventListener(k, f, hard); el.removeEventListener('pointerdown', down); };
}

// ---- small pieces
export const Arrow = () => <svg viewBox="0 0 24 24" width="1em" height="1em" aria-hidden="true"><path d="M4.2 3.6L21 12L4.2 20.4L8 12Z" fill="currentColor" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" /></svg>; // «send», level, as in the list of chats
export const Spin = ({ big }) => <span className={cx('spin', big && 'big')} role="progressbar" aria-label="جاري التحميل" />;
export function Btn({ children, busy, icon, cls, ...p }) { const [b, set] = useState(false); const click = async (e) => { if (!p.onClick) return; const r = p.onClick(e); if (r?.then) { set(true); try { await r; } finally { set(false); } } }; return <button type="button" {...p} className={cx('btn', cls)} disabled={p.disabled || b || busy} onClick={click}>{b || busy ? <Spin /> : icon}{children && <span>{children}</span>}</button>; }
export const IconBtn = ({ children, label, cls, ...p }) => <button type="button" aria-label={label} title={label} className={cx('ib', cls)} {...p}>{children}</button>;
// Nothing here yet. The whole of it answers to a touch: it does act (doit is what its button says), or what the one button among its children does
export const Empty = ({ icon, title, text, act, doit, children }) => { const tap = (e) => { if (e.target.closest('button, a, input')) return; if (act) { act(); return; } const b = e.currentTarget.querySelectorAll('.btn'); if (b.length === 1 && !b[0].matches('.soft, .danger')) b[0].click(); }; return <div className={cx('empty', (act || children) && 'can')} onClick={act || children ? tap : undefined}>{icon && <div className="empty-i">{icon}</div>}<h3>{title}</h3>{text && <p>{text}</p>}{act && doit && <Btn cls="small" onClick={act}>{doit}</Btn>}{children}</div>; };
export function Wait({ q, children, skeleton }) { if (q.d) return children(q.d); if (q.busy) return skeleton || <div className="center"><Spin big /></div>; return <Empty title={q.e?.message || 'ما قدرنا نحمّل'}><Btn cls="small" onClick={q.reload}>إعادة المحاولة</Btn></Empty>; }
export const Seg = ({ value, onChange, items, cls }) => <div className={cx('seg', cls)} role="tablist">{items.map((i) => <button key={i.v} type="button" role="tab" aria-selected={value === i.v} className={cx(value === i.v && 'on')} onClick={() => onChange(i.v)}>{i.icon}<span>{i.label}</span>{i.n ? <b className="bub">{i.n}</b> : null}{i.dot && <i className="segdot" />}</button>)}</div>;
export const Chips = ({ value, onChange, items, multi }) => <div className="chips">{items.filter(Boolean).map((i) => { const on = multi ? value.includes(i.v) : value === i.v; return <button key={i.v} type="button" aria-pressed={on} className={cx('chip', on && 'on')} onClick={() => onChange(multi ? (on ? value.filter((x) => x !== i.v) : [...value, i.v]) : i.v)}>{i.icon}{i.label}{i.n ? <b className="bub">{i.n}</b> : null}</button>; })}</div>;
export const Switch = ({ on, onChange, label, disabled }) => <button type="button" role="switch" aria-checked={!!on} aria-label={label} disabled={disabled} className={cx('sw', on && 'on')} onClick={(e) => { e.stopPropagation(); onChange(!on); }}><i /></button>;
export const Row = ({ icon, title, sub, onClick, end, danger, on, onChange, href, cls }) => { const T = onChange ? 'div' : href ? 'a' : 'button'; return <T type={T === 'button' ? 'button' : undefined} href={href} target={href ? '_blank' : undefined} rel={href ? 'noopener' : undefined} className={cx('row', danger && 'danger', cls)} onClick={onChange ? () => onChange(!on) : onClick}>{icon && <span className="row-i">{icon}</span>}<span className="row-t"><b>{title}</b>{sub && <small>{sub}</small>}</span>{onChange ? <Switch on={on} onChange={onChange} label={typeof title === 'string' ? title : undefined} /> : end !== undefined ? <span className="row-e">{end}</span> : (onClick || href) && <PiCaretLeftBold className="row-c" />}</T>; };
export const Group = ({ title, children, note }) => <section className="group">{title && <h2>{title}</h2>}<div className="card list">{children}</div>{note && <p className="note">{note}</p>}</section>;
export const Field = ({ label, hint, bad, children }) => { const many = [Seg, Chips].includes(children?.type), T = many ? 'div' : 'label'; return <T className="field" role={many ? 'group' : undefined} aria-label={many ? label : undefined}><span>{label}</span>{children}{(bad || hint) && <small className={cx(bad && 'bad')}>{bad || hint}</small>}</T>; }; // a label over several buttons is no <label>: touching its words would press the first of them
export const In = ({ onText, ...p }) => <input className="in" {...p} onChange={(e) => (onText ? onText(e.target.value) : p.onChange?.(e))} />;
export const Area = ({ onText, ...p }) => <textarea className="in" rows={3} {...p} onChange={(e) => onText(e.target.value)} />;
export const Pick = ({ value, onChange, items, empty, ...p }) => <span className="pick"><select className="in" value={value ?? ''} onChange={(e) => onChange(e.target.value)} {...p}>{empty !== undefined && <option value="">{empty}</option>}{items.map((i) => (Array.isArray(i) ? <option key={i[0]} value={i[0]}>{i[1]}</option> : <option key={i} value={i}>{i}</option>))}</select><PiCaretDownBold /></span>;
export const Stars = ({ value = 0, size, onChange }) => <span className={cx('stars', onChange && 'pickable')} style={size ? { fontSize: size } : undefined} role={onChange ? 'radiogroup' : 'img'} aria-label={onChange ? 'اختر التقييم' : `${value} من 5`}>{[1, 2, 3, 4, 5].map((i) => (onChange ? <button key={i} type="button" role="radio" aria-checked={value === i} aria-label={`${i} من 5`} onClick={() => onChange(i)}><PiStarFill className={cx(i <= value && 'on')} /></button> : <PiStarFill key={i} className={cx(i <= Math.round(value) && 'on')} />))}</span>;
export const Meter = ({ v, max, kind }) => <span className={cx('meter', kind)}><i style={{ width: `${Math.min(100, Math.max(0, (v / (max || 1)) * 100))}%` }} /></span>;

export const B = ({ s = 18 }) => <span className="bmark" style={{ width: s, height: s }} title="BLINKCHAT PLUS"><img src="/brand/b-mark.svg" alt="PLUS" /></span>;
export const Name = ({ u, tag = true }) => <span className="name"><span dir="auto">{u?.name}</span>{u?.verified && <PiSealCheckFill className="seal" title="موثق" />}{u?.plus && <B />}{tag && u?.demo && <em className="demo">تجريبي</em>}</span>;
const HUES = ['#FFB27A', '#D9C2F7', '#8CCB8A', '#BFE0F7', '#FFD9A8', '#F7B9CF']; // who has no picture: a letter in plum on one of these
export function Avatar({ u, src, s = 44, ring, online, onClick, icon, now, label }) {
  const im = src || (u?.avatar && media(u.avatar, true)), [bad, set] = useState(false); useEffect(() => set(false), [im]);
  const T = onClick ? 'button' : 'span';
  return <T type={onClick ? 'button' : undefined} aria-label={onClick ? label || u?.name : undefined} className={cx('av', ring && 'ring-' + ring, s > 53 && 'wideg')} style={{ width: s, height: s }} onClick={onClick}><span className={cx('av-in', !im && !u?.look && !u?.host && 'bare')} style={!im && !u?.look ? { background: icon ? undefined : u?.host ? '#ff6a13' : HUES[(u?.id || 0) % 6], fontSize: s * 0.44 } : undefined}>{im && !bad ? <img src={im} alt="" loading={now ? undefined : 'lazy'} onError={(e) => { if (e.target.src.endsWith('/thumb')) e.target.src = e.target.src.slice(0, -6); else set(true); }} /> : u?.look ? <Character v={u.look} /> : u?.host ? <Face body="#2a0f3a" eyes="#ff6a13" /> : icon || [...(u?.name || '؟')][0]}</span>{online && <i className="dot" title="متصل الآن" />}</T>;
}
export const Logo = ({ h = 26 }) => <span className="logo" style={{ height: h }} role="img" aria-label="BLINKCHAT"><img className="l" src="/brand/wordmark.svg" alt="" /><img className="d" src="/brand/wordmark-dark.svg" alt="" /></span>;
export const Qr = ({ text, s = 220 }) => { const m = qr(text), k = m.length; return <svg className="qr" width={s} height={s} viewBox={`-3 -3 ${k + 6} ${k + 6}`} shapeRendering="crispEdges" role="img" aria-label="رمز QR"><rect x="-3" y="-3" width={k + 6} height={k + 6} rx="2" fill="#fff" /><path d={qrPath(m)} fill="#2A0F3A" /></svg>; };
// «نجوم بلينك»: a star with the face of the logo
export const Star = () => <svg className="bstar" viewBox="3 3 94 88" aria-hidden="true" strokeLinecap="round" strokeLinejoin="round"><path className="bs-b" d="M45.3 13.3Q50 5 54.7 13.3L62.5 27Q65 31.4 69.9 32.4L85.4 35.6Q94.7 37.5 88.3 44.5L77.6 56.2Q74.3 59.9 74.8 64.8L76.6 80.6Q77.6 90 69 86.1L54.6 79.6Q50 77.5 45.4 79.6L31 86.1Q22.4 90 23.4 80.6L25.2 64.8Q25.7 59.9 22.4 56.2L11.7 44.5Q5.3 37.5 14.6 35.6L30.1 32.4Q35 31.4 37.5 27Z" /><circle className="bs-e" cx="40.5" cy="50" r="5.4" /><path className="bs-w" d="M53.5 52q6.500-9 13 0" /></svg>;
export const Wink = ({ cls }) => <svg className={cx('winkl', cls)} viewBox="0 0 100 100" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="7" strokeLinecap="round"><circle cx="50" cy="50" r="42" /><circle cx="32.5" cy="49.5" r="8.5" fill="currentColor" stroke="none" /><path strokeWidth="8" d="M53.5 54q12-17.5 24 0" /></svg>; // the wink of the logo in a ring, hollow: the way to the camera
const BODY = 'M50 8C77 8 94 26 94 48S76 87 50 87c-7 0-13-1-18-3L12 92l5-19C10 66 6 58 6 48 6 26 23 8 50 8Z';
// the logo without its face stands for the chats: a line as thick as those of the signs beside it, and filled for the page in sight
export const Talk = ({ full }) => <svg viewBox="-8.7 -8.7 117.4 117.4" width="1em" height="1em" aria-hidden="true" fill={full ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="11" strokeLinejoin="round"><path d={BODY} /></svg>, TalkFull = () => <Talk full />;
export const Face = ({ cls, body = 'var(--plum)', eyes = 'var(--orange)' }) => <svg className={cx('face', cls)} viewBox="0 0 100 100" aria-hidden="true"><path className="fb" fill={body} d={BODY} /><circle className="eye" cx="34" cy="47" r="9.5" fill={eyes} /><circle className="eye2" cx="66" cy="47" r="9.5" fill={eyes} /><path className="wink" d="M56 50q10-14 20 0" fill="none" stroke={eyes} strokeWidth="8" strokeLinecap="round" /></svg>; // the logo

/** The same face with its eyes shut, for as long as nobody may look («لمّة»): they open when it does. */
export const Eyes = ({ open, cls }) => <svg className={cx('nap', open && 'open', cls)} viewBox="0 0 100 100" aria-hidden="true"><path className="ey-b" d={BODY} /><g className="ey-s"><path d="M23.500 44.500q10.500 13 21 0" /><path d="M55.500 44.500q10.500 13 21 0" /></g><g className="ey-o"><circle cx="34" cy="47" r="9.5" /><path d="M56 50q10-14 20 0" /></g></svg>;
export const BUBBLE = BODY;

// a button beside a text field that leaves the keyboard open: an iPhone takes the focus away with the mouse events it makes up after a touch. A touch
// that stayed where it began is a tap; where the button lies is not asked, since with the keyboard up an iPhone counts the two from different corners
let began = null, answered = -1e4; // when a touch was last answered: a click that a phone still sends after it is not a second touch
export const keyed = (fn) => ({
  onTouchStart: (e) => { const t = e.changedTouches[0]; began = e.touches.length === 1 ? [t.clientX, t.clientY] : null; }, onTouchCancel: () => { began = null; },
  onTouchEnd: (e) => { const t = e.changedTouches[0], a = began; began = null; if (e.cancelable) e.preventDefault(); answered = performance.now(); if (a && Math.hypot(t.clientX - a[0], t.clientY - a[1]) < 18) fn(e); }, onMouseDown: (e) => e.preventDefault(), onClick: (e) => { if (performance.now() - answered > 500) fn(e); },
});
// press and hold (the browser's own menu is kept out of the way)
export function useHold(fn, tap) { const t = useRef(), fired = useRef(false), p = useRef(null); const stop = () => clearTimeout(t.current); useEffect(() => stop, []); return { onPointerDown: (e) => { if (e.button) return; fired.current = false; p.current = [e.clientX, e.clientY]; stop(); t.current = setTimeout(() => { fired.current = true; buzz('firm'); fn(); }, 420); }, onPointerMove: (e) => { if (p.current && Math.hypot(e.clientX - p.current[0], e.clientY - p.current[1]) > 9) stop(); }, onPointerUp: stop, onPointerCancel: stop, onPointerLeave: stop, onContextMenu: (e) => { e.preventDefault(); if (!fired.current) { stop(); fired.current = true; fn(); } }, onClick: (e) => { if (fired.current) { e.preventDefault(); e.stopPropagation(); fired.current = false; } else tap?.(e); } }; }
export function useEsc(fn) { useEffect(() => { const k = (e) => e.key === 'Escape' && fn(); addEventListener('keydown', k); return () => removeEventListener('keydown', k); }, [fn]); }
export function useTick(ms) { const [, set] = useState(0); useEffect(() => { const t = setInterval(() => set((x) => x + 1), ms); return () => clearInterval(t); }, [ms]); }
export function useInfinite(path, key, map = (r) => r) { // pages of a list, loaded as the person scrolls
  const [s, set] = useState({ list: [], next: 0, more: true, busy: false, first: true, extra: null, e: null }), ver = useRef(0), busy = useRef(false);
  const load = useCallback(async (reset) => { if (busy.current && !reset) return; busy.current = true; const v = reset ? ++ver.current : ver.current; if (reset) set((x) => ({ ...x, busy: true, e: null })); else set((x) => ({ ...x, busy: true })); try { const at = reset ? 0 : stateRef.current.next, r = map(await path(at)); if (v !== ver.current) return; set((x) => ({ list: reset ? r.list : [...x.list, ...r.list.filter((a) => !x.list.some((b) => b.id === a.id))], next: r.next ?? at + r.list.length, more: r.more, busy: false, first: false, extra: reset ? r : x.extra, e: null })); } catch (e) { if (v === ver.current) set((x) => ({ ...x, busy: false, first: false, more: false, e })); } finally { if (v === ver.current) busy.current = false; } }, [key]);
  const stateRef = useRef(s); stateRef.current = s; useEffect(() => { set((x) => ({ ...x, list: [], first: true })); load(true); }, [load]);
  const end = useRef(); useEffect(() => { const el = end.current; if (!el) return undefined; const o = new IntersectionObserver((x) => x[0].isIntersecting && stateRef.current.more && !stateRef.current.busy && !stateRef.current.first && load(), { rootMargin: '500px' }); o.observe(el); return () => o.disconnect(); });
  return { ...s, reload: () => load(true), grow: () => load(), set: (f) => set((x) => ({ ...x, list: f(x.list) })), end: <div ref={end} className="center">{s.busy && !s.first && <Spin />}</div> };
}
export { PiCaretRightBold as Back, PiXBold as X };
