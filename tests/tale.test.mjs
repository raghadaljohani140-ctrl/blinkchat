import { test } from 'node:test'; import assert from 'node:assert/strict';
import { add, begin, change, drop, keyOf, line, move, seen, settle, sorted, span, timed } from '../web/src/app/tale.js';
const pic = (id, at) => ({ id, at, media: { id: 'm' + id, kind: 'image' } }), film = (id, at, secs) => ({ id, at, media: { id: 'm' + id, kind: 'video', secs } });
const S = [film(4, 400, 73.4), pic(2, 200), pic(1, 100), film(3, 300, 8.2), pic(5, 500)], order = (p) => p.clips.map((c) => c.k).join();

test('the vlog: everything, from the oldest to the newest, and never by chance', () => {
  for (let i = 0; i < 20; i++) assert.equal(order(begin([...S].sort(() => Math.random() - 0.5))), 's1,s2,s3,s4,s5');
  const many = Array.from({ length: 300 }, (_, i) => (i % 3 ? pic(i + 1, i * 10) : film(i + 1, i * 10, 40))); assert.equal(begin(many).clips.length, 300, 'none is left out, however many they are');
});
test('a video is there from its first moment to its last', () => {
  const p = change(begin(S), 's4', { d: 2 }), { scenes, secs } = line(p, S); assert.equal(scenes[3].d, 73.4); assert.equal(scenes[2].d, 8.2); assert.equal(secs, 4 + 4 + 8.2 + 73.4 + 4); let t = 0; for (const x of scenes) { assert.equal(x.t, t); t += x.d; }
  assert.equal(line(p, S, new Map([['s4', 74.1]])).scenes[3].d, 74.1, 'the file itself knows best how long it is');
});
test('an order of one’s own', () => {
  let p = move(begin(S), 4, 0); assert.equal(order(p), 's5,s1,s2,s3,s4'); assert.equal(order(settle(p, S)), 's5,s1,s2,s3,s4'); assert.equal(order(sorted(p, S)), 's1,s2,s3,s4,s5'); assert.equal(move(p, 0, 9), p);
  p = change(begin(S), 's2', { d: 9 }); p = drop(p, 's2'); assert.equal(order(p), 's1,s3,s4,s5'); assert.equal(order(settle(p, S)), 's1,s3,s4,s5', 'what was taken out stays out'); p = add(p, [S[1]], S); assert.equal(order(p), 's1,s2,s3,s4,s5'); assert.equal(p.clips[1].d, 9, 'and comes back as it was');
  const more = [...S, pic(6, 250), { ...pic('a', 50), own: true }]; assert.equal(order(settle(begin(S), more)), 'xa,s1,s2,s6,s3,s4,s5'); assert.equal(keyOf(more[6]), 'xa'); assert.equal(order(settle(begin(S), S.slice(1))), 's1,s2,s3,s5');
});
test('a word has its time, and its clip does not care', () => {
  const p = begin(S, { name: 'طلعة' }), i = { id: 'a', from: 3, to: 7 }, d = 10; assert.deepEqual(span(p.clips[0].items[0], 4), [0, 3]);
  assert.equal(seen(i, 2.9, d), 0); assert.ok(seen(i, 3.1, d) > 0 && seen(i, 3.1, d) < 1); assert.equal(seen(i, 5, d), 1); assert.equal(seen(i, 7.05, d), 0); assert.equal(seen({}, 0, d), 1); assert.equal(seen({}, d, d), 1);
  const q = change(p, 's1', { d, items: [i, { id: 'b', from: 0, to: 2 }] }); assert.equal(line(q, S).scenes[0].d, d); assert.equal(line(q, S).secs, line(change(q, 's1', { items: [] }), S).secs);
  assert.deepEqual(timed(i, d, 'from', 6.99), { from: 6.7, to: 7 }); assert.deepEqual(timed(i, d, 'to', 1), { from: 3, to: 3.3 }); assert.deepEqual(timed(i, d, 'to', 10), { from: 3, to: undefined }); assert.deepEqual(span({ from: 8 }, 5), [4.7, 5], 'a picture that was made shorter');
});
