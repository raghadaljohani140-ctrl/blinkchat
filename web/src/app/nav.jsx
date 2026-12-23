import { Suspense, useEffect, useRef } from 'react';
import { createStore } from '../shared/store.js';
import { closeTop, sheetsOpen } from '../shared/ui.jsx';
import { cx, keep } from '../shared/util.js';
import { appCam } from './lens.js';

// Five pages live side by side; everything opened from them stacks on top, each with its own address so the phone's back gesture works.
export const TABS = ['explore', 'blinks', 'camera', 'chats', 'ads'];
const PATHS = { explore: '/', blinks: '/blinks', camera: '/camera', chats: '/chats', ads: '/ads' };
export const home = () => (appCam && keep.get('startcam', true) ? 'camera' : 'explore'); // the iPhone app opens on the camera, unless its owner turned that off
export const nav = createStore({ tab: home(), stack: [], seen: { [home()]: true }, bare: false });
let key = 0; const URLS = { chat: (p) => `/c/${p.id}`, user: (p) => `/u/${p.name || p.id}`, place: (p) => `/p/${p.id}`, story: (p) => (p.id ? `/s/${p.id}` : null), ad: (p) => `/ad/${p.id}`, me: () => '/me', map: () => '/map', places: () => '/places', plus: () => '/plus', merchant: () => '/merchant', notes: () => '/notes', friends: () => '/friends', myads: () => '/ads/mine', myad: (p) => `/ads/mine/${p.id}`, topup: () => '/ads/topup', settings: (p) => `/settings${p?.page ? '/' + p.page : ''}`, camera: () => '/camera' };
const urlOf = (s) => { const t = s.stack.at(-1); return (t && URLS[t.name]?.(t.p)) || (t ? location.pathname : PATHS[s.tab]); };
export function go(name, p = {}, { replace } = {}) {
  if (name === 'camera' && !Object.keys(p).length) { tab('camera'); return; } // for somebody or some place it opens on top of the page instead
  const cur = nav.get(), one = { key: ++key, name, p }, stack = replace ? [...cur.stack.slice(0, -1), one] : [...cur.stack, one]; const s = { ...cur, stack };
  history[replace && cur.stack.length ? 'replaceState' : 'pushState']({ d: stack.length }, '', urlOf(s)); nav.set({ stack }); document.activeElement?.blur?.();
}
export const back = () => { if (nav.get().stack.length) history.back(); };
export function tab(t) { const s = nav.get(); if (s.stack.length) { nav.set({ stack: [] }); history.go(-s.stack.length); setTimeout(() => history.replaceState({ d: 0 }, '', PATHS[t]), 60); } else history.replaceState({ d: 0 }, '', PATHS[t]); nav.set((x) => ({ tab: t, seen: { ...x.seen, [t]: true } })); }
addEventListener('popstate', (e) => {
  if (sheetsOpen()) { closeTop(); history.pushState({ d: nav.get().stack.length }, '', location.pathname); return; }
  const d = e.state?.d || 0, s = nav.get(); if (d < s.stack.length) { const guard = s.stack.at(-1).p.guard; if (guard && !guard()) { history.pushState({ d: s.stack.length }, '', location.pathname); return; } nav.set({ stack: s.stack.slice(0, d) }); }
});
// a link opened from outside (WhatsApp, a notification, a QR code)
export function openLink(path) {
  let m; const p = path.split('?')[0].replace(/\/+$/, '') || '/';
  const t = Object.entries(PATHS).find(([, v]) => v === p); if (t) { tab(t[0]); return true; }
  if ((m = /^\/c\/(\d+)$/.exec(p))) { nav.set((x) => ({ tab: 'chats', seen: { ...x.seen, chats: true } })); go('chat', { id: +m[1] }); } else if ((m = /^\/u\/([\w.]+)$/.exec(p))) go('user', { name: m[1] }); else if ((m = /^\/p\/(\d+)$/.exec(p))) go('place', { id: +m[1] }); else if ((m = /^\/s\/(\d+)$/.exec(p))) go('story', { id: +m[1] }); else if ((m = /^\/ad\/(\d+)$/.exec(p))) go('ad', { id: +m[1] }); else if ((m = /^\/ads\/mine\/(\d+)$/.exec(p))) go('myad', { id: +m[1] }); else if ((m = /^\/settings\/?(\w*)$/.exec(p))) go('settings', { page: m[1] || undefined });
  else { const k = { '/me': 'me', '/map': 'map', '/places': 'places', '/plus': 'plus', '/merchant': 'merchant', '/notes': 'notes', '/friends': 'friends', '/ads/mine': 'myads', '/ads/topup': 'topup' }[p]; if (!k) return false; go(k); }
  return true;
}
export function Stack({ screens }) {
  const { stack } = nav.use(); const gone = useRef([]);
  useEffect(() => { gone.current = stack; }, [stack]);
  return stack.map((x, i) => { const S = screens[x.name]; const full = ['story', 'camera', 'snap'].includes(x.name); return S ? <div key={x.key} className={cx('layer', full && 'full', i < stack.length - 1 && 'under')} aria-hidden={i < stack.length - 1}><Suspense fallback={null}><S {...x.p} active={i === stack.length - 1} /></Suspense></div> : null; });
}
