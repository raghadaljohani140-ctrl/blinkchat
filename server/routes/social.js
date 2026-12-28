import { all, one, run, tx, val } from '../db.js';
import { DAY, ageFrom, bad, dayOf, email, fail, int, json, like, notFound, now, oneOf, phone, text } from '../lib/util.js';
import { DEL, GET, POST } from '../lib/http.js';
import { alive, apart, areFriends, blocked, card, counts, friendIds, friendRow, isPlus, lostRun, owner, pair, prefs, rel, seenFor, shown, user } from '../lib/people.js';
import { attach, emit, online, onPresence } from '../lib/live.js';
import { list as noteList, note, unread } from '../lib/notify.js';
import { checkEndpoint, push } from '../lib/push.js';
import { lastApns } from '../lib/apns.js';
import { delivered, dm, post } from '../lib/chat.js';
import * as guard from '../lib/guard.js';
import * as media from '../lib/media.js';
import { canSee } from './stories.js';
import { form, host } from '../lib/host.js';
import { say } from '../lib/lang.js';

// ---- live channel
GET('/api/events', { always: true, stream: true }, (c) => {
  attach(c.me, c.session.id, c.req, c.res);
  delivered(c.me);
});
onPresence((id, on) => {
  const u = user(id); if (!u || !shown(u)) return;
  emit(friendIds(id), 'here', { user: id, on });
});
GET('/api/online', (c) => ({ list: friendIds(c.me).filter((id) => online(id) && shown(user(id))) }));

// ---- finding people
export const target = (c, key = 'id') => { const u = alive(int(c.params[key], 1, 1e12)); if (!u || (u.state !== 'active' && !c.user.admin_role)) notFound('الحساب غير موجود'); return u; };
GET('/api/people/search', { limit: [120, 60] }, (c) => {
  const s = String(c.query.q || '').trim().replace(/^@/, ''); if ([...s].length < 2) return { list: [] };
  const rows = all("SELECT * FROM users WHERE state='active' AND id<>? AND (ukey=? OR search LIKE ? ESCAPE '\\') AND id NOT IN (SELECT target FROM blocks WHERE user=? UNION SELECT user FROM blocks WHERE target=?) ORDER BY ukey=? DESC, verified DESC, score DESC LIMIT 40", c.me, s.toLowerCase(), like(s), c.me, c.me, s.toLowerCase());
  return { list: rows.filter((u) => u.ukey === s.toLowerCase() || prefs(u).privacy.find || areFriends(c.me, u.id)).slice(0, 25).map((u) => ({ ...card(u), rel: rel(c.me, u.id) })) };
});
// Who out of somebody's address book is here. The app sends numbers and addresses without a name to them; they are looked up and forgotten, nothing of them is
// written down. An address counts only once its owner has proven it. Whoever does not want to be found is not (privacy.find)
POST('/api/people/contacts', { limit: [40, 86400], max: 512 * 1024 }, (c) => {
  const clean = (l, f) => [...new Set((Array.isArray(l) ? l : []).slice(0, 2500).map((x) => (typeof x === 'string' ? f(x) : null)).filter(Boolean))], out = new Map();
  const look = (col, vals, more = '') => { for (let i = 0; i < vals.length; i += 400) { const part = vals.slice(i, i + 400); for (const u of all(`SELECT * FROM users WHERE ${col} IN (${part.map(() => '?').join(',')}) AND state='active'${more}`, ...part)) if (u.id !== c.me && !out.has(u.id)) out.set(u.id, { by: u[col], u }); } };
  look('phone', clean(c.body.tel, phone)); look('email', clean(c.body.mail, email), ' AND email_ok=1');
  return { list: [...out.values()].filter(({ u }) => (prefs(u).privacy.find || areFriends(c.me, u.id)) && !blocked(c.me, u.id)).map(({ by, u }) => ({ by, user: { ...card(u), rel: rel(c.me, u.id) } })) };
});
GET('/api/people/suggest', (c) => {
  const mine = new Set([c.me, ...all('SELECT CASE WHEN a=?1 THEN b ELSE a END id FROM friends WHERE a=?1 OR b=?1 UNION SELECT target FROM follows WHERE user=?1', c.me).map((r) => r.id)]);
  const seen = new Map();
  for (const f of friendIds(c.me).slice(0, 200)) for (const x of friendIds(f).slice(0, 200)) if (!mine.has(x)) seen.set(x, (seen.get(x) || 0) + 1);
  const near = [...seen].sort((a, b) => b[1] - a[1]).slice(0, 20).map(([id, n]) => ({ u: user(id), n }));
  for (const u of all("SELECT * FROM users WHERE state='active' AND admin_role IS NULL AND account<>'host' AND (verified=1 OR (city<>'' AND city=?)) ORDER BY verified DESC, score DESC LIMIT 30", c.user.city)) if (!mine.has(u.id) && !seen.has(u.id)) near.push({ u, n: 0 });
  return { list: near.filter(({ u }) => u && u.state === 'active' && prefs(u).privacy.find && !blocked(c.me, u.id)).slice(0, 20).map(({ u, n }) => ({ ...card(u), mutual: n, rel: rel(c.me, u.id) })) };
});

