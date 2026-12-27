// «بلينكات الشهر» (server/lib/prize.js): the frame that a clip wears once a card has fallen on it, how its maker is congratulated and says where the money goes, and what everybody may
// know of a round. The frame itself is drawn in metal.js
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { PiXBold } from 'react-icons/pi';
import { Fwd } from '../shared/side.jsx';
import { EN } from '../shared/lang.js';
import { api } from '../shared/api.js';
import { Btn, Chips, Field, IconBtn, In, Wait, sheet, tryIt, useLoad } from '../shared/ui.jsx';
import { cx, date, full, keep, sar } from '../shared/util.js';
import { app, me as mine, useMe } from './state.js';
import { back, go, nav } from './nav.jsx';
import { Thumb } from './bits.jsx';
import { Feed } from './feed.jsx';
import { metal, size } from './metal.js';

export const WIN = { gold: 'الذهبية', silver: 'الفضية', bronze: 'البرونزية' }, BODY = 'M50 8C77 8 94 26 94 48S76 87 50 87c-7 0-13-1-18-3L12 92l5-19C10 66 6 58 6 48 6 26 23 8 50 8Z';
const Medal = ({ kind }) => <svg className={cx('wmedal', kind)} viewBox="0 0 100 100" aria-hidden="true"><circle className="m1" cx="50" cy="50" r="49" /><circle className="m2" cx="50" cy="50" r="42.500" /><g transform="translate(22 21) scale(.56)"><path className="m3" d={BODY} /><circle className="m1" cx="33" cy="49" r="8.600" /><path className="m4" d="M54 53q12-17 24 0" /></g></svg>;
const again = (e) => { e.stopPropagation(); sheet((close) => <About close={close} />); };
export const WonTag = ({ p }) => <button className={cx('wontag', p.kind)} onClick={again}><Medal kind={p.kind} /><b>{WIN[p.kind]}</b><span>{sar(p.sum)}</span></button>;
/** What everybody may know: which cards there are, which are found, and the rules. */
function About({ close }) {
  const q = useLoad('prizes', () => api('/api/prizes')); return <div className="report wabout"><h3>بلينكات الشهر</h3><Wait q={q}>{({ round: r }) => <><div className="card list">{r.cards.map((c) => <div key={c.kind} className="wrow"><Medal kind={c.kind} /><b>{WIN[c.kind]}</b><span>{sar(c.sum)}</span><em className={cx('tag', c.won >= c.n && 'ok')}>{c.won >= c.n ? 'ظهرت' : c.n > 1 ? `بقي ${c.n - c.won}` : r.on ? 'مخفية' : 'لم تظهر'}</em></div>)}</div>
    <p className="note">{r.on ? `من ${date(r.from)} إلى ${date(r.to - 1)}` : 'انتهت الجولة'} · ترخيص رقم <bdi>{r.licence}</bdi></p><button className="link mid2" onClick={() => { close(); go('settings', { page: 'prizes' }); }}>القوانين</button></>}</Wait></div>;
}
/** On my own page, until the money is with me. */
export const PrizeStrip = () => { const { prize: p } = useMe(); return <button className="starbar card" onClick={() => go('prize')}><Medal kind={p.kind} /><b>جائزتك</b>{p.state === 'won' ? <em>استلمها</em> : <em className="tag gold">قيد التحويل</em>}<strong>{full(p.sum)}</strong><Fwd /></button>; };
// it falls beside the words and leaves them alone
const PAPER = Array.from({ length: 34 }, (_, i) => ({ left: `${i % 2 ? (i * 17) % 21 : 79 + ((i * 13) % 20)}%`, animationDelay: `${((i * 53) % 100) / 28}s`, animationDuration: `${3.2 + ((i * 29) % 10) / 5}s`, background: ['#ffc233', '#ff6a13', '#d9c2f7', '#fff'][i % 4], borderRadius: i % 3 ? 2 : 9 }));
const Party = () => <span className="paper" aria-hidden="true">{PAPER.map((s, i) => <i key={i} style={s} />)}</span>;
// congratulations: once by itself, and from the notice and the strip after that. try_: the owner looks at how it is, before there is any round
export function Prize({ try_ }) {
  const q = useLoad('prize' + (try_ || ''), async () => (try_ ? { card: { kind: try_, sum: { gold: 1000, silver: 500, bronze: 100 }[try_], state: 'won' }, s: await sample() } : (await api('/api/prize').then(async (d) => ({ ...d, s: (await api('/api/stories/' + d.card.story).catch(() => ({}))).story }))))), [form, set] = useState(false); useEffect(() => { const p = mine()?.prize; if (!try_ && p) keep.set('won' + p.id, 1); }, []);
  return <div className="screen winner"><Party /><IconBtn cls="wx" label="إغلاق" onClick={back}><PiXBold /></IconBtn><div className="body"><Wait q={q}>{({ card: c, s }) => <div className="wcol"><h1>مبارك!</h1><p>{EN ? `You won the ${WIN[c.kind]} Blink` : `حصلت على البلينكة ${WIN[c.kind]}`}</p>{s && <button className="wclip" aria-label="شاهد مقطعك" onClick={() => (try_ ? go('framed', { kind: c.kind }) : go('story', { id: s.id }))}><Thumb m={s.media} fx={s.fx} overlay={s.overlay} /><Won p={{ kind: c.kind }} /></button>}<strong>{sar(c.sum)}</strong>
    {c.state === 'claimed' ? <em className="tag gold">قيد التحويل</em> : <Btn cls="wide" onClick={() => (try_ ? go('framed', { kind: c.kind }) : set(true))}>{try_ ? 'شاهدها في «بلينك»' : 'استلم جائزتك'}</Btn>}{form && c.state === 'won' && <Claim c={c} last={q.d.last} close={() => set(false)} done={() => q.reload()} />}</div>}</Wait></div></div>;
}
/** Whoever has won and opens the app hears it before anything else, but not in the middle of a call or a clip of his. */
export function Congrats() {
  const p = useMe()?.prize, free = app.use((s) => !s.call), at = nav.use((s) => (s.stack.length ? s.stack.at(-1).name : s.tab)); useEffect(() => { if (p?.state !== 'won' || !free || ['camera', 'prize'].includes(at) || keep.get('won' + p.id, 0)) return undefined; const t = setTimeout(() => go('prize'), 1200); return () => clearTimeout(t); }, [p?.id, free, at]); return null;
}
function Claim({ c, last, close, done }) {
  useEffect(() => { let k = false; sheet((shut) => <Form c={c} last={last} close={shut} done={done} />).then(() => { if (!k) close(); }); return () => { k = true; }; }, []); return null;
}
function Form({ c, last, close, done }) {
  const [who, setW] = useState(last?.holder || ''), [no, setN] = useState(last?.iban || ''), ok = who.trim().length > 4 && no.replace(/\s/g, '').length >= 24;
  return <div className="report"><h3>استلام {sar(c.sum)}</h3><Field label="اسم صاحب الحساب"><In value={who} onText={setW} maxLength={80} autoComplete="name" /></Field><Field label="الآيبان"><In value={no} onText={(v) => setN(v.toUpperCase())} className="in ltr" autoCapitalize="characters" autoCorrect="off" autoComplete="off" maxLength={34} /></Field>
    <p className="note">بإرسال بياناتك توافق على <button className="link" onClick={() => { close(); go('settings', { page: 'prizes' }); }}>قوانين بلينكات الشهر</button>.</p><Btn cls="wide" disabled={!ok} onClick={async () => { if (await tryIt(() => api('/api/prize/' + c.id, { holder: who, iban: no }), 'وصلتنا بياناتك')) { close(); done(); } }}>إرسال</Btn></div>;
}
/** The frame itself, along the edges of a clip. small: a picture on a page, where nothing moves. Else four stars sparkle on the metal, and a light runs down one side and up the other. */
export function Won({ p, small }) {
  const box = useRef(), id = 'w' + useId().replace(/\W/g, ''), [at, set] = useState([0, 0]), [w, h] = at, { k, m, n, t, r } = size(w), b = r - (r - t / 2) * Math.SQRT1_2, star = (x, y, turn) => ({ left: x, top: y, '--r': turn + 'deg' });
  useLayoutEffect(() => { const e = box.current, look = () => set((o) => (o[0] === e.clientWidth && o[1] === e.clientHeight ? o : [e.clientWidth, e.clientHeight])), eye = new ResizeObserver(look); look(); eye.observe(e); return () => eye.disconnect(); }, []);
  const art = useMemo(() => ({ __html: w > 30 ? metal(p.kind, w, h, id) : '' }), [p.kind, w, h, id]);
  return <i ref={box} className={cx('won', p.kind, small && 'small')} style={{ '--k': k, '--m': `${m}px`, '--t': `${t}px`, '--c': `${n + r}px`, '--go': `${Math.max(0, h - 2 * (n + r) - 130 * k)}px` }} aria-hidden="true"><span dangerouslySetInnerHTML={art} />{!small && w > 30 && <><u /><u /><s style={star(m + r + 17 * k, n + t / 2, 90)} /><s style={star(w - m - t / 2, h * 0.25, 0)} /><s style={star(m + t / 2, h * 0.85, 0)} /><s style={star(w - m - b, h - n - b, 45)} /></>}</i>;
}
// ---- the owner looks at the frames on his own phone: the newest clip of his, or any other, as it would stand in «بلينك»
const sample = async () => { const r = await api('/api/stories/of/' + mine().id), l = [...r.kept, ...r.live]; return l.find((s) => s.kind === 'video') || l[0] || (await api('/api/explore?tab=public')).list[0]; };
const still = { ads: [], gap: 99, head: 1, first: false, busy: false, end: true, round: 0, friends: false, begin: async () => undefined, grow() {}, ahead() {}, shown() {}, set() {} };
export function Framed({ kind = 'gold', active }) {
  const [k, set] = useState(kind), q = useLoad('framed', sample), sum = { gold: 1000, silver: 500, bronze: 100 }[k];
  return <div className="screen framed-try"><Wait q={q}>{(s) => (s ? <Feed key={k} q={{ ...still, list: [{ ...s, key: k, prize: { kind: k, sum }, near: true }] }} live={active} again={{}} /> : null)}</Wait><div className="wtop"><Chips value={k} onChange={set} items={Object.entries(WIN).map(([v, label]) => ({ v, label }))} /><IconBtn label="إغلاق" onClick={back}><PiXBold /></IconBtn></div></div>;
}
