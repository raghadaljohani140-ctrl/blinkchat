// What the solid character does with its body (solid.js draws it): it breathes, looks about and blinks, turns when a finger turns it, walks where it is sent, listens, talks with its lips and its hands, waves and dances.
import { solids, stage } from './solid.js';

const PI = Math.PI, any = (a, b) => a + Math.random() * (b - a), to = (v, w, k, dt) => v + (w - v) * (1 - Math.exp(-k * dt)), soft = (x) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); }, near = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const kept = new Map(); /** the solid of somebody, made once: it takes a phone a moment */
const PLAIN = { cloth: '#ffffff', ground: '#d9c2f8', skin: '#fabca1', iris: '#4a2817', tint: '#2b1a12' }; export const bodyOf = (v0) => { const v = { ...PLAIN, ...v0 }; const k = JSON.stringify([v, 1]); if (!kept.has(k)) { if (kept.size > 2) kept.delete(kept.keys().next().value); const p = solids(v); p.catch(() => kept.delete(k)); kept.set(k, p); } return kept.get(k); };

// ---- what the lips do with a text: letter by letter, 0 shut, 1 round, 2 open, 3 wide
const LIPS = [[/[مبفوbmpfvw]/i, 0], [/[وؤuoqw]/i, 1], [/[اأإآىعحهةaeh]/i, 3], [/[يئiyسشصزجcsjzx]/i, 2]];
const lipsOf = (text) => { const l = []; for (const c of String(text)) { if (/[\s،,.!؟?:؛…-]/.test(c)) { l.push([0, /[\s-]/.test(c) ? 0.05 : 0.2]); continue; } const h = LIPS.find(([r]) => r.test(c)); l.push([c === (/* ar */ 'و') ? 1 : h ? h[1] : 2, 0.078]); } return l; };

