// A touch on what somebody answered goes to it: the server hands out everything down to that message, and a little of what was before it.
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import { DatabaseSync } from 'node:sqlite'; import { startServer, join, befriend } from './helper.mjs';
const S = await startServer(), a = await join(S.base, 'sara', { name: 'سارة' }), b = await join(S.base, 'nora', { name: 'نورة' }), x = await join(S.base, 'huda', { name: 'هدى' }); await befriend(a, b); await befriend(a, x); test.after(() => S.stop());
const id = (await a.get('/api/chats')).list.find((c) => c.user.username === 'nora').id, other = (await a.get('/api/chats')).list.find((c) => c.user.username === 'huda').id;
const db = new DatabaseSync(`${S.dir}/${fs.readdirSync(S.dir).find((f) => /\.(db|sqlite)$/.test(f))}`), [me, you] = ['sara', 'nora'].map((n) => db.prepare('SELECT id FROM users WHERE username=?').get(n).id), put = db.prepare("INSERT INTO messages(conv,sender,kind,body,meta,created_at) VALUES(?,?,'text',?,'{}',?)"), ids = []; for (let i = 1; i <= 800; i++) ids.push(Number(put.run(id, i % 2 ? me : you, 'م ' + i, Date.now() - 9e6 + i).lastInsertRowid));
test('down to the message that was answered, with some before it', async () => {
  const l = await a.ok(a.get(`/api/chats/${id}`)); assert.equal(l.list.length, 50); assert.equal(l.more, true); const first = l.list[0].id;
  const r = await a.ok(a.get(`/api/chats/${id}?before=${first}&to=${ids[600]}`)); assert.equal(r.list.at(-1).id, ids[749]); assert.equal(r.list[0].id, ids[585]); assert.equal(r.more, true); assert.ok(r.list.some((m) => m.id === ids[600]));
});
test('far away it comes in two goes, and the first of all has nothing before it', async () => {
  const r = await a.ok(a.get(`/api/chats/${id}?before=${ids[750]}&to=${ids[0]}`)); assert.equal(r.list.length, 600); assert.equal(r.more, true); assert.ok(!r.list.some((m) => m.id === ids[0]));
  const q = await a.ok(a.get(`/api/chats/${id}?before=${r.list[0].id}&to=${ids[0]}`)); assert.ok(q.list.some((m) => m.id === ids[0])); const rest = q.more ? await a.ok(a.get(`/api/chats/${id}?before=${q.list[0].id}`)) : { list: [], more: false }; assert.equal(rest.more, false); assert.ok(!rest.list.some((m) => m.kind === 'text'));
});
test('nothing of another chat, nothing that is gone, and strangers get nothing', async () => {
  const w = Number(put.run(other, me, 'في محادثة ثانية', Date.now()).lastInsertRowid); const r = await a.ok(a.get(`/api/chats/${id}?to=${w}`)); assert.ok(!r.list.some((m) => m.id === w || m.body === 'في محادثة ثانية'));
  db.prepare('UPDATE messages SET expires_at=1 WHERE id=?').run(ids[700]); const g = await a.ok(a.get(`/api/chats/${id}?to=${ids[700]}`)); assert.ok(!g.list.some((m) => m.id === ids[700])); assert.ok((await x.get(`/api/chats/${id}?to=${ids[5]}`)).status >= 400);
});
