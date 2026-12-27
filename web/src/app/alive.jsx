// The character at the head of a page is not a statue: it walks up and down there, looks about, blinks, and sits down in its armchair when it has had enough. Whoever touches the screen makes it get up.
// The picture is bent by puppet.js; here is what it does with its time. Who wants it to stand still says so in the settings (keep: still)
import { useEffect, useRef, useState } from 'react';
import { media } from '../shared/api.js';
import { keep } from '../shared/util.js';
import { app } from './state.js';
import { BOX, puppet } from './puppet.js';

const CHAIR = '/figure/1/chair.webp', any = (a, b) => a + Math.random() * (b - a), soft = (x) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); }, to = (v, w, k, dt) => v + (w - v) * (1 - Math.exp(-k * dt));
/** What it does. room: [from, to], where its middle may be, chair: where the chair stands, all in points of the screen. → step(seconds) gives the pose and where it stands */
export function life({ room, chair, fast = 1 }) {
  let x = Math.min(room[1], chair + Math.min(70, (room[1] - room[0]) * 0.45)), goal = x, dir = 0, v = 0, ph = 0, does = 'stand', left = 0.9, t = 0, S = 0, NB = 0, NH = 0, hop = 0, look = 0, next = 1.2, wink = any(1, 3), E = 0, jaunts = 0, swing = 0, A = 0.04; const say = (d, s) => { does = d; left = s; };
  const rest = () => { jaunts++; if (jaunts % 3 === 2 || (jaunts > 2 && Math.random() < 0.25)) { goal = chair; say('home', 99); } else { const far = room[1] - x > x - room[0] ? any(room[0] + (room[1] - room[0]) * 0.7, room[1]) : any(room[0], room[0] + (room[1] - room[0]) * 0.3); goal = far; say('walk', 99); } };
  return {
    get sits() { return S > 0.5; }, up() { if (does !== 'sit' || S < 0.4) return false; hop = 1; say('up', 0.75); return true; },
    step(dt0) {
      const dt = Math.min(0.05, dt0) * fast; t += dt; left -= dt; const walks = does === 'walk' || does === 'home';
      if (walks) { const d = goal - x; dir = Math.abs(d) < 1 ? 0 : Math.sign(d); v = to(v, Math.min(34, 9 + Math.abs(d) * 2.4), 5, dt); if (Math.abs(d) <= v * dt || !dir) { x = goal; dir = 0; v = 0; if (does === 'home') say('sit', any(9, 16)); else say('stand', any(1.6, 3.6)); } else { x += dir * v * dt; ph += (v * dt * Math.PI) / 17; } }
      else if (left < 0) { if (does === 'sit') { hop = 0.4; say('up', 0.8); } else rest(); }
      if (!walks) { v = 0; const n = Math.round(ph / Math.PI) * Math.PI; ph = to(ph, n, 9, dt); } // the foot that is in the air comes down
      next -= dt; if (next < 0) { next = any(0.9, 2.8); look = look && Math.random() < 0.6 ? 0 : any(0.5, 1) * (Math.random() < 0.5 ? -1 : 1); }
      wink -= dt; if (wink < 0) wink = Math.random() < 0.2 ? 0.32 : any(1.6, 4.6); E = wink < 0.16 ? Math.sin((1 - wink / 0.16) * Math.PI) : 0;
      S = to(S, does === 'sit' ? 1 : 0, does === 'sit' ? 7 : 11, dt); hop = Math.max(0, hop - dt * 2.3); NB = to(NB, dir * 0.9, 6, dt); NH = to(NH, dir ? dir : look * (does === 'up' ? 0 : 0.85), dir ? 7 : 4.5, dt); swing = to(swing, does === 'sit' && S > 0.9 && Math.sin(t * 0.55) > 0.3 ? 1 : 0, 3, dt);
      const s = Math.sin(ph), go = Math.min(1, Math.abs(s) * 1.2) * soft(Math.max(walks ? v / 14 : 0, Math.abs(s) * 2)), jump = Math.sin(Math.PI * hop) * 30 * (hop > 0 ? 1 : 0), breath = Math.sin(t * 1.7); A = to(A, does === 'sit' ? 0.3 : walks ? 0.17 : 0.05, 6, dt);
      return { calm: !walks && does !== 'up' && hop <= 0 && !swing, x, S, NB, NH, E, B: 8 * Math.abs(s) * go + jump + breath * 1.1, W: 6 * s * go + Math.sin(t * 0.8) * 1.6 * (1 - go), H: -0.03 * s * go + NH * 0.02, L1: 32 * Math.max(0, s) ** 1.15 * go + jump * 0.9 * (1 - S) + 13 * swing * Math.max(0, Math.sin(t * 5)), L2: 32 * Math.max(0, -s) ** 1.15 * go + jump * 0.9 * (1 - S),
        A1: A + 0.09 * s * go - 0.012 * breath - jump * 0.006, A2: A - 0.09 * s * go - 0.012 * breath - jump * 0.006, K1: 1 - 0.12 * S - 0.05 * Math.max(0, s) * go, K2: 1 - 0.12 * S - 0.05 * Math.max(0, -s) * go };
    },
  };
}

