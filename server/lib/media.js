// Photos, videos and voice notes: checked by their real bytes, cleaned of location data, and served only to people who may see them.
import crypto from 'node:crypto';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { cfg } from '../config.js';
import { all, one, run, val } from '../db.js';
import { DAY, Fail, bad, denied, fail, hmac, int, notFound, now, num, rid, same } from './util.js';
import { hit } from './http.js';
import * as store from './store.js';

export const DIR = path.join(cfg.dataDir, 'media');
const TMP = path.join(cfg.dataDir, 'tmp');
fs.mkdirSync(DIR, { recursive: true, mode: 0o700 });
fs.mkdirSync(TMP, { recursive: true, mode: 0o700 });
// Half-received uploads left by a crash. Only the server itself does this, when it starts: a command run beside it (setup-code, backup) must
// not take away the files that are arriving right now.
export const clearHalfUploads = () => { for (const f of fs.readdirSync(TMP)) fs.rmSync(path.join(TMP, f), { force: true }); };

const keyFile = path.join(cfg.dataDir, 'secret.key');
if (!fs.existsSync(keyFile)) fs.writeFileSync(keyFile, crypto.randomBytes(32), { mode: 0o600 });
export const KEY = fs.readFileSync(keyFile);

const fileOf = (id, thumb) => path.join(DIR, id.slice(0, 2), id + (thumb ? '.t' : ''));
// The disk is shared with other projects on the server: uploads stop while less than this is free (5% of the disk, and never under MIN_FREE_MB).
const roomLeft = () => { try { const s = fs.statfsSync(cfg.dataDir); return s.bavail * s.bsize - Math.max(cfg.minFree, s.blocks * s.bsize * 0.05); } catch { return Infinity; } };
// How much one account may send in a day, so that one person cannot fill the disk. A new account gets less on its first day.
const GB = 1024 ** 3, perDay = (u) => (u.admin_role ? 20 : u.plus_until > now() ? 4 : now() - u.created_at < DAY ? 0.4 : 1.5) * GB * cfg.dayScale;

function sniff(b) {
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return ['image', 'image/jpeg'];
  if (b.readUInt32BE(0) === 0x89504e47) return ['image', 'image/png'];
  if (b.toString('latin1', 4, 8) === 'ftyp') return ['mp4', 'video/mp4'];
  if (b.readUInt32BE(0) === 0x1a45dfa3) return ['webm', 'video/webm'];
  if (b.toString('latin1', 0, 4) === 'OggS') return ['audio', 'audio/ogg'];
  if (b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WAVE') return ['audio', 'audio/wav'];
  if (b.toString('latin1', 0, 3) === 'ID3' || (b[0] === 0xff && (b[1] & 0xe0) === 0xe0 && (b[1] & 0x06) !== 0)) return ['audio', 'audio/mpeg'];
  return null;
}
// JPEG: keep the picture, drop EXIF/XMP/IPTC/comments (camera, date, GPS). Returns { buf, w, h } or null when it is not a sound JPEG.
export function cleanJpeg(b) {
  const out = [b.subarray(0, 2)]; let i = 2, w = 0, h = 0;
  while (i + 4 <= b.length) {
    if (b[i] !== 0xff) return null;
    const m = b[i + 1];
    if (m === 0xff) { i++; continue; }
    const len = b.readUInt16BE(i + 2);
    if (len < 2 || i + 2 + len > b.length) return null;
    if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) { h = b.readUInt16BE(i + 5); w = b.readUInt16BE(i + 7); }
    const drop = (m >= 0xe1 && m <= 0xef && m !== 0xe2 && m !== 0xee) || m === 0xfe;
    if (!drop) out.push(b.subarray(i, i + 2 + len));
    i += 2 + len;
    if (m === 0xda) { out.push(b.subarray(i)); return w && h ? { buf: Buffer.concat(out), w, h } : null; }
  }
  return null;
}
export function cleanPng(b) {
  const out = [b.subarray(0, 8)]; let i = 8, w = 0, h = 0, end = false;
  while (i + 12 <= b.length) {
    const len = b.readUInt32BE(i), type = b.toString('latin1', i + 4, i + 8);
    if (i + 12 + len > b.length) return null;
    if (type === 'IHDR') { w = b.readUInt32BE(i + 8); h = b.readUInt32BE(i + 12); }
    if (!['eXIf', 'tEXt', 'zTXt', 'iTXt', 'tIME'].includes(type)) out.push(b.subarray(i, i + 12 + len));
    i += 12 + len;
    if (type === 'IEND') { end = true; break; }
  }
  return end && w && h ? { buf: Buffer.concat(out), w, h } : null;
}
// Phone videos carry the place they were filmed as text like +24.4672+039.6111/ inside their header: the digits are blanked in place.
export async function cleanMp4(file) {
  const f = await fsp.open(file, 'r+');
  try {
    const size = (await f.stat()).size, head = Buffer.alloc(16); let at = 0, found = false;
    while (at + 8 <= size) {
      await f.read(head, 0, 16, at);
      let n = head.readUInt32BE(0); const type = head.toString('latin1', 4, 8);
      if (n === 1) n = Number(head.readBigUInt64BE(8)); else if (n === 0) n = size - at;
      if (n < 8 || at + n > size) return found;
      if (type === 'moov') found = true;
      if (['moov', 'meta', 'udta'].includes(type) && n < 32 * 1024 * 1024) {
        const b = Buffer.alloc(n); await f.read(b, 0, n, at);
        const s = b.toString('latin1'), re = /[+-]\d{2}(?:\d{2}){0,2}\.\d{2,8}[+-]\d{3}(?:\d{2}){0,2}\.\d{2,8}(?:[+-]\d+(?:\.\d+)?)?/g; let m;
        while ((m = re.exec(s))) await f.write(Buffer.from(m[0].replace(/\d/g, '0'), 'latin1'), 0, m[0].length, at + m.index);
      }
      at += n;
    }
    return found;
  } finally { await f.close(); }
}

