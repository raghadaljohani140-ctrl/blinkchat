import { useEffect, useRef, useState } from 'react';
import { PiUsersThreeBold, PiCompassBold, PiCaretDownBold, PiPlayFill, PiPlusBold, PiCameraBold, PiUserPlusBold, PiHashBold, PiHeartBold, PiPencilSimpleBold, PiTrashBold, PiDotsThreeBold, PiCameraFill, PiBookmarkSimpleBold, PiBookmarkSimpleFill, PiFlagBold } from 'react-icons/pi';
import { Fwd } from '../shared/side.jsx';
import { api, del, put } from '../shared/api.js';
import { Avatar, Btn, Empty, IconBtn, Name, Seg, Spin, Wait, ask, pick, tryIt, useInfinite, useLoad } from '../shared/ui.jsx';
import { cx, full, keep, mmss, n, plural, views } from '../shared/util.js';
import { app, bus, me, talesRead, taleRow, useMe } from './state.js';
import { back, go, tab } from './nav.jsx';
import { Bars, Cover } from './sounds.jsx';
import { hear, silence } from './tune.js';
import { Mark, freeSound, takeSound } from './acts.jsx';
import { Screen, TabHead, Tale, Thumb, face } from './bits.jsx';
import { reportSheet } from './report.jsx';
import { Feed, useMix } from './feed.jsx';
import { Wall } from './wall.jsx';
import { Ten } from './ten.jsx';
import { toWide } from './profile.jsx';

const Head = ({ title, more, onMore, down }) => <div className="sechead"><h2>{title}</h2>{more && <button onClick={onMore}>{more}{down ? <PiCaretDownBold /> : <Fwd />}</button>}</div>;
// whatever changes about a blink somewhere is true in this list too, and so is whom I follow
const useNews = (set) => useEffect(() => { const a = bus.on('blink', (r) => set((l) => l.map((x) => (x.id === r.id ? { ...x, ...r } : x)))), near = (yes) => (id) => set((l) => l.map((x) => (x.user.id === id ? { ...x, near: yes } : x))), b = bus.on('near', near(true)), c = bus.on('far', near(undefined)); return () => { a(); b(); c(); }; }, [set]);

// a blink on a page: standing, as it was taken, with its words inside at the foot
export const Card = ({ s, seen, onClick }) => <button className="scard" onClick={onClick}><Thumb m={s.media} fx={s.fx} overlay={s.overlay} /><span className="sc"><b>{s.caption || s.user.name}</b><small>{[s.caption && s.user.name, seen && s.views > 0 && views(s.views)].filter(Boolean).join(' · ')}</small></span></button>;
const one = (s) => ({ user: s.user, stories: [s] });
const Bubble = ({ u, of, seen, size, onClick }) => <button className="bubble" onClick={onClick}><Tale s={of} size={size} seen={seen} /><b>{u.name}</b></button>;
export const People = ({ list, size = 62 }) => list.map((g, i) => <Bubble key={g.user.id} u={g.user} of={face(g.stories)} seen={g.seen} size={size} onClick={() => go('story', { list: list.slice(i) })} />);
// my own place at the head of the row: what I have up, or my picture, and always the plus for one more
function Own({ my, mine, size }) { const shoot = () => go('camera', { to: 'story' }), up = mine.at(-1); return <span className="bubble own"><button aria-label={up ? 'بلينكستي' : undefined} onClick={up ? () => go('story', { list: [{ user: my, stories: mine }] }) : shoot}>{up ? <Tale s={up} size={size} seen /> : <Avatar u={my} s={size} ring="dim" />}{up && <Mark s={up} />}<b>{up ? 'بلينكستي' : 'إضافة'}</b></button><button className="plusb" aria-label="إضافة بلينكس" onClick={shoot}><PiPlusBold /></button></span>; }

