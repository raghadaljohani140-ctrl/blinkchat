// «لمّة»: one camera for a gathering, behind the second word of the chats section. As long as it is shut, all there is of a shot is a face of ours that sleeps, in the colour of
// whoever took it, and everybody sees only their own ones in it; at its hour the eyes open, for everybody at once, and the film of the evening begins (film.jsx).
import { useEffect, useMemo, useRef, useState } from 'react';
import { PiCalendarBlankBold, PiCameraBold, PiCheckBold, PiClockBold, PiCopyBold, PiDotsThreeBold, PiDownloadSimpleBold, PiEyeBold, PiEyeSlashBold, PiFlagBold, PiHashBold, PiLockOpenBold, PiPencilSimpleBold, PiPlayFill, PiPlusBold, PiShareNetworkBold, PiSignOutBold, PiTrashBold, PiUserBold, PiUserPlusBold, PiUserMinusBold, PiUsersThreeFill, PiVideoCameraFill, PiXBold } from 'react-icons/pi';
import { api, del, media, put as patch } from '../shared/api.js';
import { Arrow, BODY, Avatar, Back, Btn, Chips, Empty, Eyes, IconBtn, Name, Qr, Row, Seg, Spin, ask, oops, pick, recall, remember, sheet, toast, tryIt } from '../shared/ui.jsx';
import { EN } from '../shared/lang.js';
import { Fwd } from '../shared/side.jsx';
import { DAY, HOUR, MIN, buzz, cap, clock, copy, cx, date, plural } from '../shared/util.js';
import { app, bus, lamBar, lammaNews, loadLammas, me, playNote } from './state.js';
import { back, go, leave as slip } from './nav.jsx';
import { Shot, TabHead, Thumb, Under, share, wide } from './bits.jsx';
import { PeoplePick, split } from './share.jsx';
import { useFinger } from './story.jsx';
import { reportSheet } from './report.jsx';
import { usePeek } from './peek.js';
import { soundFile } from './tune.js';
import { box } from './lammabox.js';
import { fxCss } from './fx.js';

const HUES = ['#ffb27a', '#d9c2f7', '#8ccb8a', '#bfe0f7', '#ffd36b', '#f7a9c4']; // whose shot it is, as long as nobody sees it
export const hueOf = (id) => HUES[(id || 0) % HUES.length];
const dayNo = (t) => Math.floor((t + 3 * HOUR) / DAY), WEEK = ['الخميس', 'الجمعة', 'السبت', 'الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء']; // the first of January 1970 was a Thursday
/** When it opens, as one says it. The hours after midnight still belong to the night before them. */
export function hourOf(t) { const d = dayNo(t) - dayNo(Date.now()), h = Math.floor(((t + 3 * HOUR) % DAY) / HOUR), c = clock(t); if ((d === 1 && h < 4) || (d === 0 && h >= 18)) return `الليلة ${c}`; return d === 0 ? `اليوم ${c}` : d === 1 ? `غدًا ${c}` : d > 1 && d < 7 ? `${WEEK[dayNo(t) % 7]} ${c}` : `${date(t)} ${c}`; }
export const shotsWord = (k) => plural(k, 'لقطة واحدة', 'لقطتان', 'لقطات', 'لقطة');
const two = (x) => String(x).padStart(2, '0');
export function Count({ to, zero }) { // how long it still takes, down to the second
  const [now, set] = useState(Date.now()), end = useRef(zero); end.current = zero; useEffect(() => { const t = setInterval(() => set(Date.now()), 1000); return () => clearInterval(t); }, []); const ms = Math.max(0, to - now), over = ms === 0; useEffect(() => { if (over) end.current?.(); }, [over]);
  const s = Math.ceil(ms / 1000), d = Math.floor(s / 86400), h = Math.floor(s / 3600) % 24; return <span className={cx('lamt', d > 0 && 'far')} role="timer">{d > 0 ? <em>{EN ? `${d}d${h > 0 ? ` ${h}h` : ''}` : `${plural(d, 'يوم', 'يومان', 'أيام', 'يومًا')}${h > 0 ? ` و${plural(h, 'ساعة', 'ساعتان', 'ساعات', 'ساعة')}` : ''}`}</em> : <bdi dir="ltr">{two(h)}:{two(Math.floor(s / 60) % 60)}:{two(s % 60)}</bdi>}</span>;
}
const Faces = ({ list, n, s = 30 }) => <span className="lamf">{list.slice(0, 5).map((u) => <Avatar key={u.id} u={u} s={s} />)}{n > 5 && <b><bdi dir="ltr">+{n - 5}</bdi></b>}</span>;

