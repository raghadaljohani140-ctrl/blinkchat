// Comments, the way Snapchat shows them: a sheet over the lower two thirds while the video goes on above it. An answer hangs under the comment it
// answers, each of them can have a heart, and the line to write on stays at the foot.
import { EN } from '../shared/lang.js';
import { useMemo, useRef, useState } from 'react';
import { PiArrowBendUpRightBold, PiAtBold, PiChatCircleDotsFill, PiCopyBold, PiFlagBold, PiHeartBold, PiHeartFill, PiSmileyBold, PiTrashBold, PiUserBold, PiXBold } from 'react-icons/pi';
import { Fwd } from '../shared/side.jsx';
import { api, del } from '../shared/api.js';
import { Arrow, Avatar, Empty, IconBtn, Name, Spin, closeSheets, keyed, oops, pick, sheet, toast, tryIt, useHold, useInfinite, useLoad } from '../shared/ui.jsx';
import { ago, buzz, copy, cx, n, plural, uid } from '../shared/util.js';
import { me, useMe } from './state.js';
import { go } from './nav.jsx';
import { Words } from './bits.jsx';
import { useTurns } from './touch.jsx';
import { reportSheet } from './report.jsx';

const EMOJI = '😂 ❤️ 😍 🔥 👏 🙏 😭 👍 🥰 😅 🤲 😮 💔 🌹 🫶 🇸🇦'.split(' '), since = (t) => ago(t).replace(EN ? ' ago' : 'منذ ', ''), many = (x) => `عرض ${plural(x, 'رد واحد', 'ردّان', 'ردود', 'ردًا')}`;
export function openTalk(s, change) { change({ news: undefined }); return sheet(() => <Talk s={s} change={change} />, { cls: 'talksheet' }); }

