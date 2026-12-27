import { all, count, one, run, tx, val } from '../db.js';
import { DAY, bad, dayOf, denied, fail, fold, int, json, km, like, notFound, now, num, oneOf, phone, point, strDay, text, webUrl, latinDigits } from '../lib/util.js';
import { DEL, GET, PATCH, POST } from '../lib/http.js';
import { card, friendIds, isBest, isPlus, owner, points, prefs, shown, user } from '../lib/people.js';
import { emit, online } from '../lib/live.js';
import * as media from '../lib/media.js';
import { note } from '../lib/notify.js';
import { can } from '../lib/auth.js';
import { S } from '../lib/settings.js';
import { KIND, KINDS, WHOLE, daysText, onDay, onNow, pinOf, timed, today, weekday, whenText } from '../lib/when.js';
import { canSee, storyView } from './stories.js';
import { recount } from './auth.js';
import { say } from '../lib/lang.js';

export const CATS = ['cafe', 'restaurant', 'fastfood', 'sweets', 'shop', 'mall', 'hotel', 'fuel', 'gym', 'health', 'beauty', 'park', 'landmark', 'mosque', 'service', 'rest', 'other'];

// ---- BLINK MAP: friends
GET('/api/map/friends', { flag: 'map' }, (c) => {
  const out = [];
  for (const id of friendIds(c.me)) {
    const l = one('SELECT * FROM locations WHERE user=? AND at>?', id, now() - DAY); if (!l) continue;
    const u = user(id), p = prefs(u).privacy; if (u.state !== 'active') continue;
    if (p.location === 'friends' || (p.location === 'best' && isBest(id, c.me)) || (p.location === 'custom' && p.people.includes(c.me))) out.push({ user: card(u), fig: u.figure || undefined, small: (u.figure && one('SELECT thumb FROM media WHERE id=?', u.figure)?.thumb === 2) || undefined, lat: l.lat, lng: l.lng, at: l.at, icon: isPlus(u) ? prefs(u).mapIcon : '', online: online(id) && shown(u) });
  }
  const mine = one('SELECT lat,lng,at FROM locations WHERE user=?', c.me);
  const p = prefs(c.user).privacy, seen = p.location === 'ghost' ? 0 : friendIds(c.me).filter((id) => p.location === 'friends' || (p.location === 'best' ? isBest(c.me, id) : p.people.includes(id))).length;
  return { list: out, mode: p.location, seen, mine: mine || null };
});
POST('/api/map/me', { flag: 'map', limit: [60, 600] }, (c) => {
  if (prefs(c.user).privacy.location === 'ghost') { run('DELETE FROM locations WHERE user=?', c.me); return { shared: false }; }
  const p = point(c.body.lat, c.body.lng), old = one('SELECT * FROM locations WHERE user=?', c.me);
  run('INSERT INTO locations(user,lat,lng,acc,at) VALUES(?,?,?,?,?) ON CONFLICT(user) DO UPDATE SET lat=excluded.lat, lng=excluded.lng, acc=excluded.acc, at=excluded.at', c.me, p.lat, p.lng, num(c.body.acc, 0, 1e5, 0), now());
  if (!old || km(old, p) > 0.1) emit(friendIds(c.me), 'moved', { user: c.me });
  return { shared: true };
});

