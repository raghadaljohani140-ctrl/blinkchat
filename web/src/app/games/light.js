// «الإشارة»: red, and one waits; green, and the finger has to be there at once. Five times. Whoever goes before it turns has run the red light.
import { GREEN, ORANGE, OUT, RED, bits, box, burst, clamp, disc, ease, finger, fly, rnd, smile, tally, word } from './ink.js';

export const ROUNDS = 5, points = (s) => Math.round(clamp(115 - s * 230, 5, 100)); // 0.2 s: 69, 0.15 s: 81
export function game(seed = 1) {
  const r = rnd(seed), g = { at: 'idle', t: 0, clock: 0, score: 0, round: 0, on: 'red', news: [], bits: [], pop: 0, took: 0 }; let green = 0;
  const wait = () => { g.on = 'red'; g.t = 0; green = 1.2 + r() * 2.7; g.took = 0; };
  g.tap = (x, y, ahead = 0) => { // ahead: how long ago the last step was; with a finger this fast it counts
    if (g.at === 'idle') { if (g.t < 0.12) return; g.at = 'play'; g.news.push('go'); wait(); return; } if (g.at !== 'play') return; if (g.on === 'red') { if (g.t < 0.25) return; g.at = 'lost'; g.why = 'early'; g.t = 0; g.news.push('over'); return; } if (g.on !== 'green') return;
    g.took = g.t + ahead; const n = points(g.took); g.score += n; g.pop = 1; g.round++; g.on = 'said'; g.t = 0; burst(g, r, 540, 1010, 12, [GREEN, '#fff']); g.news.push(g.took < 0.22 ? 'exact' : 'good');
  };
  g.step = (dt) => {
    g.clock += dt; g.t += dt; g.pop = Math.max(0, g.pop - dt * 5); fly(g, dt); if (g.at !== 'play') return;
    if (g.on === 'red' && g.t >= green) { g.on = 'green'; g.t = 0; g.news.push('tick'); } else if (g.on === 'green' && g.t > 2) { g.took = 2; g.on = 'said'; g.round++; g.t = 0; } else if (g.on === 'said' && g.t > 1.15) { if (g.round >= ROUNDS) { g.at = 'lost'; g.t = 0; g.news.push('end'); } else wait(); }
  };
  return g;
}
const SAID = (s) => (s < 0.19 ? 'صاروخ!' : s < 0.26 ? 'سريع!' : s < 0.36 ? 'جيد' : s < 0.6 ? 'بطيء' : 'نمت؟');
export function draw(c, g, h, { font = 'TypeFun, Letters', hint = false } = {}) {
  c.lineJoin = 'round'; box(c, 506, 1200, 68, h, 0, '#8b7aa0'); box(c, 350, 440, 380, 790, 90, '#3b2054', OUT + 3); box(c, 372, 462, 336, 746, 72, '#4d2f69', 0); const on = g.at === 'lost' && g.why === 'early' ? 'red' : g.at === 'lost' ? '' : g.on === 'said' ? 'green' : g.on;
  for (const [y, col, k] of [[620, RED, 'red'], [1010, GREEN, 'green']]) { const lit = on === k; if (lit) { c.save(); c.globalAlpha = 0.34; disc(c, 540, y, 196 + Math.sin(g.clock * 9) * 6, col, 0); c.restore(); } disc(c, 540, y, 142, lit ? col : '#2a1838', OUT + 3); if (lit) { c.fillStyle = 'rgba(255,255,255,.55)'; c.beginPath(); c.ellipse(490, y - 72, 40, 22, -0.6, 0, 7); c.fill(); smile(c, 540, y + 4, 0.94, k === 'red' ? (g.at === 'lost' ? 'out' : '') : 'glad', Math.sin(g.clock * 2)); } }
  bits(c, g); tally(c, g.score, font, g.pop); if (g.at === 'play') for (let i = 0; i < ROUNDS; i++) disc(c, 540 + (2 - i) * 62, 320, 19, i < g.round ? ORANGE : '#fff', 8);
  if (g.on === 'said' && g.at === 'play') { word(c, SAID(g.took), 540, 1330, 150, g.took < 0.26 ? GREEN : '#fff', font, ease(g.t * 6)); word(c, `${g.took.toFixed(2)} ثانية`, 540, 1450, 76, '#fff', `Latin, ${font}`, ease(g.t * 6)); } if (g.at === 'lost') word(c, g.why === 'early' ? 'قطعت الإشارة!' : 'وصلت!', 540, 1340, 150, g.why === 'early' ? RED : GREEN, font, ease(g.t * 4)); if (hint && g.at === 'idle') finger(c, 760, 1180, g.clock);
}
