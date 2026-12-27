// Talking to the server: JSON calls, uploads with progress, and the live channel.
const AWAY = [502, 503, 504];
export class ApiError extends Error { constructor(status, d) { super(d?.message || (!status || AWAY.includes(status) ? 'لا يوجد اتصال بالإنترنت' : 'حدث خطأ. حاول مرة أخرى.')); this.status = status; this.code = d?.error || (!status ? 'offline' : AWAY.includes(status) ? 'away' : 'http'); this.data = d || {}; } }
export const noLine = (e) => e?.code === 'offline' || e?.code === 'away'; // no internet, or the server restarts with an update: nobody's mistake, and the phone shows it already
let onAuth = () => {};
export const onSignedOut = (fn) => { onAuth = fn; };
export async function api(path, body, method) {
  let r;
  try { r = await fetch(path.startsWith('/') ? path : '/api/' + path, { method: method || (body === undefined ? 'GET' : 'POST'), headers: { 'x-blink': '1', ...(body === undefined ? {} : { 'content-type': 'application/json' }) }, body: body === undefined ? undefined : JSON.stringify(body), credentials: 'same-origin' }); }
  catch { throw new ApiError(0); }
  const d = await r.json().catch(() => null);
  if (!r.ok) { const e = new ApiError(r.status, d); if (r.status === 401 && e.code === 'signin') onAuth(); throw e; }
  return d;
}
export const put = (path, body) => api(path, body, 'PATCH');
export const del = (path, body) => api(path, body, 'DELETE');

export function upload(blob, kind, { w, h, secs, onProgress, path } = {}) {
  return new Promise((ok, no) => {
    const x = new XMLHttpRequest(), q = new URLSearchParams({ kind }); if (w) q.set('w', Math.round(w)); if (h) q.set('h', Math.round(h)); if (secs) q.set('secs', secs.toFixed(2));
    x.open('POST', path || `/api/media?${q}`); x.setRequestHeader('x-blink', '1'); x.setRequestHeader('content-type', 'application/octet-stream'); x.responseType = 'json';
    x.upload.onprogress = (e) => e.lengthComputable && onProgress?.(e.loaded / e.total);
    x.onload = () => (x.status === 200 ? ok(x.response) : no(new ApiError(x.status, x.response))); x.onerror = () => no(new ApiError(0)); x.send(blob);
  });
}
// the page itself says whether it may load from the store where the heavy files live (server/index.js): then it is sent there. What it has to read itself it asks for without that
const far = document.querySelector('meta[name=far]') ? '/far' : '';
export const media = (id, thumb) => (id ? `/media/${id}${thumb ? '/thumb' : far}` : '');
/** A file as the server has described it: straight from where it lies, while that address holds. */
export const mediaOf = (m) => (far && m.url && m.till > Date.now() + 60e3 ? m.url : media(m.id));
// the smaller picture when there is one
export const pic = (m, big) => (m ? media(m.id, !big && (m.thumb || m.kind === 'video')) : '');

let es, wanted = false, timer, handler = () => {}, hold = () => false;
function open() { if (es || !wanted) return; es = new EventSource('/api/events'); es.onopen = () => handler({ t: 'open' }); es.onmessage = (e) => { try { handler(JSON.parse(e.data)); } catch { /* a broken line is skipped */ } }; es.onerror = async () => { if (es?.readyState !== 2) return; close(); try { const r = await api('/api/me'); if (!r.user) { onAuth(); return; } } catch { /* the server is away for a moment */ } setTimeout(open, 4000); }; } // refused: either this device was signed out, or the server is restarting
function close() { es?.close(); es = null; }
export function live(fn, keep) { handler = fn; hold = keep || hold; wanted = true; open(); }
export function stopLive() { wanted = false; close(); }
// In the background the channel closes after a moment, so new messages come as phone notifications instead. The iPhone app is put to sleep within
// seconds, so there it closes at once.
document.addEventListener('visibilitychange', () => { clearTimeout(timer); if (document.hidden) timer = setTimeout(() => { if (!hold()) close(); }, window.BLINK_APP ? 400 : 15e3); else if (!es) open(); else handler({ t: 'open' }); });
window.addEventListener('online', () => { close(); open(); });
