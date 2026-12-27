import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { WAY } from '../shared/lang.js';
import { flushSync } from 'react-dom';
import { PiDotsThreeBold, PiHeartFill, PiShareFatFill, PiEyeBold, PiMapPinFill, PiXBold, PiLinkSimpleBold, PiCaretUpBold } from 'react-icons/pi';
import { api, media } from '../shared/api.js';
import { Arrow, Avatar, Btn, Empty, IconBtn, Name, Spin, oops, recall, sheet, tryIt, useEsc } from '../shared/ui.jsx';
import { ago, cx, dateTime, n, plural } from '../shared/util.js';
import { app, bus, me } from './state.js';
import { usePeek } from './peek.js';
import { back, go, leave, nav } from './nav.jsx';
import { EASE } from './move.js';
import { Shot, Sound, Under, Words, unpack, useGot, wide } from './bits.jsx';
import { Checked, Refusal, blinkMenu, went } from './acts.jsx';
import { HeartBtn, PassBtn, SendBtn, TalkBtn, Why } from './touch.jsx';
import { openTalk } from './talk.jsx';
import { Won, WonTag } from './prize.jsx';
import { SoundTag, Spots, under } from './sounds.jsx';
import { awake, touched } from './tune.js';
import { openShare } from './share.jsx';
import { reportSheet } from './report.jsx';
import { NoAds, openCta, sawAd } from './adbits.jsx';

