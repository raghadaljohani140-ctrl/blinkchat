// Explore, the way Snapchat does its Spotlight: one blink fills the screen, and pushing it up brings the next. What everybody watches, what is new and
// what chance picks come in turns (the server mixes them), and what somebody watches, likes or skips bends the next mix.
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { PiArrowClockwiseBold, PiDotsThreeBold, PiEyeFill, PiHeartFill, PiImageBrokenBold, PiMapPinFill, PiPlayFill, PiSpeakerHighFill, PiSpeakerSlashFill, PiWifiSlashBold } from 'react-icons/pi';
import { api, media, mediaOf, noLine } from '../shared/api.js';
import { justBegan } from '../shared/start.js';
import { createStore } from '../shared/store.js';
import { Avatar, Btn, Name, Spin, oops, sheetsOpen, toast, useHold, useSheetsOpen } from '../shared/ui.jsx';
import { buzz, ago, cx, n, native, uid } from '../shared/util.js';
import { app, bus, line, me } from './state.js';
import { awake } from './tune.js';
import { go } from './nav.jsx';
import { Shot, Under, Words, unpack, useGot, wide } from './bits.jsx';
import { NoAds, openCta, sawAd } from './adbits.jsx';
import { blinkMenu, likeStory } from './acts.jsx';
import { SoundTag, Spots, Tune, under } from './sounds.jsx';
import { HeartBtn, PassBtn, PlusBtn, SendBtn, TalkBtn, Why } from './touch.jsx';
import { openTalk } from './talk.jsx';
import { Won, WonTag } from './prize.jsx';

const loud = createStore({ on: !!native }); // one choice for all of them; a browser lets nothing sound before somebody asks for it
const tell = (id, patch) => bus.emit('blink', { id, ...patch }), NONE = [], LONG = 20 * 60e3; // so long without a touch: it stops, so that nothing is played, counted or paid for in an empty room

// ---- what comes, and in which order. The server mixes; every pull begins another mix with something other than what was just on the screen («gone»:
// what was on it, the latest first), and the next mix is asked for ahead, so it is there when the finger lets go. After the last one it goes on with
// a new mix.
const KEEP = 45e3, nap = (ms) => new Promise((ok) => setTimeout(ok, ms));
const warm = (s) => { const m = s?.media; if (!m) return Promise.resolve(); const all = [m.thumb && unpack(media(m.id, true)), m.kind !== 'video' && unpack(mediaOf(m)), s.user.avatar && unpack(media(s.user.avatar, true))]; return Promise.race([Promise.all(all), nap(900)]); };
export function useMix(tab) {
  const [s, set] = useState({ list: NONE, ads: NONE, gap: 6, head: 0, first: true, busy: false, end: false, round: 0, e: null }), st = useRef(s), w = useRef(null); st.current = s;
  const x = (w.current ||= { ver: 0, round: 0, gone: [], past: [], seed: 0, off: 0, more: false, busy: false, ahead: null }), friends = tab === 'friends';
  const ask = (off, gone, seed) => api(`/api/explore?tab=${tab}&off=${off}${seed ? `&seed=${seed}` : ''}${gone.length ? `&gone=${gone.join(',')}` : ''}`), mark = (l) => { x.round++; return l.map((r) => ({ ...r, key: `${x.round}.${r.id}` })); }, ready = (key) => x.ahead?.key === key && Date.now() - x.ahead.at < KEEP;
  const ahead = () => { const key = x.gone.join(); if (ready(key)) return; const p = ask(0, x.gone), my = (x.ahead = { key, p, at: Date.now() }); p.then((r) => warm(r.list[0])).catch(() => { if (x.ahead === my) x.ahead = null; }); };
  const begin = async () => { // another mix. The answer: did something else come?
    const v = ++x.ver, past = [...x.gone], a = ready(past.join()) ? x.ahead.p : null; x.ahead = null; x.busy = true; set((o) => ({ ...o, busy: true }));
    try {
      const r = await (a ? a.catch(() => ask(0, past)) : ask(0, past)); await warm(r.list[0]); if (v !== x.ver) return undefined; const same = r.list.length === 1 && st.current.list.length === 1 && r.list[0].id === st.current.list[0].id;
      Object.assign(x, { seed: r.seed, off: r.next, more: r.more, past }); const list = same ? st.current.list : mark(r.list); set((o) => ({ ...o, list, ads: r.ads || NONE, gap: r.gap || 6, head: list.length, end: !r.more && (friends || list.length < 2), first: false, busy: false, round: o.round + (same ? 0 : 1), e: null })); return list.length ? list[0].id !== past[0] : undefined;
    } catch (e) { if (v === x.ver) set((o) => ({ ...o, busy: false, first: false, e })); throw e; } finally { if (v === x.ver) x.busy = false; }
  };
  const grow = async () => { // what follows in this mix, or another mix after it
    const o = st.current; if (x.busy || o.first || o.end) return; x.busy = true; const v = x.ver;
    try {
      const past = x.more ? x.past : [...new Set(o.list.map((k) => k.id).reverse())].slice(0, 120), r = await (x.more ? ask(x.off, past, x.seed) : ask(0, past)); if (v !== x.ver) return;
      Object.assign(x, { seed: r.seed, off: r.next, more: r.more, past }); const list = mark(r.list); set((k) => ({ ...k, list: [...k.list, ...list], ads: r.ads?.length ? [...k.ads, ...r.ads] : k.ads, end: friends ? !r.more : !list.length }));
    } catch { /* the next step asks again */ } finally { if (v === x.ver) x.busy = false; }
  };
  useEffect(() => { Object.assign(x, { gone: [], ahead: null, more: false }); set((o) => ({ ...o, list: NONE, ads: NONE, first: true, end: false, e: null })); begin().catch(() => {}); }, [tab]);
  const shown = (id) => { if (x.gone[0] !== id) x.gone = [id, ...x.gone.filter((k) => k !== id)].slice(0, 100); };
  return { ...s, friends, begin, grow, ahead, shown, set: useCallback((f) => set((o) => ({ ...o, list: f(o.list) })), []) };
}