// ---- BLINK PLACES
const when = (o) => ({ days: o.days, from: o.from_min, to: o.to_min, starts: o.starts, ends: o.ends });
export function placeCard(p, me, from) {
  return { id: p.id, name: p.name, category: p.category, city: p.city, lat: p.lat, lng: p.lng, cover: p.cover, logo: p.logo, stars: Math.round(p.stars * 10) / 10, ratings: p.ratings, verified: !!p.verified || undefined, featured: p.featured_until > now() || undefined, demo: !!p.demo || undefined, osm: p.source === 'osm' || undefined,
    km: from ? Math.round(km(from, p) * 100) / 100 : undefined, saved: me ? !!one('SELECT 1 FROM place_saves WHERE place=? AND user=?', p.id, me) : undefined, state: p.state === 'live' ? undefined : p.state, offer: Math.max(0, ...all("SELECT * FROM offers WHERE place=? AND state='live' AND percent>0 AND starts<=? AND ends>=?", p.id, dayOf(), dayOf() - 1).filter((o) => onNow(when(o))).map((o) => o.percent)) || undefined };
}
const fromOf = (c) => (c.query.lat && c.query.lng ? point(c.query.lat, c.query.lng) : null);
GET('/api/places', { flag: 'places' }, (c) => {
  const from = fromOf(c), s = String(c.query.q || '').trim(), cat = c.query.cat && CATS.includes(c.query.cat) ? c.query.cat : '', off = int(c.query.off, 0, 5000, 0), sort = oneOf(c.query.sort, ['near', 'top', 'new'], from ? 'near' : 'top'), far = num(c.query.km, 0.2, 500, 100), min = num(c.query.stars, 0, 5, 0);
  let sql = "SELECT * FROM places WHERE state='live'"; const a = [];
  if (cat) { sql += ' AND category=?'; a.push(cat); }
  if (s) { sql += " AND search LIKE ? ESCAPE '\\'"; a.push(like(s)); }
  if (min) { sql += ' AND stars>=?'; a.push(min); }
  if (sort === 'near' && from) {
    const dy = far / 111, dx = far / (111 * Math.cos(from.lat * Math.PI / 180));
    sql += ' AND lat BETWEEN ? AND ? AND lng BETWEEN ? AND ? LIMIT 4000'; a.push(from.lat - dy, from.lat + dy, from.lng - dx, from.lng + dx);
    // a featured place comes first only among the ones that are really close
    const rows = all(sql, ...a).map((p) => ({ p, d: km(from, p) })).filter((x) => x.d <= far).sort((x, y) => (y.p.featured_until > now() && y.d < 5) - (x.p.featured_until > now() && x.d < 5) || x.d - y.d);
    return { list: rows.slice(off, off + 30).map((x) => placeCard(x.p, c.me, from)), more: rows.length > off + 30 };
  }
  const rows = all(`${sql} ORDER BY ${sort === 'new' ? 'id DESC' : `(featured_until>${now()}) DESC, (stars*MIN(ratings,20)) DESC, id DESC`} LIMIT 31 OFFSET ?`, ...a, off);
  return { list: rows.slice(0, 30).map((p) => placeCard(p, c.me, from)), more: rows.length > 30 };
});
// where people went this week, three different ones at least: worked out anew every ten minutes, and a visit that makes it three counts at once
let hot = { at: 0, by: new Set() }; const week = () => now() - 7 * DAY;
function busy() { if (now() - hot.at > 600e3) hot = { at: now(), by: new Set(all('SELECT place FROM checkins WHERE created_at>? GROUP BY place HAVING COUNT(DISTINCT user)>2 ORDER BY COUNT(DISTINCT user) DESC LIMIT 300', week()).map((r) => r.place)) }; return hot.by; }
GET('/api/places/box', { flag: 'map' }, (c) => {
  const n = num(c.query.n, -90, 90), s = num(c.query.s, -90, 90), e = num(c.query.e, -180, 180), w = num(c.query.w, -180, 180), cat = CATS.includes(c.query.cat) ? c.query.cat : '';
  const rows = all(`SELECT * FROM places WHERE state='live' AND lat BETWEEN ? AND ? AND lng BETWEEN ? AND ? ${cat ? 'AND category=?' : ''} ORDER BY (featured_until>?) DESC, ratings DESC, id LIMIT 250`, s, n, w, e, ...(cat ? [cat] : []), now()), B = busy(), have = new Set(rows.map((p) => p.id));
  if (rows.length === 250) for (const id of B) if (!have.has(id)) { const p = one("SELECT * FROM places WHERE id=? AND state='live'", id); if (p && p.lat >= s && p.lat <= n && p.lng >= w && p.lng <= e && (!cat || p.category === cat)) rows.push(p); }
  const d = dayOf(), best = new Map(); for (const o of all("SELECT o.* FROM offers o JOIN places p ON p.id=o.place WHERE o.state='live' AND p.state='live' AND o.starts<=? AND o.ends>=? AND p.lat BETWEEN ? AND ? AND p.lng BETWEEN ? AND ? ORDER BY o.percent, o.id LIMIT 3000", d, d - 1, s, n, w, e)) if (onNow(when(o))) best.set(o.place, o.pin || say(pinOf(o)));
  return { list: rows.map((p) => ({ id: p.id, name: p.name, category: p.category, lat: p.lat, lng: p.lng, pin: best.get(p.id), featured: p.featured_until > now() || undefined, hot: B.has(p.id) || undefined, stars: Math.round(p.stars * 10) / 10 })), full: rows.length >= 250 };
});
GET('/api/places/mine', (c) => {
  const L = (sql) => all(sql, c.me).map((p) => ({ ...placeCard(p, c.me), at: p.xat }));
  return { saved: L("SELECT p.*, s.created_at xat FROM place_saves s JOIN places p ON p.id=s.place WHERE s.user=? AND p.state='live' ORDER BY s.created_at DESC LIMIT 200"), following: L("SELECT p.*, s.created_at xat FROM place_follows s JOIN places p ON p.id=s.place WHERE s.user=? AND p.state='live' ORDER BY s.created_at DESC LIMIT 200"),
    visits: L("SELECT p.*, s.created_at xat FROM checkins s JOIN places p ON p.id=s.place WHERE s.user=? ORDER BY s.id DESC LIMIT 200"), added: L("SELECT p.*, p.created_at xat FROM places p WHERE p.added_by=? ORDER BY p.id DESC LIMIT 100"),
    reviews: all('SELECT r.*, p.name FROM reviews r JOIN places p ON p.id=r.place WHERE r.user=? ORDER BY r.id DESC LIMIT 100', c.me).map((r) => ({ id: r.id, place: { id: r.place, name: r.name }, stars: r.stars, body: r.body, at: r.created_at })) };
});
function near(p, name, not = 0) { return all("SELECT * FROM places WHERE state<>'rejected' AND id<>? AND lat BETWEEN ? AND ? AND lng BETWEEN ? AND ?", not, p.lat - 0.002, p.lat + 0.002, p.lng - 0.002, p.lng + 0.002).find((x) => fold(x.name) === fold(name)); }
export function placeFields(b, cur = {}) {
  const f = {};
  if ('name' in b || !cur.id) f.name = text(b.name, 70, { min: 2, name: 'اسم المكان', open: true });
  if ('category' in b || !cur.id) f.category = oneOf(b.category, CATS);
  if ('lat' in b || !cur.id) Object.assign(f, point(b.lat, b.lng));
  if ('about' in b) f.about = text(b.about, 600, { name: 'الوصف', lines: true, open: true });
  if ('city' in b) f.city = text(b.city, 40); if ('address' in b) f.address = text(b.address, 160); if ('hours' in b) f.hours = text(b.hours, 200, { lines: true });
  if ('phone' in b) { const raw = latinDigits(b.phone || '').replace(/[\s()-]/g, ''); f.phone = !raw ? '' : phone(raw) || (/^(\+?\d{6,15})$/.test(raw) ? raw : bad('رقم الهاتف غير صحيح')); }
  if ('website' in b) f.website = webUrl(b.website);
  const nm = f.name ?? cur.name; if (f.name || f.city !== undefined || f.address !== undefined) f.search = fold(`${nm} ${f.city ?? cur.city ?? ''} ${f.address ?? cur.address ?? ''}`);
  return f;
}
export function setFields(table, id, f) { const k = Object.keys(f); if (k.length) run(`UPDATE ${table} SET ${k.map((x) => x + '=?').join(', ')} WHERE id=?`, ...k.map((x) => f[x]), id); }
POST('/api/places', { flag: 'places', limit: [20, 86400] }, (c) => {
  const f = placeFields(c.body), dup = near(f, f.name); if (dup) fail(409, 'exists', dup.state === 'live' ? 'هذا المكان موجود لدينا' : 'هذا المكان مضاف وبانتظار المراجعة', { place: dup.state === 'live' ? dup.id : undefined });
  const cover = media.take(c, c.body.cover, ['image'], { optional: true }), live = !S().review.places || !!c.user.admin_role;
  const id = tx(() => {
    const id = Number(run('INSERT INTO places(name,category,lat,lng,added_by,source,state,cover,created_at) VALUES(?,?,?,?,?,?,?,?,?)', f.name, f.category, f.lat, f.lng, c.me, c.user.admin_role ? 'admin' : 'user', live ? 'live' : 'pending', cover?.id || null, now()).lastInsertRowid);
    setFields('places', id, f); if (cover) { media.link(cover.id, 'place', id); run('INSERT INTO place_photos(place,media,user,created_at) VALUES(?,?,?,?)', id, cover.id, c.me, now()); }
    return id;
  });
  points(c.me, 3); const o = owner(); if (o && !live) emit(o.id, 'admin', { what: 'place' });
  return { place: placeCard(one('SELECT * FROM places WHERE id=?', id), c.me), pending: !live };
});
export function findPlace(c, id = c.params.id) { const p = one('SELECT * FROM places WHERE id=?', int(id, 1, 1e12)); if (!p || (p.state !== 'live' && p.added_by !== c.me && p.owner !== c.me && !can(c.user, 'places'))) notFound('المكان غير موجود'); return p; }
const reviewView = (r, me, p) => ({ id: r.id, user: card(user(r.user)), stars: r.stars, body: r.body, media: json(r.media, []).map(media.info).filter(Boolean), reply: r.reply || undefined, replyAt: r.reply_at || undefined, at: r.created_at, mine: r.user === me || undefined, canReply: p?.owner === me || undefined });
export const offerView = (o) => ({ id: o.id, title: o.title, details: o.details, percent: o.percent, code: o.code, media: o.media, ...when(o), pin: o.pin || say(pinOf(o)), kind: o.kind || undefined, on: o.state === 'live' && onNow(when(o)), fresh: o.created_at > now() - 7 * DAY || undefined, state: o.state === 'live' ? (o.ends < dayOf() ? 'ended' : o.starts > dayOf() ? 'soon' : 'live') : o.state });
GET('/api/places/:id', { flag: 'places' }, (c) => {
  const p = findPlace(c), d = dayOf(), fr = new Set(friendIds(c.me));
  const visits = all('SELECT user, MAX(created_at) at FROM checkins WHERE place=? AND shared=1 GROUP BY user ORDER BY at DESC LIMIT 300', p.id).filter((v) => fr.has(v.user)).slice(0, 12).map((v) => ({ user: card(user(v.user)), at: v.at }));
  // a picture taken here goes to «عام», for «بلينك» takes none: it hangs on the page of the place all the same, for whoever may see it
  const stories = all("SELECT * FROM stories WHERE place=? AND (audience='public' OR (audience='followers' AND wide=1)) AND state='live' AND (expires_at IS NULL OR expires_at>?) ORDER BY id DESC LIMIT 30", p.id, now()).filter((s) => canSee(c.me, s)).map((s) => storyView(s, c.me));
  const mine = one('SELECT * FROM reviews WHERE place=? AND user=?', p.id, c.me);
  return { place: { ...placeCard(p, c.me, fromOf(c)), about: p.about, address: p.address, phone: p.phone, website: p.website, hours: p.hours, own: p.owner === c.me, claimed: !!p.owner, note: p.owner === c.me || p.added_by === c.me ? p.note : undefined, by: p.owner ? card(user(p.owner)) : undefined,
      photos: all('SELECT id,media FROM place_photos WHERE place=? ORDER BY id DESC LIMIT 60', p.id), followers: val('SELECT COUNT(*) FROM place_follows WHERE place=?', p.id), checkins: val('SELECT COUNT(*) FROM checkins WHERE place=?', p.id),
      following: !!one('SELECT 1 FROM place_follows WHERE place=? AND user=?', p.id, c.me), stars5: [5, 4, 3, 2, 1].map((n) => val("SELECT COUNT(*) FROM reviews WHERE place=? AND stars=? AND state='live'", p.id, n)) },
    reviews: all("SELECT * FROM reviews WHERE place=? AND state='live' ORDER BY (user=?) DESC, id DESC LIMIT 20", p.id, c.me).map((r) => reviewView(r, c.me, p)), mine: mine ? reviewView(mine, c.me) : null, stories, visits,
    offers: all("SELECT * FROM offers WHERE place=? AND state='live' AND ends>=? ORDER BY starts", p.id, d - 1).filter((o) => (timed(when(o)) ? onNow(when(o)) : o.ends >= d)).map(offerView) }; // one with its own days and hours is there only then
});
GET('/api/places/:id/reviews', (c) => { const p = findPlace(c); return { list: all("SELECT * FROM reviews WHERE place=? AND state='live' AND id<? ORDER BY id DESC LIMIT 30", p.id, int(c.query.before, 1, 1e15, 1e15)).map((r) => reviewView(r, c.me, p)) }; });
for (const [what, table] of [['save', 'place_saves'], ['follow', 'place_follows']]) POST(`/api/places/:id/${what}`, (c) => {
  const p = findPlace(c), had = one(`SELECT 1 FROM ${table} WHERE place=? AND user=?`, p.id, c.me);
  if (had) run(`DELETE FROM ${table} WHERE place=? AND user=?`, p.id, c.me); else run(`INSERT INTO ${table}(place,user,created_at) VALUES(?,?,?)`, p.id, c.me, now());
  return { on: !had, followers: val('SELECT COUNT(*) FROM place_follows WHERE place=?', p.id) };
});
// a visit counts only when the phone is really there
POST('/api/places/:id/checkin', { limit: [30, 3600] }, (c) => {
  const p = findPlace(c), at = point(c.body.lat, c.body.lng), acc = num(c.body.acc, 0, 1e5, 0), d = km(at, p);
  if (d > 0.3 + Math.min(acc, 300) / 1000) fail(400, 'far', `يجب أن تكون في المكان لتسجل حضورك. أنت على بعد ${d < 1 ? Math.round(d * 1000) + ' متر' : d.toFixed(1) + ' كم'}.`);
  const last = one('SELECT * FROM checkins WHERE place=? AND user=? ORDER BY id DESC LIMIT 1', p.id, c.me); if (last && last.created_at > now() - 4 * 3600e3) bad('سجلت حضورك هنا قبل قليل');
  run('INSERT INTO checkins(place,user,shared,created_at) VALUES(?,?,?,?)', p.id, c.me, c.body.share ? 1 : 0, now()); points(c.me, 2); count('checkin', 1, dayOf()); if (val('SELECT COUNT(DISTINCT user) FROM checkins WHERE place=? AND created_at>?', p.id, week()) > 2) busy().add(p.id);
  return { ok: true, checkins: val('SELECT COUNT(*) FROM checkins WHERE place=?', p.id) };
});
DEL('/api/visits', (c) => { run('DELETE FROM checkins WHERE user=?', c.me); return { ok: true }; });
POST('/api/places/:id/review', { flag: 'comments', limit: [20, 3600] }, (c) => {
  const p = findPlace(c); if (p.state !== 'live') bad('المكان بانتظار المراجعة'); if (p.owner === c.me) denied('لا يمكنك تقييم مكانك');
  const stars = int(c.body.stars, 1, 5), body = text(c.body.body, 800, { name: 'التقييم', lines: true, open: true }), files = (Array.isArray(c.body.media) ? c.body.media : []).slice(0, 4).map((id) => media.take(c, id, ['image', 'video']));
  const had = one('SELECT * FROM reviews WHERE place=? AND user=?', p.id, c.me);
  const id = had ? had.id : Number(run('INSERT INTO reviews(place,user,stars,created_at) VALUES(?,?,?,?)', p.id, c.me, stars, now()).lastInsertRowid);
  run('UPDATE reviews SET stars=?, body=?, media=?, created_at=? WHERE id=?', stars, body, JSON.stringify(files.map((f) => f.id)), now(), id);
  media.unlink('review', id); for (const f of files) { media.link(f.id, 'review', id); if (f.kind === 'image' && !one('SELECT 1 FROM place_photos WHERE media=?', f.id)) { run('INSERT INTO place_photos(place,media,user,created_at) VALUES(?,?,?,?)', p.id, f.id, c.me, now()); media.link(f.id, 'place', p.id); } }
  recount(p.id); if (!had) { points(c.me, 2); count('review', 1, dayOf()); if (p.owner) note(p.owner, 'place', { actor: c.me, title: `قيّم ${p.name} بـ ${stars} من 5`, link: `/p/${p.id}` }); }
  const q = one('SELECT * FROM places WHERE id=?', p.id); return { review: reviewView(one('SELECT * FROM reviews WHERE id=?', id), c.me), stars: Math.round(q.stars * 10) / 10, ratings: q.ratings };
});
DEL('/api/reviews/:id', (c) => { const r = one('SELECT * FROM reviews WHERE id=?', int(c.params.id, 1, 1e12)); if (!r || (r.user !== c.me && !can(c.user, 'places'))) notFound(); media.unlink('review', r.id); run('DELETE FROM reviews WHERE id=?', r.id); recount(r.place); return { ok: true }; });
POST('/api/reviews/:id/reply', (c) => {
  const r = one('SELECT r.*, p.owner, p.name FROM reviews r JOIN places p ON p.id=r.place WHERE r.id=?', int(c.params.id, 1, 1e12)); if (!r || r.owner !== c.me) notFound();
  const body = text(c.body.body, 500, { lines: true }); run('UPDATE reviews SET reply=?, reply_at=? WHERE id=?', body || null, body ? now() : null, r.id); if (body) note(r.user, 'place', { title: `${r.name} رد على تقييمك`, body: body.slice(0, 80), link: `/p/${r.place}` }); return { ok: true };
});
POST('/api/places/:id/photos', { limit: [30, 3600] }, (c) => { const p = findPlace(c), f = media.take(c, c.body.media, ['image']); run('INSERT INTO place_photos(place,media,user,created_at) VALUES(?,?,?,?)', p.id, f.id, c.me, now()); media.link(f.id, 'place', p.id); if (!p.cover) run('UPDATE places SET cover=? WHERE id=?', f.id, p.id); return { photos: all('SELECT id,media FROM place_photos WHERE place=? ORDER BY id DESC LIMIT 60', p.id) }; });
DEL('/api/photos/:id', (c) => { const f = one('SELECT f.*, p.owner, p.cover FROM place_photos f JOIN places p ON p.id=f.place WHERE f.id=?', int(c.params.id, 1, 1e12)); if (!f || (f.user !== c.me && f.owner !== c.me && !can(c.user, 'places'))) notFound(); run('DELETE FROM place_photos WHERE id=?', f.id); if (f.cover === f.media) run('UPDATE places SET cover=(SELECT media FROM place_photos WHERE place=? ORDER BY id DESC LIMIT 1) WHERE id=?', f.place, f.place); if (one('SELECT 1 FROM places WHERE id=? AND (cover=? OR logo=?)', f.place, f.media, f.media) === undefined) media.unlinkOne(f.media, 'place', f.place); return { ok: true }; });

