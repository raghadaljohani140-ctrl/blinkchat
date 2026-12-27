// A friend's link, opened by somebody who is not signed in: whose it is, and the way to them. A person, a public blink that plays right here, or a place.
import { useEffect, useState } from 'react';
import { PiAppleLogoFill, PiMapPinFill, PiSpeakerHighFill, PiSpeakerSlashFill, PiStarFill } from 'react-icons/pi';
import { api, media } from '../shared/api.js';
import { Avatar, Btn, Eyes, Logo, Name } from '../shared/ui.jsx';
import { cityName, isIOS, native } from '../shared/util.js';
import { bus, useConfig } from './state.js';
import { Shot, wide } from './bits.jsx';
import { Spots } from './sounds.jsx';
import { Won } from './prize.jsx';
import { hourOf } from './lamma.jsx';

export const firstName = (u) => u.name.trim().split(/\s+/)[0];
const at = () => (/^\/(u|s|p)\/[^/]+/.test(location.pathname) ? { p: location.pathname } : null);
// «door»: another link has come while the page was already here, as the iPhone app brings them (window.blinkOpen)
export function useDoor() { const [here, look] = useState(at), [d, set] = useState(here ? undefined : null); useEffect(() => bus.on('door', () => { set(undefined); look(at()); }), []); useEffect(() => { if (!here) return undefined; const t = setTimeout(() => set((x) => x ?? null), 3500); api('/api/door?at=' + encodeURIComponent(here.p)).then((r) => set(r.door), () => set(null)); return () => clearTimeout(t); }, [here]); return d; }

// on an iPhone the app comes first, for the camera and the notifications; the browser stays open to everybody
export function Ways({ go, d }) {
  const c = useConfig(), get = isIOS && !native && c?.app?.ios, who = d?.kind === 'user' && firstName(d.user);
  if (!get) return <><Btn cls="deep wide" onClick={() => go('join')}>{who ? `إنشاء حساب وإضافة ${who}` : 'إنشاء حساب'}</Btn><Btn cls="white wide" onClick={() => go('login')}>تسجيل الدخول</Btn></>;
  return <><a className="btn deep wide" href={get} target="_blank" rel="noopener"><PiAppleLogoFill /><span>نزّل التطبيق</span></a>{/testflight/.test(get) && <small className="getnote">يُنزَّل TestFlight من أبل أولًا، ومنه بلينك شات</small>}<Btn cls="white wide" onClick={() => go('join')}>إنشاء حساب من المتصفح</Btn><button className="link" onClick={() => go('login')}>لديّ حساب</button></>;
}
function Clip({ d, go }) {
  const [quiet, hush] = useState(true), m = d.media, heard = m.kind === 'video' || !!d.sound;
  return <div className="door clip"><div className="stage-w fb"><div className="stage"><Shot m={m} fx={d.fx} overlay={d.overlay} sound={d.sound} cover={!wide(m)} loop muted={quiet} /><div className="f-shade" /><Spots s={d} cover={!wide(m)} still />{d.prize && <Won p={d.prize} />}</div></div>
    <Logo h={24} />{heard && <button className="hearit" aria-label={quiet ? 'تشغيل الصوت' : 'كتم الصوت'} onClick={() => hush(!quiet)}>{quiet ? <PiSpeakerSlashFill /> : <PiSpeakerHighFill />}</button>}
    <div className="door-c"><span className="door-u"><Avatar u={d.user} s={46} now /><b><Name u={d.user} tag={false} /></b></span>{d.text && <p>{d.text}</p>}<Ways go={go} d={d} /></div></div>;
}
export function Door({ d, go }) {
  if (d.kind === 'story') return <Clip d={d} go={go} />; const p = d.place;
  if (d.kind === 'lamma') return <div className="hello door"><header><Logo h={26} /></header><div className="hello-t"><Eyes cls="door-e" /><h1>{d.lamma.name}</h1><p>{`${firstName(d.user)} يدعوك · تُفتح ${hourOf(d.lamma.opens)}`}</p><b className="lamcode"><bdi dir="ltr">{(location.pathname.split('/s/l')[1] || '').toUpperCase().replace(/^(...)/, '$1 ')}</bdi></b></div><div className="hello-b"><Ways go={go} d={d} /></div></div>;
  return <div className="hello door"><header><Logo h={26} /></header><div className="hello-t">{p ? <><span className="door-p">{p.cover ? <img src={media(p.cover)} alt="" /> : <PiMapPinFill />}</span><h1>{p.name}</h1>{(p.ratings > 0 || p.city) && <p className="door-r">{p.ratings > 0 && <><PiStarFill />{p.stars.toFixed(1)}</>}{p.ratings > 0 && p.city && <i>•</i>}{cityName(p.city)}</p>}<p>شاهد عروضه وتقييماته وكيف تصل إليه، في بلينك شات.</p></> : <><Avatar u={d.user} s={148} now /><h1><Name u={d.user} tag={false} /></h1><p className="ltr">{d.user.username}</p><p>{d.user.host ? 'الحساب الرسمي لبلينك شات.' : `أضف ${firstName(d.user)} على بلينك شات، وتبادلا اللقطات والمحادثات.`}</p></>}</div><div className="hello-b"><Ways go={go} d={d} /></div></div>;
}
