// Work on a video before it is sent, in the iPhone app: a shorter part of it, slower or faster, without its sound. The phone itself writes the new
// file (ios/App/Video.swift), so what was cut away is really gone; the page hands the video over in pieces and takes the new one back.
import { useEffect, useRef, useState } from 'react';
import { PiCheckBold } from 'react-icons/pi';
import { IconBtn } from '../shared/ui.jsx';
import { mmss, native } from '../shared/util.js';
import { send, videoInfo } from '../shared/picture.js';
import { bytes } from './lens.js';

export const canCut = !!native?.vid, MOST = 180, heavy = (b) => b.size > 40 * 1048576; // three minutes at the most go out; how heavy the file is does not matter, the phone writes it anew
const N = 768 * 1024, ask = async (a, o) => { const r = (await native.vid(a, o)) || {}; if (r.err) throw new Error('ما قدرنا نجهز الفيديو. جرّب مرة ثانية.'); return r; };
// an iPhone in Lockdown Mode has no FileReader, so the letters are made here
const b64 = async (b) => { const a = new Uint8Array(await b.arrayBuffer()); let s = ''; for (let i = 0; i < a.length; i += 32768) s += String.fromCharCode.apply(null, a.subarray(i, i + 32768)); return btoa(s); };
let has = null; // the video that the phone has got, or is getting
const EXT = [[/quicktime/, 'mov'], [/mpeg|mp3/, 'mp3'], [/wav/, 'wav'], [/^audio\/(mp4|x-m4a|aac)/, 'm4a']], give = async (blob, tune, said) => { const last = Math.max(0, Math.ceil(blob.size / N) - 1), ext = EXT.find(([r]) => r.test(blob.type))?.[1] || 'mp4'; for (let i = 0; i <= last; i++) await ask('put', { i, data: await b64(blob.slice(i * N, (i + 1) * N)), ext, last: i === last, tune }).then(() => said?.((i + 1) / (last + 1))); };
export function hand(blob, said) { // said: how much of it the phone has got, from 0 to 1
  if (has?.blob !== blob) { const h = { blob, part: 0 }; h.done = give(blob, false, (x) => { h.part = x; h.said?.(x); }).catch((e) => { if (has === h) has = null; throw e; }); has = h; } if (said) { has.said = said; said(has.part); } return has.done;
}
async function take(size) { const parts = []; for (let i = 0, got = 0; got < size; i++) { const b = bytes((await ask('part', { i })).data || ''); if (!b.length) throw new Error('ما قدرنا نجهز الفيديو. جرّب مرة ثانية.'); got += b.length; parts.push(b); } return parts; }
export const letGo = () => { if (has) { has = null; native.vid('drop'); } };
// tune: { blob, at }: a sound that is mixed into the video, under its own voice or in place of it
export async function cut(blob, { from, to, speed, mute, rate }, tune, said) { // rate: how many bytes a second it may have (the app from v 6 on)
  await hand(blob, said); if (tune) await give(tune.blob, true); const r = await ask('cut', { from, to, speed, mute, ...(rate && { rate }), ...(tune && { tune: tune.at }) });
  return { blob: new Blob(await take(r.size), { type: 'video/mp4' }), thumb: new Blob([bytes(r.thumb)], { type: 'image/jpeg' }), w: r.w, h: r.h, secs: r.secs };
}
// straight into the phone's own photos, as it is (the app from v 6 on); the app itself says when it is there
export const canKeep = canCut && native.v >= 6; export async function keep(blob) { await hand(blob); await ask('keep'); }
// a film for the phone's own photos with its colours and what was drawn on it: both become part of the pictures (the app from v 7 on)
export const canDye = canCut && native.v >= 7; export async function keepDyed(blob, secs, { dye, over }, said) { await hand(blob, said); await ask('cut', { from: 0, to: secs + 1, speed: 1, mute: false, rate: 1.6e6, ...(dye && { dye }), ...(over && { over: await b64(over) }) }); await ask('keep', { made: true }); }
export async function voiceOf(blob) { await hand(blob); const r = await ask('voice'); if (!r.size) throw new Error('هذا الفيديو بدون صوت'); return { blob: new Blob(await take(r.size), { type: 'audio/mp4' }), secs: r.secs }; }
// A video of the phone's photos. What the page cannot read the phone often can; a browser can only send it as it is
const whole = { from: 0, to: MOST, speed: 1, mute: false };
export async function readFilm(f) {
  if (f.size > (canCut ? 3072 : 135) * 1048576) throw new Error(canCut ? 'الفيديو ثقيل جدًا. قصّه من ألبوم الصور أول.' : 'الفيديو ثقيل على المتصفح. جرّبه من تطبيق الآيفون.');
  let i; try { i = await videoInfo(f, canCut ? 7000 : undefined); } catch (e) { if (!canCut) throw e; return cut(f, whole); } if (!canCut && i.secs > MOST + 1) throw new Error('الفيديو طويل (الحد 3 دقائق)'); return { blob: f, ...i };
}
export async function sendFilm(f, o) { let x = await readFilm(f); if (canCut && (heavy(x.blob) || x.secs > MOST + 1)) x = await cut(x.blob, whole); return send(x.blob, 'video', { ...x, ...o }); }
export const isCut = (h, secs) => h.from > 0.05 || h.to < secs - 0.05 || h.speed !== 1 || h.mute;

