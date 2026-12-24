// Ads lie between the clips: how often, to whom, and nobody who subscribes sees one.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import path from 'node:path'; import { DatabaseSync } from 'node:sqlite';
import { Client, join, jpeg, startServer } from './helper.mjs';
const eq = assert.equal, S = await startServer(), owner = new Client(S.base), code = (await S.run(['setup-code'])).match(/\d{6}/)[0]; await owner.ok(owner.post('/api/setup', { code, name: 'المالك', username: 'owner', contact: '0500000001', pass: 'owner-pass-123' })); await owner.ok(owner.post('/api/admin/enter', { pass: 'owner-pass-123' }));
const shop = await join(S.base, 'shop1'), a = await join(S.base, 'viewer'), kid = await join(S.base, 'young1', { birth: `${new Date().getFullYear() - 15}-01-01` }), today = new Date(Date.now() + 108e5).toISOString().slice(0, 10), sql = (q, ...x) => { const d = new DatabaseSync(path.join(S.dir, 'blinkchat.db')); const r = d.prepare(q).run(...x); d.close(); return r; };
test.after(async () => { await S.stop(); S.wipe(); });
await shop.ok(shop.post('/api/merchant', { business: 'محل', category: 'shop', lat: 24.48, lng: 39.6, licence: '1010101010' })); await owner.ok(owner.post(`/api/admin/merchants/${shop.id}/approve`)); const place = (await shop.get('/api/merchant')).merchant.place;
const ad = async (type, title) => { const x = (await shop.ok(shop.post('/api/my/ads', { type, title, body: 'نص', media: (await shop.upload(jpeg())).id, place, cta: 'اطلب', budgetKind: 'daily', budget: 50, starts: today, ends: today }))).ad; await owner.ok(owner.post(`/api/admin/ads/${x.id}/approve`)); return x; };
const pay = (await shop.ok(shop.post('/api/my/topup', { amount: 100 }))).payment; await owner.ok(owner.post(`/api/admin/payments/${pay.id}`, { ok: true })); await shop.ok(shop.patch('/api/me', { open: true }));
for (let i = 0; i < 26; i++) await shop.ok(shop.post('/api/stories', { media: (await shop.upload(jpeg())).id, audience: 'public', caption: 'مقطع ' + i })); const mix = async (u, q = '') => u.ok(u.get('/api/explore?' + q)), titles = (r) => r.ads.map((x) => x.title);

test('one ad after so many clips, on every stretch of them, whatever kind it was bought as', async () => {
  const one = await ad('story', 'قصة'); let r = await mix(a); eq(r.list.length, 24); eq(r.gap, 6); assert.deepEqual(titles(r), ['قصة', 'قصة', 'قصة', 'قصة'], 'the only one comes again, as often as a person may see it'); r = await mix(a, `off=24&seed=${r.seed}`); eq(r.list.length, 2); eq(r.ads.length, 1, 'further down as well'); eq((await a.get('/api/stories')).ads.length, 4); eq((await mix(a, 'tag=x')).ads.length, 0);
  await owner.ok(owner.post('/api/admin/settings/ads', { cap: 2 })); eq((await mix(a)).ads.length, 2, 'no more often than the panel allows'); await a.ok(a.post(`/api/ads/${one.id}/event`, { what: 'view', t: r.ads[0].t })); eq((await mix(a)).ads.length, 1); await owner.ok(owner.post('/api/admin/settings/ads', { cap: 4 }));
  await ad('featured', 'مميز'); await ad('infeed', 'داخل'); await ad('places', 'خريطة'); r = await mix(a); eq(titles(r)[0], 'مميز', 'the one that paid for more comes first'); eq(new Set(titles(r)).size, 3); eq(titles(r).includes('خريطة'), false, 'that one belongs to the map');
});
test('the panel says how many clips lie between two of them', async () => {
  const set = async (every) => (await owner.ok(owner.post('/api/admin/settings/ads', { every }))).settings.ads.every; eq(await set(12), 12); let r = await mix(a); eq(r.gap, 12); eq(r.ads.length, 2); eq(await set(1), 2, 'never one after the other'); eq((await mix(a)).ads.length > 3, true); eq(await set(6), 6);
});
test('not to whoever subscribes, nor to minors, nor to the one who placed it', async () => {
  eq((await mix(shop)).ads.length, 0); eq((await mix(kid)).ads.length, 0); assert.ok((await mix(a)).ads.length > 0);
  sql('UPDATE users SET plus_until=? WHERE id=?', Date.now() + 86400e3, a.id); eq((await mix(a)).ads.length, 0); eq((await a.get('/api/stories')).ads.length, 0); assert.ok((await a.get('/api/ads')).list.length > 0, 'the page of offers is still there for whoever opens it'); sql('UPDATE users SET plus_until=? WHERE id=?', Date.now() - 1000, a.id); assert.ok((await mix(a)).ads.length > 0, 'and when it runs out they are back');
});
