// «لمّة» in the panel: how much it is used, how many people it has brought to the app, and how big one may get. Never what is in one.
import { useState } from 'react';
import { PiCamera, PiChartBar, PiSlidersHorizontal } from 'react-icons/pi';
import { Field, In, Wait, useLoad } from '../shared/ui.jsx';
import { Spark } from '../shared/charts.jsx';
import { DAY, bytes, digits, full } from '../shared/util.js';
import { A, Btn, Card, Info, Page, act, may } from './kit.jsx';

const Stat = ({ l, v }) => <div className="card a-kpi"><span><small>{l}</small><b>{v}</b></span></div>, today = () => Math.floor((Date.now() + 3 * 36e5) / DAY);
export function LammaAdmin() {
  const q = useLoad('almm', () => A('lamma')); return <Page title="لمّة"><Wait q={q}>{(d) => { const days = new Map(d.days.map((x) => [x.day, x.made])), t = today(), l = Array.from({ length: 30 }, (_, i) => t - 29 + i).map((k) => ({ x: String(new Date(k * DAY).getUTCDate()), y: days.get(k) || 0 })); return <><div className="a-kpis four"><Stat l="لمّات آخر 30 يوم" v={full(d.month.made)} /><Stat l="ناس جابتهم للتطبيق" v={full(d.month.fresh)} /><Stat l="لقطات آخر 30 يوم" v={full(d.month.shots)} /><Stat l="مقفلة الحين" v={full(d.now)} /></div>
    <div className="a-cols"><div className="a-col"><Card title="اللمّات كل يوم" icon={<PiChartBar />}><Spark data={l} bars /></Card></div><div className="a-col"><Card title="من البداية" icon={<PiCamera />}><Info items={[['اللمّات', full(d.all)], ['ناس دخلوا لمّة', full(d.people)], ['متوسط الناس في اللمّة', full(d.size)], ['اللقطات', full(d.shots)], ['مساحتها', bytes(d.bytes)]]} /></Card>{may('settings') && <Limits v={d.set} done={q.reload} />}</div></div></>; }}</Wait></Page>;
}
function Limits({ v, done }) {
  const [x, set] = useState({ people: String(v.people), shots: String(v.shots), days: String(v.days) }), put = (k) => (y) => set({ ...x, [k]: digits(y).replace(/\D/g, '').slice(0, 3) }), same = Object.keys(x).every((k) => x[k] === String(v[k])), row = (k, l) => <Field label={l}><In value={x[k]} onText={put(k)} className="in ltr" inputMode="numeric" /></Field>;
  return <Card title="الحدود" icon={<PiSlidersHorizontal />}>{row('people', 'أكثر عدد في اللمّة')}{row('shots', 'أكثر لقطات للشخص')}{row('days', 'أبعد موعد (يوم)')}<Btn cls="small" disabled={same || Object.values(x).some((y) => !+y)} onClick={() => act(async () => { await A('settings/lamma', { people: +x.people, shots: +x.shots, days: +x.days }); await done(); }, 'انحفظت')}>حفظ</Btn></Card>;
}
