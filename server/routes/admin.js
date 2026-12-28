import fs from 'node:fs';
import os from 'node:os';
import { all, dbFile, one, run, tx, val } from '../db.js';
import { DAY, HOUR, bad, csvCell, dayOf, dayStart, dayStr, denied, fail, fold, int, json, latinDigits, like, log, money, notFound, now, num, numbered, oneOf, point, rid, text } from '../lib/util.js';
import { DEL, GET, PATCH, POST, avgTime, limit, stats } from '../lib/http.js';
import { DEFAULTS, S, save } from '../lib/settings.js';
import { PERMS, can, checkPass, checkTotp, endOthers, endSession, makeCode, forgetSaved } from '../lib/auth.js';
import { alive, card, counts, isPlus, pair, user } from '../lib/people.js';
import { dropUser, emit, emitAll, onlineCount } from '../lib/live.js';
import { note } from '../lib/notify.js';
import * as media from '../lib/media.js';
import { clean, give, look, reserve, shape } from '../lib/names.js';
import { mailOn, sendMail } from '../lib/mail.js';
import { backupPath, listBackups, makeBackup } from '../lib/backup.js';
import { VERSION, cfg } from '../config.js';
import { eraseUser, recount } from './auth.js';
import { CATS, placeCard, placeFields, setFields } from './places.js';
import { onNow, pinOf, whenText } from '../lib/when.js';
import { planDays } from './ads.js';
import { dropStory, storyView } from './stories.js';
import { unopened, unwatched } from '../lib/ten.js';
import { monthOf, strike } from '../lib/earn.js';
import { drop as dropShot } from '../lib/lamma.js';
import { adView } from '../lib/adserver.js';
import { callCount } from './chats.js';
import { importOsm } from '../lib/osm.js';
import { checkKey, readKey } from '../lib/apns.js';
import { demoState } from '../demo.js';
import { answer, hello, helloPic, host, tell } from '../lib/host.js';
import { aiOn, decide, facts, lookTrouble, lookUp, looked, numbers, tryKey } from '../lib/robot.js';
import { MAKERS, fine, left, letters, sampleOf, spent as voiced, speaks, takeVoice, tongueTrouble, voicesOf, earSpent, heardSecs, wordsOf } from '../lib/tongue.js';
import { everything, halt, heard, held, knows, ours, pack, put, record, voiceOf } from '../lib/pack.js';
import { learned, lessonList, lessons, unlearn } from '../lib/recall.js';
import { opinion, waits } from '../lib/guard.js';
import { dropComment } from '../lib/talk.js';
import * as store from '../lib/store.js';

export function audit(c, action, target = '', details = '') { run('INSERT INTO audit(admin,action,target,details,ip,created_at) VALUES(?,?,?,?,?,?)', c.me, action, String(target), String(details).slice(0, 500), c.ip, now()); }
export const page = (c, size = 40) => ({ size, off: int(c.query.off, 0, 1e6, 0) });
export const paged = (rows, size) => ({ list: rows.slice(0, size), more: rows.length > size });

// ---- the door: the admin panel asks for the password again, every 12 hours
GET('/api/admin/me', { admin: 'any', fresh: false }, (c) => ({ user: card(c.user), role: c.user.admin_role, perms: c.user.admin_role === 'owner' ? PERMS : json(c.user.admin_perms, []), open: c.session.admin_until > now(), totp: !!c.user.totp_on, version: VERSION }));
POST('/api/admin/enter', { admin: 'any', fresh: false, limit: [20, 900] }, async (c) => {
  limit(`admin|${c.me}`, 8, 900);
  if (!(await checkPass(c.body.pass, c.user.pass))) fail(401, 'wrong', 'كلمة المرور غير صحيحة');
  if (c.user.totp_on && !checkTotp(c.me, c.user.totp, latinDigits(c.body.code))) fail(401, 'need_code', 'اكتب رمز تطبيق المصادقة');
  run('UPDATE sessions SET admin_until=? WHERE id=?', now() + 12 * HOUR, c.session.id); audit(c, 'admin.enter'); return { ok: true };
});
POST('/api/admin/leave', { admin: 'any' }, (c) => { run('UPDATE sessions SET admin_until=0 WHERE id=?', c.session.id); return { ok: true }; });

// ---- overview: every number comes from the database
const series = (name, d, n) => Array.from({ length: n }, (_, i) => val('SELECT n FROM counters WHERE day=? AND name=?', d - n + 1 + i, name) || 0);
const REAL = "state<>'deleted' AND demo=0 AND account<>'host'";
function change(cur, prev) { return prev ? Math.round((cur - prev) / prev * 1000) / 10 : null; }
export const revenue = (from, to) => {
  const pay = (k) => val('SELECT COALESCE(SUM(amount),0) FROM payments WHERE kind=? AND state=\'approved\' AND handled_at>=? AND handled_at<?', k, from, to), ads = val('SELECT COALESCE(SUM(spent),0) FROM ad_days WHERE day>=? AND day<?', dayOf(from), dayOf(to));
  return { plus: money(pay('plus')), ads: money(ads), topup: money(pay('topup')), total: money(pay('plus') + ads) };
};
export function waiting() {
  return { places: val("SELECT COUNT(*) FROM places WHERE state='pending' AND source<>'merchant'"), merchants: val("SELECT COUNT(*) FROM merchants WHERE state='pending'"), docs: val("SELECT COUNT(*) FROM merchants WHERE doc_state='pending'"), ads: val("SELECT COUNT(*) FROM ads WHERE state='review'"),
    guard: waits(), reports: val("SELECT COUNT(*) FROM reports WHERE state='open'"), tickets: val("SELECT COUNT(*) FROM tickets WHERE state='open'"), earn: val("SELECT (SELECT COUNT(*) FROM earners WHERE state='ask')+(SELECT COUNT(*) FROM earn_months WHERE state='wait')+(SELECT COUNT(*) FROM payouts WHERE state='pending')"), prizes: val("SELECT COUNT(*) FROM prize_cards WHERE state IN ('found','claimed')"), payments: val("SELECT COUNT(*) FROM payments WHERE state='pending'"), names: val("SELECT COUNT(*) FROM name_requests WHERE state='pending'") };
}
const sysLoad = () => {
  const mem = (() => { try { const m = fs.readFileSync('/sys/fs/cgroup/memory.max', 'utf8').trim(), u = Number(fs.readFileSync('/sys/fs/cgroup/memory.current', 'utf8')); if (m !== 'max') return { used: u, total: Number(m) }; } catch { /* not in a container */ } return { used: os.totalmem() - os.freemem(), total: os.totalmem() }; })();
  const d = (() => { try { const s = fs.statfsSync(cfg.dataDir); return { used: (s.blocks - s.bfree) * s.bsize, total: s.blocks * s.bsize, free: s.bavail * s.bsize }; } catch { return { used: 0, total: 1, free: 0 }; } })();
  return { cpu: Math.min(100, Math.round(os.loadavg()[0] / os.cpus().length * 100)), mem, disk: d, app: process.memoryUsage().rss, media: val('SELECT COALESCE(SUM(size),0) FROM media'), files: val('SELECT COUNT(*) FROM media'), db: ['', '-wal'].reduce((a, x) => a + (fs.existsSync(dbFile + x) ? fs.statSync(dbFile + x).size : 0), 0), ms: avgTime(), up: now() - stats.started, online: onlineCount(), calls: callCount(), requests: stats.requests, errors: stats.errors };
};
// the number says the country; whoever gave none is counted by the city of the profile, and all the cities to choose from are Saudi
const country = `CASE WHEN phone LIKE '+966%' OR (phone IS NULL AND city<>'') THEN 'SA' WHEN phone LIKE '+971%' THEN 'AE' WHEN phone LIKE '+965%' THEN 'KW' WHEN phone LIKE '+974%' THEN 'QA' WHEN phone LIKE '+973%' THEN 'BH' WHEN phone LIKE '+968%' THEN 'OM' WHEN phone IS NULL THEN '' ELSE 'XX' END`;
GET('/api/admin/overview', { admin: 'any' }, (c) => {
  const d = dayOf(), t = now(), wk = t - 7 * DAY, n = oneOf(Number(c.query.days) || 7, [7, 30, 90], 7);
  const users = val(`SELECT COUNT(*) FROM users WHERE ${REAL}`), before = val(`SELECT COUNT(*) FROM users WHERE ${REAL} AND created_at<?`, wk), money30 = revenue(t - 30 * DAY, t + 1), moneyPrev = revenue(t - 60 * DAY, t - 30 * DAY), fin = can(c.user, 'finance');
  const base = val(`SELECT COUNT(*) FROM users WHERE ${REAL} AND created_at<?`, dayStart(d - n + 1)); let run_ = base;
  const growth = Array.from({ length: n }, (_, i) => { const x = d - n + 1 + i; run_ += val(`SELECT COUNT(*) FROM users WHERE ${REAL} AND created_at>=? AND created_at<?`, dayStart(x), dayStart(x + 1)); return { day: dayStr(x), n: run_ }; });
  const adv = Array.from({ length: 7 }, (_, i) => ({ day: dayStr(d - 6 + i), n: val('SELECT COALESCE(SUM(views),0) FROM ad_days WHERE day=?', d - 6 + i) }));
  const merchants = val("SELECT COUNT(*) FROM merchants m JOIN users u ON u.id=m.user WHERE m.state='live' AND u.demo=0"), places = val("SELECT COUNT(*) FROM places WHERE state='live' AND demo=0");
  return {
    kpi: { users, usersUp: change(users, before), plus: val(`SELECT COUNT(*) FROM users WHERE ${REAL} AND plus_until>?`, t), merchants, places, placesUp: change(places, val("SELECT COUNT(*) FROM places WHERE state='live' AND demo=0 AND created_at<?", wk)), online: onlineCount(), today: val(`SELECT COUNT(*) FROM users WHERE ${REAL} AND seen_at>=?`, dayStart(d)),
      ads: fin ? money30.ads : null, revenue: fin ? money30.total : null, revenueUp: fin ? change(money30.total, moneyPrev.total) : null, adsUp: fin ? change(money30.ads, moneyPrev.ads) : null, reports: val("SELECT COUNT(*) FROM reports WHERE state='open'") },
    growth, adDays: adv, money: fin ? money30 : null, waiting: waiting(),
    live: Object.fromEntries(['msg', 'photo', 'video', 'story', 'login', 'signup', 'view', 'call'].map((k) => [k, val('SELECT n FROM counters WHERE day=? AND name=?', d, k) || 0])),
    places: { total: places, ratings: val('SELECT COUNT(*) FROM reviews r JOIN users u ON u.id=r.user WHERE u.demo=0 AND r.created_at>=?', dayStart(d)), checkins: val('SELECT COUNT(*) FROM checkins k JOIN users u ON u.id=k.user WHERE u.demo=0 AND k.created_at>=?', dayStart(d)), points: all("SELECT id,name,category,lat,lng,(featured_until>?) featured FROM places WHERE state='live' ORDER BY ratings DESC, id DESC LIMIT 120", t) },
    where: all(`SELECT ${country} k, COUNT(*) n FROM users WHERE ${REAL} GROUP BY k ORDER BY n DESC`), cities: all(`SELECT city k, COUNT(*) n FROM users WHERE ${REAL} AND city<>'' GROUP BY city ORDER BY n DESC LIMIT 8`),
    ads: can(c.user, 'ads') ? all("SELECT * FROM ads WHERE state='active' ORDER BY id DESC LIMIT 8").map((a) => adView(a, c.me)) : [], recent: feed(), system: sysLoad(), backup: listBackups()[0] || null, demo: demoState(), version: VERSION,
  };
});
function feed() {
  const L = [];
  for (const m of all("SELECT m.*, u.name FROM merchants m JOIN users u ON u.id=m.user WHERE u.demo=0 ORDER BY m.created_at DESC LIMIT 6")) L.push({ at: m.created_at, kind: 'merchant', title: m.business, state: m.state, link: 'merchants' });
  for (const a of all('SELECT a.id,a.title,a.state,a.created_at FROM ads a JOIN users u ON u.id=a.owner WHERE u.demo=0 ORDER BY a.id DESC LIMIT 6')) L.push({ at: a.created_at, kind: 'ad', title: a.title, state: a.state, link: 'ads' });
  for (const p of all("SELECT name,state,created_at FROM places WHERE demo=0 AND source IN ('user','merchant') ORDER BY id DESC LIMIT 6")) L.push({ at: p.created_at, kind: 'place', title: p.name, state: p.state, link: 'places' });
  for (const r of all('SELECT kind,reason,state,created_at FROM reports ORDER BY id DESC LIMIT 6')) L.push({ at: r.created_at, kind: 'report', title: r.reason, sub: r.kind, state: r.state, link: 'reports' });
  for (const u of all(`SELECT name,created_at FROM users WHERE ${REAL} ORDER BY id DESC LIMIT 6`)) L.push({ at: u.created_at, kind: 'user', title: u.name, state: 'new', link: 'users' });
  return L.sort((a, b) => b.at - a.at).slice(0, 8);
}
GET('/api/admin/waiting', { admin: 'any' }, () => waiting());
GET('/api/admin/stats', { admin: 'any' }, (c) => {
  const n = oneOf(Number(c.query.days) || 30, [7, 30, 90], 30), d = dayOf();
  return { days: Array.from({ length: n }, (_, i) => dayStr(d - n + 1 + i)), series: Object.fromEntries(['signup', 'active', 'msg', 'photo', 'video', 'story', 'view', 'comment', 'checkin', 'review', 'call'].map((k) => [k, series(k, d, n)])),
    top: all("SELECT * FROM stories WHERE audience='public' AND state='live' ORDER BY views DESC LIMIT 8").map((s) => storyView(s, c.me)), topPlaces: all("SELECT * FROM places WHERE state='live' ORDER BY ratings DESC, stars DESC LIMIT 8").map((p) => placeCard(p)), genders: all(`SELECT COALESCE(NULLIF(gender,''),'-') k, COUNT(*) n FROM users WHERE ${REAL} GROUP BY k`),
    ages: all(`SELECT CASE WHEN birth IS NULL THEN '-' WHEN a<18 THEN '13-17' WHEN a<25 THEN '18-24' WHEN a<35 THEN '25-34' WHEN a<45 THEN '35-44' ELSE '45+' END k, COUNT(*) n FROM (SELECT birth, CAST((julianday('now')-julianday(birth))/365.25 AS INTEGER) a FROM users WHERE ${REAL}) GROUP BY k ORDER BY k`) };
});

