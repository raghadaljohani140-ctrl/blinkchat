import { useEffect, useRef, useState } from 'react';
import { PiUsersThree, PiCompass, PiCaretLeftBold, PiCaretDownBold, PiPlayFill, PiPlus, PiCamera, PiUserPlusBold, PiHash, PiHeart } from 'react-icons/pi';
import { api } from '../shared/api.js';
import { Btn, Empty, Seg, Spin, Wait, pick, useInfinite, useLoad } from '../shared/ui.jsx';
import { ago, mmss, n } from '../shared/util.js';
import { bus, me, useMe } from './state.js';
import { go } from './nav.jsx';
import { Screen, TabHead, Tale, Thumb } from './bits.jsx';
import { AdCard } from './adbits.jsx';
import { Feed } from './feed.jsx';

const Head = ({ title, more, onMore, down }) => <div className="sechead"><h2>{title}</h2>{more && <button onClick={onMore}>{more}{down ? <PiCaretDownBold /> : <PiCaretLeftBold />}</button>}</div>;
// whatever changes about a blink somewhere is true in this list too, and so is whom I follow
const useNews = (set) => useEffect(() => { const a = bus.on('blink', (r) => set((l) => l.map((x) => (x.id === r.id ? { ...x, ...r } : x)))), b = bus.on('near', (id) => set((l) => l.map((x) => (x.user.id === id ? { ...x, near: true } : x)))); return () => { a(); b(); }; }, [set]);

// a blink on a page: standing, as it was taken, with its words inside at the foot
export const Card = ({ s, seen, onClick }) => <button className="scard" onClick={onClick}><Thumb m={s.media} fx={s.fx} overlay={s.overlay} />{s.kind === 'video' && <span className="dur"><PiPlayFill />{mmss(s.secs)}</span>}<span className="sc"><b>{s.caption || s.user.name}</b><small>{[s.caption && s.user.name, seen && s.views > 0 ? `${n(s.views)} مشاهدة` : ago(s.at)].filter(Boolean).join(' · ')}</small></span></button>;
const one = (s) => ({ user: s.user, stories: [s] }), face = (l) => l.find((s) => !s.seen) || l.at(-1); // the picture that stands for somebody's stories: the first new one, or the last
const Bubble = ({ u, of, seen, label, onClick }) => <button className="bubble" onClick={onClick}>{of ? <Tale s={of} size={62} seen={seen} /> : <span className="add"><PiPlus /></span>}<b>{label || u.name}</b></button>;
const People = ({ list }) => list.map((g, i) => <Bubble key={g.user.id} u={g.user} of={face(g.stories)} seen={g.seen} onClick={() => go('story', { list: list.slice(i) })} />);

