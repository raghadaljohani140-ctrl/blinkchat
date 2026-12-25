// The ten most watched people of the week, by number (server/lib/ten.js). Whoever holds the same place again the next day has a flame there, with the number of
// days in a row; it goes out when somebody else takes the place. A place that nobody holds yet waits for a clip. Their story stands for them, as in the
// bubbles above, and a touch plays it and goes on with the places after it; whoever has none is there with their own picture. What went to «بلينك» only brings them views
import { PiPlusBold } from 'react-icons/pi';
import { Avatar } from '../shared/ui.jsx';
import { cx, plural } from '../shared/util.js';
import { useMe } from './state.js';
import { go } from './nav.jsx';
import { Tale, face } from './bits.jsx';
import { toAll } from './profile.jsx';

const Flame = () => <svg className="tflame" viewBox="0 0 24 28" aria-hidden="true"><path fill="#ff5a1f" d="M12.4.8c.9 4.3 3 6.500 5.100 9 2.100 2.500 3.500 4.900 3.500 8a9 9 0 0 1-18 0c0-3.300 1.700-5.700 3.500-7.800.500 1.900 1.400 3.100 2.700 3.700C8.900 8.900 9.900 4.300 12.400.800Z" /><path fill="#ffc233" d="M12 26.800a5.100 5.100 0 0 1-5.100-5.100c0-2.500 1.600-4.100 2.900-5.700.500 1.300 1.200 2 2.100 2.400.200-1.600.700-2.900 1.600-4 1.700 2.200 3.600 4.300 3.600 7.300a5.100 5.100 0 0 1-5.100 5.100Z" /></svg>;
const Num = ({ n }) => <svg className={cx('tnum', n > 9 && 'wide')} viewBox={n > 9 ? '0 0 66 48' : '0 0 40 48'} aria-hidden="true"><text x="50%" y="39" textAnchor="middle">{n}</text></svg>;
export function Ten({ list }) {
  const me = useMe(), by = new Map(list.map((x) => [x.place, x])), up = list.filter((x) => x.stories?.length);
  return <div className="hs tens">{Array.from({ length: 10 }, (_, i) => i + 1).map((p) => {
    const x = by.get(p), mine = x?.user?.id === me.id;
    if (!x) return <button key={p} className="tenb free" aria-label={`المركز ${p} فاضي`} onClick={toAll}><span className="tenf"><i className="teng"><PiPlusBold /></i><Num n={p} /></span></button>;
    if (!x.user) return null; // one of us two has blocked the other
    return <button key={p} className={cx('tenb', 'p' + p, mine && 'mine')} aria-label={`المركز ${p}: ${x.user.name}${x.days > 1 ? `، ${plural(x.days, '', 'يومين', 'أيام', 'يوم')} على التوالي` : ''}`} onClick={() => (up.includes(x) ? go('story', { list: up.slice(up.indexOf(x)) }) : mine ? go('me') : go('user', { name: x.user.username }))}>
      <span className="tenf">{up.includes(x) ? <Tale s={face(x.stories)} size={78} ring="ten" /> : <Avatar u={x.user} s={78} ring="ten" />}{x.days > 1 && <span className="tend"><Flame /><b>{x.days}</b></span>}<Num n={p} /></span><b className="tenn">{mine ? 'أنت' : x.user.name}</b></button>;
  })}</div>;
}
