import { useEffect, useMemo, useRef, useState } from 'react';
import { fxCss } from './fx.js';
import { PiCompassBold, PiPlayBold, PiMapPinBold, PiPlayFill, PiCompassFill, PiMapPinFill, PiMagnifyingGlassBold, PiUserPlusBold, PiBellBold, PiSpeakerHighBold, PiSpeakerSlashBold, PiUsersThreeBold, PiUsersThreeFill } from 'react-icons/pi';
import { Avatar, Back, Btn, IconBtn, Talk, TalkFull, Wink, closeSheets, sheet, toast, tryIt } from '../shared/ui.jsx';
import { cx, keep, native } from '../shared/util.js';
import { api, media, mediaOf } from '../shared/api.js';
import { app, bus, lamBar, taleRow, lammaNews, unreadChats, useMe } from './state.js';
import { back, go, nav, tab } from './nav.jsx';
import { appCam } from './lens.js';
import { pullDown } from './move.js';
import { soon, useTune, warm } from './tune.js';

// One low line: friends and notices, the page's name, search and my own page. It goes up with the page and comes back with the first pull down.
export const face = (l) => l.find((s) => !s.seen) || l.at(-1); // the picture that stands for somebody's stories: the first new one, or the last
// a story in the ring of whoever posted it; mine takes the place of my own picture while it lasts
export const Tale = ({ s, size, seen, ring }) => <span className={cx('av tale', ring ? 'ring-' + ring : seen ? 'ring-dim' : 'ring-story', size > 53 && 'wideg')} style={{ width: size, height: size }}><Thumb m={s.media} fx={s.fx} overlay={s.overlay} /></span>;
export function Mine({ size }) { const me = useMe(), t = me.tale; return t && t.exp > Date.now() ? <Tale s={t} size={size} /> : <Avatar u={me} s={size} ring="gold" />; }
export function TabHead({ title, news, glass, rolls = !glass, pull }) { // rolls: it goes away with the page, and comes back with the first move up
  // glass: over a picture, where it stays; pull: how the page answers to being pulled down (move.js)
  const unread = app.use((s) => s.unread), reqs = app.use((s) => s.reqs), box = useRef(), mark = useRef(), get = useRef(news); get.current = news;
  useEffect(() => {
    const h = box.current, b = h.parentElement.querySelector('.body, .feed'); if (!b) return undefined; let last = b.scrollTop, up = 0;
    const on = () => { const y = b.scrollTop < 2 ? 0 : Math.min(b.scrollTop, b.scrollHeight - b.clientHeight); up = y ? Math.max(0, Math.min(h.offsetHeight, up + y - last)) : 0; last = y; h.style.transform = up ? `translateY(${-up}px)` : ''; h.classList.toggle('over', y > 4); };
    if (rolls) b.addEventListener('scroll', on, { passive: true }); const off = get.current ? pullDown(b, mark.current, () => get.current(), pull) : null; return () => { b.removeEventListener('scroll', on); off?.(); };
  }, []);
  return <><i className="clockbg" /><i className="pullmark" ref={mark}><u /></i><header className={cx('tabhead', glass && 'glass')} ref={box}><div className="ends"><IconBtn label="الأصدقاء" onClick={() => go('friends', { tab: reqs ? 'got' : 'add' })}><PiUserPlusBold />{reqs > 0 && <b className="bub">{reqs}</b>}</IconBtn><IconBtn label="الإشعارات" onClick={() => go('notes')}><PiBellBold />{unread > 0 && <b className="bub">{unread > 99 ? '99+' : unread}</b>}</IconBtn></div>{typeof title === 'string' ? <h1>{title}</h1> : title}<div className="ends"><IconBtn label="بحث" onClick={() => go('search')}><PiMagnifyingGlassBold /></IconBtn><button className="mebtn" aria-label="حسابي" onClick={() => go('me')}><Mine size={44} /></button></div></header></>;
}
const ITEMS = [['explore', 'بلينك', PiCompassBold, PiCompassFill], ['blinks', 'البلينكسات', PiPlayBold, PiPlayFill], ['camera', 'الكاميرا', Wink, Wink], ['chats', 'المحادثات', Talk, TalkFull], ['ads', 'حولك', PiMapPinBold, PiMapPinFill]], LAM = ['ads', 'لمّة', PiUsersThreeBold, PiUsersThreeFill];
export function TabBar() { // the same five places on every page: nothing in it moves, only the sign of the page in sight is filled. Under the camera it is glass
  const { tab: cur, bare, eye } = nav.use(), dark = cur === 'explore', n = app.use((s) => unreadChats(s.chats)), fresh = app.use((s) => s.tales > s.talesSeen), away = app.use(taleRow), lam = app.use((s) => lammaNews(s.lammas)), cam = cur === 'camera', swap = app.use(lamBar), map = app.use((s) => s.talk === 'map') && swap, spot = swap ? 'ads' : 'chats'; /* where the gatherings are */ if (cam && bare) return null;
  const press = (k) => { if (k === 'chats' && map) app.set({ talk: 'chats' }); /* the sign of the chats always leads to the chats */ if (cur !== k) tab(k); else if (k === 'explore') bus.emit('again'); else if (k === 'ads' && document.querySelector('.page.on .around')) bus.emit('recenter'); else if (k !== 'chats' || !map) document.querySelector('.page.on .body')?.scrollTo({ top: 0, behavior: 'smooth' }); };
  return <nav className={cx('tabbar', (cam || dark) && 'dark', (eye || dark) && 'moving')} aria-label="الأقسام">{ITEMS.map((x) => (swap && x[0] === 'ads' ? LAM : x)).map(([k, l, I, F]) => <button key={k} className={cx(cur === k && 'on', k === 'camera' && 'tabcam')} aria-label={l} aria-current={cur === k ? 'page' : undefined} onPointerDown={k === 'camera' && !cam && appCam ? () => appCam('warm') : undefined} onClick={() => press(k)}>{cur === k ? <F /> : <I />}{k === 'chats' && n > 0 && <b className="pip" aria-label={`${n} غير مقروءة`}>{n > 99 ? '99+' : n}</b>}{k === spot && (swap || !n) && lam && cur !== k && <b className="pip dotp" aria-label="لمّة جديدة" />}{k === (away ? 'chats' : 'blinks') && fresh && !(away && n > 0) && cur !== k && <b className="pip dotp" aria-label="بلينكسات جديدة" />}</button>)}</nav>;
}
export const Screen = ({ title, children, end, plain, foot, cls, onBack, sub }) => <div className={cx('screen', plain && 'plain', cls)}><header className="bar">{onBack !== null && <IconBtn label="رجوع" onClick={onBack || back}><Back /></IconBtn>}<div className="bar-t"><h1>{title}</h1>{sub && <small>{sub}</small>}</div><div className="bar-e">{end}</div></header><div className="body">{children}</div>{foot && <div className="foot">{foot}</div>}</div>;

