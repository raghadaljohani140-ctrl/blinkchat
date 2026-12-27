// Chooses which ads a person sees, counts what happened, and takes the cost from the merchant's balance.
import { all, one, run, tx, val } from '../db.js';
import { KEY, info } from './media.js';
import { ageFrom, dayOf, fail, hmac, json, money, now, same } from './util.js';
import { S } from './settings.js';
import { card, isPlus, prefs, user } from './people.js';
import { note } from './notify.js';
import { say } from './lang.js';

export const MORE = 'اعرف أكثر', button = (a) => (a.cta === MORE ? say(MORE) : a.cta); // what stands on the button of an ad when nobody wrote anything

export const daysOf = (a) => Math.max(1, a.ends - a.starts + 1);
export const dayBudget = (a) => (a.budget_kind === 'daily' ? a.budget : money(a.budget / daysOf(a)));
const total = (a) => (a.budget_kind === 'daily' ? a.budget * daysOf(a) : a.budget);

export function matches(a, u) {
  const age = ageFrom(u.birth); if (age !== null && age < 18) return false;
  if (age !== null && (age < a.age_min || (a.age_max < 50 && age > a.age_max))) return false;
  if (a.gender !== 'all' && u.gender !== a.gender) return false;
  const cities = json(a.cities, []); if (cities.length && !cities.includes(u.city)) return false;
  // interests are used only when the person left personalised ads on
  const want = json(a.interests, []); if (want.length && prefs(u).ads.personal) { const mine = json(u.interests, []); if (mine.length && !mine.some((x) => want.includes(x))) return false; }
  return true;
}
function solvent(a, d) {
  if (a.spent >= total(a)) return false;
  const today = val('SELECT spent FROM ad_days WHERE ad=? AND day=?', a.id, d) || 0; if (today >= dayBudget(a)) return false;
  return free(user(a.owner)) || (val('SELECT balance FROM merchants WHERE user=?', a.owner) || 0) > 0;
}
const free = (o) => !!o?.demo || o?.admin_role === 'owner'; // the owner of the app does not pay for a place in it
// why an ad that is on does not come now, for whoever placed it: their balance is empty, or today's budget is spent
export const quiet = (a, d = dayOf()) => (a.state !== 'active' || a.starts > d || a.ends < d || solvent(a, d) ? undefined : (val('SELECT balance FROM merchants WHERE user=?', a.owner) || 0) > 0 ? 'today' : 'balance');
export function running(types) {
  const d = dayOf();
  return all(`SELECT * FROM ads WHERE state='active' AND starts<=? AND ends>=? ${types ? `AND type IN (${types.map(() => '?').join(',')})` : ''}`, d, d, ...(types || [])).filter((a) => solvent(a, d));
}
export const token = (ad, me, d = dayOf()) => hmac(KEY, `ad|${ad}|${me}|${d}`).slice(0, 22);
export function adView(a, me) {
  const p = a.place && one("SELECT id,name,stars,ratings,lat,lng,city,logo,cover,verified,phone FROM places WHERE id=? AND state='live'", a.place), o = user(a.owner);
  return { id: a.id, type: a.type, title: a.title, body: a.body, kind: a.kind, media: info(a.media), category: a.category, cta: button(a), url: a.url, by: card(o), own: a.owner === me || undefined, place: p || undefined, likes: a.likes, shares: a.shares, demo: !!o?.demo || undefined,
    liked: !!one('SELECT 1 FROM ad_likes WHERE ad=? AND user=?', a.id, me), saved: !!one('SELECT 1 FROM ad_saves WHERE ad=? AND user=?', a.id, me), alerts: !!one('SELECT 1 FROM ad_alerts WHERE merchant=? AND user=?', a.owner, me), t: token(a.id, me) };
}
// Ads lie between the clips, one after so many of them (the panel says how many). Whoever subscribes sees none but their own: who placed one finds it there
// as everybody does, once on a stretch and marked as theirs.
const BETWEEN = ['story', 'infeed', 'featured'];
export const gapOf = () => Math.max(2, Math.min(60, Math.round(Number(S().ads.every)) || 6));
export function between(u, clips) { // for a stretch of that many clips: different ones, those that paid for more first, and the same one again only as often as a person may see it in a day
  if (!S().flags.ads || clips < 1) return [];
  const d = dayOf(), n = Math.ceil(clips / gapOf()), plus = isPlus(u), left = new Map(), out = [], own = (a) => a.owner === u.id, list = running(BETWEEN).filter((a) => (own(a) || (!plus && matches(a, u))) && left.set(a.id, own(a) ? 1 : S().ads.cap - (val('SELECT views FROM ad_seen WHERE ad=? AND user=? AND day=?', a.id, u.id, d) || 0)).get(a.id) > 0);
  for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; } list.sort((a, b) => own(b) - own(a) || (b.type === 'featured') - (a.type === 'featured'));
  while (out.length < n) { const more = list.filter((a) => left.get(a.id) > 0); if (!more.length) break; for (const a of more.slice(0, n - out.length)) { out.push(a); left.set(a.id, left.get(a.id) - 1); } }
  return out.map((a) => adView(a, u.id));
}
// one row per ad, person and day decides what is charged: views up to the cap, one click a day (more taps count as engagement and are free)
export function adEvent(u, id, what, tok) {
  const a = one('SELECT * FROM ads WHERE id=?', id), d = dayOf();
  if (!a || !(same(tok || '', token(id, u.id, d)) || same(tok || '', token(id, u.id, d - 1)))) fail(400, 'bad_input', 'طلب غير صالح');
  if (a.owner === u.id || a.state !== 'active') return { ok: true };
  tx(() => {
    const seen = one('SELECT * FROM ad_seen WHERE ad=? AND user=? AND day=?', id, u.id, d) || { views: 0, clicks: 0 }, r = S().ads; let cost = 0, v = 0, k = 0;
    if (what === 'view' && seen.views < r.cap) { v = 1; cost = r.cpm / 1000; }
    if (what === 'click' && !seen.clicks) { k = 1; cost = r.cpc; }
    if (!v && !k) { if (what === 'click') engage(id); return; }
    run('INSERT INTO ad_seen(ad,user,day,views,clicks) VALUES(?,?,?,?,?) ON CONFLICT(ad,user,day) DO UPDATE SET views=views+excluded.views, clicks=clicks+excluded.clicks', id, u.id, d, v, k);
    const bal = val('SELECT balance FROM merchants WHERE user=?', a.owner) || 0; if (free(user(a.owner))) cost = 0; else cost = Math.min(cost, bal);
    run('INSERT INTO ad_days(ad,day,views,clicks,spent) VALUES(?,?,?,?,?) ON CONFLICT(ad,day) DO UPDATE SET views=views+excluded.views, clicks=clicks+excluded.clicks, spent=spent+excluded.spent', id, d, v, k, cost);
    run('UPDATE ads SET views=views+?, clicks=clicks+?, spent=spent+? WHERE id=?', v, k, cost, id);
    if (cost) { run('UPDATE merchants SET balance=MAX(0,balance-?) WHERE user=?', cost, a.owner); if (bal - cost < 0.01) note(a.owner, 'ad', { title: 'انتهى رصيد الإعلانات وتوقفت إعلاناتك', link: '/ads/topup' }); }
  });
  return { ok: true };
}
export function engage(ad, n = 1) { run('INSERT INTO ad_days(ad,day,engage) VALUES(?,?,?) ON CONFLICT(ad,day) DO UPDATE SET engage=engage+excluded.engage', ad, dayOf(), n); }
export function rollAds() {
  const d = dayOf();
  for (const a of all("SELECT * FROM ads WHERE state IN ('active','paused') AND ends<?", d)) { run("UPDATE ads SET state='ended' WHERE id=?", a.id); note(a.owner, 'ad', { title: `انتهى إعلانك «${a.title}»`, link: `/ads/mine/${a.id}` }); }
  for (const a of all("SELECT a.id FROM ads a JOIN users u ON u.id=a.owner WHERE a.state='review' AND u.admin_role='owner'")) run("UPDATE ads SET state='active', approved_at=?, note=NULL WHERE id=?", now(), a.id); // nobody else could look at them
  for (const a of all("SELECT * FROM ads WHERE state='active'")) if (a.spent >= total(a) && total(a) > 0) run("UPDATE ads SET state='ended' WHERE id=?", a.id);
}
