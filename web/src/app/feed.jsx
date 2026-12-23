// Explore, the way Snapchat does its Spotlight: one blink fills the screen, and pushing it up brings the next. What everybody watches, what is new and
// what chance picks come in turns (the server mixes them), and what somebody watches, likes or skips bends the next mix.
import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { PiArrowClockwiseBold, PiChatCircleFill, PiCheckBold, PiDotsThreeBold, PiEyeFill, PiFireFill, PiHeartFill, PiMapPinFill, PiPlayFill, PiPlusBold, PiRepeatBold, PiShareFatFill, PiSparkleFill, PiSpeakerHighFill, PiSpeakerSlashFill } from 'react-icons/pi';
import { api, media } from '../shared/api.js';
import { createStore } from '../shared/store.js';
import { Avatar, Btn, Name, Spin, sheet, tryIt, useHold } from '../shared/ui.jsx';
import { buzz, ago, cx, n, native, uid } from '../shared/util.js';
import { bus, me } from './state.js';
import { go } from './nav.jsx';
import { Shot, fxCss, wide } from './bits.jsx';
import { openShare } from './share.jsx';
import { openCta, sawAd } from './adbits.jsx';
import { blinkMenu, likeStory, repost } from './acts.jsx';
import { SoundTag } from './sounds.jsx';
import { Talk } from './story.jsx';