/** out of which pieces the figure is put together: whoever sees its picture sees it as a body (web/src/app/solid.js), and nothing more is told than the picture shows */
const worn = (u) => { const o = json(u.looks, null); if (!o) return undefined; const { pic, place, ...rest } = o; return rest; };
export function profile(u, me) {
  const r = rel(me, u.id), n = counts(u.id), mine = u.id === me, seeAll = mine || r.friend === 'friends', open = !!u.open || seeAll, fans = mine || prefs(u).privacy.count ? n.followers : undefined; // whoever wants to keeps the number of followers to themselves
  const shop = u.account === 'merchant' ? one("SELECT id,name FROM places WHERE owner=? AND state='live' ORDER BY id LIMIT 1", u.id) : null;
  return { ...card(u), bio: open ? (u.account === 'host' ? say(u.bio) : u.bio) : '', status: seeAll ? u.status : '', cover: open ? u.cover : null, figure: (open && u.figure) || undefined, spot: (open && u.figure && json(u.looks, {}).place) || undefined, wears: (open && u.figure && worn(u)) || undefined, open, score: u.score, city: open ? u.city : '', ...seenFor(u, me), rel: r, place: shop || undefined,
    counts: open ? { friends: seeAll ? n.friends : undefined, followers: fans, stories: n.stories, views: n.views } : { followers: fans } };
}
GET('/api/people/:id', (c) => {
  const key = String(c.params.id).toLowerCase();
  const u = /^\d+$/.test(key) ? alive(Number(key)) : one("SELECT * FROM users WHERE ukey=? AND state<>'deleted'", key.replace(/^@/, ''));
  if (!u || u.state !== 'active' || one('SELECT 1 FROM blocks WHERE user=? AND target=?', u.id, c.me)) notFound('الحساب غير موجود');
  if (u.id !== c.me) run('UPDATE users SET views=views+1 WHERE id=?', u.id);
  return { user: profile(u, c.me) };
});