bus.on('lamma', (e) => { if (e.what === 'open' && !document.querySelector('.layer:not(.bye) .lam')) setTimeout(() => { const l = app.get().lammas?.find((x) => x.id === e.id); if (l?.n) toast(`فُتحت لمّة «${l.name}»`); }, 900); }); // somewhere else in the app at its hour

// ---- the two words above the chats, and the page of the gatherings. alone: it is a section of its own
export const TalkSeg = () => { const at = app.use((s) => s.talk), news = app.use((s) => lammaNews(s.lammas)), two = app.use(lamBar) ? { v: 'map', label: 'الخريطة' } : { v: 'lamma', label: 'لمّة', dot: news && at !== 'lamma' }; return <Seg cls="quiet pairw" value={at === two.v ? at : 'chats'} onChange={(v) => app.set({ talk: v })} items={[{ v: 'chats', label: 'المحادثات' }, two]} />; };
// as the owner drew it: a picture with a waving edge to begin a new one, then my own, those of my friends, and at last whoever calls me
const WAVE = 'M0 .13Q0 .045 .06 .045C.2 .045 .33 .115 .5 .11C.68 .105 .8 .01 .92 .005Q1 0 1 .09V.92Q1 .985 .94 .985C.82 1 .7 .97 .5 .962C.33 .955 .2 .965 .06 .965Q0 .965 0 .88Z', PICS = ['/art/lamma-1.jpg', ...['palms', 'city', 'arch', 'camel', 'canyon', 'moon'].map((x) => `/art/cover-${x}.jpg`)];
const Hero = () => <section className="lhero"><svg width="0" height="0" aria-hidden="true"><clipPath id="lwave" clipPathUnits="objectBoundingBox"><path d={WAVE} /></clipPath></svg><span className="lhero-p" /><i className="lhero-r" dir="ltr" aria-hidden="true"><u />REC</i><i className="lhero-c" aria-hidden="true" />
  <div className="lhero-t"><svg viewBox="0 0 44 34" aria-hidden="true"><path d="M5 29 17 27M13 15l9 6M29 4l2 11" /></svg><h2>أنشئ لمّة..<br />وصوّر ذكرياتك مع من تحب</h2><div><Btn icon={<PiPlusBold />} onClick={() => { newLamma(); }}>إنشاء لمّة</Btn><Btn cls="soft" onClick={() => { byCode(); }}>لدي رمز</Btn></div></div></section>;
