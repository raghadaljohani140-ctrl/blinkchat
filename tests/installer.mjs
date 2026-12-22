// What a phone does with the freshly installed site, for installer.sh:  node installer.mjs WHAT BASE STATE [VALUE]
import fs from 'node:fs';
import { Client, jpeg } from './helper.mjs';
const [what, base, file, value] = process.argv.slice(2), c = new Client(base), pass = 'owner-pass-1';
const st = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {}; c.cookie = st.cookie || '';
const need = (ok, text) => { if (!ok) { console.error(text); process.exit(1); } };
if (what === 'setup') {
  const r = await c.post('/api/setup', { code: value, name: 'صاحب التطبيق', contact: '0500000001', username: 'boss', birth: '1990-01-01', gender: 'm', pass, terms: true }); need(r.status === 200, `setup: ${r.status} ${r.error} ${r.message}`);
  const p = await c.upload(jpeg()); need(p.status === 200, `photo: ${p.status} ${p.message}`); await c.ok(c.patch('/api/me', { avatar: p.id, bio: 'first' }));
  fs.writeFileSync(file, JSON.stringify({ cookie: c.cookie, photo: p.id }));
} else if (what === 'check') {
  const me = await c.get('/api/me'); need(me.status === 200, `me: ${me.status}`); need(me.user.bio === value, `bio: ${me.user.bio}`);
  const p = await c.raw('GET', `/media/${st.photo}`); need(p.status === 200 && (await p.arrayBuffer()).byteLength > 100, `photo: ${p.status}`);
  const a = await fetch(`${base}/admin`); need(a.status === 200 && (await a.text()).includes('/admin-'), `admin: ${a.status}`);
} else if (what === 'change') await c.ok(c.patch('/api/me', { bio: value }));
else if (what === 'live') { const t = Date.now(); const r = await fetch(`${base}/api/events`, { headers: { cookie: c.cookie }, signal: AbortSignal.timeout(8000) }); need(r.status === 200, `events: ${r.status}`); const { value: first } = await r.body.getReader().read(); need(first?.length, 'no first event'); need(Date.now() - t < 3000, `it took ${Date.now() - t} ms`); process.exit(0); }
else if (what === 'back') { const r = await c.post('/api/auth/reset', { login: 'boss', code: value, pass: 'new-owner-pass-2' }); need(r.status === 200, `reset: ${r.status} ${r.message}`); fs.writeFileSync(file, JSON.stringify({ ...st, cookie: c.cookie })); }
else if (what === 'relay') { const { join, befriend } = await import('./helper.mjs'); const a = await join(base, 'caller.one'), b = await join(base, 'caller.two'); const conv = await befriend(a, b); const r = await a.ok(a.post('/api/calls', { conv, video: false })); need(r.ice.some((x) => String(x.urls).includes('turn:') && x.credential), JSON.stringify(r.ice)); }
else need(false, 'what?');
