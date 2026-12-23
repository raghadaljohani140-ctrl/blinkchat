import { useEffect, useState } from 'react';
import { PiUsersThree, PiGlobe, PiCompass, PiFire, PiCaretLeft, PiCaretLeftBold, PiCaretDownBold, PiPlayFill, PiImage, PiHeart, PiChatCircle, PiShareFat, PiMapPin, PiPlus, PiEye, PiHeartFill, PiCamera, PiUserPlusBold } from 'react-icons/pi';
import { api } from '../shared/api.js';
import { Avatar, Btn, Empty, Seg, Spin, Wait, pick, useInfinite, useLoad, tryIt } from '../shared/ui.jsx';
import { ago, cx, mmss, n } from '../shared/util.js';
import { bus, useMe } from './state.js';
import { go } from './nav.jsx';
import { TabHead, Thumb } from './bits.jsx';
import { AdCard } from './adbits.jsx';
import { openShare } from './share.jsx';

const Head = ({ title, more, onMore, down }) => <div className="sechead"><h2>{title}</h2>{more && <button onClick={onMore}>{more}{down ? <PiCaretDownBold /> : <PiCaretLeftBold />}</button>}</div>;
// one like, kept the same everywhere the blink is shown
export async function likeStory(s, done) { const r = await tryIt(() => api(`/api/stories/${s.id}/like`, {})); if (r) { bus.emit('liked', { id: s.id, ...r }); done?.(r); } }
const useLikes = (set) => useEffect(() => bus.on('liked', (r) => set((l) => l.map((x) => (x.id === r.id ? { ...x, liked: r.liked, likes: r.likes } : x)))), [set]);

