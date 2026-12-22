// The work the server does by itself: old things leave, a copy is made, and none of it fails quietly.
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import path from 'node:path'; import { DatabaseSync } from 'node:sqlite';
import { befriend, join, jpeg, startServer } from './helper.mjs';
const eq = assert.equal, DAY = 864e5, until = async (what, fn) => { for (let i = 0; i < 200; i++) { if (await fn()) return; await new Promise((ok) => setTimeout(ok, 50)); } assert.fail('did not happen: ' + what); };
test('housekeeping: expired blinks, snaps and unused files go; a backup is made; a crash leaves no half uploads', async () => {
  let s = await startServer(); const dir = s.dir, wipe = s.wipe, on = (id) => fs.existsSync(path.join(dir, 'media', id.slice(0, 2), id)), copies = () => fs.readdirSync(path.join(dir, 'backups')).filter((x) => /^blinkchat-\d{8}-\d{6}\.db\.gz$/.test(x)).length;
  try {
    const a = await join(s.base, 'saud'), b = await join(s.base, 'noura'), conv = await befriend(a, b), up = async () => (await a.upload(jpeg())).id, unused = await up(), st = await up(), snap = await up(), kept = await up(), again = async (env) => { s = await startServer(env, dir); a.base = b.base = s.base; };
    const story = (await a.ok(a.post('/api/stories', { media: st, audience: 'friends' }))).story.id; await a.ok(a.post('/api/snaps', { media: snap, users: [b.id] })); await a.ok(a.post(`/api/chats/${conv}/messages`, { kind: 'image', media: kept })); eq((await b.get('/api/chats')).list[0].snaps, 1); await s.stop();
    // forty days go by, and the last run ended in the middle of an upload
    const d = new DatabaseSync(path.join(dir, 'blinkchat.db')), old = Date.now() - 40 * DAY; d.prepare('UPDATE stories SET created_at=?, expires_at=? WHERE id=?').run(old, old + DAY, story); d.prepare("UPDATE messages SET created_at=? WHERE kind='snap'").run(old); d.prepare('UPDATE media SET created_at=?').run(old); d.close(); fs.writeFileSync(path.join(dir, 'tmp', 'half'), 'x');
    await again({ JOBS_START_MS: '60' }); eq(fs.readdirSync(path.join(dir, 'tmp')).length, 0, 'half uploads are cleared'); const line = async () => (await b.get(`/api/chats/${conv}`)).list.find((m) => m.kind === 'snap');
    await until('a backup', copies); await until('an upload nobody used is removed', () => !on(unused)); await until('a snap nobody opened for a month is over', async () => (await line()).snap.missed); await until('an expired blink moves to its owner’s memories', async () => (await a.get('/api/memories')).list.length === 1);
    const x = await line(); eq(x.snap.isNew, false); eq((await b.get('/api/chats')).list[0].snaps, 0, 'no badge for a snap that is over'); eq((await b.post(`/api/snaps/${x.id}/open`)).status, 410); eq((await b.get(`/api/stories/${story}`)).status, 404); assert.ok(!/JOB |ERROR|REJECTION/.test(s.log()), s.log()); await s.stop();
    // its file leaves with the next hourly sweep (here: the next start)
    await again({ JOBS_START_MS: '60' }); await until('the file of an expired snap is removed', () => !on(snap)); assert.ok(on(kept), 'a photo in a chat stays'); eq((await b.raw('GET', `/media/${kept}`)).status, 200); assert.ok(!/JOB |ERROR|REJECTION/.test(s.log()), s.log());
  } finally { await s.stop(); wipe(); }
});