// ---- friends
function befriend(a, b) {
  const [x, y] = pair(a, b);
  run("UPDATE friends SET state='accepted', accepted_at=? WHERE a=? AND b=?", now(), x, y);
  const conv = dm(a, b);
  post(conv, a, { kind: 'system', body: 'أصبحتما صديقين على بلينك شات', silent: true });
  emit([a, b], 'friends', {});
  return conv;
}
// «إضافة» is one button for everybody, as in Snapchat. An open account I follow from then on, and it is told: once they add me back we are friends. A closed one is
// only asked. Whoever is under 18 is asked which of the two they mean (sure: a friend), for behind an open account is a grown-up, who could write to them as a friend
export function friendRequest(from, to, sure) {
  if (from === to) bad('هذا حسابك'); if (to === host()) bad('فريق بلينك معك دائمًا في محادثاتك');
  if (blocked(from, to)) fail(403, 'blocked', 'لا يمكنك إضافة هذا الحساب');
  const f = friendRow(from, to), open = !!user(to).open;
  if (f?.state === 'accepted') return { state: 'friends' };
  if (f && f.asked_by !== from) return { state: 'friends', conv: accept(from, to) };
  if (open && !sure && (ageFrom(user(from).birth) ?? 18) < 18) fail(409, 'which', 'متابعة أو طلب صداقة؟');
  if (!f && val('SELECT COUNT(*) FROM friends WHERE asked_by=? AND created_at>?', from, now() - DAY) >= 100) { if (!open) bad('أرسلت طلبات صداقة كثيرة اليوم'); follow(from, to); return { state: 'none' }; }
  if (open) run('INSERT OR IGNORE INTO follows(user,target,created_at) VALUES(?,?,?)', from, to, now());
  if (!f) {
    const [a, b] = pair(from, to);
    run('INSERT INTO friends(a,b,asked_by,created_at) VALUES(?,?,?,?)', a, b, from, now());
    note(to, 'friend', { actor: from, title: open ? 'أضافك' : 'أرسل إليك طلب صداقة', link: '/friends?got' });
    emit(to, 'friends', {});
  }
  return { state: 'sent' };
}
function accept(me, other) {
  const f = friendRow(me, other);
  if (!f || f.state !== 'pending' || f.asked_by === me) notFound('طلب الصداقة غير موجود');
  const conv = befriend(other, me);
  note(other, 'friend', { actor: me, title: 'قبل طلب صداقتك', link: `/c/${conv}` });
  return conv;
}
GET('/api/friends', (c) => {
  const of = (more) => all(`SELECT f.*, CASE WHEN f.a=?1 THEN f.b ELSE f.a END other FROM friends f WHERE (f.a=?1 OR f.b=?1) AND ${more}`, c.me), rows = [...of("f.state='accepted'"), ...of("f.state='pending' AND f.asked_by<>?1 ORDER BY f.created_at DESC LIMIT 200"), ...of("f.state='pending' AND f.asked_by=?1 ORDER BY f.created_at DESC LIMIT 200")]; // whoever is famous is added by thousands: the newest of them
  const out = { friends: [], got: [], sent: [] };
  for (const f of rows) {
    const u = alive(f.other); if (!u || u.state !== 'active') continue;
    const x = { ...card(u), rel: rel(c.me, u.id), at: f.accepted_at || f.created_at };
    if (f.state === 'accepted') { const s = seenFor(u, c.me); x.online = s.online; x.seen = s.seen; out.friends.push(x); } else (f.asked_by === c.me ? out.sent : out.got).push(x);
  }
  out.friends.sort((a, b) => (b.rel.best - a.rel.best) || (b.rel.streak - a.rel.streak) || a.name.localeCompare(b.name, 'ar'));
  out.got.sort((a, b) => b.at - a.at);
  return out;
});
POST('/api/friends/:id', { limit: [60, 600] }, (c) => ({ ...friendRequest(c.me, target(c).id, c.body.sure === true), rel: rel(c.me, Number(c.params.id)) }));
POST('/api/friends/:id/accept', (c) => { const u = target(c); return { conv: accept(c.me, u.id), rel: rel(c.me, u.id) }; });
DEL('/api/friends/:id', (c) => {
  const id = int(c.params.id, 1, 1e12), [a, b] = pair(c.me, id), f = friendRow(c.me, id);
  if (!f || f.state === 'accepted' || f.asked_by === c.me) run('DELETE FROM follows WHERE user=? AND target=?', c.me, id); // what I take back is my own: if they follow me they still do, and putting away their request leaves mine alone
  run('DELETE FROM friends WHERE a=? AND b=?', a, b); emit(f ? [c.me, id] : [c.me], 'friends', {});
  return { rel: rel(c.me, id) };
});
export const bestMax = (u) => (isPlus(u) ? 20 : 8);
POST('/api/friends/:id/best', (c) => {
  const id = int(c.params.id, 1, 1e12), f = friendRow(c.me, id); if (f?.state !== 'accepted') bad('يجب أن تكونا صديقين');
  const col = c.me < id ? 'best_a' : 'best_b', on = c.body.on ? 1 : 0;
  if (on && !f[col] && val('SELECT COUNT(*) FROM friends WHERE (a=?1 AND best_a=1) OR (b=?1 AND best_b=1)', c.me) >= bestMax(c.user))
    fail(402, 'plus', isPlus(c.user) ? 'وصلت الحد: 20 من أعز الأصدقاء' : 'الحد 8 من أعز الأصدقاء، ويصبح 20 مع PLUS');
  run(`UPDATE friends SET ${col}=? WHERE a=? AND b=?`, on, f.a, f.b);
  return { rel: rel(c.me, id) };
});
POST('/api/friends/:id/streak', (c) => {
  const id = int(c.params.id, 1, 1e12), f = friendRow(c.me, id), back = lostRun(f);
  if (!back) bad('لا توجد سلسلة يمكن استعادتها مع هذا الصديق');
  if (!isPlus(c.user)) fail(402, 'plus', 'استعادة السلسلة ضمن BLINKCHAT PLUS');
  if (one("SELECT 1 FROM audit WHERE admin=? AND action='me.streak' AND created_at>?", c.me, now() - 30 * DAY)) bad('استعدت سلسلة هذا الشهر. يمكنك ذلك مرة كل 30 يومًا.');
  tx(() => {
    run('UPDATE friends SET streak=?, streak_day=?, lost=0, lost_at=NULL WHERE a=? AND b=?', back, dayOf(), f.a, f.b);
    run("INSERT INTO audit(admin,action,target,created_at) VALUES(?,'me.streak',?,?)", c.me, String(id), now());
  });
  emit([c.me, id], 'friends', {});
  return { rel: rel(c.me, id) };
});

