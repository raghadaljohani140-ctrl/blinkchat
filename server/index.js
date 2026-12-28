import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import zlib from 'node:zlib';
import { ROOT, VERSION, cfg } from './config.js';
import { db, one, run } from './db.js';
import { createServer, setHooks } from './lib/http.js';
import { can, hashPass, makeCode, readSession } from './lib/auth.js';
import { S, load } from './lib/settings.js';
import { closeAll } from './lib/live.js';
import { makeBackup } from './lib/backup.js';
import { clearHalfUploads } from './lib/media.js';
import { owner } from './lib/people.js';
import { pushTest } from './lib/push.js';
import * as store from './lib/store.js';
import { log } from './lib/util.js';
import { createUser, setupCode } from './routes/auth.js';
import './routes/social.js';
import './routes/chats.js';
import './routes/stories.js';
import './routes/sounds.js';
import './routes/play.js';
import { plant } from './lib/sounds.js';
import { hello, hostUp } from './lib/host.js';
import './routes/places.js';
import './routes/ads.js';
import { door } from './routes/door.js';
import './routes/admin.js';
import './routes/earn.js';
import './routes/prize.js';
import './routes/lamma.js';
import './routes/guard.js';
import './routes/buddy.js';
import { startJobs } from './jobs.js';
import { resume } from './lib/guard.js';
import { goOn } from './lib/pack.js';

load(); plant();
const PUB = path.join(ROOT, 'public');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff': 'font/woff', '.mjs': 'text/javascript; charset=utf-8', '.wasm': 'application/wasm', '.webp': 'image/webp', '.webmanifest': 'application/manifest+json', '.json': 'application/json', '.txt': 'text/plain; charset=utf-8', '.ico': 'image/x-icon' };
const files = new Map();
(function walk(dir, base) { for (const e of fs.readdirSync(dir, { withFileTypes: true })) { const p = path.join(dir, e.name), u = `${base}/${e.name}`; if (e.isDirectory()) walk(p, u); else if (e.name.endsWith('.br')) { /* squeezed already, and too large to do it here: the face filters */ const br = fs.readFileSync(p), n = u.slice(0, -3); files.set(n, { br, type: TYPES[path.extname(n)] || 'application/octet-stream', tag: `"${crypto.createHash('sha1').update(br).digest('base64url')}"` }); } else { const body = fs.readFileSync(p), type = TYPES[path.extname(e.name)] || 'application/octet-stream', small = /text|json|svg|manifest/.test(type) && body.length > 1000; files.set(u, { body, type, tag: `"${crypto.createHash('sha1').update(body).digest('base64url')}"`, br: small ? zlib.brotliCompressSync(body, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 9 } }) : null, gz: small ? zlib.gzipSync(body) : null }); } } }(PUB, ''));