const loaded = (u) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = u; });
export const movesAbout = () => app.get().config?.flags.alive !== false && !keep.get('still') && !matchMedia('(prefers-reduced-motion: reduce)').matches;
/** u: whose page it is. onTap: what a touch on it does, on one's own page. live: nothing lies over the page */
export function Alive({ u, onTap, live = true }) {
  const box = useRef(), cv = useRef(), chair = useRef(), shade = useRef(), hit = useRef(), [on, setOn] = useState(false), who = useRef(null), top = useRef(live), [moves, setMoves] = useState(movesAbout), T = onTap ? 'button' : 'span';
  useEffect(() => { top.current = live; if (!live) return; setMoves(movesAbout()); who.current?.go(); }, [live]); // back from the settings, perhaps
  useEffect(() => {
    if (!moves) { setOn(false); return undefined; } let dead = false, raf = 0, doll = null, seen = true, last = 0; const head = box.current.closest('.uhead'), stops = [];
    (async () => {
      const [pic] = await Promise.all([loaded(media(u.figure)), loaded(CHAIR)]); await document.fonts?.ready; if (dead || !box.current) return;
      const H = box.current.offsetHeight, k = H / 1080, rtl = getComputedStyle(head).direction === 'rtl', W = head.clientWidth, r0 = head.getBoundingClientRect(); // it walks where nothing is written, from the outer edge to the words
      const words = [...head.querySelectorAll('.uav, .unm h1, .unm small > *, .ueye')].map((e) => { const r = document.createRange(); r.selectNodeContents(e); const o = (e.closest('.unm') || e).getBoundingClientRect(), q = r.getBoundingClientRect(), box = e.matches('.uav, .ueye'); return rtl ? Math.max(o.left, box ? 0 : q.left) - r0.left : r0.right - Math.min(o.right, box ? 1e4 : q.right); }), free = Math.min(W * 0.72, ...words) - 8, half = 118 * k, a = 235 * k + 3, b = Math.max(a + 6, free - half * 0.92), side = (x) => (rtl ? x : W - x);
      doll = puppet(cv.current, pic, Math.min(1080, Math.round(H * Math.min(3, devicePixelRatio)))); if (!doll) return; const l = life({ room: [Math.min(half + 6, a), b], chair: a }); let calm = 0, p0 = null; chair.current.style.transform = `translateX(${side(a) - 235 * k}px)`; chair.current.style.width = `${470 * k}px`; chair.current.style.height = `${525 * k}px`; cv.current.style.width = `${BOX[2] * k}px`;
      const awake = () => !dead && seen && top.current && !document.hidden, frame = (now) => { raf = 0; if (!awake()) return; raf = requestAnimationFrame(frame); if (p0?.calm && ++calm % 2) return; /* breathing needs only half as many pictures */ const dt = last ? (now - last) / 1000 : 0; last = now; const p = l.step(dt), m = rtl ? 1 : -1, x = side(p.x); p0 = p; if (!doll.draw({ ...p, NB: p.NB * m, NH: p.NH * m })) { dead = true; setOn(false); return; } cv.current.style.transform = `translateX(${x + (BOX[0] - 256) * k}px)`; shade.current.style.transform = `translateX(${x}px) scale(${1 - 0.25 * Math.min(1, p.B / 40)})`; hit.current.style.transform = `translateX(${x - 38}px)`; }, go = () => { if (!raf && awake()) { last = 0; raf = requestAnimationFrame(frame); } }; who.current = { go, sits: () => l.sits };
      const o = new IntersectionObserver(([e]) => { seen = e.isIntersecting; go(); }); o.observe(head); stops.push(() => o.disconnect()); document.addEventListener('visibilitychange', go); stops.push(() => document.removeEventListener('visibilitychange', go)); const page = head.closest('.screen') || document, up = () => l.up(); page.addEventListener('pointerdown', up, { passive: true }); stops.push(() => page.removeEventListener('pointerdown', up)); go(); setOn(true);
    })().catch(() => {}); // then the picture stands there, as it did before
    return () => { dead = true; cancelAnimationFrame(raf); stops.forEach((f) => f()); doll?.free(); who.current = null; }; // a page can come back many times, and a phone gives only a few of these canvases
  }, [u.figure, moves]);
  const sat = useRef(false); return <div className="ualive" data-on={on || undefined} ref={box}><img className="uchair" ref={chair} src={on ? CHAIR : undefined} alt="" draggable="false" /><i className="ushade" ref={shade} /><canvas ref={cv} />
    <T ref={hit} className="ufig" aria-label={onTap ? 'ملابس شخصيتي' : undefined} onPointerDown={() => { sat.current = !!who.current?.sits(); }} onClick={onTap ? () => { if (!sat.current) onTap(); } : undefined}><img src={media(u.figure)} alt="" draggable="false" /></T></div>;
}