function FriendCard({ g, onClick }) { const s = g.stories.find((x) => !x.seen) || g.stories.at(-1); return <button className="fcard" onClick={onClick}><Thumb m={s.media} fx={s.fx} overlay={s.overlay} /><Avatar u={g.user} s={34} ring={g.seen ? 'dim' : 'gold'} /><b>{g.user.name}</b><small>{ago(g.at)}</small>{s.kind === 'video' ? <PiPlayFill className="k" /> : <PiImage className="k" />}<i className="prog">{g.stories.slice(-5).map((x) => <u key={x.id} className={cx(x.seen && 'seen')} />)}</i></button>; }
export function Tile({ s, big, onClick }) {
  return <article className={cx('tile', big && 'big')}><button className="hit" aria-label={s.caption || s.user.name} onClick={onClick} /><Thumb m={s.media} fx={s.fx} overlay={s.overlay} alt={s.caption} />{s.kind === 'video' ? <span className="dur"><PiPlayFill />{mmss(s.secs)}</span> : !big && <span className="dur"><PiImage /></span>}
    {big ? <><div className="side"><button aria-label="إعجاب" onClick={() => likeStory(s)}>{s.liked ? <PiHeartFill className="red" /> : <PiHeart />}<small>{n(s.likes)}</small></button><button aria-label="التعليقات" onClick={() => go('story', { list: [{ user: s.user, stories: [s] }], comments: true })}><PiChatCircle /><small>{n(s.comments)}</small></button><button aria-label="مشاركة" onClick={() => openShare({ kind: 'story', ref: s.id, url: `/s/${s.id}`, text: s.caption })}><PiShareFat /><small>{n(s.shares)}</small></button></div><div className="cap"><b>{s.place && <PiMapPin />}{s.caption || s.user.name}</b><small><PiGlobe />{s.user.name}</small></div></> : <span className="likes">{s.liked ? <PiHeartFill className="red" /> : <PiHeart />}{n(s.likes)}</span>}</article>;
}
export function Explore() {
  const [tab, set] = useState('public'), stories = useLoad('stories', () => api('/api/stories')), q = useInfinite((at) => api(`/api/explore?tab=${tab}&off=${at}`), 'ex' + tab), ads = q.extra?.ads || []; useLikes(q.set);
  useEffect(() => bus.on('story', () => stories.reload()), []); useEffect(() => bus.on('open', () => stories.reload()), []);
  const fr = stories.d?.friends || [], open = (i) => go('story', { list: q.list.slice(i).concat(q.list.slice(0, i)).map((s) => ({ user: s.user, stories: [s] })) });
  return <><TabHead title={<Seg cls="quiet" value={tab} onChange={set} items={[{ v: 'public', label: 'اكسبلور' }, { v: 'friends', label: 'أصدقائي' }]} />} /><div className="body pad">
    {tab === 'friends' && fr.length > 0 && <div className="hs">{fr.map((g, i) => <FriendCard key={g.user.id} g={g} onClick={() => go('story', { list: fr.slice(i) })} />)}</div>}
    {q.first ? <div className="center"><Spin big /></div> : q.list.length ? <div className="tiles">{q.list.map((s, i) => [<Tile key={s.id} s={s} big={i % 9 === 0} onClick={() => open(i)} />, i === 4 && ads[0] && <AdCard key="ad" a={ads[0]} cls="span" />])}</div> : <Empty icon={<PiCompass />} title={q.e?.message || (tab === 'public' ? 'ما فيه محتوى عام للحين' : 'أصدقاؤك ما نشروا شي')} text={tab === 'public' ? 'كن أول من ينشر بلينكس للجميع.' : 'أضف أصدقاء وبتشوف بلينكساتهم هنا.'}><Btn cls="small" icon={tab === 'public' ? <PiCamera /> : <PiUsersThree />} onClick={() => go(tab === 'public' ? 'camera' : 'friends')}>{tab === 'public' ? 'صوّر الحين' : 'إضافة أصدقاء'}</Btn></Empty>}{q.end}</div></>;
}
const Bubble = ({ u, seen, label, onClick, add }) => <button className="bubble" onClick={onClick}>{add ? <span className="add"><PiPlus /></span> : <Avatar u={u} s={62} ring={seen ? 'dim' : 'story'} />}<b>{label || u.name}</b></button>;
const KINDS = { all: 'الكل', friends: 'أصدقائي', subs: 'اللي أتابعهم', image: 'صور', video: 'فيديو' };
export function Blinks() {
  const me = useMe(), q = useLoad('stories', () => api('/api/stories')), [f, setF] = useState('all'), d = q.d; useEffect(() => bus.on('story', () => q.reload()), []); useEffect(() => bus.on('open', () => q.reload()), []); useEffect(() => bus.on('seen', () => q.reload()), []);
  const latest = (d?.latest || []).filter((s) => f === 'all' || (f === 'friends' ? s.friend : f === 'subs' ? !s.friend : f === 'image' ? s.kind === 'image' : s.kind === 'video')), people = (list) => list.map((g, i) => <Bubble key={g.user.id} u={g.user} seen={g.seen} onClick={() => go('story', { list: list.slice(i) })} />), kind = () => pick(Object.entries(KINDS).map(([v, label]) => ({ label, on: f === v, do: () => setF(v) })));
  return <><TabHead title="البلينكسات" /><div className="body pad"><Wait q={q}>{() => <>
    <div className="hs bubbles"><Bubble add label="إضافة" onClick={() => go('camera', { to: 'story' })} />{d.mine.length > 0 && <Bubble u={me} label="بلينكستي" seen onClick={() => go('story', { list: [{ user: me, stories: d.mine }] })} />}{people(d.friends)}</div>
    {d.subs.length > 0 && <><Head title="أتابعهم" more={d.subs.length > 5 ? 'عرض الكل' : null} onMore={() => go('story', { list: d.subs })} /><div className="hs bubbles">{people(d.subs)}</div></>}
    {d.latest.length > 0 ? <><Head title="الأحدث" more={KINDS[f]} down onMore={kind} />{latest.length ? <div className="grid3">{latest.map((s, i) => <button key={s.id} className="scard" onClick={() => go('story', { list: latest.slice(i).map((x) => ({ user: x.user, stories: [x] })) })}><Thumb m={s.media} fx={s.fx} overlay={s.overlay} /><span className="who"><Avatar u={s.user} s={30} ring={s.seen ? 'dim' : 'gold'} /><span><b>{s.user.name}</b><small>{ago(s.at)}</small></span></span><span className="eyes"><PiEye />{n(s.views)}</span><i className={cx('bar1', s.seen && 'seen')} /></button>)}</div> : <p className="hint">ما فيه بلينكسات من هذا النوع.</p>}</>
      : <Empty icon={<PiPlayFill />} title="بلينكسات أصدقائك تظهر هنا" text="أضف أصدقاءك، وكل ما نشروا شي تشوفه لمدة 24 ساعة."><Btn cls="small" icon={<PiUserPlusBold />} onClick={() => go('friends', { tab: 'add' })}>إضافة أصدقاء</Btn></Empty>}
    {d.ads[0] && <AdCard a={d.ads[0]} cls="mt" />}
    {d.top.length > 0 && <button className="topbar" onClick={() => go('story', { list: d.top.map((s) => ({ user: s.user, stories: [s] })) })}><span><b><PiFire />الأكثر مشاهدة</b><small>اللي يتفاعل معها الناس الآن</small></span><span className="fan">{d.top.slice(0, 3).map((s) => <Thumb key={s.id} m={s.media} fx={s.fx} />)}</span><PiCaretLeft className="go" /></button>}</>}</Wait></div></>;
}