// Where the heavy files live in a store (lib/store.js), a page is told in itself that it may load from there (web/src/shared/api.js). One that a phone kept from before does not say so, and goes on asking here
const fars = new Map();
function told(f) {
  const o = store.origin(); if (!o) return f; const k = f.tag + o; let x = fars.get(k); if (x) return x;
  const body = Buffer.from(f.body.toString('utf8').replace('</head>', `<meta name="far" content="1"><link rel="preconnect" href="${o}"></head>`)); x = { ...f, body, tag: `"${crypto.createHash('sha1').update(body).digest('base64url')}"`, br: zlib.brotliCompressSync(body), gz: zlib.gzipSync(body) }; if (fars.size > 8) fars.clear(); fars.set(k, x); return x;
}
const tiles = () => { try { return new URL(load().map.tiles.replace(/\{s\}/, '*').replace(/\{.\}/g, '0')).origin.replace('%2A', '*'); } catch { return ''; } };
const csp = () => `default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data: ${tiles()} ${store.origin()}; media-src 'self' blob: ${store.origin()}; font-src 'self'; connect-src 'self'; manifest-src 'self'; worker-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`;
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// a shared link shows a name and picture in WhatsApp; only things that are public anyway
function preview(p) {
  const d = door(p), base = cfg.siteUrl; if (!d) return null;
  if (d.kind === 'user') return { title: `${d.user.name} على BLINKCHAT`, text: d.text || `أضف ${d.user.username} على بلينك شات`, img: d.user.avatar && `${base}/media/${d.user.avatar}` };
  if (d.kind === 'lamma') return { title: `لمّة «${d.lamma.name}»`, text: d.text, img: d.user.avatar && `${base}/media/${d.user.avatar}` };
  if (d.kind === 'place') return { title: `${d.place.name} · BLINK PLACES`, text: d.text, img: d.place.cover && `${base}/media/${d.place.cover}` };
  return { title: `${d.user.name} على BLINKCHAT`, text: d.text || 'شاهد البلينكس', img: d.pic && base + d.pic };
}
// the iPhone asks here which links open in the app instead of the browser. «web=1» stays in the browser. Known once the Team ID is in the panel
const links = () => { const t = S().apple.teamId; return t ? JSON.stringify({ applinks: { details: [{ appIDs: [`${t}.${cfg.apnsTopic}`], components: [{ '/': '*', '?': { web: '1' }, exclude: true }, { '/': '/u/*' }, { '/': '/s/*' }, { '/': '/p/*' }] }] } }) : null; };
function site(req, res, url) {
  if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405); return res.end(); }
  if (url.pathname === '/healthz') { const ok = !!one('SELECT 1 x'); res.writeHead(ok ? 200 : 500, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); return res.end(JSON.stringify({ ok, version: VERSION })); }
  if (url.pathname === '/.well-known/apple-app-site-association') { const b = links(); res.writeHead(b ? 200 : 503, { 'Content-Type': 'application/json', ...(b ? { 'Cache-Control': 'public, max-age=3600' } : { 'Cache-Control': 'no-store', 'Retry-After': '3600' }) }); return res.end(b || '{}'); } // 503 and not 404: Apple comes back for it
  let p; try { p = decodeURIComponent(url.pathname); } catch { p = '/'; }
  let f = files.get(p), page = false;
  if (!f || p.endsWith('.html')) { if (/\.[a-z0-9]{2,11}$/i.test(p) && !p.startsWith('/u/')) { res.writeHead(404, { 'Content-Type': 'text/plain' }); return res.end('404'); } f = files.get(/^\/admin(\/|$)/.test(p) ? '/admin.html' : '/index.html'); page = true; f = told(f); }
  const h = { 'Content-Type': f.type, ETag: f.tag, 'Cache-Control': page || /^\/(sw\.js|manifest)/.test(p) ? 'no-cache' : /-[A-Z0-9]{8}\.|^\/(face|look|wear|fx|figure)\/\d/.test(p) ? 'public, max-age=31536000, immutable' : 'public, max-age=86400', Vary: 'Accept-Encoding' };
  if (page) h['Content-Security-Policy'] = csp();
  const pv = page && preview(p);
  if (pv) { const b = Buffer.from(f.body.toString('utf8').replace('<title>BLINKCHAT</title>', `<title>${esc(pv.title)}</title>`).replace(/<meta property="og:title"[^>]*>/, `<meta property="og:title" content="${esc(pv.title)}">`).replace(/<meta property="og:description"[^>]*>/, `<meta property="og:description" content="${esc(pv.text)}">`).replace(/<meta property="og:image"[^>]*>/, pv.img ? `<meta property="og:image" content="${esc(pv.img)}">` : '')); delete h.ETag; h['Content-Length'] = b.length; res.writeHead(200, h); return res.end(req.method === 'HEAD' ? undefined : b); }
  if (req.headers['if-none-match'] === f.tag) { res.writeHead(304, h); return res.end(); }
  const ae = String(req.headers['accept-encoding'] || ''); let body = f.body;
  if (f.br && /\bbr\b/.test(ae)) { body = f.br; h['Content-Encoding'] = 'br'; } else if (f.gz && /\bgzip\b/.test(ae)) { body = f.gz; h['Content-Encoding'] = 'gzip'; } else if (!body) body = zlib.brotliDecompressSync(f.br); // hardly anybody
  h['Content-Length'] = body.length; res.writeHead(200, h); return res.end(req.method === 'HEAD' ? undefined : body);
}
setHooks({ session: readSession, can, fallback: site });

