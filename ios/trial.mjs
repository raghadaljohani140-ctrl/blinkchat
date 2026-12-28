// For ios/build.sh check: BLINKCHAT with demo content for the app on the simulator, behind a small door that also takes pictures of the
// simulator when the page asks (/__shot/NAME), so every picture is taken exactly when the step it shows is done.
//   node ios/trial.mjs DEVICE FOLDER
import http from 'node:http'; import crypto from 'node:crypto'; import fs from 'node:fs'; import path from 'node:path'; import { execFileSync } from 'node:child_process';
import { Client, befriend, join, startServer } from '../tests/helper.mjs';
const [, , device, out] = process.argv, PORT = 8123, url = `http://127.0.0.1:${PORT}`;
// a store for the heavy files, as R2 would be: it takes, gives and deletes, and remembers who asked (tests/store.test.mjs checks the signatures)
const box = new Map(), asked = [], store = http.createServer((q, a) => { const parts = []; q.on('data', (d) => parts.push(d)); q.on('end', () => {
  const id = new URL(q.url, url).pathname.split('/').slice(2).join('/'), f = box.get(id); if (q.method === 'GET' && q.url.includes('X-Amz-Signature')) asked.push(`${id} ${q.headers.range || 'whole'}`);
  if (q.method === 'PUT') { const d = Buffer.concat(parts); box.set(id, { d, type: q.headers['content-type'] }); a.writeHead(200, { etag: `"${crypto.createHash('md5').update(d).digest('hex')}"` }); a.end(); return; } if (q.method === 'DELETE') { box.delete(id); a.writeHead(204); a.end(); return; } if (!f) { a.writeHead(404); a.end(); return; }
  const m = /^bytes=(\d+)-(\d*)$/.exec(q.headers.range || ''), from = m ? +m[1] : 0, to = m && m[2] ? Math.min(+m[2], f.d.length - 1) : f.d.length - 1; a.writeHead(m ? 206 : 200, { 'content-type': f.type, 'accept-ranges': 'bytes', 'content-length': to - from + 1, ...(m ? { 'content-range': `bytes ${from}-${to}/${f.d.length}` } : {}) }); a.end(q.method === 'HEAD' ? undefined : f.d.subarray(from, to + 1)); }); });
await new Promise((ok) => store.listen(0, '127.0.0.1', ok));
const s = await startServer({ SITE_URL: url, SIGNUPS_PER_HOUR: '1000', JOBS_START_MS: '', STORE_ANY: '1', STORE_MIN: '1000', STORE_WAIT_MS: '100', STORE_EVERY_MS: '300' }), code = (await s.run(['setup-code'])).match(/\d{6}/)[0], owner = new Client(s.base); owner.headers = { origin: url };
const r = await owner.post('/api/setup', { code, name: 'أحمد', username: 'ahmed', contact: '0500000001', pass: 'owner-pass-123', demo: true }); if (r.status !== 200) throw new Error(JSON.stringify(r));
await owner.ok(owner.patch('/api/me', { open: true })); await owner.ok(owner.post('/api/admin/enter', { pass: 'owner-pass-123' })); const film = await owner.upload(fs.readFileSync(new URL('trial.mp4', import.meta.url)), 'video', '&w=720&h=1280&secs=4'), clip = (await owner.ok(owner.post('/api/stories', { media: film.id, audience: 'public', caption: 'من المخزن' }))).story.id;
{ const m = await owner.upload(fs.readFileSync(new URL('trial-figure.png', import.meta.url)), 'image', '&w=256&h=540'); await owner.ok(owner.patch('/api/me', { figure: m.id, looks: { sex: 'm', place: 1 } })); } // who stands at the head of the owner's page
await owner.ok(owner.post('/api/admin/settings/store', { url: `http://127.0.0.1:${store.address().port}/blinkchat`, id: '0'.repeat(32), key: '0'.repeat(64), on: true })); for (let i = 0; i < 100 && !box.has(film.id); i++) await new Promise((r) => setTimeout(r, 100));
// people for the phone's address book: one who has an account here, one who has not, and one number that nobody could be reached at
await join(s.base, 'sara.h', { name: 'سارة الحربي', phone: '0551234567' }); fs.writeFileSync(path.join(out, 'friends.vcf'), [['سارة', '+966 55 123 4567'], ['أبو فهد', '055 765 4321'], ['خالد', '٠٥٦١١١٢٢٢٣'], ['الصيدلية', '920000000']].map(([n, t]) => `BEGIN:VCARD\r\nVERSION:3.0\r\nN:;${n};;;\r\nFN:${n}\r\nTEL;TYPE=CELL:${t}\r\nEND:VCARD\r\n`).join(''));
http.createServer((q, a) => {
  if (q.url === '/__store') { a.end(JSON.stringify({ clip, film: film.id, there: box.has(film.id), asked: asked.filter((x) => x.startsWith(film.id)) })); return; }
  if (q.url === '/__file/upright.mov') { a.writeHead(200, { 'content-type': 'video/quicktime' }); a.end(fs.readFileSync(new URL('../tests/films/upright.mov', import.meta.url))); return; }
  const m = /^\/__shot\/([\w-]+)$/.exec(q.url); if (m) { try { execFileSync('xcrun', ['simctl', 'io', device, 'screenshot', '--type=jpeg', path.join(out, m[1] + '.jpg')], { timeout: 60e3, stdio: 'ignore' }); a.end('ok'); } catch (e) { a.statusCode = 500; a.end(String(e)); } return; }
  const p = http.request({ host: '127.0.0.1', port: s.port, path: q.url, method: q.method, headers: q.headers }, (x) => { a.writeHead(x.statusCode, x.headers); x.pipe(a); }); p.on('error', () => a.destroy()); q.pipe(p); a.on('close', () => p.destroy());
}).listen(PORT, '127.0.0.1', () => { fs.writeFileSync(path.join(out, 'ready.json'), JSON.stringify({ url: url + '/', cookie: owner.cookie })); console.log('ready', url); });
