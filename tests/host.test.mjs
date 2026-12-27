// The app's own account: it greets whoever signs up, hears what they write, and answers in the same chat.
import test, { after, before } from 'node:test'; import assert from 'node:assert/strict'; import path from 'node:path'; import { DatabaseSync } from 'node:sqlite';
import { Client, join, jpeg, startServer } from './helper.mjs';
const eq = assert.equal; let S, owner, a, b;
const ask = (q, ...p) => { const d = new DatabaseSync(path.join(S.dir, 'blinkchat.db')); try { return d.prepare(q).get(...p); } finally { d.close(); } };
const team = async (x) => (await x.get('/api/chats')).list.find((c) => c.user?.host), talk = async (x) => { const t = await team(x); return (await x.get('/api/chats/' + t.id)); };
before(async () => {
  S = await startServer({ SIGNUPS_PER_HOUR: '99' }); owner = new Client(S.base);
  const code = /(\d{6})/.exec(await S.run(['setup-code']))[1]; owner.id = (await owner.ok(owner.post('/api/setup', { name: 'أحمد', username: 'x', contact: '0500000001', pass: 'owner-pass-12', code }))).user.id;
  a = await join(S.base, 'sara.m', { name: 'سارة محمد' }); b = await join(S.base, 'khaled1', { name: '$& خالد' });
});
after(async () => { for (const x of [owner, a, b]) x?.close(); await S.stop(); S.wipe(); });