// ---- users
const uRow = (u) => ({ ...card(u), phone: u.phone, email: u.email, emailOk: !!u.email_ok, city: u.city, state: u.state, until: u.state_until, note: u.state_note, plusUntil: u.plus_until > now() ? u.plus_until : 0, score: u.score, at: u.created_at, seen: u.seen_at, role: u.admin_role, demo: !!u.demo });
GET('/api/admin/users', { admin: 'users' }, (c) => {
  const p = page(c), s = String(c.query.q || '').trim(), f = c.query.f || ''; let w = "state<>'deleted'"; const a = [];
  if (s) { w += " AND (search LIKE ? ESCAPE '\\' OR phone LIKE ? OR email LIKE ? OR id=?)"; const d = latinDigits(s).replace(/^0/, ''); a.push(like(s), `%${d.replace(/[%_]/g, '')}%`, `%${d.toLowerCase().replace(/[%_]/g, '')}%`, Number(d) || 0); }
  if (f === 'plus') w += ` AND plus_until>${now()}`; else if (f === 'shop') w += " AND account='merchant'"; else if (f === 'admin') w += ' AND admin_role IS NOT NULL'; else if (f === 'stopped') w += " AND state IN ('suspended','banned')"; else if (f === 'verified') w += ' AND verified=1'; else if (f === 'demo') w += ' AND demo=1';
  if (f !== 'demo') w += " AND demo=0 AND account<>'host'";
  return { ...paged(all(`SELECT * FROM users WHERE ${w} ORDER BY id DESC LIMIT ? OFFSET ?`, ...a, p.size + 1, p.off).map(uRow), p.size), total: val(`SELECT COUNT(*) FROM users WHERE ${w}`, ...a) };
});
GET('/api/admin/users/:id', { admin: 'users' }, (c) => {
  const u = alive(int(c.params.id, 1, 1e12)); if (!u) notFound();
  return { user: { ...uRow(u), birth: u.birth, gender: u.gender, bio: u.bio, perms: json(u.admin_perms, []), totp: !!u.totp_on, counts: counts(u.id), storage: val('SELECT COALESCE(SUM(size),0) FROM media WHERE owner=?', u.id) }, reports: all('SELECT id,kind,reason,state,action,created_at at FROM reports WHERE about=? ORDER BY id DESC LIMIT 20', u.id),
    devices: all('SELECT used_at at, agent FROM sessions WHERE user=? ORDER BY used_at DESC LIMIT 10', u.id), payments: all('SELECT kind,plan,amount,state,created_at at FROM payments WHERE user=? ORDER BY id DESC LIMIT 10', u.id), merchant: one('SELECT business,state,verified,balance FROM merchants WHERE user=?', u.id) || null, log: all("SELECT action,details,created_at at FROM audit WHERE target=? AND action LIKE 'user.%' ORDER BY id DESC LIMIT 20", String(u.id)) };
});
function subject(c) {
  const u = alive(int(c.params.id, 1, 1e12)); if (!u) notFound(); if (u.id === c.me) bad('ما تقدر تطبق هذا على حسابك');
  if (u.admin_role && c.user.admin_role !== 'owner') denied('هذا حساب إداري، المالك فقط يقدر'); return u;
}
export function stop(c, u, days, why) {
  run('UPDATE users SET state=?, state_until=?, state_note=? WHERE id=?', days ? 'suspended' : 'banned', days ? now() + days * DAY : null, why, u.id);
  for (const s of all('SELECT id FROM sessions WHERE user=?', u.id)) endSession(s.id); forgetSaved(u.id); dropUser(u.id);
  audit(c, days ? 'user.suspend' : 'user.ban', u.id, `${days ? days + ' يوم · ' : ''}${why}`);
}
POST('/api/admin/users/:id/:what', { admin: 'users' }, async (c) => {
  const what = oneOf(c.params.what, ['stop', 'resume', 'verify', 'plus', 'reset', 'signout', 'erase', 'note']), u = subject(c), b = c.body;
  if (what === 'stop') stop(c, u, int(b.days, 0, 3650, 0), text(b.why, 200, { min: 3, name: 'السبب' }));
  if (what === 'resume') { run("UPDATE users SET state='active', state_until=NULL, state_note=NULL WHERE id=?", u.id); audit(c, 'user.resume', u.id); }
  if (what === 'verify') { run('UPDATE users SET verified=? WHERE id=?', b.on ? 1 : 0, u.id); audit(c, b.on ? 'user.verify' : 'user.unverify', u.id); if (b.on) note(u.id, 'system', { title: 'تم توثيق حسابك', link: '/me' }); emit(u.id, 'me', {}); }
  if (what === 'plus') { if (!can(c.user, 'finance')) denied(); const d = int(b.days, 0, 3650); run('UPDATE users SET plus_until=? WHERE id=?', d ? Math.max(now(), u.plus_until) + d * DAY : 0, u.id); audit(c, d ? 'user.plus' : 'user.plus_off', u.id, d ? `${d} يومًا` : ''); if (d) note(u.id, 'system', { title: `فُعّل BLINKCHAT PLUS لمدة ${numbered(d, 'يوم واحد', 'يومين', 'أيام', 'يومًا')}`, link: '/plus' }); emit(u.id, 'me', {}); }
  if (what === 'reset') { const code = makeCode(u.id, 'reset', null, 24 * 60); audit(c, 'user.reset', u.id); return { code }; }
  if (what === 'signout') { endOthers(u.id); forgetSaved(u.id); dropUser(u.id); audit(c, 'user.signout', u.id); }
  if (what === 'erase') { if (c.user.admin_role !== 'owner') denied('الحذف النهائي للمالك فقط'); if (!(await checkPass(b.pass, c.user.pass))) fail(403, 'wrong', 'كلمة المرور غير صحيحة'); audit(c, 'user.erase', u.id, u.username); eraseUser(u.id); return { ok: true, gone: true }; }
  if (what === 'note') { note(u.id, 'system', { title: text(b.title, 80, { min: 2, name: 'العنوان' }), body: text(b.body, 300) }); audit(c, 'user.note', u.id, b.title); }
  return { user: uRow(user(u.id)) };
});