/** A video whose list of contents lies at its end can only be played after a look there: the list is moved to the front, and what it says about places in the file moves with it. */
export async function front(file) {
  const f = await fsp.open(file, 'r'), tops = []; let out = null; try {
    const size = (await f.stat()).size, h = Buffer.alloc(16); for (let at = 0; at + 8 <= size;) { await f.read(h, 0, 16, at); let n = h.readUInt32BE(0); if (n === 1) n = Number(h.readBigUInt64BE(8)); else if (n === 0) n = size - at; if (n < 8 || at + n > size) return false; tops.push({ type: h.toString('latin1', 4, 8), at, n }); at += n; }
    const moov = tops.find((x) => x.type === 'moov'), data = tops.find((x) => x.type === 'mdat'); if (!moov || !data || moov.at < data.at || moov.n > 32 * 1024 * 1024 || tops.some((x) => x.type === 'moof')) return false;
    const b = Buffer.alloc(moov.n); await f.read(b, 0, moov.n, moov.at); const to = tops[0].type === 'ftyp' ? tops[0].n : 0, there = (o) => (o >= to && o < moov.at ? o + moov.n : o); let sure = true;
    const walk = (from, end) => { for (let i = from; i + 8 <= end;) { const n = b.readUInt32BE(i), t = b.toString('latin1', i + 4, i + 8); if (n < 8 || i + n > end) { sure = false; return; } if (t === 'cmov') sure = false; else if (['trak', 'mdia', 'minf', 'stbl'].includes(t)) walk(i + 8, i + n); else if (t === 'stco' || t === 'co64') { const w = t === 'stco' ? 4 : 8, c = b.readUInt32BE(i + 12); if (16 + c * w > n) { sure = false; return; } for (let k = 0, p = i + 16; k < c; k++, p += w) { if (w === 8) b.writeBigUInt64BE(BigInt(there(Number(b.readBigUInt64BE(p)))), p); else { const o = there(b.readUInt32BE(p)); if (o > 0xffffffff) { sure = false; return; } b.writeUInt32BE(o, p); } } } i += n; } };
    walk(8, b.length); if (!sure) return false; out = file + '.front'; const w = await fsp.open(out, 'w', 0o600), part = Buffer.alloc(1 << 20); try { const copy = async (at, n) => { for (let left = n; left > 0;) { const { bytesRead: r } = await f.read(part, 0, Math.min(part.length, left), at); if (!r) throw new Error('short'); await w.write(part, 0, r); at += r; left -= r; } }; await copy(0, to); await w.write(b); for (const x of tops) if (x !== moov && x.at >= to) await copy(x.at, x.n); } finally { await w.close(); }
    if (fs.statSync(out).size !== size) return false; await fsp.rename(out, file); out = null; return true;
  } catch { return false; } finally { await f.close(); if (out) fsp.rm(out, { force: true }).catch(() => {}); }
}

