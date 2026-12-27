import { spawn } from 'node:child_process';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import net from 'node:net';
import { fileURLToPath } from 'node:url';
export const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const freePort = () => new Promise((ok) => { const s = net.createServer().listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => ok(p)); }); });
export async function startServer(env = {}, dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bct-'))) {
  const port = await freePort();
  const p = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', path.join(ROOT, 'server/index.js')], { env: { ...process.env, DATA_DIR: dir, PORT: String(port), HOST: '127.0.0.1', COOKIE_SECURE: '0', SITE_URL: `http://127.0.0.1:${port}`, JOBS_START_MS: '100000000', BLINK_SECS: '0', BLINK_PHOTOS: '1', ...env }, stdio: ['ignore', 'pipe', 'pipe'] });
  let out = ''; p.stdout.on('data', (d) => (out += d)); p.stderr.on('data', (d) => (out += d));
  for (let i = 0; i < 600 && !out.includes('listening'); i++) await new Promise((r) => setTimeout(r, 50));
  if (!out.includes('listening')) throw new Error('server did not start:\n' + out);
  const base = `http://127.0.0.1:${port}`;
  const run = (args) => new Promise((ok) => { const c = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', path.join(ROOT, 'server/index.js'), ...args], { env: { ...process.env, DATA_DIR: dir, ...env } }); let o = ''; c.stdout.on('data', (d) => (o += d)); c.on('close', () => ok(o)); });
  return { base, port, dir, log: () => out, run, stop: () => new Promise((ok) => { if (p.exitCode !== null || p.signalCode) return ok(); p.on('close', ok); p.kill('SIGTERM'); }), wipe: () => fs.rmSync(dir, { recursive: true, force: true }) };
}
export class Client {
  constructor(base) { this.base = base; this.cookie = ''; this.events = []; }
  async raw(method, url, body, headers = {}) {
    const jar = [this.cookie, this.lang && 'lang=' + this.lang, this.phone, url.startsWith('/api/auth/') && this.kept].filter(Boolean).join('; '), r = await fetch(this.base + url, { method, redirect: 'manual', headers: { ...(jar ? { cookie: jar } : {}), ...(method === 'GET' ? {} : { 'x-blink': '1' }), ...headers }, body });
    for (const x of r.headers.getSetCookie()) { const v = x.split(';')[0], w = v.endsWith('=') ? '' : v; if (v.startsWith('bcs=')) { this.kept = w; this.keptAs = x; } else if (v.startsWith('bp=')) this.phone = w; else this.cookie = w; } return r; // kept: the accounts that a phone keeps after signing out
  }
  async call(method, url, body) { const r = await this.raw(method, url, body === undefined ? undefined : JSON.stringify(body), { 'content-type': 'application/json' }); const j = await r.json().catch(() => null); return { status: r.status, ...j }; }
  get(u) { return this.call('GET', u); } post(u, b = {}) { return this.call('POST', u, b); } patch(u, b) { return this.call('PATCH', u, b); } del(u, b) { return this.call('DELETE', u, b); }
  async ok(p) { const r = await p; if (r.status !== 200) throw new Error(`expected 200, got ${r.status} ${r.error} ${r.message}`); return r; }
  async upload(buf, kind = 'image', q = '') { const r = await this.raw('POST', `/api/media?kind=${kind}${q}`, buf, { 'content-type': 'application/octet-stream' }); return { status: r.status, ...(await r.json()) }; }
  async listen() { this.ac = new AbortController(); const r = await fetch(this.base + '/api/events', { headers: { cookie: this.cookie }, signal: this.ac.signal }); (async () => { let b = ''; const d = new TextDecoder(); try { for await (const c of r.body) { b += d.decode(c, { stream: true }); let i; while ((i = b.indexOf('\n\n')) >= 0) { const l = b.slice(0, i); b = b.slice(i + 2); if (l.startsWith('data: ')) this.events.push(JSON.parse(l.slice(6))); } } } catch { /* closed */ } })(); await new Promise((r2) => setTimeout(r2, 60)); }
  async wait(fn, ms = 2000) { const t = Date.now(); for (;;) { const e = this.events.find(fn); if (e) return e; if (Date.now() - t > ms) throw new Error('event did not arrive; got ' + JSON.stringify(this.events.map((x) => x.t + ':' + (x.what || '')))); await new Promise((r) => setTimeout(r, 20)); } }
  close() { this.ac?.abort(); }
}
let n = 0;
export async function join(base, username, extra = {}) { const c = new Client(base); n++; const r = await c.post('/api/auth/register', { name: username, email: `${username.toLowerCase()}@example.com`, phone: `05${String(10000000 + n)}`, birth: '1995-06-29', gender: 'm', username, pass: 'secret-pass-1', terms: true, city: 'المدينة المنورة', ...extra }); if (r.status !== 200) throw new Error(`join ${username}: ${r.status} ${r.message}`); c.id = r.user.id; c.user = r.user; return c; }
export async function befriend(a, b) { await a.ok(a.post(`/api/friends/${b.id}`, { sure: true })); return (await b.ok(b.post(`/api/friends/${a.id}/accept`))).conv; }
// the smallest honest JPEG: 8×8 grey, with an EXIF block that must not survive the upload
export function jpeg({ exif = true } = {}) {
  const base = Buffer.from('/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAAIAAgBAREA/8QAFQABAQAAAAAAAAAAAAAAAAAAAAf/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/9oACAEBAAA/AL+AAAAAAAAAAAAA/9k=', 'base64');
  if (!exif) return base; const body = Buffer.from('Exif\0\0GPS 24.4672N 39.6111E SECRET-LOCATION'), h = Buffer.alloc(4); h.writeUInt16BE(0xffe1, 0); h.writeUInt16BE(body.length + 2, 2); return Buffer.concat([base.subarray(0, 2), h, body, base.subarray(2)]);
}
const box = (t, ...b) => { const d = Buffer.concat(b), h = Buffer.alloc(8); h.writeUInt32BE(d.length + 8); h.write(t, 4, 'latin1'); return Buffer.concat([h, d]); };
export const mp4 = () => Buffer.concat([box('ftyp', Buffer.from('isommp42')), box('moov', box('udta', Buffer.from('\u00a9xyz +24.4672+039.6111/', 'latin1'))), box('mdat', Buffer.alloc(3000, 7))]);