// ---- usernames
GET('/api/admin/names', { admin: 'users' }, () => ({ requests: all("SELECT r.*, u.name, u.username FROM name_requests r JOIN users u ON u.id=r.user ORDER BY (r.state='pending') DESC, r.id DESC LIMIT 100"), reserved: all('SELECT ukey name, note, price, created_at at FROM names ORDER BY LENGTH(ukey), ukey LIMIT 500'), rare: all("SELECT id,username,name FROM users WHERE LENGTH(ukey)<=3 AND state<>'deleted' ORDER BY LENGTH(ukey), ukey"), rules: S().names }));
GET('/api/admin/names/check', { admin: 'users' }, (c) => { const r = look(c.query.name || ''), u = one('SELECT id,name,username FROM users WHERE ukey=?', r.name); return { ...r, by: u || undefined }; });
POST('/api/admin/names', { admin: 'users' }, (c) => {
  const list = String(c.body.names || '').split(/[\s,،]+/).map(clean).filter(Boolean).slice(0, 200), done = [], skipped = [];
  for (const n of list) if (shape(n) || one('SELECT 1 FROM users WHERE ukey=?', n)) skipped.push(n); else { reserve(n, text(c.body.note, 100), c.body.price ? num(c.body.price, 0, 1e6) : null, c.me); done.push(n); }
  if (!done.length) bad(skipped.length ? 'هذي اليوزرات مستخدمة أو غير صالحة' : 'اكتب يوزر واحد على الأقل'); audit(c, 'names.reserve', done.join(' ')); return { done, skipped };
});
DEL('/api/admin/names/:name', { admin: 'users' }, (c) => { run('DELETE FROM names WHERE ukey=?', clean(c.params.name)); audit(c, 'names.release', c.params.name); return { ok: true }; });
POST('/api/admin/names/give', { admin: 'users' }, (c) => {
  const u = one("SELECT * FROM users WHERE ukey=? AND state<>'deleted'", clean(c.body.user).replace(/^@/, '')); if (!u) notFound('الحساب غير موجود');
  const n = clean(c.body.name), r = look(n); if (['bad', 'taken'].includes(r.state)) bad(r.message); if (n.length === 1 && c.user.admin_role !== 'owner') denied('اليوزر الأحادي يمنحه المالك فقط');
  give(u.id, n); run('UPDATE users SET search=? WHERE id=?', fold(`${u.name} ${n}`), u.id); note(u.id, 'system', { title: `أصبح اسم المستخدم ${n}`, link: '/me' }); emit(u.id, 'me', {}); audit(c, 'names.give', u.id, `${u.username} ← ${n}`); return { ok: true };
});
POST('/api/admin/names/take/:id', { admin: 'users' }, (c) => { const u = subject(c), n = `user${10000 + u.id}`; if (one('SELECT 1 FROM users WHERE ukey=?', n)) bad('حاول مرة أخرى'); const old = u.ukey; give(u.id, n); run('UPDATE users SET search=? WHERE id=?', fold(`${u.name} ${n}`), u.id); reserve(old, 'مسحوب من صاحبه', null, c.me); note(u.id, 'system', { title: `سحبت الإدارة اسم المستخدم ${old}`, body: `اسم المستخدم الحالي ${n}` }); emit(u.id, 'me', {}); audit(c, 'names.take', u.id, old); return { ok: true }; });
POST('/api/admin/names/requests/:id', { admin: 'users' }, (c) => {
  const r = one("SELECT * FROM name_requests WHERE id=? AND state='pending'", int(c.params.id, 1, 1e12)); if (!r) notFound(); const ok = !!c.body.ok, reply = text(c.body.reply, 200);
  if (ok) { const l = look(r.wanted, r.user); if (['bad', 'taken'].includes(l.state)) bad(l.message); const u = user(r.user); give(r.user, r.wanted); run('UPDATE users SET search=? WHERE id=?', fold(`${u.name} ${r.wanted}`), r.user); emit(r.user, 'me', {}); }
  run('UPDATE name_requests SET state=?, reply=?, handled_by=?, handled_at=? WHERE id=?', ok ? 'approved' : 'rejected', reply, c.me, now(), r.id); note(r.user, 'system', { title: ok ? `وافقت الإدارة: اسم المستخدم ${r.wanted}` : `اعتذرت الإدارة عن اسم المستخدم ${r.wanted}`, body: reply, link: '/settings/username' }); audit(c, ok ? 'names.approve' : 'names.reject', r.user, r.wanted); return { ok: true };
});

// ---- merchants
GET('/api/admin/merchants', { admin: 'merchants' }, (c) => {
  const f = c.query.f || '', p = page(c), w = f === 'docs' ? "m.doc_state='pending'" : ['pending', 'live', 'rejected', 'stopped'].includes(f) ? `m.state='${f}'` : '1=1', s = String(c.query.q || '').trim();
  const rows = all(`SELECT m.*, u.name uname, u.username, u.demo, u.phone, u.email FROM merchants m JOIN users u ON u.id=m.user WHERE ${w} AND (?1='' OR u.search LIKE ?2 ESCAPE '\\' OR m.business LIKE ?3) ORDER BY (m.state='pending' OR m.doc_state='pending') DESC, m.created_at DESC LIMIT ?4 OFFSET ?5`, s, like(s), `%${s.replace(/[%_]/g, '')}%`, p.size + 1, p.off);
  return { ...paged(rows.map((m) => ({ user: card(user(m.user)), phone: m.phone, email: m.email, business: m.business, category: m.category, licence: m.licence, state: m.state, note: m.note, verified: !!m.verified, doc: m.doc, docState: m.doc_state, balance: money(m.balance), at: m.created_at, place: m.place ? placeCard(one('SELECT * FROM places WHERE id=?', m.place)) : null, ads: val('SELECT COUNT(*) FROM ads WHERE owner=?', m.user) })), p.size) };
});
POST('/api/admin/merchants/:id/:what', { admin: 'merchants' }, (c) => {
  const id = int(c.params.id, 1, 1e12), m = one('SELECT * FROM merchants WHERE user=?', id), what = oneOf(c.params.what, ['approve', 'reject', 'stop', 'verify', 'unverify', 'refuse', 'balance']), why = text(c.body.why, 200); if (!m) notFound();
  if (what === 'approve') tx(() => { run("UPDATE merchants SET state='live', note=NULL, approved_at=? WHERE user=?", now(), id); if (m.place) run("UPDATE places SET state='live', owner=COALESCE(owner,?) WHERE id=?", id, m.place); note(id, 'system', { title: 'تم اعتماد حساب التاجر', body: 'يمكنك الآن نشر عروضك وإعلاناتك', link: '/merchant' }); });
  if (what === 'reject') { run("UPDATE merchants SET state='rejected', note=? WHERE user=?", why, id); if (m.place) run("UPDATE places SET state='rejected', note=? WHERE id=? AND state='pending'", why, m.place); note(id, 'system', { title: 'اعتذرنا عن طلب حساب التاجر', body: why, link: '/merchant' }); }
  if (what === 'stop') { run("UPDATE merchants SET state='stopped', note=? WHERE user=?", why, id); run("UPDATE ads SET state='paused' WHERE owner=? AND state='active'", id); note(id, 'system', { title: 'تم إيقاف حساب التاجر', body: why }); }
  if (what === 'verify' || what === 'unverify') { const on = what === 'verify' ? 1 : 0; run('UPDATE merchants SET verified=?, doc_state=? WHERE user=?', on, on ? 'approved' : 'none', id); run('UPDATE places SET verified=? WHERE owner=?', on, id); run('UPDATE users SET verified=? WHERE id=?', on, id); if (on) note(id, 'system', { title: 'تم توثيق منشأتك', link: '/merchant' }); }
  if (what === 'refuse') { run("UPDATE merchants SET doc_state='rejected', note=? WHERE user=?", why, id); note(id, 'system', { title: 'مستند التوثيق غير مقبول', body: why, link: '/merchant' }); }
  if (what === 'balance') { if (!can(c.user, 'finance')) denied(); const n = num(c.body.amount, -1e6, 1e6); run('UPDATE merchants SET balance=MAX(0,balance+?) WHERE user=?', n, id); note(id, 'ad', { title: n >= 0 ? `أضفنا ${money(n)} ريال إلى رصيد إعلاناتك` : `خصمنا ${money(-n)} ريال من رصيد إعلاناتك`, body: why, link: '/ads/mine' }); }
  audit(c, 'merchant.' + what, id, what === 'balance' ? `${c.body.amount} · ${why}` : why); emit(id, 'me', {}); return { ok: true };
});

