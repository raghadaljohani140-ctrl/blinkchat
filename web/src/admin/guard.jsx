// What people put before everybody is looked at first (server/lib/guard.js): the switch and its price, what waits for a decision, and what was kept back.
import { useEffect, useState } from 'react';
import { PiCheckBold, PiEye, PiEyeSlash, PiHandPalm, PiHeart, PiPlayCircle, PiShieldCheck, PiTrash, PiWarning } from 'react-icons/pi';
import { Btn, Field, In, Row, Wait, useLoad } from '../shared/ui.jsx';
import { ago, cx, full, plural } from '../shared/util.js';
import { Thumb } from '../app/bits.jsx';
import { A, Card, List, Page, Tabs, Who, act, ad, ask, nav, useList, why } from './kit.jsx';
import { Shot, Zoom } from './shops.jsx';

const usd = (v) => `$${v && v < 0.01 ? v.toFixed(4) : (Math.ceil(v * 100) / 100).toFixed(2)}`;
const line = (d) => (!d.ready ? 'ينتظر مفتاح Claude، ومكانه في «الرد الآلي».' : !d.on ? 'مقفل. كل شي ينزل للناس مباشرة.' : d.trouble ? d.trouble.say : d.today.usd >= d.day ? 'وصل حد اليوم. المنشورات تنزل بدون فحص لين بكرة.' : 'شغال. يفحص كل شي ينزل للعامة قبل ما يشوفه أحد.');
export function Guard() {
  const q = useLoad('guard', () => A('guard'), { every: 30e3 }), l = useList('checks'), again = () => { q.reload(); l.reload(); }; const n = ad.use((s) => s.waiting.guard); useEffect(() => { if (n !== undefined && !l.first) l.reload(); }, [n]); // something new waits
  return <Page title="فحص المحتوى" sub="مقاطع وصور «بلينك» و«عام»، التعليقات، الأسماء، وصور الحسابات. المحادثات الخاصة ما تنفحص."><Wait q={q}>{(d) => <Set d={d} put={(r) => { q.patch(() => r); }} />}</Wait>
    <Tabs q={l} items={[['', 'تنتظر قرارك'], ['stop', 'وقفها الفحص'], ['all', 'كل اللي انفحص']]} /><List q={l} icon={<PiShieldCheck />} empty={l.f === 'stop' ? 'ما وقف شي' : l.f ? 'ما انفحص شي للحين' : 'ما فيه شي ينتظرك'} row={(r) => <One key={r.id} r={r} done={again} />} /></Page>;
}
function Set({ d, put }) {
  const [day, setDay] = useState(String(d.day)), send = (f, ok) => act(async () => { const r = await A('guard', f); put(r); }, ok); return <Card><Row title="فحص المحتوى بالذكاء الاصطناعي" sub={<span className={cx(d.on && d.trouble && 'bad')}>{line(d)}</span>} on={d.on} onChange={(on) => d.may && send({ on }, on ? 'اشتغل' : 'توقف')} />
    {!d.ready && <Btn cls="small soft" onClick={() => nav('tickets', 'robot')}>إضافة المفتاح</Btn>}
    <div className="a-three"><span><b>{full(d.today.seen)}</b><small>انفحص اليوم</small></span><span><b>{full(d.today.stopped)}</b><small>وقفها</small></span><span><b className="ltr">{usd(d.today.usd)}</b><small>صرف اليوم</small></span></div><p className="hint">هذا الشهر: {full(d.month.seen)} · صرفها <span className="ltr">{usd(d.month.usd)}</span></p>
    {d.may && <><Row title="المشكوك فيه ينتظر قرارك" sub={d.hold ? 'ما يشوفه الناس لين تقرر' : 'يشوفه الناس، وأنت تقرر بعدين'} on={d.hold} onChange={(hold) => send({ hold }, 'انحفظ')} /><Field label="أعلى صرف في اليوم بالدولار" hint="إذا وصله، المنشورات تنزل بدون فحص لين بكرة"><div className="a-between"><In className="in ltr" inputMode="decimal" value={day} onText={(v) => setDay(v.replace(/[^\d.]/g, '').slice(0, 6))} /><Btn cls="small" disabled={!day || +day === d.day} onClick={() => send({ day: +day || 0 }, 'انحفظ')}>حفظ</Btn></div></Field>
      {d.on && d.past > 0 && <Btn cls="small soft" onClick={async () => { if (await ask('فحص اللي نزل قبل؟', `${plural(d.past, 'منشور واحد', 'منشورين', 'منشورات', 'منشور')}، تكلفتها تقريبًا ${usd(d.past * 0.00035)}. ما يختفي منها إلا المخالف.`, { ok: 'ابدأ' })) act(async () => put(await A('guard/past', {})), 'بدأ الفحص'); }}>فحص اللي نزل قبل ({full(d.past)})</Btn>}</>}</Card>;
}
const SAY = { ok: ['سليم', 'ok'], doubt: ['مشكوك فيه', 'gold'], stop: ['موقوف', 'bad'], pass: ['سمحت به', 'ok'], gone: ['انحذف', ''], none: ['ما انفحص', ''] };
function One({ r, done }) {
  const [seen, see] = useState(!r.close), wait = r.state === 'doubt' || r.state === 'stop', go = (action, w) => A('checks/' + r.id, { action, why: w }).then(done), m = r.story?.media || r.pic; return <article className="a-item"><div className="a-between"><h3><em className={cx('tag', SAY[r.state][1])}>{SAY[r.state][0]}</em> {r.what}{r.cat && ` · ${r.cat}`}</h3><small>{ago(r.at)}</small></div>
    <div className="a-between"><Who u={r.user} />{r.asked && r.state === 'stop' && <em className="tag gold"><PiHandPalm />طلب مراجعة</em>}{r.self && <em className="tag bad"><PiHeart />يمكن يحتاج مساعدة</em>}</div>{r.why && <p className="a-note">{r.why}</p>}
    {m && (seen ? <div className="a-shots">{r.story ? <button className="a-shot" onClick={() => (m.kind === 'video' ? window.open(`/media/${m.id}`, '_blank') : Zoom(m.id))}><Thumb m={m} fx={r.story.fx} overlay={r.story.overlay} />{m.kind === 'video' && <PiPlayCircle className="playic" />}</button> : <Shot m={m} />}</div> : <button className="a-veiled" onClick={() => see(true)}><PiEyeSlash /><span>مخفي</span><small>اضغط لعرضه</small></button>)}{(r.story?.caption || r.text) && <p className="a-quote" dir="auto">{r.story?.caption || r.text}</p>}{r.gone && <small>صاحبه حذفه</small>}
    {wait && !r.gone ? <div className="a-btns">{r.name ? <><Btn cls="small soft" icon={<PiCheckBold />} onClick={() => act(() => go('pass'), 'انقفل')}>ما فيه مخالفة</Btn><Btn cls="small soft" icon={<PiWarning />} onClick={() => nav('users', String(r.user.id))}>فتح الحساب</Btn></> : <><Btn cls="small soft" icon={r.held || r.state === 'stop' ? <PiEye /> : <PiCheckBold />} onClick={() => act(() => go('pass'), 'انسمح به')}>{r.held || r.state === 'stop' ? 'خله ينزل' : 'ما فيه مخالفة'}</Btn><Btn cls="small danger" icon={<PiTrash />} onClick={() => why('حذفه؟', null, (w) => go('drop', w), { ok: 'حذف', done: 'انحذف', must: false })}>حذف</Btn></>}</div> : r.by && <small>قررها {r.by}</small>}</article>;
}
