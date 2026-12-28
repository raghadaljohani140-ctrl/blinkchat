// An account that stays on the phone when somebody signs out: one touch brings it back, on that phone only, and only as long as it should.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import path from 'node:path'; import crypto from 'node:crypto'; import { DatabaseSync } from 'node:sqlite';
import { Client, join, startServer } from './helper.mjs';
const eq = assert.equal, S = await startServer({ SIGNUPS_PER_HOUR: '1000' }), names = (r) => (r.saved || r.list).map((x) => x.username), sql = (q, ...x) => { const d = new DatabaseSync(path.join(S.dir, 'blinkchat.db')); try { return /^SELECT/.test(q) ? d.prepare(q).all(...x) : d.prepare(q).run(...x); } finally { d.close(); } };
const out = (c, save) => c.ok(c.post('/api/auth/logout', save === undefined ? {} : { save })), list = async (c) => names(await c.ok(c.get('/api/auth/saved'))), back = (c, id, more = {}) => c.post('/api/auth/saved', { user: id, ...more }), pass = 'secret-pass-1', login = (c, name, p = pass) => c.ok(c.post('/api/auth/login', { login: name, pass: p }));
const owner = new Client(S.base), code = (await S.run(['setup-code'])).match(/\d{6}/)[0]; await owner.ok(owner.post('/api/setup', { code, name: 'المالك', username: 'owner', contact: '0500000001', pass: 'owner-pass-123' })); await owner.ok(owner.post('/api/admin/enter', { pass: 'owner-pass-123' }));
test.after(async () => { await S.stop(); S.wipe(); });

test('kept on signing out, and back with one touch', async () => {
  const c = await join(S.base, 'keepme'), id = c.id, r = await out(c, true); assert.deepEqual(names(r), ['keepme']); eq(c.cookie, ''); eq((await c.get('/api/me')).user, null); assert.deepEqual(await list(c), ['keepme']);
  assert.match(c.keptAs, /; Path=\/api\/auth; HttpOnly; SameSite=Lax; Max-Age=\d{7,}/); assert.ok(!JSON.stringify(r).includes(c.kept.slice(4)), 'the word itself is in the cookie only'); const row = sql('SELECT * FROM saved WHERE user=?', id); eq(row.length, 1); assert.ok(!row[0].id.includes(c.kept.slice(4)), 'and the server keeps its hash');
  const b = await c.ok(back(c, id)); eq(b.user.username, 'keepme'); eq((await c.get('/api/me')).user.id, id); assert.deepEqual(names(await out(c, true)), ['keepme']); eq(sql('SELECT * FROM saved WHERE user=?', id).length, 1, 'the one from before is replaced');
  const other = new Client(S.base); eq((await back(other, id)).status, 401, 'another phone has nothing'); other.kept = 'bcs=' + 'a'.repeat(43); eq((await back(other, id)).error, 'gone'); assert.deepEqual(await list(other), []);
});
test('not kept when they do not want it, and a page from before changes nothing', async () => {
  const c = await join(S.base, 'keepnot'); assert.deepEqual(names(await out(c)), []); eq(c.kept, undefined); await login(c, 'keepnot'); assert.deepEqual(names(await out(c, true)), ['keepnot']); await login(c, 'keepnot'); assert.deepEqual(names(await out(c)), ['keepnot']); await login(c, 'keepnot'); assert.deepEqual(names(await out(c, false)), []); eq(c.kept, ''); eq((await back(c, c.id)).status, 401); eq(sql('SELECT * FROM saved WHERE user=?', c.id).length, 0);
});
test('several on one phone: the latest first, five at the most, and each can be taken off', async () => {
  const people = []; for (let i = 0; i < 6; i++) people.push(await join(S.base, 'many' + i)); const c = new Client(S.base); for (let i = 0; i < 6; i++) { await login(c, 'many' + i); await out(c, true); }
  assert.deepEqual(await list(c), ['many5', 'many4', 'many3', 'many2', 'many1']); eq(sql('SELECT * FROM saved WHERE user=?', people[0].id).length, 0, 'the sixth is forgotten'); assert.deepEqual(names(await c.ok(c.del('/api/auth/saved/' + people[3].id))), ['many5', 'many4', 'many2', 'many1']); eq((await back(c, people[3].id)).status, 401);
  eq((await c.ok(back(c, people[1].id))).user.username, 'many1'); assert.deepEqual(names(await out(c, true)), ['many1', 'many5', 'many4', 'many2']);
});
test('it ends with the password, with «out of all others», with a ban, and by hand from another phone', async () => {
  const a = await join(S.base, 'endit'), b = new Client(S.base), again = async () => { await login(b, 'endit', now_); await out(b, true); assert.deepEqual(await list(b), ['endit']); }; let now_ = pass; await again();
  await a.ok(a.post('/api/me/password', { old: pass, pass: 'secret-pass-2' })); now_ = 'secret-pass-2'; assert.deepEqual(await list(b), []); eq((await back(b, a.id)).error, 'gone');
  await again(); await a.ok(a.del('/api/me/sessions/others')); assert.deepEqual(await list(b), []);
  await again(); const d = await a.get('/api/me/sessions'); eq(d.saved.length, 1); eq(d.list.length, 1); await a.ok(a.del('/api/me/sessions/' + d.saved[0].id)); eq((await a.get('/api/me/sessions')).saved.length, 0); assert.deepEqual(await list(b), []);
  await again(); sql('UPDATE saved SET used_at=? WHERE user=?', Date.now() - 181 * 864e5, a.id); assert.deepEqual(await list(b), [], 'half a year without use');
  await again(); await owner.ok(owner.post(`/api/admin/users/${a.id}/stop`, { why: 'اختبار' })); assert.deepEqual(await list(b), []); eq((await back(b, a.id)).status, 401);
});
test('an account with two steps still asks for its code', async () => {
  const c = await join(S.base, 'twostep'), s = (await c.ok(c.post('/api/me/totp', { pass }))).secret, B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567', key = (() => { let bits = 0, v = 0; const o = []; for (const x of s) { v = (v << 5) | B32.indexOf(x); bits += 5; if (bits >= 8) { o.push((v >>> (bits - 8)) & 255); bits -= 8; } } return Buffer.from(o); })();
  const at = (step) => { const b = Buffer.alloc(8); b.writeBigUInt64BE(BigInt(step)); const h = crypto.createHmac('sha1', key).update(b).digest(), o = h[19] & 15; return String((h.readUInt32BE(o) & 0x7fffffff) % 1e6).padStart(6, '0'); }, step = Math.floor(Date.now() / 30e3);
  await c.ok(c.post('/api/me/totp/on', { code: at(step - 1) })); await out(c, true); eq((await back(c, c.id)).error, 'need_code'); eq((await back(c, c.id, { code: '000000' })).error, 'wrong_code'); eq((await c.ok(back(c, c.id, { code: at(step) }))).user.username, 'twostep');
});
test('gone with the account', async () => {
  const c = await join(S.base, 'leaveme'), p = new Client(S.base); await login(p, 'leaveme'); await out(p, true); await c.ok(c.post('/api/me/delete', { pass })); assert.deepEqual(await list(p), []); eq(sql('SELECT * FROM saved WHERE user=?', c.id).length, 0);
});

