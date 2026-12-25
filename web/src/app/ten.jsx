// The ten most watched people of the week, by number (server/lib/ten.js), over the whole of a page: the first is large, and under them stand the others, three in a row,
// so that all ten are seen at once. Whoever holds the same place again the next day has a flame there, with the number of days in a row; it goes out when somebody else
// takes the place. A place that nobody holds yet waits for a clip. Their story stands for them, and a touch plays it and goes on with the places after it; whoever has
// none is there with their own picture. What went to «بلينك» only brings them views
import { useEffect, useRef, useState } from 'react';
import { PiEyeBold, PiPlusBold } from 'react-icons/pi';
import { media } from '../shared/api.js';
import { Avatar, Name } from '../shared/ui.jsx';
import { cx, n, plural } from '../shared/util.js';
import { useMe } from './state.js';
import { go } from './nav.jsx';
import { Shot, Thumb, face } from './bits.jsx';
import { toAll } from './profile.jsx';

const Flame = () => <svg className="tflame" viewBox="0 0 24 28" aria-hidden="true"><path fill="#ff5a1f" d="M12.4.8c.9 4.3 3 6.500 5.100 9 2.100 2.500 3.500 4.900 3.500 8a9 9 0 0 1-18 0c0-3.300 1.700-5.700 3.500-7.800.500 1.900 1.400 3.100 2.700 3.700C8.900 8.900 9.900 4.300 12.400.800Z" /><path fill="#ffc233" d="M12 26.800a5.100 5.100 0 0 1-5.100-5.100c0-2.500 1.600-4.100 2.900-5.700.500 1.300 1.200 2 2.100 2.400.200-1.600.700-2.900 1.600-4 1.700 2.200 3.600 4.300 3.600 7.300a5.100 5.100 0 0 1-5.100 5.100Z" /></svg>;
const PLACES = Array.from({ length: 10 }, (_, i) => i + 1), AGAIN = 180e3; // a clip that has been played here does not play again for as long
// the first place is alive: the picture is there in full, and a clip plays inside it, once and without a sound, while the page is what the person sees
function Living({ s, live }) {
  const film = s.kind === 'video', saver = useMe().prefs.saver, [open, setOpen] = useState(!document.hidden), [ok, setOk] = useState(false), [over, setOver] = useState(false), ended = useRef(0), on = live && open && !saver && !matchMedia('(prefers-reduced-motion: reduce)').matches;
  useEffect(() => { const v = () => setOpen(!document.hidden); document.addEventListener('visibilitychange', v); return () => document.removeEventListener('visibilitychange', v); }, []);
  useEffect(() => { if (!film) return; if (!on) setOk(false); else if (Date.now() - ended.current > AGAIN) setOver(false); }, [on, film]);
  return <><Thumb m={s.media} fx={s.fx} overlay={s.overlay} />{(!film || (on && !over)) && <span className={cx('inplay', ok && 'on')}><Shot m={s.media} fx={s.fx} overlay={s.overlay} play={film && on} near muted onReady={() => setOk(true)} onEnd={() => { ended.current = Date.now(); setOver(true); setOk(false); }} /></span>}</>;
}
// a photo of theirs fills the place too; a character or a letter stands in the middle of it
const Own = ({ u, first }) => (u.avatar ? <span className="thumb"><img src={media(u.avatar, !first)} alt="" onError={(e) => { if (/thumb/.test(e.target.src)) e.target.src = media(u.avatar); }} /></span> : <span className="tenown"><Avatar u={u} s={first ? 148 : 66} /></span>);
export function Ten({ list, live }) { // without a list: it is on its way, and the ten places stand there already
  const me = useMe(); if (!list) return <div className="tens" role="progressbar" aria-label="جاري التحميل">{PLACES.map((p) => <span key={p} className={cx('tenc', p === 1 && 'first', 'p' + p)}><b className="tenn">{p}</b></span>)}</div>;
  const by = new Map(list.map((x) => [x.place, x])), up = list.filter((x) => x.stories?.length), places = PLACES.filter((p) => !by.has(p) || by.get(p).user); // left out: one of us two has blocked the other
  return <div className="tens">{places.map((p, i) => {
    const x = by.get(p), first = !i, mine = x?.user.id === me.id;
    if (!x) return <button key={p} className={cx('tenc free', first && 'first', 'p' + p)} aria-label={`المركز ${p} فاضي`} onClick={toAll}><i className="ringed"><PiPlusBold /></i><b className="tenn">{p}</b></button>;
    return <button key={p} className={cx('tenc', first && 'first', 'p' + p, mine && 'mine')} aria-label={`المركز ${p}: ${x.user.name}${x.days > 1 ? `، ${plural(x.days, '', 'يومين', 'أيام', 'يوم')} على التوالي` : ''}`} onClick={() => (up.includes(x) ? go('story', { list: up.slice(up.indexOf(x)) }) : mine ? go('me') : go('user', { name: x.user.username }))}>
      {!up.includes(x) ? <Own u={x.user} first={first} /> : first ? <Living key={face(x.stories).id} s={face(x.stories)} live={live} /> : <Thumb m={face(x.stories).media} fx={face(x.stories).fx} overlay={face(x.stories).overlay} />}
      {x.days > 1 && <span className="tend"><Flame /><b>{x.days}</b></span>}<b className="tenn">{p}</b><span className="tenw"><b>{mine ? 'أنت' : first ? <Name u={x.user} tag={false} /> : x.user.name}</b>{first && x.n > 0 && <small><PiEyeBold />{n(x.n)}</small>}</span></button>;
  })}</div>;
}
