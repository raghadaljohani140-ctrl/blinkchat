// How long what is said in a chat stays: a day after it was read, unless the two choose otherwise. What our team has written stays, and so does all that was said in chats from before.
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import { DatabaseSync } from 'node:sqlite'; import { startServer, Client, join, befriend } from './helper.mjs';
const S = await startServer(), code = (await S.run(['setup-code'])).match(/\d{6}/)?.[0], owner = new Client(S.base); await owner.ok(owner.post('/api/setup', { code, name: 'أحمد', username: 'ahmed', contact: '0500000001', pass: 'owner-pass-123', demo: false })); test.after(() => S.stop());
const a = await join(S.base, 'sara', { name: 'سارة' }), b = await join(S.base, 'nora', { name: 'نورة' }), db = new DatabaseSync(`${S.dir}/${fs.readdirSync(S.dir).find((f) => /\.(db|sqlite)$/.test(f))}`), conv = await befriend(a, b), DAY = 864e5;
const says = async (w, t) => (await w.ok(w.post(`/api/chats/${conv}/messages`, { body: t }))).msg.id, read = async (w, id) => w.ok(w.post(`/api/chats/${conv}/read`, { id })), ends = (id) => db.prepare('SELECT expires_at e FROM messages WHERE id=?').get(id)?.e, ttl = async (c, id) => (await c.ok(c.get('/api/chats'))).list.find((x) => x.id === id).ttl;
test('a new chat: a day after it was read', async () => {
  assert.equal(await ttl(a, conv), 'day'); assert.equal(await ttl(b, conv), 'day'); const m = await says(a, 'مرحبا'); assert.equal(ends(m), null); await read(b, m); const e = ends(m); assert.ok(e > Date.now() + DAY - 9e3 && e <= Date.now() + DAY + 9e3, String(e));
  const g = (await a.ok(a.post('/api/chats', { name: 'رحلة', users: [b.id] }))).id; assert.equal(await ttl(b, g), 'day');
});
test('the chat with our team stays', async () => { const l = (await a.ok(a.get('/api/chats'))).list.filter((x) => x.user?.host); assert.equal(l.length, 1); assert.equal(l[0].ttl, 'off'); });
test('whoever wants it to stay says so, and then what is still there stays too', async () => {
  const m = await says(b, 'هذا يبقى'); await read(a, m); assert.ok(ends(m)); await a.ok(a.patch(`/api/chats/${conv}`, { ttl: 'off' })); assert.equal(ends(m), null); assert.equal(await ttl(b, conv), 'off'); const n = await says(a, 'وهذا'); await read(b, n); assert.equal(ends(n), null);
});
test('a chat from before keeps its way', async () => { const c = await join(S.base, 'huda', { name: 'هدى' }), old = await befriend(a, c); db.prepare("UPDATE convs SET ttl='off' WHERE id=?").run(old); await a.ok(a.post('/api/chats', { user: c.id })); assert.equal(await ttl(c, old), 'off'); });
