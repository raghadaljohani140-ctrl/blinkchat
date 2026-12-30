// The film of a gathering over the whole screen (cinema.js; where a device cannot draw that, the plain one of reel.js). It can be saved, sent on in our own page «إرسال إلى», or given to another app; not where nothing is to leave the gathering.
import { useEffect, useRef, useState } from 'react';
import { PiArrowClockwiseBold, PiDownloadSimpleBold, PiMusicNotesBold, PiPaperPlaneTiltBold, PiShareNetworkBold, PiXBold } from 'react-icons/pi';
import { api, put } from '../shared/api.js';
import { Btn, Empty, IconBtn, Seg, Spin, ask, oops, pick, recall, remember, toast, tryIt } from '../shared/ui.jsx';
import { buzz, cx } from '../shared/util.js';
import { app, audio, bus } from './state.js';
import { back } from './nav.jsx';
import { Sound } from './bits.jsx';
import { usePeek } from './peek.js';
import { canCut, canDye, canKeep, cut, keep, keepDyed } from './cut.jsx';
import { signed, signs, walks } from './mark.js';
import { lit } from './call.jsx';
import { Send } from './camera.jsx';
import { pickSound } from './sounds.jsx';
import { soundFile } from './tune.js';
import { download, hueOf } from './lamma.jsx';
import { cinema } from './cinema.js';
import { aloud, reel } from './reel.js';
import { Vlog } from './vlog.jsx';

