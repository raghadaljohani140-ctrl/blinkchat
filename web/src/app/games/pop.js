// «البالونات»: they rise, and a touch bursts them, for as long as the time lasts. With the nose (the second game of this file) nothing is touched: a pin sits on it.
import { BLUE, GOLD, GREEN, INK, LILAC, ORANGE, RED, bits, burst, disc, draw as shape, ease, finger, fly, rnd, tally, timer, word } from './ink.js';

export const TIME = 25; const COLS = [ORANGE, LILAC, BLUE, GREEN, '#ff8fb3'];
export function game(seed = 1, nose = false) {
  const r = rnd(seed), g = { at: 'idle', t: 0, clock: 0, score: 0, left: TIME, news: [], bits: [], all: [], pop: 0, shake: 0, nose, aim: null, says: [] }; let wait = 0;
  const hit = (b) => { b.gone = true; if (b.kind === 'bomb') { g.score = Math.max(0, g.score - 3); g.shake = 1; burst(g, r, b.x, b.y, 16, [INK, RED, ORANGE], 900); g.says.push({ s: '-3', x: b.x, y: b.y, t: 0, col: RED }); g.news.push('boom'); return; } const n = b.kind === 'gold' ? 3 : 1; g.score += n; g.pop = 1; burst(g, r, b.x, b.y, n > 1 ? 18 : 10, n > 1 ? [GOLD, '#fff'] : [b.col, '#fff']); if (n > 1) g.says.push({ s: '+3', x: b.x, y: b.y, t: 0, col: GOLD }); g.news.push(n > 1 ? 'exact' : 'pop'); };
  const begin = () => { if (g.at === 'idle' && g.t > 0.12) { g.at = 'play'; g.t = 0; g.news.push('go'); return true; } return false; };
  g.tap = (x, y) => { if (begin() || g.at !== 'play' || nose) return; const b = g.all.filter((q) => !q.gone && Math.hypot(x - q.x, (y - q.y) * 0.85) < q.r * 1.22).sort((a, z) => Math.hypot(x - a.x, y - a.y) - Math.hypot(x - z.x, y - z.y))[0]; if (b) hit(b); };
  g.step = (dt, held, face) => {
    g.clock += dt; g.t += dt; g.pop = Math.max(0, g.pop - dt * 5); g.shake = Math.max(0, g.shake - dt * 3); fly(g, dt); for (const s of g.says) { s.t += dt; s.y -= 190 * dt; } g.says = g.says.filter((s) => s.t < 0.7); if (nose && face) g.aim = face.nose; if (nose && !face) g.aim = null;
    if (g.at !== 'play' && g.at !== 'lost') return; for (const b of g.all) { b.y -= b.v * dt; b.x = b.home + Math.sin(g.clock * b.sway + b.home) * 34; } g.all = g.all.filter((b) => !b.gone && b.y > -260); if (g.at !== 'play') return;
    if (nose && g.aim) for (const b of g.all) if (!b.gone && Math.hypot(g.aim[0] - b.x, g.aim[1] - b.y) < b.r * 0.98) hit(b);
    const was = Math.ceil(g.left); g.left -= dt; if (g.left < 4 && Math.ceil(g.left) !== was && g.left > 0) g.news.push('tick'); if (g.left <= 0) { g.left = 0; g.at = 'lost'; g.t = 0; g.news.push('end'); return; }
    if ((wait -= dt) <= 0) { const k = 1 - g.left / TIME, z = r(), kind = z < 0.09 ? 'gold' : z < 0.2 + k * 0.06 ? 'bomb' : 'plain'; wait = 0.52 - 0.24 * k; const size = kind === 'gold' ? 74 : kind === 'bomb' ? 84 : 82 + r() * 34; g.all.push({ kind, home: 130 + r() * 820, x: -500, y: 1640, r: size, v: (kind === 'gold' ? 720 : 430 + r() * 190) * (1 + k * 0.5) * (nose ? 0.72 : 1), sway: 1.4 + r() * 1.4, col: COLS[Math.floor(r() * COLS.length)] }); g.all.at(-1).x = g.all.at(-1).home; }
  };
  return g;
}