const PIC = 6; // seconds that a picture stays
const Blink = memo(function Blink({ s, k: mark, on, near, away, got, drop, over, onward }) { // over: something lies over the page, or there is nothing else: it plays again
  const video = s.kind === 'video', heard = video || !!s.sound, mine = s.user.id === me()?.id, snd = loud.use((x) => x.on), net = line.use((x) => x.on), [busy, setB] = useState(true), [lost, setLost] = useState(false), [turn, setTurn] = useState(0), [still, setStill] = useState(false), [t, setT] = useState(0), [hearts, setH] = useState([]), w = useRef({}), last = useRef(0), tick = useRef(0);
  useEffect(() => { // it counts as watched after a moment; how much of it was watched is told when the person goes on
    if (!on) return undefined; const x = (w.current = { best: 0, rounds: 0, was: 0 }), t0 = performance.now(), k = setTimeout(() => { s.seen = true; if (!mine) api(`/api/stories/${s.id}/view`, {}).catch(() => {}); }, 900);
    return () => { clearTimeout(k); clearTimeout(tick.current); setStill(false); const secs = (performance.now() - t0) / 1000; if (!mine && secs > 0.35) api(`/api/stories/${s.id}/watched`, { secs, part: video ? x.rounds + x.best : secs / 5 }).catch(() => {}); };
  }, [on]);
  const time = (v) => { const x = w.current; if (v < x.was - 0.5) x.rounds++; x.was = v; x.best = Math.max(x.best, v); setT(v); }, again = () => { setLost(false); setB(true); setTurn((x) => x + 1); }; useEffect(() => { if (net && lost) again(); }, [net]); // the connection is back
  const menu = () => blinkMenu(s, { mine, change: (p) => tell(s.id, p), drop: () => drop(s.id), less: true, hush: heard && snd ? () => loud.set({ on: false }) : undefined });
  const love = (e) => { const r = e.currentTarget.getBoundingClientRect(), h = { k: uid(), x: e.clientX - r.left, y: e.clientY - r.top }; setH((l) => [...l.slice(-4), h]); setTimeout(() => setH((l) => l.filter((y) => y.k !== h.k)), 900); if (s.liked) buzz(); else likeStory(s); };
  const tap = (e) => { if (justBegan()) return; if (e.timeStamp - last.current < 300) { last.current = 0; clearTimeout(tick.current); love(e); return; } last.current = e.timeStamp; clearTimeout(tick.current); tick.current = setTimeout(() => setStill((v) => !v), 300); }; // one tap stops it, two like it
  const hold = useHold(menu, tap), play = on && !still, next = (e) => onward(mark, e);
  useEffect(() => { if (!play || busy || over || (video && !lost)) return undefined; const k = setTimeout(next, lost ? 5000 : 1000 * Math.min(15, Math.max(PIC, s.sound?.secs || 0))); return () => clearTimeout(k); }, [play, busy, over, lost]); // a picture stays for a while, and what does not open holds nobody up
  return <div className="stage-w fb"><div className={cx('stage', s.prize && 'framed')}><Under m={s.media} fx={s.fx} /><Shot key={turn} m={s.media} fx={s.fx} overlay={s.overlay} sound={s.sound} cover={!wide(s.media)} play={play} near={near} away={away} loop={over} onEnd={next} muted={!snd} ok={() => setLost(true)} onReady={() => { setB(false); got(mark); }} onTime={time} />
    <div className="f-shade" />{s.prize && <Won p={s.prize} />}<div className="fz" {...hold} /><Spots s={s} cover={!wide(s.media)} />{busy && on && <span className="f-wait"><Spin big /></span>}{lost && <button className="f-lost" onClick={again}>{net ? <><PiImageBrokenBold /><b>لم تُفتح</b><small>اضغط للمحاولة من جديد</small></> : <PiWifiSlashBold aria-label="لا يوجد اتصال بالإنترنت" />}</button>}{still && <span className="f-still"><PiPlayFill /></span>}{hearts.map((h) => <PiHeartFill key={h.k} className="f-love" style={{ left: h.x, top: h.y }} />)}
    <div className="f-side"><span className="f-who"><Avatar u={s.user} s={44} now onClick={() => go('user', { name: s.user.username, from: s.id })} />{!s.near && !mine && <PlusBtn u={s.user} />}</span><HeartBtn s={s} />{s.talk && s.public && <TalkBtn s={s} onClick={() => openTalk(s, (p) => tell(s.id, p))} />}
      {s.public && <><PassBtn s={s} /><SendBtn x={s} url={`/s/${s.id}`} text={s.caption} /></>}<button aria-label="خيارات" onClick={menu}><PiDotsThreeBold /></button>{heard && <Tune s={s} on={play && !busy} loud={snd} setLoud={(v) => loud.set({ on: v })} />}</div>
    <div className="f-cap">{s.prize ? <WonTag p={s.prize} /> : <Why s={s} />}<button className="f-name" onClick={() => go('user', { name: s.user.username, from: s.id })}><b><Name u={s.user} /></b><small>{ago(s.at)}</small></button>{s.caption && <p><Words text={s.caption} /></p>}<SoundTag s={under(s)} />{s.place && <button className="place" onClick={() => go('place', { id: s.place.id })}><PiMapPinFill />{s.place.name}</button>}{mine && <small className="f-eyes"><PiEyeFill />{n(s.views)}</small>}</div>
    {video && <i className="f-bar"><u style={{ transform: `scaleX(${t})` }} /></i>}</div></div>;
});
const AdBlink = memo(function AdBlink({ a, k: mark, on, near, away, got, over, onward }) {
  const snd = loud.use((x) => x.on), video = a.media?.kind === 'video', [lost, setLost] = useState(false), next = (e) => onward(mark, e);
  useEffect(() => { if (!on) return undefined; const k = setTimeout(() => sawAd(a), 1000); return () => clearTimeout(k); }, [on]); useEffect(() => { if (!on || over || (video && !lost)) return undefined; const k = setTimeout(next, 1000 * PIC); return () => clearTimeout(k); }, [on, over, lost]);
  return <div className="stage-w fb"><div className="stage"><Under m={a.media} />{a.media && <Shot m={a.media} cover={!wide(a.media)} play={on} near={near} away={away} loop={over} onEnd={next} muted={!snd} ok={() => setLost(true)} onReady={() => got(mark)} />}<div className="f-shade" />
    <div className="f-side">{video && <button aria-label={snd ? 'كتم الصوت' : 'تشغيل الصوت'} onClick={() => loud.set({ on: !snd })}>{snd ? <PiSpeakerHighFill /> : <PiSpeakerSlashFill />}</button>}<SendBtn kind="ad" x={a} url={`/ad/${a.id}`} text={a.title} /></div>
    <div className="f-cap ad"><span className="f-why">{a.own ? 'إعلانك' : 'إعلان'}</span><button className="f-name" onClick={() => (a.place ? go('place', { id: a.place.id }) : go('user', { name: a.by.username }))}><b>{a.place?.name || a.by.name}</b></button><p>{a.title}{a.body && <small>{a.body}</small>}</p><Btn cls="gold wide" onClick={() => openCta(a)}>{a.cta || 'اعرف أكثر'}</Btn>{!a.own && <NoAds />}</div></div></div>;
});

