import { useMemo, useState } from 'react';
import { PiCheckBold, PiLinkBold, PiMagnifyingGlassBold, PiShareNetworkBold, PiUsersThreeBold } from 'react-icons/pi';
import { api } from '../shared/api.js';
import { Arrow, Avatar, Btn, Empty, Name, Wait, oops, recall, sheet, toast, tryIt, useLoad } from '../shared/ui.jsx';
import { copy, cx, plural } from '../shared/util.js';
import { app, useMe } from './state.js';
import { share } from './bits.jsx';

const norm = (s) => String(s || '').toLowerCase().replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي');
export function usePeople() { // friends first by how close, then groups
  const q = useLoad('friends', () => api('/api/friends')), chats = app.use((s) => s.chats) || [], groups = chats.filter((c) => c.kind === 'group'); return { q, friends: q.d?.friends || [], groups };
}
export function PeoplePick({ value, onChange, groups: withGroups = true, max = 60, onFull, skip }) { // skip: who is not offered, as they are there already
  const { q, friends: all, groups } = usePeople(), friends = skip ? all.filter((u) => !skip.includes(u.id)) : all, [s, set] = useState(''), f = (x) => !s || norm(x).includes(norm(s)); const flip = (k) => onChange(value.includes(k) ? value.filter((x) => x !== k) : value.length < max ? [...value, k] : (onFull?.(), value));
  const recent = useMemo(() => { const c = (app.get().chats || []).filter((x) => x.kind === 'dm' && x.friend).slice(0, 6).map((x) => x.user.id); return new Map(c.map((x, i) => [x, i])); }, []); const L = [...friends].sort((a, b) => (recent.get(a.id) ?? 99) - (recent.get(b.id) ?? 99));
  if (skip && all.length && !friends.length && !(withGroups && groups.length)) return null; // all of them are there
  return <><div className="findw"><PiMagnifyingGlassBold /><input className="in find" type="search" placeholder="بحث" aria-label="ابحث في أصدقائك" value={s} onChange={(e) => set(e.target.value)} /></div><Wait q={q}>{() => (friends.length || groups.length ? <div className="ppl">{withGroups && groups.filter((g) => f(g.name)).map((g) => <PickRow key={'g' + g.id} on={value.includes('g' + g.id)} onClick={() => flip('g' + g.id)} av={<Avatar src={g.avatar && `/media/${g.avatar}`} u={{ id: g.id, name: g.name }} icon={<PiUsersThreeBold />} s={44} />} name={g.name} sub={plural(g.size, 'عضو واحد', 'عضوان', 'أعضاء', 'عضوًا')} />)}{L.filter((u) => f(u.name + ' ' + u.username)).map((u) => <PickRow key={u.id} on={value.includes('u' + u.id)} onClick={() => flip('u' + u.id)} av={<Avatar u={u} s={44} />} name={<Name u={u} />} sub={u.rel.streak ? `🔥 ${u.rel.streak}` : u.username} />)}</div> : <Empty icon={<PiUsersThreeBold />} title="لا أصدقاء لديك بعد" text="أضف أصدقاءك أولًا وسيظهرون هنا." />)}</Wait></>;
}
export const PickRow = ({ on, onClick, av, name, sub }) => <button type="button" className={cx('prow', on && 'on')} role="checkbox" aria-checked={on} onClick={onClick}>{av}<span className="prow-t"><b>{name}</b>{sub && <small>{sub}</small>}</span><i className="tick">{on && <PiCheckBold />}</i></button>;
// «أعز الأصدقاء» are those whom one has given a star, and what is sent to them goes to nobody else. Whoever has none yet, or wants others, chooses them here; it answers with their number
export const pickBest = () => sheet((close) => <Best close={close} />, { tall: true });
function Best({ close }) {
  const me = useMe(), { q, friends } = usePeople(), had = friends.filter((u) => u.rel.best).map((u) => 'u' + u.id), [v, set] = useState(null), [busy, setB] = useState(false), now = v || had;
  const full = () => (me.plus ? toast('وصلت الحد: 20', 'bad') : oops({ code: 'plus', message: 'الحد 8 من أعز الأصدقاء، ويصبح 20 مع PLUS' })), star = (k, on) => api(`/api/friends/${k.slice(1)}/best`, { on });
  const save = async () => { setB(true); const ok = await tryIt(async () => { for (const k of had) if (!now.includes(k)) await star(k, false); for (const k of now) if (!had.includes(k)) await star(k, true); await q.reload(); return true; }); setB(false); if (ok) close(now.length); };
  return <div className="sharebox"><h3>أعز الأصدقاء</h3><div className="sharelist"><PeoplePick value={now} groups={false} max={me.plus ? 20 : 8} onFull={full} onChange={set} /></div>{friends.length > 0 && <div className="sharefoot"><Btn disabled={!v || (!had.length && !now.length)} busy={busy} onClick={save}>تم{now.length > 0 && ` (${now.length})`}</Btn></div>}</div>;
}
/** Is there anybody it would go to? If nobody has a star yet, they are chosen now. list: the friends, where the page has them already */
export async function bestReady(list) { const l = list || (await api('/api/friends').catch(() => recall('friends')))?.friends; return !l || l.some((u) => u.rel.best) || !!(await pickBest()); }
export const split = (v) => ({ users: v.filter((x) => x[0] === 'u').map((x) => +x.slice(1)), chats: v.filter((x) => x[0] === 'g').map((x) => +x.slice(1)) });
export const openShare = (o) => sheet((close) => <Share o={o} close={close} />, { tall: true });
function Share({ o, close }) {
  const [v, set] = useState([]), [note, setNote] = useState(''), send = () => tryIt(async () => { const r = await api('/api/share', { kind: o.kind, ref: o.ref, body: note.trim() || undefined, ...split(v) }); close(); toast(`أُرسل إلى ${r.sent}`); });
  return <div className="sharebox"><h3>مشاركة</h3>{o.url && <div className="two"><Btn cls="soft small" icon={<PiLinkBold />} onClick={async () => { const u = new URL(o.url, location.origin).href; toast((await copy(u)) ? 'تم نسخ الرابط' : u); }}>نسخ الرابط</Btn><Btn cls="soft small" icon={<PiShareNetworkBold />} onClick={() => share(o.url, o.text)}>خارج التطبيق</Btn></div>}<div className="sharelist"><PeoplePick value={v} onChange={set} /></div>{v.length > 0 && <div className="sharefoot"><input className="in" placeholder="أضف رسالة" value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} /><Btn icon={<Arrow />} onClick={send}>إرسال ({v.length})</Btn></div>}</div>;
}