const LIMIT = { image: cfg.maxImage, video: cfg.maxVideo, audio: cfg.maxAudio };
function receive(req, file, max) {
  return new Promise((ok, no) => {
    const out = fs.createWriteStream(file, { mode: 0o600 }); let n = 0, over = false;
    const stop = (e) => { out.destroy(); no(e); };
    if (Number(req.headers['content-length'] || 0) > max) { req.resume(); return stop(new Fail(413, 'too_big', `الملف كبير (الحد ${Math.round(max / 1048576)} ميجابايت)`)); }
    req.on('data', (c) => { n += c.length; if (n > max && !over) { over = true; req.unpipe(out); req.resume(); stop(new Fail(413, 'too_big', `الملف كبير (الحد ${Math.round(max / 1048576)} ميجابايت)`)); } });
    req.on('aborted', () => stop(new Fail(400, 'aborted', 'انقطع الرفع')));
    req.on('error', stop); out.on('error', no); out.on('finish', () => ok(n));
    req.pipe(out);
  });
}

export async function upload(ctx) {
  const kind = ctx.query.kind;
  if (!LIMIT[kind]) bad('نوع الملف غير مدعوم');
  if (roomLeft() <= 0) fail(507, 'disk_full', 'مساحة الخادم ممتلئة. أبلغنا وسنحلها.');
  if (hit(`up|${ctx.me}`, 300, 3600)) fail(429, 'slow_down', 'رفعت ملفات كثيرة. حاول بعد قليل.');
  const sent = val('SELECT COALESCE(SUM(size),0) FROM media WHERE owner=? AND created_at>?', ctx.me, now() - DAY), left = perDay(ctx.user) - sent;
  if (left <= 0 || Number(ctx.req.headers['content-length'] || 0) > left) fail(429, 'day_full', 'وصلت إلى حد الرفع اليومي. حاول غدًا.');
  const id = rid(18), tmp = path.join(TMP, id);
  try {
    const size = await receive(ctx.req, tmp, Math.min(LIMIT[kind], left));
    if (size < 32) bad('الملف فارغ');
    const head = Buffer.alloc(16); const f = await fsp.open(tmp, 'r'); await f.read(head, 0, 16, 0); await f.close();
    const t = sniff(head); let mime = t?.[1], w = null, h = null, bytes = size;
    if (kind === 'image') {
      const raw = t?.[0] === 'image' ? await fsp.readFile(tmp) : null;
      const c = raw && (mime === 'image/jpeg' ? cleanJpeg(raw) : cleanPng(raw));
      if (!c || c.w > 8192 || c.h > 8192) bad('الصورة غير صالحة');
      ({ w, h } = c); bytes = c.buf.length; await fsp.writeFile(tmp, c.buf);
    } else {
      if (!t || t[0] === 'image' || (kind === 'video' && t[0] === 'audio')) bad(kind === 'video' ? 'الفيديو غير صالح' : 'التسجيل غير صالح');
      if (t[0] === 'mp4') { if (!(await cleanMp4(tmp))) bad(kind === 'video' ? 'الفيديو غير صالح' : 'التسجيل غير صالح'); await front(tmp); }
      if (kind === 'audio') mime = mime.replace('video/', 'audio/');
      else { w = int(ctx.query.w, 1, 8192, 720); h = int(ctx.query.h, 1, 8192, 1280); }
    }
    const secs = kind === 'image' ? null : num(ctx.query.secs, 0, 600, 0);
    await fsp.mkdir(path.dirname(fileOf(id)), { recursive: true, mode: 0o700 });
    await fsp.rename(tmp, fileOf(id));
    run('INSERT INTO media(id,owner,kind,mime,size,w,h,secs,created_at) VALUES(?,?,?,?,?,?,?,?,?)', id, ctx.me, kind, mime, bytes, w, h, secs, now());
    return info(id);
  } finally { fsp.rm(tmp, { force: true }).catch(() => {}); }
}
export async function uploadThumb(ctx) {
  const m = one('SELECT * FROM media WHERE id=?', ctx.params.id);
  if (!m || m.owner !== ctx.me) notFound();
  const tmp = path.join(TMP, rid(18));
  try {
    await receive(ctx.req, tmp, 400 * 1024);
    const raw = await fsp.readFile(tmp), png = m.mime === 'image/png' && raw.length > 8 && raw.readUInt32BE(0) === 0x89504e47, c = raw[0] === 0xff && raw[1] === 0xd8 ? cleanJpeg(raw) : png ? cleanPng(raw) : null; // a figure stands on nothing: its small picture has to be a PNG as well
    if (!c || c.w > 1200 || c.h > 1600) bad('الصورة غير صالحة');
    await fsp.writeFile(fileOf(m.id, true), c.buf, { mode: 0o600 });
    run('UPDATE media SET thumb=? WHERE id=?', png ? 2 : 1, m.id);
    return info(m.id);
  } finally { fsp.rm(tmp, { force: true }).catch(() => {}); }
}
// used by the sample content and by nothing that comes from outside
export function importFile(file, { owner = null, kind = 'image', mime = 'image/jpeg', w, h, secs = null, thumb = null }) {
  const id = rid(18);
  fs.mkdirSync(path.dirname(fileOf(id)), { recursive: true, mode: 0o700 });
  fs.copyFileSync(file, fileOf(id));
  if (thumb) fs.copyFileSync(thumb, fileOf(id, true));
  run('INSERT INTO media(id,owner,kind,mime,size,w,h,secs,thumb,created_at) VALUES(?,?,?,?,?,?,?,?,?,?)', id, owner, kind, mime, fs.statSync(file).size, w, h, secs, thumb ? 1 : 0, now());
  return id;
}

