// Sounds, the way Snapchat has them: a note on the camera and on what was just taken opens the list; what is chosen lies under the photo or the
// video, and everybody who likes it under somebody's blink can take it from there.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { PiBookmarkSimpleBold, PiBookmarkSimpleFill, PiCheckBold, PiFolderOpenBold, PiMagnifyingGlassBold, PiMicrophoneBold, PiMusicNotesFill, PiPauseFill, PiPlayFill, PiSpeakerHighBold, PiSpeakerSlashBold, PiSpeakerSlashFill, PiStopFill, PiTrashBold, PiSwapBold, PiArrowClockwiseBold, PiMusicNotesSimpleBold, PiGlobeBold, PiLockBold, PiEyeBold, PiEyeSlashBold } from 'react-icons/pi';
import { api } from '../shared/api.js';
import { Avatar, Btn, Chips, Empty, IconBtn, Spin, oops, sheet, toast, tryIt, useInfinite } from '../shared/ui.jsx';
import { buzz, cx, mmss, n } from '../shared/util.js';
import { choose } from '../shared/picture.js';
import { RecTime, startRec } from './rec.jsx';
import { fromPhone, hear, keepSound, silence, waveFor } from './tune.js';
import { go } from './nav.jsx';
import { me } from './state.js';
import { freeSound } from './acts.jsx';
import { appCam } from './lens.js';

export const KINDS = { quran: 'قرآن', dua: 'أدعية', song: 'أغاني', fun: 'مضحك', hype: 'حماس', chill: 'رايق', happy: 'فرح', arabic: 'عربي', soft: 'هادي', cinema: 'سينمائي', beat: 'إيقاع', nature: 'طبيعة', fx: 'مؤثرات' };
const HUES = { quran: ['#1f8a5b', '#0b3d2b'], dua: ['#2a8fa0', '#123a55'], song: ['#ff5f8f', '#7a1d5c'], fun: ['#ffb300', '#e8590c'], chill: ['#6a5acd', '#2b1b5a'], happy: ['#ffb02e', '#e0533c'], hype: ['#ff2e63', '#2a0a3a'], arabic: ['#e08a2e', '#5b2a6e'], beat: ['#e07a2f', '#5a1a0a'], soft: ['#6fa8dc', '#27406b'], cinema: ['#5a6272', '#12151c'], nature: ['#48b07a', '#12503f'], fx: ['#28c3d4', '#175a8c'] };
// a sound's colour and what a touch does to it. No drawings: he wants none here
export function Cover({ s, size = 48, on, children }) { const [a, b] = HUES[s.cat] || ['#ff6a13', '#2a0f3a']; return <span className={cx('snd-cov', on && 'on')} style={{ width: size, height: size, background: `linear-gradient(145deg, ${a}, ${b})`, fontSize: size * 0.46 }}>{children || <PiPlayFill />}</span>; }
export const Bars = () => <span className="eq" aria-hidden="true"><i /><i /><i /><i /></span>;
// under a blink: what is heard, and the way to it
export function SoundTag({ s }) { if (!s) return null; const on = s.open || s.own === me()?.id, T = on ? 'button' : 'span'; return <T className="sndtag" aria-label={on ? `الصوت: ${s.title}` : undefined} onClick={on ? () => go('sound', { id: s.id }) : undefined}><PiMusicNotesFill /><span className="mq"><span>{s.title}{s.by ? ` · ${s.by}` : ''}</span></span></T>; }

// The name of the sound on the picture itself, where whoever took it has put it. A touch opens the sound. spots: { sound: [x, y, size, turn] }, or 0 there: it is heard and its
// name is not shown. Without either (older than this) the name stands under the blink, as it did. cover: the picture fills its frame; still: nothing to be touched here
export const spotAt = ([x, y, s, r]) => ({ '--x': x, '--y': y, '--s': s, '--r': `${r}rad` });
export function Spots({ s, cover = true, still }) {
  const q = s.sound && s.spots?.sound; if (!q) return null; const x = s.sound, on = !still && (x.open || x.own === me()?.id), T = on ? 'button' : 'span';
  return <div className={cx('sndnames', !cover && 'whole')}><T className="sndname" style={spotAt(q)} aria-label={on ? `الصوت: ${x.title}` : undefined} onClick={on ? (e) => { e.stopPropagation(); go('sound', { id: x.id }); } : undefined}><PiMusicNotesFill /><span>{x.title}</span></T></div>;
}
export const under = (s) => (s.spots && 'sound' in s.spots ? null : s.sound); // whose name still stands under the blink