// ---- following and blocking
function follow(me, id) { if (run('INSERT OR IGNORE INTO follows(user,target,created_at) VALUES(?,?,?)', me, id, now()).changes) note(id, 'follow', { actor: me, title: 'بدأ متابعتك', link: `/u/${user(me).username}` }); }
POST('/api/follow/:id', { limit: [120, 600] }, (c) => {
  const u = target(c); if (u.id === c.me) bad('هذا حسابك'); if (blocked(c.me, u.id)) fail(403, 'blocked', 'لا يمكنك متابعة هذا الحساب');
  if (!u.open) fail(403, 'closed', 'هذا الحساب خاص، أضفه صديقًا');
  follow(c.me, u.id);
  return { rel: rel(c.me, u.id) };
});
DEL('/api/follow/:id', (c) => { const id = int(c.params.id, 1, 1e12); run('DELETE FROM follows WHERE user=? AND target=?', c.me, id); return { rel: rel(c.me, id) }; });
GET('/api/follows', (c) => {
  const kind = oneOf(c.query.kind, ['followers', 'following'], 'followers');
  const rows = kind === 'followers' ? all('SELECT u.* FROM follows f JOIN users u ON u.id=f.user WHERE f.target=? ORDER BY f.created_at DESC LIMIT 300', c.me) : all(`SELECT u.* FROM follows f JOIN users u ON u.id=f.target WHERE f.user=? AND ${apart} ORDER BY f.created_at DESC LIMIT 300`, c.me); // my friends stand among my friends
  return { list: rows.filter((u) => u.state === 'active').map((u) => ({ ...card(u), rel: rel(c.me, u.id) })) };
});
GET('/api/blocks', (c) => ({ list: all('SELECT u.* FROM blocks b JOIN users u ON u.id=b.target WHERE b.user=? ORDER BY b.created_at DESC', c.me).map(card) }));
POST('/api/blocks/:id', (c) => {
  const id = int(c.params.id, 1, 1e12), u = user(id); if (!u || id === c.me) notFound();
  if (u.admin_role === 'owner') bad('لا يمكنك حظر إدارة التطبيق');
  const [a, b] = pair(c.me, id);
  tx(() => {
    run('INSERT OR IGNORE INTO blocks(user,target,created_at) VALUES(?,?,?)', c.me, id, now());
    run('DELETE FROM friends WHERE a=? AND b=?', a, b);
    run('DELETE FROM follows WHERE (user=? AND target=?) OR (user=? AND target=?)', c.me, id, id, c.me);
  });
  emit([c.me, id], 'friends', {});
  return { rel: rel(c.me, id) };
});
DEL('/api/blocks/:id', (c) => { const id = int(c.params.id, 1, 1e12); run('DELETE FROM blocks WHERE user=? AND target=?', c.me, id); return { rel: rel(c.me, id) }; });

