import { useState } from 'react';
import { PiNotePencilBold, PiUsersThreeBold, PiUserPlusBold, PiBellSlashBold, PiPushPinFill, PiChatCircleDotsBold, PiBellBold, PiPushPinBold, PiTrashBold, PiCameraBold } from 'react-icons/pi';
import { api, del, put } from '../shared/api.js';
import { Avatar, Btn, Chips, Empty, IconBtn, Name, Spin, ask, pick, sheet, toast, tryIt, useHold } from '../shared/ui.jsx';
import { ago, cx } from '../shared/util.js';
import { app, loadChats, loadReqs } from './state.js';
import { go } from './nav.jsx';
import { TabHead } from './bits.jsx';
import { PeoplePick, split } from './share.jsx';

// the arrow is mine, the B box is theirs; filled = not opened yet, outline = opened; wine = photo, gold = video, green = chat
export const State = ({ mine, open, kind, s = 22 }) => <svg className={cx('state', kind)} width={s} height={s} viewBox="0 0 24 24" aria-hidden="true">{mine ? <path d="M4.2 3.6L21 12L4.2 20.4L8 12Z" fill={open ? 'none' : 'currentColor'} stroke="currentColor" strokeWidth="2" strokeLinejoin="round" /> : <><rect x="2.6" y="2.6" width="18.8" height="18.8" rx="5" fill={open ? 'none' : 'currentColor'} stroke="currentColor" strokeWidth="2" /><path d="M9 7.4H12.8A2.2 2.2 0 0 1 12.8 11.8H9ZM9 11.8H13.4A2.4 2.4 0 0 1 13.4 16.6H9Z" fill="none" stroke={open ? 'currentColor' : 'var(--card)'} strokeWidth="1.9" strokeLinejoin="round" /></>}</svg>;
export const toneOf = (m) => (m?.kind === 'snap' ? (m.snap?.video ? 'gold' : 'wine') : 'green');
export function line(c) { // the words under a name
  const l = c.last; if (!l) return { text: c.friend === false ? 'ابدأ المحادثة' : 'قل السلام عليكم', tone: 'green', none: true }; const mine = l.from === app.get().me.id;
  if (c.snaps) return { text: c.snaps > 1 ? `${c.snaps} لقطات جديدة` : 'لقطة جديدة', tone: toneOf(l.kind === 'snap' ? l : { kind: 'snap', snap: {} }), fresh: true };
  if (l.kind === 'system') return { text: l.text, tone: 'green', none: true }; if (l.kind === 'call') return { text: l.meta.missed ? (mine ? 'ما ردوا على مكالمتك' : 'مكالمة فائتة') : 'مكالمة', tone: l.meta.missed && !mine ? 'wine' : 'green', mine, open: true };
  if (c.unread) return { text: c.unread > 1 ? `${c.unread} رسائل جديدة` : l.kind === 'text' ? l.text : 'رسالة جديدة', tone: 'green', fresh: true };
  if (l.kind === 'snap') return mine ? { text: { sent: 'تم الإرسال', got: 'تم التسليم', opened: 'تم الفتح' }[l.state] || 'تم الإرسال', tone: toneOf(l), mine, open: l.state === 'opened' } : { text: 'تم الاستلام', tone: toneOf(l), open: true };
  return { text: (l.who ? l.who + ': ' : '') + (l.text || ''), tone: 'green', mine, open: mine ? l.state === 'opened' : true };
}
function ChatRow({ c }) {
  const s = line(c), u = c.user, act = () => pick([{ icon: <PiPushPinBold />, label: c.pinned ? 'إلغاء التثبيت' : 'تثبيت في الأعلى', do: () => tryIt(async () => { await put(`/api/chats/${c.id}`, { pinned: !c.pinned }); loadChats(); }) }, { icon: c.muted ? <PiBellBold /> : <PiBellSlashBold />, label: c.muted ? 'تشغيل التنبيهات' : 'كتم التنبيهات', do: () => tryIt(async () => { await put(`/api/chats/${c.id}`, { muted: !c.muted }); loadChats(); }) }, { icon: <PiTrashBold />, label: 'مسح المحادثة من عندي', danger: true, do: async () => { if (await ask('مسح المحادثة؟', 'تنمسح من جهازك فقط، وتبقى عند الطرف الثاني.', { ok: 'مسح', danger: true })) tryIt(async () => { await del(`/api/chats/${c.id}`); loadChats(); }); } }], c.name || u.name), h = useHold(act, () => go('chat', { id: c.id }));
  return <div role="button" tabIndex={0} className={cx('crow', s.fresh && 'fresh')} {...h} onKeyDown={(e) => e.key === 'Enter' && go('chat', { id: c.id })}><Avatar u={u || { id: c.id, name: c.name }} src={c.avatar && `/media/${c.avatar}`} icon={c.kind === 'group' ? <PiUsersThreeBold /> : undefined} s={54} ring={s.fresh ? 'story' : 'wine'} online={c.online} /><div className="crow-t"><b>{c.kind === 'group' ? <span className="name"><span>{c.name}</span></span> : <Name u={u} tag={false} />}{c.pinned && <PiPushPinFill className="mini" />}{c.muted && <PiBellSlashBold className="mini" />}</b><span className="crow-s">{!s.none && <State mine={s.mine} open={s.open} kind={s.tone} />}<span>{s.text}</span><i>•</i><time>{ago(c.last?.at || c.at)}</time></span></div>{c.streak > 0 ? <span className="fireno">🔥 <b>{c.streak}</b></span> : c.lost ? <span className="fireno lost">⌛ <b>{c.lost}</b></span> : <IconBtn label="أرسل لقطة" cls="quick" onClick={(e) => { e.stopPropagation(); go('camera', { to: { key: (c.kind === 'dm' ? 'u' + u.id : 'g' + c.id), name: c.name || u.name } }); }}><PiCameraBold /></IconBtn>}</div>;
}
export function Chats() {
  const { chats, reqs } = app.use(), [f, set] = useState('all'), list = (chats || []).filter((c) => (f === 'new' ? c.unread || c.snaps : f === 'groups' ? c.kind === 'group' : true));
  return <><TabHead title="المحادثات" news={() => Promise.all([loadChats(), loadReqs()])} /><div className="body pad chats"><Chips value={f} onChange={set} items={[{ v: 'all', label: 'الكل' }, { v: 'new', label: 'غير مقروء' }, { v: 'groups', label: 'المجموعات' }]} />
    {reqs > 0 && <button className="reqs" onClick={() => go('friends', { tab: 'got' })}><PiUserPlusBold /><b>{reqs === 1 ? 'عندك طلب صداقة' : `عندك ${reqs} طلبات صداقة`}</b><span>عرض</span></button>}
    {!chats ? <div className="center"><Spin big /></div> : list.length ? list.map((c) => <ChatRow key={c.id} c={c} />) : <Empty icon={<PiChatCircleDotsBold />} title={f === 'new' ? 'ما عندك شي جديد' : f === 'groups' ? 'ما عندك مجموعات' : 'محادثاتك تظهر هنا'} text={f === 'all' ? 'أضف أصدقاءك وابدأ معهم.' : undefined}><Btn cls="small" icon={f === 'groups' ? <PiUsersThreeBold /> : <PiUserPlusBold />} onClick={() => (f === 'groups' ? newChat(true) : go('friends', { tab: 'add' }))}>{f === 'groups' ? 'مجموعة جديدة' : 'إضافة أصدقاء'}</Btn></Empty>}</div><button className="fab" aria-label="محادثة جديدة" onClick={() => newChat()}><PiNotePencilBold /></button></>;
}
export const newChat = (group) => sheet((close) => <NewChat close={close} group={group} />, { tall: true });
function NewChat({ close, group }) {
  const [v, set] = useState([]), [name, setN] = useState(''), many = v.length > 1 || group, start = () => tryIt(async () => { const { users, chats } = split(v); if (!many) { if (chats[0]) { close(); go('chat', { id: chats[0] }); return; } const r = await api('/api/chats', { user: users[0] }); close(); go('chat', { id: r.id }); return; } if (!name.trim()) { toast('اكتب اسم المجموعة', 'bad'); return; } const r = await api('/api/chats', { name, users }); close(); loadChats(); go('chat', { id: r.id }); });
  return <div className="sharebox"><h3>{group ? 'مجموعة جديدة' : 'محادثة جديدة'}</h3><div className="sharelist"><PeoplePick value={v} onChange={set} groups={!group} /></div>{v.length > 0 && <div className="sharefoot">{many && <input className="in" placeholder="اسم المجموعة" value={name} maxLength={40} onChange={(e) => setN(e.target.value)} />}<Btn onClick={start}>{many ? `إنشاء مجموعة (${v.length + 1})` : 'ابدأ المحادثة'}</Btn></div>}</div>;
}