// ---- places, offers, reviews
GET('/api/admin/places', { admin: 'places' }, (c) => {
  const p = page(c), f = c.query.f || '', s = String(c.query.q || '').trim(); let w = '1=1'; if (['pending', 'live', 'rejected'].includes(f)) w = `state='${f}'`; if (f === 'featured') w = `featured_until>${now()}`; if (f === 'osm') w = "source='osm'";
  const rows = all(`SELECT * FROM places WHERE ${w} AND (?1='' OR search LIKE ?2 ESCAPE '\\') ORDER BY (state='pending') DESC, id DESC LIMIT ?3 OFFSET ?4`, s, like(s), p.size + 1, p.off);
  return { ...paged(rows.map((x) => ({ ...placeCard(x), state: x.state, source: x.source, phone: x.phone, address: x.address, about: x.about, website: x.website, hours: x.hours, note: x.note, by: x.added_by ? card(user(x.added_by)) : null, owner: x.owner ? card(user(x.owner)) : null, featuredUntil: x.featured_until > now() ? x.featured_until : 0, at: x.created_at })), p.size), total: val(`SELECT COUNT(*) FROM places WHERE ${w}`) };
});
PATCH('/api/admin/places/:id', { admin: 'places' }, (c) => { const p = one('SELECT * FROM places WHERE id=?', int(c.params.id, 1, 1e12)); if (!p) notFound(); setFields('places', p.id, placeFields(c.body, p)); audit(c, 'place.edit', p.id, p.name); return { ok: true }; });
POST('/api/admin/places/:id/:what', { admin: 'places' }, (c) => {
  const p = one('SELECT * FROM places WHERE id=?', int(c.params.id, 1, 1e12)), what = oneOf(c.params.what, ['approve', 'reject', 'feature', 'verify', 'delete']), why = text(c.body.why, 200); if (!p) notFound();
  if (what === 'approve') { run("UPDATE places SET state='live', note=NULL WHERE id=?", p.id); if (p.added_by) note(p.added_by, 'place', { title: `تمت إضافة ${p.name} في BLINK PLACES`, link: `/p/${p.id}` }); }
  if (what === 'reject') { run("UPDATE places SET state='rejected', note=? WHERE id=?", why, p.id); if (p.added_by) note(p.added_by, 'place', { title: `لم نعتمد إضافة ${p.name}`, body: why }); }
  if (what === 'feature') run('UPDATE places SET featured_until=? WHERE id=?', now() + int(c.body.days, 0, 365, 0) * DAY, p.id);
  if (what === 'verify') run('UPDATE places SET verified=? WHERE id=?', c.body.on ? 1 : 0, p.id);
  if (what === 'delete') { media.unlink('place', p.id); run('UPDATE merchants SET place=NULL WHERE place=?', p.id); run('UPDATE stories SET place=NULL WHERE place=?', p.id); run('DELETE FROM places WHERE id=?', p.id); }
  audit(c, 'place.' + what, p.id, `${p.name} ${why}`); return { ok: true };
});
POST('/api/admin/places/import', { admin: 'places', limit: [12, 3600] }, async (c) => {
  const at = point(c.body.lat, c.body.lng), r = num(c.body.km, 0.5, 15, 3), cats = (Array.isArray(c.body.cats) ? c.body.cats : []).filter((x) => CATS.includes(x)); if (!cats.length) bad('اختر تصنيف واحد على الأقل');
  const out = await importOsm(at, r, cats, text(c.body.city, 40)); audit(c, 'place.import', `${at.lat},${at.lng}`, `${out.added} مكان`); return out;
});
GET('/api/admin/offers', { admin: 'places' }, () => ({ list: all('SELECT o.*, p.name place_name FROM offers o JOIN places p ON p.id=o.place ORDER BY o.id DESC LIMIT 200').map((o) => ({ id: o.id, title: o.title, details: o.details, percent: o.percent, code: o.code, starts: dayStr(o.starts), ends: dayStr(o.ends), pin: pinOf(o), when: whenText({ days: o.days, from: o.from_min, to: o.to_min }), on: o.state === 'live' && onNow({ days: o.days, from: o.from_min, to: o.to_min, starts: o.starts, ends: o.ends }), state: o.state === 'live' && o.ends < dayOf() ? 'ended' : o.state, place: o.place_name, placeId: o.place })) }));
DEL('/api/admin/offers/:id', { admin: 'places' }, (c) => { const o = one('SELECT o.*, p.owner FROM offers o JOIN places p ON p.id=o.place WHERE o.id=?', int(c.params.id, 1, 1e12)); if (!o) notFound(); media.unlink('offer', o.id); run('DELETE FROM offers WHERE id=?', o.id); if (o.owner) note(o.owner, 'place', { title: `حذفت الإدارة عرض «${o.title}»`, body: text(c.body.why, 200), link: '/merchant' }); audit(c, 'offer.delete', o.id, o.title); return { ok: true }; });
GET('/api/admin/reviews', { admin: 'places' }, (c) => { const p = page(c), n = int(c.query.stars, 0, 5, 0); return paged(all(`SELECT r.*, p.name place_name FROM reviews r JOIN places p ON p.id=r.place ${n ? 'WHERE r.stars=' + n : ''} ORDER BY r.id DESC LIMIT ? OFFSET ?`, p.size + 1, p.off).map((r) => ({ id: r.id, user: card(user(r.user)), stars: r.stars, body: r.body, media: json(r.media, []).map(media.info).filter(Boolean), at: r.created_at, place: r.place_name, placeId: r.place, reply: r.reply })), p.size); });
DEL('/api/admin/reviews/:id', { admin: 'places' }, (c) => { const r = one('SELECT * FROM reviews WHERE id=?', int(c.params.id, 1, 1e12)); if (!r) notFound(); media.unlink('review', r.id); run('DELETE FROM reviews WHERE id=?', r.id); recount(r.place); note(r.user, 'system', { title: 'حذفت الإدارة تقييمك', body: text(c.body.why, 200) }); audit(c, 'review.delete', r.id, r.body); return { ok: true }; });

// ---- ads
GET('/api/admin/ads', { admin: 'ads' }, (c) => {
  const p = page(c), f = c.query.f || '', w = ['review', 'active', 'paused', 'ended', 'rejected'].includes(f) ? `a.state='${f}'` : '1=1';
  return paged(all(`SELECT a.* FROM ads a WHERE ${w} ORDER BY (a.state='review') DESC, a.id DESC LIMIT ? OFFSET ?`, p.size + 1, p.off).map((a) => ({ ...adView(a, c.me), state: a.state, note: a.note, budget: a.budget, budgetKind: a.budget_kind, starts: dayStr(a.starts), ends: dayStr(a.ends), spent: money(a.spent), views: a.views, clicks: a.clicks, cities: json(a.cities, []), gender: a.gender, ageMin: a.age_min, ageMax: a.age_max, interests: json(a.interests, []), at: a.created_at, balance: money(val('SELECT balance FROM merchants WHERE user=?', a.owner) || 0) })), p.size);
});
POST('/api/admin/ads/:id/:what', { admin: 'ads' }, (c) => {
  const a = one('SELECT * FROM ads WHERE id=?', int(c.params.id, 1, 1e12)), what = oneOf(c.params.what, ['approve', 'reject', 'pause', 'delete']), why = text(c.body.why, 200); if (!a) notFound();
  if (what === 'approve') { run("UPDATE ads SET state='active', note=NULL, approved_at=? WHERE id=?", now(), a.id); note(a.owner, 'ad', { title: `تم قبول إعلانك «${a.title}»`, link: `/ads/mine/${a.id}` }); for (const x of all('SELECT user FROM ad_alerts WHERE merchant=? LIMIT 5000', a.owner)) note(x.user, 'ad', { actor: a.owner, title: `إعلان جديد: ${a.title}`, link: `/ad/${a.id}` }); }
  if (what === 'reject') { run("UPDATE ads SET state='rejected', note=? WHERE id=?", why, a.id); note(a.owner, 'ad', { title: `لم نقبل إعلانك «${a.title}»`, body: why, link: `/ads/mine/${a.id}` }); }
  if (what === 'pause') run("UPDATE ads SET state='paused' WHERE id=?", a.id); if (what === 'delete') { media.unlink('ad', a.id); run('DELETE FROM ads WHERE id=?', a.id); }
  audit(c, 'ad.' + what, a.id, `${a.title} ${why}`); return { ok: true };
});

// ---- public posts
GET('/api/admin/content', { admin: 'content' }, (c) => { const p = page(c, 36), s = String(c.query.q || '').trim(); return paged(all("SELECT * FROM stories WHERE (audience='public' OR (audience='followers' AND wide=1)) AND state='live' AND (?1='' OR search LIKE ?2 ESCAPE '\\' OR user IN (SELECT id FROM users WHERE search LIKE ?2 ESCAPE '\\')) ORDER BY id DESC LIMIT ?3 OFFSET ?4", s, like(s), p.size + 1, p.off).map((x) => storyView(x, c.me)), p.size); });
DEL('/api/admin/content/:id', { admin: 'content' }, (c) => { const s = one('SELECT * FROM stories WHERE id=?', int(c.params.id, 1, 1e12)); if (!s) notFound(); const why = text(c.body.why, 200); unwatched(s); strike(s.user); dropStory(s); note(s.user, 'system', { title: 'حذفت الإدارة إحدى بلينكساتك', body: why, link: '/settings/account' }); audit(c, 'content.delete', s.id, why); return { ok: true }; });

