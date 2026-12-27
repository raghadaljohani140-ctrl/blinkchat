// Pictures of the screen that the iPhone app tells about, and which app opens our links
import test, { after, before } from 'node:test'; import assert from 'node:assert/strict';
import { Client, befriend, join, jpeg, startServer } from './helper.mjs';
const eq = assert.equal; let S, owner, a, b, c, conv; const lines = async (x, id = conv) => (await x.get('/api/chats/' + id)).list.filter((m) => m.kind === 'system' && /^(📸|🎥)/u.test(m.body)).map((m) => m.body);
before(async () => { S = await startServer({ SIGNUPS_PER_HOUR: '500' }); owner = new Client(S.base); const code = (await S.run(['setup-code'])).match(/\d{6}/)[0]; await owner.ok(owner.post('/api/setup', { code, name: 'المالك', username: 'boss', contact: '0500000001', pass: 'owner-pass-12' })); a = await join(S.base, 'saud', { name: 'سعود' }); b = await join(S.base, 'noura', { name: 'نورة', gender: 'f' }); c = await join(S.base, 'fahad', { name: 'فهد' }); conv = await befriend(a, b); });
after(async () => { await S.stop(); S.wipe(); });

test('a picture of a chat stands in it for both, once a minute', async () => {
  for (let i = 0; i < 3; i++) await b.ok(b.post(`/api/chats/${conv}/shot`, {})); assert.deepEqual(await lines(a), ['📸 نورة التقطت صورة للشاشة']); assert.deepEqual(await lines(b), ['📸 نورة التقطت صورة للشاشة']);
  await a.ok(a.post(`/api/chats/${conv}/shot`, { film: true })); eq((await lines(b)).at(-1), '🎥 سعود يسجّل الشاشة'); eq((await a.get('/api/chats')).list[0].unread, 0, 'a line of the app is not an unread message');
  assert.ok([403, 404].includes((await c.post(`/api/chats/${conv}/shot`, {})).status)); eq((await lines(a)).length, 2);
});
test('a picture of a snap: only once it is open, and its sender sees it', async () => {
  const f = await a.upload(jpeg()); await a.ok(a.post('/api/snaps', { media: f.id, users: [b.id] })); const id = (await b.get('/api/chats/' + conv)).list.at(-1).id; eq((await b.post(`/api/snaps/${id}/shot`, {})).status, 400); await b.ok(b.post(`/api/snaps/${id}/open`));
  await a.ok(a.post(`/api/snaps/${id}/shot`, {})); await b.ok(b.post(`/api/snaps/${id}/shot`, {})); await b.ok(b.post(`/api/snaps/${id}/shot`, {})); const l = (await a.get('/api/chats/' + conv)).list; eq(l.find((m) => m.id === id).snap.opened[0].shot, true); eq(l.filter((m) => /للقطة/.test(m.body)).map((m) => m.body).join(), '📸 نورة التقطت صورة للقطة');
  assert.ok([403, 404].includes((await c.post(`/api/snaps/${id}/shot`, {})).status));
});
test('friends’ blinks show it in the list of who watched, public ones do not', async () => {
  for (const [audience, shot] of [['friends', true], ['public', undefined]]) {
    const s = (await a.ok(a.post('/api/stories', { media: (await a.upload(jpeg())).id, audience }))).story; await b.ok(b.post(`/api/stories/${s.id}/view`, {})); await b.ok(b.post(`/api/stories/${s.id}/shot`, {})); eq((await a.get(`/api/stories/${s.id}/viewers`)).list.find((x) => x.id === b.id).shot, shot, audience);
  }
});
test('the team and somebody I have blocked get no line', async () => {
  const host = (await c.get('/api/chats')).list.find((x) => x.user?.host); if (host) { await c.ok(c.post(`/api/chats/${host.id}/shot`, {})); eq((await lines(c, host.id)).length, 0); }
  const k = await befriend(a, c), n = (await lines(a, k)).length; await a.ok(a.post('/api/blocks/' + c.id)); await c.post(`/api/chats/${k}/shot`, {}); await a.ok(a.del('/api/blocks/' + c.id)); eq((await lines(a, k)).length, n);
});
test('our links open in the app once the owner’s phone has said whose it is', async () => {
  const G = new Client(S.base), file = () => G.raw('GET', '/.well-known/apple-app-site-association'), no = await file(); eq(no.status, 503, 'Apple comes back for it'); eq(no.headers.get('cache-control'), 'no-store'); eq((await owner.get('/api/config')).app.links, false);
  eq((await a.post('/api/me/team', { team: 'ABCDE12345' })).status, 403); eq((await owner.post('/api/me/team', { team: 'no' })).status, 400); await owner.ok(owner.post('/api/me/team', { team: 'ABCDE12345' })); await owner.ok(owner.post('/api/me/team', { team: 'ZZZZZ99999' }));
  const l = await (await file()).json(); eq(l.applinks.details[0].appIDs[0], 'ABCDE12345.org.duckdns.blinkchat'); eq((await owner.get('/api/config')).app.links, true);
});