/** A file the server has made for somebody out of one of theirs. */
export function importData(data, { owner, kind, mime, secs = null }) {
  const id = rid(18); fs.mkdirSync(path.dirname(fileOf(id)), { recursive: true, mode: 0o700 }); fs.writeFileSync(fileOf(id), data, { mode: 0o600 });
  run('INSERT INTO media(id,owner,kind,mime,size,secs,created_at) VALUES(?,?,?,?,?,?,?)', id, owner, kind, mime, data.length, secs, now()); return id;
}
/** Lets fn read a file, wherever it lies: what has gone over to the store is fetched for that moment. null: it is not to be had. */
export async function reading(id, fn) {
  if (fs.existsSync(fileOf(id))) return fn(fileOf(id)); const t = one('SELECT away FROM media WHERE id=?', id)?.away ? await store.borrow(id) : null; if (!t) return null; try { return fn(t); } finally { fs.rmSync(t, { force: true }); }
}

export function info(id) {
  const m = id && one('SELECT id,kind,w,h,secs,thumb,away FROM media WHERE id=?', id);
  return m ? { id: m.id, kind: m.kind, w: m.w, h: m.h, secs: m.secs, thumb: !!m.thumb, ...(m.away ? store.direct(m.id) : {}) } : null;
}
// a file the person uploaded themselves, of one of the allowed kinds
export function take(ctx, id, kinds, { optional = false } = {}) {
  if (!id && optional) return null;
  const m = typeof id === 'string' && one('SELECT * FROM media WHERE id=?', id);
  if (!m || m.owner !== ctx.me) bad('ارفع الملف مرة أخرى');
  if (!kinds.includes(m.kind)) bad('نوع الملف غير مناسب');
  return m;
}
export const link = (media, scope, ref) => { if (media) { run('INSERT OR IGNORE INTO media_refs(media,scope,ref) VALUES(?,?,?)', media, scope, ref); store.wanted(media); } };
export const unlink = (scope, ref) => run('DELETE FROM media_refs WHERE scope=? AND ref=?', scope, ref);
export const unlinkOne = (media, scope, ref) => run('DELETE FROM media_refs WHERE media=? AND scope=? AND ref=?', media, scope, ref);
export function relink(media, scope, ref) { unlink(scope, ref); link(media, scope, ref); }

