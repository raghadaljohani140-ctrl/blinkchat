// The direction of a gathering's film: beats that are found, and a film that holds together whatever was taken and by however many.
import { test } from 'node:test'; import assert from 'node:assert/strict';
const { beatsOf } = await import('../web/src/app/beat.js'), { clockwork, direct, middle } = await import('../web/src/app/director.js');
const seeded = (s) => () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
const tune = (bpm, secs = 40, R = 44100) => { const d = new Float32Array(secs * R), r = seeded(5), step = 60 / bpm; for (let k = 0; k * step < secs; k++) { const a = Math.round(k * step * R), loud = k % 4 ? 0.45 : 0.9; for (let i = 0; i < 5000 && a + i < d.length; i++) d[a + i] += loud * Math.exp(-i / 900) * (Math.sin(i * 0.02) + 0.3 * (r() * 2 - 1)); } return beatsOf(d, R); };

test('the beats of a piece of music are found, and the first of each four', () => {
  for (const bpm of [84, 100, 120, 142]) { const b = tune(bpm); assert.ok([0.5, 1, 2].some((k) => Math.abs(b.period * k - 60 / bpm) < 0.012), `${bpm}: ${60 / b.period}`); /* or half as many of them, which is as good to cut on */ assert.ok(b.sure > 0.3); const gaps = b.beats.slice(2, -2).map((x, i, l) => (i ? x - l[i - 1] : b.period)); assert.ok(gaps.every((g) => Math.abs(g - b.period) < 0.06), `${bpm} is not even`); }
  assert.doesNotThrow(() => beatsOf(new Float32Array(44100 * 8), 44100)); // silence
});

const people = (n) => Array.from({ length: n }, (_, i) => ({ id: i + 1, name: 'x' + i }));
function gathering(N, users, films, r) { const S = []; let at = 1.7e12; for (let i = 0; i < N; i++) { at += r() < 0.35 ? r() * 60e3 : r() * 25 * 60e3; const f = r() < films; S.push({ i, film: f, at: Math.round(at), user: 1 + Math.floor(r() * users), score: r() * 2, s: { id: i + 1, media: { kind: f ? 'video' : 'image', secs: f ? 2 + r() * 13 : null } } }); } return S; }
test('whatever was taken, the film holds together', () => {
  const beats = [null, tune(120), tune(84), tune(142)], r = seeded(11), seen = new Set();
  for (let k = 0; k < 900; k++) {
    const N = [1, 2, 3, 4, 5, 6, 8, 12, 15, 25, 60, 170][k % 12], users = 1 + Math.floor(r() * Math.min(12, N)), S = gathering(N, users, [0, 0.25, 1][k % 3], r), calm = k % 10 === 9, G = clockwork(calm ? null : beats[k % 4], (unit) => 12 + middle(N, unit) + (N >= 5 ? 8 : 0)), took = new Map(); for (const s of S) took.set(s.user, (took.get(s.user) || 0) + 1);
    const F = direct(S, G, { calm, people: people(users).map((p) => ({ ...p, n: took.get(p.id) || 0 })) }), l = F.scenes, say = `N ${N} users ${users} k ${k}: ${l.map((s) => s.kind + s.un).join(' ')}`; assert.equal(l[0].kind, 'open', say); assert.equal(l.at(-1).kind, 'logo', say);
    let u = 0; for (const s of l) { assert.equal(s.u, u, say); assert.ok(s.un > 0 && s.d > 0.1 && Number.isFinite(s.t), say); assert.ok(Math.abs(s.t - G.B(u)) < 1e-6, say); u += s.un; seen.add(s.kind); }
    assert.ok(F.secs > 14 && F.secs < 80, `${F.secs} ${say}`); for (const s of l) for (const x of s.kind === 'eyes' ? s.g : s.kind === 'rise' ? s.l.map((y) => y.s) : s.kind === 'fly' ? s.p : s.s ? [s.s] : []) assert.ok(S.includes(x), say);
    for (const s of l) if (s.kind === 'eyes') { assert.ok(s.g.length > 1 && s.g.length < 5, say); assert.equal(new Set(s.g.map((x) => x.user)).size, s.g.length, 'the same person twice: ' + say); }
    const mid = l.filter((s) => ['shot', 'clip', 'eyes'].includes(s.kind)), units = mid.reduce((a, s) => a + s.un, 0); assert.equal(units, middle(N, G.unit), say); const first = (s) => (s.g ? s.g[0] : s.s), ids = mid.map((s) => first(s).i); if (new Set(ids).size === ids.length && mid.every((s) => s.kind !== 'eyes')) assert.ok(mid.every((s, i) => !i || first(mid[i - 1]).at <= s.s.at), 'the hours go back: ' + say);
    if (S.some((s) => s.film)) assert.ok(l.some((s) => s.kind === 'clip'), 'nothing in it moves: ' + say); assert.equal(F.cues, undefined, 'nothing is heard in it but its music and the clips'); assert.ok(F.feels.every((c, i) => c.t >= (F.feels[i - 1]?.t || 0) && c.t <= F.secs), say); assert.ok(F.dips.every((d) => d[2] > 0.8), 'the music never stops: ' + say); assert.equal(l.some((s) => s.kind === 'fly'), N >= 5 && !calm, say); assert.ok(l.find((s) => s.kind === 'names').cast.length > 0, say);
    assert.ok(Math.abs(F.drop - G.B(12 + middle(N, G.unit) + (N >= 5 && !calm ? 8 : 0))) < 1e-6, 'the music is not laid for its strongest moment: ' + say);
  }
  assert.deepEqual([...seen].sort(), ['clip', 'eyes', 'fly', 'logo', 'names', 'open', 'rise', 'shot', 'wall']);
});

