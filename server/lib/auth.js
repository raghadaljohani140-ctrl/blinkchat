import crypto from 'node:crypto';
import { promisify } from 'node:util';
import { cfg } from '../config.js';
import { all, one, run, val } from '../db.js';
import { DAY, HOUR, now, rid, same, sha } from './util.js';
import { dropSession } from './live.js';

const scrypt = promisify(crypto.scrypt);
const N = 16384, r = 8, p = 1;
export async function hashPass(pass) {
  const salt = crypto.randomBytes(16);
  const k = await scrypt(pass.normalize('NFKC'), salt, 32, { N, r, p });
  return `s1$${salt.toString('base64url')}$${k.toString('base64url')}`;
}
const DUMMY = `s1$${crypto.randomBytes(16).toString('base64url')}$${crypto.randomBytes(32).toString('base64url')}`;
// an unknown account takes as long to refuse as a wrong password, so the answer does not reveal who is registered
export async function checkPass(pass, stored) {
  const [, salt, key] = (stored || DUMMY).split('$');
  const k = await scrypt(String(pass ?? '').normalize('NFKC'), Buffer.from(salt, 'base64url'), 32, { N, r, p });
  return same(k.toString('base64url'), key) && !!stored;
}

const NAME = 'bc';
const LIFE = 90 * DAY;
const cookie = (v, age, name = NAME, path = '/') => `${name}=${v}; Path=${path}; HttpOnly; SameSite=Lax; Max-Age=${Math.floor(age / 1000)}${cfg.cookieSecure ? '; Secure' : ''}`, put = (res, v) => res.appendHeader('Set-Cookie', v);
// The phone itself, whoever is signed in on it: a long random word in a cookie, of which only the hash is kept here. It says that two accounts were used on one phone, and nothing
// else about it: nobody earns by watching himself from a second account (earn.js)
const PHONE = 'bp', YEARS = 730 * DAY;
export const phoneOf = (ctx) => { const m = /(?:^|;\s*)bp=([A-Za-z0-9_-]{43})(?:;|$)/.exec(ctx.req.headers.cookie || ''); return m ? sha(m[1]) : ''; };
function knowPhone(ctx, user) {
  let id = phoneOf(ctx); const t = now(); if (!id) { if (val('SELECT COUNT(*) FROM phones WHERE user=? AND first_at>?', user, t - DAY) > 20) return; /* whoever sends no cookies back */ const word = rid(32); put(ctx.res, cookie(word, YEARS, PHONE)); id = sha(word); }
  if ((val('SELECT last_at FROM phones WHERE id=? AND user=?', id, user) || 0) < t - DAY) run('INSERT INTO phones(id,user,first_at,last_at) VALUES(?,?,?,?) ON CONFLICT(id,user) DO UPDATE SET last_at=excluded.last_at', id, user, t, t);
}
export function startSession(ctx, user, { admin = false } = {}) {
  const token = rid(32), t = now(); knowPhone(ctx, user);
  run('INSERT INTO sessions(id,user,created_at,used_at,ip,agent,admin_until) VALUES(?,?,?,?,?,?,?)', sha(token), user, t, t, ctx.ip, String(ctx.req.headers['user-agent'] || '').slice(0, 300), admin ? t + 12 * HOUR : 0);
  put(ctx.res, cookie(token, LIFE));
  // keep the ten most recent devices
  const ids = all('SELECT id FROM sessions WHERE user=? ORDER BY used_at DESC LIMIT -1 OFFSET 10', user);
  for (const s of ids) endSession(s.id);
}
export function endSession(id) { run('DELETE FROM push_subs WHERE session=?', id); run('DELETE FROM sessions WHERE id=?', id); dropSession(id); }
export function endOthers(user, keep) { for (const s of all('SELECT id FROM sessions WHERE user=? AND id<>?', user, keep || '')) endSession(s.id); }
export const clearCookie = (res) => put(res, cookie('', 0));