// q: the mix as it grows; live: this page is what the person sees; again: hands out the way to bring another one (a pull, or a touch on the section below)
export function Feed({ q, live, empty, again }) {
  const box = useRef(), [at, setAt] = useState(0), [open, setOpen] = useState(!document.hidden), [round, setRound] = useState(q.round), [fall, setFall] = useState(null), now = useRef(null);
  // an ad after the third clip (the second, where there are only three), and then after as many as the panel says; never the last thing there is
  const rows = useMemo(() => { const r = [], first = Math.max(2, Math.min(3, q.head - 1)); let k = 0; q.list.forEach((s, i) => { r.push({ k: s.key, s }); const n = i + 1 - first, a = q.ads[k]; if (a && n >= 0 && n % q.gap === 0 && q.list[i + 1]) r.push({ k: `ad${q.round}.${k++}.${a.id}`, a }); }); return r; }, [q.list, q.ads, q.gap, q.head]), drop = useCallback((id) => q.set((l) => l.filter((x) => x.id !== id)), [q.set]);
  if (round !== q.round) { setRound(q.round); setAt(0); setFall(live && now.current && rows[0] && rows[0].s?.id !== now.current.s?.id ? now.current : null); } // another mix: its first one comes from above, and what was there goes down with it
  const got = useGot(), cur = rows[at]; useLayoutEffect(() => { const b = box.current; if (b && b.scrollTop > 0) b.scrollTop = 0; }, [q.round]); useEffect(() => { now.current = cur || null; if (live && open && cur?.s) q.shown(cur.s.id); });
  useEffect(() => { if (!fall) return undefined; const t = setTimeout(() => setFall(null), 420); return () => clearTimeout(t); }, [fall]);
  useEffect(() => { const v = () => setOpen(!document.hidden); document.addEventListener('visibilitychange', v); return () => document.removeEventListener('visibilitychange', v); }, []);
  const net = line.use((x) => x.on); useEffect(() => { if (net && rows.length && at >= rows.length - 5 && !q.end && !q.busy) q.grow(); }, [at, rows.length, q.busy, q.end, net]);
  const aloud = loud.use((x) => x.on), calling = app.use((x) => !!x.call); useEffect(() => (live && open && aloud && !calling && rows.length ? awake() : undefined), [live, open, aloud, calling, rows.length > 0]); // from one clip to the next without a pause for the loudspeaker
  useEffect(() => { if (!live || at || !rows.length) return undefined; const t = setTimeout(q.ahead, 1300); return () => clearTimeout(t); }, [live, at, q.round, rows.length > 0]); // at the top: the next mix gets ready
  const fresh = async () => { if (!line.get().on) return; try { if ((await q.begin()) === false && !q.friends) toast('لا يوجد غيرها حتى الآن. ما إن ينشر أحد حتى يظهر لك هنا.'); } catch (e) { if (!noLine(e)) oops(e); } }; again.current = fresh; // pulled down without a connection: what is there stays, and nobody is told what the phone shows them already
  // What is over goes on to the next one by itself. It waits while a finger is on the page or has just been, while something lies over it, and until there is a next one. After a
  // long while without a touch it stops, and goes on at the next one
  const hand = useRef(false), wait = useRef(0), touch = useRef(Date.now()), [rest, setRest] = useState(false), sheets = useSheetsOpen(), here = useRef({}); here.current = { at, rows, end: q.end }; useEffect(() => () => clearTimeout(wait.current), []);
  const onward = useCallback((k, film) => {
    clearTimeout(wait.current); const { at: i, rows: l, end } = here.current, b = box.current; if (!b || l[i]?.k !== k || (film && !film.ended)) return; // the person has gone on, or it plays again and will say so itself
    const top = b.getBoundingClientRect().top, x = b.querySelectorAll('.fslide:not(.fall)'), off = (e) => (e ? e.getBoundingClientRect().top - top : 0); // measured, not counted: on some screens a page is not a whole number of points high
    if (hand.current || Date.now() - touch.current < 1500 || sheetsOpen() || document.hidden || Math.abs(off(x[i])) > 2 || (i + 1 >= l.length && !end)) { wait.current = setTimeout(onward, 250, k, film); return; }
    if (Date.now() - touch.current > LONG) { touch.current = Date.now(); setRest(true); return; } b.scrollTo({ top: b.scrollTop + off(x[i + 1]), behavior: 'smooth' });
  }, []);
  const down = () => { touch.current = Date.now(); }, scroll = (e) => { const b = e.currentTarget, i = Math.max(0, Math.round(b.scrollTop / b.clientHeight)); if (i !== at) { setAt(i); setRest(false); } }, over = sheets || rows.length < 2 || !net; // without a connection the one that is there plays on: the next might not come
  if (q.first) return <div className="feed"><div className="fslide mid"><Spin big /></div></div>; if (!rows.length) return <div className="feed"><div className="fslide mid">{empty}</div></div>;
  return <div className="feed" ref={box} onScroll={scroll} onPointerDown={down} onTouchStart={() => { hand.current = true; }} onTouchEnd={() => { hand.current = false; }} onTouchCancel={() => { hand.current = false; }}>{(fall ? [fall, ...rows] : rows).map((r, j) => {
    const i = fall ? j - 1 : j, off = i < 0, kept = off || (i >= at - 1 && i <= at + 2), on = !off && live && open && !rest && i === at, near = i === at ? undefined : live && open && i > at && kept && got.has(rows[i - 1].k);
    return <section key={r.k} className={cx('fslide', off && 'fall', fall && i === 0 && 'come')} aria-hidden={i !== at || undefined} inert={i !== at}>{kept ? r.a ? <AdBlink a={r.a} k={r.k} on={on} near={near} away={i !== at} got={got.put} over={over} onward={onward} /> : <Blink s={r.s} k={r.k} on={on} near={near} away={i !== at} got={got.put} drop={drop} over={over} onward={onward} /> : Math.abs(i - at) < 9 && <Under m={(r.s || r.a).media} fx={r.s?.fx} />}{rest && i === at && <button className="f-rest" aria-label="تشغيل" onClick={() => { setRest(false); onward(r.k); }}><PiPlayFill /></button>}</section>; /* far away nothing is kept: an evening of blinks must not fill the phone's memory */
  })}
    <section className="fslide mid">{q.end ? <div className="f-end"><PiArrowClockwiseBold /><b>شاهدت كل شيء</b><small>اسحب للأسفل أو اضغط، ونخلط لك من جديد</small><Btn cls="gold" onClick={fresh}>من جديد</Btn></div> : <Spin big />}</section></div>;
}