export function Explore({ live }) {
  const [tab, set] = useState('public'), seed = useRef(0), up = useRef(live); up.current = live; // one mix lasts until the next pull
  const q = useInfinite(async (at) => { const r = await api(`/api/explore?tab=${tab}&off=${at}${at ? '&seed=' + seed.current : ''}`); seed.current = r.seed; return r; }, 'ex' + tab), on = useRef(q); on.current = q; useNews(q.set);
  useEffect(() => bus.on('story', (e) => { if (!up.current && (tab === 'friends' || e?.user === me()?.id)) on.current.reload(); }), [tab]); // something new of mine or of my friends, while this page is out of sight
  const pub = tab === 'public', empty = <Empty icon={<PiCompass />} title={q.e?.message || (pub ? 'ما فيه محتوى عام للحين' : 'أصدقاؤك ما نشروا شي')} text={pub ? 'كن أول من ينشر بلينكس للجميع.' : 'أضف أصدقاء وبتشوف بلينكساتهم هنا.'}><Btn cls="small gold" icon={pub ? <PiCamera /> : <PiUsersThree />} onClick={() => go(pub ? 'camera' : 'friends')}>{pub ? 'صوّر الحين' : 'إضافة أصدقاء'}</Btn></Empty>;
  return <><TabHead glass title={<Seg cls="quiet" value={tab} onChange={set} items={[{ v: 'public', label: 'اكسبلور' }, { v: 'friends', label: 'أصدقائي' }]} />} news={() => on.current.reload()} /><Feed q={q} live={live} empty={empty} /></>;
}
// everything that carries one #word
export function Tag({ word }) {
  const q = useInfinite((at) => api(`/api/explore?tag=${encodeURIComponent(word)}&off=${at}`), 'tag' + word); useNews(q.set);
  return <Screen title={'#' + word}><div className="pad">{q.first ? <div className="center"><Spin big /></div> : q.list.length ? <div className="grid2">{q.list.map((s, i) => <Card key={s.id} s={s} seen onClick={() => go('story', { list: q.list.slice(i).map(one) })} />)}</div> : <Empty icon={<PiHash />} title="ما فيه بلينكسات بهذا الوسم" text={`اكتب #${word} في تعليق بلينكستك وتظهر هنا.`} />}{q.end}</div></Screen>;
}
export function Liked() {
  const q = useLoad('liked', () => api('/api/stories/liked'));
  return <Screen title="المفضلة"><div className="pad"><Wait q={q}>{({ list }) => (list.length ? <div className="grid2">{list.map((s, i) => <Card key={s.id} s={s} seen onClick={() => go('story', { list: list.slice(i).map(one) })} />)}</div> : <Empty icon={<PiHeart />} title="ما عندك مفضلة للحين" text="كل شي تعطيه قلب تلقاه هنا طول ما هو منشور." />)}</Wait></div></Screen>;
}
const KINDS = { all: 'الكل', friends: 'أصدقائي', subs: 'اللي أتابعهم', image: 'صور', video: 'فيديو' };
export function Blinks({ here }) {
  const my = useMe(), q = useLoad('stories', () => api('/api/stories')), [f, setF] = useState('all'), d = q.d; useEffect(() => { if (here) q.reload(); }, [here]); useEffect(() => bus.on('story', () => q.reload()), []); // it was got ready earlier: each visit asks again
   useEffect(() => bus.on('open', () => q.reload()), []); useEffect(() => bus.on('seen', () => q.reload()), []);
  const latest = (d?.latest || []).filter((s) => f === 'all' || (f === 'friends' ? s.friend : f === 'subs' ? !s.friend : f === 'image' ? s.kind === 'image' : s.kind === 'video')), play = (list, i) => go('story', { list: list.slice(i).map(one) }), kind = () => pick(Object.entries(KINDS).map(([v, label]) => ({ label, on: f === v, do: () => setF(v) })));
  return <><TabHead title="البلينكسات" news={q.reload} /><div className="body pad"><Wait q={q}>{() => <>
    <div className="hs bubbles"><Bubble label="إضافة" onClick={() => go('camera', { to: 'story' })} />{d.mine.length > 0 && <Bubble u={my} of={d.mine.at(-1)} label="بلينكستي" seen onClick={() => go('story', { list: [{ user: my, stories: d.mine }] })} />}<People list={d.friends} /></div>
    {d.subs.length > 0 && <><Head title="أتابعهم" more={d.subs.length > 5 ? 'عرض الكل' : null} onMore={() => go('story', { list: d.subs })} /><div className="hs bubbles"><People list={d.subs} /></div></>}
    {d.latest.length > 0 && <><Head title="الأحدث" more={KINDS[f]} down onMore={kind} />{latest.length ? <div className="grid3">{latest.map((s, i) => <Card key={s.id} s={s} onClick={() => play(latest, i)} />)}</div> : <p className="hint">ما فيه بلينكسات من هذا النوع.</p>}</>}
    {!d.latest.length && !d.friends.length && (d.top.length ? <button className="invite" onClick={() => go('friends', { tab: 'add' })}><PiUserPlusBold /><span><b>أضف أصدقاءك</b><small>وكل ما نشروا شي تشوفه هنا</small></span><PiCaretLeftBold /></button>
      : <Empty icon={<PiPlayFill />} title="بلينكسات أصدقائك تظهر هنا" text="أضف أصدقاءك، وكل ما نشروا شي تشوفه لمدة 24 ساعة."><Btn cls="small" icon={<PiUserPlusBold />} onClick={() => go('friends', { tab: 'add' })}>إضافة أصدقاء</Btn></Empty>)}
    {d.ads[0] && <AdCard a={d.ads[0]} cls="mt" />}
    {d.top.length > 0 && <><Head title="الأكثر مشاهدة" /><div className="grid2">{d.top.map((s, i) => <Card key={s.id} s={s} seen onClick={() => play(d.top, i)} />)}</div></>}</>}</Wait></div></>;
}
