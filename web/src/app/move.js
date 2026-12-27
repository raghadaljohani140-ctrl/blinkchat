// Pages that move with the finger: the row of the five sections, a page that is drawn away to go back, and a page pulled down for news.
// The phone moves whatever it can by itself (scrolling that stops at each page), which stays smooth even while something is loading.
import { WAY } from '../shared/lang.js';
import { buzz, isIOS } from '../shared/util.js';

const root = document.documentElement, sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
export const EASE = 'cubic-bezier(.32, .72, 0, 1)'; // the way pages of an iPhone come to rest
const rubber = (d, h) => (1 - 1 / ((Math.abs(d) * 0.55) / h + 1)) * h * Math.sign(d);
export const glide = (el, to, ms = 240) => { el.style.transition = `transform ${ms}ms ${EASE}`; el.style.transform = to; return sleep(ms + 20); };

// does something under the finger want this sideways movement for itself? (a row that can still go that way, a map, a slider)
function taken(from, till, dx) {
  for (let n = from; n && n !== till; n = n.parentElement) {
    if (n.matches?.('.map, .spark, .voice, input[type=range], .tapzone, .nodrag')) return true;
    if (n.scrollWidth > n.clientWidth + 2) { const s = getComputedStyle(n); if (/auto|scroll/.test(s.overflowX)) { const max = n.scrollWidth - n.clientWidth, at = s.direction === 'rtl' ? n.scrollLeft + max : n.scrollLeft; if (dx < 0 ? at < max - 2 : at > 2) return true; } }
  }
  return false;
}

// el follows the finger towards the side it came from; far or fast enough and gone() is called, otherwise it comes back.
// side: -1 to the left (Arabic), 1 to the right (English), 0 downwards
export function draw(el, { side = WAY, begin, gone, stay }) {
  let p = null; const len = () => (side ? el.clientWidth : el.clientHeight), put = (d) => { el.style.transform = side ? `translate3d(${d}px,0,0)` : `translate3d(0,${d}px,0)`; };
  const start = (e) => { if (p?.on) return; const t = e.touches[0]; p = e.touches.length === 1 ? { x: t.clientX, y: t.clientY, from: e.target, last: [] } : null; };
  const move = (e) => {
    if (!p) return; const t = e.touches[0], dx = t.clientX - p.x, dy = t.clientY - p.y, d = side ? dx : dy, across = side ? dy : dx, want = side || 1;
    if (!p.on) { if (Math.hypot(dx, dy) < 9) return; if (d * want <= 0 || Math.abs(d) < Math.abs(across) * 1.25 || !e.cancelable || taken(p.from, el, dx)) { p = null; return; } p.on = true; p.d0 = d; el.style.transition = 'none'; el.classList.add('drawn'); root.classList.add('peel'); begin?.(); }
    e.preventDefault(); p.d = (d - p.d0) * want; put(p.d > 0 ? p.d * want : rubber(p.d, len()) * want * 0.4); p.last.push([e.timeStamp, d]); if (p.last.length > 5) p.last.shift();
  };
  const end = async () => {
    const q = p; p = null; if (!q?.on) return; const [t0, d0] = q.last[0], [t1, d1] = q.last.at(-1), want = side || 1, v = t1 > t0 ? ((d1 - d0) / (t1 - t0)) * want : 0;
    if (v > 0.35 || (q.d > len() * 0.4 && v > -0.2)) { await glide(el, side ? `translate3d(${side * 100}%,0,0)` : 'translate3d(0,100%,0)', Math.min(240, Math.max(120, (len() - q.d) / Math.max(v, 1.6)))); gone(); } else { await glide(el, 'none'); el.style.transition = ''; el.style.transform = ''; el.classList.remove('drawn'); root.classList.remove('peel'); stay?.(); }
  };
  const o = { passive: false }; el.addEventListener('touchstart', start, { passive: true }); el.addEventListener('touchmove', move, o); el.addEventListener('touchend', end); el.addEventListener('touchcancel', end);
  return () => { root.classList.remove('peel'); el.removeEventListener('touchstart', start); el.removeEventListener('touchmove', move, o); el.removeEventListener('touchend', end); el.removeEventListener('touchcancel', end); };
}

// a list pulled down past its top brings its news. An iPhone moves the list by itself; elsewhere it is moved here. b: the list, mark: the sign behind it,
// least: how long the sign is shown at least (none where something new comes in at once), begin: the finger has begun to pull
export function pullDown(b, mark, news, { least = 650, begin } = {}) {
  let p = null, busy = false; const GO = 54, feed = b.matches('.feed'), room = (px, soft) => { if (feed && isIOS) return; b.style.transition = soft ? `padding-top .26s ${EASE}, margin-bottom .26s ${EASE}, translate .26s ${EASE}` : 'none'; if (feed) b.style.translate = px ? `0 ${px}px` : ''; else b.style.setProperty('--pull', `${px}px`); };
  const show = (d) => { mark.style.opacity = Math.min(1, Math.max(0, (d - 12) / (GO - 12))); mark.style.setProperty('--turn', `${d * 4}deg`); mark.style.transform = `translate(-50%, ${Math.min(d, 80) / 2 - 26}px)`; };
  const start = (e) => { const t = e.touches[0]; p = !busy && e.touches.length === 1 && b.scrollTop <= 1 ? { x: t.clientX, y: t.clientY, d: 0 } : null; };
  const move = (e) => {
    if (!p) return; const t = e.touches[0], x = t.clientX - p.x, y = t.clientY - p.y; if (!p.on) { if (Math.hypot(x, y) < 9) return; if (y <= 0 || Math.abs(x) > y) { p = null; return; } p.on = true; mark.style.transition = 'none'; begin?.(); }
    p.d = Math.max(0, rubber(y, b.clientHeight)); if (!isIOS) room(p.d); show(p.d); if (p.d >= GO !== !!p.far) { p.far = !p.far; if (p.far) buzz(); }
  };
  const end = async () => {
    const q = p; p = null; if (!q?.on) return; mark.style.transition = ''; if (q.d < GO) { room(0, true); show(0); return; }
    busy = true; mark.classList.add('on'); room(50, true); show(66); await Promise.all([Promise.resolve(news()).catch(() => {}), sleep(least)]); busy = false; mark.classList.remove('on'); room(0, true); show(0);
  };
  const o = { passive: true }; b.addEventListener('touchstart', start, o); b.addEventListener('touchmove', move, o); b.addEventListener('touchend', end); b.addEventListener('touchcancel', end);
  return () => { b.removeEventListener('touchstart', start); b.removeEventListener('touchmove', move); b.removeEventListener('touchend', end); b.removeEventListener('touchcancel', end); };
}
