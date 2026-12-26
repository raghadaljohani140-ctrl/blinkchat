// What is sent to «بلينك» stays until it is deleted, days later too, also a clip from the time when it lasted a day; a story is over after its day, and its maker finds it among the memories.
import test, { after, before } from 'node:test'; import assert from 'node:assert/strict'; import path from 'node:path'; import { DatabaseSync } from 'node:sqlite';
import { befriend, join, jpeg, startServer } from './helper.mjs';
const eq = assert.equal, DAY = 864e5, env = { POOL_MS: '0', BLINK_PHOTOS: '1', JOBS_START_MS: '300' }; let S, a, b; const sql = (q, ...p) => { const d = new DatabaseSync(path.join(S.dir, 'blinkchat.db')); d.exec('PRAGMA busy_timeout=5000'); try { return d.prepare(q).all(...p); } finally { d.close(); } }, end = (id) => sql('SELECT expires_at e FROM stories WHERE id=?', id)[0]?.e, nap = (ms) => new Promise((ok) => setTimeout(ok, ms));
const post = async (audience, x = {}) => (await a.ok(a.post('/api/stories', { media: (await a.upload(jpeg())).id, audience, ...x }))).story.id, feed = async (c) => (await c.ok(c.get('/api/explore'))).list.map((s) => s.id);
before(async () => { S = await startServer(env); a = await join(S.base, 'stays01', { birth: '1995-01-01' }); b = await join(S.base, 'stays02', { birth: '1995-01-01' }); await befriend(a, b); await a.ok(a.patch('/api/me', { open: true })); }); after(async () => { await S.stop(); S.wipe(); });

test('a clip in «بلينك» has no end, a story has one', async () => {
  const blink = await post('public'), day = await post('followers'), both = await post('public', { also: 'followers' }); eq(end(blink), null); eq(end(both), null); assert.ok(end(day) > Date.now() + DAY - 6e4);
  sql('UPDATE stories SET created_at=created_at-?, expires_at=expires_at-?', 9 * DAY, 9 * DAY); await S.stop(); S = await startServer(env, S.dir); a.base = b.base = S.base; await nap(1500); // nine days later, with the work that is done by the hour
  assert.deepEqual((await feed(b)).sort(), [blink, both].sort(), 'both are still in the feed'); eq(sql('SELECT 1 FROM stories WHERE id=?', day).length, 0, 'its day is over'); eq((await a.ok(a.get('/api/memories'))).list.length, 1, 'and whoever made it still has it');
});
test('what is left of the time when a clip lasted a day stays too, and only that', async () => {
  const old = await post('public'), day = await post('friends'), was = end(day); sql('UPDATE stories SET expires_at=created_at+? WHERE id=?', DAY, old); sql("DELETE FROM once WHERE key='blink: it stays'"); await S.stop(); S = await startServer(env, S.dir); a.base = b.base = S.base; eq(end(old), null); eq(end(day), was, 'a story keeps its day'); assert.ok((await feed(b)).includes(old));
  sql('UPDATE stories SET expires_at=created_at+? WHERE id=?', DAY, old); await S.stop(); S = await startServer(env, S.dir); a.base = b.base = S.base; assert.ok(end(old), 'done once, not at every start');
});
