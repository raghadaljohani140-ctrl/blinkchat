// The character at the head of a page is not a statue: it walks up and down there, looks about, blinks, and rests when it has had enough: in a chair that suits the place, or against its car. Whoever touches the screen makes it go on.
// The picture is bent by puppet.js; here is what it does with its time. Who wants it to stand still says so in the settings (keep: still)
import { useEffect, useRef, useState } from 'react';
import { media } from '../shared/api.js';
import { keep } from '../shared/util.js';
import { app } from './state.js';
import { BOX, puppet } from './puppet.js';
import { being } from './being.js';
import { dressed } from './wear.js';

// What stands there, in the measures of the character (1080 high): how large, where its middle is when it rests there, and how far the ground lies above the lower edge. lean: it does not sit, it puts a hand on it
const HOME = '/figure/1/', THINGS = { sofa: { w: 470, h: 528, at: 235, low: 28 }, bench: { w: 740, h: 565, at: 370, low: 30 }, cafe: { w: 590, h: 503, at: 395, low: 28 }, beach: { w: 530, h: 563, at: 335, low: 28 }, game: { w: 470, h: 803, at: 235, low: 28 }, car: { w: 1320, h: 860, at: 1300, low: 12, lean: true } }, GROUND = 52;
/** Where somebody's character stands (wear.js) → what is there. 0: the evening in the desert that every page has at first */
export const thingOf = (spot, cover) => (cover ? 'sofa' : ['car', 'car', 'bench', 'car', 'cafe', 'beach', 'game'][spot] || 'sofa');
const any = (a, b) => a + Math.random() * (b - a), soft = (x) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); }, to = (v, w, k, dt) => v + (w - v) * (1 - Math.exp(-k * dt));
/** What it does. room: [from, to], where its middle may be, rest: where it rests, lean: how, all in points of the screen from the outer edge on. start: where the picture has been standing until now. onRest: it has just come there. → step(seconds) gives the pose, as if the outer edge were the left one, and where it stands */
export function life({ room, rest, lean, onRest, start, fast = 34 }) {
  let x = Math.min(room[1], Math.max(room[0], start)), goal = x, dir = 0, v = 0, ph = 0, does = 'stand', left = 0.9, t = 0, S = 0, NB = 0, NH = 0, hop = 0, look = 0, next = 1.2, wink = any(1, 3), E = 0, jaunts = Math.abs(x - rest) < 45 ? 0 : 1, swing = 0, A1 = 0.04, A2 = 0.04, R = 0; const say = (d, s) => { does = d; left = s; };
  const on = () => { jaunts++; if (jaunts % 3 === 2 || (jaunts > 2 && Math.random() < 0.25)) { goal = rest; say('home', 99); } else { const w = room[1] - room[0]; goal = room[1] - x > x - room[0] ? any(room[0] + w * 0.7, room[1]) : any(room[0], room[0] + w * 0.3); say('walk', 99); } };
  return {
    get rests() { return does === 'rest' && S + R > 0.5; }, up() { if (!this.rests) return false; hop = lean ? 0.7 : 1; say('up', 0.75); return true; },
    step(dt0) {
      const dt = Math.min(0.05, dt0), walks = does === 'walk' || does === 'home', sits = does === 'rest' && !lean, leans = does === 'rest' && lean; t += dt; left -= dt;
      if (walks) { const d = goal - x; dir = Math.abs(d) < 1 ? 0 : Math.sign(d); v = to(v, Math.min(fast, 9 + Math.abs(d) * 2.4), 5, dt); if (Math.abs(d) <= v * dt || !dir) { x = goal; dir = 0; v = 0; if (does === 'home') { say('rest', any(8, 14)); onRest?.(); } else say('stand', any(1.6, 3.6)); } else { x += dir * v * dt; ph += (v * dt * Math.PI) / 17; } }
      else if (left < 0) { if (does === 'rest') { hop = lean ? 0 : 0.4; say('up', 0.8); } else on(); }
      if (!walks) { v = 0; const n = Math.round(ph / Math.PI) * Math.PI; ph = to(ph, n, 9, dt); } // the foot that is in the air comes down
      next -= dt; if (next < 0) { next = any(0.9, 2.8); look = look && Math.random() < 0.6 ? 0 : any(0.5, 1) * (Math.random() < 0.5 ? -1 : 1); }
      wink -= dt; if (wink < 0) wink = Math.random() < 0.2 ? 0.32 : any(1.6, 4.6); E = wink < 0.16 ? Math.sin((1 - wink / 0.16) * Math.PI) : 0;
      S = to(S, sits ? 1 : 0, sits ? 7 : 11, dt); R = to(R, leans ? 1 : 0, leans ? 5 : 9, dt); hop = Math.max(0, hop - dt * 2.3); NB = to(NB, dir * 0.9 + (leans ? 0.35 : 0), 6, dt); NH = to(NH, dir ? dir : look * (does === 'up' ? 0 : 0.85), dir ? 7 : 4.5, dt); swing = to(swing, sits && S > 0.9 && Math.sin(t * 0.55) > 0.3 ? 1 : 0, 3, dt);
      const s = Math.sin(ph), go = Math.min(1, Math.abs(s) * 1.2) * soft(Math.max(walks ? v / 14 : 0, Math.abs(s) * 2)), jump = Math.sin(Math.PI * hop) * 30 * (hop > 0 ? 1 : 0), breath = Math.sin(t * 1.7), a = sits ? 0.3 : walks ? 0.17 : 0.05; A1 = to(A1, leans ? -0.56 : a, leans ? 5 : 6, dt); A2 = to(A2, leans ? 0.27 : a, 6, dt);
      return { dir, v, does, calm: !walks && does !== 'up' && hop <= 0 && !swing, x, rests: does === 'rest', S, NB, NH, E, B: 8 * Math.abs(s) * go + jump + breath * 1.1, W: 6 * s * go + Math.sin(t * 0.8) * 1.6 * (1 - go) * (1 - R) - 74 * R, H: -0.03 * s * go + NH * 0.02 + 0.035 * R, L1: 32 * Math.max(0, s) ** 1.15 * go + jump * 0.9 * (1 - S) + 13 * swing * Math.max(0, Math.sin(t * 5)), L2: 32 * Math.max(0, -s) ** 1.15 * go + jump * 0.9 * (1 - S),
        A1: A1 + 0.09 * s * go - 0.012 * breath * (1 - R) - jump * 0.006, A2: A2 - 0.09 * s * go - 0.012 * breath - jump * 0.006, K1: 1 - 0.12 * S - 0.05 * Math.max(0, s) * go, K2: 1 - 0.12 * S - 0.12 * R - 0.05 * Math.max(0, -s) * go };
    },
  };
}
const turned = (p) => ({ ...p, NB: -p.NB, NH: -p.NH, W: -p.W, H: -p.H, A1: p.A2, A2: p.A1, K1: p.K2, K2: p.K1, L1: p.L2, L2: p.L1 }); // the outer edge is on the right: everything the other way round