test('whoever signs up finds a few words and a first snap waiting', async () => {
  const { list } = await a.get('/api/chats'); eq(list.length, 1); const t = list[0]; eq(t.user.name, 'فريق بلينك'); eq(t.user.verified, true); eq(t.user.host, true); eq(t.friend, false); eq(t.unread, 2); eq(t.snaps, 1); eq((await a.get('/api/me')).user.score, 0); eq(t.last.kind, 'snap');
  const d = await a.get('/api/chats/' + t.id); eq(d.list.length, 2); assert.match(d.list[0].body, /^أهلًا سارة 👋\n/); assert.ok(!d.list[0].body.includes('{')); assert.match((await talk(b)).list[0].body, /^أهلًا \$& 👋\n/); const s = d.list[1]; eq(s.snap.isNew, true);
  const o = await a.ok(a.post(`/api/snaps/${s.id}/open`)); eq(o.snap.media.w, 1080); const pic = await a.raw('GET', `/media/${o.snap.media.id}?k=${encodeURIComponent(o.snap.k)}`); eq(pic.status, 200); eq(pic.headers.get('content-type'), 'image/jpeg');
  eq((await a.raw('GET', `/media/${o.snap.media.id}`)).status, 403); eq((await b.raw('GET', `/media/${o.snap.media.id}?k=${encodeURIComponent(o.snap.k)}`)).status, 403); eq((await a.post(`/api/snaps/${s.id}/open`)).status, 200); eq((await a.post(`/api/snaps/${s.id}/open`)).status, 410);
  eq((await team(owner)).user.name, 'فريق بلينك'); eq(ask("SELECT COUNT(DISTINCT media) n FROM messages WHERE kind='snap'").n, 1); // one file for everybody
});
test('it is nobody that can be counted, found among people to know, added, called or signed in to', async () => {
  const h = (await team(a)).user; eq((await new Client(S.base).post('/api/auth/login', { login: h.username, pass: '' })).status, 401); eq((await new Client(S.base).post('/api/auth/login', { login: h.username, pass: 'null' })).status, 401);
  eq((await a.post('/api/friends/' + h.id)).status, 400); eq((await a.get('/api/people/suggest')).list.some((u) => u.id === h.id), false); assert.notEqual((await a.post('/api/calls', { user: h.id })).status, 200);
  eq((await owner.get('/api/admin/overview')).kpi.users, 3); eq((await owner.get('/api/admin/users')).list.some((u) => u.id === h.id), false); eq((await owner.get('/api/admin/users?q=' + encodeURIComponent('بلينك'))).list.length, 0); eq((await owner.get('/api/admin/broadcast')).reach.all, 3);
  eq((await a.get('/api/people/search?q=' + encodeURIComponent('فريق بلينك'))).list[0].host, true); // but whoever looks for it finds it
});
test('what is written to it becomes one question for the panel, and the answer comes back into the chat', async () => {
  await owner.ok(owner.post('/api/admin/robot', { on: false })); const t = await team(a), send = (body) => a.ok(a.post(`/api/chats/${t.id}/messages`, body)); await a.listen(); await owner.listen();
  const m = (await send({ body: 'الكاميرا ما تفتح عندي' })).msg; await owner.wait((e) => e.t === 'admin' && e.what === 'ticket'); eq((await owner.wait((e) => e.t === 'note')).note.link, '/admin/tickets');
  let d = await talk(a); assert.match(d.list.at(-1).body, /^وصلت رسالتك/); let h = d.people.find((p) => p.id === t.user.id); assert.ok(h.got >= m.id); assert.ok(h.read < m.id, 'nobody has read it yet');
  const f = await a.upload(jpeg()), f2 = await a.upload(jpeg({ exif: false })); await send({ kind: 'image', media: f.id, body: 'هذي صورتها' }); await send({ kind: 'image', media: f2.id });
  const Q = async (x = '') => (await owner.get('/api/admin/tickets' + x)).list.filter((x) => x.user.id === a.id); let l = await Q(); eq(l.length, 1); eq(l[0].kind, 'chat'); eq(l[0].body, 'الكاميرا ما تفتح عندي\nهذي صورتها [صورة]\n[صورة]'); assert.deepEqual([...l[0].pics].sort(), [f.id, f2.id].sort()); for (const id of l[0].pics) { eq((await owner.raw('GET', '/media/' + id)).status, 200); eq((await b.raw('GET', '/media/' + id)).status, 403); }
  eq((await a.post(`/api/chats/${t.id}/messages`, { kind: 'game' })).status, 400); eq((await a.get('/api/tickets')).list.length, 0); eq((await owner.get('/api/admin/waiting')).tickets, 1);
  await owner.ok(owner.post('/api/admin/tickets/' + l[0].id, { reply: 'جرّب تقفل التطبيق وتفتحه.' })); eq((await a.wait((e) => e.t === 'msg' && e.msg.body?.startsWith('جرّب'))).who.host, true); await a.wait((e) => e.t === 'read' && e.user === t.user.id);
  d = await talk(a); h = d.people.find((p) => p.id === t.user.id); assert.ok(h.read > m.id); eq((await Q()).length, 0);
  await send({ body: 'ضبطت، شكرا' }); eq((await Q()).length, 0, 'thanks are no question'); await send({ body: 'وعندي سؤال ثاني عن الخريطة' }); eq((await talk(a)).list.filter((x) => x.body?.startsWith('وصلت رسالتك')).length, 1, 'said once a day'); l = await Q(); eq(l.length, 1); await owner.ok(owner.post('/api/admin/tickets/' + l[0].id, { done: true })); eq((await Q()).length, 0); eq((await talk(a)).list.at(-1).body, 'وعندي سؤال ثاني عن الخريطة'); eq((await Q('?f=closed')).length, 2);
});
test('news can come as a message from it, without a push for those who do not want news', async () => {
  const r = await owner.ok(owner.post('/api/admin/broadcast', { to: 'all', title: 'تحديث جديد', body: 'العروض صارت بالأيام والساعات', as: 'chat' })); eq(r.sent, 3); for (const x of [a, b, owner]) eq((await talk(x)).list.at(-1).body, 'تحديث جديد\nالعروض صارت بالأيام والساعات'); eq((await b.get('/api/notes')).list.length, 0);
  await owner.ok(owner.post('/api/admin/broadcast', { to: 'all', title: 'إشعار عادي', body: '' })); eq((await b.get('/api/notes')).list.length, 1); eq((await talk(b)).list.at(-1).body, 'تحديث جديد\nالعروض صارت بالأيام والساعات');
});
test('the owner writes his own greeting and his own picture, tries it, or turns it off', async () => {
  const P = (f) => owner.post('/api/admin/settings/hello', f); eq((await P({ text: '  ' })).status, 400); const f = await owner.upload(jpeg()), other = await a.upload(jpeg()); eq((await P({ pic: other.id })).status, 400); await owner.ok(P({ text: 'يا هلا {الاسم}\nسطر ثاني', pic: f.id })); await owner.ok(P({ text: 'يا هلا {الاسم}\nسطر ثاني', pic: f.id }));
  eq((await owner.get('/api/admin/hello')).shown.id, f.id); const n = (await talk(owner)).list.length; await owner.ok(owner.post('/api/admin/hello')); const l = (await talk(owner)).list; eq(l.length, n + 2); eq(l.at(-2).body, 'يا هلا أحمد\nسطر ثاني');
  const c = await join(S.base, 'reem55', { name: 'ريم' }); const d = await talk(c); eq(d.list[0].body, 'يا هلا ريم\nسطر ثاني'); eq((await c.ok(c.post(`/api/snaps/${d.list[1].id}/open`))).snap.media.id, f.id); await owner.ok(P({ pic: '' })); assert.notEqual((await owner.get('/api/admin/hello')).shown.id, f.id);
  await owner.ok(P({ on: false })); const e = await join(S.base, 'fahad77', { name: 'فهد' }); eq((await e.get('/api/chats')).list.length, 0); const { id } = await e.ok(e.post('/api/host')); eq((await e.get('/api/chats/' + id)).conv.user.host, true); await e.ok(e.post(`/api/chats/${id}/messages`, { body: 'عندي سؤال' })); eq((await e.get('/api/chats')).list.length, 1);
  await owner.ok(P({ on: true })); const g = await join(S.base, 'huda88', { name: 'هدى' }); eq((await g.get('/api/chats')).list.length, 1); eq((await g.post('/api/admin/hello')).status, 403); eq((await g.get('/api/config')).hello, undefined);
});
test('it is there once, however often the server starts, also in a database from before it', async () => {
  const n = (await talk(owner)).list.length, k = ask("SELECT COUNT(*) n FROM users WHERE account='host'").n; eq(k, 1); await S.stop(); const again = await startServer({ SIGNUPS_PER_HOUR: '99' }, S.dir); S = again; for (const x of [owner, a, b]) x.base = S.base;
  eq(ask("SELECT COUNT(*) n FROM users WHERE account='host'").n, 1); eq((await talk(owner)).list.length, n); await S.stop();
  const d = new DatabaseSync(path.join(S.dir, 'blinkchat.db')); const h = d.prepare("SELECT id FROM users WHERE account='host'").get().id; d.exec(`DELETE FROM convs WHERE id IN (SELECT conv FROM members WHERE user=${h}); DELETE FROM users WHERE id=${h}; DELETE FROM settings WHERE key IN ('hostpic','hello'); UPDATE users SET username='blinkchat', ukey='blinkchat' WHERE id=${b.id}`); d.close();
  S = await startServer({ SIGNUPS_PER_HOUR: '99' }, S.dir); for (const x of [owner, a, b]) x.base = S.base; const t = await team(owner); eq(t.user.username, 'blink'); eq((await talk(owner)).list.length, 2); eq((await a.get('/api/chats')).list.length, 0, 'those who were here before are left alone'); eq((await a.ok(a.post('/api/host'))).id > 0, true); eq((await talk(a)).list.length, 2);
});
test('who leaves takes the greeting along', async () => { const t = await team(a); await a.ok(a.post('/api/me/delete', { pass: 'secret-pass-1' })); eq(ask('SELECT COUNT(*) n FROM messages WHERE conv=?', t.id).n, 0); eq(ask('SELECT COUNT(*) n FROM tickets WHERE user=?', a.id).n, 0); assert.ok(!/ERROR|REJECTION/.test(S.log()), S.log()); });
