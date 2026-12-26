// «الذاكرة»: the faces light up one after the other, and one has to touch them in the same order. Each time there is one more.
import { BLUE, GOLD, GREEN, LILAC, ORANGE, OUT, bits, box, burst, ease, finger, fly, rnd, smile, tally, word } from './ink.js';

export const PADS = [[110, 700], [560, 700], [110, 1085], [560, 1085]], SIZE = [410, 345]; const COLS = [ORANGE, LILAC, BLUE, GREEN], DARK = ['#c44a05', '#a184cc', '#1d84b8', '#2fa35c'];
export function game(seed = 1) {
  const r = rnd(seed), g = { at: 'idle', t: 0, clock: 0, score: 0, list: [], step_: 0, phase: 'show', lit: -1, dim: 0, news: [], bits: [], pop: 0 };
  const more = () => { let n = Math.floor(r() * 4); if (g.list.length > 1 && n === g.list.at(-1) && n === g.list.at(-2)) n = (n + 1) % 4; g.list.push(n); g.phase = 'show'; g.step_ = -1; g.t = 0; g.lit = -1; }, pace = () => Math.max(0.24, 0.5 - g.list.length * 0.018);
  const light = (n) => { g.lit = n; g.dim = 1; g.news.push('note' + n); };
  g.tap = (x, y) => {
    if (g.at === 'idle') { if (g.t < 0.12) return; g.at = 'play'; g.news.push('go'); more(); g.t = -0.45; return; } if (g.at !== 'play' || g.phase !== 'turn') return; const n = PADS.findIndex(([a, b]) => x > a - 15 && x < a + SIZE[0] + 15 && y > b - 15 && y < b + SIZE[1] + 15); if (n < 0) return;
    if (n !== g.list[g.step_]) { g.right = g.list[g.step_]; g.wrong = n; g.at = 'lost'; g.t = 0; g.news.push('over'); return; } light(n); if (++g.step_ >= g.list.length) { g.score++; g.pop = 1; g.phase = 'good'; g.t = 0; burst(g, r, PADS[n][0] + SIZE[0] / 2, PADS[n][1] + SIZE[1] / 2, 12, [COLS[n], '#fff', GOLD]); }
  };
  g.step = (dt) => {
    g.clock += dt; g.t += dt; g.pop = Math.max(0, g.pop - dt * 5); g.dim = Math.max(0, g.dim - dt / (g.phase === 'show' ? pace() * 0.92 : 0.3)); fly(g, dt); if (g.dim === 0) g.lit = -1; if (g.at !== 'play') return;
    if (g.phase === 'show' && g.t >= pace()) { g.t = 0; if (++g.step_ >= g.list.length) { g.phase = 'turn'; g.step_ = 0; } else light(g.list[g.step_]); } else if (g.phase === 'good' && g.t > 0.75) more();
  };
  return g;
}
export function draw(c, g, h, { font = 'TypeFun, Letters', hint = false } = {}) {
  c.lineJoin = 'round'; PADS.forEach(([x, y], i) => { const lit = g.lit === i || (g.at === 'lost' && i === g.right && Math.sin(g.clock * 16) > -0.2), k = lit ? 1.05 : 1, mx = x + SIZE[0] / 2, my = y + SIZE[1] / 2, bad = g.at === 'lost' && i === g.wrong; c.save(); c.translate(mx, my); c.scale(k, k); c.translate(-mx, -my); if (!lit) { box(c, x, y + 16, SIZE[0], SIZE[1], 64, DARK[i]); } if (lit) { c.lineWidth = OUT + 26; c.strokeStyle = 'rgba(255,255,255,.95)'; c.beginPath(); c.roundRect(x, y, ...SIZE, 64); c.stroke(); } box(c, x, y, ...SIZE, 64, COLS[i]); if (lit) { c.fillStyle = 'rgba(255,255,255,.5)'; c.beginPath(); c.roundRect(x + 12, y + 12, SIZE[0] - 24, SIZE[1] - 24, 54); c.fill(); } else { c.fillStyle = 'rgba(255,255,255,.4)'; c.beginPath(); c.roundRect(x + 48, y + 26, SIZE[0] - 96, 14, 7); c.fill(); } smile(c, mx, my - 6, 1.12, bad ? 'out' : lit ? 'glad' : g.phase === 'turn' && g.at === 'play' ? '' : 'shut'); c.restore(); });
  bits(c, g); tally(c, g.score, font, g.pop); if (g.at === 'play' && g.phase !== 'good') word(c, g.phase === 'show' ? 'ركّز' : 'دورك', 540, 560, 120, g.phase === 'show' ? '#fff' : GREEN, font, g.phase === 'turn' ? ease(g.t * 6) : 1); if (g.at === 'lost') word(c, 'نسيت!', 540, 560, 160, ORANGE, font, ease(g.t * 4)); if (hint && g.at === 'idle') finger(c, 660, 1060, g.clock);
}