// Commands for whoever has the server in hand; they run beside the live app (see server.sh)
const cmd = process.argv[2];
if (cmd === 'setup-code') { const c = setupCode(); console.log(c ? `رمز الإعداد: ${c}` : 'حساب المالك موجود، لا تحتاج إلى رمز.'); process.exit(0); }
if (cmd === 'owner-code') { // the owner forgot the password or lost the phone with the authenticator app
  const o = owner(); if (!o) { console.log('لا يوجد حساب مالك حتى الآن.'); process.exit(1); }
  run('UPDATE users SET totp=NULL, totp_on=0 WHERE id=?', o.id); console.log(`owner ${o.username}\ncode ${makeCode(o.id, 'reset', null, 60)}`); process.exit(0);
}
if (cmd === 'backup') { console.log(`backups/${(await makeBackup(load().keep.backups)).name}`); process.exit(0); }
if (cmd === 'push-test') { // to every phone of one person: the owner, if nobody is named
  const n = String(process.argv[3] || '').replace(/^@/, '').toLowerCase(), u = n ? one('SELECT id,username FROM users WHERE ukey=?', n) : owner();
  if (!u) { console.log(n ? `There is no account called ${n}.` : 'There is no owner account yet.'); process.exit(1); }
  setInterval(() => {}, 1000); /* the line to Apple does not keep a process alive by itself */ const r = await pushTest(u.id); console.log(r.length ? r.map((x) => `${u.username}, ${x}`).join('\n') : `${u.username} has no phone with notifications on. Turn them on in the app: Settings, Notifications.`); process.exit(r.some((x) => x.endsWith(': sent')) ? 0 : 1);
}
if (cmd === 'reviewer') { // an account for Apple's reviewer: made once, and each time this is asked for it gets a new password
  if (!owner()) { console.log('There is no owner account yet.'); process.exit(1); } const abc = 'abcdefghjkmnpqrstuvwxyz23456789', pass = Array.from({ length: 11 }, (_, i) => (i === 5 ? '-' : abc[crypto.randomInt(abc.length)])).join(''), hash = await hashPass(pass), had = one("SELECT id FROM users WHERE ukey='apple.review'");
  if (had) { run("UPDATE users SET pass=?, state='active' WHERE id=?", hash, had.id); run('DELETE FROM sessions WHERE user=?', had.id); run('DELETE FROM saved WHERE user=?', had.id); run('DELETE FROM facekeys WHERE user=?', had.id); } else createUser({ username: 'apple.review', name: 'Apple Review', email: null, pass: hash, birth: '1990-01-01', gender: '', city: 'الرياض' });
  console.log(`user apple.review\npassword ${pass}`); process.exit(0);
}
if (cmd) { console.error('setup-code | owner-code | backup | push-test | reviewer'); process.exit(2); }

clearHalfUploads();
try { if (hostUp()) hello(owner().id); } catch (e) { log('ERROR hello', e?.stack || e); } // the owner has what everybody finds after signing up
const server = createServer();
server.listen(cfg.port, cfg.host, () => { log(`BLINKCHAT ${VERSION} listening on ${cfg.host}:${cfg.port}`); startJobs(); resume(); goOn(); });
let stopping = false;
for (const s of ['SIGTERM', 'SIGINT']) process.on(s, () => { if (stopping) return; stopping = true; log('stopping'); closeAll(); server.close(() => { try { db.exec('PRAGMA wal_checkpoint(TRUNCATE)'); db.close(); } catch { /* closing anyway */ } process.exit(0); }); server.closeIdleConnections(); setTimeout(() => process.exit(0), 8000).unref(); });
process.on('unhandledRejection', (e) => log('REJECTION', e?.stack || e));