function Line({ x, act, small, open }) {
  const on = !!x.liked, k = useTurns(on), hold = useHold(() => act.menu(x), () => act.answer(x)), who = () => act.who(x.user);
  return <div className={cx('cm', small && 'cm-sub', x.wait && 'cm-wait')}><Avatar u={x.user} s={small ? 30 : 40} onClick={who} />
    <div className="cm-b"><span className="cm-n"><button onClick={who}><b><Name u={x.user} tag={false} /></b><Fwd /></button><small>{since(x.at)}</small>{x.host && <em>صاحبها</em>}</span><p {...hold}><Words text={x.body} /></p>
      {!x.wait && <span className="cm-a"><button onClick={() => act.answer(x)}><PiArrowBendUpRightBold />رد</button>{!small && x.replies > 0 && <button className="cm-m" aria-expanded={!!open} onClick={() => act.more(x)}>{open ? 'إخفاء الردود' : many(x.replies)}</button>}</span>}</div>
    <button className="cm-h" aria-label="إعجاب بالتعليق" aria-pressed={on} disabled={x.wait} onClick={() => act.heart(x)}><span className="hb">{on ? <PiHeartFill key={k} className={cx('red', k > 0 && 'jump')} /> : <PiHeartBold />}</span><small>{x.likes > 0 && n(x.likes)}</small></button></div>;
}
function Talk({ s, change }) {
  const q = useInfinite((off) => api(`/api/stories/${s.id}/comments?off=${off}`), 'talk' + s.id), [kids, setK] = useState({}), [to, setTo] = useState(null), [txt, setT] = useState(''), [emo, setE] = useState(false), inp = useRef(), box = useRef(), turn = useRef(new Map()), my = useMe(), shut = q.extra?.open === false, owner = q.extra?.owner;
  const kid = (id, f) => setK((o) => ({ ...o, [id]: f(o[id] || { open: false, list: null }) })), each = (f) => { q.set((l) => l.map(f)); setK((o) => Object.fromEntries(Object.entries(o).map(([i, x]) => [i, { ...x, list: x.list && x.list.map(f) }]))); };
  const load = async (id) => { const r = await api(`/api/comments/${id}/replies`); kid(id, (x) => ({ ...x, list: r.list })); q.set((l) => l.map((y) => (y.id === id ? { ...y, replies: r.list.length } : y))); };
  const act = {
    who: (u) => { closeSheets(); go('user', { name: u.username }); },
    answer: (x) => { setTo(x); setE(false); if (x.to && !x.mine) setT((t) => t || `@${x.user.username} `); inp.current?.focus(); },
    more: (x) => { const k = kids[x.id]; buzz(); kid(x.id, (o) => ({ ...o, open: !o.open })); if (!k?.open) load(x.id).catch(oops); },
    heart: async (x) => { const on = !x.liked, mine = {}, put = (liked, likes) => each((y) => (y.id === x.id ? { ...y, liked, likes } : y)); turn.current.set(x.id, mine); buzz(on ? 'firm' : ''); put(on, Math.max(0, x.likes + (on ? 1 : -1))); try { const r = await api(`/api/comments/${x.id}/like`, { on }); if (turn.current.get(x.id) === mine) put(r.liked, r.likes); } catch (e) { if (turn.current.get(x.id) === mine) put(x.liked, x.likes); oops(e); } },
    menu: (x) => !x.wait && pick([!shut && { icon: <PiArrowBendUpRightBold />, label: 'رد', do: () => act.answer(x) }, { icon: <PiCopyBold />, label: 'نسخ', do: async () => toast((await copy(x.body)) ? 'تم النسخ' : 'تعذّر النسخ') }, { icon: <PiUserBold />, label: `ملف ${x.user.name}`, do: () => act.who(x.user) },
      (x.mine || owner) && { icon: <PiTrashBold />, label: 'حذف التعليق', danger: true, do: () => tryIt(async () => { const r = await del(`/api/comments/${x.id}`); if (x.to) { kid(x.to, (o) => ({ ...o, list: o.list?.filter((y) => y.id !== x.id) || null })); q.set((l) => l.map((y) => (y.id === x.to ? { ...y, replies: Math.max(0, (y.replies || 1) - 1) } : y))); } else q.set((l) => l.filter((y) => y.id !== x.id)); change({ comments: r.comments }); }) }, !x.mine && { icon: <PiFlagBold />, label: 'إبلاغ عن التعليق', danger: true, do: () => reportSheet('comment', x.id) }]),
  };
  const send = async (e) => { // it stands there at once, a little paler until the server has it
    e?.preventDefault?.(); const body = txt.trim(); if (!body) return; const a = to, top = a ? a.to || a.id : 0, x = { id: 'w' + uid(), user: my, body, at: Date.now(), mine: true, likes: 0, wait: true, host: my.id === s.user.id || undefined, to: top || undefined }, whole = !!kids[top]?.list; setT(''); setTo(null); setE(false); buzz();
    const swap = (y) => { const f = (l) => (y ? l.map((z) => (z.id === x.id ? y : z)) : l.filter((z) => z.id !== x.id)); if (top) kid(top, (o) => ({ ...o, list: o.list && f(o.list) })); else q.set(f); }; if (top) kid(top, (o) => ({ open: true, list: [...(o.list || []), x] })); else { q.set((l) => [x, ...l]); box.current?.scrollTo({ top: 0, behavior: 'smooth' }); }
    try { const r = await api(`/api/stories/${s.id}/comments`, { body, to: a?.id }); swap(r.comment); change({ comments: r.comments }); if (top) { if (whole) q.set((l) => l.map((y) => (y.id === top ? { ...y, replies: (y.replies || 0) + 1 } : y))); else load(top).catch(() => {}); } } catch (err) { swap(null); setT(body); setTo(a); oops(err); }
  };
  // «@» and the letters after it: whoever is talking here first, then my friends
  const asked = /(?:^|\s)@([a-zA-Z0-9._]*)$/.exec(txt), fr = useLoad('friends', () => api('/api/friends'), { skip: !asked }), people = useMemo(() => { if (!asked) return []; const k = asked[1].toLowerCase(), m = new Map(); for (const u of [...q.list.map((x) => x.user), ...Object.values(kids).flatMap((x) => (x.list || []).map((y) => y.user)), s.user, ...(fr.d?.friends || [])]) if (u.id !== me()?.id && !m.has(u.id) && (!k || u.username.toLowerCase().startsWith(k) || u.name.toLowerCase().includes(k))) m.set(u.id, u); return [...m.values()].slice(0, 12); }, [asked?.[1], !!asked, fr.d, q.list, kids]);
  const add = (v) => { setT((t) => (t + v).slice(0, 300)); inp.current?.focus(); }, call = (u) => { setT((t) => t.replace(/@[a-zA-Z0-9._]*$/, `@${u.username} `)); inp.current?.focus(); };
  return <><h3 className="cm-t">التعليقات</h3><div className="cm-l" ref={box}>{q.first ? <div className="center"><Spin big /></div> : q.list.length ? q.list.map((x) => { const k = kids[x.id]; return <div key={x.id} className="cm-g"><Line x={x} act={act} open={k?.open} />{k?.open && <div className="cm-k">{k.list ? k.list.map((y) => <Line key={y.id} x={y} act={act} small />) : <Spin />}</div>}</div>; }) : <Empty icon={<PiChatCircleDotsFill />} title={q.e?.message || (shut ? 'التعليقات مقفلة' : 'لا توجد تعليقات بعد')} text={shut || q.e ? undefined : 'اكتب أول تعليق.'} act={shut || q.e ? undefined : () => inp.current?.focus()} />}{q.end}</div>
    {shut ? q.list.length > 0 && <p className="cm-shut">التعليقات مقفلة</p> : <form className="cm-f" onSubmit={send}>{to && <div className="cm-to"><span>رد على <b>{to.user.name}</b></span><IconBtn label="إلغاء الرد" type="button" {...keyed(() => setTo(null))}><PiXBold /></IconBtn></div>}{people.length > 0 && <div className="cm-at">{people.map((u) => <button key={u.id} type="button" {...keyed(() => call(u))}><Avatar u={u} s={34} /><span><b>{u.name}</b><small className="ltr">@{u.username}</small></span></button>)}</div>}{emo && <div className="cm-e">{EMOJI.map((x) => <button key={x} type="button" {...keyed(() => add(x))}>{x}</button>)}</div>}
      <div className="cm-w"><Avatar u={my} s={40} /><span className="cm-p"><input ref={inp} value={txt} onChange={(e) => setT(e.target.value)} placeholder={to ? `ردّ على ${to.user.name}...` : 'أضف تعليقًا...'} aria-label="اكتب تعليقًا" maxLength={300} enterKeyHint="send" autoComplete="off" /><button type="button" aria-label="رموز تعبيرية" className={cx(emo && 'on')} {...keyed(() => setE((x) => !x))}><PiSmileyBold /></button><button type="button" aria-label="الإشارة إلى شخص" {...keyed(() => add(!txt || /\s$/.test(txt) ? '@' : ' @'))}><PiAtBold /></button></span><button type="button" className="cm-s" aria-label="إرسال" disabled={!txt.trim()} {...keyed(send)}><Arrow /></button></div></form>}</>;
}
