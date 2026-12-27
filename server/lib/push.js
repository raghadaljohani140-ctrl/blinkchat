// Notifications to phones when the app is closed: Web Push (RFC 8030/8291/8292) with nothing but Node's own crypto.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { cfg } from '../config.js';
import { all, one, run, val } from '../db.js';
import { online } from './live.js';
import { lastApns, sendApns } from './apns.js';
import { bad, log, now } from './util.js';
import { langOf, say } from './lang.js';

const file = path.join(cfg.dataDir, 'vapid.json');
if (!fs.existsSync(file)) {
  const { privateKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' });
  fs.writeFileSync(file, JSON.stringify(privateKey.export({ format: 'jwk' })), { mode: 0o600 });
}
const jwk = JSON.parse(fs.readFileSync(file, 'utf8'));
const signKey = crypto.createPrivateKey({ key: jwk, format: 'jwk' });
export const publicKey = Buffer.concat([Buffer.from([4]), Buffer.from(jwk.x, 'base64url'), Buffer.from(jwk.y, 'base64url')]).toString('base64url');

const HOSTS = [/(^|\.)googleapis\.com$/, /(^|\.)push\.apple\.com$/, /(^|\.)push\.services\.mozilla\.com$/, /(^|\.)notify\.windows\.com$/];
export function checkEndpoint(url) {
  try {
    const u = new URL(url);
    if (cfg.pushAnyHost) return u.href;
    if (u.protocol === 'https:' && !u.port && url.length < 1200 && HOSTS.some((h) => h.test(u.hostname))) return u.href;
  } catch { /* refused below */ }
  return bad('جهازك لا يدعم الإشعارات');
}
const mac = (k, ...d) => { const h = crypto.createHmac('sha256', k); d.forEach((x) => h.update(x)); return h.digest(); };
export function encrypt(payload, p256dh, auth) {
  const ua = Buffer.from(p256dh, 'base64url'), secret = Buffer.from(auth, 'base64url');
  const e = crypto.createECDH('prime256v1'); const pub = e.generateKeys();
  const ikm = mac(mac(secret, e.computeSecret(ua)), 'WebPush: info\0', ua, pub, Buffer.from([1]));
  const salt = crypto.randomBytes(16), prk = mac(salt, ikm);
  const cek = mac(prk, 'Content-Encoding: aes128gcm\0', Buffer.from([1])).subarray(0, 16);
  const nonce = mac(prk, 'Content-Encoding: nonce\0', Buffer.from([1])).subarray(0, 12);
  const c = crypto.createCipheriv('aes-128-gcm', cek, nonce);
  const data = Buffer.concat([c.update(Buffer.concat([Buffer.from(payload), Buffer.from([2])])), c.final(), c.getAuthTag()]);
  const head = Buffer.alloc(21); salt.copy(head); head.writeUInt32BE(4096, 16); head[20] = pub.length;
  return Buffer.concat([head, pub, data]);
}
export function vapid(endpoint) {
  const enc = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const body = `${enc({ typ: 'JWT', alg: 'ES256' })}.${enc({ aud: new URL(endpoint).origin, exp: Math.floor(now() / 1000) + 12 * 3600, sub: cfg.siteUrl.startsWith('https://') ? cfg.siteUrl : 'mailto:admin@example.com' })}`;
  const sig = crypto.sign('sha256', Buffer.from(body), { key: signKey, dsaEncoding: 'ieee-p1363' }).toString('base64url');
  return `vapid t=${body}.${sig}, k=${publicKey}`;
}
async function deliver(sub, msg) {
  if (sub.endpoint.startsWith('apns:')) return sendApns(sub.endpoint.slice(5), msg, +sub.auth.slice(1) || 2);
  try {
    const r = await fetch(sub.endpoint, { method: 'POST', signal: AbortSignal.timeout(15e3), redirect: 'error',
      headers: { TTL: String(msg.ttl ?? 86400), Urgency: msg.urgent ? 'high' : 'normal', 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', Authorization: vapid(sub.endpoint) },
      body: encrypt(JSON.stringify(msg), sub.p256dh, sub.auth) });
    if (r.status === 404 || r.status === 410) run('DELETE FROM push_subs WHERE endpoint=?', sub.endpoint);
    else if (!r.ok) log('push', new URL(sub.endpoint).hostname, r.status);
    return r.ok;
  } catch (e) { log('push failed', String(e?.cause?.code || e?.message || e).slice(0, 120)); return false; }
}
// A browser gets one only while nobody has the app open. The iPhone app always does: iOS puts it to sleep so fast that it still looks open for minutes,
// and while it really is open it keeps the notification to itself (Push.swift).
// again: a call that still rings, only for the phones that ring
export async function push(user, msg, { every = false, again = false } = {}) {
  const here = !every && online(user), subs = all('SELECT * FROM push_subs WHERE user=?', user).filter((s) => (again ? +s.auth.slice(1) >= 3 && s.endpoint.startsWith('apns:') : !here || s.endpoint.startsWith('apns:'))); if (subs.some((s) => s.endpoint.startsWith('apns:'))) msg.badge = waiting(user);
  const r = await Promise.all(subs.map((s) => deliver(s, msg)));
  return r.filter(Boolean).length;
}
// one notification to each of a person's phones, with each one's own answer (blinkchat push-test)
// the number on the app's icon: chats with something new, and unread notices
const waiting = (u) => val(`SELECT (SELECT COUNT(*) FROM members x WHERE x.user=?1 AND x.muted_until<?2 AND EXISTS (SELECT 1 FROM messages m WHERE m.conv=x.conv AND m.id>x.read_id AND m.id>x.cleared_id AND m.sender<>?1 AND m.deleted=0 AND m.kind<>'system' AND (m.expires_at IS NULL OR m.expires_at>?2)))
  + (SELECT COUNT(*) FROM notes WHERE user=?1 AND read_at IS NULL)`, u, now());
export async function pushTest(user) {
  const out = [];
  for (const s of all('SELECT * FROM push_subs WHERE user=? ORDER BY created_at DESC', user)) {
    const app = s.endpoint.startsWith('apns:'), ok = await deliver(s, { title: 'BLINKCHAT', body: say('الإشعارات تعمل على جهازك', langOf(one('SELECT lang FROM users WHERE id=?', user))), link: '/', tag: 'test' });
    out.push(`${app ? 'iPhone app' : `browser (${new URL(s.endpoint).hostname})`}: ${ok ? 'sent' : `not sent, ${(app && lastApns) || 'see: blinkchat logs'}`}`);
  }
  return out;
}