test('by the face: a word made once with the password, that only this account opens', async () => {
  const key = crypto.randomBytes(32).toString('base64url'), key2 = crypto.randomBytes(32).toString('base64url'), c = await join(S.base, 'faceme'), id = c.id, on = (k, p = pass) => c.post('/api/me/face', { key: k, pass: p }), by = (x, k) => x.post('/api/auth/face', { key: k });
  eq((await on(key, 'wrong-pass-1')).status, 403); eq((await on('short')).status, 400); const kid = (await c.ok(on(key))).id; eq(sql('SELECT * FROM facekeys WHERE user=?', id).length, 1); assert.ok(!sql('SELECT * FROM facekeys WHERE user=?', id)[0].id.includes(key)); assert.deepEqual((await c.ok(c.get('/api/me/face'))).list, [kid]);
  const r = await c.ok(c.post('/api/auth/logout', { save: true, face: true })); eq(r.saved[0].face, true); eq((await c.ok(c.get('/api/auth/saved'))).list[0].face, true); eq((await back(c, id)).status, 401, 'one touch alone is not enough any more');
  const n = new Client(S.base); eq((await by(n, key2)).status, 401); eq((await by(n, '')).status, 401); eq((await n.ok(by(n, key))).user.id, id);
  await c.ok(by(c, key)); await c.ok(c.post('/api/me/password', { old: pass, pass: 'another-pass-2', face: kid })); eq(sql('SELECT * FROM facekeys WHERE user=?', id).length, 1, 'the phone in hand goes on'); await c.ok(c.post('/api/me/password', { old: 'another-pass-2', pass })); eq((await by(new Client(S.base), key)).status, 401, 'and without its word a new password ends it');
  await c.ok(on(key2)); const x = (await c.ok(c.get('/api/me/face'))).list[0]; const o = await join(S.base, 'faceother'); await o.ok(o.del('/api/me/face/' + x)); eq(sql('SELECT * FROM facekeys WHERE user=?', id).length, 1, 'nobody ends it for another'); await c.ok(c.del('/api/me/face/' + x)); eq((await by(new Client(S.base), key2)).status, 401);
});
