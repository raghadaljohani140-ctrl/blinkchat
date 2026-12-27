// A small router on node:http: JSON in, JSON out, one place for sign-in, permissions, switches and limits.
import http from 'node:http';
import net from 'node:net';
import zlib from 'node:zlib';
import { cfg } from '../config.js';
import { Fail, fail, log, now, numbered } from './util.js';
import { S } from './settings.js';
import { inLang, phoneLang, say } from './lang.js';

const routes = [];
export function route(method, path, opts, handler) {
  if (typeof opts === 'function') { handler = opts; opts = {}; }
  const names = [];
  const re = new RegExp('^' + path.replace(/[.]/g, '\\.').replace(/:(\w+)/g, (_, n) => { names.push(n); return '([^/]+)'; }) + '$');
  routes.push({ method, re, names, opts, handler, path });
}
export const GET = (p, o, h) => route('GET', p, o, h);
export const POST = (p, o, h) => route('POST', p, o, h);
export const PATCH = (p, o, h) => route('PATCH', p, o, h);
export const DEL = (p, o, h) => route('DELETE', p, o, h);

// ---- limits: a fixed window per key, kept in memory
const windows = new Map();
export function hit(key, max, secs) {
  const t = now(); let w = windows.get(key);
  if (!w || w.until <= t) { w = { n: 0, until: t + secs * 1000 }; windows.set(key, w); }
  w.n++;
  return w.n <= max ? 0 : Math.ceil((w.until - t) / 1000);
}
export function limit(key, max, secs, message) {
  const wait = hit(key, max, secs);
  if (wait) fail(429, 'slow_down', message || `محاولات كثيرة. حاول بعد ${wait > 90 ? numbered(Math.ceil(wait / 60), 'دقيقة واحدة', 'دقيقتين', 'دقائق', 'دقيقة') : numbered(wait, 'ثانية واحدة', 'ثانيتين', 'ثوانٍ', 'ثانية')}.`, { wait });
}
export const forget = (key) => windows.delete(key);
setInterval(() => { const t = now(); for (const [k, w] of windows) if (w.until <= t) windows.delete(k); }, 60e3).unref();

// ---- the visitor's real address: only the web server in front (a private address) may tell us
const priv = new net.BlockList();
priv.addSubnet('10.0.0.0', 8); priv.addSubnet('172.16.0.0', 12); priv.addSubnet('192.168.0.0', 16); priv.addSubnet('127.0.0.0', 8);
priv.addSubnet('fc00::', 7, 'ipv6'); priv.addAddress('::1', 'ipv6');
export function clientIp(req) {
  let ip = (req.socket.remoteAddress || '').replace(/^::ffff:/, '');
  if (net.isIP(ip) && priv.check(ip, net.isIPv6(ip) ? 'ipv6' : 'ipv4')) {
    const last = String(req.headers['x-forwarded-for'] || '').split(',').pop().trim().replace(/^::ffff:/, '');
    if (net.isIP(last)) ip = last;
  }
  return ip;
}

export function readBody(req, max) {
  return new Promise((ok, no) => {
    const size = Number(req.headers['content-length'] || 0);
    if (size > max) { req.resume(); return no(new Fail(413, 'too_big', 'الطلب كبير')); }
    const parts = []; let n = 0;
    req.on('data', (c) => { n += c.length; if (n > max) { no(new Fail(413, 'too_big', 'الطلب كبير')); req.destroy(); } else parts.push(c); });
    req.on('end', () => ok(Buffer.concat(parts)));
    req.on('error', no); req.on('aborted', () => no(new Fail(400, 'aborted', 'انقطع الطلب')));
  });
}

const SEC = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(self), microphone=(self), geolocation=(self), payment=(), usb=()',
  'Cross-Origin-Opener-Policy': 'same-origin',
};
export function secure(res) {
  for (const [k, v] of Object.entries(SEC)) res.setHeader(k, v);
  if (cfg.cookieSecure) res.setHeader('Strict-Transport-Security', 'max-age=31536000');
}
export function send(res, status, body, headers = {}) {
  if (res.headersSent) return;
  const b = Buffer.from(JSON.stringify(body)), h = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', Vary: 'Accept-Encoding', ...headers };
  const go = (x, how) => { if (res.headersSent || res.destroyed) return; res.writeHead(status, { ...h, ...how, 'Content-Length': x.length }); res.end(x); };
  // the lists shrink to a fifth on their way: on a phone network that is what one waits for
  if (b.length > 1200 && /\bgzip\b/.test(res.req?.headers['accept-encoding'] || '')) zlib.gzip(b, { level: 4 }, (e, z) => (e ? go(b) : go(z, { 'Content-Encoding': 'gzip' }))); else go(b);
}

export const stats = { started: now(), requests: 0, errors: 0, times: [], lastErrors: [] };
export const avgTime = () => (stats.times.length ? Math.round(stats.times.reduce((a, b) => a + b, 0) / stats.times.length * 10) / 10 : 0);

// The site only answers its own pages: a request that changes something must carry our header, and an Origin (when sent) must be ours.
function ownPage(req) {
  if (req.headers['x-blink'] !== '1') return false;
  const o = req.headers.origin;
  if (!o || o === 'null') return !o;
  try { return new URL(o).host === req.headers.host || (cfg.siteUrl && o === cfg.siteUrl); } catch { return false; }
}