// ---- reports: the supervisor sees only what was reported, never a person's other chats
GET('/api/admin/reports', { admin: 'reports' }, (c) => { const p = page(c), f = oneOf(c.query.f || 'open', ['open', 'closed'], 'open'); return paged(all(`SELECT * FROM reports WHERE state${f === 'open' ? "='open'" : "<>'open'"} ORDER BY id DESC LIMIT ? OFFSET ?`, p.size + 1, p.off).map((r) => { const x = json(r.copy, {}); return { id: r.id, kind: r.kind, ref: r.ref, reason: r.reason, details: r.details, copy: { ...x, files: undefined }, files: (x.files || []).map(media.info).filter(Boolean), reporter: card(user(r.reporter)), about: r.about ? { ...card(user(r.about)), state: user(r.about)?.state, reports: val('SELECT COUNT(*) FROM reports WHERE about=?', r.about) } : null, ai: opinion('report', r.id), state: r.state, action: r.action, at: r.created_at, doneAt: r.handled_at, by: r.handled_by ? user(r.handled_by)?.name : undefined }; }), p.size); });
export function removeReported(kind, ref) {
  if (kind === 'story') { const s = one('SELECT * FROM stories WHERE id=?', ref); if (s) { unwatched(s); strike(s.user); dropStory(s); } }
  if (kind === 'comment') dropComment(ref);
  if (kind === 'shot') { const s = one('SELECT * FROM lamma_shots WHERE id=?', ref); if (s) dropShot(s); }
  if (kind === 'sound') run("UPDATE sounds SET state='hidden' WHERE id=?", ref); // it falls silent everywhere, and can be brought back if the complaint was wrong
  if (kind === 'message') { const m = one('SELECT * FROM messages WHERE id=?', ref); if (m) { if (m.kind === 'snap') unopened(m); media.unlink('msg', m.id); run("UPDATE messages SET deleted=1, body='', media=NULL, meta='{}' WHERE id=?", ref); } }
  if (kind === 'review') { const r = one('SELECT * FROM reviews WHERE id=?', ref); if (r) { media.unlink('review', ref); run('DELETE FROM reviews WHERE id=?', ref); recount(r.place); } }
  if (kind === 'place') run("UPDATE places SET state='rejected' WHERE id=?", ref);
  if (kind === 'ad') run("UPDATE ads SET state='rejected' WHERE id=?", ref);
  if (kind === 'user') { const u = user(ref); if (u) { media.unlink('avatar', ref); media.unlink('cover', ref); media.unlink('figure', ref); run("UPDATE users SET avatar=NULL, cover=NULL, figure=NULL, bio='', status='' WHERE id=?", ref); } }
}
POST('/api/admin/reports/:id', { admin: 'reports' }, (c) => {
  const r = one("SELECT * FROM reports WHERE id=? AND state='open'", int(c.params.id, 1, 1e12)); if (!r) notFound('تمت معالجة البلاغ'); const act = oneOf(c.body.action, ['dismiss', 'remove', 'warn', 'suspend', 'ban']), u = r.about ? alive(r.about) : null, why = text(c.body.why, 200) || 'مخالفة شروط الاستخدام';
  if (['warn', 'suspend', 'ban'].includes(act)) { if (!u) bad('الحساب غير موجود'); if (u.admin_role) denied('هذا حساب إداري'); }
  if (act !== 'dismiss') { if (act !== 'warn' || c.body.remove) removeReported(r.kind, r.ref); }
  if (act === 'warn') note(u.id, 'system', { title: 'تنبيه من الإدارة', body: why, link: '/settings/account' }); if (act === 'suspend') stop(c, u, int(c.body.days, 1, 365, 7), why); if (act === 'ban') stop(c, u, 0, why); if (act === 'remove' && u) note(u.id, 'system', { title: 'حذفت الإدارة محتوى مخالفًا لك', body: why, link: '/settings/account' });
  // every open report about the same thing is answered together
  for (const x of all("SELECT * FROM reports WHERE kind=? AND ref=? AND state='open'", r.kind, r.ref)) { run('UPDATE reports SET state=?, action=?, handled_by=?, handled_at=? WHERE id=?', act === 'dismiss' ? 'dismissed' : 'resolved', act, c.me, now(), x.id); note(x.reporter, 'system', { title: act === 'dismiss' ? 'راجعنا بلاغك ولم نجد مخالفة' : 'راجعنا بلاغك واتخذنا إجراءً. شكرًا لك.', link: '/settings/reports' }); }
  audit(c, 'report.' + act, r.id, why); return { ok: true };
});

// ---- money
GET('/api/admin/payments', { admin: 'finance' }, (c) => {
  const p = page(c), f = c.query.f || '', w = ['pending', 'approved', 'rejected', 'cancelled'].includes(f) ? `state='${f}'` : '1=1', t = now(), m = new Date(t + 3 * HOUR);
  const months = Array.from({ length: 6 }, (_, i) => { const a = Date.UTC(m.getUTCFullYear(), m.getUTCMonth() - 5 + i, 1) - 3 * HOUR, b = Date.UTC(m.getUTCFullYear(), m.getUTCMonth() - 4 + i, 1) - 3 * HOUR; return { month: new Date(a + 3 * HOUR).toISOString().slice(0, 7), ...revenue(a, b) }; });
  return { ...paged(all(`SELECT * FROM payments WHERE ${w} ORDER BY (state='pending') DESC, id DESC LIMIT ? OFFSET ?`, p.size + 1, p.off).map((x) => ({ id: x.id, user: card(user(x.user)), for: x.for_user ? card(user(x.for_user)) : null, kind: x.kind, plan: x.plan, amount: x.amount, code: x.code, state: x.state, note: x.note, reply: x.reply, at: x.created_at, doneAt: x.handled_at })), p.size), months, balances: money(val('SELECT COALESCE(SUM(balance),0) FROM merchants m JOIN users u ON u.id=m.user WHERE u.demo=0')), all: revenue(0, t + 1) };
});
POST('/api/admin/payments/:id', { admin: 'finance' }, (c) => {
  const p = one("SELECT * FROM payments WHERE id=? AND state='pending'", int(c.params.id, 1, 1e12)); if (!p) notFound('تمت معالجة الطلب'); const ok = !!c.body.ok, reply = text(c.body.reply, 200), to = p.for_user || p.user;
  tx(() => {
    run('UPDATE payments SET state=?, reply=?, handled_by=?, handled_at=? WHERE id=?', ok ? 'approved' : 'rejected', reply, c.me, now(), p.id);
    if (ok && p.kind === 'plus') run('UPDATE users SET plus_until=MAX(plus_until,?)+? WHERE id=?', now(), planDays(p.plan) * DAY, to); if (ok && p.kind === 'topup') run('UPDATE merchants SET balance=balance+? WHERE user=?', p.amount, p.user);
  });
  if (p.kind === 'plus') { note(p.user, 'system', { title: ok ? 'وصلت حوالتك وفُعّل BLINKCHAT PLUS' : 'لم نعتمد طلب الاشتراك', body: reply, link: '/plus' }); if (ok && to !== p.user) note(to, 'system', { actor: p.user, title: 'أهداك اشتراك BLINKCHAT PLUS', link: '/plus' }); emit(to, 'me', {}); } else note(p.user, 'ad', { title: ok ? `أُضيف ${money(p.amount)} ريال إلى رصيد إعلاناتك` : 'لم نعتمد طلب شحن الرصيد', body: reply, link: '/ads/mine' });
  emit(p.user, 'me', {}); audit(c, ok ? 'payment.approve' : 'payment.reject', p.id, `${p.code} · ${p.amount} · ${reply}`); return { ok: true };
});

