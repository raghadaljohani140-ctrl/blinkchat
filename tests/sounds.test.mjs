// Sounds under photos and videos: who may choose which, who hears it, and what the panel can do.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import path from 'node:path'; import { DatabaseSync } from 'node:sqlite';
import { ROOT, Client, befriend, join, jpeg, mp4, startServer } from './helper.mjs';
const eq = assert.equal, S = await startServer(), mp3 = fs.readFileSync(path.join(ROOT, 'server/sounds/won.mp3')), own = JSON.parse(fs.readFileSync(path.join(ROOT, 'server/sounds/list.json'), 'utf8'));
const owner = new Client(S.base), code = (await S.run(['setup-code'])).match(/\d{6}/)[0]; await owner.ok(owner.post('/api/setup', { code, name: 'المالك', username: 'owner', contact: '0500000001', pass: 'owner-pass-123' })); await owner.ok(owner.post('/api/admin/enter', { pass: 'owner-pass-123' }));
const a = await join(S.base, 'maha'), b = await join(S.base, 'nora'), x = await join(S.base, 'stranger'); await befriend(a, b); for (const u of [a, b, x]) await u.ok(u.patch('/api/me', { open: true }));
const list = async (u, q = '') => (await u.ok(u.get('/api/sounds?' + q))).list, code_ = async (u, url) => (await u.raw('GET', url)).status, pic = async (u) => (await u.upload(jpeg())).id, film = async (u) => (await u.upload(mp4(), 'video', '&w=720&h=1280&secs=4')).id;
const tape = async (u, title, extra = {}) => (await u.ok(u.post('/api/sounds', { media: (await u.upload(mp3, 'audio', '&secs=3.6')).id, title, wave: [5, 99, 40], ...extra }))).sound, blink = async (u, o) => (await u.ok(u.post('/api/stories', o))).story;
test.after(async () => { await S.stop(); S.wipe(); });

