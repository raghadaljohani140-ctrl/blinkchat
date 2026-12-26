// What was taken at a gathering and is on its way. Out in the desert there may be no network for hours, so it is written down on the phone first and goes out when it can:
// also after the app was closed, and also when the gathering has opened meanwhile (the server goes by when it was taken).
import { api, noLine } from '../shared/api.js';
import { canvas, cover, small, send, toBlob } from '../shared/picture.js';
import { oops } from '../shared/ui.jsx';
import { uid } from '../shared/util.js';
import { bus, createStore } from '../shared/store.js';
import { me } from './state.js';

export const box = createStore({ list: [] }); // { cid, lamma, p }: what waits, and how much of the one that is under way has gone
const open = () => new Promise((ok, no) => { const r = indexedDB.open('blink-lamma', 1); r.onupgradeneeded = () => r.result.createObjectStore('shots', { keyPath: 'cid' }); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
let db; const store = async (mode, fn) => { db ||= open(); const t = (await db).transaction('shots', mode), r = fn(t.objectStore('shots')); return new Promise((ok, no) => { t.oncomplete = () => ok(r?.result); t.onerror = t.onabort = () => no(t.error); }); };
const mem = new Map(); // a browser that keeps nothing (a private window) still sends what it can
const put = (x) => { mem.set(x.cid, x); return store('readwrite', (s) => s.put(x)).catch(() => {}); }, drop = (cid) => { mem.delete(cid); box.set((s) => ({ list: s.list.filter((y) => y.cid !== cid) })); return store('readwrite', (s) => s.delete(cid)).catch(() => {}); }, show = (cid, p) => box.set((s) => ({ list: s.list.map((y) => (y.cid === cid ? { ...y, p } : y)) }));

/** A shot as the camera gives it (lens.js), for a gathering. */
export async function lammaShot(lamma, s) {
  const film = s.kind === 'video'; let blob = s.blob; if (!film && s.base) { const c = canvas(1080, 1920); cover(c.getContext('2d'), s.base, 1080, 1920); blob = await toBlob(c, 'image/jpeg', 0.84); } const thumb = s.thumb || (s.base ? await small(s.base) : null); s.base?.close?.(); /* a picture lies unpacked in the memory of the phone until somebody says that it is not needed */ const x = { cid: uid(), user: me().id, lamma, kind: s.kind, blob, thumb, w: s.w, h: s.h, secs: s.secs, fx: film ? s.fx || '' : '', over: s.overlay || null, at: Date.now() - (film ? Math.round((s.secs || 0) * 1000) : 0) }; // when it began: one that was still being filmed at the hour belongs to it
  box.set((b) => ({ list: [...b.list, { cid: x.cid, lamma, p: 0 }] })); await put(x); run(); return x;
}
let busy = false, again = 0; async function run() {
  if (busy || !me()) return; busy = true; clearTimeout(again); try {
    for (;;) {
      const x = [...mem.values()].filter((y) => y.user === me()?.id).sort((a, b) => a.at - b.at)[0]; if (!x) return;
      try { if (!x.media) { x.media = (await send(x.blob, x.kind, { w: x.w, h: x.h, secs: x.secs, thumb: x.thumb, onProgress: (p) => show(x.cid, p) })).id; await put(x); } if (x.over && !x.overlay) x.overlay = (await send(x.over, 'image')).id; await api(`/api/lamma/${x.lamma}/shots`, { media: x.media, overlay: x.overlay, fx: x.fx, cid: x.cid, at: x.at }); await drop(x.cid); }
      catch (e) { if (noLine(e) || e.status === 0 || e.status >= 500 || e.status === 429) { again = setTimeout(run, 9000); return; } if (x.media && e.code === 'bad_input' && !x.twice) { x.media = x.overlay = null; x.twice = true; continue; } /* the file did not wait there: once more */ await drop(x.cid); oops(e); }
    }
  } finally { busy = false; }
}
bus.on('begin', async () => { try { for (const x of (await store('readonly', (s) => s.getAll())) || []) if (x.user === me()?.id && !mem.has(x.cid)) { mem.set(x.cid, x); box.set((b) => ({ list: [...b.list, { cid: x.cid, lamma: x.lamma, p: 0 }] })); } } catch { /* nothing is kept here */ } run(); });
bus.on('open', run); addEventListener('online', run);