// ---- messages to everyone, and support
const audienceSql = { all: '1=1', plus: 'plus_until>@now', shop: "account='merchant'", city: 'city=@city' };
GET('/api/admin/broadcast', { admin: 'broadcast' }, () => ({ log: all("SELECT a.*, u.name FROM audit a LEFT JOIN users u ON u.id=a.admin WHERE action='broadcast' ORDER BY a.id DESC LIMIT 30").map((a) => ({ id: a.id, title: a.target, details: a.details, at: a.created_at, by: a.name })), reach: { all: val(`SELECT COUNT(*) FROM users WHERE ${REAL} AND state='active'`), plus: val(`SELECT COUNT(*) FROM users WHERE ${REAL} AND plus_until>?`, now()), shop: val(`SELECT COUNT(*) FROM users WHERE ${REAL} AND account='merchant'`), push: val('SELECT COUNT(DISTINCT user) FROM push_subs') } }));
POST('/api/admin/broadcast', { admin: 'broadcast', limit: [10, 3600] }, (c) => {
  const to = oneOf(c.body.to, Object.keys(audienceSql)), title = text(c.body.title, 80, { min: 3, name: 'العنوان' }), body = text(c.body.body, 300, { lines: true }), city = text(c.body.city, 40);
  const ids = all(`SELECT id FROM users WHERE ${REAL} AND state='active' AND ${audienceSql[to].replace('@now', String(now())).replace('@city', '?')}`, ...(to === 'city' ? [city] : [])).map((r) => r.id);
  let i = 0; const chat = c.body.as === 'chat', step = () => { for (const id of ids.slice(i, i + 200)) if (chat) tell(id, [title, body].filter(Boolean).join('\n')); else note(id, 'news', { title, body, link: '/notes' }); i += 200; if (i < ids.length) setTimeout(step, 250); }; step();
  audit(c, 'broadcast', title, `${ids.length} مستخدم${to === 'city' ? ' · ' + city : ''}${chat ? ' · في المحادثات' : ''}`); return { sent: ids.length };
});
// the questions: open (a person has to answer), auto (the robot has answered), closed. Of the chat with the team, what was said since the question began
const said = (t) => { const h = host(), conv = one('SELECT id FROM convs WHERE pair=?', pair(h, t.user).join(':'))?.id; const from = conv && val('SELECT MIN(id) FROM messages WHERE conv=? AND sender=? AND created_at>=?', conv, t.user, t.created_at - 2000); return from ? all("SELECT sender,body,media,meta FROM messages WHERE conv=? AND id>=? AND deleted=0 AND kind IN ('text','image','sticker') ORDER BY id DESC LIMIT 16", conv, from).reverse().map((m) => ({ me: m.sender === h, auto: /"auto":true/.test(m.meta) || undefined, text: m.body || '', pic: m.media || undefined })) : []; };
GET('/api/admin/tickets', { admin: 'support' }, (c) => { const p = page(c), f = oneOf(c.query.f || 'open', ['open', 'auto', 'closed'], 'open'); return paged(all('SELECT * FROM tickets WHERE state=? ORDER BY urgent DESC, id DESC LIMIT ? OFFSET ?', f, p.size + 1, p.off).map((t) => ({ id: t.id, user: card(user(t.user)), kind: t.kind, body: t.body, media: t.media, pics: all("SELECT media FROM media_refs WHERE scope='ticket' AND ref=?", t.id).map((r) => r.media), state: t.state, reply: t.reply, auto: t.auto || undefined, note: t.note || undefined, urgent: !!t.urgent || undefined, talk: t.kind === 'chat' ? said(t) : undefined, at: t.created_at })), p.size); });
POST('/api/admin/tickets/:id', { admin: 'support' }, (c) => { const t = one('SELECT * FROM tickets WHERE id=?', int(c.params.id, 1, 1e12)); if (!t) notFound();
  if (t.kind === 'chat' && c.body.done) { run("UPDATE tickets SET state='closed', handled_by=?, handled_at=? WHERE id=?", c.me, now(), t.id); audit(c, 'ticket.done', t.id); return { ok: true }; } // «thank you» needs no answer
  const reply = text(c.body.reply, 1000, { min: 2, name: 'الرد', lines: true }); run("UPDATE tickets SET state='closed', reply=?, handled_by=?, handled_at=? WHERE id=?", reply, c.me, now(), t.id); if (t.kind === 'chat') answer(t.user, reply); else note(t.user, 'system', { title: 'رد الدعم الفني', body: reply.slice(0, 200), link: '/settings/support' }); audit(c, 'ticket.reply', t.id); return { ok: true }; });

// ---- the voices of Saif and Qamar: lib/tongue.js, and what they have by heart: lib/pack.js
const HOWS = ['new', 'calm'], FREE = ['none', 'plus', 'all'], tongue = () => { const t = S().tongue; return { on: t.on, by: t.by, key: t.key ? '••••' + t.key.slice(-4) : '', him: t.him, her: t.her, how: t.how, free: t.free, cap: t.cap, up: t.up, ear: t.ear, earcap: t.earcap, hold: held(), heard: { secs: heardSecs(), spent: earSpent() }, speaks: speaks(), learned: lessons(), web: { on: S().robot.web, cap: S().robot.webcap, used: looked(), ready: aiOn(), trouble: lookTrouble() }, letters: letters(), spent: voiced(), trouble: tongueTrouble(), pack: pack(), makers: Object.entries(MAKERS).map(([k, m]) => ({ k, name: m.name, per: m.per })) }; };
GET('/api/admin/tongue', { admin: 'settings' }, async () => ({ ...tongue(), left: await left().catch(() => null) }));
GET('/api/admin/tongue/pack', { admin: 'settings' }, () => ({ pack: pack(), letters: letters(), trouble: tongueTrouble() }));
GET('/api/admin/tongue/lines', { admin: 'settings' }, () => ({ list: everything().map((x) => ({ t: x.t, her: x.her, has: knows(x.t, x.her) })) }));
/** what they were asked before, with the answers: without who it was */
GET('/api/admin/tongue/answers', { admin: 'settings' }, () => ({ list: lessonList() }));
POST('/api/admin/tongue/answers/drop', { admin: 'settings', limit: [200, 600] }, (c) => { if (unlearn(c.body.k)) audit(c, 'settings.tongue', '', 'answer'); return { learned: lessons() }; });
GET('/api/admin/tongue/voices', { admin: 'settings', limit: [60, 600] }, async () => { const t = S().tongue; if (!t.key) return { list: [] }; try { return { list: await voicesOf(t.by, t.key) }; } catch (e) { return { list: [], say: e.say || 'ما قدرنا نجيب الأصوات.' }; } });
POST('/api/admin/tongue', { admin: 'settings', limit: [60, 600] }, async (c) => {
  const cur = S().tongue, out = { ...cur }, b = c.body; let list; if ('on' in b) out.on = !!b.on; if ('cap' in b) out.cap = num(b.cap, 0, 5000, 20); if ('earcap' in b) out.earcap = num(b.earcap, 0, 5000, 20); if ('hold' in b) out.hold = Math.round(num(b.hold, 0, 1e7, 0)); if ('up' in b) out.up = Math.round(num(b.up, 0.9, 1.35, 1) * 100) / 100; if (HOWS.includes(b.how)) out.how = b.how; if (FREE.includes(b.free)) out.free = b.free;
  if (b.by in MAKERS && b.by !== cur.by) { const was = cur.was?.[b.by] || {}; Object.assign(out, { by: b.by, key: was.key || '', him: was.him || '', her: was.her || '', was: { ...cur.was, [cur.by]: { key: cur.key, him: cur.him, her: cur.her } } }); halt(); } for (const k of ['him', 'her']) if (k in b) out[k] = text(b[k], 80);
  if ('key' in b) { const k = String(b.key || '').trim(); if (k && !/^[\x21-\x7e]{12,300}$/.test(k)) bad('المفتاح ما هو صحيح. انسخه كامل من صفحة الشركة.'); out.key = k; }
  if (out.key && (out.key !== cur.key || out.by !== cur.by)) { try { list = await voicesOf(out.by, out.key); } catch (e) { bad(e.say || 'ما نجحت تجربة المفتاح.'); } const has = (id) => list.some((v) => v.id === id), first = (s) => list.find((v) => v.sex === s && !v.far)?.id || list.find((v) => !v.far)?.id || ''; for (const [k, s] of [['him', 'm'], ['her', 'f']]) if (!has(out[k])) { const near = list.find((v) => v.far && v.sex === s && /saudi|najd|hijaz/i.test(`${v.from} ${v.name}`)); out[k] = near ? await takeVoice(out.by, near.id, out.key).catch(() => first(s)) : first(s); } } // the company itself says whether the key will do
  else if (out.key) for (const k of ['him', 'her']) if (out[k] && out[k] !== cur[k]) try { out[k] = await takeVoice(out.by, out[k], out.key); } catch (e) { bad(e.say || 'ما قدرنا نختار هذا الصوت.'); }
  if ('ear' in b) { out.ear = !!b.ear; if (out.ear && !cur.ear) { if (out.by !== 'eleven' || !out.key) bad('السماع الدقيق يحتاج مفتاح ElevenLabs.'); try { await wordsOf(Buffer.alloc(16000), out.key); } catch (e) { if ([401, 402, 403].includes(e.st) || e.away) bad(/صلاحية/.test(e.say) ? 'المفتاح ما عنده صلاحية السماع (Speech to Text). سوّ مفتاح جديد بدون قيود.' : e.say); } } }
  if ('web' in b || 'webcap' in b) { const r = { ...S().robot }; if ('webcap' in b) r.webcap = Math.round(num(b.webcap, 0, 100000, 300)); if ('web' in b) { if (b.web && !r.web) { if (!aiOn()) bad('البحث يحتاج مفتاح Claude شغال في «الرد الآلي».'); try { await lookUp('كم درجة الحرارة في المدينة المنورة الآن؟', '', 'ابحث مرة واحدة ثم جاوب في جملة.'); } catch (e) { bad(e.say || 'ما نجحت تجربة البحث.'); } } r.web = !!b.web; } save('robot', r); }
  if (!out.key || out.him !== cur.him || out.her !== cur.her) halt(); save('tongue', { ...out, rec: S().tongue.rec }); audit(c, 'settings.tongue', '', Object.keys(b).join(' ')); return { ...tongue(), left: await left().catch(() => null), list };
});
/** has everything spoken that is not here yet, or stops it */
POST('/api/admin/tongue/record', { admin: 'settings', limit: [40, 600] }, async (c) => { if (c.body.on === false) halt(); else { const t = S().tongue; if (!t.key) bad('حط المفتاح أول.'); if (!t.him || !t.her) bad('اختر صوت سيف وصوت قمر أول.'); record().catch((e) => log('pack', e.message)); audit(c, 'settings.tongue', '', 'record'); await new Promise((ok) => setTimeout(ok, 50)); } return { pack: pack() }; });
/** one of the sentences, to be heard here; again: spoken anew */
POST('/api/admin/tongue/line', { admin: 'settings', limit: [120, 600] }, async (c) => { const t = text(c.body.text, 520), her = !!c.body.her; if (!ours(t, her) && !learned(t)) bad('هذي الجملة ما هي من جملهم.'); let f = c.body.again ? null : heard(t, her); if (!f) try { f = await put(t, her); } catch (e) { bad(e.say || 'ما نجح التسجيل.'); } const b = fs.readFileSync(f.file); c.res.writeHead(200, { 'Content-Type': f.type, 'Content-Length': b.length, 'Cache-Control': 'no-store' }); c.res.end(b); });
POST('/api/admin/tongue/try', { admin: 'settings', limit: [40, 600] }, async (c) => { const t = text(c.body.text, 200) || 'هلا والله! أبشر من عيوني.', pre = c.body.voice && !c.body.real && (await sampleOf(text(c.body.voice, 80))); if (pre) { c.res.writeHead(200, { 'Content-Type': 'audio/mpeg', 'Content-Length': pre.length, 'Cache-Control': 'no-store' }); c.res.end(pre); return; } let o; try { o = await fine(t, text(c.body.voice, 80) || voiceOf(!!c.body.her)); } catch (e) { bad(e.say || 'ما نجحت التجربة.'); } c.res.writeHead(200, { 'Content-Type': o.ext === 'mp3' ? 'audio/mpeg' : 'application/octet-stream', 'Content-Length': o.b.length, 'Cache-Control': 'no-store' }); c.res.end(o.b); });