function Tile({ l, big }) {
  const f = l.opened && l.face?.[0], k = big ? 4 : 3; return <section className={cx('ltile', big && 'big')} {...tap(() => go('lamma', { id: l.id }))}>{f ? <Thumb m={f.media} fx={f.fx} overlay={f.overlay} /> : <span className="thumb"><img src={PICS[l.id % PICS.length]} alt="" /></span>}
    {l.opened ? <span className="ltile-s">{big && 'مكتملة'}<PiCheckBold /></span> : <span className="ltile-s on"><Eyes /><Count to={l.opens} zero={() => setTimeout(loadLammas, 400)} /></span>}
    {l.opened ? l.n > 0 && <i className="ltile-v"><PiVideoCameraFill />{!l.seen && <u title="جديدة" />}</i> : <button className="ltile-v cam_" aria-label="التقط" onClick={(e) => { e.stopPropagation(); shoot(l); }}><PiCameraBold /></button>}
    <div className="ltile-t"><b>{l.name}</b><div><span className="lamf">{l.people.slice(0, k).map((u) => <Avatar key={u.id} u={u} s={big ? 34 : 28} />)}{l.size > k && <b><bdi dir="ltr">+{l.size - k}</bdi></b>}</span>{big ? l.opened ? l.n > 0 && <em><PiPlayFill />{shotsWord(l.n)}</em> : <em>{cap(hourOf(l.opens))}</em> : null}</div></div></section>;
}
function Part({ icon, title, list, big }) { // the first ones, and with «عرض الكل» every one of them
  const [all, set] = useState(false), n = big ? 1 : 2, more = list.length > n; return <><div className="lpart"><h2>{icon}{title}</h2>{more && <button onClick={() => set(!all)}>{all ? 'عرض أقل' : 'عرض الكل'}<Fwd /></button>}</div><div className={cx('ltiles', big && 'big')}>{(all ? list : list.slice(0, n)).map((l) => <Tile key={l.id} l={l} big={big} />)}</div></>;
}
const Called = ({ l }) => <section className="linv" {...tap(() => go('lamma', { id: l.id }))}><img src={PICS[l.id % PICS.length]} alt="" /><div><b>دعوة لمّة جديدة</b><small>{`من ${(l.asker || l.by).name}`}</small><small><PiCalendarBlankBold />{l.opened ? 'فُتحت' : cap(hourOf(l.opens))}</small></div><Btn>عرض الدعوة</Btn></section>;
function Page({ l }) {
  const mine = l.filter((x) => x.in && x.mine), theirs = l.filter((x) => x.in && !x.mine), calls = l.filter((x) => !x.in);
  return <><Hero />{mine.length > 0 && <Part icon={<Eyes open />} title="لمّتي" list={mine} big />}{theirs.length > 0 && <Part icon={<PiUsersThreeFill />} title="لمّات الأصدقاء" list={theirs} big={theirs.length === 1 && !mine.length} />}{calls.map((x) => <Called key={x.id} l={x} />)}{!l.length && <div className="lnone"><Eyes /></div>}</>;
}
const Title = () => <div className="ltitle"><h1>لمّة<Eyes open /></h1><small>وثّق أجمل مناسباتك</small></div>;
export function Lammas({ here, alone }) {
  const fresh = app.use((s) => s.config?.flags.lamlook);
  const l = app.use((s) => s.lammas), calls = (l || []).filter((x) => !x.in), shut = (l || []).filter((x) => x.in && !x.opened), open = (l || []).filter((x) => x.in && x.opened); useEffect(() => { if (here) loadLammas(); }, [here]);
  return <><TabHead key="lamma" title={!alone ? <TalkSeg /> : fresh ? <Title /> : 'لمّة'} news={loadLammas} /><div className="body pad lams">{!l ? <div className="center"><Spin big /></div> : fresh ? <Page l={l} /> : !l.length ? <div className="lam0"><Eyes /><h2>كاميرا واحدة لكل من معك</h2><Btn cls="wide" icon={<PiPlusBold />} onClick={() => { newLamma(); }}>لمّة جديدة</Btn><Btn cls="soft wide" icon={<PiHashBold />} onClick={() => { byCode(); }}>الدخول برمز</Btn></div>
    : <><div className="two"><Btn icon={<PiPlusBold />} onClick={() => { newLamma(); }}>لمّة جديدة</Btn><Btn cls="soft" icon={<PiHashBold />} onClick={() => { byCode(); }}>الدخول برمز</Btn></div>{calls.map((x) => <Call key={x.id} l={x} />)}{shut.map((x) => <Shut key={x.id} l={x} />)}{open.length > 0 && <div className="lamo">{open.map((x) => <Opened key={x.id} l={x} />)}</div>}</>}</div></>;
}
const tap = (fn) => ({ role: 'button', tabIndex: 0, onClick: fn, onKeyDown: (e) => e.key === 'Enter' && fn() });
function Call({ l }) {
  return <section className="lamcall"><button className="lamcall-t" onClick={() => go('lamma', { id: l.id })}><Avatar u={l.asker || l.by} s={54} ring="story" /><span><small>{(l.asker || l.by).name} يدعوك</small><b>{l.name}</b><small>{l.opened ? 'فُتحت' : cap(hourOf(l.opens))}</small></span></button><div className="two"><Btn onClick={() => goIn(l)}>دخول</Btn><Btn cls="soft" onClick={() => no(l)}>لا، شكرًا</Btn></div></section>;
}
const goIn = (l) => tryIt(async () => { const r = await api(`/api/lamma/${l.id}/in`, {}); remember('lamma' + l.id, r.lamma); loadLammas(); go('lamma', { id: l.id }); }), no = (l) => tryIt(async () => { await del(`/api/lamma/${l.id}/people/${me().id}`); loadLammas(); });
const Shut = ({ l }) => <section className="lamc" {...tap(() => go('lamma', { id: l.id }))}><Eyes cls="lamc-e" /><div className="lamc-t"><b>{l.name}</b><Count to={l.opens} zero={() => setTimeout(loadLammas, 400)} /><small>{cap(hourOf(l.opens))}</small></div><div className="lamc-b"><Faces list={l.people} n={l.size} />{l.n > 0 && <span>{shotsWord(l.n)}</span>}</div><button className="lamc-c" aria-label="التقط" onClick={(e) => { e.stopPropagation(); shoot(l); }}><PiCameraBold /></button></section>;
const Opened = ({ l }) => { const f = l.face || []; return <section className={cx('lamk', 'k' + Math.min(5, f.length))} {...tap(() => go('lamma', { id: l.id }))}><div className="lamk-p">{f.length ? f.map((s) => <Thumb key={s.id} m={s.media} fx={s.fx} overlay={s.overlay} />) : <Eyes open />}</div><div className="lamk-t"><b>{l.name}</b><small>{date(l.day || l.opened)}{l.n > 0 && ` · ${shotsWord(l.n)}`}</small></div>{!l.seen && l.n > 0 && <i className="lamk-n" title="جديدة" />}</section>; };
/** A call in a chat. It says how the gathering is now, not how it was when somebody called. */
export function LammaCard({ x }) { const l = app.use((s) => s.lammas?.find((y) => y.id === x.id)), t = l?.opens || x.opens, open = l ? !!l.opened : t <= Date.now(); return <button className="cardm lamm" onClick={() => go('lamma', { id: x.id, code: x.code })}><Eyes open={open} /><span><b>{l?.name || x.name}</b><small>{open ? 'فُتحت اللمّة' : `تُفتح ${hourOf(t)}`}</small></span></button>; }
export const shoot = (l) => go('camera', { to: { lamma: l.id, name: l.name } });
const byCode = async () => { const v = await ask('الدخول برمز', '', { ok: 'دخول', field: true, placeholder: 'الرمز', max: 12 }); if (!v?.trim()) return; const c = v.toUpperCase().replace(/[^0-9A-Z]/g, ''); if (await tryIt(() => api('/api/lamma/code/' + (c || '-')))) go('lamma', { code: c }); };