let soundOn = true, turn = 0;
const start = (g) => (g.ad ? 0 : Math.max(0, g.stories.findIndex((s) => !s.seen))); // where a person's stories begin: at the first new one
export function StoryView({ list, id, comments, active }) {
  const [groups, setG] = useState(list || null), [at, set] = useState(() => ({ g: 0, i: list?.[0] ? start(list[0]) : 0 })), [err, bad] = useState(null), [held, hold] = useState(false), deck = useRef();
  useEffect(() => { if (!list && id) api('/api/stories/' + id).then((r) => setG([{ user: r.story.user, stories: [r.story] }])).catch(bad); }, []);
  // an ad between two people, once three clips have gone by (two, where there are few), and then after as many as the panel says. Opening them again goes on with the next ad in line
  const [paid] = useState(() => { const r = comments ? null : recall('stories'); if (!r?.ads?.length) return null; const k = turn++ % r.ads.length; return { gap: r.gap || 6, ads: [...r.ads.slice(k), ...r.ads.slice(0, k)] }; }), all = useMemo(() => {
    if (!groups || !paid) return groups; const x = []; let n = 0, k = 0, due = Math.max(2, Math.min(3, groups.slice(0, -1).reduce((t, g) => t + g.stories.length, 0)));
    groups.forEach((g, i) => { x.push(g); n += g.stories.length; if (n >= due && paid.ads[k] && groups[i + 1]) { x.push({ ad: paid.ads[k++] }); n = 0; due = paid.gap; } }); return x;
  }, [groups]);
  const step = (d) => { const g = all[at.g], len = g.ad ? 1 : g.stories.length; if (d > 0) { if (at.i + 1 < len) set({ g: at.g, i: at.i + 1 }); else if (all[at.g + 1]) set({ g: at.g + 1, i: start(all[at.g + 1]) }); else back(); return; } if (at.i > 0) set({ g: at.g, i: at.i - 1 }); else if (at.g > 0) { const pv = all[at.g - 1]; set({ g: at.g - 1, i: pv.ad ? 0 : pv.stories.length - 1 }); } else set((p) => ({ ...p, r: (p.r || 0) + 1 })); };
  const got = useGot(), cur = all?.[at.g], seen = !cur ? 0 : cur.ad ? 'ad' + cur.ad.id : cur.stories[Math.min(at.i, cur.stories.length - 1)]?.id;
  useEffect(() => { if (!cur) return; const n = all[at.g + 1]; for (const s of [...(cur.stories || []).slice(at.i + 1, at.i + 7), ...(cur.stories || []).slice(Math.max(0, at.i - 3), at.i), n?.stories?.[start(n)]]) if (s?.media.thumb) unpack(media(s.media.id, true)); }, [seen]); // whoever taps quickly sees pictures at once, and the video as soon as it is there
  const sounds = !!cur && !cur.ad && ((x) => x && (x.kind === 'video' || !!x.sound))(cur.stories[Math.min(at.i, cur.stories.length - 1)]), loud = useRef(null), calling = app.use((x) => !!x.call); useEffect(() => { if (sounds && soundOn && active && !calling) loud.current ||= awake(); if (!active || calling) { loud.current?.(); loud.current = null; } }, [seen, active, calling]); useEffect(() => () => loud.current?.(), []);
  useEffect(() => () => bus.emit('seen'), []); useEsc(back); useEffect(() => bus.on('blink', (r) => change(r)), []);
  // what a clip is given stays the same from one touch to the next: then only the two that change places are drawn again, not all that lie ready
  const change = useCallback((x) => setG((L) => L && L.map((y) => (y.ad || !y.stories.some((z) => z.id === x.id) ? y : { ...y, stories: y.stories.map((z) => (z.id === x.id ? { ...z, ...x } : z)) }))), []), up = useRef(null), now = useRef({}), next_ = useCallback(() => now.current.step(1), []), drop = useCallback((s) => now.current.drop(s), []), h = useFinger({ deck, hold, step, has: (d) => !!all?.[at.g + d], up: () => up.current?.(), turn: (d) => set({ g: at.g + d, i: start(all[at.g + d]) }) });
  if (err) return <div className="stage-w"><Empty title={err.message}><Btn cls="small" onClick={back}>رجوع</Btn></Empty></div>; if (!all) return <div className="stage-w"><Spin big /></div>;
  now.current = { step, drop: (s) => { const g = all.find((y) => y.stories?.some((z) => z.id === s.id)); setG((L) => L.map((y) => ({ ...y, stories: y.stories?.filter((z) => z.id !== s.id) })).filter((y) => y.ad || y.stories.length)); if (all.length === 1 && g.stories.length === 1) back(); else set((p) => ({ g: Math.min(p.g, all.length - (g.stories.length === 1 ? 2 : 1)), i: 0 })); } };
  const show = (k) => {
    const g = all[k], live = k === at.g, next = k > at.g && got.has(seen); if (g.ad) return <AdSlide a={g.ad} active={active && live} near={live ? undefined : next} got={got.put} held={live && held} h={h} onNext={next_} />; const i = live ? Math.min(at.i, g.stories.length - 1) : start(g), from = live ? Math.max(0, i - 2) : i;
    return g.stories.slice(from, live ? i + 3 : i + 1).map((s, j) => { const d = from + j - i; // of whom is being watched, the next two wait under the one that is seen, and the last two stay for who goes back
    const on = live && !d; return <div key={`${s.id}.${on ? at.r || 0 : 0}`} className={cx('turn', d && 'wait')} inert={!!d}><Slide s={s} group={g} i={i + d} active={active && on} live={on} near={on ? undefined : live ? got.has(g.stories[i + d - Math.sign(d)].id) : next} got={got.put} held={on && held} h={h} up={on ? up : null} onNext={next_} change={change} drop={drop} talkNow={on && comments && k === 0 && i === 0} /></div>; });
  };
  return <div className="deck" ref={deck}>{[at.g - 1, at.g, at.g + 1].filter((k) => all[k]).map((k) => <div key={k} className={cx('slot', k < at.g ? 'prev' : k > at.g && 'next')} inert={k !== at.g}>{show(k)}</div>)}</div>;
}
// The finger on a story: a tap goes on (the left side, as Arabic runs) or back, holding stops it, sideways or up brings the next one under the
// finger, and down pulls it off the page it was opened from.
export function useFinger({ deck, hold, step, has, up, turn }) {
  const p = useRef(null), busy = useRef(false), root = document.documentElement, put = (t, ms = 0) => { const e = deck.current; if (!e) return; e.style.transition = ms ? `transform ${ms}ms ${EASE}, border-radius ${ms}ms` : 'none'; e.style.transform = t; }, sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
  const rest = async () => { put('none', 220); await sleep(230); if (p.current) return; put(''); root.classList.remove('peel'); nav.get().peel && nav.set({ peel: false }); };
  const swing = async (d, way) => { busy.current = true; put(way === 'x' ? `translate3d(${-WAY * d * 100}%,0,0)` : 'translate3d(0,-100%,0)', 240); await sleep(250); flushSync(() => turn(d)); put(''); busy.current = false; };
  const end = (e) => {
    const q = p.current; if (!q || e.pointerId !== q.id) return; p.current = null; clearTimeout(q.held); hold(false); const dx = e.clientX - q.x, dy = e.clientY - q.y, W = deck.current?.clientWidth || 1, [a, b] = [q.log[0], q.log.at(-1)], dt = b && b[0] - a[0], vx = dt > 0 ? (b[1] - a[1]) / dt : 0, vy = dt > 0 ? (b[2] - a[2]) / dt : 0;
    if (e.type === 'pointercancel') { if (q.way) rest(); return; }
    if (!q.way) { if (Date.now() - q.t < 280) { touched(); const r = e.currentTarget.getBoundingClientRect(); step((WAY > 0 ? r.right - e.clientX : e.clientX - r.left) < r.width * 0.62 ? 1 : -1); } return; }
    if (q.way === 'x') { const d = dx * WAY < 0 ? 1 : -1; if (Math.abs(dx) > W * 0.3 || (Math.abs(vx) > 0.35 && vx * dx > 0)) { if (has(d)) { swing(d, 'x'); return; } if (d > 0) { back(); return; } } rest(); return; }
    if (q.way === 'up') { if (dy < -90 || vy < -0.35) { if (has(1)) { swing(1, 'y'); return; } up(); } rest(); return; }
    if (dy > 110 || vy > 0.5) { put('translate3d(0,100%,0) scale(.8)', 220); busy.current = true; sleep(210).then(leave); } else rest();
  };
  const f = useRef(null); f.current = {
    onPointerDown: (e) => { if (p.current || busy.current) return; p.current = { id: e.pointerId, x: e.clientX, y: e.clientY, t: Date.now(), log: [], held: setTimeout(() => hold(true), 130) }; e.currentTarget.setPointerCapture?.(e.pointerId); }, // a touch that only goes on stops nothing first
    onPointerMove: (e) => {
      const q = p.current; if (!q || e.pointerId !== q.id) return; const dx = e.clientX - q.x, dy = e.clientY - q.y; q.log.push([e.timeStamp, e.clientX, e.clientY]); if (q.log.length > 5) q.log.shift();
      if (!q.way) { if (Math.hypot(dx, dy) < 10) return; q.way = Math.abs(dx) > Math.abs(dy) ? 'x' : dy < 0 ? 'up' : 'down'; clearTimeout(q.held); hold(true); deck.current.dataset.way = q.way; if (q.way === 'down') { root.classList.add('peel'); nav.set({ peel: true }); } }
      if (q.way === 'x') put(`translate3d(${has(dx * WAY < 0 ? 1 : -1) ? dx : dx * 0.3}px,0,0)`); else if (q.way === 'up') put(`translate3d(0,${dy < 0 ? (has(1) ? dy : dy * 0.3) : 0}px,0)`); else { const d = Math.max(0, dy); put(`translate3d(${dx * 0.6}px,${d}px,0) scale(${1 - Math.min(0.3, d / 1400)})`); }
    },
    onPointerUp: end,
  }; const [same] = useState(() => { const g = (k) => (e) => f.current[k](e); return { onPointerDown: g('onPointerDown'), onPointerMove: g('onPointerMove'), onPointerUp: g('onPointerUp'), onPointerCancel: g('onPointerUp'), onContextMenu: (e) => e.preventDefault() }; }); return same;
}
function useClock(secs, run, onEnd, here = true) { const [t, set] = useState(0), v = useRef(0), end = useRef(onEnd); end.current = onEnd; useEffect(() => { if (!here) { v.current = 0; set(0); } }, [here]); /* whoever comes back begins at the beginning */ useEffect(() => { if (!run || !secs) return undefined; let last = performance.now(), id; const f = (x) => { v.current += (x - last) / 1000 / secs; last = x; set(Math.min(1, v.current)); if (v.current >= 1) end.current(); else id = requestAnimationFrame(f); }; id = requestAnimationFrame(f); return () => cancelAnimationFrame(id); }, [run, secs]); return [t, set]; }
const Bars = ({ total, i, t }) => <div className="bars">{Array.from({ length: total }, (_, k) => <i key={k}><u style={{ transform: `scaleX(${k < i ? 1 : k === i ? t : 0})` }} /></i>)}</div>;

