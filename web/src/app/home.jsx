import { useEffect, useRef, useState } from 'react';
import { PiUsersThree, PiCompass, PiCaretLeftBold, PiCaretDownBold, PiPlayFill, PiPlus, PiCamera, PiUserPlusBold } from 'react-icons/pi';
import { api } from '../shared/api.js';
import { Btn, Empty, Seg, Spin, Wait, pick, tryIt, useInfinite, useLoad } from '../shared/ui.jsx';
import { ago, cx, mmss, n } from '../shared/util.js';
import { bus, useMe } from './state.js';
import { go } from './nav.jsx';
import { TabHead, Tale, Thumb } from './bits.jsx';
import { AdCard } from './adbits.jsx';

const Head = ({ title, more, onMore, down }) => <div className="sechead"><h2>{title}</h2>{more && <button onClick={onMore}>{more}{down ? <PiCaretDownBold /> : <PiCaretLeftBold />}</button>}</div>;
// one like, kept the same everywhere the blink is shown
export async function likeStory(s, done) { const r = await tryIt(() => api(`/api/stories/${s.id}/like`, {})); if (r) { bus.emit('liked', { id: s.id, ...r }); done?.(r); } }
const useLikes = (set) => useEffect(() => bus.on('liked', (r) => set((l) => l.map((x) => (x.id === r.id ? { ...x, liked: r.liked, likes: r.likes } : x)))), [set]);

// a blink on a page: standing, as it was taken, with its words inside at the foot
export const Card = ({ s, seen, onClick }) => <button className="scard" onClick={onClick}><Thumb m={s.media} fx={s.fx} overlay={s.overlay} />{s.kind === 'video' && <span className="dur"><PiPlayFill />{mmss(s.secs)}</span>}<span className="sc"><b>{s.caption || s.user.name}</b><small>{[s.caption && s.user.name, seen && s.views > 0 ? `${n(s.views)} مشاهدة` : ago(s.at)].filter(Boolean).join(' · ')}</small></span></button>;
const one = (s) => ({ user: s.user, stories: [s] }), face = (l) => l.find((s) => !s.seen) || l.at(-1); // the picture that stands for somebody's stories: the first new one, or the last
const Bubble = ({ u, of, seen, label, onClick }) => <button className="bubble" onClick={onClick}>{of ? <Tale s={of} size={62} seen={seen} /> : <span className="add"><PiPlus /></span>}<b>{label || u.name}</b></button>;
const People = ({ list }) => list.map((g, i) => <Bubble key={g.user.id} u={g.user} of={face(g.stories)} seen={g.seen} onClick={() => go('story', { list: list.slice(i) })} />);