// ---- notification centre and phone notifications
GET('/api/notes', (c) => ({ list: noteList(c.me, int(c.query.before, 1, 1e15, 1e15)), unread: unread(c.me) }));
POST('/api/notes/read', (c) => { run('UPDATE notes SET read_at=? WHERE user=? AND read_at IS NULL', now(), c.me); return { unread: 0 }; });
DEL('/api/notes', (c) => { run('DELETE FROM notes WHERE user=?', c.me); return { ok: true }; });
POST('/api/push', (c) => {
  if (c.body.apns !== undefined) { // the iPhone app: Apple's token instead of a browser subscription
    const t = String(c.body.apns).toLowerCase(); if (!/^[0-9a-f]{64,200}$/.test(t)) bad('جهازك لا يدعم الإشعارات');
    run("INSERT INTO push_subs(endpoint,user,session,p256dh,auth,created_at) VALUES(?,?,?,'',?,?) ON CONFLICT(endpoint) DO UPDATE SET user=excluded.user, session=excluded.session, auth=excluded.auth", 'apns:' + t, c.me, c.session.id, 'v' + int(c.body.v, 0, 999, 2), now()); return { ok: true }; // with the version of the app: from 3 on it rings for calls and shows how much is waiting
  }
  const s = c.body.sub || {}, endpoint = checkEndpoint(s.endpoint), k = s.keys || {};
  if (Buffer.from(String(k.p256dh || ''), 'base64url').length !== 65 || Buffer.from(String(k.auth || ''), 'base64url').length !== 16) bad('جهازك لا يدعم الإشعارات');
  run('INSERT INTO push_subs(endpoint,user,session,p256dh,auth,created_at) VALUES(?,?,?,?,?,?) ON CONFLICT(endpoint) DO UPDATE SET user=excluded.user, session=excluded.session, p256dh=excluded.p256dh, auth=excluded.auth', endpoint, c.me, c.session.id, k.p256dh, k.auth, now());
  return { ok: true };
});
DEL('/api/push', (c) => { run('DELETE FROM push_subs WHERE user=? AND (endpoint=? OR session=?)', c.me, String(c.body.endpoint || ''), c.session.id); return { ok: true }; });
POST('/api/push/test', { limit: [6, 600] }, async (c) => {
  const n = await push(c.me, { title: 'BLINKCHAT', body: say('الإشعارات تعمل على جهازك'), link: '/', tag: 'test' }, { every: true });
  if (!n && lastApns && one("SELECT 1 FROM push_subs WHERE user=? AND endpoint LIKE 'apns:%'", c.me)) fail(400, 'push', lastApns === 'NoKey' ? 'إشعارات الآيفون تحتاج إلى مفتاح أبل من لوحة الإدارة ← إعدادات التطبيق.' : `رفضت أبل الإشعار: ${lastApns}`);
  if (!n) fail(400, 'push', 'لم يصل الإشعار. فعّل الإشعارات من جديد.');
  return { ok: true };
});