/** v: what somebody has chosen. high: how many points the picture is high. → everything it can be asked for; step(seconds) draws it */
export async function being(cv, v, { high = 900 } = {}) {
  const body = await bodyOf(v), st = stage(cv, body, high); if (!st) return null; const armed = body.armed, long = body.long;
  let t = 0, yaw = 0, spin = 0, held = false, aim = 0, wink = any(1, 3), eye = 0, look = [0, 0], lt = 1.2, L = [0, 0, 0], mouth = 0, lips = [], lip = 0, lipT = 0, vol = 1, act = null, actT = 0, mode = 'idle', talk = 0, ear = 0, walk = 0, ph = 0, goes = 0, sit = 0, sits = false, lean = 0, leans = false, pace = 7.2, stride = 0; const P = { a1: [0, 0], a2: [0, 0], f1: [0, 0], f2: [0, 0], trunk: [0, 0, 0], drop: 0, l1: 0, l2: 0, k1: 0, k2: 0 };
  const DO = { wave: 2.2, dance: 7.5, nod: 0.9, no: 1.1, jump: 0.9, spin: 1.5, bow: 1.5, cheer: 1.8, point: 1.4 };
  const o = {
    body, get turning() { return held || Math.abs(spin) > 0.02; }, get busy() { return !!act || lips.length > 0; }, get yaw() { return yaw; }, frame: { zoom: 1, look: [0, 0] },
    grab() { held = true; spin = 0; }, turnBy(a) { yaw += a; spin = 0; }, release(s = 0) { held = false; spin = Math.max(-14, Math.min(14, s)); }, face(a) { aim = a; }, home() { spin = 0; aim = 0; },
    does(k) { if (DO[k]) { act = k; actT = 0; } }, mode(m) { mode = m; }, /** pace: how fast its legs go; long: how far */ walks(dir, p = 7.2, l = 0) { goes = dir; pace = p; stride = l; }, leans(b) { leans = b; }, sits(b) { sits = b; },
    /** its lips begin with a text; rate: how fast it is said */
    says(text, rate = 1, secs = 0) { lips = lipsOf(text); const all = lips.reduce((n, [, s]) => n + s, 0), k = secs ? secs / all : 1 / rate; lips = lips.map(([m, s]) => [m, s * k]); lip = 0; lipT = 0; vol = 1; }, /** how loud its voice is just now: in between the lips are closed */ loud(x) { vol = x; }, /** the voice has come as far as this letter */ at(i) { if (lips.length && Math.abs(i - lip) > 2) { lip = Math.min(i, lips.length - 1); lipT = 0; } }, hush() { lips = []; mouth = 0; vol = 1; },
    step(dt0) {
      const dt = Math.min(0.05, dt0); t += dt; if (act && (actT += dt) > DO[act]) act = null; const q = act ? actT / DO[act] : 0, up = act ? soft(Math.min(q * 5, (1 - q) * 5)) : 0, says = lips.length > 0;
      if (!held) { yaw += spin * dt; spin *= Math.exp(-1.9 * dt); if (Math.abs(spin) < 0.25 && (goes || mode !== 'free')) { const d = near(aim + goes * PI * 0.42 - yaw); yaw += d * (1 - Math.exp(-(goes ? 7 : 3.2) * dt)); } }
      if (says) { lipT += dt; while (lip < lips.length && lipT > lips[lip][1]) { lipT -= lips[lip][1]; lip++; } if (lip >= lips.length) { lips = []; mouth = 0; } else mouth = vol < 0.07 ? 0 : lips[lip][0]; }
      wink -= dt; if (wink < 0) wink = Math.random() < 0.18 ? 0.3 : any(1.6, 4.8); eye = wink < 0.12 ? 1 : 0; lt -= dt; if (lt < 0) { lt = any(0.9, 2.6); look = says || mode === 'listen' ? [any(-0.1, 0.1), any(-0.04, 0.05)] : Math.random() < 0.5 ? [0, 0] : [any(-0.42, 0.42), any(-0.06, 0.1)]; }
      talk = to(talk, says ? 1 : 0, 5, dt); ear = to(ear, mode === 'listen' && !says ? 1 : 0, 5, dt); walk = to(walk, goes ? 1 : 0, 7, dt); sit = to(sit, sits ? 1 : 0, 6, dt); lean = to(lean, leans ? 1 : 0, 4.5, dt); ph += dt * (goes ? pace : 0); if (!goes) ph = to(ph, Math.round(ph / PI) * PI, 8, dt);
      const s = Math.sin(ph) * walk, b = Math.sin(t * 1.9), d = act === 'dance' ? up : 0, beat = t * 7.4, turnIn = Math.cos(yaw), h = [look[0] + 0.1 * talk * Math.sin(t * 2.3), look[1] + 0.05 * talk * Math.sin(t * 5.1) + 0.05 * ear, 0.1 * ear + 0.03 * talk * Math.sin(t * 1.7)]; if (act === 'nod') h[1] += 0.2 * Math.sin(q * PI * 4) * up; if (act === 'no') h[0] += 0.34 * Math.sin(q * PI * 5) * up; if (d) { h[2] += 0.12 * Math.sin(beat) * d; h[1] += 0.05 * d; } if (turnIn < 0.2) h[0] *= 0.4; L = L.map((x, i) => to(x, h[i], 8, dt));
      // arms: [forwards, outwards], forearms: [bent forwards, outwards]
      const A = { a1: [0.02 * b + 0.42 * s, 0.015 * b], a2: [-0.02 * b - 0.42 * s, 0.015 * b], f1: [0.1 + 0.25 * Math.max(0, s), 0], f2: [0.1 + 0.25 * Math.max(0, -s), 0] }, g = talk * (1 - up); if (g > 0.02) { const m = Math.sin(t * 3.1), n = Math.sin(t * 2.2 + 1.3); A.a1 = [0.22 * g + 0.1 * g * m, 0.05 * g]; A.f1 = [(0.95 + 0.35 * m) * g + 0.1, 0.12 * g * n]; A.a2 = [0.18 * g + 0.1 * g * n, 0.05 * g]; A.f2 = [(0.8 + 0.4 * n) * g + 0.1, 0.12 * g * m]; }
      if (ear > 0.02 && !says) { A.a2 = [0.42 * ear, 0.62 * ear]; A.f2 = [2.05 * ear + 0.1, -0.5 * ear]; } if (act === 'wave') { A.a2 = [0.25 * up, 1.5 * up]; A.f2 = [0.15, (0.85 + 0.42 * Math.sin(actT * 13)) * up]; } if (act === 'point') { A.a2 = [1.25 * up, 0.25 * up]; A.f2 = [0.2, 0]; } if (act === 'cheer' || act === 'jump') { A.a1 = [0.3 * up, 2.0 * up]; A.a2 = [0.3 * up, 2.0 * up]; A.f1 = [0.2, 0.5 * up]; A.f2 = [0.2, 0.5 * up]; }
      if (d) { const m = Math.sin(beat), n = Math.sin(beat / 2); A.a1 = [0.5 * d, (0.75 + 0.75 * m) * d]; A.a2 = [0.5 * d, (0.75 - 0.75 * m) * d]; A.f1 = [(0.9 + 0.5 * n) * d, 0.5 * d * m]; A.f2 = [(0.9 - 0.5 * n) * d, -0.5 * d * m]; } if (lean > 0.02) { A.a1 = [0.12 * lean, 0.95 * lean]; A.f1 = [0.35 * lean, -0.35 * lean]; A.a2 = [0.1 * lean, 0.1 * lean]; A.f2 = [0.7 * lean, -0.5 * lean]; } if (sit > 0.02) { A.a1 = [0.5 * sit, 0.05]; A.a2 = [0.5 * sit, 0.05]; A.f1 = [0.6 * sit, 0]; A.f2 = [0.6 * sit, 0]; }
      if (!armed) for (const k of ['a1', 'a2', 'f1', 'f2']) A[k] = [0, 0]; for (const k of ['a1', 'a2', 'f1', 'f2']) P[k] = P[k].map((x, i) => to(x, A[k][i], act || goes ? 13 : 8, dt));
      const hop = act === 'jump' ? Math.sin(Math.min(1, q * 1.15) * PI) : act === 'cheer' ? Math.abs(Math.sin(q * PI * 3)) * 0.35 * up : 0, TR = [0.035 * talk + 0.05 * ear + (act === 'bow' ? 0.5 * Math.sin(q * PI) : 0) + 0.035 * walk, 0.012 * Math.sin(t * 0.8) * (1 - walk) + 0.035 * s + 0.09 * d * Math.sin(beat) - 0.13 * lean, 0.05 * s + 0.16 * d * Math.sin(beat / 2)]; P.trunk = P.trunk.map((x, i) => to(x, TR[i], 11, dt)); P.drop = to(P.drop, -62 * hop + 3 * Math.abs(s) + 9 * d * Math.abs(Math.sin(beat)) + (long ? 0 : 0) + 150 * sit, 16, dt);
      const reach = stride || (long ? 0.3 : 0.5), L1 = reach * s, L2 = -reach * s; P.l1 = to(P.l1, L1 + 1.45 * sit + 0.1 * d * Math.sin(beat), 14, dt); P.l2 = to(P.l2, L2 + 1.45 * sit - 0.1 * d * Math.sin(beat) + 0.16 * lean, 14, dt); P.k1 = to(P.k1, (long ? 0.35 : 0.75) * Math.max(0, Math.cos(ph)) * walk + 1.45 * sit + 0.16 * d * Math.abs(Math.sin(beat)), 14, dt); P.k2 = to(P.k2, (long ? 0.35 : 0.75) * Math.max(0, -Math.cos(ph)) * walk + 1.45 * sit + 0.16 * d * Math.abs(Math.sin(beat)), 14, dt);
      st.face(mouth, eye); st.draw({ yaw: yaw + (act === 'spin' ? soft(q) * 2 * PI : 0), trunk: P.trunk, head: L, armL: P.a1, armR: P.a2, foreL: P.f1, foreR: P.f2, legL: P.l1, legR: P.l2, kneeL: P.k1, kneeR: P.k2, drop: P.drop, zoom: o.frame.zoom, look: o.frame.look });
    },
    /** one picture of it, as it is told */
    still({ yaw: y = 0, mouth: m = 0, eyes = 0, ...p }) { st.face(m, eyes); st.draw({ yaw: y, head: [y * 0.12, 0, 0], ...p }); },
    free: () => st.free(),
  }; return o;
}