// ---- a new one: what it is called and when it opens
const at0 = (days, h) => (dayNo(Date.now()) + days) * DAY + (h - 3) * HOUR; // an hour of today, or of a day after it, in Riyadh
const local = (t) => new Date(t + 3 * HOUR).toISOString().slice(0, 16);
function When({ value, onChange }) {
  const [own, setOwn] = useState(false), n = Date.now(), items = [{ v: n + HOUR, label: 'بعد ساعة', k: 'h' }, at0(1, 0) - n > 40 * MIN && { v: at0(1, 0), label: 'الليلة 12', k: 'm' }, { v: at0(1, 10), label: 'غدًا 10 صباحًا', k: 't' }].filter(Boolean), [k, setK] = useState('');
  return <div className="lamw"><Chips value={own ? 'own' : k} onChange={(x) => { if (x === 'own') { setOwn(true); onChange(value || at0(1, 21)); return; } setOwn(false); setK(x); onChange(items.find((i) => i.k === x).v); }} items={[...items.map((i) => ({ v: i.k, label: i.label })), { v: 'own', label: 'وقت آخر' }]} />{own && <input className="in" type="datetime-local" aria-label="متى تُفتح" value={value ? local(value) : ''} min={local(n)} onChange={(e) => { const t = Date.parse(e.target.value + ':00+03:00'); if (t) onChange(t); }} />}{value > 0 && <p className="lamw-s"><Eyes open />{`تُفتح ${hourOf(value)}`}</p>}</div>;
}
export const newLamma = () => sheet((close) => <New close={close} />);
function New({ close }) {
  const [name, setN] = useState(''), [opens, setO] = useState(0), [shut, setS] = useState(false), ok = name.trim() && opens;
  const start = () => tryIt(async () => { const r = await api('/api/lamma', { name: name.trim(), opens: Math.max(opens, Date.now() + 2 * MIN), shut }); remember('lamma' + r.lamma.id, r.lamma); close(); loadLammas(); go('lamma', { id: r.lamma.id, fresh: true }); });
  return <div className="lamnew"><h3>لمّة جديدة</h3><input className="in" autoFocus placeholder="اسم اللمّة" aria-label="اسم اللمّة" maxLength={40} value={name} onChange={(e) => setN(e.target.value)} /><h4>متى تُفتح؟</h4><When value={opens} onChange={setO} /><div className="card list"><Row icon={<PiEyeSlashBold />} title="دون حفظ ولا نشر" on={shut} onChange={setS} /></div><Btn cls="wide" disabled={!ok} onClick={start}>ابدأ اللمّة</Btn></div>;
}
// ---- who else is here: the code on the screen of whoever began it, and the friends one calls by name
export const invite = (l) => sheet((close) => <Invite l={l} close={close} />, { tall: true });
const spaced = (c) => `${c.slice(0, 3)} ${c.slice(3)}`;
function Invite({ l, close }) {
  const [v, set] = useState([]), url = l.code && `${location.origin}/s/l${l.code}`, send = () => tryIt(async () => { const r = await api(`/api/lamma/${l.id}/ask`, split(v)); close(); toast(r.sent === 1 ? 'وصلته الدعوة' : `وصلت الدعوة إلى ${r.sent}`); });
  return <div className="sharebox lami">{l.code && <><div className="lamq"><Qr text={url} s={168} /></div><button className="lamcode" aria-label="نسخ الرمز" onClick={async () => toast((await copy(l.code)) ? 'تم نسخ الرمز' : l.code)}><bdi dir="ltr">{spaced(l.code)}</bdi><PiCopyBold /></button><Btn cls="soft wide" icon={<PiShareNetworkBold />} onClick={() => share(url, `انضم إلى لمّة «${l.name}» في بلينك شات`)}>أرسل الرابط</Btn></>}<div className="sharelist"><PeoplePick value={v} onChange={set} skip={l.people.map((u) => u.id)} /></div>{v.length > 0 && <div className="sharefoot"><Btn icon={<Arrow />} onClick={send}>ادعُهم ({v.length})</Btn></div>}</div>;
}