let hooks = { session: () => null, can: () => false, fallback: null };
export const setHooks = (h) => { hooks = { ...hooks, ...h }; };

const OFF = { play: 'الألعاب متوقفة مؤقتًا', signup: 'التسجيل متوقف مؤقتًا', explore: 'صفحة «بلينك» متوقفة مؤقتًا', stories: 'البلينكسات متوقفة مؤقتًا', snaps: 'اللقطات متوقفة مؤقتًا', chat: 'المحادثات متوقفة مؤقتًا', calls: 'المكالمات متوقفة مؤقتًا',
  map: 'الخريطة متوقفة مؤقتًا', places: 'الأماكن متوقفة مؤقتًا', ads: 'الإعلانات متوقفة مؤقتًا', comments: 'التعليقات متوقفة مؤقتًا', games: 'الألعاب متوقفة مؤقتًا' };

async function handle(req, res) {
  const t0 = performance.now();
  secure(res);
  const url = new URL(req.url, 'http://x');
  const path = url.pathname;
  if (!path.startsWith('/api/') && !path.startsWith('/media/')) return hooks.fallback(req, res, url);
  stats.requests++;
  const method = req.method === 'HEAD' ? 'GET' : req.method;
  let r = null, m = null, l = phoneLang(req);
  for (const x of routes) if (x.method === method && (m = x.re.exec(path))) { r = x; break; }
  try {
    if (!r) fail(404, 'not_found', 'غير موجود');
    const o = r.opts; if (o.admin) l = 'ar'; // the owner's panel is in Arabic
    if (method !== 'GET' && !ownPage(req)) fail(403, 'bad_origin', 'الطلب مرفوض');
    const ctx = { req, res, url, query: Object.fromEntries(url.searchParams), ip: clientIp(req), params: {} };
    r.names.forEach((n, i) => { try { ctx.params[n] = decodeURIComponent(m[i + 1]); } catch { fail(400, 'bad_input', 'رابط غير صحيح'); } });
    const s = hooks.session(ctx);
    ctx.session = s?.session || null; ctx.user = s?.user || null; ctx.me = ctx.user?.id || 0;
    if (o.auth !== false && !ctx.user) fail(401, 'signin', 'سجّل دخولك أولًا');
    if (o.admin) {
      if (!ctx.user?.admin_role) fail(403, 'denied', 'هذه الصفحة للإدارة فقط');
      if (o.fresh !== false && ctx.session.admin_until < now()) fail(403, 'admin_signin', 'أكّد كلمة المرور للدخول إلى لوحة الإدارة');
      if (o.admin !== 'any' && !hooks.can(ctx.user, o.admin)) fail(403, 'denied', 'لا تملك صلاحية لهذا القسم');
    } else if (S().maintenance.on && !o.always && !ctx.user?.admin_role) fail(503, 'maintenance', S().maintenance.message);
    if (o.flag && !S().flags[o.flag] && !ctx.user?.admin_role) fail(503, 'off', OFF[o.flag] || 'الميزة متوقفة مؤقتًا');
    if (o.limit) limit(`${r.method}${r.path}|${ctx.me || ctx.ip}`, o.limit[0], o.limit[1]);
    else if (method !== 'GET') limit(`w|${ctx.me || ctx.ip}`, 240, 60);
    if (method !== 'GET' && !o.raw) {
      const buf = await readBody(req, o.max || 128 * 1024);
      if (buf.length) { try { ctx.body = JSON.parse(buf.toString('utf8')); } catch { fail(400, 'bad_input', 'الطلب غير مفهوم'); } }
      if (!ctx.body || typeof ctx.body !== 'object' || Array.isArray(ctx.body)) ctx.body = {};
    }
    const out = await inLang(l, () => r.handler(ctx));
    if (out !== undefined && !res.headersSent) send(res, 200, out);
  } catch (e) {
    if (e instanceof Fail) {
      if (!res.headersSent) send(res, e.status, { error: e.code, message: say(e.message, l), ...(e.extra || {}) }, e.status === 429 && e.extra?.wait ? { 'Retry-After': String(e.extra.wait) } : {});
      else res.destroy();
    } else {
      stats.errors++; stats.lastErrors.unshift({ at: now(), path: `${req.method} ${r ? r.path : path}`, message: String(e?.message || e).slice(0, 200) }); stats.lastErrors.length = Math.min(20, stats.lastErrors.length);
      log('ERROR', req.method, r ? r.path : path, e?.stack || e);
      if (!res.headersSent) send(res, 500, { error: 'server', message: say('حدث خطأ لدينا. حاول مرة أخرى.', l) }); else res.destroy();
    }
  } finally {
    if (!r?.opts.stream) { stats.times.push(performance.now() - t0); if (stats.times.length > 300) stats.times.shift(); }
  }
}
export function createServer() {
  const s = http.createServer((req, res) => { handle(req, res).catch((e) => { log('ERROR', e?.stack || e); try { res.destroy(); } catch { /* gone */ } }); });
  s.requestTimeout = 10 * 60e3; s.headersTimeout = 30e3; s.keepAliveTimeout = 75e3;
  return s;
}