// ---- the cards of the page. The picture speaks: a name, at most one line more; how long and how old it is, one sees inside
const DAYS3 = 3 * 864e5, byPerson = (list) => { // the newest person first; inside, the last three days in the order they happened, then the older ones, the latest of them first
  const m = new Map(), t = Date.now() - DAYS3; for (const s of list) { if (!m.has(s.user.id)) m.set(s.user.id, []); m.get(s.user.id).push(s); }
  return [...m.values()].map((l) => { const fresh = l.filter((s) => s.at > t).reverse(); return { user: l[0].user, stories: [...fresh, ...l.filter((s) => s.at <= t)], face: l.find((s) => !s.seen && s.at > t) ? face(fresh) : l[0], k: fresh.length }; });
};
const Parts = ({ k }) => k > 1 && <span className="parts" aria-label={plural(k, 'بلينكس واحدة', 'بلينكستين', 'بلينكسات', 'بلينكس')}>{Array.from({ length: Math.min(k, 9) }, (_, i) => <i key={i} />)}</span>;
const Tile = ({ g, slim, onClick }) => { const s = g.face || face(g.stories); return <button className={cx('scard', slim && 'slim')} onClick={onClick}><Thumb m={s.media} fx={s.fx} overlay={s.overlay} /><Parts k={g.k ?? g.stories.length} /><span className="sc"><b>{g.user.name}</b>{!slim && s.caption && <small>{s.caption}</small>}</span></button>; };
export const Yours = ({ slim, shoot = () => go('camera', { to: 'story' }) }) => <button className={cx('scard yours', slim && 'slim')} onClick={() => shoot()}><i className="ringed"><PiCameraBold /></i><b>{slim ? 'التقط' : 'حان دورك'}</b></button>; // closes a row that would end with a hole

