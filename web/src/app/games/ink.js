// What the games on the camera share: chance that can be repeated, and the pen they are all drawn with. A board is 1080 wide; the camera's picture shows wherever nothing is drawn.
export const INK = '#2a0f3a', ORANGE = '#ff6a13', PEACH = '#ff8a42', LILAC = '#d9c2f7', BLUE = '#35b6f2', GREEN = '#4ade80', GOLD = '#ffc233', RED = '#ff3b4e', OUT = 11, TAU = Math.PI * 2;
export const rnd = (seed) => { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
export const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), ease = (x) => 1 - (1 - clamp(x, 0, 1)) ** 3, mix = (a, b, k) => a + (b - a) * k;
const paint = (c, col, line) => { if (col) { c.fillStyle = col; c.fill(); } if (line) { c.lineWidth = line; c.strokeStyle = INK; c.stroke(); } };
export const box = (c, x, y, w, h, r, col, line = OUT) => { c.beginPath(); c.roundRect(x, y, w, h, r); paint(c, col, line); }, disc = (c, x, y, r, col, line = OUT, ry = r) => { c.beginPath(); c.ellipse(x, y, r, ry, 0, 0, TAU); paint(c, col, line); }, draw = (c, d, col, line = OUT) => { const p = typeof d === 'string' ? new Path2D(d) : d; if (col) { c.fillStyle = col; c.fill(p); } if (line) { c.lineWidth = line; c.strokeStyle = INK; c.stroke(p); } };
export const word = (c, s, x, y, size, col, font, k = 1, most = 980) => { c.save(); c.translate(x, y); c.font = `700 ${size}px ${font}`; const w = c.measureText(s).width; k *= Math.min(1, most / w); c.scale(k, k); c.direction = 'rtl'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round'; c.lineWidth = size * 0.2; c.strokeStyle = INK; c.strokeText(s, 0, 0); c.fillStyle = col; c.fillText(s, 0, 0); c.restore(); };
export const tally = (c, n, font, pop = 0) => word(c, String(n), 540, 190, 170, '#fff', `Latin, ${font}`, 1 + 0.35 * clamp(pop, 0, 1)); // the number at the top
export const timer = (c, k, y = 300) => { box(c, 330, y, 420, 34, 17, '#fff'); const w = 398 * clamp(k, 0, 1); if (w > 6) { c.beginPath(); c.roundRect(341, y + 11, w, 12, 6); c.fillStyle = k < 0.25 ? RED : ORANGE; c.fill(); } }; // how much time is left, from 1 to 0
export const finger = (c, x, y, t) => { const k = (Math.sin(t * 3.4) + 1) / 2; c.save(); c.translate(x, y - k * 16); c.rotate(-0.35); c.scale(1.05 - k * 0.07, 1.05 - k * 0.07); c.lineWidth = 9; c.strokeStyle = `rgba(255,255,255,${0.9 - k * 0.8})`; c.beginPath(); c.arc(0, -86, 34 + k * 44, 0, TAU); c.stroke(); c.lineJoin = 'round'; draw(c, 'M-24 -84C-24 -116 24 -116 24 -84V-4C30 -20 64 -16 66 6C76 -4 104 2 104 24C116 18 138 26 138 50V100C138 158 104 190 56 190C8 190 -14 170 -40 128L-84 62C-98 36 -64 14 -44 36L-24 58Z', '#fff', 12); c.restore(); };
/** the face of our logo. mood: '', glad, sad, out, shut */
export const smile = (c, x, y, s, mood = '', look = 0) => {
  c.save(); c.translate(x, y); c.scale(s, s); c.lineCap = c.lineJoin = 'round'; c.strokeStyle = c.fillStyle = INK; c.lineWidth = 15;
  for (const e of [-1, 1]) { const m = e * 58; c.beginPath(); if (mood === 'out') { c.moveTo(m - 20, -20); c.lineTo(m + 20, 18); c.moveTo(m + 20, -20); c.lineTo(m - 20, 18); c.stroke(); } else if (mood === 'glad' || mood === 'shut') { c.moveTo(m - 26, 8); c.quadraticCurveTo(m, mood === 'glad' ? -30 : 22, m + 26, 8); c.stroke(); } else { c.arc(m, 0, 27, 0, TAU); c.fill(); c.save(); c.fillStyle = '#fff'; c.beginPath(); c.arc(m + 5 + look * 9, -10, 10, 0, TAU); c.fill(); c.restore(); } }
  c.beginPath(); if (mood === 'glad') { c.moveTo(-34, 50); c.quadraticCurveTo(0, 104, 34, 50); c.closePath(); c.fillStyle = ORANGE; c.fill(); c.lineWidth = 11; c.stroke(); } else if (mood === 'sad' || mood === 'out') { c.moveTo(-26, 74); c.quadraticCurveTo(0, 46, 26, 74); c.stroke(); } else { c.moveTo(-20, 54); c.quadraticCurveTo(0, 74, 20, 54); c.stroke(); } c.restore();
};
// ---- bits that fly off when something bursts. They live in g.bits
export const burst = (g, r, x, y, n, cols, push = 620) => { for (let i = 0; i < n; i++) { const a = r() * TAU, v = push * (0.35 + r() * 0.75); g.bits.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 160, t: 0, life: 0.45 + r() * 0.35, r: 9 + r() * 13, col: cols[Math.floor(r() * cols.length)] }); } };
export const fly = (g, dt) => { for (const b of g.bits) { b.t += dt; b.vy += 1700 * dt; b.x += b.vx * dt; b.y += b.vy * dt; } g.bits = g.bits.filter((b) => b.t < b.life); };
export const bits = (c, g) => { for (const b of g.bits) disc(c, b.x, b.y, b.r * (1 - b.t / b.life), b.col, 6); };
// ---- words that rise where something has happened. They live in g.says
export const say = (g, s, x, y, col = '#fff', size = 110) => { g.says.push({ s, x, y, col, size, t: 0 }); }, saying = (g, dt) => { for (const s of g.says) { s.t += dt; s.y -= 190 * dt; } g.says = g.says.filter((s) => s.t < 0.75); }, said = (c, g, font) => { for (const s of g.says) word(c, s.s, s.x, s.y, s.size, s.col, `Latin, ${font}`, ease(s.t * 8)); };
/** a football of the radius r. a: how far it has turned */
export const ball = (c, x, y, r, a = 0) => {
  c.save(); c.translate(x, y); c.rotate(a); c.lineJoin = 'round'; c.beginPath(); c.arc(0, 0, r, 0, TAU); c.fillStyle = '#fff'; c.fill(); c.save(); c.clip(); c.fillStyle = c.strokeStyle = INK; c.lineWidth = r * 0.075;
  const five = (d, q, w) => { c.beginPath(); for (let i = 0; i < 5; i++) { const b = w + (i * TAU) / 5; c.lineTo(Math.cos(d[0]) * d[1] + Math.cos(b) * q, Math.sin(d[0]) * d[1] + Math.sin(b) * q); } c.closePath(); c.fill(); }; five([0, 0], r * 0.36, -Math.PI / 2);
  for (let i = 0; i < 5; i++) { const b = -Math.PI / 2 + (i * TAU) / 5; c.beginPath(); c.moveTo(Math.cos(b) * r * 0.34, Math.sin(b) * r * 0.34); c.lineTo(Math.cos(b) * r * 0.72, Math.sin(b) * r * 0.72); c.stroke(); five([b, r * 1.02], r * 0.38, b + Math.PI); } c.restore();
  c.lineWidth = Math.max(4, Math.min(OUT, r * 0.13)); c.strokeStyle = INK; c.beginPath(); c.arc(0, 0, r, 0, TAU); c.stroke(); c.restore();
};
/** how many tries are left, as a row under the number */
export const tries = (c, left, of, one, y = 318) => { for (let i = 0; i < of; i++) { c.save(); c.translate(540 + ((of - 1) / 2 - i) * 74, y); c.globalAlpha = i < left ? 1 : 0.32; one(c); c.restore(); } };
/** an arm or a leg: a thick line with an edge */
export const limb = (c, d, w, col) => { const p = new Path2D(d); c.lineCap = c.lineJoin = 'round'; c.lineWidth = w + OUT * 2; c.strokeStyle = INK; c.stroke(p); c.lineWidth = w; c.strokeStyle = col; c.stroke(p); };
