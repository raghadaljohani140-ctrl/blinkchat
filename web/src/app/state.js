import { createStore, bus } from '../shared/store.js';
import { api, live, onSignedOut, stopLive } from '../shared/api.js';
import { faceDrop } from './faceid.js';
import { closeSheets, forgetAll, toast } from '../shared/ui.jsx';
import { keep } from '../shared/util.js';

export const app = createStore({ me: undefined, config: null, chats: keep.get('chats', null), unread: 0, online: new Set(), call: null, reqs: 0, pals: undefined, wall: 'ten', talk: 'chats', lammas: null, people: null, tales: 0, talesSeen: keep.get('tales', 0), newBuild: false, tune: null }); // tune: the sound chosen for the next shot
export const me = () => app.get().me;
export const useMe = () => app.use((s) => s.me);
export const useConfig = () => app.use((s) => s.config);
export { bus };
export const line = createStore({ on: navigator.onLine !== false }); for (const k of ['online', 'offline']) addEventListener(k, () => line.set({ on: k === 'online' })); // the phone's own word on whether there is a connection

const PLUS_ACCENTS = ['maroon', 'gold', 'emerald', 'royal', 'rose', 'violet'];
export function paint() {
  const p = me()?.prefs || keep.get('look', { theme: 'light', accent: 'maroon' }), dark = p.theme === 'dark' || (p.theme === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches), r = document.documentElement;
  r.dataset.theme = dark ? 'dark' : 'light'; r.dataset.accent = PLUS_ACCENTS.includes(p.accent) ? p.accent : 'maroon'; keep.set('look', { theme: p.theme, accent: p.accent });
  requestAnimationFrame(() => document.querySelector('meta[name=theme-color]')?.setAttribute('content', getComputedStyle(r).getPropertyValue('--bg').trim()));
}
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', paint);
export function setMe(user, config) { app.set((s) => ({ me: user, config: config || s.config })); keep.set('me', user && { user, config: app.get().config }); paint(); }
export async function boot() { // opens at once with what this phone knew last time, and puts the fresh answer in its place
  const old = keep.get('me', null); if (old?.user && old.config && me() === undefined) setMe(old.user, old.config);
  let r; try { r = await api('/api/me'); } catch (e) { if (!me()) throw e; setTimeout(() => boot().catch(() => {}), 4000); return null; } app.set({ config: r.config, unread: r.unread || 0 }); setMe(r.user, r.config);
  if (r.user) start(); return r;
}
export async function refreshMe() { const r = await api('/api/me'); app.set({ unread: r.unread || 0 }); setMe(r.user, r.config); return r.user; }

let t1; const soon = (fn, ms = 120) => { clearTimeout(t1); t1 = setTimeout(fn, ms); };
const alone = new Map(), order = (l) => l.sort((a, b) => b.pinned - a.pinned || b.at - a.at); // alone: when a chat was looked at by itself. An answer about all of them that was on its way since before that does not undo it
export async function loadChats() { const t = Date.now(); try { const r = await api('/api/chats'), newer = (app.get().chats || []).filter((c) => alone.get(c.id) > t), l = newer.length ? order(r.list.filter((c) => !newer.some((x) => x.id === c.id)).concat(newer)) : r.list; app.set({ chats: l }); keep.set('chats', l.slice(0, 40)); badge(); } catch (e) { if (e.code === 'off') app.set({ chats: [] }); } }
// Something came in one chat: only that one is asked for, and it takes its place in the list. Whoever has hundreds of chats does not fetch them all with every word
const rows = new Set(); let t2;
function loadChat(id) {
  if (!id || !app.get().chats) { soon(loadChats); return; } rows.add(id); clearTimeout(t2); t2 = setTimeout(async () => {
    const ids = [...rows]; rows.clear(); if (ids.length > 4) { loadChats(); return; }
    try {
      const got = await Promise.all(ids.map((k) => api('/api/chats?only=' + k))), l = order(app.get().chats.filter((c) => !ids.includes(c.id)).concat(got.map((r) => r.row).filter(Boolean))); ids.forEach((k) => alone.set(k, Date.now()));
      app.set({ chats: l }); keep.set('chats', l.slice(0, 40)); badge();
    } catch (e) { if (e.status !== 0) loadChats(); /* without a connection the channel asks again when it is back */ }
  }, 120);
}
export const unreadChats = (l) => (l || []).filter((c) => (c.unread || c.snaps) && !c.muted).length;
function badge() { const c = unreadChats(app.get().chats); try { if (c) navigator.setAppBadge?.(c); else navigator.clearAppBadge?.(); } catch { /* not supported */ } }
export async function loadReqs() { try { const r = await api('/api/friends'); app.set({ reqs: r.got.length, pals: r.friends.length, faces: r.friends.slice(0, 3) }); bus.emit('friends', r); } catch { /* shown on its own page */ } }

async function loadTales() { try { app.set({ tales: (await api('/api/stories/new')).at }); } catch { /* the section itself says what is wrong */ } }
bus.on('seen', () => { if (me()) loadTales(); });
// the gatherings I am in, or was called to (lamma.jsx)
let t3; export async function loadLammas() { try { app.set({ lammas: (await api('/api/lamma')).list }); } catch (e) { if (e.code === 'off') app.set({ lammas: [] }); } }
export const taleRow = (s) => !!(s.config?.flags.stories && s.config.flags.talerow); // the stories of friends stand above the chats, or in their own section, as the owner has it
export const talesRead = (at) => { if (at) { keep.set('tales', at); app.set({ talesSeen: at }); } }; // what is new has been looked at: its point goes
export const lamBar = (s) => !!(s.config?.flags.lamma && s.config.flags.lambar); // «لمّة» in the bar below and the map above the chats, or the other way round, as the owner has it
export const lammaNews = (l) => (l || []).some((x) => !x.in || (x.opened && !x.seen && x.n > 0));

