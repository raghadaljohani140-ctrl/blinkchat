// «لا يفيض»: a tap, a glass and a line on it. A finger on the screen lets the water run, and it has to stop at the line. What still is in the
// air falls in as well, so the finger has to leave a little before. Rules first (nothing of the screen in them, tests/pour.test.mjs plays them), then the drawing.
// Everything is measured on a board 1080 wide; the camera's picture shows wherever nothing is drawn.
import { EN } from '../shared/lang.js';
export const FALL = 0.24; // seconds from the tap to the glass
const INK = '#2a0f3a', WATER = '#35b6f2', FOAM = '#a9e6ff', FULL = 1;
const rnd = (seed) => { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const GLASSES = [{ top: 330, foot: 236, h: 400 }, { top: 270, foot: 230, h: 440 }, { top: 400, foot: 250, h: 330 }, { top: 300, foot: 300, h: 360 }, { top: 380, foot: 190, h: 420 }]; // half of them narrow, half of them wide: each fills at a pace of its own
const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), ease = (x) => 1 - (1 - clamp(x, 0, 1)) ** 3;

// ---- the rules. at: idle, pour, rest (the last drops), good, lost
export function game(seed = 1) {
  const r = rnd(seed), g = { at: 'idle', t: 0, clock: 0, score: 0, round: 0, level: 0, open: 0, flow: [], news: [] };
  const deal = () => {
    const n = g.round; g.glass = GLASSES[n === 0 ? 0 : Math.floor(r() * GLASSES.length)]; g.level = 0; g.flow = []; g.at = 'idle'; g.t = 0;
    g.half = Math.max(0.028, 0.085 - n * 0.0055); g.line = n === 0 ? 0.72 : 0.42 + r() * (0.93 - g.half - 0.42); g.pace = Math.min(1.05, 0.4 + n * 0.045) * (0.92 + r() * 0.16); // how much room there is around the line, where it is, and how fast the water runs
  };
  const say = (what) => g.news.push(what);
  const wide = (y) => g.glass.foot + (g.glass.top - g.glass.foot) * y, room = () => (g.glass.foot + g.glass.top) / 2; // a glass that opens upwards fills more and more slowly
  g.end = (why) => { g.at = 'lost'; g.why = why; g.t = 0; say(why); };
  g.step = (dt, held) => {
    g.clock += dt; g.t += dt; g.open += ((held && (g.at === 'pour' || g.at === 'idle') ? 1 : 0) - g.open) * Math.min(1, dt * 16);
    if (g.at === 'idle') { if (held && g.t > 0.12) { g.at = 'pour'; g.t = 0; say('on'); } return; }
    if (g.at === 'pour' || g.at === 'rest' || (g.at === 'lost' && g.why === 'over')) {
      const runs = g.at === 'pour' && held; if (g.at === 'pour' && !held) { g.at = 'rest'; g.t = 0; say('off'); }
      if (runs) { const l = g.flow.at(-1); if (l && l.to === null) { /* it goes on */ } else g.flow.push({ from: g.clock, to: null }); } else { const l = g.flow.at(-1); if (l && l.to === null) l.to = g.clock; }
      const lands = g.flow.some((f) => g.clock - FALL >= f.from && (f.to === null || g.clock - FALL < f.to)); g.lands = lands;
      if (lands && g.at !== 'lost') g.level += (g.pace * dt * room()) / wide(Math.min(1, g.level)); g.flow = g.flow.filter((f) => f.to === null || g.clock - f.to < FALL + 0.1);
      if (g.at !== 'lost' && g.level >= FULL) { g.level = FULL; g.end('over'); return; }
      if (g.at === 'rest' && !lands && g.t > FALL + 0.12) {
        const off = g.level - g.line; if (g.level < 0.05) { g.at = 'idle'; g.t = 0; return; } // hardly touched: that was no try
        if (Math.abs(off) <= g.half) { g.best = Math.abs(off) <= g.half * 0.34; g.score += g.best ? 2 : 1; g.at = 'good'; g.t = 0; say(g.best ? 'exact' : 'good'); } else g.end(off < 0 ? 'short' : 'much');
      } return;
    }
    if (g.at === 'good' && g.t > 1.15) { g.round++; deal(); }
  };
  deal(); return g;
}

