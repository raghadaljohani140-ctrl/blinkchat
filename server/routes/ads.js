import { all, count, one, run, tx, val } from '../db.js';
import { bad, dayOf, dayStr, fail, fold, int, json, km, money, notFound, now, num, oneOf, point, rid, strDay, text, webUrl } from '../lib/util.js';
import { DEL, GET, PATCH, POST } from '../lib/http.js';
import { S } from '../lib/settings.js';
import * as media from '../lib/media.js';
import { MORE, adEvent, adView, button, dayBudget, daysOf, engage, matches, quiet, running } from '../lib/adserver.js';
import { areFriends, card, isPlus, owner, user } from '../lib/people.js';
import { emit } from '../lib/live.js';
import { note } from '../lib/notify.js';
import { can } from '../lib/auth.js';
import { INTERESTS } from './auth.js';
import { needActive, needMerchant } from './places.js';
import { say } from '../lib/lang.js';

export const AD_TYPES = ['story', 'infeed', 'featured', 'places'];
export const AD_CATS = ['food', 'shopping', 'travel', 'health', 'other'];

// ---- what people see in the "الإعلانات" page
GET('/api/ads', { flag: 'ads' }, (c) => {
  const cat = AD_CATS.includes(c.query.cat) ? c.query.cat : '', min = num(c.query.stars, 0, 5, 0), far = num(c.query.km, 0, 500, 0), s = fold(c.query.q || ''), from = c.query.lat && c.query.lng ? point(c.query.lat, c.query.lng) : null;
  let list = running().filter((a) => a.owner === c.me || matches(a, c.user)).map((a) => adView(a, c.me));
  if (cat) list = list.filter((a) => a.category === cat);
  if (min) list = list.filter((a) => (a.place?.stars || 0) >= min);
  if (s) list = list.filter((a) => fold(`${a.title} ${a.body} ${a.place?.name || ''}`).includes(s));
  if (from) for (const a of list) if (a.place) a.km = Math.round(km(from, a.place) * 10) / 10;
  if (far && from) list = list.filter((a) => a.km !== undefined && a.km <= far);
  if (c.query.sort === 'near' && from) list.sort((a, b) => (a.km ?? 1e9) - (b.km ?? 1e9)); else list.sort((a, b) => (b.type === 'featured') - (a.type === 'featured') || b.id - a.id);
  return { list: list.slice(0, 60) };
});
GET('/api/ads/saved', { flag: 'ads' }, (c) => ({ list: all('SELECT a.* FROM ad_saves s JOIN ads a ON a.id=s.ad WHERE s.user=? ORDER BY s.created_at DESC LIMIT 100', c.me).map((a) => ({ ...adView(a, c.me), ended: a.state !== 'active' || undefined })) }));
const find = (c) => { const a = one('SELECT * FROM ads WHERE id=?', int(c.params.id, 1, 1e12)); if (!a || (!['active', 'ended'].includes(a.state) && a.owner !== c.me && !can(c.user, 'ads'))) notFound('الإعلان غير موجود'); return a; };
GET('/api/ads/:id', { flag: 'ads' }, (c) => { const a = find(c); return { ad: { ...adView(a, c.me), ended: a.state !== 'active' || undefined } }; });
POST('/api/ads/:id/event', { limit: [300, 60] }, (c) => adEvent(c.user, int(c.params.id, 1, 1e12), oneOf(c.body.what, ['view', 'click']), String(c.body.t || '')));
POST('/api/ads/:id/save', (c) => { const a = find(c), had = one('SELECT 1 FROM ad_saves WHERE ad=? AND user=?', a.id, c.me); if (had) run('DELETE FROM ad_saves WHERE ad=? AND user=?', a.id, c.me); else { run('INSERT INTO ad_saves(ad,user,created_at) VALUES(?,?,?)', a.id, c.me, now()); engage(a.id); } return { saved: !had }; });
POST('/api/ads/:id/like', (c) => { const a = find(c), had = one('SELECT 1 FROM ad_likes WHERE ad=? AND user=?', a.id, c.me); if (had) run('DELETE FROM ad_likes WHERE ad=? AND user=?', a.id, c.me); else { run('INSERT INTO ad_likes(ad,user) VALUES(?,?)', a.id, c.me); engage(a.id); } run('UPDATE ads SET likes=(SELECT COUNT(*) FROM ad_likes WHERE ad=?1) WHERE id=?1', a.id); return { liked: !had, likes: val('SELECT likes FROM ads WHERE id=?', a.id) }; });
POST('/api/ads/:id/alerts', (c) => { const a = find(c), had = one('SELECT 1 FROM ad_alerts WHERE merchant=? AND user=?', a.owner, c.me); if (had) run('DELETE FROM ad_alerts WHERE merchant=? AND user=?', a.owner, c.me); else run('INSERT INTO ad_alerts(merchant,user) VALUES(?,?)', a.owner, c.me); return { on: !had }; });