const loud = createStore({ on: !!native }); // one choice for all of them; a browser lets nothing sound before somebody asks for it
const tell = (id, patch) => bus.emit('blink', { id, ...patch }), NONE = [];
// the words of a blink: a #word opens everything that carries it
export const Words = ({ text }) => String(text || '').split(/(#[\p{L}\p{N}_]{2,30})/u).map((x, i) => (i % 2 ? <button key={i} type="button" className="tagw" onClick={(e) => { e.stopPropagation(); go('tag', { word: x.slice(1) }); }}>{x}</button> : x));
const Under = ({ m, fx }) => m?.thumb && <img className="under-pic" src={media(m.id, true)} alt="" draggable="false" style={{ filter: fxCss(fx) }} />; // the small picture is there at once, the real one comes over it

const Blink = memo(function Blink({ s, on, drop }) {
  const video = s.kind === 'video', heard = video || !!s.sound, mine = s.user.id === me()?.id, snd = loud.use((x) => x.on), [busy, setB] = useState(true), [still, setStill] = useState(false), [t, setT] = useState(0), [hearts, setH] = useState([]), w = useRef({}), last = useRef(0), tick = useRef(0);
  useEffect(() => { // it counts as watched after a moment; how much of it was watched is told when the person goes on
    if (!on) return undefined; const x = (w.current = { best: 0, rounds: 0, was: 0 }), t0 = performance.now(), k = setTimeout(() => { s.seen = true; if (!mine) api(`/api/stories/${s.id}/view`, {}).catch(() => {}); }, 900);
    return () => { clearTimeout(k); clearTimeout(tick.current); setStill(false); const secs = (performance.now() - t0) / 1000; if (!mine && secs > 0.35) api(`/api/stories/${s.id}/watched`, { secs, part: video ? x.rounds + x.best : secs / 5 }).catch(() => {}); };
  }, [on]);
  const time = (v) => { const x = w.current; if (v < x.was - 0.5) x.rounds++; x.was = v; x.best = Math.max(x.best, v); setT(v); };
  const talk = () => sheet(() => <Talk s={s} change={(p) => tell(s.id, p)} />, { tall: true }), menu = () => blinkMenu(s, { mine, change: (p) => tell(s.id, p), drop: () => drop(s.id), less: true });
  const love = (e) => { const r = e.currentTarget.getBoundingClientRect(), h = { k: uid(), x: e.clientX - r.left, y: e.clientY - r.top }; setH((l) => [...l.slice(-4), h]); setTimeout(() => setH((l) => l.filter((y) => y.k !== h.k)), 900); buzz(); if (!s.liked) likeStory(s); };
<<<<<<< HEAD
  const tap = (e) => { if (e.timeStamp - last.current < 300) { last.current = 0; clearTimeout(tick.current); love(e); return; } last.current = e.timeStamp; clearTimeout(tick.current); if (video) tick.current = setTimeout(() => setStill((v) => !v), 300); }; // one tap stops it, two like it
=======
  const tap = (e) => { if (e.timeStamp - last.current < 300) { last.current = 0; clearTimeout(tick.current); love(e); return; } last.current = e.timeStamp; clearTimeout(tick.current); if (heard) tick.current = setTimeout(() => setStill((v) => !v), 300); }; // one tap stops it, two like it
>>>>>>> 30b01c30d404495ce8306efd769f1b8983fe005e
  const hold = useHold(menu, tap), follow = () => tryIt(async () => { await api(`/api/follow/${s.user.id}`, {}); bus.emit('near', s.user.id); }, `تتابع ${s.user.name} الحين`);
  return <div className="stage-w fb"><div className="stage"><Under m={s.media} fx={s.fx} /><Shot m={s.media} fx={s.fx} overlay={s.overlay} sound={s.sound} cover={!wide(s.media)} play={on && !still} loop muted={!snd} onReady={() => setB(false)} onTime={time} />
    <div className="f-shade" /><div className="fz" {...hold} />{busy && on && <span className="f-wait"><Spin big /></span>}{still && <span className="f-still"><PiPlayFill /></span>}{hearts.map((h) => <PiHeartFill key={h.k} className="f-love" style={{ left: h.x, top: h.y }} />)}
    <div className="f-side"><span className="f-who"><Avatar u={s.user} s={46} ring="gold" onClick={() => go('user', { name: s.user.username })} />{!s.near && !mine && <button className="f-add" aria-label={`متابعة ${s.user.name}`} onClick={follow}><PiPlusBold /></button>}</span>
      <button aria-label="إعجاب" onClick={() => likeStory(s)}><PiHeartFill className={cx(s.liked && 'red pop')} /><small>{n(s.likes)}</small></button>{s.talk && s.public && <button aria-label="التعليقات" onClick={talk}><PiChatCircleFill /><small>{n(s.comments)}</small></button>}
      {s.public && <button aria-label="إعادة نشر" aria-pressed={!!s.passed} className={cx(s.passed && 'on')} onClick={() => repost(s)}>{s.passed ? <span className="twice"><PiRepeatBold /><PiCheckBold /></span> : <PiRepeatBold />}<small>{n(s.reposts)}</small></button>}{s.public && <button aria-label="إرسال" onClick={() => openShare({ kind: 'story', ref: s.id, url: `/s/${s.id}`, text: s.caption })}><PiShareFatFill /><small>{n(s.shares)}</small></button>}
      {heard && <button aria-label={snd ? 'كتم الصوت' : 'تشغيل الصوت'} onClick={() => loud.set({ on: !snd })}>{snd ? <PiSpeakerHighFill /> : <PiSpeakerSlashFill />}</button>}<button aria-label="خيارات" onClick={menu}><PiDotsThreeBold /></button></div>
    <div className="f-cap">{s.by ? <span className="f-why"><PiRepeatBold />{s.by.id === s.user.id ? 'أعاد نشرها' : `أعاد نشرها ${s.by.name}`}</span> : s.why === 'hot' ? <span className="f-why hot"><PiFireFill />ترند</span> : s.why === 'new' ? <span className="f-why"><PiSparkleFill />جديد</span> : null}
      <button className="f-name" onClick={() => go('user', { name: s.user.username })}><b><Name u={s.user} /></b><small>{ago(s.at)}</small></button>{s.caption && <p><Words text={s.caption} /></p>}<SoundTag s={s.sound} />{s.place && <button className="place" onClick={() => go('place', { id: s.place.id })}><PiMapPinFill />{s.place.name}</button>}{mine && <small className="f-eyes"><PiEyeFill />{n(s.views)}</small>}</div>
    {video && <i className="f-bar"><u style={{ transform: `scaleX(${t})` }} /></i>}</div></div>;
});
const AdBlink = memo(function AdBlink({ a, on }) {
  const snd = loud.use((x) => x.on), video = a.media?.kind === 'video'; useEffect(() => { if (!on) return undefined; const k = setTimeout(() => sawAd(a), 1000); return () => clearTimeout(k); }, [on]);
  return <div className="stage-w fb"><div className="stage"><Under m={a.media} />{a.media && <Shot m={a.media} cover={!wide(a.media)} play={on} loop muted={!snd} />}<div className="f-shade" />
    <div className="f-side">{video && <button aria-label={snd ? 'كتم الصوت' : 'تشغيل الصوت'} onClick={() => loud.set({ on: !snd })}>{snd ? <PiSpeakerHighFill /> : <PiSpeakerSlashFill />}</button>}<button aria-label="إرسال" onClick={() => openShare({ kind: 'ad', ref: a.id, url: `/ad/${a.id}`, text: a.title })}><PiShareFatFill /><small>{n(a.shares)}</small></button></div>
    <div className="f-cap ad"><span className="f-why">إعلان</span><button className="f-name" onClick={() => (a.place ? go('place', { id: a.place.id }) : go('user', { name: a.by.username }))}><b>{a.place?.name || a.by.name}</b></button><p>{a.title}{a.body && <small>{a.body}</small>}</p><Btn cls="gold wide" onClick={() => openCta(a)}>{a.cta || 'اعرف أكثر'}</Btn></div></div></div>;
});

// q: the list as it grows; live: this page is what the person sees
export function Feed({ q, live, empty }) {
  const box = useRef(), [at, setAt] = useState(0), [open, setOpen] = useState(!document.hidden), ads = q.extra?.ads || NONE;
  const rows = useMemo(() => { const r = q.list.map((s) => ({ k: s.id, s })); ads.forEach((a, i) => { const p = 3 + i * 8; if (r.length > p) r.splice(p, 0, { k: 'ad' + a.id, a }); }); return r; }, [q.list, ads]), drop = useRef((id) => q.set((l) => l.filter((x) => x.id !== id)));
  useLayoutEffect(() => { if (box.current) box.current.scrollTop = 0; setAt(0); }, [q.extra]); // another mix begins at its beginning
  useEffect(() => { const v = () => setOpen(!document.hidden); document.addEventListener('visibilitychange', v); return () => document.removeEventListener('visibilitychange', v); }, []);
  useEffect(() => { if (rows.length && at >= rows.length - 5 && q.more && !q.busy) q.grow(); }, [at, rows.length, q.busy]);
  const scroll = (e) => { const b = e.currentTarget, i = Math.max(0, Math.round(b.scrollTop / b.clientHeight)); if (i !== at) setAt(i); };
  if (q.first) return <div className="feed"><div className="fslide mid"><Spin big /></div></div>; if (!rows.length) return <div className="feed"><div className="fslide mid">{empty}</div></div>;
  return <div className="feed" ref={box} onScroll={scroll}>{rows.map((r, i) => { const near = Math.abs(i - at) < 2, on = live && open && i === at; return <section key={r.k} className="fslide" aria-hidden={i !== at || undefined} inert={i !== at}>{near ? r.a ? <AdBlink a={r.a} on={on} /> : <Blink s={r.s} on={on} drop={drop.current} /> : <Under m={(r.s || r.a).media} fx={r.s?.fx} />}</section>; })}
    <section className="fslide mid">{q.more ? <Spin big /> : <div className="f-end"><PiArrowClockwiseBold /><b>شفت كل شي</b><small>كل مرة نخلط لك من جديد</small><Btn cls="gold" onClick={() => q.reload()}>من جديد</Btn></div>}</section></div>;
}