test('and so does the mini vlog', async () => {
  const { typed, vlog } = await import('../web/src/app/director.js'), beats = [null, tune(120), tune(84), tune(142)], r = seeded(23), names = ['قهوة', 'استراحة الخميس', 'عيد عائلة الجهني في الاستراحة الكبيرة'];
  for (let k = 0; k < 900; k++) {
    const N = [1, 2, 3, 4, 5, 6, 8, 12, 15, 25, 60, 170][k % 12], users = 1 + Math.floor(r() * Math.min(12, N)), S = gathering(N, users, [0, 0.25, 1][k % 3], r), calm = k % 10 === 9, G = clockwork(calm ? null : beats[k % 4], () => 6), took = new Map(); for (const s of S) took.set(s.user, (took.get(s.user) || 0) + 1);
    const F = vlog(S, G, { name: names[k % 3], calm, people: people(users).map((p) => ({ ...p, n: took.get(p.id) || 0 })) }), l = F.scenes, say = `N ${N} users ${users} k ${k}: ${l.map((s) => s.kind[0] + s.un + (s.tr.k === 'cut' ? '' : s.tr.k)).join(' ')}`; let u = 0;
    for (const s of l) { assert.equal(s.u, u, say); assert.ok(s.un > 0 && s.d > 0.3 && Math.abs(s.t - G.B(u)) < 1e-6, say); u += s.un; } assert.equal(l.at(-1).kind, 'card', say); const shown = l.slice(0, -1).map((s) => s.s); assert.equal(new Set(shown).size, shown.length, 'one of them twice: ' + say); assert.ok(shown.every((s) => S.includes(s)), say); assert.ok(shown.length >= Math.min(N, 3), say);
    assert.ok(F.secs > 3.5 && F.secs < 34, `${F.secs} ${say}`); if (!calm && N >= 14) assert.ok(shown.length >= 12, `only ${shown.length}: ${say}`); if (N <= 8) assert.equal(shown.length, N, 'somebody is missing: ' + say); if (shown.length >= took.size) assert.ok([...took.keys()].every((id) => shown.some((s) => s.user === id)), 'not everybody is in it: ' + say);
    const rest = shown.slice(1); assert.ok(rest.every((s, i) => !i || rest[i - 1].at <= s.at), 'the evening goes back: ' + say); for (const s of l) if (s.kind === 'clip' && s !== l[0] && s !== l.at(-2)) assert.ok(s.d <= s.s.s.media.secs + 0.1, `longer than it is, ${s.d} of ${s.s.s.media.secs}: ${say}`);
    assert.equal(F.cues, undefined, 'nor is there anything else to be heard in this one'); const t = typed(names[k % 3]); assert.ok(l[0].d >= t.end - 0.02, 'the title is cut off: ' + say); assert.ok(calm || l.filter((s) => s.tr.k !== 'cut').length <= 4, say); if (calm) assert.ok(!l.some((s) => s.tr.k === 'mark'), say); assert.ok(F.words[0] < F.words[1] && F.eyes[0] < F.eyes[1], say);
  }
});