// ---- the drawing
const path = (_, d) => new Path2D(d), OUT = 11;
const fill = (c, p, col, line = OUT) => { c.fillStyle = col; c.fill(p); if (line) { c.lineWidth = line; c.strokeStyle = INK; c.stroke(p); } };
const word = (c, s, x, y, size, col, font, k = 1) => { c.save(); c.translate(x, y); c.scale(k, k); c.font = `700 ${size}px ${font}`; c.direction = EN ? 'ltr' : 'rtl'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round'; c.lineWidth = size * 0.2; c.strokeStyle = INK; c.strokeText(s, 0, 0); c.fillStyle = col; c.fillText(s, 0, 0); c.restore(); };
const PIPE = 'M1110 398H640C528 398 470 456 470 556V604H604V566C604 540 616 528 642 528H1110Z', LIP = 'M452 596H622Q634 596 634 608V634Q634 646 622 646H452Q440 646 440 634V608Q440 596 452 596Z';
const X = 537, SPOUT = 646, BOARD = 1300; // the middle of the spout, where it ends, and the edge that the glass stands on

function tap(c, open, clock) {
  const shake = open > 0.2 ? Math.sin(clock * 60) * 1.6 * open : 0; c.save(); c.translate(0, shake);
  // the stem and its wheel, which turns with the water
  fill(c, path(c, 'M802 300H878V402H802Z'), '#e2560a'); fill(c, path(c, 'M776 356H904Q916 356 916 368V400H764V368Q764 356 776 356Z'), '#ff8a42');
  c.save(); c.translate(840, 286); const a = open * 1.35, w = Math.max(0.16, Math.abs(Math.cos(a))), far = Math.max(0.16, Math.abs(Math.sin(a)));
  const arm = (k, col) => { const l = 150 * k; c.beginPath(); c.roundRect(-l, -25, l * 2, 50, 25); c.fillStyle = col; c.fill(); c.lineWidth = OUT; c.strokeStyle = INK; c.stroke(); c.beginPath(); c.roundRect(-l + 20, -13, l * 2 - 40, 9, 5); c.fillStyle = 'rgba(255,255,255,.55)'; c.fill(); };
  arm(far, '#b896e6'); arm(w, '#d9c2f7'); c.beginPath(); c.roundRect(-30, -40, 60, 54, 18); c.fillStyle = '#fff'; c.fill(); c.lineWidth = OUT; c.stroke(); c.restore();
  const p = path(c, PIPE); fill(c, p, '#ff6a13'); c.save(); c.clip(p); c.lineCap = 'round'; c.lineWidth = 17; c.strokeStyle = '#ffc79f'; c.beginPath(); c.moveTo(1090, 430); c.lineTo(668, 430); c.stroke(); c.beginPath(); c.moveTo(560, 456); c.quadraticCurveTo(506, 488, 503, 548); c.stroke(); c.lineWidth = 22; c.strokeStyle = '#d94f05'; c.beginPath(); c.moveTo(1110, 520); c.lineTo(660, 520); c.stroke(); c.restore();
  fill(c, path(c, 'M990 372H1032Q1044 372 1044 384V542Q1044 554 1032 554H990Q978 554 978 542V384Q978 372 990 372Z'), '#ff8a42'); fill(c, path(c, LIP), '#ff8a42'); c.restore();
}
function stream(c, g, top) { // what is in the air, from the spout down to the water
  for (const f of g.flow) {
    const fell = (t) => clamp((g.clock - t) / FALL, 0, 1) ** 1.7, head = SPOUT + (top - SPOUT) * fell(f.from), tail = f.to === null ? SPOUT - 6 : SPOUT + (top - SPOUT) * fell(f.to); if (head - tail < 4) continue;
    const w = 31, n = 12, side = (k) => { for (let i = 0; i <= n; i++) { const u = k > 0 ? i / n : 1 - i / n, y = tail + (head - tail) * u, slim = 1 - 0.3 * ((y - SPOUT) / Math.max(1, top - SPOUT)), x = X + k * (w * slim + Math.sin(y * 0.03 - g.clock * 26) * 2.6); c.lineTo(x, y); } };
    c.beginPath(); side(1); c.quadraticCurveTo(X, head + 34, X - w * 0.7, head); side(-1); c.closePath(); c.fillStyle = WATER; c.fill(); c.lineWidth = OUT; c.strokeStyle = INK; c.stroke();
    c.lineWidth = 9; c.lineCap = 'round'; c.strokeStyle = '#d6f4ff'; c.setLineDash([64, 40]); c.lineDashOffset = -g.clock * 1500; c.beginPath(); c.moveTo(X - 11, tail + 14); c.lineTo(X - 9, head - 8); c.stroke(); c.setLineDash([]);
  }
}
const outline = (x, base, q, y0 = 0, y1 = 1, inset = 0) => { const at = (y) => q.foot / 2 + ((q.top - q.foot) / 2) * y - inset, a = base - q.h * y0, b = base - q.h * y1; return [x - at(y1), b, x + at(y1), x + at(y0), a, x - at(y0)]; };
const cup = (x, base, q, y1, inset, round = 34) => { const [l1, b, r1, r0, a, l0] = outline(x, base, q, 0, y1, inset), p = new Path2D(), k = Math.min(round, (a - b) / 2.1); p.moveTo(l1, b); p.lineTo(r1, b); p.lineTo(r0 + (r1 - r0) * (k / (a - b)), a - k); p.quadraticCurveTo(r0, a, r0 - k, a); p.lineTo(l0 + k, a); p.quadraticCurveTo(l0, a, l0 + (l1 - l0) * (k / (a - b)), a - k); p.closePath(); return p; };
function face(c, x, y, g) { // the glass has our logo's face: it looks up at the tap, is afraid close to its rim, and winks when it was exact
  const lost = g.at === 'lost', good = g.at === 'good', near = clamp((g.level - g.line + 0.22) / 0.3, 0, 1) * (g.at === 'pour' || g.at === 'rest' ? 1 : 0), blink = !lost && !good && g.clock % 3.3 < 0.12, big = 27 + near * 10; c.save(); c.translate(x, y); c.lineCap = 'round'; c.lineJoin = 'round'; c.strokeStyle = INK; c.fillStyle = INK; c.lineWidth = 15;
  const eye = (s) => {
    if (lost && g.why === 'over') { c.beginPath(); c.moveTo(s * 58 - 20, -20); c.lineTo(s * 58 + 20, 18); c.moveTo(s * 58 + 20, -20); c.lineTo(s * 58 - 20, 18); c.stroke(); return; }
    if (blink || (good && (s > 0 || !g.best))) { c.beginPath(); c.moveTo(s * 58 - 26, 8); c.quadraticCurveTo(s * 58, good ? -30 : 20, s * 58 + 26, 8); c.stroke(); return; }
    c.beginPath(); c.arc(s * 58, 0, big, 0, 7); c.fill(); c.save(); c.fillStyle = '#fff'; c.beginPath(); c.arc(s * 58 + 5, (lost ? 6 : -11) - near * 3, big * 0.36, 0, 7); c.fill(); c.restore();
  }; eye(-1); eye(1);
  c.beginPath(); if (good) { c.moveTo(-34, 50); c.quadraticCurveTo(0, 104, 34, 50); c.closePath(); c.fillStyle = '#ff6a13'; c.fill(); c.lineWidth = 11; c.stroke(); } else if (lost) { c.moveTo(-26, 72); c.quadraticCurveTo(0, 44, 26, 72); c.stroke(); } else if (near > 0.15) { c.ellipse(0, 62, 11 + near * 7, 9 + near * 15, 0, 0, 7); c.fill(); } else { c.moveTo(-20, 54); c.quadraticCurveTo(0, 72, 20, 54); c.stroke(); } c.restore();
}
function glass(c, g, x) {
  const q = g.glass, base = BOARD, top = base - q.h, cy = 24, w = (y) => q.foot / 2 + ((q.top - q.foot) / 2) * y, y = base - 16 - (q.h - 16) * g.level, moves = g.lands ? 1 : Math.exp(-g.t * 3), wave = (px) => Math.sin(px * 0.035 + g.clock * 13) * 7 * moves; c.save(); c.translate(x - X, 0); c.lineJoin = 'round';
  const whole = cup(X, base, q, 1, 0); c.fillStyle = 'rgba(255,255,255,.34)'; c.fill(whole); c.beginPath(); c.ellipse(X, top, w(1), cy, 0, 0, 7); c.fillStyle = 'rgba(255,255,255,.4)'; c.fill();
  if (g.level > 0.004) { c.save(); c.clip(cup(X, base - 12, { ...q, h: q.h - 6 }, 1.08, 13)); c.beginPath(); c.moveTo(X - 260, base); for (let i = -260; i <= 260; i += 20) c.lineTo(X + i, y + wave(i)); c.lineTo(X + 260, base); c.closePath(); c.fillStyle = WATER; c.fill(); c.lineWidth = 15; c.strokeStyle = FOAM; c.beginPath(); for (let i = -260; i <= 260; i += 20) c.lineTo(X + i, y + 6 + wave(i)); c.stroke();
    for (let i = 0; i < 7; i++) { const life = (g.clock * (0.7 + i * 0.13) + i * 0.37) % 1, by = base - 26 - life * (base - 40 - y); if (by > y + 26 && moves > 0.05) { c.beginPath(); c.arc(X + Math.sin(i * 2.4) * w(0) * 0.62 + Math.sin(g.clock * 5 + i) * 6, by, 5 + (i % 3) * 3, 0, 7); c.fillStyle = 'rgba(255,255,255,.75)'; c.fill(); } } c.restore(); }
  face(c, X, base - q.h * 0.42, g);
  // the line, with the room around it
  const ly = base - 16 - (q.h - 16) * g.line, room = (q.h - 16) * g.half, right = g.at === 'good'; c.save(); c.clip(whole); c.fillStyle = right ? 'rgba(74,222,128,.6)' : 'rgba(255,106,19,.42)'; c.fillRect(X - 260, ly - room, 520, room * 2); c.restore();
  const wl = w(g.line); c.lineCap = 'round'; for (const s of [-1, 1]) { c.save(); c.translate(X + s * (wl + 30), ly); c.scale(s, 1); const m = path(c, 'M0 0L46 -30V30Z'); c.lineJoin = 'round'; fill(c, m, right ? '#4ade80' : '#ff6a13', 11); c.restore(); }
  c.lineWidth = OUT + 9; c.strokeStyle = INK; c.stroke(whole); c.lineWidth = 9; c.strokeStyle = '#fff'; c.stroke(whole); c.beginPath(); c.ellipse(X, top, w(1), cy, 0, 0, 7); c.lineWidth = OUT + 7; c.strokeStyle = INK; c.stroke(); c.lineWidth = 8; c.strokeStyle = '#fff'; c.stroke();
  c.lineWidth = 15; c.strokeStyle = 'rgba(255,255,255,.85)'; c.beginPath(); c.moveTo(X - w(0.84) + 38, top + 84); c.lineTo(X - w(0.36) + 38, base - q.h * 0.36); c.stroke();
  // too much: it runs over the rim and down the sides
  if (g.at === 'lost' && g.why === 'over') {
    const k = ease(g.t / 0.45), h = q.h * k, t = g.clock * 9;
    for (const s of [-1, 1]) { const x = (d) => X + s * (w(1 - d) + 2), n = 8; c.beginPath(); c.moveTo(X + s * (w(1) - 86), top - 8); c.quadraticCurveTo(X + s * (w(1) - 14), top - 40, x(0) + s * 34, top + 26); for (let i = 1; i <= n; i++) { const d = (i / n) * k; c.lineTo(x(d) + s * (30 + Math.sin(d * 13 - t + s) * 8), top + q.h * d); } c.quadraticCurveTo(x(k) + s * 26, top + h + 44, x(k) - s * 4, top + h + 40); c.quadraticCurveTo(x(k) - s * 40, top + h + 34, x(k) - s * 34, top + h - 4); for (let i = n - 1; i >= 1; i--) { const d = (i / n) * k; c.lineTo(x(d) - s * (26 + Math.sin(d * 15 - t) * 9), top + q.h * d); } c.lineTo(X + s * (w(1) - 86), top + 14); c.closePath(); c.fillStyle = WATER; c.fill(); c.lineWidth = OUT; c.strokeStyle = INK; c.stroke();
      c.lineWidth = 9; c.lineCap = 'round'; c.strokeStyle = '#d6f4ff'; c.setLineDash([46, 34]); c.lineDashOffset = -g.clock * 700; c.beginPath(); c.moveTo(x(0.04) + s * 12, top + 40); c.lineTo(x(k * 0.92) + s * 10, top + h * 0.92); c.stroke(); c.setLineDash([]); }
  }
  c.restore();
}
function drops(c, g, y) { if (!g.lands || g.at === 'lost') return; for (let i = 0; i < 6; i++) { const t = (g.clock * 2.6 + i / 6) % 1, s = i % 2 ? 1 : -1, x = X + s * (22 + t * (48 + (i % 3) * 22)), py = y - Math.sin(t * Math.PI) * (58 + (i % 3) * 20); c.beginPath(); c.arc(x, py, 11 - t * 4, 0, 7); c.fillStyle = WATER; c.fill(); c.lineWidth = 7; c.strokeStyle = INK; c.stroke(); } }
function board(c, H) { // a cloth of Sadu weave on the table
  c.fillStyle = '#ffb27a'; c.fillRect(0, BOARD - 34, 1080, 62); c.fillStyle = INK; c.fillRect(0, BOARD - 40, 1080, 10); c.fillRect(0, BOARD + 26, 1080, H); const row = (y, h, col) => { c.fillStyle = col; c.fillRect(0, y, 1080, h); }; const y = BOARD + 26; row(y + 10, 16, '#ff6a13'); row(y + 34, 10, '#fff');
  const tri = (y0, h, w, a, b) => { for (let x = -w / 2; x < 1080 + w; x += w) { c.fillStyle = a; c.beginPath(); c.moveTo(x, y0 + h); c.lineTo(x + w / 2, y0); c.lineTo(x + w, y0 + h); c.fill(); c.fillStyle = b; c.beginPath(); c.moveTo(x + w / 2, y0 + h * 0.42); c.lineTo(x + w * 0.72, y0 + h); c.lineTo(x + w * 0.28, y0 + h); c.fill(); } };
  tri(y + 56, 66, 90, '#ff6a13', INK); row(y + 134, 10, '#fff'); row(y + 152, 22, '#d9c2f7'); row(y + 182, 10, '#fff'); for (let x = 0; x < 1130; x += 90) { c.fillStyle = '#ff6a13'; c.beginPath(); c.moveTo(x, y + 212); c.lineTo(x + 36, y + 248); c.lineTo(x, y + 284); c.lineTo(x - 36, y + 248); c.fill(); c.fillStyle = '#fff'; c.beginPath(); c.moveTo(x, y + 232); c.lineTo(x + 16, y + 248); c.lineTo(x, y + 264); c.lineTo(x - 16, y + 248); c.fill(); }
  row(y + 304, 10, '#fff'); row(y + 322, 22, '#d9c2f7'); row(y + 352, 10, '#fff'); tri(y + 376, 66, 90, '#ff6a13', INK); row(y + 454, 10, '#fff'); row(y + 472, 16, '#ff6a13');
}
function finger(c, t) { const k = (Math.sin(t * 3.4) + 1) / 2; c.save(); c.translate(800, 1010 - k * 16); c.rotate(-0.35); c.scale(1.05 - k * 0.07, 1.05 - k * 0.07); c.lineWidth = 9; c.strokeStyle = 'rgba(255,255,255,' + (0.9 - k * 0.8) + ')'; c.beginPath(); c.arc(0, -86, 34 + k * 44, 0, 7); c.stroke(); fill(c, path(c, 'M-24 -84C-24 -116 24 -116 24 -84V-4C30 -20 64 -16 66 6C76 -4 104 2 104 24C116 18 138 26 138 50V100C138 158 104 190 56 190C8 190 -14 170 -40 128L-84 62C-98 36 -64 14 -44 36L-24 58Z'), '#fff', 12); c.restore(); }

function pool(c, g) { // and stands on the cloth
  const m = ease((g.t - 0.3) / 0.8); if (g.at !== 'lost' || g.why !== 'over' || m <= 0) return; const a = 120 + 270 * m, y = BOARD + 8; c.beginPath(); for (let i = 0; i <= 40; i++) { const t = (i / 40) * Math.PI * 2, k = 1 + 0.07 * Math.sin(t * 5 + 1); c.lineTo(X + Math.cos(t) * a * k, y + Math.sin(t) * (18 + 26 * m) * k); } c.closePath(); c.fillStyle = WATER; c.fill(); c.lineWidth = OUT; c.strokeStyle = INK; c.stroke(); c.lineWidth = 9; c.lineCap = 'round'; c.strokeStyle = '#d6f4ff'; c.beginPath(); c.moveTo(X - a * 0.72, y + 6); c.quadraticCurveTo(X - a * 0.6, y - 12 - 6 * m, X - a * 0.4, y - 12 - 6 * m); c.stroke();
}
/** h: how tall the board is; hint: the finger that shows what to do */
export function draw(c, g, h, { font = 'TypeFun, Letters', hint = false } = {}) {
  c.lineCap = 'butt'; c.lineJoin = 'round'; const q = g.glass, y = BOARD - 16 - (q.h - 16) * g.level, slide = g.at === 'idle' && g.round ? (1 - ease(g.t / 0.4)) * -760 : g.at === 'good' && g.t > 0.82 ? ((g.t - 0.82) / 0.33) ** 2 * 760 : 0; // the next glass comes from the left, the full one goes to the right
  board(c, h); pool(c, g); glass(c, g, X + slide); if (g.at !== 'good') stream(c, g, g.level > 0.01 ? y : BOARD - 18); drops(c, g, y); tap(c, g.open, g.clock); if (hint && g.at === 'idle' && !g.round) finger(c, g.clock);
  const pop = g.at === 'good' ? 1 + 0.35 * Math.max(0, 1 - g.t * 5) : 1; word(c, String(g.score), 540, 190, 170, '#fff', `Latin, ${font}`, pop);
  if (g.at === 'good') word(c, g.best ? 'مثالي!' : 'رائع!', 540, 770, g.best ? 170 : 150, g.best ? '#4ade80' : '#fff', font, ease(g.t * 5)); if (g.at === 'lost') word(c, { over: 'فاض!', short: 'ناقص!', much: 'زاد عن الحد!' }[g.why], 540, 770, 180, '#ff6a13', font, ease(g.t * 4));
}
