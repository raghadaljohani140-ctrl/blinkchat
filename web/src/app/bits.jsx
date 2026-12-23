import { useEffect, useRef, useState } from 'react';
import { PiCompass, PiPlay, PiCamera, PiChatCircleDots, PiMegaphone, PiPlayFill, PiCompassFill, PiChatCircleDotsFill, PiMegaphoneFill, PiCameraFill, PiMagnifyingGlass, PiUser, PiSpeakerHigh, PiSpeakerSlash } from 'react-icons/pi';
import { Avatar, Back, IconBtn, Logo, toast } from '../shared/ui.jsx';
import { cx } from '../shared/util.js';
import { media } from '../shared/api.js';
import { app, unreadChats, useMe } from './state.js';
import { back, go, nav, tab } from './nav.jsx';
import { appCam } from './lens.js';

export const Wave = () => <svg className="wave" viewBox="0 0 390 44" preserveAspectRatio="none" aria-hidden="true"><path d="M0 34C46 4 82 10 126 30" /><path d="M264 30C308 10 344 4 390 34" /></svg>;
export const Swoosh = () => <svg className="swoosh" viewBox="0 0 120 12" aria-hidden="true"><path d="M4 9C26 -1 48 3 62 6S96 12 116 4C98 8 80 5 64 3S28 -2 4 9Z" /></svg>;
export function TabHead({ title, onSearch, end }) {
  const me = useMe(), unread = app.use((s) => s.unread || s.reqs);
  return <header className="tabhead"><Wave /><IconBtn label="بحث" cls="lg" onClick={onSearch}><PiMagnifyingGlass /></IconBtn><div className="mid"><Logo h={24} /><h1>{title}</h1><Swoosh /></div><div className="ends">{end}<button className="mebtn" aria-label="حسابي" onClick={() => go('me')}>{me?.avatar || me?.look ? <Avatar u={me} s={36} ring="gold" /> : <PiUser />}{unread > 0 && <b className="bub">{unread > 99 ? '99+' : unread}</b>}</button></div></header>;
}
const ITEMS = [['explore', 'اكسبلور', PiCompass, PiCompassFill], ['blinks', 'البلينكسات', PiPlay, PiPlayFill], ['camera', 'الكاميرا', PiCamera, PiCameraFill], ['chats', 'المحادثات', PiChatCircleDots, PiChatCircleDotsFill], ['ads', 'الإعلانات', PiMegaphone, PiMegaphoneFill]];
export function TabBar() { // under the camera it is only icons on black; anywhere else a card
  const { tab: cur, bare } = nav.use(), n = app.use((s) => unreadChats(s.chats)), cam = cur === 'camera'; if (cam && bare) return null;
  return <nav className={cx('tabbar', cam && 'dark')} aria-label="الأقسام">{ITEMS.map(([k, l, I, F]) => <button key={k} className={cx(k === 'camera' && 'shoot', cur === k && 'on')} aria-label={l} aria-current={cur === k ? 'page' : undefined} onPointerDown={k === 'camera' && !cam && appCam ? () => appCam('warm') : undefined} onClick={() => (cur === k ? document.querySelector('.page.on .body')?.scrollTo({ top: 0, behavior: 'smooth' }) : tab(k))}>{cur === k ? <F /> : <I />}{k !== 'camera' && <span>{l}</span>}{k === 'chats' && n > 0 && <i className="pip" aria-label={`${n} غير مقروءة`} />}</button>)}</nav>;
}
export const Screen = ({ title, children, end, plain, foot, cls, onBack, sub }) => <div className={cx('screen', plain && 'plain', cls)}><header className="bar"><IconBtn label="رجوع" onClick={onBack || back}><Back /></IconBtn><div className="bar-t"><h1>{title}</h1>{sub && <small>{sub}</small>}</div><div className="bar-e">{end}</div></header><div className="body">{children}</div>{foot && <div className="foot">{foot}</div>}</div>;

