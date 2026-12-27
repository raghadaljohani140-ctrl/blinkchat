// Notifications to the iPhone app through Apple (APNs): HTTP/2 and a token signed with the owner's key, which he enters in the admin panel.
import crypto from 'node:crypto';
import http2 from 'node:http2';
import { run } from '../db.js';
import { cfg } from '../config.js';
import { S } from './settings.js';
import { log, now } from './util.js';

// the .p8 file as it is, or only its middle, on one line or many
export function readKey(text) {
  const b = String(text || '').replace(/-----[^-]+-----/g, '').replace(/\s+/g, ''); if (!b) return null;
  try { const k = crypto.createPrivateKey({ key: Buffer.from(b, 'base64'), format: 'der', type: 'pkcs8' }); return k.asymmetricKeyType === 'ec' ? k : null; } catch { return null; }
}
export const apnsOn = () => { const a = S().apple; return !!(a.keyId && a.teamId && a.key); };
let jwt = { id: '', at: 0, value: '' }, link = null;
function bearer() { // Apple wants the same token for at least 20 minutes and at most an hour
  const a = S().apple, id = `${a.keyId}|${a.teamId}|${a.key}`; if (jwt.id === id && now() - jwt.at < 40 * 60e3) return jwt.value;
  const enc = (o) => Buffer.from(JSON.stringify(o)).toString('base64url'), body = `${enc({ alg: 'ES256', kid: a.keyId })}.${enc({ iss: a.teamId, iat: Math.floor(now() / 1000) })}`;
  jwt = { id, at: now(), value: `${body}.${crypto.sign('sha256', Buffer.from(body), { key: readKey(a.key), dsaEncoding: 'ieee-p1363' }).toString('base64url')}` }; return jwt.value;
}
function connect() {
  if (link && !link.closed && !link.destroyed) return link;
  const c = http2.connect(cfg.apns); link = c; const drop = () => { if (link === c) link = null; };
  c.on('error', drop); c.on('goaway', drop); c.on('close', drop); c.setTimeout(10 * 60e3, () => c.close()); c.unref(); return c;
}
export let lastApns = '';
// Is this a key that Apple lets notifications through with? A message to a phone that does not exist tells: a good key gets as far as «no such phone»
export async function checkKey() {
  await sendApns('0'.repeat(64), { title: 'test', body: '', tag: 'check' }); const why = lastApns;
  if (['', 'BadDeviceToken', 'DeviceTokenNotForTopic', 'Unregistered'].includes(why)) return { ok: true };
  const say = { InvalidProviderToken: 'لم تتعرف أبل على هذا المفتاح. غالبًا هذا ملف رفع التطبيق، والمطلوب ملف الإشعارات. وتأكد أن Key ID هو المكتوب في اسم الملف نفسه.', BadEnvironmentKeyInToken: 'هذا المفتاح للتجربة فقط (Sandbox). المطلوب مفتاح يشمل Production.', TopicDisallowed: 'هذا المفتاح لا يشمل تطبيق بلينك شات. المطلوب مفتاح لكل التطبيقات (Team Scoped).' }[why];
  return { ok: false, why, say }; // without words: Apple could not be asked just now
}
export function sendApns(token, m, v = 2) {
  if (!apnsOn()) { lastApns = 'NoKey'; return Promise.resolve(false); }
  return new Promise((ok) => {
    let done = false; const end = (v, why = '') => { if (done) return; done = true; lastApns = why; if (why) log('apple push', why); ok(v); };
    try {
      const h = { ':method': 'POST', ':path': `/3/device/${token}`, authorization: `bearer ${bearer()}`, 'apns-topic': cfg.apnsTopic, 'apns-push-type': 'alert', 'apns-priority': '10', 'apns-expiration': String(Math.floor(now() / 1000) + (m.ttl ?? 86400)) };
      if (m.tag) h['apns-collapse-id'] = String(m.tag).slice(0, 60);
      const r = connect().request(h); let st = 0, body = ''; r.setEncoding('utf8'); r.setTimeout(15e3, () => { r.close(); end(false, 'Timeout'); });
      r.on('response', (x) => { st = x[':status']; }); r.on('data', (d) => { body += d; }); r.on('error', (e) => end(false, e.code || 'Error'));
      r.on('end', () => { if (st === 200) return end(true); let why = `HTTP ${st}`; try { why = JSON.parse(body).reason || why; } catch { /* keep the number */ } if (['BadDeviceToken', 'Unregistered'].includes(why)) run('DELETE FROM push_subs WHERE endpoint=?', 'apns:' + token); return end(false, why); });
      const sound = v >= 3 && m.sound !== undefined ? m.sound : 'default'; r.end(JSON.stringify({ aps: { alert: { title: m.title || 'BLINKCHAT', body: m.body || '' }, ...(sound ? { sound } : {}), ...(v >= 3 && m.badge !== undefined ? { badge: m.badge } : {}), ...(v >= 3 && m.ring ? { category: 'CALL', 'interruption-level': 'time-sensitive' } : {}), ...(m.tag ? { 'thread-id': String(m.tag) } : {}) }, link: m.link || '/', test: m.tag === 'test' }));
    } catch (e) { end(false, String(e.message).slice(0, 80)); }
  });
}