// ---- the advertiser's side
const mineView = (a) => ({ id: a.id, type: a.type, title: a.title, body: a.body, kind: a.kind, media: media.info(a.media), category: a.category, cta: button(a), url: a.url, place: a.place, cities: json(a.cities, []), gender: a.gender, ageMin: a.age_min, ageMax: a.age_max, interests: json(a.interests, []),
  budgetKind: a.budget_kind, budget: a.budget, starts: dayStr(a.starts), ends: dayStr(a.ends), state: a.state === 'active' && a.starts > dayOf() ? 'soon' : a.state, quiet: quiet(a), note: a.note, spent: money(a.spent), views: a.views, clicks: a.clicks, likes: a.likes, shares: a.shares, at: a.created_at, total: money(a.budget_kind === 'daily' ? a.budget * daysOf(a) : a.budget) });
function fields(c, m, cur) {
  const b = c.body, r = S().ads, f = {};
  f.type = oneOf(b.type, AD_TYPES); f.title = text(b.title, 60, { min: 3, name: 'عنوان الإعلان' }); f.body = text(b.body, 300, { name: 'نص الإعلان', lines: true }); f.category = oneOf(b.category, AD_CATS, 'other');
  f.cta = text(b.cta, 20) || (b.url ? MORE : ''); if (f.cta === say(MORE)) f.cta = MORE; f.url = webUrl(b.url);
  const p = b.place ? one('SELECT id FROM places WHERE id=? AND owner=?', int(b.place, 1, 1e12), c.me) : null; f.place = p?.id ?? null;
  if (f.type === 'places' && !f.place) bad('اختر المكان الذي تروّج له');
  f.cities = JSON.stringify([...new Set((Array.isArray(b.cities) ? b.cities : []).map((x) => text(x, 40)))].filter(Boolean).slice(0, 30));
  f.gender = oneOf(b.gender, ['all', 'm', 'f'], 'all'); f.age_min = int(b.ageMin, 18, 50, 18); f.age_max = int(b.ageMax, f.age_min, 50, 50); f.interests = JSON.stringify((Array.isArray(b.interests) ? b.interests : []).filter((x) => INTERESTS.includes(x)));
  f.budget_kind = oneOf(b.budgetKind, ['daily', 'total'], 'daily'); f.budget = money(num(b.budget, 0, 1e6));
  const d = dayOf(); f.starts = strDay(b.starts) ?? d; f.ends = strDay(b.ends) ?? bad('حدد تاريخ الانتهاء');
  if (!cur && f.starts < d) f.starts = d; if (f.ends < f.starts || f.ends < d) bad('تاريخ الانتهاء يجب أن يكون بعد البداية'); if (f.ends - f.starts > 180) bad('أطول مدة 180 يومًا');
  if (dayBudget(f) < r.minDaily) bad(`أقل ميزانية ${r.minDaily} ريال في اليوم`);
  const x = b.media && b.media !== cur?.media ? media.take(c, b.media, ['image', 'video']) : null; if (!x && !cur?.media) bad('أضف صورة أو فيديو للإعلان');
  if (x) { f.media = x.id; f.kind = x.kind; }
  return f;
}
GET('/api/my/ads', (c) => {
  const m = needMerchant(c), rows = all('SELECT * FROM ads WHERE owner=? ORDER BY id DESC LIMIT 200', c.me).map(mineView);
  return { list: rows, balance: money(m.balance), active: rows.filter((a) => a.state === 'active').length };
});
// how many people the targeting really matches today, and how many views the money buys
POST('/api/my/ads/reach', (c) => {
  const b = c.body, a = { gender: oneOf(b.gender, ['all', 'm', 'f'], 'all'), age_min: int(b.ageMin, 18, 50, 18), age_max: int(b.ageMax, 18, 50, 50), cities: JSON.stringify(Array.isArray(b.cities) ? b.cities : []), interests: JSON.stringify(Array.isArray(b.interests) ? b.interests : []) };
  const people = all("SELECT id,birth,gender,city,interests,prefs FROM users WHERE state='active' AND id<>? AND demo=0 AND account<>'host'", c.me).filter((u) => matches(a, u)).length, starts = strDay(b.starts) ?? dayOf(), ends = strDay(b.ends) ?? starts;
  const sum = money(b.budgetKind === 'total' ? num(b.budget, 0, 1e6, 0) : num(b.budget, 0, 1e6, 0) * Math.max(1, ends - starts + 1));
  return { people, total: sum, views: Math.floor(sum / S().ads.cpm * 1000), days: Math.max(1, ends - starts + 1) };
});
POST('/api/my/ads', { flag: 'ads', limit: [30, 86400] }, (c) => {
  const m = needActive(c), f = fields(c, m), auto = !S().review.ads || c.user.admin_role === 'owner';
  const id = tx(() => { const id = Number(run('INSERT INTO ads(owner,type,title,starts,ends,state,created_at,approved_at) VALUES(?,?,?,?,?,?,?,?)', c.me, f.type, f.title, f.starts, f.ends, auto ? 'active' : 'review', now(), auto ? now() : null).lastInsertRowid); const k = Object.keys(f); run(`UPDATE ads SET ${k.map((x) => x + '=?').join(', ')} WHERE id=?`, ...k.map((x) => f[x]), id); media.link(f.media, 'ad', id); return id; });
  const o = owner(); if (o && !auto) emit(o.id, 'admin', { what: 'ad' }); count('ad', 1, dayOf());
  return { ad: mineView(one('SELECT * FROM ads WHERE id=?', id)) };
});
const own = (c) => { const a = one('SELECT * FROM ads WHERE id=? AND owner=?', int(c.params.id, 1, 1e12), c.me); if (!a) notFound('الإعلان غير موجود'); return a; };
GET('/api/my/ads/:id', (c) => {
  const a = own(c), d = dayOf(), from = Math.max(a.starts, Math.min(a.ends, d) - 29), to = Math.min(a.ends, d), rows = new Map(all('SELECT * FROM ad_days WHERE ad=?', a.id).map((x) => [x.day, x]));
  const days = []; for (let x = from; x <= Math.max(from, to); x++) { const r = rows.get(x); days.push({ day: dayStr(x), views: r?.views || 0, clicks: r?.clicks || 0, engage: r?.engage || 0, spent: money(r?.spent || 0) }); }
  return { ad: mineView(a), days, engage: val('SELECT COALESCE(SUM(engage),0) FROM ad_days WHERE ad=?', a.id), saves: val('SELECT COUNT(*) FROM ad_saves WHERE ad=?', a.id), people: val('SELECT COUNT(DISTINCT user) FROM ad_seen WHERE ad=?', a.id) };
});
PATCH('/api/my/ads/:id', (c) => {
  needActive(c); const a = own(c);
  if ('paused' in c.body) { if (!['active', 'paused'].includes(a.state)) bad('لا يمكن إيقاف هذا الإعلان في حالته الحالية'); run('UPDATE ads SET state=? WHERE id=?', c.body.paused ? 'paused' : 'active', a.id); return { ad: mineView(own(c)) }; }
  if (a.state === 'ended') bad('الإعلان منتهي. انسخه وابدأ من جديد.');
  const f = fields(c, null, a), k = Object.keys(f), again = ['title', 'body', 'url', 'cta', 'media', 'type'].some((x) => x in f && f[x] !== a[x]);
  run(`UPDATE ads SET ${k.map((x) => x + '=?').join(', ')} WHERE id=?`, ...k.map((x) => f[x]), a.id); if (f.media) media.relink(f.media, 'ad', a.id);
  // new wording or a new picture goes through review again
  if (S().review.ads && again && c.user.admin_role !== 'owner') run("UPDATE ads SET state='review', note=NULL WHERE id=?", a.id); else if (a.state === 'rejected') run("UPDATE ads SET state='review', note=NULL WHERE id=?", a.id);
  return { ad: mineView(own(c)) };
});
DEL('/api/my/ads/:id', (c) => { const a = own(c); media.unlink('ad', a.id); run('DELETE FROM ads WHERE id=?', a.id); return { ok: true }; });

