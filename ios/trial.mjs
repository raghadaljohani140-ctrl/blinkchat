// For ios/build.sh check: BLINKCHAT with demo content for the app on the simulator, behind a small door that also takes pictures of the
// simulator when the page asks (/__shot/NAME), so every picture is taken exactly when the step it shows is done.
//   node ios/trial.mjs DEVICE FOLDER
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { execFile } from 'node:child_process';
import { Client, befriend, join, startServer } from '../tests/helper.mjs';
const [, , device, out] = process.argv, PORT = 8123, url = `http://127.0.0.1:${PORT}`;
const s = await startServer({ SITE_URL: url, SIGNUPS_PER_HOUR: '1000', JOBS_START_MS: '' }), code = (await s.run(['setup-code'])).match(/\d{6}/)[0], owner = new Client(s.base); owner.headers = { origin: url };
const r = await owner.post('/api/setup', { code, name: 'أحمد', username: 'ahmed', contact: '0500000001', pass: 'owner-pass-123', demo: true }); if (r.status !== 200) throw new Error(JSON.stringify(r)); owner.id = r.user.id;
const saud = await join(s.base, 'saudcall', { name: 'سعود' }); await befriend(owner, saud); await saud.listen();
http.createServer((q, a) => {
  if (q.url === '/__note') { let b = ''; q.on('data', (d) => (b += d)).on('end', () => { fs.appendFileSync(path.join(out, 'notes.log'), b + '\n'); a.end('ok'); }); return; }
  const say = (o) => fs.appendFileSync(path.join(out, 'notes.log'), 'SAY ' + JSON.stringify(o) + '\n');
  if (q.url === '/__shot/story') { owner.get('/api/stories').then((r) => { say({ story: r.mine.map((x) => [x.kind, x.secs, x.media?.w, x.media?.h, x.media?.bytes]) }); a.end('ok'); }); return; }
  if (q.url === '/__shot/call') { (async () => { const c = await saud.post('/api/calls', { to: r.user.id, video: true }); say({ call: c }); const f = path.join(out, 'call.json'); fs.writeFileSync(f, JSON.stringify({ 'Simulator Target Bundle': 'org.duckdns.blinkchat', aps: { alert: { title: 'سعود', body: 'مكالمة فيديو واردة' }, sound: 'ring-classic.wav', category: 'CALL', badge: 3 }, link: '/call/' + c.call })); execFile('xcrun', ['simctl', 'push', device, 'org.duckdns.blinkchat', f], (e, x, y) => say({ pushed: e ? String(e) + y : 'yes' })); a.end('ok'); })(); return; }
  if (q.url === '/__shot/calls') { say({ heard: saud.events.filter((e) => e.t === 'call').map((e) => e.what), subs: 0 }); a.end('ok'); return; }
  const m = /^\/__shot\/([\w-]+)$/.exec(q.url); if (m) { execFile('xcrun', ['simctl', 'io', device, 'screenshot', '--type=jpeg', path.join(out, m[1] + '.jpg')], { timeout: 60e3 }, (e) => { if (e) a.statusCode = 500; a.end(e ? String(e) : 'ok'); }); return; }
  const p = http.request({ host: '127.0.0.1', port: s.port, path: q.url, method: q.method, headers: q.headers }, (x) => { a.writeHead(x.statusCode, x.headers); x.pipe(a); }); p.on('error', () => a.destroy()); q.pipe(p); a.on('close', () => p.destroy());
}).listen(PORT, '127.0.0.1', () => { fs.writeFileSync(path.join(out, 'ready.json'), JSON.stringify({ url: url + '/', cookie: owner.cookie })); console.log('ready', url); });
