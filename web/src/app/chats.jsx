import { useState } from 'react';
import { PiAddressBookBold, PiMagnifyingGlassBold, PiQrCodeBold, PiShareNetworkBold, PiNotePencilBold, PiUsersThreeBold, PiUserPlusBold, PiBellSlashBold, PiPushPinFill, PiBellBold, PiPushPinBold, PiTrashBold, PiCameraBold } from 'react-icons/pi';
import { Fwd } from '../shared/side.jsx';
import { api, del, put } from '../shared/api.js';
import { Avatar, Btn, Chips, Empty, IconBtn, Name, Spin, Talk, ask, pick, sheet, toast, tryIt, useHold } from '../shared/ui.jsx';
import { ago, cx, plural } from '../shared/util.js';
import { app, bus, lamBar, loadChats, loadReqs, taleRow, useMe } from './state.js';
import { go } from './nav.jsx';
import { Mates } from './home.jsx';
import { TabHead, share } from './bits.jsx';
import { Around, NearOffer } from './around.jsx';
import { BookBar, canBook } from './contacts.jsx';
import { PeoplePick, split } from './share.jsx';
import { myQr } from './profile.jsx';
import { Lammas, TalkSeg } from './lamma.jsx';

// the arrow is mine, the winking bubble is theirs; filled = not opened yet, outline = opened; orange = photo, purple = video, green = chat
export const State = ({ mine, open, kind, s = 22 }) => <svg className={cx('state', kind)} width={s} height={s} viewBox="0 0 24 24" aria-hidden="true">{mine ? <path d="M4.2 3.6L21 12L4.2 20.4L8 12Z" fill={open ? 'none' : 'currentColor'} stroke="currentColor" strokeWidth="2" strokeLinejoin="round" /> : <><path d="M12.2 2.8C18 2.8 21.6 6.6 21.6 11.2S17.8 19.6 12.2 19.6C10.8 19.6 9.6 19.4 8.5 19L4 20.8L5 16.7C3.6 15.2 2.8 13.3 2.8 11.2C2.8 6.6 6.4 2.8 12.2 2.8Z" fill={open ? 'none' : 'currentColor'} stroke="currentColor" strokeWidth="2" strokeLinejoin="round" /><circle cx="8.7" cy="11" r="1.75" fill={open ? 'currentColor' : 'var(--card)'} /><path d="M13.6 11.7Q15.6 8.9 17.6 11.7" fill="none" stroke={open ? 'currentColor' : 'var(--card)'} strokeWidth="1.9" strokeLinecap="round" /></>}</svg>;
export const toneOf = (m) => (m?.kind === 'snap' ? (m.snap?.video ? 'gold' : 'wine') : 'green');
// as in Snapchat: what is new opens with one touch on the row, without going into the chat, and a finger that stays on the row plays it once more. seen: what was opened from here last, by chat; twice: what has been played again
const seen = new Map(), twice = new Set(), openNew = (c) => { seen.set(c.id, c.fresh); go('snap', { list: c.fresh }); };
const canAgain = (l, mine) => l.kind === 'snap' && !mine && !!l.snap && !l.snap.isNew && l.snap.left > 0 && l.snap.left < 9 && !twice.has(l.id);
const again = (c) => { const l = c.last; if (c.snaps || !l || !canAgain(l, l.from === app.get().me.id)) return null; const had = seen.get(c.id), list = had?.includes(l.id) ? had : [l.id]; list.forEach((id) => twice.add(id)); return list; };
export function line(c) { // the words under a name
  const l = c.last; if (!l) return { text: c.friend === false ? 'ابدأ المحادثة' : 'ألقِ السلام', tone: 'green', none: true }; const mine = l.from === app.get().me.id;
  if (c.snaps) return { text: c.snaps > 1 ? plural(c.snaps, '', 'لقطتان جديدتان', 'لقطات جديدة', 'لقطة جديدة') : 'لقطة جديدة', tone: toneOf(l.kind === 'snap' ? l : { kind: 'snap', snap: {} }), fresh: true };
  if (l.kind === 'system') return { text: l.text, tone: 'green', none: true }; if (l.kind === 'call') return { text: l.meta.missed ? (mine ? 'لم يُرَدّ على مكالمتك' : 'مكالمة فائتة') : 'مكالمة', tone: l.meta.missed && !mine ? 'wine' : 'green', mine, open: true };
  if (c.unread) return { text: c.unread > 1 ? plural(c.unread, '', 'رسالتان جديدتان', 'رسائل جديدة', 'رسالة جديدة') : l.kind === 'text' ? l.text : 'رسالة جديدة', tone: 'green', fresh: true };
  if (canAgain(l, mine)) return { text: 'اضغط مطوّلًا للإعادة', tone: toneOf(l), open: true };
  if (l.kind === 'snap') return mine ? { text: { sent: 'تم الإرسال', got: 'تم التسليم', opened: 'تم الفتح' }[l.state] || 'تم الإرسال', tone: toneOf(l), mine, open: l.state === 'opened' } : { text: 'تم الاستلام', tone: toneOf(l), open: true };
  return { text: (l.who ? l.who + ': ' : '') + (l.text || ''), tone: 'green', mine, open: mine ? l.state === 'opened' : true };
}
function ChatRow({ c }) {
  const s = line(c), u = c.user, open = () => (c.fresh?.length ? openNew(c) : go('chat', { id: c.id })), here = app.use((x) => !!u && x.online.has(u.id)), /* the green dot follows them as they come and go */ act = () => pick([{ icon: <PiPushPinBold />, label: c.pinned ? 'إلغاء التثبيت' : 'تثبيت في الأعلى', do: () => tryIt(async () => { await put(`/api/chats/${c.id}`, { pinned: !c.pinned }); loadChats(); }) }, { icon: c.muted ? <PiBellBold /> : <PiBellSlashBold />, label: c.muted ? 'تشغيل الإشعارات' : 'كتم الإشعارات', do: () => tryIt(async () => { await put(`/api/chats/${c.id}`, { muted: !c.muted }); loadChats(); }) }, { icon: <PiTrashBold />, label: 'مسح المحادثة من عندي', danger: true, do: async () => { if (await ask('هل تريد مسح المحادثة؟', 'تُمسح من جهازك فقط، وتبقى لدى الطرف الآخر.', { ok: 'مسح', danger: true })) tryIt(async () => { await del(`/api/chats/${c.id}`); loadChats(); }); } }], c.name || u.name), h = useHold(() => { const list = again(c); if (list) go('snap', { list }); else act(); }, open);
  return <div role="button" tabIndex={0} className={cx('crow', s.fresh && 'fresh')} {...h} onKeyDown={(e) => e.key === 'Enter' && open()}><Avatar u={u || { id: c.id, name: c.name }} src={c.avatar && `/media/${c.avatar}`} icon={c.kind === 'group' ? <PiUsersThreeBold /> : undefined} s={56} ring={s.fresh ? 'story' : undefined} online={here} /><div className="crow-t"><b>{c.kind === 'group' ? <span className="name"><span>{c.name}</span></span> : <Name u={u} tag={false} />}{c.pinned && <PiPushPinFill className="mini" />}{c.muted && <PiBellSlashBold className="mini" />}</b><span className="crow-s">{!s.none && <State mine={s.mine} open={s.open} kind={s.tone} />}<span>{s.text}</span><i>•</i><time>{ago(c.last?.at || c.at)}</time></span></div>{c.streak > 0 ? <span className="fireno" title={c.ends ? 'تنتهي سلسلتكما الليلة' : undefined}><i>🔥</i><b>{c.streak}</b>{c.ends && <i>⌛</i>}</span> : c.lost ? <span className="fireno lost" title="انقطعت، ويمكنك استعادتها"><i>🔥</i><b>{c.lost}</b></span> : u?.host ? null : <IconBtn label="أرسل لقطة" cls="quick" onClick={(e) => { e.stopPropagation(); go('camera', { to: { key: (c.kind === 'dm' ? 'u' + u.id : 'g' + c.id), name: c.name || u.name } }); }}><PiCameraBold /></IconBtn>}</div>;
}
// how friends get here: a card while there is nobody, one line in the list while there are only one or two
function Pals({ few }) {
  const me = useMe(), send = () => share(`/u/${me.username}`, `أضفني على بلينك شات، اسم المستخدم: ${me.username}`), code = () => myQr(me), face = <i className="ringed"><PiUsersThreeBold /></i>;
  if (few) return <button className="pals few" onClick={() => pick([canBook && { icon: <PiAddressBookBold />, label: 'من جهات الاتصال', do: () => go('contacts') }, { icon: <PiShareNetworkBold />, label: 'أرسل رابطك', do: send }, { icon: <PiQrCodeBold />, label: 'رمزي', do: code }, { icon: <PiMagnifyingGlassBold />, label: 'ابحث باسم المستخدم', do: () => go('friends', { tab: 'add' }) }], 'أضف أصدقاءك')}>{face}<span><b>أين بقية أصدقائك؟</b><small>أرسل إليهم رابطك ليضيفوك</small></span><Fwd /></button>;
  return <section className="pals">{face}<div><b>بلينك أجمل مع أصدقائك</b><small>أرسل إليهم رابطك، أو دعهم يمسحون رمزك ليضيفوك.</small></div>{canBook && <Btn cls="wide" icon={<PiAddressBookBold />} onClick={() => go('contacts')}>من جهات الاتصال</Btn>}<div className="two"><Btn icon={<PiShareNetworkBold />} onClick={send}>أرسل رابطك</Btn><Btn cls="soft" icon={<PiQrCodeBold />} onClick={code}>رمزي</Btn></div></section>;
}
// two pages behind two words: the chats and nothing else, and the map of what is around. The gatherings (lamma.jsx) have the last place in the bar. The owner can have those two
// the other way round (state.js, lamBar), and without gatherings the map is in the bar
export const Chats = ({ here, live }) => { const swap = app.use(lamBar), at = app.use((s) => (s.config?.flags.lamma ? s.talk : 'chats')); return swap && at === 'map' ? <Around here={here} live={live} words={<TalkSeg />} /> : !swap && at === 'lamma' ? <Lammas here={here} /> : <Talks here={here} />; };
export const Last = ({ here, live }) => (app.use(lamBar) ? <Lammas here={here} alone /> : <Around here={here} live={live} />);
function Talks({ here }) {
  const { chats, reqs, pals } = app.use(), row = app.use(taleRow), [f, set] = useState('all'), news = (c) => c.unread || c.snaps, list = (chats || []).filter((c) => (f === 'new' ? news(c) : f === 'groups' ? c.kind === 'group' : true));
  return <><TabHead key="chats" title={app.get().config?.flags.lamma ? <TalkSeg /> : 'المحادثات'} news={() => { bus.emit('mates'); return Promise.all([loadChats(), loadReqs()]); }} /><div className="body pad chats">{row && <Mates here={here} />}{pals > 0 && <BookBar here={here} />}<NearOffer here={here} /><Chips value={f} onChange={set} items={[{ v: 'all', label: 'الكل' }, { v: 'new', label: 'غير مقروءة', n: (chats || []).filter(news).length }, { v: 'groups', label: 'المجموعات' }]} />
    {reqs > 0 && <button className="reqs" onClick={() => go('friends', { tab: 'got' })}><PiUserPlusBold /><b>{reqs === 1 ? 'لديك طلب صداقة' : `لديك ${plural(reqs, '', 'طلبا صداقة', 'طلبات صداقة', 'طلب صداقة')}`}</b><span>عرض</span></button>}
    {!chats ? <div className="center"><Spin big /></div> : list.length ? <div className="crows">{list.map((c) => <ChatRow key={c.id} c={c} />)}</div> : <Empty icon={<Talk />} title={f === 'new' ? 'لا جديد لديك' : f === 'groups' ? 'لا توجد لديك مجموعات' : 'محادثاتك تظهر هنا'} text={f === 'all' ? 'أضف أصدقاءك وابدأ المحادثة معهم.' : undefined}><Btn cls="small" icon={f === 'groups' ? <PiUsersThreeBold /> : <PiUserPlusBold />} onClick={() => (f === 'groups' ? newChat(true) : go('friends', { tab: 'add' }))}>{f === 'groups' ? 'مجموعة جديدة' : 'إضافة أصدقاء'}</Btn></Empty>}{f === 'all' && list.length > 0 && pals < 3 && <Pals few={pals > 0} />}</div><button className="fab" aria-label="محادثة جديدة" onClick={() => newChat()}><PiNotePencilBold /></button></>;
}
export const newChat = (group) => sheet((close) => <NewChat close={close} group={group} />, { tall: true });
function NewChat({ close, group }) {
  const [v, set] = useState([]), [name, setN] = useState(''), many = v.length > 1 || group, start = () => tryIt(async () => { const { users, chats } = split(v); if (!many) { if (chats[0]) { close(); go('chat', { id: chats[0] }); return; } const r = await api('/api/chats', { user: users[0] }); close(); go('chat', { id: r.id }); return; } if (!name.trim()) { toast('اكتب اسم المجموعة', 'bad'); return; } const r = await api('/api/chats', { name, users }); close(); loadChats(); go('chat', { id: r.id }); });
  return <div className="sharebox"><h3>{group ? 'مجموعة جديدة' : 'محادثة جديدة'}</h3><div className="sharelist"><PeoplePick value={v} onChange={set} groups={!group} /></div>{v.length > 0 && <div className="sharefoot">{many && <input className="in" placeholder="اسم المجموعة" value={name} maxLength={40} onChange={(e) => setN(e.target.value)} />}<Btn onClick={start}>{many ? `إنشاء مجموعة (${v.length + 1})` : 'ابدأ المحادثة'}</Btn></div>}</div>;
}