test('the app brings its own sounds, once, and they can be searched and heard in parts', async () => {
  const l = await list(a); eq(l.length, own.length); assert.ok(own.length >= 25); const oud = (await list(a, 'q=' + encodeURIComponent('عود'))); eq(oud.length, 1); eq(oud[0].wave.length, 100); assert.ok((await list(a, 'cat=nature')).length >= 4); eq((await list(a, 'cat=nature')).every((s) => s.cat === 'nature'), true);
  const r = await a.raw('GET', '/media/' + oud[0].media, undefined, { range: 'bytes=0-99' }); eq(r.status, 206); eq(r.headers.get('content-type'), 'audio/mpeg'); eq((await r.arrayBuffer()).byteLength, 100); eq(await code_(new Client(S.base), '/media/' + oud[0].media), 401);
});
test('a photo with a sound: it lasts longer, friends hear it, and a private recording stays among them', async () => {
  const mine = await tape(a, 'صوتي'), s = await blink(a, { media: await pic(a), audience: 'friends', sound: { id: mine.id, at: 1.234 } }); eq(s.secs, 10); eq(s.sound.id, mine.id); eq(s.sound.at, 1.23); eq(s.sound.by, 'maha'); eq(s.sound.open, undefined);
  const got = (await b.get('/api/stories/' + s.id)).story; eq(got.sound.media, mine.media); eq(await code_(b, '/media/' + mine.media), 200); eq(await code_(x, '/media/' + mine.media), 403); eq((await x.get('/api/sounds/' + mine.id)).status, 404); eq((await b.post('/api/stories', { media: await pic(b), sound: { id: mine.id } })).status, 404, 'nobody else may use it');
  eq((await list(a, 'tab=mine')).length, 1); eq((await list(b, 'tab=mine')).length, 0); eq((await list(x, 'tab=new')).some((q) => q.id === mine.id), false);
});
test('with a public blink one’s own sound is everybody’s, unless they do not want that', async () => {
  const mine = await tape(a, 'ضحكة'); await blink(a, { media: await pic(a), audience: 'public', sound: { id: mine.id } }); const s = await blink(x, { media: await pic(x), audience: 'public', sound: { id: mine.id, at: 99 } }); eq(s.sound.at, 3.1, 'never past its end'); eq(s.sound.open, true);
  const v = (await b.ok(b.get('/api/sounds/' + mine.id))).sound; eq(v.uses, 2); eq(v.user.username, 'maha'); eq((await b.get('/api/explore?sound=' + mine.id)).list.length, 2); eq((await list(b, 'q=' + encodeURIComponent('ضحكه')))[0].id, mine.id);
  await a.ok(a.patch('/api/me/prefs', { story: { sound: false } })); const kept = await tape(a, 'لي وحدي'); await blink(a, { media: await pic(a), audience: 'public', sound: { id: kept.id } }); eq((await x.get('/api/sounds/' + kept.id)).status, 404); eq(await code_(x, '/media/' + kept.media), 200, 'heard under the blink'); await a.ok(a.patch('/api/me/prefs', { story: { sound: true } }));
  await b.ok(b.post(`/api/blocks/${a.id}`)); eq((await list(b, 'q=' + encodeURIComponent('ضحكه'))).length, 0, 'not from somebody I blocked'); await b.ok(b.del(`/api/blocks/${a.id}`)); await befriend(a, b);
});
test('the voice of a public video is a sound too, and leaves with it unless others took it up', async () => {
  const one = await blink(a, { media: await film(a), audience: 'public' }), two = await blink(a, { media: await film(a), audience: 'public' }); eq(one.sound, undefined); const s1 = await tape(a, '', { story: one.id }), s2 = await tape(a, '', { story: two.id }); eq(s1.title, 'صوت أصلي'); eq(s1.open, true);
  const got = (await x.get('/api/stories/' + one.id)).story; eq(got.sound.id, s1.id); eq(got.sound.in, 1); eq((await a.post('/api/sounds', { media: (await a.upload(mp3, 'audio', '&secs=3.6')).id, story: one.id })).status, 409); eq((await x.post('/api/sounds', { media: (await x.upload(mp3, 'audio', '&secs=3.6')).id, story: one.id })).status, 404, 'only of one’s own');
  await blink(x, { media: await pic(x), audience: 'public', sound: { id: s2.id } }); await a.ok(a.del('/api/stories/' + one.id)); await a.ok(a.del('/api/stories/' + two.id)); eq((await x.get('/api/sounds/' + s1.id)).status, 404); eq((await x.get('/api/sounds/' + s2.id)).status, 200);
});
test('beside the voice of a video, or in place of it', async () => {
  const [s] = await list(a, 'cat=beat'), up = async (v) => (await blink(a, { media: await film(a), audience: 'public', sound: { id: s.id, in: v } })).sound.in; eq(await up(2), 2); eq(await up(1), 1); eq(await up(0), undefined); eq(await up(7), undefined); eq((await blink(a, { media: await pic(a), audience: 'public', sound: { id: s.id, in: 1 } })).sound.in, undefined, 'a photo has no voice');
});
test('a snap and a memory carry their sound', async () => {
  const mine = await tape(a, 'همسة'); await a.ok(a.post('/api/snaps', { media: await film(a), users: [b.id], sound: { id: mine.id, at: 1, in: 1 } })); const c = (await b.get('/api/chats')).list.find((q) => q.user?.id === a.id), m = (await b.get('/api/chats/' + c.id)).list.findLast((q) => q.kind === 'snap');
  const o = (await b.ok(b.post(`/api/snaps/${m.id}/open`))).snap; eq(o.sound.id, mine.id); eq(o.sound.in, 1); eq(await code_(b, `/media/${o.sound.media}?k=${o.sound.k}`), 200); eq(await code_(x, `/media/${o.sound.media}?k=${o.sound.k}`), 403);
  await a.ok(a.post('/api/memories', { media: await pic(a), sound: { id: mine.id, at: 2 } })); eq((await a.get('/api/memories')).list[0].sound.at, 2);
});
test('kept, renamed and deleted', async () => {
  const [s] = await list(b, 'cat=hype'); eq((await b.ok(b.post(`/api/sounds/${s.id}/save`))).saved, true); eq((await list(b, 'tab=saved'))[0].id, s.id); eq((await list(b)).find((q) => q.id === s.id).saved, true); await b.ok(b.post(`/api/sounds/${s.id}/save`)); eq((await list(b, 'tab=saved')).length, 0);
  const mine = await tape(a, 'قديم'); eq((await a.ok(a.patch('/api/sounds/' + mine.id, { title: 'جديد' }))).sound.title, 'جديد'); eq((await b.patch('/api/sounds/' + s.id, { title: 'لي' })).status, 403); const st = await blink(a, { media: await pic(a), audience: 'friends', sound: { id: mine.id } }); await a.ok(a.del('/api/sounds/' + mine.id)); eq((await b.get('/api/stories/' + st.id)).story.sound, undefined); eq(await code_(b, '/media/' + mine.media), 403);
  eq((await a.post('/api/sounds', { media: await pic(a) })).status, 400, 'a picture is no sound'); eq((await b.del('/api/sounds/' + s.id)).status, 403);
});
test('the panel adds sounds it has the right to, and takes any of them away', async () => {
  const up = async () => (await owner.upload(mp3, 'audio', '&secs=3.6')).id; eq((await owner.post('/api/admin/sounds', { media: await up(), title: 'أغنية' })).error, 'right'); const s = (await owner.ok(owner.post('/api/admin/sounds', { media: await up(), title: 'أغنية', artist: 'فنان', cat: 'arabic', right: true }))).sound; eq(s.by, 'فنان'); eq((await list(b, 'q=' + encodeURIComponent('فنان')))[0].id, s.id);
  eq((await a.get('/api/admin/sounds')).status, 403); const st = await blink(b, { media: await pic(b), audience: 'public', sound: { id: s.id } }); await owner.ok(owner.patch('/api/admin/sounds/' + s.id, { hidden: true })); eq((await list(b, 'q=' + encodeURIComponent('فنان'))).length, 0); eq((await x.get('/api/stories/' + st.id)).story.sound, undefined); eq(await code_(x, '/media/' + s.media), 403); eq((await owner.get('/api/admin/sounds?f=hidden')).list[0].id, s.id);
  await owner.ok(owner.patch('/api/admin/sounds/' + s.id, { hidden: false, title: 'أغنية ثانية', artist: 'فنان', cat: 'soft' })); eq((await x.get('/api/stories/' + st.id)).story.sound.title, 'أغنية ثانية'); await owner.ok(owner.del('/api/admin/sounds/' + s.id)); const app = (await owner.get('/api/admin/sounds?f=app')).list; eq(app.length, own.length); eq((await owner.del('/api/admin/sounds/' + app[0].id)).status, 400, 'the app’s own can only be hidden'); await owner.ok(owner.patch('/api/admin/sounds/' + app[0].id, { hidden: true }));
});
test('after a restart nothing is there twice, and what was hidden stays hidden', async () => {
  await S.stop(); const T = await startServer({}, S.dir); const n = new Client(T.base); n.cookie = b.cookie; eq((await n.ok(n.get('/api/sounds?cat='))).list.length >= 25, true); const db = new DatabaseSync(path.join(S.dir, fs.readdirSync(S.dir).find((f) => /\.db$/.test(f))), { readOnly: true }); eq(db.prepare('SELECT COUNT(*) n FROM sounds WHERE key IS NOT NULL').get().n, own.length); eq(db.prepare("SELECT COUNT(*) n FROM sounds WHERE state='hidden'").get().n, 1); db.close(); await T.stop();
});
