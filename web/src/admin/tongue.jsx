// The voice of the character (server/lib/tongue.js): which company makes it, the key, the two voices, how high they are, and what may be spent in a month.
import { useEffect, useState } from 'react';
import { PiArrowSquareOut, PiKey, PiPlayFill, PiTrash, PiWarning, PiWaveform } from 'react-icons/pi';
import { Btn, Field, In, Row, Seg, Wait, useLoad } from '../shared/ui.jsx';
import { ago, cx, full } from '../shared/util.js';
import { A, Card, Page, act, ask, oops, tryIt } from './kit.jsx';

const SITE = { humain: 'https://voice.humain.com', eleven: 'https://elevenlabs.io/app/developers/api-keys' }, HELLO = 'هلا والله! أبشر من عيوني، هذي الخريطة.', riyal = (v) => `${v.toFixed(2)} ريال`;
const lineOf = (d) => (!d.on ? 'موقف: ترد كتابة بس.' : !d.key ? 'ينتظر المفتاح. لين تحطه ترد كتابة بس.' : d.trouble ? d.trouble.say : d.speaks ? `شغال. صرف هذا الشهر ${riyal(d.spent)}.` : 'وصل حد الصرف الشهري: ترد كتابة بس.');
let ac = null, now = null; const LAW = Float32Array.from({ length: 256 }, (_, i) => { const u = ~i & 255, e = (u >> 4) & 7, s = (((u & 15) << 3) + 132 << e) - 132; return (u & 128 ? -s : s) / 32768; });
async function hearIt(body, up) {
  ac ||= new (window.AudioContext || window.webkitAudioContext)(); ac.resume(); const r = await fetch('/api/admin/tongue/try', { method: 'POST', headers: { 'x-blink': '1', 'content-type': 'application/json' }, body: JSON.stringify(body), credentials: 'same-origin' }); if (!r.ok) throw new Error((await r.json().catch(() => null))?.message || 'ما نجحت التجربة.');
  const raw = await r.arrayBuffer(); let a; if (r.headers.get('content-type') === 'audio/mpeg') a = await ac.decodeAudioData(raw); else { const b = new Uint8Array(raw); a = ac.createBuffer(1, b.length, 24000); const f = a.getChannelData(0); for (let i = 0; i < b.length; i++) f[i] = LAW[b[i]]; } try { now?.stop(); } catch { /* it was over */ } now = ac.createBufferSource(); now.buffer = a; now.playbackRate.value = up; now.connect(ac.destination); now.start();
}
export function TongueAdmin() {
  const q = useLoad('tongue', () => A('tongue')), put = (r) => q.patch(() => r);
  return <Page title="صوت الشخصية" sub="الشخصية المتكلمة في التطبيق تتكلم بصوت سعودي طبيعي"><Wait q={q}>{(d) => <div className="a-cols"><div className="a-col"><Main d={d} put={put} /><Key key={d.by} d={d} put={put} /></div><div className="a-col">{d.key && <Voices key={d.by + d.key} d={d} put={put} />}</div></div>}</Wait></Page>;
}
const Main = ({ d, put }) => <Card><Row title="صوت طبيعي للشخصية" sub={<span className={cx(d.on && d.key && d.trouble && 'bad')}>{lineOf(d)}</span>} on={d.on} onChange={(on) => act(async () => put(await A('tongue', { on })), on ? 'شغال' : 'توقف')} /><div className="a-three"><span><b>{full(d.letters)}</b><small>حرف هذا الشهر</small></span><span><b className="ltr">{d.spent.toFixed(2)}</b><small>ريال تقريبًا</small></span><span><b className="ltr">{d.cap}</b><small>حد الشهر بالريال</small></span></div></Card>;
function Key({ d, put }) {
  const [key, setKey] = useState(''), [cap, setCap] = useState(String(d.cap)), name = d.makers.find((m) => m.k === d.by).name;
  const save = async () => { const r = await tryIt(() => A('tongue', { ...(key ? { key: key.trim() } : {}), cap: +cap || 0 }), null); if (!r) return; put(r); setKey(''); act(async () => {}, key ? 'المفتاح شغال ✓' : 'انحفظ'); };
  return <Card title="شركة الصوت" icon={<PiKey />} end={<em className={cx('tag', d.key && !d.trouble ? 'ok' : d.trouble ? 'bad' : '')}>{d.trouble ? 'فيه مشكلة' : d.key ? 'شغال' : 'ينتظر المفتاح'}</em>}>
    {d.key && d.trouble && <p className="a-warn"><PiWarning /><span>{d.trouble.say} <small>{ago(d.trouble.at)}</small></span></p>}
    <Seg value={d.by} onChange={async (by) => { if (by !== d.by && (!d.key || (await ask('تغيير الشركة؟', 'ينحذف المفتاح الحالي، وتحط مفتاح الشركة الثانية.', { ok: 'تغيير' })))) act(async () => put(await A('tongue', { by }))); }} items={[{ v: 'humain', label: 'HUMAIN (سعودية)' }, { v: 'eleven', label: 'ElevenLabs' }]} />
    <Field label="المفتاح (API key)" hint={d.key ? `المحفوظ: ${d.key}` : 'يبقى في سيرفرك وما يظهر لأحد'}><In type="password" autoComplete="off" className="in ltr" value={key} onText={setKey} placeholder={d.key ? '••••••••' : undefined} /></Field>
    {!d.key && <ol className="a-steps"><li>افتح موقع {name} وسوّ حساب.</li><li>من <b className="ltr">API Keys</b> سوّ مفتاح جديد وانسخه.</li><li>الصقه فوق، ثم «حفظ وتجربة».</li></ol>}
    <Field label="أعلى صرف في الشهر بالريال" hint="إذا وصله ترد كتابة بس لين يبدأ الشهر الجديد"><In className="in ltr" inputMode="decimal" value={cap} onText={(v) => setCap(v.replace(/[^\d.]/g, '').slice(0, 6))} /></Field>
    <div className="a-btns"><Btn icon={<PiKey />} disabled={!key && +cap === d.cap} onClick={save}>حفظ{key ? ' وتجربة' : ''}</Btn><a className="btn soft small" href={SITE[d.by]} target="_blank" rel="noopener"><PiArrowSquareOut />موقع {name}</a>{d.key && <Btn cls="small soft" icon={<PiTrash />} onClick={async () => { if (await ask('حذف المفتاح؟', 'ترجع الشخصية ترد كتابة بس.', { ok: 'حذف', danger: true })) act(async () => put(await A('tongue', { key: '' })), 'انحذف المفتاح'); }}>حذف المفتاح</Btn>}</div></Card>;
}
function Voices({ d, put }) {
  const [l, setL] = useState(null), [say, setSay] = useState(''), [text, setText] = useState(HELLO), [up, setUp] = useState(d.up); useEffect(() => { A('tongue/voices').then((r) => { setL(r.list); setSay(r.say || ''); }).catch((e) => { setL([]); setSay(e.message); }); }, []);
  const play = (body) => hearIt({ text, ...body }, up).catch(oops), part = (k, title, sex) => <><h4 className="a-voice-h">{title}</h4><div className="a-voices">{[...(l || [])].sort((a, b) => (b.sex === sex) - (a.sex === sex)).map((v) => <span key={v.id} className={cx('a-voice', d[k] === v.id && 'on')}><Btn cls="small soft" label={`اسمع ${v.name}`} icon={<PiPlayFill />} onClick={() => play({ voice: v.id })} /><button onClick={() => act(async () => { const r = await A('tongue', { [k]: v.id }); put(r); if (v.far) A('tongue/voices').then((x) => setL(x.list)).catch(() => {}); }, 'تم')}><b dir="auto">{v.name}</b>{(v.from || v.far) && <small dir="auto">{v.from}{v.far ? ' · من المكتبة' : ''}</small>}</button></span>)}</div></>;
  return <Card title="الأصوات" icon={<PiWaveform />}>
    <Field label="جملة التجربة"><In value={text} onText={setText} maxLength={200} /></Field>
    <label className="a-pitch"><span>رفع النبرة (كرتوني أكثر)</span><input type="range" min="0.9" max="1.35" step="0.01" value={up} onChange={(e) => setUp(+e.target.value)} onPointerUp={() => up !== d.up && act(async () => put(await A('tongue', { up })), 'انحفظت')} /><b className="ltr">{Math.round((up - 1) * 100)}%</b></label>
    {l === null ? <p className="hint">نجيب الأصوات...</p> : !l.length ? <p className="hint">{say || 'ما فيه أصوات في هذا الحساب.'}</p> : <>{part('him', 'صوت شخصية الرجل', 'm')}{part('her', 'صوت شخصية المرأة', 'f')}</>}</Card>;
}
