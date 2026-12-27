import { Suspense, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { bus, createStore } from '../shared/store.js';
import { closeTop, sheetsOpen } from '../shared/ui.jsx';
import { cx, keep } from '../shared/util.js';
import { appCam } from './lens.js';
import { draw } from './move.js';
import { app, lamBar } from './state.js';

// Five pages live side by side; everything opened from them stacks on top, each with its own address so the phone's back gesture works.
export const TABS = ['explore', 'blinks', 'camera', 'chats', 'ads'];
const PATHS = { explore: '/', blinks: '/blinks', camera: '/camera', chats: '/chats', ads: '/ads' }, pathOf = (t) => (t === 'ads' && lamBar(app.get()) ? '/lamma' : PATHS[t]); // the last place in the bar: the map, or the gatherings
export const home = () => (appCam && keep.get('camfirst', false) ? 'camera' : 'explore'); // the app opens on the Explore clips; its owner may have it open on the camera instead
export const nav = createStore({ tab: home(), stack: [], seen: { [home()]: true }, bare: false, eye: false, peel: false, hold: false }); // hold: somebody has just signed up, and the first steps come before the pages; eye: the camera is in sight while the row of sections moves; peel: the page on top is being drawn away
let key = 0; const URLS = { chat: (p) => `/c/${p.id}`, user: (p) => `/u/${p.name || p.id}`, place: (p) => `/p/${p.id}`, story: (p) => (p.id ? `/s/${p.id}` : null), sound: (p) => `/sound/${p.id}`, ad: (p) => `/ad/${p.id}`, me: () => '/me', map: () => '/map', places: () => '/places', plus: () => '/plus', merchant: () => '/merchant', notes: () => '/notes', friends: () => '/friends', myads: () => '/ads/mine', myad: (p) => `/ads/mine/${p.id}`, topup: () => '/ads/topup', settings: (p) => `/settings${p?.page ? '/' + p.page : ''}`, camera: () => '/camera', lamma: (p) => (p.id ? `/lamma/${p.id}` : null) };
const urlOf = (s) => { const t = s.stack.at(-1); return (t && URLS[t.name]?.(t.p)) || (t ? location.pathname : pathOf(s.tab)); };
export function go(name, p = {}, { replace } = {}) {
  if (name === 'camera' && !Object.keys(p).length) { tab('camera'); return; } // for somebody or some place it opens on top of the page instead
  const cur = nav.get(), one = { key: ++key, name, p }, stack = replace ? [...cur.stack.slice(0, -1), one] : [...cur.stack, one]; const s = { ...cur, stack };
  history[replace && cur.stack.length ? 'replaceState' : 'pushState']({ d: stack.length }, '', urlOf(s)); nav.set({ stack }); document.activeElement?.blur?.();
}
export const back = () => { if (nav.get().stack.length) history.back(); };
export function tab(t) { const s = nav.get(); if (s.stack.length) { nav.set({ stack: [] }); history.go(-s.stack.length); setTimeout(() => history.replaceState({ d: 0 }, '', pathOf(t)), 60); } else history.replaceState({ d: 0 }, '', pathOf(t)); nav.set((x) => ({ tab: t, seen: { ...x.seen, [t]: true } })); }
addEventListener('popstate', (e) => {
  if (sheetsOpen()) { closeTop(); history.pushState({ d: nav.get().stack.length }, '', location.pathname); return; }
  const d = e.state?.d || 0, s = nav.get(); if (d < s.stack.length) { if (e.hasUAVisualTransition) s.stack.at(-1).away = true; // the browser has shown the movement itself
    const guard = s.stack.at(-1).p.guard; if (guard && !guard()) { history.pushState({ d: s.stack.length }, '', location.pathname); return; } nav.set({ stack: s.stack.slice(0, d) }); }
});
// a link opened from outside (WhatsApp, a notification, a QR code)
export function openLink(path) {
  let m; const p = path.split('?')[0].replace(/\/+$/, '') || '/'; if (/^\/admin(\/|$)/.test(p)) { location.href = p; return true; } // something waits in the owner's panel
  const swap = lamBar(app.get()), lams = () => { if (swap) return 'ads'; app.set({ talk: 'lamma' }); return 'chats'; }; if (swap && p === '/ads') { app.set({ talk: 'map' }); tab('chats'); return true; }
  const t = Object.entries(PATHS).find(([, v]) => v === p); if (t) { tab(t[0]); return true; }
  if ((m = /^\/call\/([\w-]+?)(\/answer)?$/.exec(p))) { bus.emit('ringing', { id: m[1], yes: !!m[2] }); return true; } // a call that rang while the app was closed
  if ((m = /^\/c\/(\d+)$/.exec(p))) { nav.set((x) => ({ tab: 'chats', seen: { ...x.seen, chats: true } })); go('chat', { id: +m[1] }); } else if ((m = /^\/u\/([\w.]+)$/.exec(p))) go('user', { name: m[1] }); else if ((m = /^\/p\/(\d+)$/.exec(p))) go('place', { id: +m[1] }); else if ((m = /^\/s\/(\d+)(\/talk)?$/.exec(p))) go('story', { id: +m[1], comments: !!m[2] }); else if ((m = /^\/sound\/(\d+)$/.exec(p))) go('sound', { id: +m[1] }); else if ((m = /^\/ad\/(\d+)$/.exec(p))) go('ad', { id: +m[1] }); else if ((m = /^\/ads\/mine\/(\d+)$/.exec(p))) go('myad', { id: +m[1] }); else if ((m = /^\/settings\/?(\w*)$/.exec(p))) go('settings', { page: m[1] || undefined });
  else if (p === '/lamma') tab(lams()); else if ((m = /^\/lamma\/(\d+)$/.exec(p))) { const k = lams(); nav.set((x) => ({ tab: k, seen: { ...x.seen, [k]: true } })); go('lamma', { id: +m[1] }); } else if ((m = /^\/s\/l([0-9a-z]{6})$/i.exec(p))) { lams(); go('lamma', { code: m[1].toUpperCase() }); }
  else if (p === '/earn') go('me', { stars: true }); else if (p === '/prize') go('prize'); else if ((m = /^\/prize\/try\/(gold|silver|bronze)$/.exec(p))) go('prize', { try_: m[1] });
  else { const k = { '/me': 'me', '/map': 'map', '/places': 'places', '/plus': 'plus', '/merchant': 'merchant', '/notes': 'notes', '/friends': 'friends', '/contacts': 'contacts', '/ads/mine': 'myads', '/ads/topup': 'topup' }[p]; if (!k) return false; go(k, k === 'friends' && path.includes('?got') ? { tab: 'got' } : {}); }
  return true;
}
// The five sections lie side by side in one row, and the finger moves it: a scroll of the phone itself that stops at each of them.
const ROW = [...TABS].reverse(); // as they lie on the screen, from the left
export function Pager({ pages }) {
  const { tab: cur, seen, stack, bare, eye, peel, hold } = nav.use(), box = useRef(), at = ROW.indexOf(cur);
  useLayoutEffect(() => { const b = box.current, w = b.clientWidth; if (w && Math.round(b.scrollLeft / w) !== at) b.scrollLeft = at * w; }, [at]); // chosen in the bar below: there at once
  useEffect(() => { const t = setTimeout(() => nav.set((s) => ({ seen: { ...s.seen, ...Object.fromEntries([ROW[at - 1], ROW[at + 1]].filter(Boolean).map((k) => [k, true])) } })), 700); return () => clearTimeout(t); }, [at]); // its neighbours get ready
  useEffect(() => {
    const b = box.current; let t = 0;
    const rest = () => { const x = b.scrollLeft / (b.clientWidth || 1), s = nav.get(); if (Math.abs(x - Math.round(x)) > 0.02) { t = setTimeout(rest, 120); return; } if (s.eye) nav.set({ eye: false }); if (!s.stack.length && location.pathname !== pathOf(s.tab)) history.replaceState({ d: 0 }, '', pathOf(s.tab)); };
    const on = () => {
      const w = b.clientWidth; if (!w) return; const x = Math.min(ROW.length - 1, Math.max(0, b.scrollLeft / w)), s = nav.get(), lo = Math.floor(x + 0.02), hi = Math.ceil(x - 0.02), near = [ROW[lo], ROW[hi]], tab_ = ROW[Math.round(x)], next = {};
      const e = lo !== hi && near.includes('camera') && (!!appCam || s.tab === 'camera' || s.eye); // the app's own camera is there before the page is; a browser would ask for leave, so it waits until the page has come
      if (tab_ !== s.tab) next.tab = tab_; if (lo !== hi && e !== s.eye) next.eye = e; if (near.some((k) => !s.seen[k])) next.seen = { ...s.seen, [near[0]]: true, [near[1]]: true }; if (Object.keys(next).length) nav.set(next); clearTimeout(t); t = setTimeout(rest, 90);
    };
    const size = () => { b.scrollLeft = ROW.indexOf(nav.get().tab) * b.clientWidth; }; b.addEventListener('scroll', on, { passive: true }); addEventListener('resize', size); return () => { clearTimeout(t); b.removeEventListener('scroll', on); removeEventListener('resize', size); };
  }, []);
  return <div className={cx('pages', bare && 'still')} ref={box}>{ROW.map((k, i) => { const P = pages[k], on = k === cur, up = !hold && (!stack.length || (peel && stack.length === 1)); return <section key={k} className={cx('page', 'p-' + k, on && 'on', Math.abs(i - at) > 1 && 'far')} inert={!on} aria-hidden={!on || undefined}>{seen[k] && (k === 'camera' ? <P active={(on || eye) && up} tabbed /> : <P here={on} live={on && up} />)}</section>; })}</div>;
}

// What was opened on top leaves the way it came: after «back» by itself, or under the finger that draws it away
const FULL = ['story', 'camera', 'snap', 'prize', 'framed', 'lammashot', 'film'];
export const leave = () => { const t = nav.get().stack.at(-1); if (t) t.away = true; back(); }; // already out of sight: nothing left to show
function Layer({ x, screen: S, top, bye }) {
  const box = useRef(), full = FULL.includes(x.name); useEffect(() => (top && !full ? draw(box.current, { begin: () => nav.set({ peel: true }), stay: () => nav.set({ peel: false }), gone: leave }) : undefined), [top]);
  return <div ref={box} className={cx('layer', full && 'full', bye ? 'bye' : !top && 'under')} inert={!top}><Suspense fallback={null}><S {...x.p} active={top} /></Suspense></div>;
}
export function Stack({ screens }) {
  const { stack } = nav.use(), [was, setWas] = useState(stack), [bye, setBye] = useState(null);
  if (was !== stack) { const t = was.at(-1); setWas(stack); setBye(t && stack.length < was.length && !t.away && t.name !== 'camera' && !stack.includes(t) ? t : null); }
  useEffect(() => { document.documentElement.classList.remove('peel'); if (nav.get().peel) nav.set({ peel: false }); }, [stack]);
  useEffect(() => { if (!bye) { bus.emit('sky'); return undefined; } /* gone for good: the clock looks again at what lies under it (main.jsx) */ const t = setTimeout(() => setBye(null), 250); return () => clearTimeout(t); }, [bye]);
  return (bye ? [...stack, bye] : stack).map((x, i) => (screens[x.name] ? <Layer key={x.key} x={x} screen={screens[x.name]} top={x !== bye && i === stack.length - 1} bye={x === bye} /> : null));
}