// ---- money: requests with a reference code, confirmed by the owner when the transfer arrives. Nothing here charges a card.
const PLANS = { monthly: 30, half: 182, yearly: 365 };
export const planDays = (p) => PLANS[p];
const payView = (p) => ({ id: p.id, kind: p.kind, plan: p.plan, amount: p.amount, code: p.code, state: p.state, reply: p.reply, at: p.created_at, for: p.for_user ? card(user(p.for_user)) : undefined });
export function request(c, kind, amount, extra = {}) {
  if (val("SELECT COUNT(*) FROM payments WHERE user=? AND state='pending'", c.me) >= 5) bad('لديك طلبات معلقة. انتظر اعتمادها أو ألغها.');
  const code = 'BC' + rid(6).replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 6).padEnd(6, '7');
  const id = run('INSERT INTO payments(user,kind,plan,for_user,amount,code,note,created_at) VALUES(?,?,?,?,?,?,?,?)', c.me, kind, extra.plan || null, extra.for || null, money(amount), code, text(c.body.note, 200), now()).lastInsertRowid;
  const o = owner(); if (o) emit(o.id, 'admin', { what: 'payment' });
  return payView(one('SELECT * FROM payments WHERE id=?', id));
}
GET('/api/payments', (c) => ({ list: all('SELECT * FROM payments WHERE user=? ORDER BY id DESC LIMIT 60', c.me).map(payView), pay: S().pay.iban ? S().pay : null }));
DEL('/api/payments/:id', (c) => { const p = one("SELECT * FROM payments WHERE id=? AND user=? AND state='pending'", int(c.params.id, 1, 1e12), c.me); if (!p) notFound(); run("UPDATE payments SET state='cancelled', handled_at=? WHERE id=?", now(), p.id); return { ok: true }; });
POST('/api/my/topup', { limit: [20, 86400] }, (c) => { needMerchant(c); return { payment: request(c, 'topup', num(c.body.amount, 50, 50000)), pay: S().pay.iban ? S().pay : null }; });