// ---- photo or video with its filter and drawing on top
export const wide = (m) => m.kind === 'video' && !!m.w && m.w / m.h > 0.8; // a video filmed sideways is shown whole, not cut to its middle
export const FX = { warm: ['دافئ', [['sepia', 0.22], ['saturate', 1.25], ['brightness', 1.04]]], cool: ['بارد', [['hue-rotate', 12], ['saturate', 0.92], ['brightness', 1.05], ['contrast', 1.05]]], gold: ['ذهبي', [['sepia', 0.42], ['saturate', 1.5], ['contrast', 1.04]]], rose: ['وردي', [['hue-rotate', -14], ['saturate', 1.2], ['brightness', 1.06]]], mono: ['أبيض وأسود', [['grayscale', 1], ['contrast', 1.12]]], film: ['فيلم', [['sepia', 0.16], ['contrast', 0.9], ['brightness', 1.08], ['saturate', 0.82]]], vivid: ['زاهي', [['saturate', 1.6], ['contrast', 1.1]]], dusk: ['غروب', [['sepia', 0.3], ['hue-rotate', -18], ['saturate', 1.5], ['contrast', 1.06]]], desert: ['صحراء', [['sepia', 0.5], ['saturate', 1.25], ['contrast', 1.1], ['brightness', 1.02]], 1], night: ['ليلي', [['brightness', 0.84], ['contrast', 1.22], ['saturate', 1.12], ['hue-rotate', 8]], 1], royal: ['ملكي', [['hue-rotate', -24], ['saturate', 1.36], ['contrast', 1.12], ['brightness', 0.96]], 1], pearl: ['لؤلؤي', [['brightness', 1.12], ['contrast', 0.92], ['saturate', 0.9], ['sepia', 0.08]], 1] };
export const fxCss = (k) => (FX[k] ? FX[k][1].map(([f, v]) => `${f}(${f === 'hue-rotate' ? v + 'deg' : v})`).join(' ') : undefined);
export function Shot({ m, fx, overlay, k, ok, play = true, muted, onEnd, onTime, onReady, big = true, cover = true }) {
  const v = useRef(), src = media(m.id) + (k ? `?k=${k}` : ''), over = overlay && (typeof overlay === 'string' ? media(overlay) : media(overlay.id) + `?k=${overlay.k}`);
  useEffect(() => { const e = v.current; if (!e) return; if (play) e.play?.().catch(() => { e.muted = true; e.play().catch(() => {}); }); else e.pause?.(); }, [play, src]);
  return <div className={cx('shot', cover && 'cover')}>{m.kind === 'video' ? <video ref={v} src={src} playsInline muted={muted} style={{ filter: fxCss(fx) }} onEnded={onEnd} onLoadedData={onReady} onTimeUpdate={(e) => onTime?.(Math.min(1, e.target.currentTime / (Number.isFinite(e.target.duration) && e.target.duration ? e.target.duration : m.secs || 1)))} onError={() => { ok?.(false); onReady?.(); }} /> : <img src={big ? src : media(m.id, true)} alt="" draggable="false" style={{ filter: fxCss(fx) }} onLoad={onReady} onError={() => { ok?.(false); onReady?.(); }} />}{over && <img className="over" src={over} alt="" draggable="false" />}</div>;
}
export const Thumb = ({ m, fx, overlay, cls, alt = '' }) => (m ? <span className={cx('thumb', cls)}>{m.thumb || m.kind === 'image' ? <img src={media(m.id, m.thumb)} alt={alt} loading="lazy" draggable="false" style={{ filter: fxCss(fx) }} /> : <video src={media(m.id) + '#t=0.1'} preload="metadata" muted playsInline style={{ filter: fxCss(fx) }} />}{overlay && <img className="over" src={media(overlay)} alt="" loading="lazy" />}</span> : <span className={cx('thumb none', cls)} />);
export const Sound = ({ on, set }) => <IconBtn label={on ? 'كتم الصوت' : 'تشغيل الصوت'} onClick={(e) => { e.stopPropagation(); set(!on); }}>{on ? <PiSpeakerHigh /> : <PiSpeakerSlash />}</IconBtn>;
export async function share(url, text) { const u = new URL(url, location.origin).href; if (navigator.share) { try { await navigator.share({ url: u, text }); return; } catch (e) { if (e.name === 'AbortError') return; } } const { copy } = await import('../shared/util.js'); toast((await copy(u)) ? 'انتسخ الرابط' : u); }
export function useGeo(ask) { // the person's position, asked for only when a feature needs it
  const [g, set] = useState(() => app.get().geo || null), [e, bad] = useState(null);
  const get = () => new Promise((ok, no) => { if (!navigator.geolocation) return no(new Error('جهازك ما يدعم تحديد الموقع')); return navigator.geolocation.getCurrentPosition((p) => { const x = { lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy, at: Date.now() }; app.set({ geo: x }); set(x); bad(null); ok(x); }, (x) => { const er = new Error(x.code === 1 ? 'اسمح للتطبيق بالوصول لموقعك من إعدادات المتصفح' : 'ما قدرنا نحدد موقعك. جرّب مرة ثانية.'); bad(er); no(er); }, { enableHighAccuracy: true, timeout: 12e3, maximumAge: 60e3 }); });
  useEffect(() => { if (ask && !g) navigator.permissions?.query({ name: 'geolocation' }).then((p) => p.state === 'granted' && get().catch(() => {})).catch(() => {}); }, []);
  return { geo: g, get, error: e };
}
