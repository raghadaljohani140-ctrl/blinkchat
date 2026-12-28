// Clips of «بلينك» may be put into somebody else's phone, unless their maker says no. Nothing else of others may.
import test from 'node:test'; import assert from 'node:assert/strict'; import { startServer, join, befriend, jpeg } from './helper.mjs';
const S = await startServer({ BLINK_PHOTOS: '1' }), a = await join(S.base, 'sara', { name: 'سارة' }), b = await join(S.base, 'nora', { name: 'نورة' }); await befriend(a, b); await a.ok(a.patch('/api/me', { open: true })); test.after(() => S.stop());
const put = async (audience) => (await a.ok(a.post('/api/stories', { media: (await a.upload(jpeg())).id, audience }))).story.id, may = async (w, id) => (await w.ok(w.get(`/api/stories/${id}`))).story.save;
test('only what is public, and only as long as its maker agrees', async () => {
  const [all, wide, near] = [await put('public'), await put('followers'), await put('friends')]; assert.equal(await may(b, all), true); assert.equal(await may(a, all), undefined); assert.equal(await may(b, wide), undefined); assert.equal(await may(b, near), undefined);
  await a.ok(a.patch('/api/me/prefs', { story: { save: false } })); assert.equal(await may(b, all), undefined); await a.ok(a.patch('/api/me/prefs', { story: { save: true } })); assert.equal(await may(b, all), true);
});
