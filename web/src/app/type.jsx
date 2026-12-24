// Writing on a picture, the way Snapchat does it: a touch anywhere on it opens the keyboard, the words lie on a strip across the picture, and a row
// above the keyboard changes how they look. What is seen while writing is drawn the same way, at full size, into the picture (paint).
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { PiTextAlignCenterBold, PiTextAlignLeftBold, PiTextAlignRightBold } from 'react-icons/pi';
import { IconBtn, keyed } from '../shared/ui.jsx';
import { buzz, cx, keep } from '../shared/util.js';
import { canvas } from '../shared/picture.js';
import { H, W } from './lens.js';

// px: how tall the letters are on a picture 1080 wide; lh: from line to line
export const TYPE = {
  bar: { l: 'كلاسيك', f: 'Helvetica', w: 400, px: 50, lh: 1.68 }, big: { l: 'عريض', f: 'Plex', w: 700, px: 90, lh: 1.34 }, head: { l: 'عنوان', f: 'TypeHead', w: 400, px: 112, lh: 1.22 }, ruqaa: { l: 'رقعة', f: 'TypeRuqaa', w: 700, px: 106, lh: 1.5 },
  hand: { l: 'خط يد', f: 'TypeHand', w: 600, px: 86, lh: 1.5 }, neon: { l: 'نيون', f: 'TypeNeon', w: 500, px: 78, lh: 1.62 }, kufi: { l: 'كوفي', f: 'TypeKufi', w: 700, px: 104, lh: 1.5 }, fun: { l: 'مرح', f: 'TypeFun', w: 700, px: 86, lh: 1.42 }, naskh: { l: 'نسخ', f: 'TypeNaskh', w: 700, px: 92, lh: 1.6 }, deco: { l: 'مزخرف', f: 'TypeDeco', w: 400, px: 108, lh: 1.34 },
};
export const COLORS = ['#ffffff', '#120a0c', '#2a0f3a', '#ff6a13', '#e0364c', '#ffc233', '#2f9e62', '#2f7de0', '#8a4fd0', '#ff9ec2'];
const BLACK = COLORS[1];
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
// A font keeps its own room above and below the letters, so the words would hang low or high in their shadow. This is how far a line has to move down (in em) for its ink to
// lie in the middle; base: the same, counted from the middle to the line that the letters stand on, for the canvas
const leans = new Map(), lean = (i) => { const t = of(i), d = dirOf(i.v), key = t.f + t.w + d; let v = leans.get(key); if (v) return v; const f = font(t, 100); wide_('', f); const m = mc.measureText(d === 'rtl' ? 'السلام عليكم' : 'Hello day'), ink = (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 200; v = { base: ink, down: ink - (m.fontBoundingBoxAscent - m.fontBoundingBoxDescent) / 200 }; if (document.fonts?.check(f, 'س')) leans.set(key, v); return v; };
function wrap(s, f, room) { const out = []; for (const p of s.split('\n')) { let l = ''; for (const w of p.split(' ')) { const x = l ? l + ' ' + w : w; if (l && wide_(x, f) > room) { out.push(l); l = w; } else l = x; } out.push(l); } return out; }
// where the lines break and how tall the letters are: many words are written smaller, so that they fit above the keyboard. w, h: the box they fill at scale 1
const ROOM = 0.86, STRAP = 0.93;
export function layout(i) {
  const t = of(i), bar = strip(i); if (bar) { const px = t.px * i.s, L = wrap(i.v, font(t, px), W * STRAP); return { t, bar, L, px, lh: px * t.lh, w: W, h: L.length * px * t.lh + 14 }; }
  let px, L; for (const k of [1, 0.86, 0.74, 0.62]) { px = t.px * k; L = wrap(i.v, font(t, px), W * ROOM); if (L.length * px * t.lh < H * 0.37) break; } return { t, L, px, lh: px * t.lh, w: Math.max(...L.map((l) => wide_(l, font(t, px)))) + 64, h: L.length * px * t.lh + 20 };
}
const side = (a) => (a === 'start' ? 1 : a === 'end' ? -1 : 0); // Arabic begins on the right
export function paint(ctx, i) { // in the middle of its own place, already turned and scaled
  const { t, bar, L, px, lh, w, h } = layout(i), glow = i.f === 'neon' && !back(i); ctx.font = font(t, px); ctx.fontKerning = 'normal'; ctx.direction = dirOf(i.v); ctx.textBaseline = 'alphabetic'; const d = side(i.a), x = (d * (bar ? W * STRAP : w - 64)) / 2; ctx.textAlign = d > 0 ? 'right' : d < 0 ? 'left' : 'center';
  if (bar) { ctx.fillStyle = back(i); ctx.fillRect(-W / 2, -h / 2, W, h); } else if (back(i)) { ctx.fillStyle = back(i); ctx.beginPath(); ctx.roundRect(-w / 2, -h / 2, w, h, 30); ctx.fill(); } else if (!glow && i.sh === undefined) { ctx.shadowColor = 'rgba(0,0,0,.5)'; ctx.shadowBlur = 14; ctx.shadowOffsetY = 3; }
  const line = () => L.forEach((l, k) => ctx.fillText(l, x, (k - (L.length - 1) / 2) * lh + lean(i).base * px)); ctx.fillStyle = i.c;
  if (glow) { ctx.shadowColor = i.c; for (const b of [70, 34, 14]) { ctx.shadowBlur = b; line(); } ctx.shadowBlur = 6; ctx.shadowColor = '#fff'; ctx.fillStyle = mixed(i.c); } line();
}
const mixed = (c) => { const n = parseInt(c.slice(1), 16); return `rgb(${[n >> 16, (n >> 8) & 255, n & 255].map((x) => Math.round(255 - (255 - x) * 0.16)).join()})`; };
const look = (i, px) => { const t = of(i), bg = back(i), neon = i.f === 'neon' && !bg; return { fontFamily: face(t), fontWeight: t.w, fontSize: px, lineHeight: t.lh, color: neon ? mixed(i.c) : i.c, background: bg || undefined, textShadow: neon ? `0 0 ${px * 0.06}px #fff, 0 0 ${px * 0.18}px ${i.c}, 0 0 ${px * 0.42}px ${i.c}, 0 0 ${px * 0.8}px ${i.c}` : bg || i.sh === '' ? 'none' : undefined, textAlign: { start: 'right', end: 'left' }[i.a] || 'center' }; };
export const Written = ({ i }) => { const { L, px, bar } = layout(i); return <span className={cx('txt', bar ? 'strap' : back(i) && 'box')} dir={dirOf(i.v)} style={look(i, px)}>{L.map((l, q) => <span key={q} style={{ position: 'relative', top: lean(i).down * px }}>{l || '\u00a0'}</span>)}</span>; };

// start: { v, f, c, sh?, a, y, id? }; k: how large the picture is on this screen (1 = full size); done: gets the same back.
// As in Snapchat there is one row over the keyboard and nothing else on the picture: a wheel of colours, then every kind of letters shown by three of its own, the chosen one in the middle.
// The wheel puts the colours in the place of the letters. The button above turns the shadow on and off
export function Writer({ start, k, done }) {
  const [i, set] = useState(start), [dye, setDye] = useState(false), [aim, setAim] = useState('ink'), r = useRef(), row = useRef(), up = (p) => set((x) => ({ ...x, ...p })), bar = strip(i), bg = shade(i), lay = layout(i), off = lean(i).down * lay.px * k;
  const middle = (behavior) => { const b = row.current, e = b?.querySelector('.on'); if (!e || dye) return; const p = b.getBoundingClientRect(), q = e.getBoundingClientRect(); b.scrollBy({ left: q.left + q.width / 2 - p.left - p.width / 2, behavior }); };
  useEffect(() => { const e = r.current; e.focus(); e.setSelectionRange(i.v.length, i.v.length); ready(Object.keys(TYPE).map((f) => ({ f }))).then(() => { set((x) => ({ ...x })); requestAnimationFrame(() => middle('instant')); }); }, []); useEffect(() => { middle('instant'); }, [dye]); useEffect(() => { middle('smooth'); }, [i.f]);
  useLayoutEffect(() => { const e = r.current; e.style.height = '0'; e.style.height = `${e.scrollHeight}px`; });
  const end = () => done(i), style = (f) => { buzz('notch'); up({ f }); if (f !== 'bar') keep.set('type', f); }, A = { start: PiTextAlignRightBold, end: PiTextAlignLeftBold }[i.a] || PiTextAlignCenterBold;
  const ink = (c) => { buzz('notch'); set((x) => ({ ...x, c, ...(clash(c, shade(x)) && { sh: against(c) }) })); }, fill = (sh) => { buzz('notch'); set((x) => ({ ...x, sh, ...(clash(x.c, sh) && { c: against(sh) }) })); };
  const sh = aim === 'sh' && !!bg, now = sh ? bg : i.c, shadow = () => { fill(bg ? '' : against(i.c)); setAim(bg ? 'ink' : 'sh'); }; // the colours are for the letters; with a shadow, two words say which of the two they are for
  return <div className={cx('textedit', bar && 'strip-on')} onPointerDown={(e) => { if (e.target === e.currentTarget || e.target.className === 'te-mid') { e.preventDefault(); end(); } }}>
    <div className="te-top"><span className="te-l"><button type="button" className={cx('te-sh', !i.v && 'told')} aria-label={bg ? 'إلغاء الظل' : 'ظل ورا الكلام'} aria-pressed={!!bg} {...keyed(shadow)}><i style={bg ? { background: bg, color: i.c, borderColor: bg } : undefined}>Aa</i><b aria-hidden="true">{bg ? 'إلغاء الظل' : 'إضافة ظل'}</b></button><IconBtn label="محاذاة النص" {...keyed(() => up({ a: i.a === 'start' ? 'end' : i.a === 'end' ? '' : 'start' }))}><A /></IconBtn></span><button className="te-ok" onClick={end}>تم</button></div>
    <div className="te-mid"><div className={cx('te-box', bar && 'strap')} style={{ background: back(i) || undefined, ...(bar ? { '--y': i.y } : bg ? { padding: `${10 * k}px ${32 * k}px`, borderRadius: 30 * k } : undefined) }}><textarea ref={r} dir="auto" aria-label="النص" value={i.v} rows={1} maxLength={220} enterKeyHint="done" onChange={(e) => up({ v: e.target.value })} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); end(); } }} style={{ ...look(i, lay.px * k), background: undefined, top: off, width: bar ? '100%' : (bg ? Math.min(W * ROOM, (lay.w - 64) * 1.03 + 12) : W * ROOM) * k }} /></div></div>
    <div className="te-keys"><button type="button" className={cx('wheel', dye && 'on')} aria-label="الألوان" aria-expanded={dye} {...keyed(() => { buzz('notch'); setDye(!dye); })}><i /></button>{dye
      ? <div className="dyes">{!!bg && <div className="aims" role="tablist" aria-label="تلوين">{[['ink', 'الخط'], ['sh', 'الظل']].map(([a, l]) => <button key={a} type="button" role="tab" aria-selected={sh === (a === 'sh')} className={cx(sh === (a === 'sh') && 'on')} {...keyed(() => { buzz('notch'); setAim(a); })}>{l}</button>)}</div>}<div className="palette" role="group" aria-label={sh ? 'لون الظل' : 'لون الخط'}>{COLORS.map((c) => <button key={c} type="button" aria-label={c} aria-pressed={now === c} className={cx(now === c && 'on')} style={{ background: c }} {...keyed(() => (sh ? fill : ink)(c))} />)}</div></div>
      : <div className="faces" ref={row}>{Object.entries(TYPE).map(([f, x]) => <button key={f} type="button" className={cx(i.f === f && 'on')} aria-label={x.l} aria-pressed={i.f === f} style={{ fontFamily: face(x), fontWeight: x.w, fontSize: f === 'bar' ? 17 : (x.px * 19) / 100 }} {...keyed(() => style(f))}>أ ب ج</button>)}</div>}</div></div>;
}