export function readSession(ctx) {
  const m = /(?:^|;\s*)bc=([A-Za-z0-9_-]{43})(?:;|$)/.exec(ctx.req.headers.cookie || '');
  if (!m) return null;
  const s = one('SELECT * FROM sessions WHERE id=?', sha(m[1]));
  const t = now();
  if (!s) return null;
  if (t - s.used_at > LIFE) { endSession(s.id); return null; }
  const u = one('SELECT * FROM users WHERE id=?', s.user);
  if (!u || u.state === 'deleted') return null;
  if (u.state === 'suspended' && u.state_until && u.state_until < t) { run("UPDATE users SET state='active', state_until=NULL, state_note=NULL WHERE id=?", u.id); u.state = 'active'; }
  if (u.state !== 'active') return null;
  if (t - s.used_at > 60e3 || !/(?:^|;\s*)bp=/.test(ctx.req.headers.cookie)) knowPhone(ctx, u.id);
  if (t - s.used_at > 60e3) { run('UPDATE sessions SET used_at=?, ip=? WHERE id=?', t, ctx.ip, s.id); run('UPDATE users SET seen_at=? WHERE id=?', t, u.id); if (t - s.used_at > DAY) put(ctx.res, cookie(m[1], LIFE)); }
  return { session: s, user: u };
}

// ---- accounts that this phone keeps when somebody signs out: one touch brings them back, without the password. For each of them the phone holds a long
// random word in a cookie that no page can read and that goes nowhere but to /api/auth; here only its hash is kept. A changed password, a blocked or
// deleted account, «out of all other devices» and «remove the account» end it, and so does half a year without use.
const KEPT = 'bcs', KEEP = 180 * DAY, MANY = 5;
export function savedHere(ctx) { // → the newest first
  const m = /(?:^|;\s*)bcs=([A-Za-z0-9_.-]{1,400})(?:;|$)/.exec(ctx.req.headers.cookie || ''), out = [];
  for (const token of (m ? m[1].split('.') : []).filter((x) => /^[A-Za-z0-9_-]{43}$/.test(x)).slice(0, MANY)) { const r = one('SELECT * FROM saved WHERE id=? AND used_at>?', sha(token), now() - KEEP); if (r && !out.some((x) => x.user === r.user)) out.push({ ...r, token }); }
  return out;
}
const writeSaved = (ctx, l) => put(ctx.res, l.length ? cookie(l.map((x) => x.token).join('.'), KEEP, KEPT, '/api/auth') : cookie('', 0, KEPT, '/api/auth'));
export function saveHere(ctx, user, face = false) { // face: only the face opens it, or the password
  const token = rid(32), t = now(), here = savedHere(ctx); for (const x of here.filter((k, i) => k.user === user || i >= MANY)) run('DELETE FROM saved WHERE id=?', x.id);
  run('INSERT INTO saved(id,user,created_at,used_at,agent,ip,face) VALUES(?,?,?,?,?,?,?)', sha(token), user, t, t, String(ctx.req.headers['user-agent'] || '').slice(0, 300), ctx.ip, face ? 1 : 0); run('DELETE FROM saved WHERE id IN (SELECT id FROM saved WHERE user=? ORDER BY used_at DESC LIMIT -1 OFFSET 10)', user);
  const l = [{ token, user }, ...here.filter((x) => x.user !== user)]; for (const x of l.slice(MANY)) run('DELETE FROM saved WHERE id=?', x.id); writeSaved(ctx, l.slice(0, MANY)); return l.slice(0, MANY).map((x) => x.user);
}
// ---- signing in by the face or the finger. The phone keeps a long random word that iOS gives out only to the face it knows (ios/App/Lock.swift); here lies its hash. The face itself nobody but the phone ever sees.
// Whatever ends the accounts that a phone keeps ends this too (forgetSaved)
export function faceKey(ctx, user, word) { const t = now(), id = sha(word); run('DELETE FROM facekeys WHERE id IN (SELECT id FROM facekeys WHERE user=? ORDER BY used_at DESC LIMIT -1 OFFSET 9)', user); run('INSERT INTO facekeys(id,user,created_at,used_at,agent,ip) VALUES(?,?,?,?,?,?)', id, user, t, t, String(ctx.req.headers['user-agent'] || '').slice(0, 300), ctx.ip); return id.slice(0, 16); }
export function byFace(word) { const x = /^[A-Za-z0-9_-]{43}$/.test(word) ? one('SELECT * FROM facekeys WHERE id=? AND used_at>?', sha(word), now() - KEEP) : null; if (x) run('UPDATE facekeys SET used_at=? WHERE id=?', now(), x.id); return x?.user || 0; }
export function dropHere(ctx, user) { const here = savedHere(ctx), l = here.filter((x) => x.user !== user); for (const x of here) if (x.user === user) run('DELETE FROM saved WHERE id=?', x.id); writeSaved(ctx, l); return l.map((x) => x.user); }
export const forgetSaved = (user, but = '') => { run('DELETE FROM saved WHERE user=?', user); run('DELETE FROM facekeys WHERE user=? AND substr(id,1,16)<>?', user, String(but || '')); }; // on every phone
export const usedSaved = (id) => run('UPDATE saved SET used_at=? WHERE id=?', now(), id);