// the last of the buttons beside a blink: what is heard, its cover and bars that move while it sounds. It opens the sound; while all is silent it brings the voice back
export function Tune({ s, on, loud, setLoud }) {
  const x = s.sound, own = !x || x.own === s.user.id, page = x && (x.open || x.own === me()?.id), tap = () => { if (!loud) setLoud(true); else if (page) go('sound', { id: x.id }); else setLoud(false); };
  return <button className={cx('tune', on && loud && 'on')} aria-label={!loud ? 'تشغيل الصوت' : page ? `الصوت: ${x.title}` : 'كتم الصوت'} onClick={tap}>{own ? <Avatar u={s.user} s={36} /> : <Cover s={x} size={36}>{' '}</Cover>}{loud ? <Bars /> : <PiSpeakerSlashFill />}</button>;
}

export const pickSound = () => sheet((close) => <Sounds close={close} />, { tall: true, cls: 'sndsheet' }).finally(silence);
function Sounds({ close }) {
  const [t, setT] = useState(''), [w, setW] = useState(''), [f, setF] = useState('hot'), [on, setOn] = useState(0), [rec, setRec] = useState(false), [busy, setB] = useState(0), tab = ['hot', 'new', 'saved', 'mine'].includes(f); useEffect(() => { const x = setTimeout(() => setW(t.trim()), 260); return () => clearTimeout(x); }, [t]);
  const q = useInfinite((off) => api(`/api/sounds?tab=${tab ? f : 'hot'}&cat=${tab ? '' : f}&q=${encodeURIComponent(w)}&off=${off}`), `sounds|${f}|${w}`), stop = () => { silence(); setOn(0); };
  const flip = (s) => { buzz(); if (on === s.id) stop(); else { setOn(s.id); hear({ ...s, at: 0 }); } }, use = (s) => { buzz('firm'); close({ ...s, at: 0 }); }, save = (s) => tryIt(async () => { const r = await api(`/api/sounds/${s.id}/save`, {}); q.set((l) => l.map((x) => (x.id === s.id ? { ...x, saved: r.saved } : x))); }, s.saved ? 'انشال من المحفوظة' : 'انحفظ');
  const [only, setOnly] = useState(null); useEffect(() => { let off = false; api('/api/sounds').then((r) => { if (!off && r.kinds) setOnly(r.kinds); }).catch(() => {}); return () => { off = true; }; }, []); // the kinds there is anything of
  const phone = async () => { stop(); const [x] = await choose('audio/*,video/*,.mp3,.m4a,.wav,.aac'); if (!x) return; setB(0.05); try { use(await keepSound(await fromPhone(x), (p) => setB(0.1 + p * 0.85))); } catch (e) { oops(e); } finally { setB(0); } };
  if (rec) return <Record back={() => setRec(false)} use={use} />;
  return <><div className="snd-h"><h3>الأصوات</h3><div className="findw"><PiMagnifyingGlassBold /><input className="in find" type="search" value={t} onChange={(e) => { setT(e.target.value); if (!tab) setF('hot'); /* a search goes through all of them */ }} placeholder="بحث" aria-label="ابحث عن صوت" enterKeyHint="search" /></div><div className="two"><Btn cls="soft" icon={<PiMicrophoneBold />} onClick={() => { stop(); setRec(true); }}>سجّل صوتك</Btn><Btn cls="soft" icon={<PiFolderOpenBold />} busy={busy > 0} onClick={phone}>من جوالك</Btn></div>
    <div className="snd-k" role="tablist" aria-label="أنواع الأصوات">{Object.entries(KINDS).filter(([k]) => k !== 'beat' && (!only || only.includes(k))).map(([k, l]) => <button key={k} role="tab" aria-selected={f === k} className={cx(f === k && 'on')} onClick={() => { stop(); setF(f === k ? 'hot' : k); }}>{l}</button>)}</div>
    <Chips value={tab ? f : ''} onChange={(v) => { stop(); setF(v); }} items={[['hot', 'الترند'], ['saved', 'المحفوظة'], ['mine', 'أصواتي'], ['new', 'الجديد']].map(([v, label]) => ({ v, label }))} /></div>
    <div className="snd-l">{q.first ? <div className="center"><Spin big /></div> : q.list.length ? q.list.map((s) => <div key={s.id} className={cx('snd', on === s.id && 'on')}><button className="snd-m" aria-label={`${on === s.id ? 'إيقاف' : 'تشغيل'} ${s.title}`} onClick={() => flip(s)}><Cover s={s} on={on === s.id}>{on === s.id ? <Bars /> : null}</Cover><span className="snd-t"><b>{s.title}</b><small><span className="snd-by" dir="auto">{s.work && !s.work.startsWith(s.title) && !['fx', 'nature'].includes(s.cat) ? `${s.work} · ${s.by}` : s.by}</span><i>{mmss(s.secs)}</i>{s.mine ? <i>{s.open ? 'عام' : 'خاص'}{s.uses > 0 && ` · استخدموه ${s.uses >= 1000 ? n(s.uses) : s.uses}`}</i> : s.uses >= 1000 && <i>{n(s.uses)}</i>}</small></span></button>{on === s.id ? <Btn cls="gold small" onClick={() => use(s)}>استخدم</Btn> : s.mine ? <IconBtn label={s.open ? 'خلّه خاص' : 'خلّه عام'} onClick={async () => { const r = await freeSound(s, !s.open); if (r) q.set((l) => l.map((x) => (x.id === s.id ? { ...x, open: r.sound.open } : x))); }}>{s.open ? <PiGlobeBold /> : <PiLockBold />}</IconBtn> : <IconBtn label={s.saved ? 'إلغاء الحفظ' : 'حفظ الصوت'} onClick={() => save(s)}>{s.saved ? <PiBookmarkSimpleFill className="goldc" /> : <PiBookmarkSimpleBold />}</IconBtn>}</div>)
      : <Empty icon={<PiMusicNotesSimpleBold />} title={w ? 'ما لقينا هذا الصوت' : f === 'saved' ? 'ما حفظت أصوات للحين' : f === 'mine' ? 'ما عندك أصوات للحين' : 'ما فيه أصوات هنا'} text={f === 'mine' && !w ? 'سجّل صوتك أو احفظ صوت مقطعك، ويبقى هنا.' : f === 'saved' && !w ? 'اضغط علامة الحفظ جنب أي صوت.' : undefined} act={w ? undefined : f === 'mine' ? () => { stop(); setRec(true); } : f === 'saved' ? () => setF('hot') : undefined} doit={f === 'mine' ? 'سجّل صوتك' : 'شوف الترند'} />}{q.end}</div></>;
}
function Record({ back, use }) { // the voice, straight into a sound
  const [r, setR] = useState(null), [got, setG] = useState(null), [play, setP] = useState(false), a = useRef(null), live = useRef(null), MAX = 60; live.current = r;
  useEffect(() => () => { a.current?.pause(); live.current?.stop(); }, []); useEffect(() => { if (!r) return undefined; const t = setInterval(() => { if (Date.now() - r.t0 >= MAX * 1000) end(); }, 200); return () => clearInterval(t); }, [r]);
  const start = async () => { a.current?.pause(); setP(false); setG(null); appCam?.('close'); try { setR(await startRec(() => {}, MAX)); buzz('firm'); } catch { toast('اسمح للتطبيق باستخدام المايك', 'bad'); } }, end = async () => { const x = live.current; if (!x) return; live.current = null; setR(null); buzz('firm'); const o = await x.stop(); if (o.secs < 0.6) { toast('التسجيل قصير', 'bad'); return; } a.current = new Audio(URL.createObjectURL(o.blob)); a.current.onended = () => setP(false); setG({ ...o, wave: o.wave.map((v) => Math.round(v * 99)) }); };
  const flip = () => { if (play) { a.current.pause(); setP(false); } else { a.current.currentTime = 0; a.current.play().catch(() => {}); setP(true); } };
  return <div className="snd-rec"><h3>سجّل صوتك</h3><div className="snd-wave">{r ? <RecTime r={r} /> : got ? <button className="rect" onClick={flip}>{play ? <PiPauseFill /> : <PiPlayFill />}<b>{mmss(got.secs)}</b><span className="wavef">{got.wave.slice(0, 34).map((v, i) => <i key={i} className="on" style={{ height: `${14 + v * 0.86}%` }} />)}</span></button> : <p>كلام، ضحكة، أو أي صوت. لين دقيقة.</p>}</div>
    <button className={cx('recbtn', r && 'on')} aria-label={r ? 'إيقاف التسجيل' : 'ابدأ التسجيل'} onClick={r ? end : start}>{r ? <PiStopFill /> : got ? <PiArrowClockwiseBold /> : <PiMicrophoneBold />}</button><small>{r ? 'اضغط للإيقاف' : got ? 'سجّل من جديد' : 'اضغط وابدأ'}</small>
    <div className="two"><Btn disabled={!got} icon={<PiCheckBold />} onClick={async () => { a.current?.pause(); setP(false); const s = await tryIt(() => keepSound({ ...got, title: '' })); if (s) use(s); }}>استخدم التسجيل</Btn><Btn cls="soft" onClick={() => { a.current?.pause(); back(); }}>رجوع</Btn></div></div>;
}