const Slide = memo(function Slide({ s, group, i, active, live, near, got, held, h, up, onNext, change, drop, talkNow }) {
  const mine = s.user.id === me()?.id, [busy, setB] = useState(true), [open, setO] = useState(false), [txt, setT] = useState(''), [snd, setS] = useState(soundOn), [focus, setF] = useState(false), video = s.kind === 'video', run = active && !held && !busy && !open && !focus;
  usePeek(active && live && !mine && !s.public, 'b' + s.id, () => api(`/api/stories/${s.id}/shot`, {})); const [t, setTime] = useClock(video ? 0 : s.secs, run, onNext, live);
  useEffect(() => { if (!live) return; if (mine) api(`/api/stories/${s.id}`).then((r) => change(r.story)).catch(() => {}); else api(`/api/stories/${s.id}/view`, {}).catch(() => {}); s.seen = true; }, [live]); // of my own: how many have seen it by now
  useEffect(() => { if (!live || mine || !s.public || !app.get().config?.earn) return undefined; const t0 = performance.now(); return () => { const secs = (performance.now() - t0) / 1000; if (secs > 1) api(`/api/stories/${s.id}/watched`, { secs, part: Math.min(1, secs / (s.secs || 6)), page: true }).catch(() => {}); }; }, [live]); // a star for whoever made it (earn.jsx), if it was long enough
  const while_ = async (fn) => { setO(true); try { return await fn(); } finally { setO(false); } }, talk = () => while_(() => openTalk(s, (p) => change({ id: s.id, ...p }))), viewers = () => while_(() => sheet(() => <Viewers s={s} />, { tall: true })); useEffect(() => { if (talkNow) talk(); }, []); if (up) up.current = mine ? viewers : null;
  const reply = async (e) => { e?.preventDefault(); const body = txt.trim(); if (!body) return; setT(''); document.activeElement?.blur(); await tryIt(() => api(`/api/stories/${s.id}/reply`, { body }), 'أُرسل ردك'); };
  const menu = () => while_(() => blinkMenu(s, { mine, change, drop: () => drop(s), viewers }));
  return <div className="stage-w"><div className={cx('stage', s.prize && 'framed')}>{(busy || !wide(s.media)) && <Under m={s.media} fx={s.fx} />}<Shot m={s.media} fx={s.fx} overlay={s.overlay} sound={s.sound} cover={!wide(s.media)} play={run || (video && active && !held && !open && !focus)} still={active && (held || open || focus) && (video || !busy)} away={live ? 0 : 60} near={near} muted={!snd} onReady={() => { setB(false); got(s.id); }} onTime={setTime} onEnd={onNext} />{busy && live && <span className="f-wait"><Spin big /></span>}{s.prize && <Won p={s.prize} />}<div className="tapzone" {...h} /><Spots s={s} cover={!wide(s.media)} />
    <div className="s-top"><Bars total={group.stories.length} i={i} t={t} /><div className="s-head"><button className="s-who" onClick={() => go('user', { name: s.user.username, from: s.id })}><Avatar u={s.user} s={38} ring="gold" /><span><b><Name u={s.user} /></b><small>{ago(s.at)}{s.boosted ? ' · معززة' : ''}</small></span></button><div className="s-act">{(video || s.sound) && <Sound on={snd} set={(v) => { soundOn = v; setS(v); }} />}<IconBtn label="خيارات" onClick={menu}><PiDotsThreeBold /></IconBtn><IconBtn label="إغلاق" onClick={back}><PiXBold /></IconBtn></div></div></div>
    <div className="s-side">{(s.public || mine) && <><HeartBtn s={s} />{s.talk && s.public && <TalkBtn s={s} onClick={talk} />}{s.public && <><PassBtn s={s} /><SendBtn x={s} url={`/s/${s.id}`} text={s.caption} onClick={(send) => while_(async () => send())} /></>}</>}</div>
    <div className="s-cap">{mine && s.refused && <Refusal after k={s.refused} secs={s.kind === 'video' && s.media.secs} />}{mine && s.check && <Checked key={`${s.check.id}${s.check.no}`} s={s} change={change} />}{s.place && <button className="place" onClick={() => go('place', { id: s.place.id })}><PiMapPinFill />{s.place.name}</button>}{s.passed && <Why s={s} />}{s.prize && <WonTag p={s.prize} />}{s.caption && <p><Words text={s.caption} /></p>}<SoundTag s={under(s)} />{mine && went(s).length > 0 && <small className="went">{went(s).map(([k, l, I]) => <span key={k}><I />{l}</span>)}</small>}</div></div>
    <div className="s-foot">{mine ? <button className="seenby" onClick={viewers}><PiCaretUpBold /><PiEyeBold />{s.views ? `شاهدها ${plural(s.views, 'شخص واحد', 'شخصان', 'أشخاص', 'شخصًا')}` : 'لم يشاهدها أحد بعد'}</button> : <form className="replybar" onSubmit={reply}><input value={txt} onChange={(e) => setT(e.target.value)} onFocus={() => setF(true)} onBlur={() => setF(false)} placeholder={`ردّ على ${s.user.name}...`} maxLength={500} enterKeyHint="send" />{txt.trim() ? <IconBtn label="إرسال" onPointerDown={(e) => e.preventDefault()} onClick={reply}><Arrow /></IconBtn> : !s.public && <HeartBtn s={s} line bare />}</form>}</div></div>;
});
const AdSlide = memo(function AdSlide({ a, active, near, got, held, h, onNext }) {
  const [busy, setB] = useState(true), video = a.media?.kind === 'video', run = active && !held && !busy, [t, setT] = useClock(video ? 0 : 7, run, onNext); useEffect(() => { if (!active) return undefined; const x = setTimeout(() => sawAd(a), 1000); return () => clearTimeout(x); }, [active]);
  const [liked, setL] = useState(a.liked), [likes, setN] = useState(a.likes);
  return <div className="stage-w"><div className="stage">{(busy || !wide(a.media)) && <Under m={a.media} />}<Shot m={a.media} cover={!wide(a.media)} play={run} near={near} onReady={() => { setB(false); got('ad' + a.id); }} onTime={setT} onEnd={onNext} /><i className="a-shade" /><div className="tapzone" {...h} /><div className="s-top"><Bars total={1} i={0} t={t} /><div className="s-head"><button className="s-who" onClick={() => (a.place ? go('place', { id: a.place.id }) : go('user', { name: a.by.username }))}><Avatar u={a.by} src={a.place?.logo && `/media/${a.place.logo}`} s={38} ring="gold" /><span><b>{a.place?.name || a.by.name}{a.demo && <em className="demo">تجريبي</em>}</b><small>{a.own ? 'إعلانك' : 'إعلان'}</small></span></button><div className="s-act"><IconBtn label="إبلاغ" onClick={() => reportSheet('ad', a.id)}><PiDotsThreeBold /></IconBtn><IconBtn label="إغلاق" onClick={back}><PiXBold /></IconBtn></div></div></div>
    <div className="s-side"><button aria-label="إعجاب" onClick={() => tryIt(async () => { const r = await api(`/api/ads/${a.id}/like`, {}); setL(r.liked); setN(r.likes); })}><span className="hb"><PiHeartFill className={cx(liked && 'red')} /></span><small>{n(likes)}</small></button><button className="b-send" aria-label="مشاركة" onClick={() => openShare({ kind: 'ad', ref: a.id, url: `/ad/${a.id}`, text: a.title })}><span className="hb"><PiShareFatFill /></span><small>{n(a.shares)}</small></button></div><div className="s-cap ad"><h3>{a.title}</h3><p>{a.body}</p><NoAds /></div></div><div className="s-foot"><Btn cls="gold wide" icon={<PiLinkSimpleBold />} onClick={() => openCta(a)}>{a.cta || 'اعرف أكثر'}</Btn></div></div>;
});
function Viewers({ s }) { const [d, set] = useState(null); useEffect(() => { api(`/api/stories/${s.id}/viewers`).then(set).catch(oops); }, []); return <div className="talk"><h3>من شاهدها {d && `(${d.list.length})`}</h3><div className="talk-l">{!d ? <div className="center"><Spin /></div> : d.list.length ? d.list.map((u) => <button key={u.id} className="prow" onClick={() => go('user', { name: u.username })}><Avatar u={u} s={42} /><span className="prow-t"><b><Name u={u} /></b><small>{u.at ? dateTime(u.at) : u.username}{u.times ? ` · أعادها ${u.times} مرات` : ''}</small></span>{u.shot && <em className="tag">📸 لقطة شاشة</em>}{u.liked && <PiHeartFill className="red" />}</button>) : <Empty icon={<PiEyeBold />} title="لم يشاهدها أحد بعد" />}{d && !d.plus && d.list.length > 0 && <button className="plusline" onClick={() => go('plus')}>مع PLUS تعرف وقت كل مشاهدة ومن أعادها</button>}</div></div>; }
