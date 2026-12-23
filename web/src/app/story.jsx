import { useEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { PiDotsThreeBold, PiHeart, PiHeartFill, PiChatCircle, PiShareFat, PiEye, PiMapPin, PiX, PiTrash, PiFlag, PiGlobe, PiLinkSimple, PiCaretUp, PiRepeat } from 'react-icons/pi';
import { api, del } from '../shared/api.js';
import { Arrow, Avatar, Btn, Empty, IconBtn, Name, Spin, keyed, oops, pick, recall, sheet, tryIt, useEsc } from '../shared/ui.jsx';
import { ago, cx, dateTime, n, plural } from '../shared/util.js';
import { bus, me } from './state.js';
import { back, go, leave, nav } from './nav.jsx';
import { EASE } from './move.js';
import { Shot, Sound, wide } from './bits.jsx';
import { blinkMenu, likeStory, repost } from './acts.jsx';
import { SoundTag } from './sounds.jsx';
import { openShare } from './share.jsx';
import { reportSheet } from './report.jsx';
import { openCta, sawAd } from './adbits.jsx';

let soundOn = true;
const start = (g) => (g.ad ? 0 : Math.max(0, g.stories.findIndex((s) => !s.seen))); // where a person's stories begin: at the first new one
export function StoryView({ list, id, comments, active }) {
  const [groups, setG] = useState(list || null), [at, set] = useState(() => ({ g: 0, i: list?.[0] ? start(list[0]) : 0 })), [err, bad] = useState(null), [held, hold] = useState(false), deck = useRef();
  useEffect(() => { if (!list && id) api('/api/stories/' + id).then((r) => setG([{ user: r.story.user, stories: [r.story] }])).catch(bad); }, []);
  // one ad after the second person, when there is one for story spots
  const all = useMemo(() => { if (!groups) return null; const ad = groups.length > 2 && !comments && recall('stories')?.ads?.find((a) => a.type === 'story'); if (!ad) return groups; const x = [...groups]; x.splice(2, 0, { ad }); return x; }, [groups]);
  const step = (d) => { const g = all[at.g], len = g.ad ? 1 : g.stories.length; if (d > 0) { if (at.i + 1 < len) set({ g: at.g, i: at.i + 1 }); else if (all[at.g + 1]) set({ g: at.g + 1, i: start(all[at.g + 1]) }); else back(); return; } if (at.i > 0) set({ g: at.g, i: at.i - 1 }); else if (at.g > 0) { const pv = all[at.g - 1]; set({ g: at.g - 1, i: pv.ad ? 0 : pv.stories.length - 1 }); } else set((p) => ({ ...p, r: (p.r || 0) + 1 })); };
  useEffect(() => () => bus.emit('seen'), []); useEsc(back); useEffect(() => bus.on('blink', (r) => change(r)), []);
  const change = (x) => setG((L) => L && L.map((y) => (y.ad ? y : { ...y, stories: y.stories.map((z) => (z.id === x.id ? { ...z, ...x } : z)) }))), up = useRef(null), h = useFinger({ deck, hold, step, has: (d) => !!all?.[at.g + d], up: () => up.current?.(), turn: (d) => set({ g: at.g + d, i: start(all[at.g + d]) }) });
  if (err) return <div className="stage-w"><Empty title={err.message}><Btn cls="small" onClick={back}>رجوع</Btn></Empty></div>; if (!all) return <div className="stage-w"><Spin big /></div>;
  const show = (k) => {
    const g = all[k], live = k === at.g; if (g.ad) return <AdSlide a={g.ad} active={active && live} held={held} h={h} onNext={() => step(1)} />; const i = live ? Math.min(at.i, g.stories.length - 1) : start(g), s = g.stories[i];
    const drop = () => { setG((L) => L.map((y) => ({ ...y, stories: y.stories?.filter((z) => z.id !== s.id) })).filter((y) => y.ad || y.stories.length)); if (all.length === 1 && g.stories.length === 1) back(); else set((p) => ({ g: Math.min(p.g, all.length - (g.stories.length === 1 ? 2 : 1)), i: 0 })); };
    return <Slide key={`${s.id}.${live ? at.r || 0 : 0}`} s={s} group={g} i={i} active={active && live} live={live} held={held} h={h} up={live ? up : null} onNext={() => step(1)} change={change} drop={drop} openTalk={comments && k === 0 && i === 0} />;
  };
  return <div className="deck" ref={deck}>{[at.g - 1, at.g, at.g + 1].filter((k) => all[k]).map((k) => <div key={k} className={cx('slot', k < at.g ? 'prev' : k > at.g && 'next')} inert={k !== at.g}>{show(k)}</div>)}</div>;
}
// The finger on a story: a tap goes on (the left side, as Arabic runs) or back, holding stops it, sideways or up brings the next one under the
// finger, and down pulls it off the page it was opened from.
function useFinger({ deck, hold, step, has, up, turn }) {
  const p = useRef(null), busy = useRef(false), root = document.documentElement, put = (t, ms = 0) => { const e = deck.current; if (!e) return; e.style.transition = ms ? `transform ${ms}ms ${EASE}, border-radius ${ms}ms` : 'none'; e.style.transform = t; }, sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
  const rest = async () => { put('none', 220); await sleep(230); if (p.current) return; put(''); root.classList.remove('peel'); nav.get().peel && nav.set({ peel: false }); };
  const swing = async (d, way) => { busy.current = true; put(way === 'x' ? `translate3d(${d * 100}%,0,0)` : 'translate3d(0,-100%,0)', 240); await sleep(250); flushSync(() => turn(d)); put(''); busy.current = false; };
  const end = (e) => {
    const q = p.current; if (!q || e.pointerId !== q.id) return; p.current = null; hold(false); const dx = e.clientX - q.x, dy = e.clientY - q.y, W = deck.current?.clientWidth || 1, [a, b] = [q.log[0], q.log.at(-1)], dt = b && b[0] - a[0], vx = dt > 0 ? (b[1] - a[1]) / dt : 0, vy = dt > 0 ? (b[2] - a[2]) / dt : 0;
    if (e.type === 'pointercancel') { if (q.way) rest(); return; }
    if (!q.way) { if (Date.now() - q.t < 280) { const r = e.currentTarget.getBoundingClientRect(); step(e.clientX - r.left < r.width * 0.62 ? 1 : -1); } return; }
    if (q.way === 'x') { const d = dx > 0 ? 1 : -1; if (Math.abs(dx) > W * 0.3 || (Math.abs(vx) > 0.35 && vx * dx > 0)) { if (has(d)) { swing(d, 'x'); return; } if (d > 0) { back(); return; } } rest(); return; }
    if (q.way === 'up') { if (dy < -90 || vy < -0.35) { if (has(1)) { swing(1, 'y'); return; } up(); } rest(); return; }
    if (dy > 110 || vy > 0.5) { put('translate3d(0,100%,0) scale(.8)', 220); busy.current = true; sleep(210).then(leave); } else rest();
  };
  return {
    onPointerDown: (e) => { if (p.current || busy.current) return; p.current = { id: e.pointerId, x: e.clientX, y: e.clientY, t: Date.now(), log: [] }; e.currentTarget.setPointerCapture?.(e.pointerId); hold(true); },
    onPointerMove: (e) => {
      const q = p.current; if (!q || e.pointerId !== q.id) return; const dx = e.clientX - q.x, dy = e.clientY - q.y; q.log.push([e.timeStamp, e.clientX, e.clientY]); if (q.log.length > 5) q.log.shift();
      if (!q.way) { if (Math.hypot(dx, dy) < 10) return; q.way = Math.abs(dx) > Math.abs(dy) ? 'x' : dy < 0 ? 'up' : 'down'; deck.current.dataset.way = q.way; if (q.way === 'down') { root.classList.add('peel'); nav.set({ peel: true }); } }
      if (q.way === 'x') put(`translate3d(${has(dx > 0 ? 1 : -1) ? dx : dx * 0.3}px,0,0)`); else if (q.way === 'up') put(`translate3d(0,${dy < 0 ? (has(1) ? dy : dy * 0.3) : 0}px,0)`); else { const d = Math.max(0, dy); put(`translate3d(${dx * 0.6}px,${d}px,0) scale(${1 - Math.min(0.3, d / 1400)})`); }
    },
    onPointerUp: end, onPointerCancel: end, onContextMenu: (e) => e.preventDefault(),
  };
}
function useClock(secs, run, onEnd) { const [t, set] = useState(0), v = useRef(0), end = useRef(onEnd); end.current = onEnd; useEffect(() => { if (!run || !secs) return undefined; let last = performance.now(), id; const f = (x) => { v.current += (x - last) / 1000 / secs; last = x; set(Math.min(1, v.current)); if (v.current >= 1) end.current(); else id = requestAnimationFrame(f); }; id = requestAnimationFrame(f); return () => cancelAnimationFrame(id); }, [run, secs]); return [t, set]; }
const Bars = ({ total, i, t }) => <div className="bars">{Array.from({ length: total }, (_, k) => <i key={k}><u style={{ transform: `scaleX(${k < i ? 1 : k === i ? t : 0})` }} /></i>)}</div>;

function Slide({ s, group, i, active, live, held, h, up, onNext, change, drop, openTalk }) {
  const mine = s.user.id === me()?.id, [busy, setB] = useState(true), [open, setO] = useState(false), [txt, setT] = useState(''), [snd, setS] = useState(soundOn), [focus, setF] = useState(false), video = s.kind === 'video', run = active && !held && !busy && !open && !focus;
  const [t, setTime] = useClock(video ? 0 : s.secs, run, onNext);
  useEffect(() => { if (!live) return; if (mine) api(`/api/stories/${s.id}`).then((r) => change(r.story)).catch(() => {}); else api(`/api/stories/${s.id}/view`, {}).catch(() => {}); s.seen = true; }, [live]); // of my own: how many have seen it by now
  const while_ = async (fn) => { setO(true); try { return await fn(); } finally { setO(false); } }, talk = () => while_(() => sheet(() => <Talk s={s} change={change} />, { tall: true })), viewers = () => while_(() => sheet(() => <Viewers s={s} />, { tall: true })); useEffect(() => { if (openTalk) talk(); }, []); if (up) up.current = mine ? viewers : null;
  const reply = async (e) => { e?.preventDefault(); const body = txt.trim(); if (!body) return; setT(''); document.activeElement?.blur(); await tryIt(() => api(`/api/stories/${s.id}/reply`, { body }), 'انرسل ردك'); };
  const menu = () => while_(() => blinkMenu(s, { mine, change, drop, viewers }));
  return <div className="stage-w"><div className="stage"><Shot m={s.media} fx={s.fx} overlay={s.overlay} sound={s.sound} cover={!wide(s.media)} play={run || (video && active && !held && !open && !focus)} muted={!snd} onReady={() => setB(false)} onTime={setTime} onEnd={onNext} />{busy && live && <div className="center abs"><Spin big /></div>}<div className="tapzone" {...h} />
    <div className="s-top"><Bars total={group.stories.length} i={i} t={t} /><div className="s-head"><button className="s-who" onClick={() => go('user', { name: s.user.username })}><Avatar u={s.user} s={38} ring="gold" /><span><b><Name u={s.user} /></b><small>{ago(s.at)}{s.boosted ? ' · معززة' : ''}{s.keep ? ' · مثبتة' : ''}</small></span></button><div className="s-act">{(video || s.sound) && <Sound on={snd} set={(v) => { soundOn = v; setS(v); }} />}<IconBtn label="خيارات" onClick={menu}><PiDotsThreeBold /></IconBtn><IconBtn label="إغلاق" onClick={back}><PiX /></IconBtn></div></div></div>
    <div className="s-side">{(s.public || mine) && <><button aria-label="إعجاب" onClick={() => likeStory(s)}>{s.liked ? <PiHeartFill className="red pop" /> : <PiHeart />}<small>{n(s.likes)}</small></button>{s.talk && s.public && <button aria-label="التعليقات" onClick={talk}><PiChatCircle /><small>{n(s.comments)}</small></button>}{s.public && <button aria-label="إعادة نشر" aria-pressed={!!s.passed} className={cx(s.passed && 'on')} onClick={() => repost(s)}><PiRepeat /><small>{n(s.reposts)}</small></button>}{s.public && <button aria-label="مشاركة" onClick={() => while_(() => openShare({ kind: 'story', ref: s.id, url: `/s/${s.id}`, text: s.caption }))}><PiShareFat /><small>{n(s.shares)}</small></button>}</>}</div>
    <div className="s-cap">{s.place && <button className="place" onClick={() => go('place', { id: s.place.id })}><PiMapPin />{s.place.name}</button>}{s.caption && <p>{s.caption}</p>}<SoundTag s={s.sound} />{s.public && mine && <small><PiGlobe />مشاهدة عامة</small>}</div></div>
    <div className="s-foot">{mine ? <button className="seenby" onClick={viewers}><PiCaretUp /><PiEye />{s.views ? `شاهدها ${plural(s.views, 'شخص', 'شخصين', 'أشخاص', 'شخص')}` : 'ما شاهدها أحد للحين'}</button> : <form className="replybar" onSubmit={reply}><input value={txt} onChange={(e) => setT(e.target.value)} onFocus={() => setF(true)} onBlur={() => setF(false)} placeholder={`رد على ${s.user.name}...`} maxLength={500} enterKeyHint="send" />{txt.trim() ? <IconBtn label="إرسال" onPointerDown={(e) => e.preventDefault()} onClick={reply}><Arrow /></IconBtn> : !s.public && <IconBtn label="إعجاب" type="button" onClick={() => likeStory(s)}>{s.liked ? <PiHeartFill className="red pop" /> : <PiHeart />}</IconBtn>}</form>}</div></div>;
}
function AdSlide({ a, active, held, h, onNext }) {
  const [busy, setB] = useState(true), video = a.media?.kind === 'video', run = active && !held && !busy, [t, setT] = useClock(video ? 0 : 7, run, onNext); useEffect(() => { if (!active) return undefined; const x = setTimeout(() => sawAd(a), 1000); return () => clearTimeout(x); }, [active]);
  const [liked, setL] = useState(a.liked), [likes, setN] = useState(a.likes);
  return <div className="stage-w"><div className="stage"><Shot m={a.media} cover={!wide(a.media)} play={run} onReady={() => setB(false)} onTime={setT} onEnd={onNext} /><div className="tapzone" {...h} /><div className="s-top"><Bars total={1} i={0} t={t} /><div className="s-head"><button className="s-who" onClick={() => (a.place ? go('place', { id: a.place.id }) : go('user', { name: a.by.username }))}><Avatar u={a.by} src={a.place?.logo && `/media/${a.place.logo}`} s={38} ring="gold" /><span><b>{a.place?.name || a.by.name}{a.demo && <em className="demo">تجريبي</em>}</b><small>إعلان</small></span></button><div className="s-act"><IconBtn label="إبلاغ" onClick={() => reportSheet('ad', a.id)}><PiDotsThreeBold /></IconBtn><IconBtn label="إغلاق" onClick={back}><PiX /></IconBtn></div></div></div>
    <div className="s-side"><button aria-label="إعجاب" onClick={() => tryIt(async () => { const r = await api(`/api/ads/${a.id}/like`, {}); setL(r.liked); setN(r.likes); })}>{liked ? <PiHeartFill className="red pop" /> : <PiHeart />}<small>{n(likes)}</small></button><button aria-label="مشاركة" onClick={() => openShare({ kind: 'ad', ref: a.id, url: `/ad/${a.id}`, text: a.title })}><PiShareFat /><small>{n(a.shares)}</small></button></div><div className="s-cap ad"><h3>{a.title}</h3><p>{a.body}</p></div></div><div className="s-foot"><Btn cls="gold wide" icon={<PiLinkSimple />} onClick={() => openCta(a)}>{a.cta || 'اعرف أكثر'}</Btn></div></div>;
}
export function Talk({ s, change }) {
  const [d, set] = useState(null), [txt, setT] = useState(''), load = () => api(`/api/stories/${s.id}/comments`).then(set).catch(oops); useEffect(() => { load(); }, []); const send = async (e) => { e.preventDefault(); const body = txt.trim(); if (!body) return; setT(''); const r = await tryIt(() => api(`/api/stories/${s.id}/comments`, { body })); if (r) { set((x) => ({ ...x, list: [r.comment, ...x.list] })); change({ id: s.id, comments: s.comments + 1 }); } else setT(body); };
  const act = (x) => pick([{ label: 'ملف الحساب', do: () => go('user', { name: x.user.username }) }, (x.mine || d.owner) && { label: 'حذف التعليق', danger: true, icon: <PiTrash />, do: () => tryIt(async () => { await del(`/api/comments/${x.id}`); set((y) => ({ ...y, list: y.list.filter((z) => z.id !== x.id) })); change({ id: s.id, comments: Math.max(0, s.comments - 1) }); }) }, !x.mine && { label: 'إبلاغ عن التعليق', danger: true, icon: <PiFlag />, do: () => reportSheet('comment', x.id) }]);
  return <div className="talk"><h3>التعليقات</h3><div className="talk-l">{!d ? <div className="center"><Spin /></div> : d.list.length ? d.list.map((x) => <div key={x.id} className="cmt"><Avatar u={x.user} s={36} onClick={() => go('user', { name: x.user.username })} /><div><b><Name u={x.user} />{x.top && <em className="tag gold">أولوية</em>}</b><p>{x.body}</p><small>{ago(x.at)}</small></div><IconBtn label="خيارات" onClick={() => act(x)}><PiDotsThreeBold /></IconBtn></div>) : <Empty icon={<PiChatCircle />} title="ما فيه تعليقات" text="اكتب أول تعليق." />}</div>{d?.open !== false && <form className="talkbar" onSubmit={send}><input className="in" value={txt} onChange={(e) => setT(e.target.value)} placeholder="اكتب تعليق..." maxLength={300} enterKeyHint="send" /><IconBtn label="إرسال" cls="fill" disabled={!txt.trim()} {...keyed(send)}><Arrow /></IconBtn></form>}</div>;
}
function Viewers({ s }) { const [d, set] = useState(null); useEffect(() => { api(`/api/stories/${s.id}/viewers`).then(set).catch(oops); }, []); return <div className="talk"><h3>من شاهدها {d && `(${d.list.length})`}</h3><div className="talk-l">{!d ? <div className="center"><Spin /></div> : d.list.length ? d.list.map((u) => <button key={u.id} className="prow" onClick={() => go('user', { name: u.username })}><Avatar u={u} s={42} /><span className="prow-t"><b><Name u={u} /></b><small>{u.at ? dateTime(u.at) : u.username}{u.times ? ` · أعادها ${u.times} مرات` : ''}</small></span>{u.liked && <PiHeartFill className="red" />}</button>) : <Empty icon={<PiEye />} title="ما شاهدها أحد للحين" />}{d && !d.plus && d.list.length > 0 && <button className="plusline" onClick={() => go('plus')}>مع PLUS تعرف وقت كل مشاهدة ومن أعادها</button>}</div></div>; }