// ---- the robot that answers first: lib/robot.js
const robot = (u) => { const r = S().robot; return { on: r.on, key: r.key ? '••••' + r.key.slice(-4) : '', cap: r.cap, extra: r.extra, ai: aiOn(), ...numbers(), may: can(u, 'settings'), list: facts(true).map((x) => ({ k: x.k, t: x.t, w: x.w, a: x.a, hand: !!x.hand, off: x.off, own: x.own, changed: x.changed })) }; };
GET('/api/admin/robot', { admin: 'support' }, (c) => robot(c.user));
POST('/api/admin/robot', { admin: 'settings', limit: [60, 600] }, async (c) => {
  const cur = S().robot, out = { ...cur }, b = c.body; let tried; if ('on' in b) out.on = !!b.on; if ('cap' in b) out.cap = num(b.cap, 0, 1000, 5); if ('extra' in b) out.extra = text(b.extra, 3000, { lines: true });
  if ('key' in b && !/^••••/.test(b.key || '')) { out.key = text(b.key, 400).replace(/\s/g, ''); if (out.key && (out.key.length < 20 || /[^\x21-\x7e]/.test(out.key))) bad('المفتاح غير صحيح. انسخه كامل من صفحة API keys.'); }
  save('robot', out); if (out.key && out.key !== cur.key) { tried = await tryKey(); if (tried.bad) { save('robot', { ...S().robot, key: cur.key }); bad(tried.say); } } // Anthropic itself says whether the key will do
  audit(c, 'settings.robot', '', Object.keys(b).join(' ')); return { ...robot(c.user), tried };
});
POST('/api/admin/robot/facts', { admin: 'settings', limit: [120, 600] }, (c) => {
  const r = S().robot, b = c.body, own = [...(r.own || [])], off = new Set(r.off || []), was = facts(true).find((x) => x.k === b.k); if (b.k && !was) notFound(); const k = was?.k || 'm' + rid(8);
  if ('off' in b) { if (b.off) off.add(k); else off.delete(k); }
  if ('a' in b) { const x = { k, t: text(b.t, 80, { min: 3, name: 'السؤال' }), w: text(b.w, 800, { name: 'كلمات السؤال' }), a: text(b.a, 1000, { min: 2, name: 'الجواب', lines: true }), hand: !!b.hand }, i = own.findIndex((y) => y.k === k); if (i >= 0) own[i] = x; else { if (own.length >= 150) bad('وصلت 150 سؤال. احذف شي قديم أول.'); own.unshift(x); } }
  save('robot', { ...r, own, off: [...off] }); audit(c, 'robot.fact', k, b.t || was?.t || ''); return robot(c.user);
});
DEL('/api/admin/robot/facts/:k', { admin: 'settings' }, (c) => { const r = S().robot, k = c.params.k; save('robot', { ...r, own: (r.own || []).filter((x) => x.k !== k), off: (r.off || []).filter((x) => x !== k) }); audit(c, 'robot.fact', k, 'حذف'); return robot(c.user); });
// a talk with it from the panel: nobody else sees it
POST('/api/admin/robot/try', { admin: 'support', limit: [60, 600] }, async (c) => {
  const turns = (Array.isArray(c.body.turns) ? c.body.turns : []).slice(-16).map((t) => ({ me: !!t.me, text: String(t.text || '').slice(0, 2000) })).filter((t) => t.text); if (!turns.length || turns.at(-1).me) bad('اكتب رسالة أول'); let i = turns.length; while (i && !turns[i - 1].me) i--;
  const r = await decide({ u: c.user, turns, said: turns.slice(i).map((t) => t.text).join('\n') }); return { r: r || { reply: 'وصلت رسالتك إلى فريق بلينك. نقرؤها ونرد عليك هنا.', hand: true, by: 'none' }, trouble: numbers().trouble };
});

// ---- supervisors (owner only)
GET('/api/admin/team', { admin: 'admins' }, () => ({ list: all("SELECT * FROM users WHERE admin_role IS NOT NULL ORDER BY admin_role='owner' DESC, id").map((u) => ({ ...card(u), role: u.admin_role, perms: u.admin_role === 'owner' ? PERMS : json(u.admin_perms, []), seen: u.seen_at, totp: !!u.totp_on })), perms: PERMS }));
POST('/api/admin/team', { admin: 'admins' }, (c) => { if (c.user.admin_role !== 'owner') denied('المالك فقط يضيف المشرفين'); const u = one("SELECT * FROM users WHERE ukey=? AND state='active'", clean(c.body.user).replace(/^@/, '')); if (!u) notFound('الحساب غير موجود'); if (u.admin_role === 'owner') bad('هذا المالك'); if (u.demo) bad('هذا حساب تجريبي'); const perms = (Array.isArray(c.body.perms) ? c.body.perms : []).filter((x) => PERMS.includes(x) && x !== 'admins'); if (!perms.length) bad('اختر صلاحية واحدة على الأقل'); run("UPDATE users SET admin_role='staff', admin_perms=? WHERE id=?", JSON.stringify(perms), u.id); note(u.id, 'system', { title: 'أصبحت مشرفًا في BLINKCHAT', link: '/admin' }); emit(u.id, 'me', {}); audit(c, 'team.set', u.id, perms.join(' ')); return { ok: true }; });
DEL('/api/admin/team/:id', { admin: 'admins' }, (c) => { if (c.user.admin_role !== 'owner') denied(); const id = int(c.params.id, 1, 1e12), u = user(id); if (!u || u.admin_role === 'owner') denied('ما ينحذف المالك'); run('UPDATE users SET admin_role=NULL, admin_perms=NULL WHERE id=?', id); run('UPDATE sessions SET admin_until=0 WHERE user=?', id); emit(id, 'me', {}); audit(c, 'team.remove', id); return { ok: true }; });
GET('/api/admin/audit', { admin: 'system' }, (c) => { const p = page(c, 60); return paged(all("SELECT a.*, u.name FROM audit a LEFT JOIN users u ON u.id=a.admin WHERE a.action NOT LIKE 'me.%' ORDER BY a.id DESC LIMIT ? OFFSET ?", p.size + 1, p.off).map((a) => ({ id: a.id, by: a.name, action: a.action, target: a.target, details: a.details, ip: a.ip, at: a.created_at })), p.size); });