export function Explore() {
  const [tab, set] = useState('public'), stories = useLoad('stories', () => api('/api/stories')), seed = useRef(0); // one mix lasts until the next pull
  const q = useInfinite(async (at) => { const r = await api(`/api/explore?tab=${tab}&off=${at}${at ? '&seed=' + seed.current : ''}`); seed.current = r.seed; return r; }, 'ex' + tab), ads = q.extra?.ads || []; useLikes(q.set);
  useEffect(() => bus.on('story', () => stories.reload()), []); useEffect(() => bus.on('open', () => stories.reload()), []);
  const fr = stories.d?.friends || [], open = (i) => go('story', { list: q.list.slice(i).concat(q.list.slice(0, i)).map(one) });
  return <><TabHead title={<Seg cls="quiet" value={tab} onChange={set} items={[{ v: 'public', label: 'اكسبلور' }, { v: 'friends', label: 'أصدقائي' }]} />} news={() => Promise.all([q.reload(), stories.reload()])} /><div className="body pad">
    {tab === 'friends' && fr.length > 0 && <div className="hs bubbles"><People list={fr} /></div>}
    {q.first ? <div className="center"><Spin big /></div> : q.list.length ? <div className="grid2">{q.list.map((s, i) => [<Card key={s.id} s={s} seen onClick={() => open(i)} />, i === 3 && ads[0] && <AdCard key="ad" a={ads[0]} cls="span" />])}</div> : <Empty icon={<PiCompass />} title={q.e?.message || (tab === 'public' ? 'ما فيه محتوى عام للحين' : 'أصدقاؤك ما نشروا شي')} text={tab === 'public' ? 'كن أول من ينشر بلينكس للجميع.' : 'أضف أصدقاء وبتشوف بلينكساتهم هنا.'}><Btn cls="small" icon={tab === 'public' ? <PiCamera /> : <PiUsersThree />} onClick={() => go(tab === 'public' ? 'camera' : 'friends')}>{tab === 'public' ? 'صوّر الحين' : 'إضافة أصدقاء'}</Btn></Empty>}{q.end}</div></>;
}
const KINDS = { all: 'الكل', friends: 'أصدقائي', subs: 'اللي أتابعهم', image: 'صور', video: 'فيديو' };
export function Blinks({ here }) {
  const me = useMe(), q = useLoad('stories', () => api('/api/stories')), [f, setF] = useState('all'), d = q.d; useEffect(() => { if (here) q.reload(); }, [here]); useEffect(() => bus.on('story', () => q.reload()), []); // it was got ready earlier: each visit asks again
   useEffect(() => bus.on('open', () => q.reload()), []); useEffect(() => bus.on('seen', () => q.reload()), []);
  const latest = (d?.latest || []).filter((s) => f === 'all' || (f === 'friends' ? s.friend : f === 'subs' ? !s.friend : f === 'image' ? s.kind === 'image' : s.kind === 'video')), play = (list, i) => go('story', { list: list.slice(i).map(one) }), kind = () => pick(Object.entries(KINDS).map(([v, label]) => ({ label, on: f === v, do: () => setF(v) })));
  return <><TabHead title="البلينكسات" news={q.reload} /><div className="body pad"><Wait q={q}>{() => <>
    <div className="hs bubbles"><Bubble label="إضافة" onClick={() => go('camera', { to: 'story' })} />{d.mine.length > 0 && <Bubble u={me} of={d.mine.at(-1)} label="بلينكستي" seen onClick={() => go('story', { list: [{ user: me, stories: d.mine }] })} />}<People list={d.friends} /></div>
    {d.subs.length > 0 && <><Head title="أتابعهم" more={d.subs.length > 5 ? 'عرض الكل' : null} onMore={() => go('story', { list: d.subs })} /><div className="hs bubbles"><People list={d.subs} /></div></>}
    {d.latest.length > 0 && <><Head title="الأحدث" more={KINDS[f]} down onMore={kind} />{latest.length ? <div className="grid3">{latest.map((s, i) => <Card key={s.id} s={s} onClick={() => play(latest, i)} />)}</div> : <p className="hint">ما فيه بلينكسات من هذا النوع.</p>}</>}
    {!d.latest.length && !d.friends.length && (d.top.length ? <button className="invite" onClick={() => go('friends', { tab: 'add' })}><PiUserPlusBold /><span><b>أضف أصدقاءك</b><small>وكل ما نشروا شي تشوفه هنا</small></span><PiCaretLeftBold /></button>
      : <Empty icon={<PiPlayFill />} title="بلينكسات أصدقائك تظهر هنا" text="أضف أصدقاءك، وكل ما نشروا شي تشوفه لمدة 24 ساعة."><Btn cls="small" icon={<PiUserPlusBold />} onClick={() => go('friends', { tab: 'add' })}>إضافة أصدقاء</Btn></Empty>)}
    {d.ads[0] && <AdCard a={d.ads[0]} cls="mt" />}
    {d.top.length > 0 && <><Head title="الأكثر مشاهدة" /><div className="grid2">{d.top.map((s, i) => <Card key={s.id} s={s} seen onClick={() => play(d.top, i)} />)}</div></>}</>}</Wait></div></>;
}