// Which part of it is heard: the wave is pushed along under a frame that is as long as the picture. h: the player, len: how long the picture is
export function SoundBar({ s, len, h, film, hush, setHush, shown, setShown, onAt, change, drop }) {
  const box = useRef(), run = useRef(), tm = useRef(0), touched = useRef(false), [at, setAt] = useState(s.at || 0), [wide, setWide] = useState(0), [drew, setDrew] = useState(null), span = Math.min(len, s.secs), frame = wide * 0.62, left = wide * 0.19, px = frame / Math.max(0.5, len), all = s.secs * px, most = Math.max(0, s.secs - len);
  useLayoutEffect(() => { setWide(box.current.clientWidth); }, []); useLayoutEffect(() => { if (wide) box.current.scrollLeft = (s.at || 0) * px; }, [wide, s.id]);
  useEffect(() => { let on = true; setDrew(null); if (!s.wave?.length) waveFor(s).then((x) => on && setDrew(x)).catch(() => {}); return () => { on = false; }; }, [s.id]);
  useEffect(() => { let id; const f = () => { const p = h.current, x = p ? (p.t - (s.at || 0)) / Math.max(0.5, len) : 0; if (run.current) run.current.style.transform = `scaleX(${Math.max(0, Math.min(1, x))})`; id = requestAnimationFrame(f); }; f(); return () => cancelAnimationFrame(id); }, [s.at, len]);
  const scroll = (e) => { const x = Math.min(most, Math.max(0, e.currentTarget.scrollLeft / px)); setAt(x); clearTimeout(tm.current); if (!touched.current) return; tm.current = setTimeout(() => { touched.current = false; buzz('notch'); onAt(Math.round(x * 100) / 100); }, 170); }, w = s.wave?.length ? s.wave : drew || Array(60).fill(40), k = Math.max(8, Math.min(420, Math.round(all / 5)));
  return <div className="cutbar sndbar"><div className="sndbar-t"><Cover s={s} size={40}><Bars /></Cover><span className="snd-t"><b>{s.title}</b><small>{most > 0 ? <span dir="ltr">{mmss(at)} – {mmss(at + span)}</span> : s.by}</small></span>{film && <IconBtn label={hush ? 'تشغيل صوت الفيديو' : 'كتم صوت الفيديو'} cls={cx(hush && 'on')} onClick={() => setHush(!hush)}>{hush ? <PiSpeakerSlashBold /> : <PiSpeakerHighBold />}</IconBtn>}<IconBtn label={shown ? 'إخفاء اسم الصوت' : 'إظهار اسم الصوت'} cls={cx(!shown && 'on')} onClick={() => setShown(!shown)}>{shown ? <PiEyeBold /> : <PiEyeSlashBold />}</IconBtn><IconBtn label="تغيير الصوت" onClick={change}><PiSwapBold /></IconBtn><IconBtn label="حذف الصوت" onClick={drop}><PiTrashBold /></IconBtn></div>
    <div className="sndwave"><div className={cx('sndscroll', most <= 0 && 'fixed')} dir="ltr" ref={box} onPointerDown={() => { touched.current = true; }} onWheel={() => { touched.current = true; }} onScroll={scroll}><div className="sndall" style={{ width: left + Math.max(all, frame) + (wide - left - frame), paddingLeft: left }}><span style={{ width: all }}>{Array.from({ length: k }, (_, i) => <i key={i} style={{ height: `${10 + w[Math.min(w.length - 1, Math.floor((i / k) * w.length))] * (0.62 + ((i * 7919) % 97) / 260) * 0.9}%` }} />)}</span></div></div><b className="sndframe" style={{ left, width: frame }}><u ref={run} /></b></div>{most > 0 && <small>اسحب الموجة واختر المقطع</small>}</div>;
}