// ---- merchant account (free): a business, its place, offers, numbers
export const merchant = (id) => one('SELECT * FROM merchants WHERE user=?', id);
export function needMerchant(c) { const m = merchant(c.me); if (!m) fail(403, 'no_merchant', 'سجّل حساب تاجر أولًا'); if (m.state === 'rejected') fail(403, 'rejected', 'طلب حساب التاجر مرفوض' + (m.note ? `: ${m.note}` : '')); return m; }
export function needActive(c) { const m = needMerchant(c); if (m.state !== 'live') fail(403, 'pending', 'حساب التاجر بانتظار اعتماد الإدارة'); return m; }
POST('/api/merchant', { limit: [10, 86400] }, (c) => {
  const old = merchant(c.me); if (old && old.state !== 'rejected') fail(409, 'exists', 'لديك حساب تاجر'); if (c.user.admin_role && c.user.admin_role !== 'owner') bad('استخدم حسابًا آخر للتاجر');
  const b = c.body, f = placeFields({ ...b, name: b.business }), claim = b.place ? one("SELECT * FROM places WHERE id=? AND state='live' AND owner IS NULL", int(b.place, 1, 1e12)) : null;
  const cover = media.take(c, b.cover, ['image'], { optional: true }), logo = media.take(c, b.logo, ['image'], { optional: true }), live = !S().review.merchants || c.user.admin_role === 'owner'; /* nobody else could look at it */
  tx(() => {
    let pid = claim?.id || old?.place;
    if (!claim) {
      if (!pid) pid = Number(run("INSERT INTO places(name,category,lat,lng,added_by,source,state,created_at) VALUES(?,?,?,?,?,'merchant','pending',?)", f.name, f.category, f.lat, f.lng, c.me, now()).lastInsertRowid);
      setFields('places', pid, { ...f, owner: c.me, state: live ? 'live' : 'pending' });
      for (const [k, x] of [['cover', cover], ['logo', logo]]) if (x) { run(`UPDATE places SET ${k}=? WHERE id=?`, x.id, pid); media.link(x.id, 'place', pid); }
      if (cover) run('INSERT INTO place_photos(place,media,user,created_at) VALUES(?,?,?,?)', pid, cover.id, c.me, now());
    }
    run('INSERT INTO merchants(user,business,category,licence,place,state,created_at) VALUES(?,?,?,?,?,?,?) ON CONFLICT(user) DO UPDATE SET business=excluded.business, category=excluded.category, licence=excluded.licence, place=excluded.place, state=excluded.state, note=NULL', c.me, f.name, f.category, text(b.licence, 40), pid, live ? 'live' : 'pending', now());
    run("UPDATE users SET account='merchant' WHERE id=?", c.me); if (live && claim) run('UPDATE places SET owner=? WHERE id=?', c.me, pid);
  });
  const o = owner(); if (o && !live) emit(o.id, 'admin', { what: 'merchant' });
  return dash(c);
});
function dash(c) {
  const m = merchant(c.me); if (!m) return { merchant: null };
  const ps = all('SELECT * FROM places WHERE owner=?1 OR id=?2 ORDER BY id', c.me, m.place || 0), ids = ps.map((p) => p.id).join(',') || '0', d = dayOf();
  const s = one('SELECT COUNT(*) n, COALESCE(SUM(views),0) views, COALESCE(SUM(clicks),0) clicks, COALESCE(SUM(spent),0) spent FROM ads WHERE owner=?', c.me);
  return { merchant: { business: m.business, category: m.category, licence: m.licence, state: m.state, note: m.note, verified: !!m.verified, doc: m.doc_state, balance: Math.round(m.balance * 100) / 100, place: m.place }, places: ps.map((p) => placeCard(p, c.me)),
    counts: { ads: s.n, blinks: val('SELECT COUNT(*) FROM stories WHERE user=?', c.me), followers: val(`SELECT COUNT(DISTINCT user) FROM (SELECT user FROM place_follows WHERE place IN (${ids}) UNION SELECT user FROM follows WHERE target=?)`, c.me), offers: val(`SELECT COUNT(*) FROM offers WHERE place IN (${ids}) AND state='live' AND ends>=?`, d), reviews: val(`SELECT COUNT(*) FROM reviews WHERE place IN (${ids})`), views: s.views, clicks: s.clicks, spent: s.spent },
    offers: all(`SELECT * FROM offers WHERE place IN (${ids}) ORDER BY id DESC LIMIT 60`).map(offerView), reviews: all(`SELECT * FROM reviews WHERE place IN (${ids}) AND state='live' ORDER BY id DESC LIMIT 40`).map((r) => ({ ...reviewView(r, c.me, { owner: c.me }), place: ps.find((p) => p.id === r.place)?.name })) };
}
GET('/api/merchant', (c) => dash(c));
PATCH('/api/merchant/places/:id', (c) => {
  needMerchant(c); const p = one('SELECT * FROM places WHERE id=? AND owner=?', int(c.params.id, 1, 1e12), c.me); if (!p) notFound();
  const f = placeFields(c.body, p); for (const k of ['cover', 'logo']) if (c.body[k]) { const x = media.take(c, c.body[k], ['image']); media.link(x.id, 'place', p.id); f[k] = x.id; if (k === 'cover') run('INSERT INTO place_photos(place,media,user,created_at) VALUES(?,?,?,?)', p.id, x.id, c.me, now()); }
  // a verified place that changes its name or moves is checked again
  if (p.verified && ((f.name && f.name !== p.name) || (f.lat && km(f, p) > 0.5))) f.verified = 0;
  setFields('places', p.id, f); return dash(c);
});
POST('/api/merchant/doc', { limit: [10, 86400] }, (c) => { const m = needMerchant(c), f = media.take(c, c.body.media, ['image']); if (m.verified) bad('منشأتك موثقة'); media.relink(f.id, 'doc', c.me); run("UPDATE merchants SET doc=?, doc_state='pending', licence=CASE WHEN ?<>'' THEN ? ELSE licence END WHERE user=?", f.id, text(c.body.licence, 40), text(c.body.licence, 40), c.me); const o = owner(); if (o) emit(o.id, 'admin', { what: 'doc' }); return dash(c); });
media.allow('doc', (u, ref) => ref === u.id || can(u, 'merchants'));
// what the merchant wrote about an offer: its words, its pin, its kind, and when it is on
function offerFields(b, old = {}) {
  const starts = strDay(b.starts) ?? old.starts ?? dayOf(), ends = 'ends' in b || !old.id ? strDay(b.ends) : old.ends; if (ends === null || ends < starts || ends < dayOf()) bad('تاريخ نهاية العرض غير صحيح');
  const at = (v) => (v === '' || v === null || v === undefined ? null : int(v, 0, 1439)), days = 'days' in b ? int(b.days, 0, WHOLE) : old.days ?? WHOLE; if (!days) bad('اختر يومًا واحدًا على الأقل');
  let from = 'from' in b ? at(b.from) : old.from_min ?? null, to = 'to' in b ? at(b.to) : old.to_min ?? null; if (from !== null && to === null) to = 0; if (to !== null && from === null) from = 0; if (from === to) from = to = null; // the same hour twice, or none: the whole day
  let some = false; for (let d = starts; d <= ends && d < starts + 7; d++) some ||= onDay({ days, starts, ends }, d); if (!some) bad('الأيام التي اخترتها لا تقع بين تاريخي البداية والنهاية');
  const x = (k, f) => (k in b || !old.id ? f() : old[k]);
  return { title: x('title', () => text(b.title, 80, { min: 3, name: 'عنوان العرض' })), details: x('details', () => text(b.details, 400, { lines: true })), percent: x('percent', () => int(b.percent, 0, 95, 0)), code: x('code', () => text(b.code, 20)), pin: x('pin', () => text(b.pin, 8, { name: 'الكتابة على الدبوس' })), kind: x('kind', () => (KINDS.includes(b.kind) ? b.kind : '')), starts, ends, days, from_min: from, to_min: to };
}
POST('/api/merchant/offers', { limit: [40, 86400] }, (c) => {
  const m = needActive(c), pid = c.body.place ? int(c.body.place, 1, 1e12) : m.place, p = one('SELECT * FROM places WHERE id=? AND owner=?', pid, c.me); if (!p) notFound('المكان غير موجود');
  const f = offerFields(c.body), x = media.take(c, c.body.media, ['image'], { optional: true });
  const id = Number(run('INSERT INTO offers(place,title,details,percent,code,media,starts,ends,created_at) VALUES(?,?,?,?,?,?,?,?,?)', p.id, f.title, f.details, f.percent, f.code, x?.id || null, f.starts, f.ends, now()).lastInsertRowid);
  setFields('offers', id, f); if (x) media.link(x.id, 'offer', id);
  const w = when(f), body = timed(w) ? `${f.title}، ${f.from_min === null ? daysText(f.days) : whenText(w)}` : f.title; for (const u of all('SELECT user FROM place_follows WHERE place=? LIMIT 5000', p.id)) note(u.user, 'place', { title: `عرض جديد من ${p.name}`, body, link: `/p/${p.id}`, silent: true });
  return dash(c);
});
PATCH('/api/merchant/offers/:id', { limit: [120, 86400] }, (c) => { needActive(c); const o = one('SELECT o.* FROM offers o JOIN places p ON p.id=o.place WHERE o.id=? AND p.owner=?', int(c.params.id, 1, 1e12), c.me); if (!o) notFound(); setFields('offers', o.id, offerFields(c.body, o)); return dash(c); });
DEL('/api/merchant/offers/:id', (c) => { const o = one('SELECT o.* FROM offers o JOIN places p ON p.id=o.place WHERE o.id=? AND p.owner=?', int(c.params.id, 1, 1e12), c.me); if (!o) notFound(); media.unlink('offer', o.id); run('DELETE FROM offers WHERE id=?', o.id); return dash(c); });
GET('/api/offers', { flag: 'places' }, (c) => {
  // without a day: what is on at this moment. day=0…6 (Sunday first): what is on that day, at whatever hour, for whoever plans ahead
  const from = fromOf(c), q = c.query, w = q.day === undefined || q.day === '' ? null : int(q.day, 0, 6), t = today(), d = w === null ? t : t + ((w - weekday(t) + 7) % 7), kind = KINDS.includes(q.kind) ? q.kind : '', far = num(q.km, 0.2, 2000, 0), box = q.n !== undefined, most = int(q.take, 1, 200, box ? 200 : 100), a = [d, w === null ? d - 1 : d];
  if (box) a.push(num(q.s, -90, 90), num(q.n, -90, 90), num(q.w, -180, 180), num(q.e, -180, 180));
  let rows = all(`SELECT o.*, p.lat, p.lng, p.category cat FROM offers o JOIN places p ON p.id=o.place WHERE o.state='live' AND p.state='live' AND o.starts<=? AND o.ends>=? ${box ? 'AND p.lat BETWEEN ? AND ? AND p.lng BETWEEN ? AND ?' : ''} ORDER BY o.percent DESC, o.id DESC LIMIT 5000`, ...a)
    .filter((o) => (w === null ? onNow(when(o)) : onDay(when(o), d))).map((o) => ({ ...o, kind: o.kind || KIND[o.cat] || 'other', d: from ? km(from, o) : 0 })).filter((o) => (!kind || o.kind === kind) && (!far || !from || o.d <= far));
  if (from) rows.sort((x, y) => x.d - y.d); const full = rows.length > most; rows = rows.slice(0, most);
  return { list: rows.map((o) => ({ ...offerView(o), place: placeCard(one('SELECT * FROM places WHERE id=?', o.place), c.me, from) })), full: full || undefined };
});
