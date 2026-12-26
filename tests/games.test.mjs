// The games on the camera, played without a screen: a hand that is good at them gets far, one that is not is out
import test from 'node:test'; import assert from 'node:assert/strict';
import * as tower from '../web/src/app/games/tower.js'; import * as pop from '../web/src/app/games/pop.js'; import * as light from '../web/src/app/games/light.js'; import * as memo from '../web/src/app/games/memo.js'; import * as blink from '../web/src/app/games/blink.js'; import * as date from '../web/src/app/games/date.js';
const eq = assert.equal, ok = assert.ok, D = 1 / 120, run = (g, s, face, each) => { for (let t = 0; t < s && g.at !== 'lost'; t += D) { each?.(g); g.step(D, false, typeof face === 'function' ? face(g) : face); g.news.length = 0; } return g; }, begin = (g, face) => { run(g, 0.2, face); g.tap(5, 5); return g; };
const F = (o) => ({ nose: [540, 905], mouth: [540, 1050], open: 0.05, eyes: 0.28, left: [420, 770], right: [660, 770], w: 520, roll: 0, ...o });
test('the tower: exact storeys keep it wide, others make it narrow, and beside it there is nothing', () => {
  const g = tower.game(3); run(g, 0.3); const put = (off) => { let n = 0; while (Math.abs(g.now.x - g.tower.at(-1).x - off) > 9 && n++ < 4000) g.step(D); g.tap(); }; for (let i = 0; i < 40; i++) put(0); eq(g.score, 40); eq(g.tower.at(-1).w, 470); put(60); ok(g.tower.at(-1).w < 420); g.now.x = g.tower.at(-1).x + 900; g.tap(); eq(g.at, 'lost'); eq(g.score, 41);
});
test('balloons: every one that is touched counts, a bomb takes three away, and the time runs out', () => {
  const g = begin(pop.game(4)); run(g, 40, null, (q) => { const b = q.all.find((x) => x.kind !== 'bomb' && x.y < 1300); if (b) q.tap(b.x, b.y); }); eq(g.at, 'lost'); ok(g.score > 30, String(g.score)); const h = begin(pop.game(4)); run(h, 40); eq(h.score, 0); const k = begin(pop.game(6)); k.score = 5; run(k, 24, null, (q) => { const b = q.all.find((x) => x.kind === 'bomb' && !x.gone); if (b && q.score === 5) q.tap(b.x, b.y); }); eq(k.score, 2);
  const n = begin(pop.nose.game(4), F()); run(n, 40, (q) => { const b = q.all.filter((x) => x.kind !== 'bomb').sort((a, z) => a.y - z.y)[0]; return F({ nose: b ? [b.x, b.y] : [540, 900] }); }); eq(n.at, 'lost'); ok(n.score > 20, 'with the nose ' + n.score);
});
test('the light: quick is worth more, too early is over', () => {
  const play = (late) => { const g = begin(light.game(7)); run(g, 60, null, (q) => { if (q.on === 'green' && q.t >= late) q.tap(); }); return g; }; const a = play(0.18), b = play(0.4); eq(a.round, light.ROUNDS); ok(a.score > b.score && b.score > 0, `${a.score} ${b.score}`); const g = begin(light.game(7)); run(g, 0.6); g.tap(); eq(g.at, 'lost'); eq(g.why, 'early'); eq(g.score, 0); eq(play(9).score, 0);
});
test('the faces light up one more each time; a wrong one is the end', () => {
  const g = begin(memo.game(2)); run(g, 90, null, (q) => { if (q.phase === 'turn' && q.t > 0.2 && q.score < 12) { const n = q.list[q.step_], [x, y] = memo.PADS[n]; q.tap(x + 60, y + 60); } }); eq(g.score, 12); eq(g.list.length, 13); const [x, y] = memo.PADS[(g.list[g.step_] + 1) % 4]; g.tap(x + 60, y + 60); eq(g.at, 'lost');
});
test('eyes that stay open count the seconds; shut ones, or nobody there, end it', () => {
  const g = begin(blink.game(5), F()); run(g, 3.2, F()); eq(g.phase, 'stare'); run(g, 20, F({ eyes: 0.25 })); ok(g.score >= 19 && g.at === 'play', String(g.score)); run(g, 0.3, F({ eyes: 0.09 })); eq(g.at, 'lost'); eq(g.why, 'shut'); const h = begin(blink.game(5), F({ eyes: 0.17 })); run(h, 6, F({ eyes: 0.17 })); eq(h.at, 'play', 'narrow eyes are measured as they are'); run(h, 3, null); eq(h.why, 'away'); const n = blink.game(5); run(n, 1, null); n.tap(); eq(n.at, 'idle', 'nothing begins without a face');
});
test('dates fall into an open mouth, and bounce off a closed one', () => {
  const to = (open) => (q) => { const d = q.all.filter((x) => x.kind !== 'hot' && !x.off && x.y < 1050).sort((a, z) => z.y - a.y)[0]; return F({ open, mouth: [d ? d.x : 540, 1050] }); }, g = begin(date.game(9), F()); run(g, 40, to(0.4)); eq(g.at, 'lost'); ok(g.score > 20, String(g.score)); const h = begin(date.game(9), F()); run(h, 40, to(0.04)); eq(h.score, 0);
});