// ---- one of them, from the inside
export function Lamma({ id: first, code, fresh, active }) {
  const [id, setId] = useState(first), [l, put] = useState(() => (first && recall('lamma' + first)) || null), [err, bad] = useState(null), [wake, setWake] = useState(false), [who, setWho] = useState(0), t = useRef(0), late = useRef(0), all = box.use((b) => b.list), waits = all.filter((x) => x.lamma === id), hush = useRef(false);
  const set = (x) => { remember('lamma' + x.id, x); put(x); }, load = async () => { try { let r; if (id) { try { r = await api('/api/lamma/' + id); } catch (e) { if (e.status !== 404 || !code) throw e; r = await api('/api/lamma/code/' + code); } } else r = await api('/api/lamma/code/' + code); if (!id && (r.lamma.in || r.lamma.asker)) setId(r.lamma.id); if (r.lamma.in && !r.lamma.shots) r = await api('/api/lamma/' + r.lamma.id); set(r.lamma); bad(null); } catch (e) { if (e.status === 404 || !l) bad(e); } };
  useEffect(() => { load(); }, [id]); useEffect(() => { if (fresh && l) invite(l); }, []); useEffect(() => bus.on('open', load), [id]);
  useEffect(() => bus.on('lamma', (e) => { if (e.id !== id) return; if (e.what === 'gone') { bad(new Error('انتهت اللمّة')); return; } clearTimeout(t.current); t.current = setTimeout(load, e.what === 'open' ? 0 : 350); }), [id]); useEffect(() => () => { clearTimeout(t.current); clearTimeout(late.current); }, []);
  const news = !!l?.in && !!l.opened && !l.seen && l.n > 0; useEffect(() => { if (news && active && !hush.current) { hush.current = true; setWake(true); } }, [news, active]); usePeek(!!active && !!l?.shut && !!l?.opened, 'l' + id, (film) => api(`/api/lamma/${id}/shot`, { film: !!film }));
  useEffect(() => { bus.emit('sky'); }, [!!l, !!l?.opened, wake]);
  if (err) return <div className="screen lam"><Head /><div className="body"><Empty icon={<Eyes />} title={err.message}><Btn cls="small" onClick={back}>رجوع</Btn></Empty></div></div>; if (!l) return <div className="screen lam"><Head /><div className="body center"><Spin big /></div></div>;
  if (!l.in) return <Ask l={l} code={code} done={(x) => { setId(x.id); set(x); loadLammas(); }} />;
  if (wake) return <Waking l={l} done={() => { setWake(false); set({ ...l, seen: true }); api(`/api/lamma/${l.id}/seen`, {}).then(loadLammas).catch(() => {}); go('film', { id: l.id }); }} />;
  const menu = () => options(l, set), person = (u) => pick([{ icon: <PiUserBold />, label: 'الملف التعريفي', do: () => go('user', { name: u.username }) }, l.mine && u.id !== me().id && { icon: <PiUserMinusBold />, label: 'إخراجه من اللمّة', danger: true, do: async () => { if (await ask(`هل تريد إخراج ${u.name}؟`, l.opened ? '' : 'وتُحذف لقطاته منها.', { ok: 'إخراج', danger: true })) tryIt(async () => { await del(`/api/lamma/${l.id}/people/${u.id}`); load(); }); } }], u.name);
  const people = <div className="hs lamp"><button className="lamp-u add" onClick={() => invite(l)}><i className="ringed"><PiUserPlusBold /></i><b>دعوة</b></button>{l.people.map((u) => <button key={u.id} className={cx('lamp-u', who === u.id && 'on')} style={{ '--c': hueOf(u.id) }} onClick={() => (l.opened ? setWho(who === u.id ? 0 : u.id) : person(u))}><span className="lamp-a"><Avatar u={u} s={56} />{u.n > 0 && <em>{u.n}</em>}</span><b>{u.id === me().id ? 'أنا' : u.name}</b></button>)}</div>;
  if (!l.opened) {
    const own = l.shots.filter((s) => s.mine && s.media), mine = (s) => (own.includes(s) ? () => go('lammashot', { id: l.id, at: own.indexOf(s), who: s.user }) : () => toast(`${l.people.find((u) => u.id === s.user)?.name || ''} · ${clock(s.at)}`)), more = l.n - l.shots.length, slots = more > 0 ? 0 : Math.max(10, Math.ceil((l.shots.length + waits.length + 1) / 5) * 5) - l.shots.length - waits.length;
    return <div className="screen lam"><Head title={l.name} onMenu={menu} /><div className="body"><div className="lamh"><Eyes /><Count to={l.opens} zero={() => { late.current = setTimeout(load, 500); }} /><p>{`تُفتح ${hourOf(l.opens)}`}</p>{l.shut && <Stays />}</div>{people}<div className="lamz">{[...waits].reverse().map((w) => <span key={w.cid} className="wait" style={{ '--c': hueOf(me().id), '--p': w.p }}><Eyes /></span>)}{[...l.shots].reverse().map((s) => <button key={s.id} aria-label={own.includes(s) ? 'لقطتي' : 'لقطة مقفلة'} style={{ '--c': hueOf(s.user) }} onClick={mine(s)}>{own.includes(s) ? <Mine s={s} /> : <Eyes />}</button>)}{more > 0 && <b className="more"><bdi dir="ltr">+{more}</bdi></b>}{Array.from({ length: slots }, (_, i) => <i key={'e' + i}><Eyes /></i>)}</div></div><div className="foot">{l.left > 0 ? <Btn cls="wide" icon={<PiCameraBold />} onClick={() => shoot(l)}>التقط</Btn> : <p className="note mid">وصلت إلى حدك من اللقطات</p>}</div></div>;
  }
  const seen = who ? l.shots.filter((s) => s.user === who) : l.shots;
  return <div className="screen lam open"><Head title={l.name} sub={`${date(l.day || l.opened)}${l.n ? ` · ${shotsWord(l.n)}` : ''}`} onMenu={menu} /><div className="body">{l.n === 0 ? <Empty icon={<Eyes open />} title="لم يُصوَّر فيها شيء" /> : <>{l.shut && <Stays />}<button className="lamfilm" onClick={() => go('film', { id: l.id })}><Reel shots={l.shots} /><span className="lamfilm-t"><i><PiPlayFill /></i><b>فلوق اللمّة</b></span></button>{people}<div className="grid3 lamg">{seen.map((s, i) => <button key={s.id} onClick={() => go('lammashot', { id: l.id, at: i, who })}><Thumb m={s.media} fx={s.fx} overlay={s.overlay} />{s.media.kind === 'video' && <PiPlayFill />}</button>)}</div></>}</div></div>;
}
const Head = ({ title = 'لمّة', sub, onMenu }) => <header className="bar"><IconBtn label="رجوع" onClick={back}><Back /></IconBtn><div className="bar-t"><h1>{title}</h1>{sub && <small>{sub}</small>}</div><div className="bar-e">{onMenu && <IconBtn label="خيارات" onClick={onMenu}><PiDotsThreeBold /></IconBtn>}</div></header>;
// what I took myself: the same face, with the picture in it
const Mine = ({ s }) => { const id = 'own' + s.id, p = { width: 100, height: 100, preserveAspectRatio: 'xMidYMid slice' }; return <svg className="nap mine" viewBox="0 0 100 100" aria-hidden="true"><clipPath id={id}><path d={BODY} /></clipPath><g clipPath={`url(#${id})`}><image href={media(s.media.id, !!s.media.thumb)} {...p} style={{ filter: fxCss(s.fx) }} />{s.overlay && <image href={media(s.overlay)} {...p} />}</g><path className="mine-e" d={BODY} /></svg>; };
const Reel = ({ shots }) => { const p = useMemo(() => { const k = Math.max(1, Math.floor(shots.length / 5)); return shots.filter((_, i) => i % k === 0).slice(0, 5); }, [shots]); return <span className={cx('reel', 'k' + p.length)}>{p.map((s) => <Thumb key={s.id} m={s.media} fx={s.fx} overlay={s.overlay} />)}</span>; };
const Stays = () => <p className="stays"><PiEyeSlashBold />دون حفظ ولا نشر</p>; // whoever comes in, and whoever takes a picture, knows that nothing leaves it
// somebody who has the link, or was called, and has not sat down yet
function Ask({ l, code, done }) {
  const yes = () => tryIt(async () => { const r = await (l.asker ? api(`/api/lamma/${l.id}/in`, {}) : api('/api/lamma/join', { code })); buzz('firm'); done(r.lamma); });
  return <div className="screen lam"><Head /><div className="body"><div className="lamh"><Eyes open={!!l.opened} /><h2>{l.name}</h2>{l.opened ? <p>{shotsWord(l.n)}</p> : <><Count to={l.opens} /><p>{`تُفتح ${hourOf(l.opens)}`}</p></>}{l.shut && <Stays />}<Faces list={l.people} n={l.size} s={44} /><p>{`${(l.asker || l.by).name} يدعوك`}</p></div></div><div className="foot two"><Btn onClick={yes}>دخول</Btn><Btn cls="soft" onClick={() => { if (l.asker) no(l); back(); }}>لا، شكرًا</Btn></div></div>;
}
// its hour: all the faces open their eyes, one after another, and the film begins
function Waking({ l, done }) { // meanwhile the phone fetches what the film begins with
  const [open, set] = useState(false), end = useRef(done); end.current = done; useEffect(() => { for (const s of l.shots.slice(0, 60)) if (s.media?.thumb) new Image().src = `/media/${s.media.id}/thumb`; if (l.sound) fetch(soundFile(l.sound)).catch(() => {}); }, []); useEffect(() => { const a = setTimeout(() => { set(true); buzz('firm'); playNote('blink'); }, 900), b = setTimeout(() => end.current(), 900 + 1900); return () => { clearTimeout(a); clearTimeout(b); }; }, []); const fit = 5 * Math.max(1, Math.floor((innerHeight * 0.27) / ((Math.min(innerWidth, 520) - 92) / 5 + 12))), some = l.shots.slice(0, fit * 2), half = Math.ceil(some.length / 2), row = (k, l_) => <div className={'wake-z ' + k}>{l_.map((s, i) => <span key={s.id} style={{ '--c': hueOf(s.user), '--d': `${80 + i * 46}ms` }}><Eyes open={open} /></span>)}</div>;
  return <div className={cx('screen lam wake', open && 'up')} onClick={() => open && end.current()}>{row('t', some.slice(0, half))}{row('b', some.slice(half))}<div className="wake-c"><Eyes open={open} /><h2>{open ? 'فُتحت اللمّة' : l.name}</h2></div></div>;
}
async function options(l, set) {
  const save = (b, msg) => tryIt(async () => { set((await patch('/api/lamma/' + l.id, b)).lamma); loadLammas(); }, msg), end = async () => { if (await ask(l.opened ? 'هل تريد حذف اللمّة لدى الجميع؟' : 'هل تريد إنهاء اللمّة؟', l.n ? 'وتُحذف كل لقطاتها.' : '', { ok: 'حذف', danger: true })) tryIt(async () => { await del('/api/lamma/' + l.id); loadLammas(); slip(); }); };
  pick([l.code && { icon: <PiHashBold />, label: `الرمز \u2066${spaced(l.code)}\u2069`, do: () => invite(l) }, l.opened && !l.shut && l.n > 0 && { icon: <PiDownloadSimpleBold />, label: 'احفظ كل اللقطات', do: () => saveAll(l) },
    l.mine && { icon: <PiPencilSimpleBold />, label: 'تغيير الاسم', do: async () => { const v = await ask('اسم اللمّة', '', { ok: 'حفظ', field: true, value: l.name, max: 40 }); if (v?.trim()) save({ name: v.trim() }); } },
    l.mine && !l.opened && { icon: <PiClockBold />, label: 'تغيير وقت الفتح', do: () => sheet((close) => <NewHour l={l} close={close} save={save} />) }, l.mine && !l.opened && { icon: l.shut ? <PiEyeBold /> : <PiEyeSlashBold />, label: 'دون حفظ ولا نشر', on: !!l.shut, do: () => save({ shut: !l.shut }) },
    l.mine && !l.opened && l.n > 0 && { icon: <PiLockOpenBold />, label: 'افتحها الآن', do: async () => { if (await ask('هل تريد فتحها الآن؟', 'تُفتح لكم جميعًا.', { ok: 'افتحها' })) tryIt(async () => set((await api(`/api/lamma/${l.id}/open`, {})).lamma)); } },
    { icon: <PiSignOutBold />, label: 'الخروج من اللمّة', danger: true, do: async () => { if (await ask('هل تريد الخروج من اللمّة؟', l.opened ? '' : 'وتُحذف لقطاتك منها.', { ok: 'خروج', danger: true })) tryIt(async () => { await del(`/api/lamma/${l.id}/people/${me().id}`); loadLammas(); slip(); }); } }, l.mine && { icon: <PiTrashBold />, label: 'حذف اللمّة', danger: true, do: end }], l.name);
}
function NewHour({ l, close, save }) { const [v, set] = useState(l.opens); return <div className="lamnew"><h3>متى تُفتح؟</h3><When value={v} onChange={set} /><Btn cls="wide" onClick={() => { close(); save({ opens: v }); }}>تم</Btn></div>; }

