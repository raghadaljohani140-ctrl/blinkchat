// For ios/build.sh check: BLINKCHAT with demo content for the app on the simulator, behind a small door that also takes pictures of the
// simulator when the page asks (/__shot/NAME), so every picture is taken exactly when the step it shows is done.
//   node ios/trial.mjs DEVICE FOLDER
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { execFile } from 'node:child_process';
import { Client, befriend, join, startServer } from '../tests/helper.mjs';
const [, , device, out] = process.argv, PORT = 8123, url = `http://127.0.0.1:${PORT}`;
const s = await startServer({ SITE_URL: url, SIGNUPS_PER_HOUR: '1000', JOBS_START_MS: '' }), code = (await s.run(['setup-code'])).match(/\d{6}/)[0], owner = new Client(s.base); owner.headers = { origin: url };
const r = await owner.post('/api/setup', { code, name: 'أحمد', username: 'ahmed', contact: '0500000001', pass: 'owner-pass-123', demo: true }); if (r.status !== 200) throw new Error(JSON.stringify(r)); owner.id = r.user.id;
await owner.patch('/api/me', { open: true }); await owner.patch('/api/me/prefs', { privacy: { story: 'public' } }); const saud = await join(s.base, 'saudcall', { name: 'سعود' }); await befriend(owner, saud); await saud.listen();
let places = {}, films = 0;
http.createServer((q, a) => {
  if (q.url === '/__note') { let b = ''; q.on('data', (d) => (b += d)).on('end', () => { fs.appendFileSync(path.join(out, 'notes.log'), b + '\n'); a.end('ok'); }); return; }
  if (q.url === '/__here') { let b = ''; q.on('data', (d) => (b += d)).on('end', () => { try { places = JSON.parse(b); } catch { /* half a line */ } a.end('ok'); }); return; }
  if (q.url.startsWith('/__where')) { const l = new URL(q.url, url).searchParams.get('l') || '', k = l in places ? l : l.endsWith('*') ? Object.keys(places).find((x) => x.startsWith(l.slice(0, -1))) : ''; a.end(k ? places[k].join(' ') : ''); return; }
  const say = (o) => fs.appendFileSync(path.join(out, 'notes.log'), 'SAY ' + JSON.stringify(o) + '\n');
  if (q.url === '/__shot/story') { (async () => { const l = (await owner.get('/api/stories')).mine; say({ story: l.map((x) => ({ id: x.id, kind: x.kind, secs: x.secs, m: x.media, sound: x.sound })) }); const v = l.at(-1); if (v?.kind === 'video') { const f = await fetch(s.base + '/media/' + v.media.id, { headers: { cookie: owner.cookie } }); fs.writeFileSync(path.join(out, `film-${++films}.mp4`), Buffer.from(await f.arrayBuffer())); } else if (v) { const f = await fetch(s.base + '/media/' + v.media.id, { headers: { cookie: owner.cookie } }); fs.writeFileSync(path.join(out, `sent-${++films}.jpg`), Buffer.from(await f.arrayBuffer())); } a.end('ok'); })().catch((e) => { say({ bad: String(e) }); a.end('bad'); }); return; }
  if (q.url === '/__shot/call') { (async () => { const c = await saud.post('/api/calls', { to: r.user.id, video: true }); say({ call: c }); const f = path.join(out, 'call.json'); fs.writeFileSync(f, JSON.stringify({ 'Simulator Target Bundle': 'org.duckdns.blinkchat', aps: { alert: { title: 'سعود', body: 'مكالمة فيديو واردة' }, sound: 'ring-classic.wav', category: 'CALL', badge: 3 }, link: '/call/' + c.call })); execFile('xcrun', ['simctl', 'push', device, 'org.duckdns.blinkchat', f], (e, x, y) => say({ pushed: e ? String(e) + y : 'yes' })); a.end('ok'); })(); return; }
  if (q.url === '/__shot/calls') { say({ heard: saud.events.filter((e) => e.t === 'call').map((e) => e.what), subs: 0 }); a.end('ok'); return; }
  const m = /^\/__shot\/([\w-]+)$/.exec(q.url); if (m) { execFile('xcrun', ['simctl', 'io', device, 'screenshot', '--type=jpeg', path.join(out, m[1] + '.jpg')], { timeout: 60e3 }, (e) => { if (e) a.statusCode = 500; a.end(e ? String(e) : 'ok'); }); return; }
  if (q.url === '/__probe.js') { a.setHeader('content-type', 'text/javascript'); a.end(fs.readFileSync(new URL('./Fingers/probe.js', import.meta.url))); return; }
  if (q.url === '/__done') { a.end(fs.existsSync(path.join(out, 'done')) ? 'yes' : 'no'); return; } if (q.url === '/__finish') { fs.writeFileSync(path.join(out, 'done'), ''); a.end('ok'); return; }
  const h = { ...q.headers }, page = /text\/html/.test(h.accept || '') && !/\bblink_/.test(h.cookie || '') && !h.cookie; if (!h.cookie) h.cookie = owner.cookie; if (page) { h['accept-encoding'] = 'identity'; delete h['if-none-match']; delete h['if-modified-since']; }
  const p = http.request({ host: '127.0.0.1', port: s.port, path: q.url, method: q.method, headers: h }, (x) => {
    if (!page || !/text\/html/.test(x.headers['content-type'] || '')) { a.writeHead(x.statusCode, x.headers); x.pipe(a); return; }
    let b = ''; x.setEncoding('utf8'); x.on('data', (d) => (b += d)).on('end', () => { const o = { ...x.headers }; delete o['content-length']; delete o.etag; a.writeHead(x.statusCode, { ...o, 'cache-control': 'no-store' }); a.end(b.replace('content="BLINKCHAT">', 'content="BlinkWeb">').replace(/<link rel="manifest"[^>]*>/, '').replace('</head>', '<script src="/__probe.js" defer></script></head>')); });
  }); p.on('error', () => a.destroy()); q.pipe(p); a.on('close', () => p.destroy());
}).listen(PORT, '127.0.0.1', () => { fs.writeFileSync(path.join(out, 'ready.json'), JSON.stringify({ url: url + '/', cookie: owner.cookie })); console.log('ready', url); });
