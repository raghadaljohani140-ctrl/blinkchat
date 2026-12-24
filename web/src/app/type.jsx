// Writing on a picture, the way Snapchat does it: a touch anywhere on it opens the keyboard, the words lie on a strip across the picture, and a row
// above the keyboard changes how they look. What is seen while writing is drawn the same way, at full size, into the picture (paint).
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { PiCheckBold, PiTextAlignCenterBold, PiTextAlignLeftBold, PiTextAlignRightBold } from 'react-icons/pi';
import { IconBtn, keyed } from '../shared/ui.jsx';
import { buzz, cx, keep } from '../shared/util.js';
import { canvas } from '../shared/picture.js';
import { H, W } from './lens.js';

// px: how tall the letters are on a picture 1080 wide; lh: from line to line
export const TYPE = {
  bar: { l: 'كلاسيك', f: 'Helvetica', w: 400, px: 54, lh: 1.5 }, big: { l: 'عريض', f: 'Plex', w: 700, px: 90, lh: 1.34 }, head: { l: 'عنوان', f: 'TypeHead', w: 400, px: 112, lh: 1.22 }, ruqaa: { l: 'رقعة', f: 'TypeRuqaa', w: 700, px: 106, lh: 1.5 },
  hand: { l: 'خط يد', f: 'TypeHand', w: 600, px: 86, lh: 1.5 }, neon: { l: 'نيون', f: 'TypeNeon', w: 500, px: 78, lh: 1.62 }, kufi: { l: 'كوفي', f: 'TypeKufi', w: 700, px: 104, lh: 1.5 }, fun: { l: 'مرح', f: 'TypeFun', w: 700, px: 86, lh: 1.42 }, naskh: { l: 'نسخ', f: 'TypeNaskh', w: 700, px: 92, lh: 1.6 }, deco: { l: 'مزخرف', f: 'TypeDeco', w: 400, px: 108, lh: 1.34 },
};
export const COLORS = ['#ffffff', '#120a0c', '#2a0f3a', '#ff6a13', '#e0364c', '#ffc233', '#2f9e62', '#2f7de0', '#8a4fd0', '#ff9ec2'];
const MORE = [...COLORS, '#ff3d8b', '#7fd0ff', '#12b3a6', '#ffe2c2', '#8b5a37', '#8f8a99'], BLACK = COLORS[1];
// the shadow: what lies behind the words. sh is its colour, '' is none; nobody has chosen yet (undefined): the classic letters lie on a dark strip, the others stand free
const shade = (i) => i.sh ?? (i.f === 'bar' ? BLACK : ''), hex = (c) => { const n = parseInt(c.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
export const strip = (i) => i.f === 'bar' && !!shade(i); // it runs from side to side and only goes up and down
const back = (i) => { const c = shade(i); return i.t === 'info' ? 'rgba(42,15,58,.68)' : !c ? '' : i.f === 'bar' ? `rgba(${hex(c).join()},${c === BLACK ? 0.56 : 0.76})` : c; };
// words and shadow in nearly the same colour cannot be read: then the one that was not touched changes
const light = (c) => { const [r, g, b] = hex(c).map((x) => (x / 255) ** 2.2); return r * 0.2126 + g * 0.7152 + b * 0.0722 + 0.05; }, clash = (a, b) => !!b && Math.max(light(a), light(b)) / Math.min(light(a), light(b)) < 1.2, against = (c) => (light(c) > 0.35 ? BLACK : '#ffffff');
const face = (t) => `"${t.f}", ${t.f === 'Helvetica' ? '"Geeza Pro", ' : ''}Plex, system-ui, sans-serif`, font = (t, px) => `${t.w} ${px}px ${face(t)}`, of = (i) => TYPE[i.f] || TYPE.big;
export const ready = (list) => Promise.all([...new Set(list.map(of))].map((t) => document.fonts?.load(font(t, 40), 'سلام ab'))).catch(() => {}); // a picture is only painted with letters that have arrived
let mc; const wide_ = (s, f) => { mc ||= canvas(1, 1).getContext('2d'); mc.font = f; mc.fontKerning = 'normal'; return mc.measureText(s).width; }; // kerning as on the page: some letters lean over the space between words
const dirOf = (s) => { const m = /[A-Za-z\u00c0-\u024f]|[\u0590-\u08ff\ufb1d-\ufefc]/.exec(s); return m && /[A-Za-z\u00c0-\u024f]/.test(m[0]) ? 'ltr' : 'rtl'; };
function wrap(s, f, room) { const out = []; for (const p of s.split('\n')) { let l = ''; for (const w of p.split(' ')) { const x = l ? l + ' ' + w : w; if (l && wide_(x, f) > room) { out.push(l); l = w; } else l = x; } out.push(l); } return out; }
// where the lines break and how tall the letters are: many words are written smaller, so that they fit above the keyboard. w, h: the box they fill at scale 1
const ROOM = 0.86, STRAP = 0.93;
export function layout(i) {
  const t = of(i), bar = strip(i); if (bar) { const px = t.px * i.s, L = wrap(i.v, font(t, px), W * STRAP); return { t, bar, L, px, lh: px * t.lh, w: W, h: L.length * px * t.lh + 14 }; }
  let px, L; for (const k of [1, 0.86, 0.74, 0.62]) { px = t.px * k; L = wrap(i.v, font(t, px), W * ROOM); if (L.length * px * t.lh < H * 0.37) break; } return { t, L, px, lh: px * t.lh, w: Math.max(...L.map((l) => wide_(l, font(t, px)))) + 64, h: L.length * px * t.lh + 20 };
}
const side = (a) => (a === 'start' ? 1 : a === 'end' ? -1 : 0); // Arabic begins on the right
export function paint(ctx, i) { // in the middle of its own place, already turned and scaled
  const { t, bar, L, px, lh, w, h } = layout(i), glow = i.f === 'neon' && !back(i); ctx.font = font(t, px); ctx.fontKerning = 'normal'; ctx.direction = dirOf(i.v); ctx.textBaseline = 'middle'; const d = side(i.a), x = (d * (bar ? W * STRAP : w - 64)) / 2; ctx.textAlign = d > 0 ? 'right' : d < 0 ? 'left' : 'center';
  if (bar) { ctx.fillStyle = back(i); ctx.fillRect(-W / 2, -h / 2, W, h); } else if (back(i)) { ctx.fillStyle = back(i); ctx.beginPath(); ctx.roundRect(-w / 2, -h / 2, w, h, 30); ctx.fill(); } else if (!glow && i.sh === undefined) { ctx.shadowColor = 'rgba(0,0,0,.5)'; ctx.shadowBlur = 14; ctx.shadowOffsetY = 3; }
  const line = () => L.forEach((l, k) => ctx.fillText(l, x, (k - (L.length - 1) / 2) * lh + px * 0.05)); ctx.fillStyle = i.c;
  if (glow) { ctx.shadowColor = i.c; for (const b of [70, 34, 14]) { ctx.shadowBlur = b; line(); } ctx.shadowBlur = 6; ctx.shadowColor = '#fff'; ctx.fillStyle = mixed(i.c); } line();
}
const mixed = (c) => { const n = parseInt(c.slice(1), 16); return `rgb(${[n >> 16, (n >> 8) & 255, n & 255].map((x) => Math.round(255 - (255 - x) * 0.16)).join()})`; };
const look = (i, px) => { const t = of(i), bg = back(i), neon = i.f === 'neon' && !bg; return { fontFamily: face(t), fontWeight: t.w, fontSize: px, lineHeight: t.lh, color: neon ? mixed(i.c) : i.c, background: bg || undefined, textShadow: neon ? `0 0 ${px * 0.06}px #fff, 0 0 ${px * 0.18}px ${i.c}, 0 0 ${px * 0.42}px ${i.c}, 0 0 ${px * 0.8}px ${i.c}` : bg || i.sh === '' ? 'none' : undefined, textAlign: { start: 'right', end: 'left' }[i.a] || 'center' }; };
export const Written = ({ i }) => { const { L, px, bar } = layout(i); return <span className={cx('txt', bar ? 'strap' : back(i) && 'box')} dir={dirOf(i.v)} style={look(i, px)}>{L.map((l, q) => <span key={q}>{l || '\u00a0'}</span>)}</span>; };

// start: { v, f, c, sh?, a, y, id? }; k: how large the picture is on this screen (1 = full size); done: gets the same back
export function Writer({ start, k, done }) {
  const [i, set] = useState(start), r = useRef(), up = (p) => set((x) => ({ ...x, ...p })), bar = strip(i), bg = shade(i), lay = layout(i), rows = useRef();
  useEffect(() => { const e = r.current; e.focus(); e.setSelectionRange(i.v.length, i.v.length); ready(Object.keys(TYPE).map((f) => ({ f }))).then(() => set((x) => ({ ...x }))); rows.current.querySelector('.faces .on')?.scrollIntoView({ inline: 'center', block: 'nearest' }); }, []);
  useLayoutEffect(() => { const e = r.current; e.style.height = '0'; e.style.height = `${e.scrollHeight}px`; });
  const end = () => done(i), style = (f) => { buzz('notch'); up({ f }); if (f !== 'bar') keep.set('type', f); }, A = { start: PiTextAlignRightBold, end: PiTextAlignLeftBold }[i.a] || PiTextAlignCenterBold;
  const ink = (c) => { buzz('notch'); set((x) => ({ ...x, c, ...(clash(c, shade(x)) && { sh: against(c) }) })); }, fill = (sh) => { buzz('notch'); set((x) => ({ ...x, sh, ...(clash(x.c, sh) && { c: against(sh) }) })); };
  const row = (name, on, pick, none) => <div className="inks"><b>{name}</b><div className="palette" role="group" aria-label={`لون ${name}`}>{none && <button className={cx('none', !on && 'on')} aria-label="بدون ظل" aria-pressed={!on} {...keyed(() => pick(''))} />}{MORE.map((c) => <button key={c} aria-label={`${name} ${c}`} aria-pressed={on === c} className={cx(on === c && 'on')} style={{ background: c }} {...keyed(() => pick(c))} />)}</div></div>;
  return <div className={cx('textedit', bar && 'strip-on')} onPointerDown={(e) => { if (e.target === e.currentTarget || e.target.className === 'te-mid') { e.preventDefault(); end(); } }}>
    <div className="te-top"><span className="te-l"><IconBtn label={bg ? 'إلغاء الظل' : 'ظل ورا الكلام'} {...keyed(() => fill(bg ? '' : against(i.c)))}><i className={cx('shadeb', !bg && 'off')} style={bg ? { background: bg, color: i.c } : undefined}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 10.4v10M13.9 3.4c-2-.9-3.9.2-3.4 1.6.3.8 1.6 1 2.7.7M9.9 7.6l4.3-1.2" /></svg></i></IconBtn><IconBtn label="محاذاة النص" {...keyed(() => up({ a: i.a === 'start' ? 'end' : i.a === 'end' ? '' : 'start' }))}><A /></IconBtn></span><button className="te-ok" onClick={end}><PiCheckBold />تم</button></div>
    <div className="te-mid" style={bar ? { '--y': i.y } : undefined}><textarea ref={r} className={cx(bar ? 'strap' : bg && 'box')} dir="auto" aria-label="النص" value={i.v} rows={1} maxLength={220} onChange={(e) => up({ v: e.target.value })} style={{ ...look(i, lay.px * k), width: bar ? undefined : (bg ? Math.min(W * ROOM, lay.w * 1.03 + 8) : W * ROOM) * k }} /></div>
    <div className="te-keys" ref={rows}>{row('الخط', i.c, ink)}{row('الظل', bg, fill, true)}<div className="faces">{Object.entries(TYPE).map(([f, x]) => <button key={f} className={cx(i.f === f && 'on')} aria-pressed={i.f === f} style={{ fontFamily: face(x), fontWeight: x.w }} {...keyed(() => style(f))}>{x.l}</button>)}</div></div></div>;
}