const sign_ = async () => (walks ? { sign: await signs() } : { over: await signed(null, 9, 16) }); // it leaves the app: then with its sign (mark.js). In our own pages it has none
// what a film is written as: such as a picture of its size needs
const KINDS = ['video/mp4;codecs=avc1.640028,mp4a.40.2', 'video/mp4;codecs=avc1.4D4028,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
// how it is told, and what is heard under each of them
const WAYS = [{ v: 'vlog', label: 'فلوق' }, { v: 'cinema', label: 'سينما' }], heard = (l) => ({ vlog: l?.sound, cinema: l?.beat || l?.sound }); let loud = true, told = 'vlog'; const own = (s) => (s ? soundFile(s) : null), tuned = (s) => (s ? { ...s, url: own(s) } : null);
/** the vlog, which everybody directs for themselves (vlog.jsx), and beside it the cinema, which directs itself; the owner can have both of them direct themselves, as they did at first */
export function Film(o) { const own_ = app.use((s) => s.config?.flags.lamvlog), [way, set] = useState(told); return own_ && way === 'vlog' ? <Vlog {...o} onCinema={() => { told = 'cinema'; set('cinema'); }} /> : <Told {...o} onVlog={own_ ? () => { told = 'vlog'; set('vlog'); } : undefined} />; }
function Told({ id, active, onVlog }) {
  const [l, set] = useState(() => recall('lamma' + id) || null), [err, bad] = useState(null), board = useRef(), f = useRef(null), [t, setT] = useState(0), [on, setOn] = useState(false), [over, setOver] = useState(false), [wait, setWait] = useState(false), [snd, setS] = useState(loud), [way, setWay] = useState(told), [songs, setSongs] = useState(() => heard(l)), song = songs[way], [job, setJob] = useState(null), made = useRef({}), [send, setSend] = useState(null), [tries, setTries] = useState(0), plain = tries > 1; // twice as the chip draws it, then the plain one
  useEffect(() => { if (!l?.shots) api('/api/lamma/' + id).then((r) => { remember('lamma' + id, r.lamma); setSongs(heard(r.lamma)); set(r.lamma); }).catch(bad); }, []); const ready = !!l?.shots;
  useEffect(() => { if (!ready || !board.current) return undefined; const o = { name: l.name, at: l.day || l.opened, shots: l.shots, people: l.people.concat(l.gone || []).map((u) => ({ ...u, hue: hueOf(u.id) })), onTime: setT, onWait: setWait, onEnd: () => { setOn(false); setOver(true); } }; let r = null; if (plain) r = reel(board.current, { ...o, names: true, sound: own(song) }); else { try { r = cinema(board.current, { ...o, style: way, sound: tuned(song), audio, loud: aloud, feel: buzz, tape: l.shut || !(canKeep || window.BLINK_TAPE) ? null : KINDS /* where the file can go into the photos as it is: there it is worth writing it while it is watched */, onLost: () => setTries((n) => n + 1) }); } catch { /* it cannot be drawn here */ } if (!r) { setTries(2); return undefined; } }
    f.current = r; r.mute(!loud); r.play(); setOn(true); return () => { r.end(); f.current = null; }; }, [ready, tries]);
  useEffect(() => { bus.emit('sky'); }, [!!send]); useEffect(() => { lit(on); return () => { lit(false); }; }, [on]); /* nobody touches the phone while a film plays */ useEffect(() => { const h = () => { if (document.hidden && f.current && on) { if (job) f.current.quit(); else { f.current.pause(); setOn(false); } } }; document.addEventListener('visibilitychange', h); return () => document.removeEventListener('visibilitychange', h); }, [job, on]);
  useEffect(() => { if (!active && f.current && on && !job) { f.current.pause(); setOn(false); } }, [active]); usePeek(!!active && !!l?.shut, 'l' + id, (film) => api(`/api/lamma/${id}/shot`, { film: !!film }));
  const flip = () => { if (job) return; const r = f.current; if (on) { r.pause(); setOn(false); } else { setOver(false); r.play(); setOn(true); } };
  // It was written into a file while it was watched, or it plays once more for that; the file is kept as long as this page is open. The iPhone app puts it into the phone's photos as it is, and
  // writes it anew for what goes out: finely for another app, lighter for ourselves
  const work = async (fn) => { setOver(false); try { return await fn(); } catch (e) { if (!e.quit) oops(e); return null; } finally { setJob(null); setOn(false); setOver(true); } };
  const files = () => (made.current[way] ||= {}), raw = async () => { const m = files(); if (!m.raw) { setJob({ p: 0 }); setOn(true); m.raw = await f.current.take(KINDS); } setJob({ end: true }); return m.raw; };
  const make = async (fine) => {
    const m = files(), how = fine && canKeep ? 'fine' : 'light'; if (m[how]) return m[how];
    return work(async () => { let r = await raw(); if (canCut) try { const x = await cut(r.blob, { from: 0, to: 180, speed: 1, mute: false, rate: how === 'fine' ? 1.25e6 : undefined, ...(how === 'fine' && canDye && (await sign_())) }); r = { ...r, blob: x.blob, secs: x.secs, w: x.w, h: x.h }; } catch (e) { if (!/mp4/.test(r.blob.type)) throw e; /* then as it was taken */ } return (m[how] = r); });
  };
  const ext = (r) => (/mp4/.test(r.blob.type) ? 'mp4' : 'webm'), save = async () => { if (canKeep) { await work(async () => { const r = await raw(); if (canDye) await keepDyed(r.blob, 180, await sign_()); else await keep(r.blob); }); return; } const r = await make(); if (!r) return; const u = URL.createObjectURL(r.blob); download(u, `blinkchat-lamma-${l.id}.${ext(r)}`); setTimeout(() => URL.revokeObjectURL(u), 20e3); };
  /* another app gets it by the phone's own sheet, which opens only shortly after a touch: if the file took longer than that, one touches it once more */
  const pass = async () => { const r = await make(true); if (!r) return; const file = new File([r.blob], `lamma.${ext(r)}`, { type: r.blob.type }); if (!navigator.canShare?.({ files: [file] })) { save(); return; } navigator.share({ files: [file] }).catch((e) => { if (e.name === 'NotAllowedError') toast('الفيلم جاهز، اضغط «مشاركة»'); }); };
  const post = async () => { if (!(await ask('هل يوافق الجميع على النشر؟', '', { ok: 'نعم' }))) return; const r = await make(); if (r) setSend({ ...r, hush: false, fx: '', sound: song ? { ...song, at: 0, in: 1 } : undefined }); };
  const sing = (s) => { setSongs({ vlog: s, cinema: s }); setT(0); made.current = {}; f.current?.tune(plain ? own(s) : tuned(s)); remember('lamma' + id, { ...l, sound: s || undefined, beat: undefined }); if (l.mine) tryIt(() => put('/api/lamma/' + id, { sound: s?.id || null })); };
  const turn = (w) => { if (w === way || job) return; if (w === 'vlog' && onVlog) { onVlog(); return; } told = w; setWay(w); setT(0); setOver(false); f.current.restyle(w, tuned(songs[w])); f.current.play(); setOn(true); };
  const tune = async () => { f.current.pause(); setOn(false); const k = await pick([{ label: 'اختر صوتًا', value: 'new' }, song && { label: 'دون موسيقى', value: 'none' }], song?.title || 'صوت الفيلم'); if (k === 'none') sing(null); else if (k === 'new') { const s = await pickSound(); if (s) sing(s); } if (!f.current) return; setOver(false); f.current.play(); setOn(true); };
  if (err) return <div className="stage-w"><Empty title={err.message}><Btn cls="small" onClick={back}>رجوع</Btn></Empty></div>; if (!l) return <div className="stage-w"><Spin big /></div>;
  return <><div className="stage-w fb filmw" inert={!!send}><div className="stage"><canvas key={tries} ref={board} className={cx('filmc', plain && 'whole')} onClick={flip} />{wait && <span className="f-wait"><Spin big /></span>}{!on && !job && <button className={cx('filmp', over && 're')} aria-label={over ? 'إعادة' : 'تشغيل'} onClick={flip}>{over ? <PiArrowClockwiseBold /> : <Play />}</button>}{job && <div className="filmj"><svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="44" /><circle className="p" cx="50" cy="50" r="44" pathLength="1" style={{ strokeDashoffset: job.end ? 0 : 1 - t }} /></svg><b>{job.end ? 'لحظة' : <bdi dir="ltr">{Math.round(t * 100)}%</bdi>}</b></div>}
    <div className="s-top"><div className="bars"><i><u style={{ transform: `scaleX(${t})` }} /></i></div><div className="s-head"><span className="s-who"><span><b>{l.name}</b></span></span><div className="s-act"><Sound on={snd} set={(v) => { loud = v; setS(v); f.current.mute(!v); }} />{!job && <IconBtn label="تغيير الصوت" onClick={tune}><PiMusicNotesBold /></IconBtn>}<IconBtn label="إغلاق" onClick={() => (job ? f.current.quit() : back())}><PiXBold /></IconBtn></div></div>{!plain && !job && <div className="filmways"><Seg cls="quiet" value={way} onChange={turn} items={WAYS} /></div>}</div></div>
    {!l.shut && <div className={cx('s-foot lamsf', job && 'off')}><Btn icon={<PiDownloadSimpleBold />} disabled={!!job} onClick={() => { save(); }}>حفظ</Btn><Btn icon={<PiPaperPlaneTiltBold />} disabled={!!job} onClick={() => { post(); }}>نشر</Btn><Btn icon={<PiShareNetworkBold />} disabled={!!job} onClick={() => { pass(); }}>مشاركة</Btn></div>}</div>{send && <div className="camlayer filmsend"><Send r={send} onBack={() => setSend(null)} done={() => {}} /></div>}</>;
}
const Play = () => <svg viewBox="0 0 24 24" width="1em" height="1em" aria-hidden="true"><path d="M7 4.500v15l13-7.500z" fill="currentColor" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" /></svg>;

