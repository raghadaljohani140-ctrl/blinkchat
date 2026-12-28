import { memo, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { PiWifiSlashBold, PiWrenchBold, PiDeviceMobileBold, PiBellBold, PiEnvelopeBold, PiXBold, PiExportBold, PiPlusSquareBold, PiArrowClockwiseBold } from 'react-icons/pi';
import { Btn, Empty, Face, IconBtn, Layers, Logo, Spin, closeSheets, oops, sheet, toast } from '../shared/ui.jsx';
import { cx, isIOS, keep, native, standalone } from '../shared/util.js';
import '../shared/start.js';
import { app, boot, bus, paint, unreadChats } from './state.js';
import { api } from '../shared/api.js';
import { Pager, Stack, go, home, nav, openLink, tab } from './nav.jsx';
import { appCam, seeThrough } from './lens.js';
import './album.js';
import { TabBar } from './bits.jsx';
import { Auth } from './auth.jsx';
import { Blinks, Explore, Liked, SoundPage, Tag } from './home.jsx';
import { Chats, Last } from './chats.jsx';
import { Chat, Photo, SnapView } from './chat.jsx';
import { ChatInfo } from './chatinfo.jsx';
import { AdList, AdView, AdsMap } from './ads.jsx';
import { AdReport, MyAd, MyAds, NewAd, Topup } from './myads.jsx';
import { StoryView } from './story.jsx';
import { Camera } from './camera.jsx';
import { EditMe, Follows, Friends, Me, Memories, Stats, User, Crown } from './profile.jsx';
import { MapView } from './map.jsx';
import { AddPlace, MyPlaces, Place, Places } from './places.jsx';
import { Merchant, Offers, ShopReviews, Store } from './merchant.jsx';
import { AddOffer } from './addoffer.jsx';
import { Plus } from './plus.jsx';
import { Settings, pushOn, pushState } from './settings.jsx';
import { Notes, Search } from './notes.jsx';
import { CallView } from './call.jsx';
import { Contacts, backToBook } from './contacts.jsx';
import { Congrats, Framed, Prize } from './prize.jsx';
import { Legal, legalTitle } from './legal.jsx';
import { Lamma, LammaShots } from './lamma.jsx';
import { Looks } from './looks.jsx';
import { Film } from './film.jsx';
import { Buddy } from './buddy.jsx';

const SCREENS = { chat: Chat, chatinfo: ChatInfo, snap: SnapView, photo: Photo, story: StoryView, camera: Camera, me: Me, user: User, friends: Friends, follows: Follows, editme: EditMe, stats: Stats, memories: Memories, map: MapView, places: Places, place: Place, addplace: AddPlace, myplaces: MyPlaces, merchant: Merchant, store: Store, offers: Offers, addoffer: AddOffer, shopreviews: ShopReviews, ad: AdView, adlist: AdList, adsmap: AdsMap, myads: MyAds, newad: NewAd, myad: MyAd, adreport: AdReport, topup: Topup, plus: Plus, settings: Settings, notes: Notes, search: Search, tag: Tag, liked: Liked, sound: SoundPage, contacts: Contacts, prize: Prize, framed: Framed, lamma: Lamma, lammashot: LammaShots, film: Film, looks: Looks };
const PAGES = { explore: memo(Explore), blinks: memo(Blinks), camera: Camera, chats: memo(Chats), ads: memo(Last) };
// a feature of PLUS was touched without a subscription
oops.plus = (msg) => sheet((close) => <div className="plusask"><Crown s={110} /><h3>{msg || 'هذه الميزة ضمن BLINKCHAT PLUS'}</h3><Btn cls="gold wide" onClick={() => { closeSheets(); /* the list it was asked from would lie over the page */ go('plus'); }}>شاهد مزايا PLUS</Btn><Btn cls="soft wide" onClick={() => close()}>لاحقًا</Btn></div>);

// the visible area above the phone's keyboard
// An app that an iPhone opens from its home screen is told that its page ends above the bottom, by the height of the clock, and nothing is painted
// below that. A page that is that much taller gets the whole screen (seen on iOS 18 and 26). Where this does not help, the app keeps to what is painted.
if (isIOS && !native && standalone()) document.documentElement.classList.add('whole');
const vv = window.visualViewport; let tallest = 0, broad = 0;
function fit() { // --h: what can be seen now, above the keyboard; --hh: the same without a keyboard, so pictures do not shrink while someone types
  if (!vv) return; const st = document.documentElement.style, w = window.innerWidth; if (w !== broad) { broad = w; tallest = 0; } const h = Math.round(vv.height); tallest = Math.max(tallest, h); const typing = tallest - h > 130;
  st.setProperty('--h', `${h}px`); st.setProperty('--hh', `${typing ? tallest : h}px`); st.setProperty('--top', `${Math.round(vv.offsetTop)}px`); document.documentElement.classList.toggle('typing-on', typing);
}
vv?.addEventListener('resize', fit); vv?.addEventListener('scroll', fit); fit(); addEventListener('resize', fit); if (!native) for (const t of [60, 400, 1500]) setTimeout(fit, t); document.addEventListener('focusout', () => setTimeout(() => window.scrollTo(0, 0), 60));
// the clock and battery of the iPhone app: white on dark headers and on pictures, dark on light pages. What counts is the topmost thing that covers
function clock() {
  const lit = (e) => { if (/^(IMG|VIDEO|CANVAS)$/.test(e.tagName)) return 0; const s = getComputedStyle(e), m = /rgba?\(([\d.]+), ([\d.]+), ([\d.]+)(?:, ([\d.]+))?\)/.exec(s.backgroundImage.includes('gradient') ? s.backgroundImage : s.backgroundColor); return m && (m[4] === undefined || +m[4] > 0.6) ? +m[1] * 0.3 + +m[2] * 0.59 + +m[3] * 0.11 : null; };
  let v = null; for (const e of document.elementsFromPoint(window.innerWidth * 0.3, 6)) { v = lit(e); if (v !== null) break; } native.bar(v === null || v < 140);
}
if (native?.bar) bus.on('sky', () => { for (const t of [30, 420]) setTimeout(clock, t); });
// Pages that begin with a picture under the clock: once it has gone up, a strip in the colour of the page stands behind the clock, and its own colour is chosen again
let soon = 0; document.addEventListener('scroll', ({ target: b }) => {
  if (!b.classList?.contains('sky')) return; const past = b.scrollTop > b.firstElementChild.offsetHeight - 70; if (past === b.parentElement.classList.contains('past')) return;
  b.parentElement.classList.toggle('past', past); if (native?.bar) { clearTimeout(soon); soon = setTimeout(clock, 60); }
}, { capture: true, passive: true });

function Tips() { // gentle suggestions after sign-in: the address that brings an account back, the app (on an iPhone the real one, elsewhere on the home screen), and notifications
  const get = app.use((s) => isIOS && !native && s.config?.app?.ios), [t, set] = useState(null), prompt = useRef(null); useEffect(() => { const h = (e) => { e.preventDefault(); prompt.current = e; }; addEventListener('beforeinstallprompt', h); const x = setTimeout(async () => { const off = keep.get('tips', {}), { me } = app.get(); if (me && !me.email && Date.now() - (off.mailat || 0) > 3 * 864e5) set('mail'); else if (!standalone() && !off.home && (isIOS || prompt.current) && 'ontouchstart' in window) set('home'); else if (!off.push && (native || ('Notification' in window && Notification.permission === 'default')) && (!isIOS || standalone()) && !(await pushState())) set('push'); }, 9000); return () => { removeEventListener('beforeinstallprompt', h); clearTimeout(x); }; }, []); const { stack, tab: at } = nav.use(); if (!t || stack.length || ['camera', 'explore'].includes(at) || document.querySelector('.page.on .around')) return null; const close = () => { keep.set('tips', { ...keep.get('tips', {}), ...(t === 'mail' ? { mailat: Date.now() } : { [t]: 1 }) }); set(null); };
  return <div className="tipbar">{t === 'mail' ? <><PiEnvelopeBold /><span><b>أضف بريدك الإلكتروني</b><small>به تستعيد حسابك إذا نسيت كلمة المرور</small></span><Btn cls="small gold" onClick={() => { close(); go('settings', { page: 'account' }); }}>إضافة</Btn></> : t === 'home' && get ? <><PiDeviceMobileBold /><span><b>نزّل تطبيق الآيفون</b><small>كاميرته أسرع، وتصلك الإشعارات</small></span><a className="btn small gold" href={get} target="_blank" rel="noopener" onClick={close}><span>تنزيل</span></a></> : t === 'home' ? <><PiDeviceMobileBold /><span><b>أضف BLINKCHAT إلى شاشتك</b><small>{isIOS ? 'يفتح مثل التطبيقات وتصلك الإشعارات' : 'يفتح أسرع ودون متصفح'}</small></span><Btn cls="small gold" onClick={async () => { if (prompt.current) { prompt.current.prompt(); close(); } else sheet(() => <div className="report"><h3>الإضافة إلى الشاشة الرئيسية</h3><ol className="ol"><li>اضغط زر المشاركة <PiExportBold /> أسفل سفاري.</li><li>مرّر للأسفل واختر «إضافة إلى الشاشة الرئيسية» <PiPlusSquareBold />.</li><li>اضغط «إضافة»، وافتح التطبيق من الأيقونة.</li></ol></div>); }}>كيف؟</Btn></> : <><PiBellBold /><span><b>حتى لا تفوتك رسائل أصدقائك</b><small>فعّل الإشعارات على هذا الجهاز</small></span><Btn cls="small gold" onClick={async () => { try { await pushOn(); toast('تم تفعيل الإشعارات'); } catch (e) { oops(e); } close(); }}>تفعيل</Btn></>}<IconBtn label="إخفاء" onClick={close}><PiXBold /></IconBtn></div>;
}
// a video out of the album is made ready: its picture is there meanwhile, and how far that is. The cross gives it up (album.js)
function Preparing() { const s = app.use((x) => x.prep); if (!s) return null; return <div className="prepv" data-pic={s.pic ? (s.wide ? 'wide' : 'tall') : undefined} role="status">{s.pic && <img src={s.pic} alt="" />}{s.film ? <div className="prep"><span>نجهّز الفيديو</span><b>{Math.round(s.p * 100)}%</b></div> : <div className="center abs"><Spin big /></div>}{s.pic && <IconBtn label="إلغاء" onClick={s.stop}><PiXBold /></IconBtn>}</div>; }
function Sending() { const s = app.use((x) => x.sending); if (!s) return null; return <div className={cx('sendingbar', s.bad && 'bad')}>{s.bad ? <><span>لم تُرسل: {s.bad}</span><button onClick={s.again}>إعادة المحاولة</button><button aria-label="إلغاء" onClick={() => app.set({ sending: null })}><PiXBold /></button></> : <><span>جارٍ الإرسال {Math.round(s.p * 100)}%</span><i><u style={{ width: `${s.p * 100}%` }} /></i></>}</div>; }
const paper = /^\/(privacy|terms|rewards|prizes)\/?$/.exec(location.pathname)?.[1]; // these two are open to everybody, signed in or not
function Root() {
  const { me, config, newBuild, chats, unread } = app.use(), left = me ? unreadChats(chats) + (unread || 0) : 0; useEffect(() => native?.badge?.(left), [left]); // the number on the app's icon
  const { stack } = nav.use(), [err, bad] = useState(null), up = me !== undefined || !!err || !!paper; useLayoutEffect(() => { if (up) document.documentElement.classList.remove('start'); }, [up]); // orange until there is something to see
  const was = useRef(location.pathname), start = () => { bad(null); boot().catch(bad); }; useEffect(() => { start(); }, []);
  useEffect(() => { if (!me || paper) return; const p = first || was.current; first = null; was.current = '/'; nav.set({ stack: [] }); history.replaceState({ d: 0 }, '', '/'); if (p === '/' || /^\/(setup|forgot|admin)/.test(p) || !openLink(p)) tab(home()); if (nav.get().hold) { go('looks', { first: true }); nav.set({ hold: false }); } else if (backToBook()) go('contacts'); if (native) pushState(); if (appCam) { appCam('start', { on: home() === 'camera' }); const s = nav.get(); if (s.tab !== 'camera' || s.stack.length) { seeThrough(false); appCam('close'); } } }, [me?.id]);
  const shut = !!err || me === null || !!(me && config?.maintenance.on && !me.admin); useEffect(() => { if (shut && appCam) { seeThrough(false); appCam('start', { on: false }); appCam('close'); } }, [shut]); useEffect(() => { native?.ready?.(); }, []); const lead = me?.admin === 'owner' && native?.team && config?.app && !config.app.links; useEffect(() => { if (lead) api('/api/me/team', { team: native.team }).catch(() => {}); }, [lead]); // so that Apple lets our links open in this app (server/index.js)
  useEffect(() => { if (!native?.bar) return undefined; const a = [30, 420].map((t) => setTimeout(clock, t)); return () => a.forEach(clearTimeout); });
  if (paper) return <main className="home"><div className="screen"><header className="bar"><span /><div className="bar-t"><h1>{legalTitle(paper)}</h1></div><span /></header><div className="body pad"><Legal page={paper} /></div></div></main>;
  if (err) return <div className="boot"><Logo h={34} /><Empty icon={<PiWifiSlashBold />} title={err.message}><Btn onClick={start}>إعادة المحاولة</Btn></Empty></div>; if (me === undefined) return <div className="boot splash" role="img" aria-label="BLINKCHAT"><Face cls="alive" /></div>;
  if (config?.maintenance.on && !me?.admin) return <div className="boot"><Logo h={34} /><Empty icon={<PiWrenchBold />} title="التطبيق تحت الصيانة" text={config.maintenance.message}><Btn cls="soft" onClick={start}>تحديث</Btn></Empty></div>; if (!me) return <><Auth /><Layers /></>;
  return <><main className={cx('home', stack.length > 0 && 'covered')}><Pager pages={PAGES} /><TabBar /></main><Stack screens={SCREENS} /><Sending /><Preparing />{newBuild && <button className="offline new" onClick={() => location.reload()}><PiArrowClockwiseBold />تحديث جديد، اضغط للتحديث</button>}<Tips /><Congrats /><CallView /><Buddy /><Layers /></>;
}
// a notification or a link tapped on the iPhone. false: not now, and the app asks again
window.blinkSaved = () => toast('تم الحفظ في صورك'); window.blinkNew = () => app.set({ newBuild: true });
let first = null; // it came before anybody was there to open it for: opened as soon as somebody is signed in, and whose link it is can be seen until then
window.blinkOpen = (link) => {
  const { me } = app.get(), whose = /^\/(u|s|p)\//.test(link); if (me) { openLink(link); return true; } if (me === null && !whose) return false;
  first = link; if (whose) { history.replaceState(null, '', link); bus.emit('door'); } return true;
};
paint(); createRoot(document.getElementById('root')).render(<Root />);
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === '127.0.0.1' || location.hostname === 'localhost')) { navigator.serviceWorker.register('/sw.js').then((r) => { r.addEventListener('updatefound', () => { const w = r.installing, had = navigator.serviceWorker.controller; /* the very first one is no news, also where the phone is slow to say so */ w?.addEventListener('statechange', () => { if (w.state === 'installed' && had) app.set({ newBuild: true }); }); }); setInterval(() => r.update().catch(() => {}), 30 * 60e3); }).catch(() => {}); navigator.serviceWorker.addEventListener('message', (e) => { if (e.data?.link && app.get().me) openLink(e.data.link); }); }
