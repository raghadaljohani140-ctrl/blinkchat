import { useEffect, useRef } from 'react';
import { PiStarFill, PiHeartBold, PiHeartFill, PiMapPinBold } from 'react-icons/pi';
import { api, media } from '../shared/api.js';
import { tryIt } from '../shared/ui.jsx';
import { cx, dist, n } from '../shared/util.js';
import { bus } from '../shared/store.js';
import { go } from './nav.jsx';
import { Thumb } from './bits.jsx';

const counted = new Map();
// a view counts once per opening of the page, when half of the ad has been on screen for a second
export function sawAd(a) { const t = counted.get(a.id) || 0; if (Date.now() - t < 60e3) return; counted.set(a.id, Date.now()); api(`/api/ads/${a.id}/event`, { what: 'view', t: a.t }).catch(() => {}); }
export const clickAd = (a) => api(`/api/ads/${a.id}/event`, { what: 'click', t: a.t }).catch(() => {});
export function useSeen(a) { const r = useRef(); useEffect(() => { const el = r.current; if (!el) return undefined; let t; const o = new IntersectionObserver((e) => { clearTimeout(t); if (e[0].isIntersecting) t = setTimeout(() => sawAd(a), 1000); }, { threshold: 0.5 }); o.observe(el); return () => { clearTimeout(t); o.disconnect(); }; }, [a.id]); return r; }
export async function saveAd(a) { const r = await tryIt(() => api(`/api/ads/${a.id}/save`, {})); if (r) bus.emit('adsaved', { id: a.id, saved: r.saved }); return r; }
export function openCta(a) { clickAd(a); if (a.url) window.open(a.url, '_blank', 'noopener'); else if (a.place) go('place', { id: a.place.id }); else go('user', { name: a.by.username }); }
export const Rate = ({ p }) => (p?.ratings ? <span className="rate"><PiStarFill />{p.stars.toFixed(1)} <small>({n(p.ratings)})</small></span> : <span className="rate none">بدون تقييم</span>);
export function AdCard({ a, cls }) { const r = useSeen(a); return <article ref={r} className={cx('adcard', cls)}><button className="hit" aria-label={a.title} onClick={() => { clickAd(a); go('ad', { id: a.id, ad: a }); }} />{a.media && <img src={media(a.media.id, a.media.thumb)} alt="" loading="lazy" />}<div><em className="adtag">إعلان</em><b>{a.title}</b><small>{a.body}</small><Rate p={a.place} /></div></article>; }
export function AdTile({ a }) { const r = useSeen(a); return <article ref={r} className="scard adtile"><button className="hit" aria-label={a.title} onClick={() => { clickAd(a); go('ad', { id: a.id, ad: a }); }} /><Thumb m={a.media} /><em className="adtag">إعلان</em><span className="sc"><b>{a.title}</b><small>{a.body}</small></span></article>; } // among the cards of the people
export function AdRow({ a, end, onClick }) { const r = useSeen(a); return <article ref={r} className="adrow"><button className="hit" aria-label={a.title} onClick={onClick || (() => { clickAd(a); go('ad', { id: a.id, ad: a }); })} /><div className="adrow-t"><em className="adtag">إعلان</em><b>{a.title}</b><small>{a.body}</small><span className="meta"><Rate p={a.place} />{a.km !== undefined && <span className="km"><PiMapPinBold />{dist(a.km)}</span>}{a.ended && <span className="km">انتهى</span>}</span></div><div className="adrow-p">{a.media && <img src={media(a.media.id, a.media.thumb)} alt="" loading="lazy" />}{end === undefined ? <button aria-label={a.saved ? 'إزالة من المفضلة' : 'حفظ في المفضلة'} onClick={() => saveAd(a)}>{a.saved ? <PiHeartFill className="red" /> : <PiHeartBold />}</button> : end}</div></article>; }