// ---- photo or video with its filter and drawing on top
export const wide = (m) => m.kind === 'video' && !!m.w && m.w / m.h > 0.8; // a video filmed sideways is shown whole, not cut to its middle
export const Under = ({ m, fx }) => m?.thumb && <img className="under-pic" src={media(m.id, true)} alt="" draggable="false" decoding="sync" style={{ filter: fxCss(fx) }} />; // the small picture is there at once, the real one comes over it
// pictures fetched and unpacked ahead and kept at hand: what comes next is there as a picture, not as an empty page that fills up later
const held = new Map(); export const unpack = (u) => { let h = held.get(u); if (!h) { const i = new Image(); i.src = u; held.set(u, (h = { i, p: i.decode().catch(() => { held.delete(u); }) })); if (held.size > 14) held.delete(held.keys().next().value); } return h.p; };
/** Which of them have something to show by now: the one after it gets ready only then, so that nothing takes the network from the one that is being watched. */
export function useGot() { const [, tick] = useState(0), s = useRef(null), [put] = useState(() => (k) => { if (!s.current.has(k)) { s.current.add(k); tick((x) => x + 1); } }); s.current ||= new Set(); return { has: (k) => s.current.has(k), put }; }
// near: it comes next. iOS fetches nothing of a video but its length until it plays, so this one is set going unheard and stopped at its first picture: then it is there at a touch.
// false: not yet, and nothing of it is asked for, so that the one before it has the network to itself
// still: only held for a while. away: the person has gone on (or how long, in thousandths of a second, until nothing more is seen of it)
export function Shot({ m, fx, overlay, sound, k, ok, near, away, play = true, still = false, loop, muted: quiet, onEnd, onTime, onReady, big = true, cover = true }) {
  const talking = app.use((s) => !!s.call), muted = quiet || talking, /* nothing speaks between two who are on the phone */ v = useRef(), film = m.kind === 'video', [lost, setLost] = useState(false), begun = useRef(false), to = useMemo(() => (k ? `${media(m.id)}?k=${k}` : lost ? media(m.id) : mediaOf(m)), [m.id, k, lost]), src = (begun.current ||= play || near !== false) ? to : undefined, over = overlay && (typeof overlay === 'string' ? media(overlay) : media(overlay.id) + `?k=${overlay.k}`), hush = !!muted || (!!sound && !sound.in), quietRef = useRef(hush), gone = useRef(false); quietRef.current = hush;
  useEffect(() => {
    const e = v.current; if (!e || !src) return undefined; if (play) { let now = false; const loud = soon(() => { now = true; e.muted = quietRef.current; if (e.paused) e.play?.().catch(() => { e.muted = true; e.play().catch(() => {}); }); }); if (!now) { e.muted = true; e.play?.().catch(() => {}); } return loud; } /* the picture moves at once, its sound follows */
    if (!near || e.readyState > 1) { e.pause?.(); return undefined; } let on = true; const off = () => { on = false; e.removeEventListener('playing', stop); }, stop = () => { if (!on) return; off(); e.pause(); if (e.currentTime > 0.1) e.currentTime = 0; };
    e.muted = true; e.addEventListener('playing', stop); e.play?.().catch(off); return off;
  }, [play, src, near]); useTune(sound, { on: play || still, still, muted, v: film ? v : undefined }); useEffect(() => { if (near && !play && sound && sound.in !== 1) warm(sound); }, [near]); // a sound in place of the video's own (in: 0), beside it (2), or already inside it (1)
  useEffect(() => { const e = v.current; return () => { if (e) { e.pause(); e.removeAttribute('src'); e.load(); } }; }, []); // out of the page it would go on holding its line to the server, and the phone's memory, until somebody clears up
  useEffect(() => { const e = v.current; if (loop && play && e?.ended) e.play?.().catch(() => {}); }, [loop]); // it had come to its end already
  useEffect(() => { const e = v.current, first = () => { if (e?.currentTime > 0.05) e.currentTime = 0; }; if (!away) { if (gone.current) first(); gone.current = false; return undefined; } gone.current = true; const t = setTimeout(first, away === true ? 450 : away); return () => clearTimeout(t); }, [!!away]); // whoever comes back to it sees it from its beginning, however quickly
  const fail = () => { if (!k && !lost && src !== media(m.id)) { setLost(true); return; } ok?.(false); onReady?.(); }; // an address that has run out: asked for again, the usual way
  return <div className={cx('shot', cover && 'cover')}>{film ? <video ref={v} src={src} playsInline loop={loop} muted={hush} style={{ filter: fxCss(fx) }} onEnded={onEnd && ((e) => onEnd(e.currentTarget))} onLoadedData={onReady} onTimeUpdate={(e) => onTime?.(Math.min(1, e.target.currentTime / (Number.isFinite(e.target.duration) && e.target.duration ? e.target.duration : m.secs || 1)))} onError={fail} /> : <img src={big ? src : media(m.id, true)} alt="" draggable="false" hidden={!src} style={{ filter: fxCss(fx) }} onLoad={onReady} onError={fail} />}{over && <img className="over" src={over} alt="" draggable="false" />}</div>;
}
// what somebody wrote: a #word opens everything that carries it, an @name opens the person
export const Words = ({ text }) => String(text || '').split(/(#[\p{L}\p{N}_]{2,30}|@[a-zA-Z0-9][a-zA-Z0-9._]{0,22}[a-zA-Z0-9]|@[a-zA-Z0-9])/u).map((x, i) => (i % 2 ? <button key={i} type="button" className="tagw" dir={x[0] === '@' ? 'ltr' : undefined} onClick={(e) => { e.stopPropagation(); closeSheets(); if (x[0] === '#') go('tag', { word: x.slice(1) }); else go('user', { name: x.slice(1).toLowerCase() }); }}>{x}</button> : x));
export const Thumb = ({ m, fx, overlay, cls, alt = '' }) => (m ? <span className={cx('thumb', cls)}>{m.thumb || m.kind === 'image' ? <img src={m.thumb ? media(m.id, true) : mediaOf(m)} alt={alt} loading="lazy" draggable="false" style={{ filter: fxCss(fx) }} /> : <video src={media(m.id) + '#t=0.1'} preload="metadata" muted playsInline style={{ filter: fxCss(fx) }} />}{overlay && <img className="over" src={media(overlay)} alt="" loading="lazy" />}</span> : <span className={cx('thumb none', cls)} />);
export const Sound = ({ on, set }) => <IconBtn label={on ? 'كتم الصوت' : 'تشغيل الصوت'} onClick={(e) => { e.stopPropagation(); set(!on); }}>{on ? <PiSpeakerHighBold /> : <PiSpeakerSlashBold />}</IconBtn>;
export const toHost = () => tryIt(async () => { const r = await api('/api/host', {}); go('chat', { id: r.id }); }); // the chat with the people behind the app
export async function share(url, text) { const u = new URL(url, location.origin).href; if (navigator.share) { try { await navigator.share({ url: u, text }); return; } catch (e) { if (e.name === 'AbortError') return; } } const { copy } = await import('../shared/util.js'); toast((await copy(u)) ? 'تم نسخ الرابط' : u); }
// before the phone puts its question: what the position is for. One way on, and the answer is given to the phone
const why = () => sheet((close) => <div className="geoask"><span className="mappin"><PiMapPinFill /></span><h3>دعنا نعرض لك ما حولك</h3><p>نستخدم موقعك لنعرض لك أقرب العروض والأماكن، وكم تبعد عنك.</p><p>لا يرى أصدقاؤك مكانك إلا إذا شاركته أنت من الخريطة.</p><Btn cls="wide" onClick={() => close(true)}>متابعة</Btn></div>, { stuck: true });
// the person's position, asked for only when a feature needs it, and known to all of them once one has it. ask: look by itself where that disturbs nobody;
// first: this page is about what is near, so it may put the question, one time. The iPhone app cannot be asked what was allowed: it remembers
export const whereAmI = (quiet) => new Promise((ok, no) => { if (!navigator.geolocation) { no(new Error('جهازك لا يدعم تحديد الموقع')); return; } navigator.geolocation.getCurrentPosition((p) => { const x = { lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy, at: Date.now() }; if (!quiet) app.set({ geo: x }); keep.set('geo', 1); ok(x); }, (x) => { if (x.code === 1) keep.set('geo', 0); no(new Error(x.code === 1 ? `اسمح للتطبيق بالوصول لموقعك من إعدادات ${native ? 'الآيفون' : 'المتصفح'}` : 'تعذّر تحديد موقعك. حاول مرة أخرى.')); }, { enableHighAccuracy: true, timeout: 12e3, maximumAge: 60e3 }); });
export function useGeo(ask, first) {
  const g = app.use((s) => s.geo) || null, [e, bad] = useState(null), get = () => whereAmI().then((x) => { bad(null); return x; }, (er) => { bad(er); throw er; });
  useEffect(() => {
    if (!ask || (g && Date.now() - g.at < 300e3)) return; const quiet = () => { get().catch(() => {}); }, was = keep.get('geo'), once = () => { if (first && was === undefined && !keep.get('geoasked')) { keep.set('geoasked', 1); why().then(quiet); } };
    if (native) { if (was === 1) quiet(); else once(); } else if (!navigator.permissions) once(); else navigator.permissions.query({ name: 'geolocation' }).then((p) => (p.state === 'granted' ? quiet() : p.state === 'prompt' && once())).catch(once);
  }, [ask]);
  return { geo: g, get, error: e };
}
