// For ios/build.sh check: BLINKCHAT with demo content for the app on the simulator, behind a small door that also takes pictures of the
// simulator when the page asks (/__shot/NAME), so every picture is taken exactly when the step it shows is done.
//   node ios/trial.mjs DEVICE FOLDER
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { execFileSync } from 'node:child_process';
import { Client, befriend, join, startServer } from '../tests/helper.mjs';
const [, , device, out] = process.argv, PORT = 8123, url = `http://127.0.0.1:${PORT}`;
const s = await startServer({ SITE_URL: url, SIGNUPS_PER_HOUR: '1000', JOBS_START_MS: '' }), code = (await s.run(['setup-code'])).match(/\d{6}/)[0], owner = new Client(s.base); owner.headers = { origin: url };
const r = await owner.post('/api/setup', { code, name: 'أحمد', username: 'ahmed', contact: '0500000001', pass: 'owner-pass-123', demo: true }); if (r.status !== 200) throw new Error(JSON.stringify(r));
http.createServer((q, a) => {
  const m = /^\/__shot\/([\w-]+)$/.exec(q.url); if (m) { try { execFileSync('xcrun', ['simctl', 'io', device, 'screenshot', '--type=jpeg', path.join(out, m[1] + '.jpg')], { timeout: 60e3, stdio: 'ignore' }); a.end('ok'); } catch (e) { a.statusCode = 500; a.end(String(e)); } return; }
  if (q.url === '/__file/trial.mp4') { a.writeHead(200, { 'content-type': 'video/mp4' }); a.end(fs.readFileSync(new URL('trial.mp4', import.meta.url))); return; }
  if (q.url === '/__note') { let b = ''; q.on('data', (d) => { b += d; }); q.on('end', () => { fs.appendFileSync(path.join(out, 'notes.txt'), b + '\n'); a.end('ok'); }); return; }
  const p = http.request({ host: '127.0.0.1', port: s.port, path: q.url, method: q.method, headers: q.headers }, (x) => { a.writeHead(x.statusCode, x.headers); x.pipe(a); }); p.on('error', () => a.destroy()); q.pipe(p); a.on('close', () => p.destroy());
}).listen(PORT, '127.0.0.1', () => { fs.writeFileSync(path.join(out, 'ready.json'), JSON.stringify({ url: url + '/', cookie: owner.cookie })); console.log('ready', url); });
