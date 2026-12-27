import { useEffect, useState } from 'react';
import { PiSmileyWinkBold } from 'react-icons/pi';
import { canvas, toBlob } from '../shared/picture.js';
import { Spin, oops } from '../shared/ui.jsx';
import { keep } from '../shared/util.js';
import { draw, fit } from './looks.jsx';
import { go } from './nav.jsx';
import { useMe } from './state.js';

// The person's own figure as something to send: six moods, and words with them. Drawn on the phone when they are looked for
export const SET = [[1], [2], [3], [4], [5], [6], [0, 'السلام عليكم'], [0, 'صباح الخير'], [1, 'هههههه'], [2, 'أبشر'], [3, 'أفا'], [4, 'خلاص!'], [5, 'من جدك؟'], [6, 'أحبك'], [0, 'وينك؟'], [1, 'الله يسعدك'], [2, 'تم'], [3, 'اشتقت لك']];
const kept = new Map(), W = 520, H = 540;
async function figure(v, [mood, words]) {
  const k = JSON.stringify([v, mood, words]); if (kept.has(k)) return kept.get(k); const full = canvas(1200, 1204); await draw(full, v, { mood, bare: true }); const a = canvas(W, H), x = a.getContext('2d'); x.imageSmoothingQuality = 'high'; const s = words ? 0.385 : 0.415, w = 1200 * s, h = 1204 * s; x.drawImage(full, (W - w) / 2, words ? 8 : 14, w, h);
  if (words) { let z = 92; const f = () => `700 ${z}px TypeHead, Plex, Letters, sans-serif`; await document.fonts?.load(`${z}px TypeHead`, words).catch(() => {}); /* that letter alone: asked for with its substitutes, one missing substitute would end the waiting */ x.font = f(); while (x.measureText(words).width > W - 60 && z > 40) { z -= 4; x.font = f(); } x.direction = 'rtl'; x.textAlign = 'center'; x.textBaseline = 'alphabetic'; x.lineJoin = 'round'; const y = H - 44; x.strokeStyle = '#2a0f3a'; x.lineWidth = z * 0.2; x.strokeText(words, W / 2, y); x.fillStyle = '#ffb13b'; x.fillText(words, W / 2, y); }
  // a white rim, so that it stands on any ground
  const o = canvas(W, H), y = o.getContext('2d'); for (let i = 0; i < 28; i++) { const q = (i / 28) * Math.PI * 2; y.drawImage(a, Math.cos(q) * 7, Math.sin(q) * 7); } y.globalCompositeOperation = 'source-in'; y.fillStyle = '#fff'; y.fillRect(0, 0, W, H); y.globalCompositeOperation = 'source-over'; y.drawImage(a, 0, 0);
  const blob = await toBlob(o, 'image/png'), r = { blob, url: URL.createObjectURL(blob), w: W, h: H, k: [mood, words] }; if (kept.size > 60) kept.clear(); kept.set(k, r); return r;
}
export function Figures({ onPick }) {
  const me = useMe(), v = fit(keep.get('looks', null)), [l, setL] = useState([]); useEffect(() => { if (!me.admin || !v) return undefined; let off = false; (async () => { for (const s of SET) { try { const f = await figure(v, s); if (off) return; setL((x) => [...x, f]); } catch { return; } await new Promise((r) => { setTimeout(r, 0); }); } })(); return () => { off = true; }; }, []);
  if (!me.admin) return null; if (!v) return <button className="figs none" onClick={() => go('looks')}><PiSmileyWinkBold />سوّ شخصيتك وأرسلها ملصقات</button>;
  return <div className="figs">{l.map((f) => <button key={f.url} aria-label={f.k[1] || 'ملصق شخصيتك'} onClick={() => (f.blob ? onPick(f) : oops({ message: 'جرّب مرة ثانية' }))}><img src={f.url} alt="" draggable="false" /></button>)}{l.length < SET.length && <span className="figs-w"><Spin /></span>}</div>;
}
