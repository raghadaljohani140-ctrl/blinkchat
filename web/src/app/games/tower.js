// «البرج»: one storey after the other slides in, and a touch puts it down. What hangs over breaks off, so the tower gets narrower with every storey that is not put down exactly.
import { BLUE, GOLD, GREEN, INK, LILAC, ORANGE, OUT, bits, box, disc, ease, finger, fly, rnd, smile, tally, word } from './ink.js';

export const HIGH = 104, EXACT = 16; // how high a storey is, and how far off still counts as exact
const COLS = [ORANGE, LILAC, BLUE, GOLD, '#ff8fb3', GREEN], BASE = 1330;

export function game(seed = 1) {
  const r = rnd(seed), g = { at: 'idle', t: 0, clock: 0, score: 0, news: [], bits: [], falls: [], tower: [{ x: 540, w: 470 }], row: 0, up: 0, pop: 0 };
  const next = () => { const top = g.tower.at(-1), n = g.tower.length, s = n % 2 ? 1 : -1; g.now = { w: top.w, x: 540 - s * 700, v: s * Math.min(1500, 640 + n * 26) * (0.94 + r() * 0.12), first: true }; };
  g.tap = () => {
    if (g.at === 'idle') { if (g.t < 0.12) return; g.at = 'play'; g.t = 0; } if (g.at !== 'play' || !g.now) return; const top = g.tower.at(-1), a = g.now, off = a.x - top.x;
    if (Math.abs(off) <= EXACT) { g.row++; const w = Math.min(470, top.w + (g.row > 2 ? 26 : 0)); g.tower.push({ x: top.x, w, glow: 1 }); g.score++; g.word = { s: g.row > 2 ? 'أسطوري!' : 'مضبوط!', t: 0, col: GREEN }; g.pop = 1; g.news.push('exact' + Math.min(7, g.row)); next(); return; }
    const w = top.w - Math.abs(off), y = -g.tower.length * HIGH; if (w < 14) { g.falls.push({ x: a.x, w: a.w, y, vy: 0, a: 0, va: Math.sign(off) * 1.6, vx: Math.sign(off) * 120, n: g.tower.length }); g.now = null; g.at = 'lost'; g.t = 0; g.news.push('over'); return; }
    const x = top.x + off / 2, cut = Math.abs(off); g.falls.push({ x: x + Math.sign(off) * (w / 2 + cut / 2), w: cut, y, vy: 0, a: 0, va: Math.sign(off) * 2.4, vx: Math.sign(off) * 170, n: g.tower.length }); g.tower.push({ x, w }); g.score++; g.row = 0; g.pop = 1; g.news.push('drop'); next();
  };
  g.step = (dt) => {
    g.clock += dt; g.t += dt; g.pop = Math.max(0, g.pop - dt * 5); if (g.word && (g.word.t += dt) > 0.7) g.word = null; fly(g, dt); g.up += (Math.max(0, g.tower.length - 4) * HIGH - g.up) * Math.min(1, dt * 7); for (const b of g.tower) if (b.glow) b.glow = Math.max(0, b.glow - dt * 2.2);
    for (const f of g.falls) { f.vy += 3000 * dt; f.y += f.vy * dt; f.x += f.vx * dt; f.a += f.va * dt; } g.falls = g.falls.filter((f) => f.y < 2400); const a = g.now; if (!a) return; a.x += a.v * dt; if ((a.v > 0 && a.x > 540 + 400) || (a.v < 0 && a.x < 540 - 400)) a.v = -a.v; // it swings to and fro until somebody touches
  };
  next(); return g;
}

const storey = (c, x, y, w, n, glow = 0) => { // a slab with a row of windows; its upper edge catches the light
  const col = COLS[n % COLS.length]; box(c, x - w / 2, y - HIGH, w, HIGH, 16, col); c.fillStyle = 'rgba(255,255,255,.5)'; c.beginPath(); c.roundRect(x - w / 2 + 16, y - HIGH + 14, Math.max(0, w - 32), 10, 5); c.fill();
  const k = Math.floor((w - 30) / 62); c.fillStyle = INK; for (let i = 0; i < k; i++) { c.beginPath(); c.roundRect(x - (k * 62) / 2 + i * 62 + 14, y - HIGH + 42, 34, 38, 9); c.fillStyle = (i * 7 + n * 3) % 4 === 0 ? '#ffe9a8' : INK; c.fill(); } if (glow) { c.globalAlpha = glow; c.lineWidth = OUT + 10; c.strokeStyle = '#fff'; c.beginPath(); c.roundRect(x - w / 2 - 12, y - HIGH - 12, w + 24, HIGH + 24, 24); c.stroke(); c.globalAlpha = 1; }
};
export function draw(c, g, h, { font = 'TypeFun, Letters', hint = false } = {}) {
  c.lineJoin = 'round'; c.save(); c.translate(0, BASE + g.up); // the ground sinks away as the tower grows
  c.fillStyle = '#ffb27a'; c.fillRect(0, 0, 1080, h); c.fillStyle = INK; c.fillRect(0, -6, 1080, 11); for (let i = 0; i < 9; i++) disc(c, 60 + i * 122, 60 + (i % 3) * 34, 16, '#ff9a55', 0, 8);
  g.tower.forEach((b, i) => { if (-i * HIGH + g.up < h && -i * HIGH + g.up > -1700) storey(c, b.x, -i * HIGH, b.w, i, b.glow); }); const top = g.tower.at(-1), ty = -(g.tower.length - 1) * HIGH; if (g.now) storey(c, g.now.x, -g.tower.length * HIGH - (g.at === 'idle' ? 18 : 0), g.now.w, g.tower.length);
  for (const f of g.falls) { c.save(); c.translate(f.x, f.y - HIGH / 2); c.rotate(f.a); storey(c, 0, HIGH / 2, f.w, f.n); c.restore(); } if (g.at === 'lost') smile(c, top.x, ty - HIGH - 96, 0.8, 'sad'); bits(c, g); c.restore();
  tally(c, g.score, font, g.pop); if (g.word) word(c, g.word.s, 540, 560, 130, g.word.col, font, ease(g.word.t * 7)); if (g.at === 'lost') word(c, 'طاح!', 540, 560, 180, ORANGE, font, ease(g.t * 4)); if (hint && g.at === 'idle') finger(c, 790, 1130, g.clock);
}