// ---- one-time codes (email confirmation, password reset, first setup)
export function makeCode(user, kind, target, minutes = 15) {
  const code = String(crypto.randomInt(0, 1e6)).padStart(6, '0');
  // a new code ends the one before; only the codes for one and the same address go on side by side: the one from the sign-up is typed after "confirm" has sent another
  run("UPDATE codes SET used_at=? WHERE user IS ? AND kind=? AND used_at IS NULL AND NOT (kind='email' AND target IS ?)", now(), user, kind, target || null);
  run('INSERT INTO codes(user,kind,target,hash,created_at,expires_at) VALUES(?,?,?,?,?,?)', user, kind, target || null, sha(`${kind}:${user}:${code}`), now(), now() + minutes * 60e3);
  return code;
}
export function useCode(user, kind, code) {
  const live = all('SELECT * FROM codes WHERE user IS ? AND kind=? AND used_at IS NULL AND expires_at>=? AND tries<6 ORDER BY id DESC LIMIT 6', user, kind, now());
  if (!live.length) return null;
  run('UPDATE codes SET tries=tries+1 WHERE user IS ? AND kind=? AND used_at IS NULL', user, kind);
  const h = sha(`${kind}:${user}:${String(code)}`), c = live.find((x) => same(x.hash, h));
  if (c) run('UPDATE codes SET used_at=? WHERE user IS ? AND kind=? AND used_at IS NULL', now(), user, kind);
  return c || null;
}

// ---- authenticator apps (TOTP, RFC 6238)
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
export function b32(buf) { let bits = 0, v = 0, out = ''; for (const b of buf) { v = (v << 8) | b; bits += 8; while (bits >= 5) { out += B32[(v >>> (bits - 5)) & 31]; bits -= 5; } } if (bits) out += B32[(v << (5 - bits)) & 31]; return out; }
function unb32(s) { let bits = 0, v = 0; const out = []; for (const c of s) { v = (v << 5) | B32.indexOf(c); bits += 5; if (bits >= 8) { out.push((v >>> (bits - 8)) & 255); bits -= 8; } } return Buffer.from(out); }
export const newTotp = () => b32(crypto.randomBytes(20));
export function totpAt(secret, step) {
  const b = Buffer.alloc(8); b.writeBigUInt64BE(BigInt(step));
  const h = crypto.createHmac('sha1', unb32(secret)).update(b).digest(); const o = h[19] & 15;
  return String((h.readUInt32BE(o) & 0x7fffffff) % 1e6).padStart(6, '0');
}
// each code works once, and only in its own half minute (one step of clock difference is allowed)
export function checkTotp(user, secret, code) {
  const step = Math.floor(now() / 30e3), last = val('SELECT totp_last FROM users WHERE id=?', user) || 0;
  for (const s of [step, step - 1, step + 1]) if (s > last && same(totpAt(secret, s), String(code ?? '').trim())) { run('UPDATE users SET totp_last=? WHERE id=?', s, user); return true; }
  return false;
}

// ---- admin permissions
export const PERMS = ['users', 'content', 'reports', 'places', 'merchants', 'ads', 'finance', 'support', 'broadcast', 'settings', 'system', 'admins'];
export function can(u, perm) {
  if (!u?.admin_role) return false;
  if (u.admin_role === 'owner') return true;
  if (perm === 'any') return true;
  try { return JSON.parse(u.admin_perms || '[]').includes(perm); } catch { return false; }
}