function balloon(c, b, t) {
  c.save(); c.translate(b.x, b.y); c.rotate(Math.sin(t * b.sway + b.home) * 0.08); c.lineCap = c.lineJoin = 'round'; if (b.kind === 'bomb') { c.lineWidth = 12; c.strokeStyle = INK; c.beginPath(); c.moveTo(20, -b.r + 6); c.quadraticCurveTo(44, -b.r - 40, 78, -b.r - 26); c.stroke(); disc(c, 82, -b.r - 28, 13 + Math.sin(t * 40) * 5, GOLD, 7); disc(c, 0, 0, b.r, '#3b2054'); c.fillStyle = 'rgba(255,255,255,.35)'; c.beginPath(); c.ellipse(-b.r * 0.36, -b.r * 0.4, b.r * 0.24, b.r * 0.15, -0.7, 0, 7); c.fill(); c.fillStyle = '#fff'; for (const s of [-1, 1]) { c.save(); c.translate(s * b.r * 0.33, 0); c.rotate(s * 0.4); c.beginPath(); c.roundRect(-17, -11, 34, 22, 9); c.fill(); c.restore(); } c.lineWidth = 9; c.strokeStyle = '#fff'; c.beginPath(); c.moveTo(-20, b.r * 0.5); c.quadraticCurveTo(0, b.r * 0.34, 20, b.r * 0.5); c.stroke(); c.restore(); return; }
  c.lineWidth = 7; c.strokeStyle = INK; c.beginPath(); c.moveTo(0, b.r * 1.2); c.bezierCurveTo(26, b.r * 1.5, -26, b.r * 1.8, 6, b.r * 2.15); c.stroke(); shape(c, `M-15 ${b.r * 1.3}L0 ${b.r * 1.08}L15 ${b.r * 1.3}Z`, b.kind === 'gold' ? GOLD : b.col, 9); disc(c, 0, 0, b.r, b.kind === 'gold' ? GOLD : b.col, 11, b.r * 1.16); c.fillStyle = 'rgba(255,255,255,.75)'; c.beginPath(); c.ellipse(-b.r * 0.38, -b.r * 0.5, b.r * 0.2, b.r * 0.32, 0.5, 0, 7); c.fill();
  if (b.kind === 'gold') { c.fillStyle = '#fff'; c.beginPath(); for (let i = 0; i < 10; i++) { const a = (i * Math.PI) / 5 - Math.PI / 2, q = b.r * (i % 2 ? 0.2 : 0.46); c.lineTo(Math.cos(a) * q, Math.sin(a) * q + 8); } c.closePath(); c.fill(); c.lineWidth = 7; c.strokeStyle = INK; c.stroke(); } c.restore();
}
export function draw(c, g, h, { font = 'TypeFun, Letters', hint = false } = {}) {
  c.save(); if (g.shake) c.translate(Math.sin(g.clock * 90) * 16 * g.shake, Math.cos(g.clock * 70) * 12 * g.shake); const show = g.at === 'idle' ? [[230, 760, LILAC, 'plain'], [560, 1010, ORANGE, 'plain'], [850, 800, GOLD, 'gold'], [330, 1250, BLUE, 'plain']].map(([x, y, col, kind], i) => ({ x, y: y + Math.sin(g.clock * 2 + i) * 20, home: x, r: kind === 'gold' ? 78 : 104, col, kind, sway: 1.6 })) : g.all; for (const b of show) balloon(c, b, g.clock); bits(c, g);
  if (g.nose && g.aim) { c.save(); c.translate(g.aim[0], g.aim[1]); c.lineJoin = 'round'; shape(c, 'M-17 6L0 -118L17 6Z', '#e9edf2', 9); c.fillStyle = '#b8c2cc'; c.beginPath(); c.moveTo(3, 0); c.lineTo(0, -106); c.lineTo(12, 2); c.fill(); disc(c, 0, 10, 40, RED, 10); c.fillStyle = 'rgba(255,255,255,.7)'; c.beginPath(); c.ellipse(-13, -4, 11, 7, -0.6, 0, 7); c.fill(); c.restore(); } c.restore();
  for (const s of g.says) word(c, s.s, s.x, s.y, 110, s.col, `Latin, ${font}`, ease(s.t * 8)); tally(c, g.score, font, g.pop); if (g.at === 'play') timer(c, g.left / TIME); if (g.at === 'lost') word(c, 'خلص الوقت!', 540, 720, 150, ORANGE, font, ease(g.t * 4)); if (hint && g.at === 'idle') { if (g.nose) word(c, 'فرقعها بخشمك', 540, 1430, 96, '#fff', font); finger(c, 690, 1100, g.clock); }
}
export const nose = { game: (seed) => game(seed, true), draw, face: true };