// ---- settings
const GROUPS = { hello: 'broadcast', names: 'settings', signup: 'settings', review: 'settings', blink: 'settings', lamma: 'settings', plus: 'finance', ads: 'finance', pay: 'finance', earn: 'finance', map: 'settings', support: 'settings', app: 'settings', store: 'system', mail: 'settings', apple: 'settings', keep: 'system', filter: 'settings', flags: 'system', maintenance: 'system' };
const shown = () => { const s = structuredClone(S()); s.mail.key = s.mail.key ? '••••' + s.mail.key.slice(-4) : ''; s.apple.key = s.apple.key ? '•••• محفوظ' : ''; s.store.key = s.store.key ? '•••• محفوظ' : ''; return s; };
// each supervisor gets the groups he may change; the map is needed by every page that draws one
const forWho = (u) => { const s = shown(); return Object.fromEntries(Object.keys(s).filter((g) => g === 'map' || (GROUPS[g] && can(u, GROUPS[g]))).map((g) => [g, s[g]])); };
GET('/api/admin/settings', { admin: 'any' }, (c) => ({ settings: forWho(c.user), mailOn: mailOn(), store: can(c.user, 'system') ? store.state() : undefined }));
POST('/api/admin/settings/:group', { admin: 'any' }, async (c) => {
  const g = c.params.group; if (!GROUPS[g]) notFound(); if (!can(c.user, GROUPS[g])) denied(); const cur = S()[g], out = { ...cur }, d = DEFAULTS[g];
  if (g === 'earn' && c.user.admin_role !== 'owner') denied('المالك فقط يتحكم في «نجوم بلينك»');
  for (const [k, v] of Object.entries(c.body)) { if (!(k in d) || (g === 'earn' && ['since', 'until'].includes(k))) continue; if (typeof d[k] === 'boolean') out[k] = !!v; else if (typeof d[k] === 'number') out[k] = num(v, k === 'lat' ? -85 : k === 'lng' ? -180 : 0, 1e6); else out[k] = text(v, g === 'filter' ? 4000 : g === 'hello' ? 800 : 400, { lines: g === 'hello' }); }
  if (g === 'hello') { if (!out.text) bad('اكتب رسالة الترحيب'); if ('pic' in c.body && c.body.pic !== cur.pic) { const f = media.take(c, c.body.pic, ['image'], { optional: true }); out.pic = f?.id || ''; if (f) media.relink(f.id, 'host', 2); else media.unlink('host', 2); } }
  if (['mail', 'apple', 'store'].includes(g) && /^••••/.test(out.key)) out.key = cur.key;
  if (g === 'store') { // the files that are there already hang on the address and the bucket; and nothing is kept that has not written, read and deleted there
    for (const k of ['url', 'bucket', 'id', 'key']) out[k] = out[k].replace(/\s/g, ''); const was = store.shape(cur), to = store.shape(out);
    if (store.state().files && (!to || !was || to.origin !== was.origin || to.bucket !== was.bucket)) bad('فيه ملفات محفوظة هناك. وقّف التخزين أول، وانتظر ترجع كلها لسيرفرك، وبعدها غيّره.');
    if (to && out.id && out.key) { if (out.on || out.key !== cur.key || out.id !== cur.id) { const say = await store.tryOut(out); if (say) bad(say); } out.bucket = to.bucket; out.url = to.origin; } else if (out.on || out.url || out.key) bad(!to ? 'رابط S3 API غير صحيح. انسخه كامل من صفحة الـ bucket.' : 'عبّ المفتاحين');
  }
  if (g === 'apple') { out.keyId = out.keyId.replace(/\s/g, '').toUpperCase(); out.teamId = out.teamId.replace(/\s/g, '').toUpperCase(); if (out.key && !readKey(out.key)) bad('المفتاح غير صحيح. انسخ كل محتوى ملف ‎.p8 مع سطري BEGIN وEND.'); for (const [v, n] of [[out.keyId, 'Key ID'], [out.teamId, 'Team ID']]) if (v && !/^[A-Z0-9]{10}$/.test(v)) bad(`${n} يكون 10 خانات`); }
  if (g === 'names') { out.min = Math.min(8, Math.max(2, out.min)); out.max = Math.min(32, Math.max(12, out.max)); } if (g === 'app') { out.ios = out.ios.trim(); if (out.ios && !/^https:\/\/(testflight|apps)\.apple\.com\/[^\s"'<>]+$/.test(out.ios)) bad('حط رابط TestFlight أو App Store كامل'); } if (g === 'blink') out.secs = Math.min(60, Math.round(out.secs)); if (g === 'signup') out.minAge = Math.min(21, Math.max(13, out.minAge)); if (g === 'map' && !/^https:\/\/[^\s"'<>]+\{z\}[^\s"'<>]*$/.test(out.tiles)) bad('رابط الخريطة غير صحيح'); if (g === 'pay') out.iban = out.iban.replace(/\s/g, '').toUpperCase(); if (g === 'pay' && out.iban && !/^[A-Z]{2}\d{2}[A-Z0-9]{10,30}$/.test(out.iban)) bad('رقم الآيبان غير صحيح'); if (g === 'ads') { out.cpm = Math.max(0.1, out.cpm); out.cap = Math.max(1, out.cap); out.every = Math.min(60, Math.max(2, Math.round(out.every))); } if (g === 'keep') { out.snapHours = Math.max(1, out.snapHours); out.snapDays = Math.max(1, out.snapDays); out.backups = Math.min(60, Math.max(2, out.backups)); }
  if (g === 'lamma') for (const [k, lo, hi] of [['people', 2, 500], ['shots', 1, 500], ['days', 1, 90]]) out[k] = Math.round(Math.min(hi, Math.max(lo, out[k])));
  if (g === 'earn') { // stopped: no more stars come down, and the months after this one put nothing aside
    for (const [k, lo, hi] of [['share', 0, 90], ['worth', 100, 1e6], ['ten', 0, 100], ['apple', 0, 50], ['vat', 0, 50], ['cost', 0, 1e6], ['followers', 0, 1e6], ['views', 1, 1e6], ['clips', 0, 300], ['secs', 1, 60], ['fresh', 0, 365], ['cap', 1, 100], ['rate', 1, 1e5], ['min', 1, 1e4]]) out[k] = Math.min(hi, Math.max(lo, out[k]));
    out.worth = Math.round(out.worth / 100) * 100; if (out.worth !== cur.worth && one('SELECT 1 FROM stars')) bad('فيه ناس عندهم نجوم بهذي القيمة، فما تتغير'); if (out.on !== cur.on) out.until = out.on ? '' : monthOf();
  }
  let apple; if (g === 'apple' && out.key && out.keyId && out.teamId && JSON.stringify(out) !== JSON.stringify(cur)) { save(g, out); apple = await checkKey(); if (apple.say) { save(g, cur); bad(apple.say); } } // Apple itself says whether the key will do
  save(g, out); if (g === 'store') { if (out.on) store.everything(); else store.wake(); } audit(c, 'settings.' + g, '', Object.keys(c.body).join(' ')); if (['flags', 'maintenance', 'plus', 'names', 'map', 'support', 'pay', 'app', 'blink', 'earn'].includes(g)) emitAll('config', {});
  return { settings: forWho(c.user), mailOn: mailOn(), store: g === 'store' ? store.state() : undefined, apple: apple && { ok: apple.ok } };
});
GET('/api/admin/hello', { admin: 'broadcast' }, () => ({ ...S().hello, shown: media.info(helloPic()) }));
POST('/api/admin/hello', { admin: 'broadcast', limit: [20, 600] }, (c) => ({ id: hello(c.me, true) })); // the greeting comes to whoever changes it, to be looked at
POST('/api/admin/mail/test', { admin: 'settings', limit: [6, 600] }, async (c) => { const to = c.user.email; if (!to) bad('أضف بريدك الإلكتروني في حسابك أولًا'); const r = await sendMail(to, 'تجربة البريد الإلكتروني في بلينك شات', { title: 'البريد الإلكتروني جاهز', peek: 'إرسال البريد الإلكتروني يعمل.', before: ['هذه رسالة تجريبية من لوحة الإدارة. وصولها يعني أن بلينك شات أصبح يرسل رموز الاستعادة والتأكيد إلى المستخدمين.'] }); if (!r.ok) fail(502, 'mail', r.message); return { ok: true, to }; });

// ---- the server itself
GET('/api/admin/system', { admin: 'system' }, () => ({ ...sysLoad(), node: process.version, version: VERSION, site: cfg.siteUrl, turn: !!cfg.turnUrl, push: val('SELECT COUNT(*) FROM push_subs'), mail: mailOn(), errorsList: stats.lastErrors, backups: listBackups(), store: store.state(), demo: demoState(), flags: S().flags, maintenance: S().maintenance, started: stats.started }));
POST('/api/admin/backup', { admin: 'system', limit: [6, 600] }, async (c) => { const b = await makeBackup(S().keep.backups); audit(c, 'backup.make', b.name); return { backups: listBackups() }; });
GET('/api/admin/backup/:name', { admin: 'system' }, (c) => { if (c.user.admin_role !== 'owner') denied('المالك فقط ينزّل النسخة'); const p = backupPath(c.params.name); if (!p) notFound(); audit(c, 'backup.download', c.params.name); c.res.writeHead(200, { 'Content-Type': 'application/gzip', 'Content-Length': fs.statSync(p).size, 'Content-Disposition': `attachment; filename="${c.params.name}"`, 'Cache-Control': 'no-store' }); fs.createReadStream(p).pipe(c.res); });
POST('/api/admin/demo', { admin: 'system', limit: [10, 600] }, async (c) => { const m = await import('../demo.js'); if (c.body.on) await m.loadDemo(c.me); else m.clearDemo(); audit(c, c.body.on ? 'demo.load' : 'demo.clear'); return { demo: demoState() }; });
POST('/api/admin/refresh', { admin: 'system' }, (c) => { emitAll('reload', {}); audit(c, 'app.refresh'); return { ok: true, online: onlineCount() }; });
GET('/api/admin/export/:what', { admin: 'any' }, (c) => {
  const what = oneOf(c.params.what, ['users', 'payments', 'places']); if (!can(c.user, { users: 'users', payments: 'finance', places: 'places' }[what]) || (what === 'users' && c.user.admin_role !== 'owner')) denied();
  const iso = (t) => (t ? new Date(t + 3 * HOUR).toISOString().slice(0, 16).replace('T', ' ') : '');
  const rows = what === 'users' ? [['id', 'username', 'name', 'phone', 'email', 'city', 'state', 'plus', 'joined', 'last seen'], ...all(`SELECT * FROM users WHERE ${REAL} ORDER BY id`).map((u) => [u.id, u.username, u.name, u.phone, u.email, u.city, u.state, isPlus(u) ? iso(u.plus_until) : '', iso(u.created_at), iso(u.seen_at)])]
    : what === 'payments' ? [['code', 'user', 'kind', 'plan', 'amount', 'state', 'date', 'handled'], ...all('SELECT p.*, u.username FROM payments p JOIN users u ON u.id=p.user ORDER BY p.id').map((p) => [p.code, p.username, p.kind, p.plan, p.amount, p.state, iso(p.created_at), iso(p.handled_at)])]
      : [['id', 'name', 'category', 'city', 'lat', 'lng', 'phone', 'state', 'source', 'stars', 'ratings'], ...all('SELECT * FROM places WHERE demo=0 ORDER BY id').map((p) => [p.id, p.name, p.category, p.city, p.lat, p.lng, p.phone, p.state, p.source, p.stars, p.ratings])];
  audit(c, 'export.' + what, '', `${rows.length - 1}`); const b = Buffer.from('\ufeff' + rows.map((r) => r.map(csvCell).join(',')).join('\r\n'));
  c.res.writeHead(200, { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Length': b.length, 'Content-Disposition': `attachment; filename="blinkchat-${what}.csv"`, 'Cache-Control': 'no-store' }); c.res.end(b);
});
