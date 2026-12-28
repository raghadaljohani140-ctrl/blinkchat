// The voices of Saif and Qamar (server/lib/tongue.js) and what they have by heart (server/lib/pack.js): the key of the company, the two voices, and one button that has every sentence spoken and kept for good.
import { useEffect, useMemo, useState } from 'react';
import { PiArrowClockwise, PiArrowSquareOut, PiBrain, PiEar, PiGlobeSimple, PiKey, PiMicrophoneStage, PiPlayFill, PiStopFill, PiTrash, PiWarning, PiWaveform } from 'react-icons/pi';
import { Btn, Field, In, Row, Seg, Wait, useLoad } from '../shared/ui.jsx';
import { ago, cx, full } from '../shared/util.js';
import { A, Card, Page, act, ask, oops, tryIt } from './kit.jsx';

const SITE = { humain: 'https://voice.humain.com', eleven: 'https://elevenlabs.io/app/developers/api-keys' }, HELLO = 'هلا والله! أبشر من عيوني، هذي الخريطة.', WHO = { false: 'سيف', true: 'قمر' };
const lineOf = (d) => (!d.on ? 'موقف: يردون كتابة بس.' : d.trouble && !d.pack.on ? d.trouble.say : d.pack.on ? 'يسجّل الآن...' : d.pack.have ? (d.pack.have === d.pack.all ? 'كل الجمل مسجلة عندك.' : `باقي ${full(d.pack.all - d.pack.have)} جملة ما انسجلت.`) : !d.key ? 'ينتظر المفتاح.' : 'جاهز للتسجيل.');
let ac = null, now = null; const LAW = Float32Array.from({ length: 256 }, (_, i) => { const u = ~i & 255, e = (u >> 4) & 7, s = (((u & 15) << 3) + 132 << e) - 132; return (u & 128 ? -s : s) / 32768; });
async function hearIt(body, up, path = 'try') {
  ac ||= new (window.AudioContext || window.webkitAudioContext)(); ac.resume(); const r = await fetch(`/api/admin/tongue/${path}`, { method: 'POST', headers: { 'x-blink': '1', 'content-type': 'application/json' }, body: JSON.stringify(body), credentials: 'same-origin' }); if (!r.ok) throw new Error((await r.json().catch(() => null))?.message || 'ما نجحت التجربة.');
  const raw = await r.arrayBuffer(); let a; if (r.headers.get('content-type') === 'audio/mpeg') a = await ac.decodeAudioData(raw); else { const b = new Uint8Array(raw); a = ac.createBuffer(1, b.length, 24000); const f = a.getChannelData(0); for (let i = 0; i < b.length; i++) f[i] = LAW[b[i]]; } try { now?.stop(); } catch { /* it was over */ } now = ac.createBufferSource(); now.buffer = a; now.playbackRate.value = up; now.connect(ac.destination); now.start();
}
export function TongueAdmin() {
  const q = useLoad('tongue', () => A('tongue')), put = (r) => q.patch((d) => ({ ...d, ...r }));
  return <Page title="صوت سيف وقمر" sub="جمل مسجلة بصوت سعودي طبيعي، تنسجل مرة وحدة وتبقى عندك"><Wait q={q}>{(d) => <div className="a-cols"><div className="a-col"><Main d={d} put={put} />{d.key && d.by === 'eleven' && <Ears d={d} put={put} />}<Key key={d.by} d={d} put={put} /></div><div className="a-col">{d.key && <Voices key={d.by + d.key} d={d} put={put} />}{d.key && <Free d={d} put={put} />}<Look d={d} put={put} /><Learned d={d} put={put} /></div></div>}</Wait></Page>;
}
function Main({ d, put }) {
  const p = d.pack, [open, setOpen] = useState(false), [hold, setHold] = useState(String(d.hold)), short = d.left && p.rate && p.letters * p.rate > d.left.left - d.hold; useEffect(() => setHold(String(d.hold)), [d.hold]);
  useEffect(() => { if (!p.on) return undefined; const t = setInterval(() => A('tongue/pack').then((x) => { put(x); if (!x.pack.on) A('tongue').then(put).catch(() => {}); }).catch(() => {}), 1500); return () => clearInterval(t); }, [p.on]);
  const start = () => act(async () => put(await A('tongue/record', { on: true })), 'بدأ التسجيل'), stop = () => act(async () => put(await A('tongue/record', { on: false })), 'توقف التسجيل');
  return <Card title="جمل سيف وقمر" icon={<PiMicrophoneStage />}><Row title="الصوت في التطبيق" sub={<span className={cx(d.on && d.trouble && !p.on && 'bad')}>{lineOf(d)}</span>} on={d.on} onChange={(on) => act(async () => put(await A('tongue', { on })), on ? 'شغال' : 'توقف')} />
    <div className="a-pack"><p><b className="ltr">{full(p.have)}</b><span>من {full(p.all)} جملة مسجلة</span></p><i><u style={{ width: `${(p.have / Math.max(1, p.all)) * 100}%` }} /></i><small>سيف {full(p.him.have)} من {full(p.him.all)} · قمر {full(p.hers.have)} من {full(p.hers.all)}</small></div>
    {p.say && <p className="a-warn"><PiWarning /><span>{p.say}</span></p>}
    <div className="a-three"><span><b>{full(p.letters)}</b><small>حرف باقي للتسجيل{p.rate && p.letters ? `، تقريبًا ${full(Math.round(p.letters * p.rate))} نقطة` : ''}</small></span><span><b>{d.left ? full(d.left.left) : '—'}</b><small>نقطة باقية في اشتراكك</small></span><span><b>{full(d.letters)}</b><small>حرف للأجوبة الجديدة</small></span></div>
    {short && !p.on && <p className="hint">الباقي في اشتراكك ما يكفي كل الجمل. نسجّل الأهم أول، والباقي مع الشهر الجديد.</p>}
    {d.left && !!p.letters && (d.ear || d.free !== 'none' || d.hold > 0) && <><Field label="نقاط نتركها للسماع وللأجوبة الجديدة" hint="التسجيل يوقف قبلها، عشان يكمل السماع والصوت بقية الشهر"><In className="in ltr" inputMode="numeric" value={hold} onText={(v) => setHold(v.replace(/\D/g, '').slice(0, 7))} /></Field>{+hold !== d.hold && <div className="a-btns"><Btn cls="small" onClick={() => act(async () => put(await A('tongue', { hold: +hold || 0 })), 'انحفظ')}>حفظ</Btn></div>}</>}
    <div className="a-btns">{p.on ? <Btn cls="soft" icon={<PiStopFill />} onClick={stop}>إيقاف</Btn> : <Btn icon={<PiMicrophoneStage />} disabled={!d.key || !p.letters} onClick={start}>{p.have && p.letters ? 'كمّل التسجيل' : p.letters ? 'سجّل كل الجمل' : 'كلها مسجلة'}</Btn>}<Btn cls="soft small" icon={<PiPlayFill />} onClick={() => setOpen(!open)}>{open ? 'إخفاء الجمل' : 'اسمع الجمل'}</Btn></div>
    {open && <Lines d={d} />}</Card>;
}
function Lines({ d }) {
  const [l, setL] = useState(null), [her, setHer] = useState('false'), [q, setQ] = useState(''), [busy, setBusy] = useState(''); useEffect(() => { A('tongue/lines').then((r) => setL(r.list)).catch(oops); }, [d.pack.have]);
  const l2 = useMemo(() => (l || []).filter((x) => String(x.her) === her && (!q.trim() || x.t.includes(q.trim()))), [l, her, q]), hear = async (x, again) => { if (again && !(await ask('تسجيلها من جديد؟', 'يحذف التسجيل القديم لهذي الجملة ويسجلها مرة ثانية.', { ok: 'سجّلها' }))) return; setBusy(x.t); await hearIt({ text: x.t, her: x.her, again: !!again }, d.up, 'line').then(() => setL((o) => o.map((y) => (y.t === x.t && y.her === x.her ? { ...y, has: true } : y)))).catch(oops); setBusy(''); };
  return <div className="a-lines"><Seg value={her} onChange={setHer} items={[{ v: 'false', label: 'سيف' }, { v: 'true', label: 'قمر' }]} /><In value={q} onText={setQ} placeholder="ابحث في الجمل" aria-label="ابحث في الجمل" />{l === null ? <p className="hint">لحظة...</p> : <ul>{l2.slice(0, 120).map((x) => <li key={x.t} className={cx(!x.has && 'not')}><Btn cls="small soft" label="اسمعها" icon={<PiPlayFill />} disabled={busy === x.t || (!x.has && !d.key)} onClick={() => hear(x)} /><span dir="auto">{x.t}</span>{x.has && d.key && <Btn cls="small soft" label="سجّلها من جديد" icon={<PiArrowClockwise />} disabled={busy === x.t} onClick={() => hear(x, true)} />}</li>)}</ul>}{l2.length > 120 && <p className="hint">وباقي {full(l2.length - 120)}. ابحث بكلمة منها.</p>}</div>;
}
function Key({ d, put }) {
  const [key, setKey] = useState(''), name = d.makers.find((m) => m.k === d.by).name;
  const save = async () => { const r = await tryIt(() => A('tongue', { key: key.trim() }), null); if (!r) return; put(r); setKey(''); act(async () => {}, 'المفتاح شغال ✓'); };
  return <Card title="شركة الصوت" icon={<PiKey />} end={<em className={cx('tag', d.key && !d.trouble ? 'ok' : d.trouble ? 'bad' : '')}>{d.trouble ? 'فيه مشكلة' : d.key ? 'شغال' : 'ينتظر المفتاح'}</em>}>
    {d.key && d.trouble && <p className="a-warn"><PiWarning /><span>{d.trouble.say} <small>{ago(d.trouble.at)}</small></span></p>}
    <Seg value={d.by} onChange={(by) => { if (by !== d.by) act(async () => put(await A('tongue', { by }))); }} items={[{ v: 'eleven', label: 'ElevenLabs' }, { v: 'humain', label: 'HUMAIN (سعودية)' }]} />
    <Field label="المفتاح (API key)" hint={d.key ? `المحفوظ: ${d.key}` : 'يبقى في سيرفرك وما يظهر لأحد'}><In type="password" autoComplete="off" className="in ltr" value={key} onText={setKey} placeholder={d.key ? '••••••••' : undefined} /></Field>
    {!d.key && <ol className="a-steps"><li>افتح موقع {name} وسوّ حساب.</li><li>من <b className="ltr">API Keys</b> سوّ مفتاح جديد وانسخه.</li><li>الصقه فوق، ثم «حفظ وتجربة».</li></ol>}
    <div className="a-btns"><Btn icon={<PiKey />} disabled={!key.trim()} onClick={save}>حفظ وتجربة</Btn><a className="btn soft small" href={SITE[d.by]} target="_blank" rel="noopener"><PiArrowSquareOut />موقع {name}</a>{d.key && <Btn cls="small soft" icon={<PiTrash />} onClick={async () => { if (await ask('حذف المفتاح؟', 'الجمل المسجلة تبقى وتشتغل. بس ما تقدر تسجّل جديد.', { ok: 'حذف', danger: true })) act(async () => put(await A('tongue', { key: '' })), 'انحذف المفتاح'); }}>حذف المفتاح</Btn>}</div></Card>;
}
function Voices({ d, put }) {
  const [l, setL] = useState(null), [say, setSay] = useState(''), [text, setText] = useState(HELLO), [up, setUp] = useState(d.up); useEffect(() => { A('tongue/voices').then((r) => { setL(r.list); setSay(r.say || ''); }).catch((e) => { setL([]); setSay(e.message); }); }, []);
  const play = (body) => hearIt({ text, ...body }, up).catch(oops), have = { him: d.pack.him.have, her: d.pack.hers.have }, part = (k, title, sex) => <><h4 className="a-voice-h">{title}</h4><div className="a-voices">{[...(l || [])].sort((a, b) => (b.sex === sex) - (a.sex === sex)).map((v) => <span key={v.id} className={cx('a-voice', d[k] === v.id && 'on')}><Btn cls="small soft" label={`اسمع ${v.name}`} icon={<PiPlayFill />} onClick={() => play({ voice: v.id })} /><button onClick={async () => { if (d[k] === v.id || (have[k] > 0 && !(await ask('تغيير الصوت؟', 'تنسجل الجمل من جديد بهذا الصوت. القديمة تبقى محفوظة، وترجع إذا رجعت للصوت الأول.', { ok: 'تغيير' })))) return; act(async () => { const r = await A('tongue', { [k]: v.id }); put(r); if (v.far) A('tongue/voices').then((x) => setL(x.list)).catch(() => {}); }, 'تم'); }}><b dir="auto">{v.name}</b>{(v.from || v.far) && <small dir="auto">{v.from}{v.far ? ' · من المكتبة' : ''}</small>}</button></span>)}</div></>;
  return <Card title="الأصوات" icon={<PiWaveform />}>
    <Field label="جملة التجربة"><In value={text} onText={setText} maxLength={200} /></Field>
    <div className="a-btns"><Btn cls="small soft" icon={<PiPlayFill />} onClick={() => play({ real: true, her: false })}>سيف يقولها</Btn><Btn cls="small soft" icon={<PiPlayFill />} onClick={() => play({ real: true, her: true })}>قمر تقولها</Btn></div>
    {d.by === 'eleven' && <Field label="طريقة الكلام"><Seg value={d.how} onChange={(how) => act(async () => put(await A('tongue', { how })), 'انحفظت')} items={[{ v: 'new', label: 'الأحدث (فيها إحساس)' }, { v: 'calm', label: 'الأهدأ' }]} /></Field>}
    <label className="a-pitch"><span>رفع النبرة (كرتوني أكثر)</span><input type="range" min="0.9" max="1.35" step="0.01" value={up} onChange={(e) => setUp(+e.target.value)} onPointerUp={() => up !== d.up && act(async () => put(await A('tongue', { up })), 'انحفظت')} /><b className="ltr">{Math.round((up - 1) * 100)}%</b></label>
    {l === null ? <p className="hint">نجيب الأصوات...</p> : !l.length ? <p className="hint">{say || 'ما فيه أصوات في هذا الحساب.'}</p> : <>{part('him', 'صوت سيف', 'm')}{part('her', 'صوت قمر', 'f')}</>}</Card>;
}
/** answers that differ each time: they are written; whoever may hear them costs something each time */
function Free({ d, put }) {
  const [cap, setCap] = useState(String(d.cap)); return <Card title="الأجوبة اللي تتغيّر كل مرة"><p className="hint">الجمل المسجلة ينسمع صوتها للكل ومجانًا. والجواب الجديد اللي ما له تسجيل ينكتب، إلا إذا سمحت بصوته هنا، وكل مرة تصرف من اشتراكك.</p>
    <Seg value={d.free} onChange={(free) => act(async () => put(await A('tongue', { free })), 'انحفظت')} items={[{ v: 'none', label: 'كتابة بس' }, { v: 'plus', label: 'صوت لـ PLUS' }, { v: 'all', label: 'صوت للكل' }]} />
    {d.free !== 'none' && <><Field label="أعلى صرف في الشهر بالريال" hint={`انصرف هذا الشهر ${d.spent.toFixed(2)} ريال تقريبًا`}><In className="in ltr" inputMode="decimal" value={cap} onText={(v) => setCap(v.replace(/[^\d.]/g, '').slice(0, 6))} /></Field><div className="a-btns"><Btn cls="small" disabled={+cap === d.cap} onClick={() => act(async () => put(await A('tongue', { cap: +cap || 0 })), 'انحفظ')}>حفظ</Btn></div></>}</Card>;
}
/** what is new: they look it up in the web, for a cent each time */
function Look({ d, put }) {
  const w = d.web, [cap, setCap] = useState(String(w.cap)); return <Card title="البحث في الإنترنت" icon={<PiGlobeSimple />}><p className="hint">يجاوبون على الأشياء الجديدة: خبر اليوم، نتيجة المباراة، سعر الذهب. كل بحث بـ 4 هللات تقريبًا، من رصيدك في Claude. وتحت الجواب يطلع رابط المصدر.</p>
    <Row title="البحث في الإنترنت" sub={w.on ? `شغال، ${full(w.used)} بحث هذا الشهر` : w.ready ? 'مقفل' : 'يحتاج مفتاح Claude في «الرد الآلي»'} on={w.on} onChange={(web) => act(async () => put(await A('tongue', { web })), web ? 'شغال' : 'توقف')} />{w.on && w.trouble && <p className="a-warn"><PiWarning /><span>آخر بحث ما نجح: {w.trouble.say} <small>{ago(w.trouble.at)}</small></span></p>}
    {w.on && <><Field label="أكثر عدد بحث في الشهر" hint={`${full(+cap || 0)} بحث، تقريبًا ${((+cap || 0) * 0.0375).toFixed(0)} ريال`}><In className="in ltr" inputMode="numeric" value={cap} onText={(v) => setCap(v.replace(/\D/g, '').slice(0, 6))} /></Field><div className="a-btns"><Btn cls="small" disabled={+cap === w.cap} onClick={() => act(async () => put(await A('tongue', { webcap: +cap || 0 })), 'انحفظ')}>حفظ</Btn></div></>}</Card>;
}
/** what they were asked and holds for everybody: kept with its answer, so that nobody is paid for it twice */
function Learned({ d, put }) {
  const x = d.learned, [open, setOpen] = useState(false), [l, setL] = useState(null); useEffect(() => { if (open) A('tongue/answers').then((r) => setL(r.list)).catch(oops); }, [open]);
  const drop = async (y) => { if (await ask('حذف هذا الجواب؟', 'إذا انسأل مرة ثانية يجاوب عليه الذكاء من جديد.', { ok: 'حذف', danger: true })) act(async () => { put(await A('tongue/answers/drop', { k: y.k })); setL((o) => o.filter((z) => z.k !== y.k)); }, 'انحذف'); };
  return <Card title="أجوبة تعلّموها" icon={<PiBrain />}><p className="hint">السؤال العام ينحفظ جوابه، واللي يسأل نفسه بعدين ياخذه جاهز وما ندفع عليه مرة ثانية. ما نحفظ مين سأل.</p>
    <div className="a-pack"><p><b className="ltr">{full(x.n)}</b><span>جواب محفوظ</span></p><small>وفّروا عليك {full(x.used)} مرة</small></div>
    {!!x.n && <div className="a-btns"><Btn cls="soft small" onClick={() => setOpen(!open)}>{open ? 'إخفاء الأجوبة' : 'شوف الأجوبة'}</Btn></div>}
    {open && <div className="a-lines">{l === null ? <p className="hint">لحظة...</p> : <ul>{l.map((y) => <li key={y.k}><span dir="auto"><b>{y.q}</b><br />{y.a}{!!y.n && <small> · {full(y.n)} مرة</small>}</span><Btn cls="small soft" label="حذف" icon={<PiTrash />} onClick={() => drop(y)} /></li>)}</ul>}</div>}</Card>;
}
/** its ears: the phone's own hearing is weak in Arabic; the company's hardly ever gets a word wrong */
function Ears({ d, put }) {
  const [cap, setCap] = useState(String(d.earcap)), h = d.heard; return <Card title="السماع الدقيق" icon={<PiEar />}><p className="hint">الجوال يغلط كثير في العربي. هنا شركة ElevenLabs هي اللي تكتب كلام المستخدم. كل ألف جملة تقريبًا ريال، من نفس اشتراكك.</p><p className="hint">صوت المستخدم يروح للشركة، فالتطبيق يسأله أول مرة: موافق؟ واللي ما يوافق يبقى على سماع جواله.</p>
    <Row title="السماع الدقيق" sub={d.ear ? 'شغال، مع نسخة الآيفون الجديدة' : 'مقفل'} on={d.ear} onChange={(ear) => act(async () => put(await A('tongue', { ear })), ear ? 'شغال' : 'توقف')} />
    {d.ear && <><Field label="أعلى صرف للسماع في الشهر بالريال" hint={`هذا الشهر: ${Math.round(h.secs / 60)} دقيقة، تقريبًا ${h.spent.toFixed(2)} ريال. إذا وصل الحد، يرجعون لسماع الجوال.`}><In className="in ltr" inputMode="decimal" value={cap} onText={(v) => setCap(v.replace(/[^\d.]/g, '').slice(0, 6))} /></Field><div className="a-btns"><Btn cls="small" disabled={+cap === d.earcap} onClick={() => act(async () => put(await A('tongue', { earcap: +cap || 0 })), 'انحفظ')}>حفظ</Btn></div></>}</Card>;
}
