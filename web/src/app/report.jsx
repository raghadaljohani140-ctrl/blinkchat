import { useState } from 'react';
import { api } from '../shared/api.js';
import { Area, Btn, Chips, sheet, tryIt } from '../shared/ui.jsx';
import { REASONS } from '../shared/util.js';
export const reportSheet = (kind, ref) => sheet((close) => <Report {...{ kind, ref_: ref, close }} />);
function Report({ kind, ref_, close }) { const [r, set] = useState(''), [d, setD] = useState(''); const send = async () => { if (await tryIt(() => api('/api/reports', { kind, ref: ref_, reason: r, details: d }), 'وصل بلاغك، ونراجعه في أقرب وقت')) close(true); }; return <div className="report"><h3>وش المشكلة؟</h3><p className="sub">بلاغك سري، والطرف الثاني ما يعرف من بلّغ.</p><Chips value={r} onChange={set} items={Object.entries(REASONS).map(([v, label]) => ({ v, label }))} />{r && <Area value={d} onText={setD} maxLength={500} placeholder="تفاصيل تساعدنا (اختياري)" />}{r === 'scam' || r === 'violence' || r === 'minor' ? <p className="tip">إذا كان فيه خطر أو ابتزاز، بلّغ أيضًا عبر تطبيق «كلنا أمن».</p> : null}<Btn cls="wide danger" disabled={!r} onClick={send}>إرسال البلاغ</Btn></div>; }