// ---- its pictures over the whole screen, moved by the finger as stories are
const fileName = (s) => `lamma-${s.id}.${s.media.kind === 'image' ? 'jpg' : 'mp4'}`;
export function download(url, name) { const a = document.createElement('a'); a.href = url; a.download = name; a.click(); }
async function saveAll(l) { for (const s of l.shots) { download(`/media/${s.media.id}`, fileName(s)); await new Promise((ok) => setTimeout(ok, 700)); } }
export function LammaShots({ id, at: from, who, active }) {
  const [l, set] = useState(() => recall('lamma' + id)), [at, go_] = useState(from || 0), [held, hold] = useState(false), deck = useRef(), list = (l?.shots || []).filter((s) => s.media && (!who || s.user === who)), k = Math.min(at, list.length - 1); // as long as it is shut only one's own have a picture
  const step = (d) => { if (list[k + d]) go_(k + d); else if (d > 0) back(); }, h = useFinger({ deck, hold, step, has: (d) => !!list[k + d], up: () => {}, turn: (d) => go_(k + d) }), s = list[k]; usePeek(!!active && !!l?.shut, 'l' + id, (film) => api(`/api/lamma/${id}/shot`, { film: !!film })); useEffect(() => { if (!s) back(); }, [!s]); if (!s) return null;
  const by = (x) => l.people.find((u) => u.id === x.user) || l.gone?.find((u) => u.id === x.user), drop = async () => { if (await ask('هل تريد حذف اللقطة؟', l.opened ? 'تُحذف لدى الجميع.' : '', { ok: 'حذف', danger: true })) tryIt(async () => { await del(`/api/lamma/${l.id}/shots/${s.id}`); const x = { ...l, n: l.n - 1, shots: l.shots.filter((y) => y.id !== s.id) }; remember('lamma' + l.id, x); set(x); bus.emit('lamma', { id: l.id, what: 'shot' }); }); };
  return <div className="deck" ref={deck}>{[k - 1, k, k + 1].filter((i) => list[i]).map((i) => { const x = list[i], u = by(x), on = i === k; return <div key={x.id} className={cx('slot', i < k ? 'prev' : i > k && 'next')} inert={!on}><div className="stage-w"><div className="stage">{!wide(x.media) && <Under m={x.media} fx={x.fx} />}<Shot m={x.media} fx={x.fx} overlay={x.overlay} cover={!wide(x.media)} play={on && active && !held} near={!on} loop /><div className="tapzone" {...(on ? h : {})} />
    <div className="s-top"><div className="s-head"><span className="s-who"><Avatar u={u} s={38} /><span><b><Name u={u} /></b><small>{clock(x.at)}</small></span></span><div className="s-act"><b className="lamno"><bdi dir="ltr">{i + 1} / {list.length}</bdi></b><IconBtn label="إغلاق" onClick={back}><PiXBold /></IconBtn></div></div></div></div>
    <div className="s-foot lamsf">{!l.shut && <Btn icon={<PiDownloadSimpleBold />} onClick={() => download(`/media/${x.media.id}`, fileName(x))}>حفظ</Btn>}{(x.mine || l.mine) && <Btn icon={<PiTrashBold />} onClick={drop}>حذف</Btn>}{!x.mine && <Btn icon={<PiFlagBold />} onClick={() => reportSheet('shot', x.id)}>إبلاغ</Btn>}</div></div></div>; })}</div>;
}