// ---- reports and support
const REASONS = ['nudity', 'harass', 'fake', 'spam', 'violence', 'minor', 'scam', 'privacy', 'wrong', 'rights', 'other'];
// only what the reporter can see himself can be reported: a guessed number must not put a private post in front of the supervisors
export function evidence(kind, ref, me) {
  const pick = (r, about, files, copy) => (r ? { about, files: files.filter(Boolean), copy } : null);
  if (kind === 'user') { const u = alive(ref); return pick(u, ref, [u?.avatar], { name: u?.name, username: u?.username, bio: u?.bio }); }
  if (kind === 'story') { const s = one('SELECT * FROM stories WHERE id=?', ref); return pick(canSee(me, s) && s, s?.user, [s?.media, s?.overlay], { caption: s?.caption, audience: s?.audience }); }
  if (kind === 'comment') { const s = one('SELECT * FROM story_comments WHERE id=?', ref); return pick(s && canSee(me, one('SELECT * FROM stories WHERE id=?', s.story)) && s, s?.user, [], { text: s?.body, story: s?.story }); }
  if (kind === 'message') { const m = one('SELECT m.* FROM messages m JOIN members x ON x.conv=m.conv AND x.user=? WHERE m.id=? AND m.deleted=0', me, ref); return pick(m, m?.sender, [m?.media, json(m?.meta, {}).overlay], { text: m?.body, kind: m?.kind }); }
  if (kind === 'place') { const p = one("SELECT * FROM places WHERE id=? AND state='live'", ref); return pick(p, p?.owner || p?.added_by, [p?.cover], { name: p?.name, about: p?.about }); }
  if (kind === 'review') { const r = one("SELECT r.* FROM reviews r JOIN places p ON p.id=r.place AND p.state='live' WHERE r.id=?", ref); return pick(r, r?.user, json(r?.media, []), { text: r?.body, stars: r?.stars, place: r?.place }); }
  if (kind === 'ad') { const a = one("SELECT * FROM ads WHERE id=? AND state IN ('active','paused','ended')", ref); return pick(a, a?.owner, [a?.media], { title: a?.title, text: a?.body, url: a?.url }); }
  if (kind === 'sound') { const s = one("SELECT * FROM sounds WHERE id=? AND state='live' AND picked=1 AND (open=1 OR EXISTS (SELECT 1 FROM stories x WHERE x.sound=sounds.id AND x.state='live' AND x.audience IN ('public','followers')))", ref); return pick(s, s?.owner, [s?.media], { title: s?.title, by: s?.artist || undefined }); }
  if (kind === 'shot') { const s = one("SELECT s.*, l.name FROM lamma_shots s JOIN lammas l ON l.id=s.lamma AND l.opened IS NOT NULL JOIN lamma_people p ON p.lamma=s.lamma AND p.user=? AND p.state='in' WHERE s.id=?", me, ref); return pick(s, s?.user, [s?.media, s?.overlay], { text: `«${s?.name}»` }); }
  return null;
}
// what Claude thinks of it stands beside the report. What is before everybody, and plainly not allowed, does not wait for that: it is looked at again, unseen meanwhile
guard.teach('report', {
  quiet: true,
  read(r) { const x = one('SELECT * FROM reports WHERE id=?', r.ref); if (!x) return null; const copy = json(x.copy, {}); return { text: ['caption', 'text', 'name', 'username', 'bio', 'title', 'about', 'url'].map((k) => copy[k]).filter(Boolean).join('\n'), pics: (copy.files || []).slice(0, 3), hint: `Somebody reported this (${x.kind}), saying: ${x.reason}${x.details ? `, «${x.details.slice(0, 200)}»` : ''}. Judge the thing itself.` }; },
  hide(r) { const x = one('SELECT * FROM reports WHERE id=?', r.ref), again = { held: true, what: { told: true } }; if (x?.kind === 'comment') guard.look('comment', x.ref, x.about, again); if (x?.kind === 'story' && one("SELECT 1 FROM stories WHERE id=? AND state='live' AND (audience='public' OR (audience='followers' AND wide=1))", x.ref)) guard.look('story', x.ref, x.about, again); },
  show() {}, drop() {},
});
POST('/api/reports', { limit: [30, 3600] }, (c) => {
  const kind = oneOf(c.body.kind, ['user', 'story', 'comment', 'message', 'place', 'review', 'ad', 'shot', 'sound']), ref = int(c.body.ref, 1, 1e12), e = evidence(kind, ref, c.me);
  if (!e) notFound('المحتوى غير موجود');
  if (one("SELECT 1 FROM reports WHERE reporter=? AND kind=? AND ref=? AND state='open'", c.me, kind, ref)) return { ok: true, again: true };
  const id = Number(run('INSERT INTO reports(reporter,kind,ref,about,reason,details,copy,created_at) VALUES(?,?,?,?,?,?,?,?)', c.me, kind, ref, e.about || null, oneOf(c.body.reason, REASONS), text(c.body.details, 500, { lines: true }), JSON.stringify({ ...e.copy, files: e.files }), now()).lastInsertRowid);
  for (const f of e.files) media.link(f, 'report', id);
  const o = owner(); if (o) emit(o.id, 'admin', { what: 'report' }); guard.look('report', id, e.about || 0);
  return { ok: true, id };
});
GET('/api/reports', (c) => ({ list: all('SELECT id,kind,reason,state,action,created_at at,handled_at FROM reports WHERE reporter=? ORDER BY id DESC LIMIT 50', c.me) }));
POST('/api/tickets', { limit: [12, 3600] }, (c) => {
  const f = media.take(c, c.body.media, ['image'], { optional: true });
  const id = Number(run('INSERT INTO tickets(user,kind,body,media,created_at) VALUES(?,?,?,?,?)', c.me, oneOf(c.body.kind, ['bug', 'idea', 'streak', 'safety', 'payment', 'account', 'other'], 'other'), text(c.body.body, 1500, { min: 5, name: 'الرسالة', lines: true }), f?.id || null, now()).lastInsertRowid);
  if (f) media.link(f.id, 'ticket', id); form(c.user, id);
  return { ok: true, id };
});
GET('/api/tickets', (c) => ({ list: all('SELECT id,kind,body,state,reply,auto,created_at at,handled_at FROM tickets WHERE user=? AND kind<>\'chat\' ORDER BY id DESC LIMIT 50', c.me) }));

// ---- uploads and files
POST('/api/media', { raw: true, stream: true }, (c) => media.upload(c));
POST('/api/media/:id/thumb', { raw: true }, (c) => media.uploadThumb(c));
GET('/media/:id', { auth: false, always: true, stream: true }, (c) => media.serve(c, false));
GET('/media/:id/far', { auth: false, always: true, stream: true }, (c) => media.serve(c, false, true));
GET('/media/:id/thumb', { auth: false, always: true, stream: true }, (c) => media.serve(c, true));
media.allow('ticket', (u, ref) => u.admin_role || one('SELECT 1 FROM tickets WHERE id=? AND user=?', ref, u.id));
media.allow('report', (u) => !!u.admin_role);