const loaded = (u) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = u; });
export const movesAbout = () => app.get().config?.flags.alive !== false && !keep.get('still') && !matchMedia('(prefers-reduced-motion: reduce)').matches;
/** u: whose page it is. thing: what stands there. onTap: what a touch on it does, on one's own page. live: nothing lies over the page */
export function Alive({ u, thing, onTap, live = true }) {
  const [flat, setFlat] = useState(() => !(u.looks || u.wears) || !!keep.get('flat')), body = useRef(null), box = useRef(), cv = useRef(), prop = useRef(), shade = useRef(), hit = useRef(), [on, setOn] = useState(false), who = useRef(null), top = useRef(live), [moves, setMoves] = useState(movesAbout), T = onTap ? 'button' : 'span';
  useEffect(() => { top.current = live; if (!live) return; setMoves(movesAbout()); who.current?.go(); }, [live]); // back from the settings, perhaps
  useEffect(() => {
    if (!moves) { setOn(false); return undefined; } let dead = false, raf = 0, doll = null, seen = true, last = 0; const head = box.current.closest('.uhead'), stops = [], th = THINGS[thing], hello = () => { const e = prop.current; if (!e) return; delete e.dataset.hi; void e.offsetWidth; e.dataset.hi = ''; }; // the lamps of the car wink
    (async () => {
      const [pic] = await Promise.all([loaded(media(u.figure)), loaded(`${HOME}${thing}.webp`)]); await document.fonts?.ready; if (dead || !box.current) return;
      const H = box.current.offsetHeight, k = H / 1080, rtl = getComputedStyle(head).direction === 'rtl', W = head.clientWidth, r0 = head.getBoundingClientRect(); // it walks where nothing is written, from the outer edge to the words
      const words = [...head.querySelectorAll('.uav, .unm h1, .unm small > *, .ueye')].map((e) => { const r = document.createRange(); r.selectNodeContents(e); const o = (e.closest('.unm') || e).getBoundingClientRect(), q = r.getBoundingClientRect(), whole = e.matches('.uav, .ueye'); return rtl ? Math.max(o.left, whole ? 0 : q.left) - r0.left : r0.right - Math.min(o.right, whole ? 1e4 : q.right); }), free = Math.min(W * 0.72, ...words) - 8, half = 118 * k, end = free - half * 0.92, side = (x) => (rtl ? x : W - x);
      const high = Math.min(1080, Math.round(H * Math.min(3, devicePixelRatio))); if (flat) doll = puppet(cv.current, pic, high); else { const b = await being(cv.current, dressed(u.looks || u.wears), { high }).catch(() => null); if (dead) { b?.free(); return; } if (!b) { setFlat(true); return; } body.current = b; doll = { arms: b.body.armed, free: () => { body.current = null; b.free(); }, solid: b }; } if (!doll) return; const at = th.lean && !doll.arms ? th.at - 130 : th.at; // in a cloak the hands stay down: then it stands before the car's nose
      const from = th.lean ? Math.min(end, 208) - th.at * k : Math.min(3, free + 12 - th.w * k), rest = Math.max(half + 3, from + at * k), room = [Math.min(half + 6, rest), Math.max(rest + (th.lean ? 0 : 6), th.lean ? 0 : end)]; // a car stands half outside, and leaves it a place at its nose
      const l = life({ room, rest, lean: th.lean, onRest: hello, start: 18 + (H * 512) / 2160, fast: flat ? 34 : 46 }), b = doll.solid; let calm = 0, p0 = null;
      const q = prop.current.style, x0 = rest - at * k; q.width = `${th.w * k}px`; q.height = `${th.h * k}px`; q.bottom = `${(th.lean ? 10 - th.low : GROUND - th.low) * k}px`; q.transform = rtl ? `translateX(${x0}px)` : `translateX(${W - x0 - th.w * k}px) scaleX(-1)`; cv.current.style.width = `${BOX[2] * k}px`;
      const awake = () => !dead && seen && top.current && !document.hidden, frame = (now) => { raf = 0; if (!awake()) return; raf = requestAnimationFrame(frame); if (p0?.calm && ++calm % 2) return; /* breathing needs only half as many pictures */ const dt = last ? (now - last) / 1000 : 0; last = now; const p = b?.turning ? p0 || l.step(dt) : l.step(dt), x = side(p.x); p0 = p; /* while a finger turns it, it stays where it is */ if (b) { const way = b.turning ? 0 : p.dir * (rtl ? 1 : -1); b.walks(way, Math.max(1.6, p.v / k / (403 * 0.21)), 0.21); b.sits(p.rests && !th.lean); b.leans(p.rests && !!th.lean); b.step(dt); } else if (!doll.draw(rtl ? p : turned(p))) { dead = true; setOn(false); return; } cv.current.style.transform = `translateX(${x + (BOX[0] - 256) * k}px)`; shade.current.style.transform = `translateX(${x}px) scale(${1 - 0.25 * Math.min(1, p.B / 40)})`; hit.current.style.transform = `translateX(${x - 38}px)`; }, go = () => { if (!raf && awake()) { last = 0; raf = requestAnimationFrame(frame); } }; who.current = { go, rests: () => l.rests };
      const o = new IntersectionObserver(([e]) => { seen = e.isIntersecting; go(); }); o.observe(head); stops.push(() => o.disconnect()); document.addEventListener('visibilitychange', go); stops.push(() => document.removeEventListener('visibilitychange', go)); const page = head.closest('.screen') || document, up = () => { if (l.up()) hello(); }; page.addEventListener('pointerdown', up, { passive: true }); stops.push(() => page.removeEventListener('pointerdown', up)); go(); setOn(true);
    })().catch(() => {}); // then the picture stands there, as it did before
    return () => { dead = true; cancelAnimationFrame(raf); stops.forEach((f) => f()); doll?.free(); who.current = null; }; // a page can come back many times, and a phone gives only a few of these canvases
  }, [u.figure, thing, moves, flat]);
  // a finger turns it all the way round
  const turned_ = useRef(false), grab = (e) => { rested.current = !!who.current?.rests(); turned_.current = false; const b = body.current, c = e.currentTarget, x0 = e.clientX; if (!b) return; let x = x0, far = false, sp = 0, t = e.timeStamp; const move = (m) => { if (!far && Math.abs(m.clientX - x0) < 6) return; if (!far) { far = turned_.current = true; c.setPointerCapture?.(m.pointerId); b.grab(); who.current?.go(); } const d = m.clientX - x, dt = Math.max(1, m.timeStamp - t) / 1000; x = m.clientX; t = m.timeStamp; sp = sp * 0.6 + ((d * 0.019) / dt) * 0.4; b.turnBy(d * 0.019); }, up = (m) => { c.removeEventListener('pointermove', move); c.removeEventListener('pointerup', up); c.removeEventListener('pointercancel', up); if (far) b.release(m.timeStamp - t > 90 ? 0 : sp); }; c.addEventListener('pointermove', move); c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up); };
  const rested = useRef(false); return <div className="ualive" data-on={on || undefined} ref={box}><span className={'uthing t-' + thing} ref={prop}>{on && <img src={`${HOME}${thing}.webp`} alt="" draggable="false" />}{(thing === 'car' || thing === 'cafe') && <><i /><i /></>}</span><i className="ushade" ref={shade} /><canvas key={flat ? 'flat' : 'solid'} ref={cv} />
    <T ref={hit} className="ufig nodrag" aria-label={onTap ? 'ملابس شخصيتي' : undefined} onPointerDown={grab} onClick={onTap ? () => { if (!rested.current && !turned_.current) onTap(); } : undefined}><img src={media(u.figure)} alt="" draggable="false" /></T></div>;
}