// the video as a strip of stills with a handle at each end; it runs from the left, as videos do everywhere. v: the video that shows it
export function Strip({ v, blob, secs, how, set, done }) {
  const [pics, setP] = useState([]), [at, setAt] = useState(0), box = useRef(), drag = useRef(null), LEAST = Math.min(0.7, secs);
  useEffect(() => { let on = true; hand(blob).then(() => ask('look', { n: 9 })).then((r) => on && setP(r.stills)).catch(() => {}); let id; const f = () => { if (v.current && !drag.current) setAt(v.current.currentTime); id = requestAnimationFrame(f); }; f(); return () => { on = false; cancelAnimationFrame(id); }; }, []);
  const time = (e) => { const r = box.current.getBoundingClientRect(); return Math.max(0, Math.min(secs, ((e.clientX - r.left) / r.width) * secs)); };
  const down = (e) => { const t = time(e), which = Math.abs(t - how.from) <= Math.abs(t - how.to) ? 'from' : 'to'; drag.current = { which }; e.currentTarget.setPointerCapture?.(e.pointerId); native?.tap?.('notch'); v.current?.pause(); move(e); };
  const move = (e) => { const d = drag.current; if (!d) return; const t = time(e), x = d.which === 'from' ? Math.min(t, how.to - LEAST) : Math.max(t, how.from + LEAST); set((h) => { const n = { ...h, [d.which]: Math.round(x * 100) / 100 }; if (n.to - n.from > MOST) n[d.which === 'from' ? 'to' : 'from'] = d.which === 'from' ? n.from + MOST : n.to - MOST; return n; }); if (v.current) v.current.currentTime = d.which === 'from' ? x : Math.max(how.from, x - 0.05); setAt(x); };
  const up = () => { if (!drag.current) return; drag.current = null; if (v.current) { v.current.currentTime = how.from; v.current.play().catch(() => {}); } }, pc = (x) => `${(x / secs) * 100}%`;
  return <div className="cutbar"><small>{mmss(Math.max(1, Math.round((how.to - how.from) / how.speed)))}</small><IconBtn label="تم" cls="cutok" onClick={done}><PiCheckBold /></IconBtn><div className="strip" dir="ltr" ref={box} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>{Array.from({ length: 9 }, (_, i) => <span key={i} style={pics[i] ? { backgroundImage: `url(data:image/jpeg;base64,${pics[i]})` } : undefined} />)}<i className="off" style={{ left: 0, width: pc(how.from) }} /><i className="off" style={{ right: 0, width: pc(secs - how.to) }} /><b className="keep" style={{ left: pc(how.from), right: pc(secs - how.to) }}><u /><u /></b><em style={{ left: pc(Math.max(how.from, Math.min(how.to, at))) }} /></div></div>;
}