export function Explore({ live }) {
  const [tab, set] = useState('public'), q = useMix(tab), again = useRef(null), on = useRef(q), up = useRef(live); on.current = q; up.current = live; useNews(q.set);
  useEffect(() => bus.on('story', (e) => { if (!up.current && (on.current.friends || e?.user === me()?.id)) on.current.begin().catch(() => {}); }), []); // something new of mine or of my friends, while this page is out of sight
  useEffect(() => bus.on('again', () => again.current?.()), []); // the section was touched once more
  const pub = tab === 'public', empty = <Empty icon={<PiCompassBold />} title={q.e?.message || (pub ? 'لا يوجد محتوى عام حتى الآن' : 'لم ينشر أصدقاؤك شيئًا')} text={pub ? 'كن أول من ينشر بلينكس للجميع.' : 'أضف أصدقاء لتشاهد بلينكساتهم هنا.'}><Btn cls="small gold" icon={pub ? <PiCameraBold /> : <PiUsersThreeBold />} onClick={() => go(pub ? 'camera' : 'friends')}>{pub ? 'التقط الآن' : 'إضافة أصدقاء'}</Btn></Empty>;
  return <><TabHead glass title={<Seg cls="quiet" value={tab} onChange={set} items={[{ v: 'public', label: 'بلينك' }, { v: 'friends', label: 'أصدقائي' }]} />} news={() => again.current?.()} pull={{ least: 0, begin: () => on.current.ahead() }} /><Feed q={q} live={live} empty={empty} again={again} /></>;
}
// everything that carries one #word
export function Tag({ word }) {
  const q = useInfinite((at) => api(`/api/explore?tag=${encodeURIComponent(word)}&off=${at}`), 'tag' + word); useNews(q.set);
  return <Screen title={'#' + word}><div className="pad">{q.first ? <div className="center"><Spin big /></div> : q.list.length ? <div className="grid2">{q.list.map((s, i) => <Card key={s.id} s={s} seen onClick={() => go('story', { list: q.list.slice(i).map(one) })} />)}</div> : <Empty icon={<PiHashBold />} title="لا توجد بلينكسات بهذا الوسم" text={`اكتب #${word} في تعليق بلينكستك لتظهر هنا.`} act={() => go('camera', { to: 'story' })} doit="التقط الآن" />}{q.end}</div></Screen>;
}
export function SoundPage({ id }) { // one sound: hear it, take it, and see who uses it
  const q = useLoad('sound' + id, () => api('/api/sounds/' + id)), l = useInfinite((at) => api(`/api/explore?sound=${id}&off=${at}`), 'sndb' + id), [on, setOn] = useState(false), s = q.d?.sound; useNews(l.set); useEffect(() => () => silence(), []);
  const flip = () => { if (on) silence(); else hear({ ...s, at: 0 }, { end: () => setOn(false) }); setOn(!on); }, use = () => { silence(); takeSound(s); };
  const more = () => pick([{ icon: <PiPencilSimpleBold />, label: 'تغيير الاسم', do: async () => { const v = await ask('اسم الصوت', '', { field: true, value: s.title, max: 60, ok: 'حفظ' }); if (v?.trim()) tryIt(async () => { await put('/api/sounds/' + id, { title: v }); q.reload(); }, 'تم تغيير الاسم'); } }, { icon: <PiTrashBold />, label: 'حذف الصوت', danger: true, do: async () => { if (await ask('هل تريد حذف الصوت؟', 'سيُزال من كل البلينكسات التي تستخدمه.', { ok: 'حذف', danger: true })) if (await tryIt(() => del('/api/sounds/' + id), 'تم الحذف')) back(); } }]);
  return <Screen title="الصوت" end={s && <IconBtn label="خيارات" onClick={s.mine ? more : () => pick([{ icon: <PiFlagBold />, label: 'إبلاغ عن الصوت', danger: true, do: () => reportSheet('sound', s.id) }])}><PiDotsThreeBold /></IconBtn>}><div className="pad"><Wait q={q}>{() => <div className="sndpage"><button className="playb" aria-label={on ? 'إيقاف' : 'تشغيل'} onClick={flip}><Cover s={s} size={132}>{on ? <Bars /> : null}</Cover></button><div><h2>{s.title}</h2>{s.user ? <button className="link" onClick={() => go('user', { name: s.user.username })}>{s.by}</button> : <span className="sub">{s.by}</span>}<p className="sub">{mmss(s.secs)}{!s.mine && s.uses >= 1000 ? ` · استخدموه ${n(s.uses)}` : ''}</p></div>
    <div className="two"><Btn cls="gold" icon={<PiCameraFill />} onClick={use}>استخدم هذا الصوت</Btn><Btn cls="soft" icon={s.saved ? <PiBookmarkSimpleFill /> : <PiBookmarkSimpleBold />} onClick={() => tryIt(async () => { await api(`/api/sounds/${id}/save`, {}); q.reload(); }, s.saved ? 'أُزيل من المحفوظات' : 'تم الحفظ')}>{s.saved ? 'محفوظ' : 'حفظ'}</Btn></div>{s.mine && <Mine s={s} people={q.d.people} done={q.reload} />}{s.licence && <p className="sndlic">{s.work ? `«${s.work}»` : 'التسجيل'} من {s.by}. <a href={s.link || LICENCE[s.licence] || undefined} target="_blank" rel="noopener">المصدر</a>{LICENCE[s.licence] ? <>، برخصة <a href={LICENCE[s.licence]} target="_blank" rel="noopener" className="ltr">{s.licence}</a></> : '، ملك عام'}. أخذنا منه مقطعًا.</p>}</div>}</Wait>{q.d && !l.first && (l.list.length ? <div className="grid2">{l.list.map((x, i) => <Card key={x.id} s={x} seen onClick={() => { silence(); setOn(false); go('story', { list: l.list.slice(i).map(one) }); }} />)}</div> : <p className="note mid">كن أول من يستخدمه</p>)}{l.end}</div></Screen>;
}
export const LICENCE = { 'CC0': 'https://creativecommons.org/publicdomain/zero/1.0/', 'CC BY 4.0': 'https://creativecommons.org/licenses/by/4.0/', 'CC BY 3.0': 'https://creativecommons.org/licenses/by/3.0/' };
// what only its maker sees: who may use it, how many have, and who they are
function Mine({ s, people = [], done }) {
  return <div className="sndmine"><Seg value={s.open ? 'all' : 'me'} onChange={async (v) => { if ((v === 'all') !== s.open && (await freeSound(s, v === 'all'))) done(); }} items={[{ v: 'all', label: 'عام' }, { v: 'me', label: 'خاص' }]} />{!s.open && s.uses > 0 && <p className="sub">يبقى لدى من استخدمه من قبل.</p>}<div className="sndused"><b>{full(s.uses)}</b><small>{s.uses ? 'عدد مرات الاستخدام' : 'لم يستخدمه أحد بعد'}</small></div>{people.length > 0 && <div className="card list">{people.map((u) => <button key={u.id} className="prow" onClick={() => go('user', { name: u.username })}><Avatar u={u} s={44} /><span className="prow-t"><b><Name u={u} /></b><small className="ltr">{u.username}</small></span></button>)}</div>}</div>;
}
export function Liked() {
  const q = useLoad('liked', () => api('/api/stories/liked'));
  return <Screen title="المفضلة"><div className="pad"><Wait q={q}>{({ list }) => (list.length ? <div className="grid2">{list.map((s, i) => <Card key={s.id} s={s} seen onClick={() => go('story', { list: list.slice(i).map(one) })} />)}</div> : <Empty icon={<PiHeartBold />} title="لا توجد لديك مفضلات بعد" text="كل ما تضع له قلبًا تجده هنا ما دام منشورًا." />)}</Wait></div></Screen>;
}
/** the stories of my friends above the chats, with my own place at their head, and after them those whom I follow */
export function Mates({ here }) {
  const my = useMe(), q = useLoad('stories', () => api('/api/stories')), d = q.d, tales = app.use((s) => s.tales); useEffect(() => { if (here) talesRead(tales); }, [here, tales]); useEffect(() => { if (here) q.reload(); }, [here]);
  useEffect(() => { const off = ['story', 'open', 'seen', 'near', 'far', 'mates'].map((k) => bus.on(k, () => q.reload())); return () => off.forEach((f) => f()); }, []);
  return <div className="hs bubbles mates_">{d ? <><Own my={my} mine={d.mine} size={68} /><People list={d.friends} size={68} /><People list={d.subs} size={68} /></> : null}</div>;
}
const KINDS = { all: 'الكل', friends: 'أصدقائي', subs: 'من أتابعهم', image: 'صور', video: 'فيديو' };
// Two pages behind two words. «توب», on which the section opens, and «البلينكسات»: friends on top; whoever I follow has a row of their own; and under them the trend, which goes on
// down: what went out as «عام», and the more it is watched, the higher it stands
export function Blinks({ here, live }) {
  const my = useMe(), away = app.use(taleRow) /* my friends stand above the chats, and here is one page: the ten in its upper half, and the trend under them */, part = app.use((s) => s.wall), ten = away || part === 'ten', q = useLoad('stories', () => api('/api/stories')), [f, setF] = useState('all'), mine = f === 'friends' || f === 'subs', d = q.d, body = useRef(), tales = app.use((s) => s.tales); useEffect(() => { if (here && !away) talesRead(tales); }, [here, tales, away]);
  const t = useInfinite((at) => (mine ? Promise.resolve({ list: [], next: 0, more: false }) : api(`/api/stories/trend?off=${at}${f === 'all' ? '' : '&kind=' + f}`)), 'trend' + f), top = useRef(t.reload); top.current = t.reload; useNews(t.set); const fresh = () => Promise.all([q.reload(), top.current()]);
  useEffect(() => { if (!here) return; q.reload(); if (!(body.current?.scrollTop > 300)) top.current(); }, [here]); useEffect(() => bus.on('story', fresh), []); useEffect(() => bus.on('open', () => q.reload()), []); useEffect(() => bus.on('seen', () => q.reload()), []); useEffect(() => { const off = ['near', 'far'].map((k) => bus.on(k, () => q.reload())); return () => off.forEach((f) => f()); }, []); // each visit asks again, and so does following somebody; whoever is far down stays where they are
  const kind = () => pick(Object.entries(KINDS).map(([v, label]) => ({ label, on: f === v, do: () => setF(v) }))), people = mine && d ? byPerson(d.latest.filter((s) => (f === 'friends' ? s.friend : !s.friend))) : [];
  const items = mine ? people.map((g, i) => ({ k: 'u' + g.user.id, s: g.face, title: g.user.name, by: g.face.caption, parts: g.k, open: () => go('story', { list: people.slice(i) }) })) : t.list.map((s, i) => ({ k: 's' + s.id, s, title: s.caption || s.user.name, by: s.caption ? s.user.name : '', views: s.views, open: () => go('story', { list: t.list.slice(i, i + 60).map(one) }) })), none = !items.length && !(t.first && !mine), pals = app.use((s) => s.pals), quiet = !!d && !d.latest.length && !d.friends.length, empty = quiet && none && f === 'all' && !d.ten?.length; // empty: there is nothing to see at all
  const over = ten && (!!d || q.busy); useEffect(() => { if (here) bus.emit('sky'); }, [here, over, !!d]); // over: the head lies over the first one's picture, and so does the clock (main.jsx)
  const head = <TabHead key={part + over} glass={over} rolls={away} title={away ? 'توب' : <Seg cls="quiet pairw" value={part} onChange={(v) => app.set({ wall: v })} items={[{ v: 'ten', label: 'توب' }, { v: 'all', label: 'البلينكسات', dot: ten && !!d?.friends.some((g) => !g.seen) }]} />} news={fresh} />; // the dot: something new of my friends is behind the other word
  const trend = <><Head title="الترند" more={KINDS[f]} down onMore={kind} />{none ? (f === 'all' ? <div className="wall"><Yours shoot={toWide} /></div> : <p className="hint">لا توجد بلينكسات من هذا النوع.</p>) : !items.length ? <div className="center"><Spin big /></div> : <Wall key={f} items={items} live={live} tail={items.length % 2 > 0 && !t.more && <Yours key="yours" shoot={toWide} />} />}</>;
  if (away) return <>{head}<i className="skybg" /><div className="body tenpage sky" ref={body}><Wait q={q} skeleton={<Ten half />}>{() => <><Ten list={d.ten || []} live={live} half /><div className="pad blinks under">{quiet && pals === 0 && <button className="invite" onClick={() => go('friends', { tab: 'add' })}><PiUserPlusBold /><span><b>أضف أصدقاءك</b><small>وكل ما ينشرونه تشاهده فوق المحادثات</small></span><Fwd /></button>}{trend}{!mine && t.end}</div></>}</Wait></div></>;
  if (ten) return <>{head}<div className={cx('body', over ? 'tenpage' : 'pad')} ref={body}><Wait q={q} skeleton={<Ten />}>{() => <Ten list={d.ten || []} live={live} />}</Wait></div></>;
  return <>{head}<div className="body pad blinks" ref={body}><Wait q={q}>{() => <>
    <div className="hs bubbles big"><Own my={my} mine={d.mine} size={86} /><People list={d.friends} size={86} /></div>
    {d.subs.length > 0 && <><Head title="أتابعهم" more={d.subs.length > 3 ? 'عرض الكل' : null} onMore={() => go('story', { list: d.subs })} /><div className="hs slims">{d.subs.map((g, i) => <Tile key={g.user.id} g={g} slim onClick={() => go('story', { list: d.subs.slice(i) })} />)}</div></>}
    {empty ? <Empty icon={<PiPlayFill />} title="بلينكسات أصدقائك تظهر هنا" text="أضف أصدقاءك، وكل ما ينشرونه تشاهده لمدة 24 ساعة."><Btn cls="small" icon={<PiUserPlusBold />} onClick={() => go('friends', { tab: 'add' })}>إضافة أصدقاء</Btn></Empty>
      : quiet && pals === 0 && <button className="invite" onClick={() => go('friends', { tab: 'add' })}><PiUserPlusBold /><span><b>أضف أصدقاءك</b><small>وكل ما ينشرونه تشاهده هنا</small></span><Fwd /></button>}
    {!empty && trend}{!mine && t.end}</>}</Wait></div></>;
}
