// «لا ترمش»: whoever shuts the eyes has lost. First they are looked at while they are open, because eyes are not alike; then it counts, and things happen that make one blink.
import { GREEN, INK, LILAC, ORANGE, RED, TAU, bits, clamp, disc, ease, finger, fly, rnd, tally, word } from './ink.js';

export const SHUT = 0.52; // how much of the open eye may be gone
export function game(seed = 1) {
  const r = rnd(seed), g = { at: 'idle', t: 0, clock: 0, score: 0, time: 0, phase: 'ready', count: 3, news: [], bits: [], face: null, wide: 0, open: 1, scares: [], why: '' }; let base = [], shut = 0, away = 0, next = 4;
  const end = (why) => { g.why = why; g.at = 'lost'; g.t = 0; g.scares = []; g.news.push('over'); };
  g.tap = () => { if (g.at !== 'idle' || g.t < 0.12 || !g.face) return; g.at = 'play'; g.phase = 'ready'; g.count = 3; g.t = 0; base = []; g.news.push('tick'); };
  g.step = (dt, held, face) => {
    g.clock += dt; g.t += dt; fly(g, dt); if (face !== undefined) g.face = face; for (const s of g.scares) s.t += dt; g.scares = g.scares.filter((s) => s.t < s.life); if (g.at !== 'play') return; const f = g.face; if (!f) { if ((away += dt) > 1.5) end('away'); return; } away = 0;
    if (g.phase === 'ready') { base.push(f.eyes); if (g.t < 1) return; g.t = 0; if (--g.count > 0) { g.news.push('tick'); return; } base.sort((a, b) => a - b); g.wide = base[Math.floor(base.length * 0.75)] || 0.28; g.phase = 'stare'; g.news.push('go'); return; }
    const was = g.score; g.time += dt; g.score = Math.floor(g.time); if (g.score !== was && g.score % 10 === 0) g.news.push('good'); g.open = clamp(f.eyes / g.wide, 0, 1.2); if (g.open < SHUT) { if ((shut += dt) > 0.035) { end('shut'); return; } } else shut = 0;
    if ((next -= dt) <= 0) { next = Math.max(1.6, 4.2 - g.time * 0.05) + r() * 2.4; const kind = ['boo', 'fly', 'poke'][Math.floor(r() * 3)]; g.scares.push({ kind, t: 0, life: kind === 'fly' ? 3.2 : 0.75, s: r() < 0.5 ? -1 : 1, x: 200 + r() * 680, y: 560 + r() * 500 }); g.news.push(kind === 'fly' ? 'buzz' : 'boo'); }
  };
  return g;
}
export function draw(c, g, h, { font = 'TypeFun, Letters', hint = false } = {}) {
  const f = g.face, lost = g.at === 'lost'; c.lineCap = 'round'; c.lineJoin = 'round';
  if (f) for (const [x, y] of [f.left, f.right]) { const q = f.w * 0.185, k = g.phase === 'stare' && g.at === 'play' ? clamp((g.open - SHUT) / (1 - SHUT), 0, 1) : 1; c.lineWidth = 30; c.strokeStyle = INK; c.beginPath(); c.arc(x, y, q, 0, TAU); c.stroke(); c.lineWidth = 14; c.strokeStyle = 'rgba(255,255,255,.55)'; c.beginPath(); c.arc(x, y, q, 0, TAU); c.stroke(); c.strokeStyle = lost ? RED : k > 0.45 ? GREEN : ORANGE; c.beginPath(); c.arc(x, y, q, -Math.PI / 2, -Math.PI / 2 + TAU * k); c.stroke(); if (lost && g.why === 'shut') { c.lineWidth = 30; c.strokeStyle = INK; c.beginPath(); c.moveTo(x - q * 0.7, y - q * 0.7); c.lineTo(x + q * 0.7, y + q * 0.7); c.moveTo(x + q * 0.7, y - q * 0.7); c.lineTo(x - q * 0.7, y + q * 0.7); c.stroke(); c.lineWidth = 13; c.strokeStyle = RED; c.stroke(); } }
  for (const s of g.scares) {
    if (s.kind === 'boo') { const k = ease(s.t * 7); c.save(); c.globalAlpha = 1 - clamp((s.t - 0.55) / 0.2, 0, 1); word(c, 'بو!', s.x, s.y, 330, RED, font, k * (1 + Math.sin(s.t * 60) * 0.04)); c.restore(); }
    if (s.kind === 'poke') { const e = f ? (s.s < 0 ? f.left : f.right) : [540, 800], k = Math.sin(clamp(s.t / 0.75, 0, 1) * Math.PI), x = e[0] + s.s * (560 - 420 * k); c.save(); c.translate(x, e[1]); c.rotate((-s.s * Math.PI) / 2); c.scale(1.6, 1.6); finger(c, 0, 90, 0); c.restore(); }
    if (s.kind === 'fly') { const m = f ? f.nose : [540, 900], a = s.t * 4.4 * s.s, q = (f ? f.w : 500) * (0.42 + 0.12 * Math.sin(s.t * 9)), x = m[0] + Math.cos(a) * q, y = m[1] - 90 + Math.sin(a * 1.3) * q * 0.62, b = Math.sin(s.t * 130); c.save(); c.translate(x, y); c.rotate(Math.sin(a) * 0.5); for (const w of [-1, 1]) { c.save(); c.rotate(w * (0.5 + 0.35 * b)); disc(c, w * 30, -26, 32, 'rgba(225,240,255,.85)', 6, 17); c.restore(); } disc(c, 0, 0, 27, INK, 0, 22); disc(c, -10, -9, 7, '#fff', 0); disc(c, 10, -9, 7, '#fff', 0); c.restore(); }
  }
  bits(c, g); if (g.at === 'play' && g.phase === 'ready') word(c, String(g.count), 540, 560, 260, ORANGE, `Latin, ${font}`, ease(g.t * 6)); tally(c, g.at === 'idle' ? '0' : g.time.toFixed(1), font); if (g.at === 'play' && g.phase === 'stare' && g.time < 1.4) word(c, 'لا ترمش!', 540, 420, 130, GREEN, font, ease(g.time * 5)); if (lost) word(c, g.why === 'away' ? 'أين ذهبت؟' : 'رمشت!', 540, 420, 170, ORANGE, font, ease(g.t * 4)); if (hint && g.at === 'idle') { word(c, 'لا ترمش', 540, 1400, 110, LILAC, font); if (f) finger(c, 760, 1180, g.clock); }
}
export const face = true;