// a picture as it is, for the one who reads what people write to the team
/** small: its small preview will do, and of a video there is nothing else */
export function bytes(id, most, small) { const m = one('SELECT mime,size,kind FROM media WHERE id=?', id); if (m && small) { try { const data = fs.readFileSync(fileOf(id, true)); if (data.length > 60) return { mime: data[0] === 0x89 ? 'image/png' : 'image/jpeg', data }; } catch { /* there is none */ } } if (m?.kind !== 'image' || m.size > most || !['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(m.mime)) return null; try { return { mime: m.mime, data: fs.readFileSync(fileOf(id)) }; } catch { return null; } }
export const onDisk = (id) => !!id && (fs.existsSync(fileOf(id)) || !!one('SELECT away FROM media WHERE id=?', id)?.away);
export function removeFile(id) { store.gone(id); for (const t of [false, true]) fs.rmSync(fileOf(id, t), { force: true }); run('DELETE FROM media WHERE id=?', id); }
// a use disappears with the thing that used the file, however that thing was deleted
const HOME = { lamma: 'lamma_shots', sound: 'sounds', msg: 'messages', story: 'stories', memory: 'memories', place: 'places', review: 'reviews', offer: 'offers', ad: 'ads', ticket: 'tickets', report: 'reports', check: 'checks', group: 'convs', avatar: 'users', cover: 'users', wall: 'users' };
export function tidy() { for (const [scope, table] of Object.entries(HOME)) run(`DELETE FROM media_refs WHERE scope=? AND ref NOT IN (SELECT id FROM ${table})`, scope); }
export function sweep() {
  tidy();
  const old = all('SELECT id FROM media WHERE created_at<? AND NOT EXISTS (SELECT 1 FROM media_refs r WHERE r.media=media.id) LIMIT 2000', now() - DAY);
  for (const m of old) removeFile(m.id);
  return old.length;
}
export const usage = (user) => val('SELECT COALESCE(SUM(size),0) FROM media WHERE id IN (SELECT media FROM memories WHERE user=?)', user);

// ---- who may open a file: any of the places it is used in can allow it
const rules = {};
export const allow = (scope, fn) => { rules[scope] = fn; };
const guests = {}; // what somebody without an account may open, coming through a shared link (routes/door.js)
export const allowGuest = (scope, fn) => { guests[scope] = fn; };
export const viewKey = (media, user, secs = 300) => { const exp = now() + secs * 1000; return `${exp}.${hmac(KEY, `${media}|${user}|${exp}`)}`; };
function keyOk(k, media, user) {
  const [exp, sig] = String(k || '').split('.');
  return Number(exp) > now() && !!sig && same(sig, hmac(KEY, `${media}|${user}|${exp}`));
}
const SHARED = new Set(['avatar', 'cover', 'figure', 'place', 'review', 'offer', 'ad']);

// far: this page may load from the store by itself (index.js tells it so), and is sent there
export async function serve(ctx, thumb, far) {
  const { req, res } = ctx, m = one('SELECT * FROM media WHERE id=?', ctx.params.id);
  if (!m || (thumb && !m.thumb)) notFound();
  const refs = all('SELECT scope,ref FROM media_refs WHERE media=?', m.id);
  const keyed = ctx.me && keyOk(ctx.query.k, m.id, ctx.me);
  const open = refs.some((r) => SHARED.has(r.scope));
  if (!open) {
    const guest = !ctx.user && refs.some((r) => guests[r.scope]?.(r.ref)); if (!ctx.user && !guest) fail(401, 'signin', 'سجّل دخولك أولًا');
    const ok = guest || keyed || (m.owner === ctx.me && !refs.some((r) => r.scope === 'msg' || (r.scope === 'lamma' && !rules.lamma(ctx.user, r.ref, m)))) || refs.some((r) => rules[r.scope]?.(ctx.user, r.ref, m));
    if (!ok) denied('لا يمكنك مشاهدة هذا الملف');
  }
  const file = fileOf(m.id, thumb), gone = m.away && !thumb; let size;
  if (gone && far) { res.writeHead(302, { Location: store.link(m.id, !!keyed) || `/media/${m.id}`, 'Cache-Control': keyed ? 'no-store' : 'private, max-age=3000' }); res.end(); return undefined; }
  if (gone) size = m.size; else try { size = fs.statSync(file).size; } catch { notFound(); }
  const head = { 'Content-Type': !thumb ? m.mime : m.thumb === 2 ? 'image/png' : 'image/jpeg', 'Accept-Ranges': 'bytes', 'Content-Security-Policy': "default-src 'none'; sandbox", 'Cross-Origin-Resource-Policy': 'same-origin',
    'Cache-Control': keyed ? 'no-store' : open ? 'public, max-age=604800, immutable' : ctx.user ? 'private, max-age=3600' : 'private, max-age=300' };
  const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
  let from = 0, to = size - 1, status = 200;
  if (range && (range[1] || range[2])) {
    if (range[1]) { from = Number(range[1]); if (range[2]) to = Math.min(to, Number(range[2])); } else from = Math.max(0, size - Number(range[2]));
    if (from > to || from >= size) { res.writeHead(416, { 'Content-Range': `bytes */${size}` }); return res.end(); }
    status = 206; head['Content-Range'] = `bytes ${from}-${to}/${size}`;
  }
  head['Content-Length'] = to - from + 1;
  if (gone && req.method !== 'HEAD') { const r = await store.through(m.id, `bytes=${from}-${to}`); if (res.destroyed) { r.destroy(); return undefined; } res.writeHead(status, head); r.on('error', () => res.destroy()); r.on('aborted', () => res.destroy()); res.on('close', () => r.destroy()); r.pipe(res); return undefined; }
  res.writeHead(status, head);
  if (req.method === 'HEAD') { res.end(); return undefined; }
  const s = fs.createReadStream(file, { start: from, end: to });
  s.on('error', () => res.destroy()); res.on('close', () => s.destroy()); s.pipe(res);
  return undefined;
}
