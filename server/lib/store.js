// Where the heavy files live once the owner has opened a store for them: Cloudflare R2, or any other that speaks S3. The phone fetches them from there, so the
// server neither fills up nor sends them. A file is always received here first, checked and cleaned (media.js); then it goes over, what the store says
// about it is compared, and only then does the copy here go. Switched off, everything comes back. Snaps, voice notes and the pictures of a chat stay here: they
// are small, or gone within a day. Nothing but Node's own crypto and https.
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import path from 'node:path';
import { cfg } from '../config.js';
import { all, one, run, tx, val } from '../db.js';
import { DAY, HOUR, Fail, log, now, rid } from './util.js';
import { S } from './settings.js';

// ---- how S3 wants to be asked (Signature Version 4)
const sha = (d) => crypto.createHash('sha256').update(d).digest('hex'), mac = (k, d) => crypto.createHmac('sha256', k).update(d).digest();
const enc = (s) => encodeURIComponent(s).replace(/[!'()*]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase()), route = (p) => p.split('/').map(enc).join('/');
const stamp = (t) => new Date(t).toISOString().replace(/[-:]|\.\d{3}/g, ''); // 20130524T000000Z
const regionOf = (host) => (/\.r2\.cloudflarestorage\.com$/.test(host) ? 'auto' : /objectstorage\.([a-z0-9-]+)\./.exec(host)?.[1] || /^s3[.-]([a-z0-9-]+)\.amazonaws/.exec(host)?.[1] || /^([a-z0-9-]+)\.digitaloceanspaces/.exec(host)?.[1] || 'us-east-1');
const sign = (c, at, asked) => { const day = at.slice(0, 8), scope = `${day}/${c.region}/s3/aws4_request`, k = ['s3', 'aws4_request'].reduce(mac, mac(mac('AWS4' + c.key, day), c.region)); return [scope, crypto.createHmac('sha256', k).update(`AWS4-HMAC-SHA256\n${at}\n${scope}\n${sha(asked)}`).digest('hex')]; };
/** The headers that go with a request. h: more headers, all of them signed. */
export function signed(c, method, url, h = {}, t = Date.now(), body = 'UNSIGNED-PAYLOAD') {
  const at = stamp(t), all_ = { host: c.host, 'x-amz-content-sha256': body, 'x-amz-date': at, ...h }, names = Object.keys(all_).sort(), list = names.join(';');
  const [scope, sig] = sign(c, at, `${method}\n${route(url)}\n\n${names.map((n) => `${n}:${String(all_[n]).trim()}\n`).join('')}\n${list}\n${body}`);
  return { ...all_, authorization: `AWS4-HMAC-SHA256 Credential=${c.id}/${scope}, SignedHeaders=${list}, Signature=${sig}` };
}
/** An address that opens one file for whoever holds it, until it runs out. */
export function pass(c, url, secs, t = Date.now()) {
  const at = stamp(t), q = [['X-Amz-Algorithm', 'AWS4-HMAC-SHA256'], ['X-Amz-Credential', `${c.id}/${at.slice(0, 8)}/${c.region}/s3/aws4_request`], ['X-Amz-Date', at], ['X-Amz-Expires', String(secs)], ['X-Amz-SignedHeaders', 'host']].map(([k, v]) => `${k}=${enc(v)}`).join('&');
  return `${c.origin}${route(url)}?${q}&X-Amz-Signature=${sign(c, at, `GET\n${route(url)}\n${q}\nhost:${c.host}\n\nhost\nUNSIGNED-PAYLOAD`)[1]}`;
}

// ---- talking to it
const agents = { 'https:': new https.Agent({ keepAlive: true, maxSockets: 12 }), 'http:': new http.Agent({ keepAlive: true }) };
class StoreError extends Error { constructor(status, code, text) { super(`${status || ''} ${code || ''} ${text || ''}`.trim()); Object.assign(this, { status, code }); } }
function ask(c, method, id, { file, headers = {}, more = {}, text, raw } = {}) { // raw: the answer itself, to be passed on as it comes
  return new Promise((ok, no) => {
    const url = `/${c.bucket}/${id}`, u = new URL(c.origin), body = text === undefined ? null : Buffer.from(text), sum = file && crypto.createHash('md5');
    const req = (u.protocol === 'http:' ? http : https).request({ method, host: u.hostname, port: u.port || undefined, path: route(url), agent: agents[u.protocol], headers: { ...signed(c, method, url, headers), ...more, ...(body ? { 'content-length': body.length } : {}) } }, (r) => {
      if (raw && r.statusCode < 300) { ok(r); return; } const parts = []; r.on('data', (d) => parts.push(d)); r.on('error', no); r.on('end', () => {
        const t = Buffer.concat(parts); if (r.statusCode >= 300) { const x = t.toString('utf8'); no(new StoreError(r.statusCode, /<Code>([^<]+)/.exec(x)?.[1] || '', (/<Message>([^<]+)/.exec(x)?.[1] || '').slice(0, 160))); return; }
        ok({ headers: r.headers, body: t, md5: sum && sum.digest('hex') }); });
    });
    req.setTimeout(raw ? 300e3 : 60e3, () => req.destroy(new StoreError(0, 'Timeout', 'no answer for a minute'))); req.on('error', no);
    if (file) { const s = fs.createReadStream(file); s.on('data', (d) => sum.update(d)); s.on('error', (e) => { req.destroy(); no(e); }); s.pipe(req); } else req.end(body || undefined);
  });
}
async function put(c, id, file, mime) { // answers once the store has it whole
  const size = fs.statSync(file).size, r = await ask(c, 'PUT', id, { file, more: { 'content-length': size, 'content-type': mime, 'cache-control': 'private, max-age=86400' } });
  if (String(r.headers.etag || '').replace(/"/g, '') === r.md5) return; const h = await ask(c, 'HEAD', id); if (Number(h.headers['content-length']) !== size) throw new StoreError(0, 'Incomplete', `${h.headers['content-length']} of ${size}`);
}
const drop = (c, id) => ask(c, 'DELETE', id).catch((e) => { if (e.status !== 404) throw e; });

// ---- which store
const any = process.env.STORE_ANY === '1'; // the tests have one of their own on this machine
/** What somebody pasted: the address with or without the name of the bucket at its end. */
export function shape(x) {
  let u; try { u = new URL(/^https?:/.test(x.url) ? x.url : 'https://' + x.url); } catch { return null; } if (u.protocol !== 'https:' && !any) return null;
  const bucket = u.pathname.split('/').filter(Boolean)[0] || x.bucket; if (!/^[A-Za-z0-9][\w.-]{1,62}$/.test(bucket || '')) return null; return { origin: u.origin, host: u.host, bucket, region: regionOf(u.hostname), id: x.id, key: x.key };
}
let kept = '', cur = null;
export const conf = () => { const x = S().store, k = JSON.stringify(x); if (k !== kept) { kept = k; cur = x.id && x.key && x.url ? shape(x) : null; } return cur; };
const away = () => !!one('SELECT 1 FROM media WHERE away=1 LIMIT 1');
/** The address that pages must be allowed to load pictures and videos from; '' while there is no store. */
export const origin = () => { const c = conf(); return c && (S().store.on || away()) ? c.origin : ''; };
const WHY = { InvalidAccessKeyId: 'Access Key ID غير صحيح', Unauthorized: 'Access Key ID أو Secret غير صحيح', SignatureDoesNotMatch: 'Secret Access Key غير صحيح. انسخه كامل.', NoSuchBucket: 'ما لقينا bucket بهذا الاسم', AccessDenied: 'المفتاح ما له صلاحية على هذا الـ bucket. اختر Object Read & Write وقت ما تسويه.', InvalidArgument: 'فيه خانة ناقصة في المفتاح. انسخه من جديد.', RequestTimeTooSkewed: 'ساعة السيرفر غير مضبوطة' };
export const why = (e) => WHY[e?.code] || (e?.status ? `التخزين رد بخطأ ${e.status} ${e.code || ''}`.trim() : 'ما قدرنا نوصل للتخزين. تأكد من الرابط.');
/** Writes, reads and deletes a word there. Says what is wrong, or nothing. */
export async function tryOut(x) {
  const c = shape(x); if (!c) return 'رابط S3 API غير صحيح. انسخه كامل من صفحة الـ bucket.'; if (/\.r2\.cloudflarestorage\.com$/.test(c.host)) { if (c.id.length === 64 && c.key.length === 32) return 'المفتاحين مقلوبين: Access Key ID هو القصير.'; if (!/^[0-9a-f]{32}$/i.test(c.id)) return 'Access Key ID يكون 32 خانة. انسخه من جديد.'; if (!/^[0-9a-f]{64}$/i.test(c.key)) return 'Secret Access Key يكون 64 خانة. انسخه من جديد.'; }
  const id = 'try/' + rid(12), word = 'blinkchat ' + id; try { await ask(c, 'PUT', id, { text: word, more: { 'content-type': 'text/plain' } }); const r = await ask(c, 'GET', id); if (r.body.toString() !== word) return 'التخزين رجّع شي غير اللي حفظناه'; await drop(c, id); return ''; } catch (e) { log('store', String(e?.message || e)); return why(e); }
}

// ---- what goes over: every video but a snap, the pictures of blinks and memories, and the sounds people added
const FIT = `m.away=0 AND m.owner IS NOT NULL AND m.size>=${cfg.storeMin} AND ((m.kind='video' AND EXISTS (SELECT 1 FROM media_refs r WHERE r.media=m.id AND (r.scope<>'msg' OR EXISTS (SELECT 1 FROM messages x WHERE x.id=r.ref AND x.kind<>'snap'))))
  OR (m.kind='image' AND EXISTS (SELECT 1 FROM media_refs r WHERE r.media=m.id AND r.scope IN ('story','memory')) AND NOT EXISTS (SELECT 1 FROM media_refs r WHERE r.media=m.id AND r.scope IN ('avatar','cover','figure','ad','place','offer','review')))
  OR (m.kind='audio' AND EXISTS (SELECT 1 FROM media_refs r WHERE r.media=m.id AND r.scope='sound')))`;
const later = (id, ms) => run('INSERT INTO store_todo(id,at) VALUES(?,?) ON CONFLICT(id) DO NOTHING', id, now() + ms);
export const wanted = (id) => { if (S().store.on) later(id, cfg.storeWait); };                            // a file got a use: looked at soon
export const gone = (id) => { if (one('SELECT away FROM media WHERE id=?', id)?.away) run('INSERT OR IGNORE INTO store_gone(id,at) VALUES(?,?)', id, now()); }; // to be deleted there as well
export function everything() { run(`INSERT OR IGNORE INTO store_todo(id,at) SELECT m.id, ? FROM media m WHERE ${FIT}`, now()); wake(); } // when it is switched on: what is here already
const DIR = path.join(cfg.dataDir, 'media'), TMP = path.join(cfg.dataDir, 'tmp'), here = (id) => path.join(DIR, id.slice(0, 2), id);
let err = null, busy = false; const failed = (e) => { err = { at: now(), text: why(e) }; log('store', String(e?.message || e)); };
async function over(c, id) {
  const m = one(`SELECT id, mime FROM media m WHERE id=? AND ${FIT}`, id); if (!m || !fs.existsSync(here(id))) { run('DELETE FROM store_todo WHERE id=?', id); return; }
  await put(c, id, here(id), m.mime); err = null;
  tx(() => { run('DELETE FROM store_todo WHERE id=?', id); if (run('UPDATE media SET away=1 WHERE id=?', id).changes) run('INSERT OR REPLACE INTO store_here(id,at) VALUES(?,?)', id, now() + cfg.storeWait); /* the copy here goes a little later: whoever is reading it now reads on */ else run('INSERT OR IGNORE INTO store_gone(id,at) VALUES(?,?)', id, now()); /* deleted here while it was on its way */ });
}
async function fetched(c, id, size) { // the whole of it, into a file of its own
  const r = await ask(c, 'GET', id, { raw: true }), tmp = path.join(TMP, 'b' + rid(12)); try {
    await new Promise((ok, no) => { const o = fs.createWriteStream(tmp, { mode: 0o600 }); r.on('error', no); r.on('aborted', () => no(new StoreError(0, 'Cut', 'cut off'))); o.on('error', no); o.on('finish', ok); r.pipe(o); }); if (fs.statSync(tmp).size !== size) throw new StoreError(0, 'Incomplete', id); return tmp;
  } catch (e) { fs.rm(tmp, { force: true }, () => {}); throw e; }
}
/** A copy of what lies there, to be read here once. Whoever asked deletes it. */
export async function borrow(id) { const c = conf(), m = one('SELECT size FROM media WHERE id=? AND away=1', id); if (!c || !m) return null; try { return await fetched(c, id, m.size); } catch (e) { log('store', String(e?.message || e)); return null; } }
async function back(c, id) {
  const m = one('SELECT size FROM media WHERE id=? AND away=1', id); if (!m) return; const s = fs.statfsSync(cfg.dataDir); if (s.bavail * s.bsize - m.size < Math.max(cfg.minFree, s.blocks * s.bsize * 0.05)) throw new StoreError(0, 'Full', 'no room here');
  const tmp = await fetched(c, id, m.size); try {
    fs.mkdirSync(path.dirname(here(id)), { recursive: true, mode: 0o700 }); fs.renameSync(tmp, here(id)); tx(() => { run('UPDATE media SET away=0 WHERE id=?', id); run('DELETE FROM store_here WHERE id=?', id); run('INSERT OR IGNORE INTO store_gone(id,at) VALUES(?,?)', id, now()); }); err = null;
  } finally { fs.rm(tmp, { force: true }, () => {}); }
}
/** One round: deletes there what was deleted here, then sends over what waits, two at a time. A store that does not answer is left alone for a while. */
export async function work() {
  for (const r of all('SELECT h.id, m.away FROM store_here h LEFT JOIN media m ON m.id=h.id WHERE h.at<=? LIMIT 500', now())) { if (r.away !== 0) fs.rmSync(here(r.id), { force: true }); run('DELETE FROM store_here WHERE id=?', r.id); }
  const c = conf(); if (!c || busy) return; busy = true; const end = now() + 50e3; try {
    for (const r of all('SELECT id FROM store_gone WHERE at<=? LIMIT 200', now())) { await drop(c, r.id); run('DELETE FROM store_gone WHERE id=?', r.id); }
    const on = S().store.on, next = () => (on ? one('SELECT id FROM store_todo WHERE at<=? ORDER BY at LIMIT 1 OFFSET ?', now(), taken.size) : one('SELECT id FROM media WHERE away=1 LIMIT 1 OFFSET ?', taken.size)), taken = new Set();
    await Promise.all([0, 1].map(async () => { while (now() < end) { const r = next(); if (!r || taken.has(r.id)) return; taken.add(r.id); try { await (on ? over(c, r.id) : back(c, r.id)); } catch (e) { if (on) run('UPDATE store_todo SET tries=tries+1, at=? WHERE id=?', now() + Math.min(6 * HOUR, 30e3 * 2 ** (one('SELECT tries t FROM store_todo WHERE id=?', r.id)?.t || 0)), r.id); throw e; } finally { taken.delete(r.id); } } }));
  } catch (e) { failed(e); } finally { busy = false; }
}
export const wake = () => { setTimeout(() => work().catch(() => {}), 200).unref(); };
/** For the panel. */
export function state() { const c = conf(); return { on: !!(c && S().store.on), host: c?.host || '', bucket: c?.bucket || '', files: val('SELECT COUNT(*) FROM media WHERE away=1'), bytes: val('SELECT COALESCE(SUM(size),0) FROM media WHERE away=1'), wait: val('SELECT COUNT(*) FROM store_todo'), err: err && now() - err.at < DAY ? err : null }; }
/** At the start: what got its use while the store was not looking. */
export const begin = () => { if (S().store.on && conf()) everything(); };

// ---- to the phone. The address stays the same within the hour, so that the phone keeps what it has; it works for an hour more
export const link = (id, secret) => { const c = conf(); if (!c) return null; const t = now(); return secret ? pass(c, `/${c.bucket}/${id}`, 300, t) : pass(c, `/${c.bucket}/${id}`, 7200, t - (t % HOUR)); };
/** What goes with a file's description (media.js, info): its own address, and until when it opens. To be sent on by the server costs the phone a round trip for each part of a video. */
export const direct = (id) => { const url = link(id); return url ? { url, till: now() - (now() % HOUR) + 7200e3 } : {}; };
/** The same through the server: for pages that may not load from there, and for what a page has to read itself. */
export async function through(id, range) { const c = conf(); if (!c) throw new Fail(503, 'store', 'الملف غير متاح الآن'); try { return await ask(c, 'GET', id, { raw: true, headers: {}, more: range ? { range } : {} }); } catch (e) { if (e.status === 404) throw new Fail(404, 'not_found', 'غير موجود'); if (e.status === 416) throw new Fail(416, 'range', 'غير موجود'); failed(e); throw new Fail(502, 'store', 'الملف غير متاح الآن. حاول بعد قليل.'); } }