// ---- PLUS
GET('/api/plus', (c) => ({ plus: isPlus(c.user), until: isPlus(c.user) ? c.user.plus_until : 0, prices: S().plus, pending: all("SELECT * FROM payments WHERE user=? AND kind='plus' AND state='pending' ORDER BY id DESC", c.me).map(payView), passes: isPlus(c.user) ? Math.max(0, S().plus.passes - val('SELECT COUNT(*) FROM plus_passes WHERE giver=? AND created_at>?', c.me, now() - 30 * 864e5)) : 0, pay: S().pay.iban ? S().pay : null }));
POST('/api/plus', { limit: [10, 86400] }, (c) => {
  const plan = oneOf(c.body.plan, ['monthly', 'half', 'yearly']); let to = null;
  if (c.body.for) { const u = one("SELECT * FROM users WHERE ukey=? AND state='active'", String(c.body.for).trim().toLowerCase().replace(/^@/, '')); if (!u) notFound('الحساب غير موجود'); to = u.id === c.me ? null : u.id; }
  return { payment: request(c, 'plus', S().plus[plan], { plan, for: to }), pay: S().pay.iban ? S().pay : null };
});
POST('/api/plus/pass/:id', (c) => {
  if (!isPlus(c.user)) fail(402, 'plus', 'بطاقات التجربة لمشتركي PLUS'); const u = user(int(c.params.id, 1, 1e12)); if (!u || u.state !== 'active' || u.id === c.me) notFound('الحساب غير موجود');
  if (!areFriends(c.me, u.id)) bad('البطاقات لأصدقائك فقط'); if (isPlus(u)) bad('صديقك مشترك في PLUS'); if (one('SELECT 1 FROM plus_passes WHERE taker=?', u.id)) bad('صديقك أخذ بطاقة تجربة من قبل');
  if (val('SELECT COUNT(*) FROM plus_passes WHERE giver=? AND created_at>?', c.me, now() - 30 * 864e5) >= S().plus.passes) bad('نفدت بطاقاتك لهذا الشهر');
  run('INSERT INTO plus_passes(giver,taker,created_at) VALUES(?,?,?)', c.me, u.id, now()); run('UPDATE users SET plus_until=? WHERE id=?', now() + 7 * 864e5, u.id);
  note(u.id, 'system', { actor: c.me, title: 'أهداك تجربة PLUS لمدة 7 أيام', link: '/plus' }); emit(u.id, 'me', {});
  return { ok: true };
});
