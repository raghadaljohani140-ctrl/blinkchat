// The sounds people put under their photos and videos: the app's own, those the owner adds, and what people made themselves.
import { useEffect, useState } from 'react';
import { PiEye, PiEyeSlash, PiMusicNotes, PiPencilSimple, PiPlusBold, PiTrash, PiUploadSimpleBold } from 'react-icons/pi';
import { Btn, Field, In, Pick, Switch } from '../shared/ui.jsx';
import { ago, cx, mmss, n } from '../shared/util.js';
import { put, upload } from '../shared/api.js';
import { choose } from '../shared/picture.js';
import { Bars, Cover, KINDS } from '../app/sounds.jsx';
import { fromPhone, hear, silence } from '../app/tune.js';
import { A, Find, List, Page, Tabs, act, ask, drop, oops, sheet, useList } from './kit.jsx';

const change = (id, body) => put('/api/admin/sounds/' + id, body);
export function SoundsAdmin() {
  const q = useList('sounds'), [on, setOn] = useState(0); useEffect(() => silence, []); const flip = (s) => { if (on === s.id) { silence(); setOn(0); } else { setOn(s.id); hear({ ...s, at: 0 }, { end: () => setOn(0) }); } }, edit = (s) => sheet((close) => <Edit s={s} close={close} done={q.reload} />);
  return <Page title="الأصوات" sub="الناس يضيفونها على صورهم وفيديوهاتهم. أصوات التطبيق كلها برخص تسمح باستخدامها، وأنت تضيف اللي عندك حقه." end={<Btn icon={<PiPlusBold />} onClick={() => edit(null)}>إضافة صوت</Btn>}><Find value={q.s} onChange={q.set} placeholder="ابحث باسم الصوت أو الفنان" /><Tabs q={q} items={[['', 'الكل'], ['app', 'أصوات التطبيق'], ['added', 'اللي أضفتها'], ['people', 'أصوات الناس'], ['hidden', 'المخفية']]} />
    <List q={q} icon={<PiMusicNotes />} empty="ما فيه أصوات هنا" row={(s) => <article key={s.id} className="a-item a-snd"><button className="snd-m" aria-label={on === s.id ? 'إيقاف' : 'تشغيل'} onClick={() => flip(s)}><Cover s={s} on={on === s.id}>{on === s.id ? <Bars /> : null}</Cover><span className="snd-t"><b>{s.title}</b><small>{s.by || '—'}<i>{mmss(s.secs)}</i>{s.cat && <i>{KINDS[s.cat]}</i>}<i>استخدمه {n(s.uses)}</i>{!s.own && <i>{ago(s.at)}</i>}</small></span></button>
      <div className="a-btns">{!s.user && <Btn cls="small soft" icon={<PiPencilSimple />} onClick={() => edit(s)}>تعديل</Btn>}<Btn cls={cx('small soft')} icon={s.state === 'hidden' ? <PiEye /> : <PiEyeSlash />} onClick={() => act(async () => { await change(s.id, { hidden: s.state !== 'hidden' }); q.reload(); }, s.state === 'hidden' ? 'رجع للناس' : 'اختفى، وانقطع من البلينكسات اللي تستخدمه')}>{s.state === 'hidden' ? 'إظهار' : 'إخفاء'}</Btn>{!s.own && <Btn cls="small soft" icon={<PiTrash />} onClick={async () => { if (await ask('حذف الصوت؟', `«${s.title}» ينشال من كل البلينكسات وما يرجع.`, { ok: 'حذف', danger: true })) act(async () => { await drop('sounds/' + s.id); q.reload(); }, 'انحذف الصوت'); }}>حذف</Btn>}</div></article>} /></Page>;
}
function Edit({ s, close, done }) {
  const [f, set] = useState({ title: s?.title || '', artist: s ? s.by : '', cat: s?.cat || '' }), [got, setG] = useState(null), [right, setR] = useState(false), [p, setP] = useState(0), up = (k) => (v) => set((x) => ({ ...x, [k]: v }));
  const file = async () => { const [x] = await choose('audio/*,.mp3,.m4a,.wav'); if (!x) return; try { const g = await fromPhone(x); setG(g); if (!f.title) up('title')(g.title); } catch (e) { oops(e); } };
  const save = async () => { if (s) { if (await act(() => change(s.id, f), 'انحفظ')) { close(); done(); } return; } const ok = await act(async () => { const m = await upload(got.blob, 'audio', { secs: got.secs, onProgress: setP }); return A('sounds', { ...f, media: m.id, secs: got.secs, wave: got.wave, right }); }, 'انضاف الصوت'); setP(0); if (ok) { close(); done(); } };
  return <div className="report"><h3>{s ? 'تعديل الصوت' : 'إضافة صوت'}</h3>{!s && <Btn cls="soft wide" icon={<PiUploadSimpleBold />} onClick={file}>{got ? `${got.title || 'الملف جاهز'} · ${mmss(got.secs)}` : 'اختيار الملف (MP3 أو M4A أو WAV)'}</Btn>}<Field label="اسم الصوت"><In value={f.title} onText={up('title')} maxLength={60} /></Field><Field label="الفنان أو المصدر"><In value={f.artist} onText={up('artist')} maxLength={60} /></Field><Field label="النوع"><Pick value={f.cat} onChange={up('cat')} empty="بدون" items={Object.entries(KINDS)} /></Field>
    {!s && <div className="row in-row"><span className="row-t"><b>عندي حق استخدام هذا الصوت</b><small>الأغاني المعروفة تحتاج ترخيص من أصحابها. بدونه يقدرون يطلبون حذفها، وقد يرفض متجر أبل التطبيق بسببها.</small></span><Switch on={right} onChange={setR} label="عندي حق استخدام هذا الصوت" /></div>}<Btn cls="wide" disabled={!f.title.trim() || (!s && (!got || !right))} onClick={save}>{p > 0 ? `جاري الرفع ${Math.round(p * 100)}%` : s ? 'حفظ' : 'إضافة'}</Btn></div>;
}