export function start() {
  loadChats(); loadReqs(); loadTales(); loadLammas(); bus.emit('begin'); api('/api/online').then((r) => app.set({ online: new Set(r.list) })).catch(() => {});
  live((e) => {
    if (e.t === 'open') { loadChats(); loadTales(); loadLammas(); bus.emit('open'); return; }
    if (e.t === 'lamma') { clearTimeout(t3); t3 = setTimeout(loadLammas, 200); bus.emit('lamma', e); return; }
    if (['msg', 'got', 'read', 'myread', 'upd', 'gone', 'conv'].includes(e.t)) { bus.emit('chat', e); loadChat(e.conv ?? e.msg?.conv); if (e.t === 'msg' && e.msg.from !== me()?.id && e.msg.kind !== 'system') chime(e.conv); return; }
    if (e.t === 'here') { const o = new Set(app.get().online); if (e.on) o.add(e.user); else o.delete(e.user); app.set({ online: o }); bus.emit('here', e); return; }
    if (e.t === 'friends') { loadReqs(); soon(loadChats); return; }
    if (e.t === 'note') { app.set({ unread: e.unread }); bus.emit('note', e.note); return; }
    if (e.t === 'me' || e.t === 'config') { refreshMe(); if (e.t === 'me') bus.emit('me'); return; }
    if (e.t === 'story') { if (e.user === me()?.id) refreshMe().catch(() => {}); /* my circle shows my newest one */ else loadTales(); }
    if (e.t === 'reload') { app.set({ newBuild: true }); return; }
    bus.emit(e.t, e);
  }, () => !!app.get().call);
}
export async function signOut(local, save) { // save: this phone keeps the account, and one touch brings it back (auth.jsx)
  stopLive(); try { const r = await navigator.serviceWorker?.getRegistration(), s = await r?.pushManager?.getSubscription(); if (s) { if (!local) await api('/api/push', { endpoint: s.endpoint }, 'DELETE').catch(() => {}); await s.unsubscribe(); } } catch { /* no notifications on this device */ }
  const id = me()?.id, face = !!keep.get('facekey', {})[id]; if (face && (save === false || local === 'gone')) await faceDrop(id);
  if (!local) await api('/api/auth/logout', { save, face: face && save === true }).then((r) => keep.set('saved', r.saved)).catch(() => {});
  forgetAll(); closeSheets(); keep.set('chats', null); keep.set('me', null); keep.set('tales', 0); app.set({ me: null, chats: null, unread: 0, reqs: 0, pals: undefined, wall: 'ten', talk: 'chats', lammas: null, people: null, tales: 0, talesSeen: 0, call: null, online: new Set() }); history.replaceState(null, '', '/');
}
onSignedOut(() => { if (me()) { signOut(true); toast('انتهت جلستك على هذا الجهاز. سجّل الدخول مرة أخرى.', 'bad'); } });

// ---- sounds are made on the spot; there are no audio files
// The iPhone app may go on sounding while the phone is locked, for a call; apart from that nothing keeps it awake
document.addEventListener('visibilitychange', () => { if (document.hidden && !app.get().call) ac?.suspend?.().catch(() => {}); });
let ac; export const audio = () => { ac ||= new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === 'suspended') ac.resume(); return ac; };
addEventListener('pointerdown', () => { try { audio(); } catch { /* no sound on this device */ } }, { once: true });
function tone(f, at, len, vol = 0.12, type = 'sine') { const a = audio(), o = a.createOscillator(), g = a.createGain(), t = a.currentTime + at; o.type = type; o.frequency.setValueAtTime(f, t); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + len); o.connect(g).connect(a.destination); o.start(t); o.stop(t + len + 0.03); }
const NOTE = { blink: () => { tone(880, 0, 0.16); tone(1318, 0.09, 0.3); }, drop: () => { tone(620, 0, 0.1); tone(310, 0.07, 0.24); }, coin: () => { tone(987, 0, 0.09, 0.09, 'square'); tone(1318, 0.08, 0.34, 0.07, 'square'); }, soft: () => { tone(523, 0, 0.5, 0.08); tone(659, 0.06, 0.5, 0.07); }, none: () => {} };
const RING = { classic: [[784, 0], [988, 0.18], [784, 0.36], [988, 0.54]], bells: [[1046, 0], [1318, 0.22], [1568, 0.44], [1318, 0.66]], oud: [[294, 0], [311, 0.16], [370, 0.32], [392, 0.48], [370, 0.64], [311, 0.8]], pulse: [[440, 0], [440, 0.2], [440, 0.4], [660, 0.62]], desert: [[330, 0], [440, 0.24], [495, 0.48], [392, 0.74]] };
export const playNote = (k) => { try { (NOTE[k] || NOTE.blink)(); } catch { /* silent */ } };
export function ring(k, vol = 0.14) { let on = true; const go = () => { if (!on) return; try { (RING[k] || RING.classic).forEach(([f, t]) => tone(f, t, 0.34, vol, k === 'pulse' ? 'triangle' : 'sine')); navigator.vibrate?.([200, 120, 200]); } catch { /* silent */ } }; go(); const t = setInterval(go, 2400); return () => { on = false; clearInterval(t); navigator.vibrate?.(0); }; }
let openConv = 0; export const setOpenConv = (id) => { openConv = id; };
function chime(conv) { const c = app.get().chats?.find((x) => x.id === conv); if (c?.muted || (openConv === conv && !document.hidden)) return; playNote(me()?.prefs.sound.note); }
