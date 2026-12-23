import { useEffect, useState } from 'react';
import { PiBell, PiUserPlus, PiHeart, PiChatCircle, PiPlay, PiMegaphone, PiMapPin, PiInfo, PiBroadcast, PiTrash, PiMagnifyingGlass, PiUsers } from 'react-icons/pi';
import { api, del } from '../shared/api.js';
import { Avatar, Btn, Chips, Empty, IconBtn, Name, Spin, Wait, tryIt, useInfinite, useLoad } from '../shared/ui.jsx';
import { ago, cx } from '../shared/util.js';
import { app, bus } from './state.js';
import { go, openLink } from './nav.jsx';
import { Screen } from './bits.jsx';
import { FriendBtn } from './profile.jsx';
import { PlaceRow } from './places.jsx';
import { Card } from './home.jsx';

const I = { friend: PiUserPlus, follow: PiUserPlus, like: PiHeart, comment: PiChatCircle, story: PiPlay, ad: PiMegaphone, place: PiMapPin, news: PiBroadcast, system: PiInfo };
export function Notes({ active }) {
  const q = useInfinite((b) => api('/api/notes' + (b ? '?before=' + b : '')), 'notes', (r) => ({ list: r.list, more: r.list.length === 40, next: r.list.at(-1)?.id || 0 })); useEffect(() => { if (active) { const t = setTimeout(() => api('/api/notes/read', {}).then(() => app.set({ unread: 0 })).catch(() => {}), 900); return () => clearTimeout(t); } return undefined; }, [active, q.list.length]); useEffect(() => bus.on('note', () => q.reload()), []);
  return <Screen title="التنبيهات" end={q.list.length > 0 && <IconBtn label="مسح الكل" onClick={() => tryIt(async () => { await del('/api/notes'); q.reload(); app.set({ unread: 0 }); })}><PiTrash /></IconBtn>}><div className="pad">{q.first ? <div className="center"><Spin big /></div> : q.list.length ? <div className="card list">{q.list.map((x) => { const T = I[x.kind] || PiBell; return <button key={x.id} className={cx('prow noterow', !x.read && 'new')} onClick={() => (x.link && x.link !== '/notes' ? x.link === '/admin' ? (location.href = '/admin') : openLink(x.link) : null)}><span className="noteav">{x.actor ? <Avatar u={x.actor} s={46} /> : <span className="pinic"><T /></span>}{x.actor && <i><T /></i>}</span><span className="prow-t"><b>{x.actor ? <><Name u={x.actor} tag={false} /> </> : null}<span className="nt">{x.title}</span></b>{x.body && <small>{x.body}</small>}<small className="when">{ago(x.at)}</small></span></button>; })}</div> : <Empty icon={<PiBell />} title="ما عندك تنبيهات" text="طلبات الصداقة والإعجابات والردود تظهر هنا." />}{q.end}</div></Screen>;
}
export function Search() {
  const [s, set] = useState(''), [w, setW] = useState(''), [t, setT] = useState('people'), k = w.length > 1; useEffect(() => { const x = setTimeout(() => setW(s.trim()), 280); return () => clearTimeout(x); }, [s]); const e = encodeURIComponent(w);
  const p = useLoad('sp' + w, () => api('/api/people/search?q=' + e), { skip: !k || t !== 'people' }), l = useLoad('sl' + w, () => api('/api/places?q=' + e), { skip: !k || t !== 'places' }), x = useLoad('sx' + w, () => api('/api/explore?q=' + e), { skip: !k || t !== 'blinks' }), q = { people: p, places: l, blinks: x }[t];
  return <Screen title="البحث"><div className="pad"><div className="findw"><PiMagnifyingGlass /><input className="in find" type="search" autoFocus placeholder="أشخاص، أماكن، بلينكسات" value={s} onChange={(ev) => set(ev.target.value)} autoCapitalize="none" /></div><Chips value={t} onChange={setT} items={[{ v: 'people', label: 'الأشخاص' }, { v: 'places', label: 'الأماكن' }, { v: 'blinks', label: 'البلينكسات' }]} />
    {!k ? <Empty icon={<PiMagnifyingGlass />} title="اكتب حرفين أو أكثر" text="ابحث باليوزر أو الاسم، أو اسم مكان أو مدينة."><Btn cls="small soft" icon={<PiUsers />} onClick={() => go('friends', { tab: 'add' })}>أشخاص قد تعرفهم</Btn></Empty> : <Wait q={q}>{(d) => (!d.list.length ? <Empty icon={<PiMagnifyingGlass />} title="ما لقينا نتائج" /> : t === 'people' ? <div className="card list">{d.list.map((u) => <div key={u.id} className="prow"><Avatar u={u} s={48} onClick={() => go('user', { name: u.username })} /><button className="prow-t" onClick={() => go('user', { name: u.username })}><b><Name u={u} /></b><small>{u.username}</small></button><FriendBtn u={u} small onChange={(r) => p.patch((y) => ({ list: y.list.map((z) => (z.id === u.id ? { ...z, rel: r } : z)) }))} /></div>)}</div> : t === 'places' ? <div className="card list">{d.list.map((y) => <PlaceRow key={y.id} p={y} />)}</div> : <div className="grid2">{d.list.map((y, i) => <Card key={y.id} s={y} seen onClick={() => go('story', { list: d.list.slice(i).map((z) => ({ user: z.user, stories: [z] })) })} />)}</div>)}</Wait>}</div></Screen>;
}
