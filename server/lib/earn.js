// «نجوم بلينك»: what people earn with their clips in «بلينك». The owner opens it for whom he chooses, and whoever it is not open for never hears of it; those who do well show up in
// his panel by themselves (reach). When a month is over it is known what the app has taken in, and a part of that goes into a pot. It is divided among those it is open for, by the views of
// the month and by the places in «توب 10», and only then stars come down, when the owner has looked at the list and said so. A star is worth the same for ever, a thousand of them a
// riyal, and there is never one whose money is not there already: a month that brought nothing brings no stars. Whoever has enough of them asks for riyals, and the owner sends those
// from his bank. All money here is in halalas.
import { all, one, run, tx, val } from '../db.js';
import { DAY, HOUR, ageFrom, dayOf, dayStart, latinDigits, now } from './util.js';
import { S, save } from './settings.js';
import { user } from './people.js';
import { ten } from './ten.js';

const MOST = 100, SAME = 10; // the views of one person that count in a day: for everybody together, and for one maker
const PLACES = [30, 20, 15, 5, 5, 5, 5, 5, 5, 5]; // what each place in «توب 10» gets of the part that is theirs, in percent: it is the first place that people should want
export const cents = (riyals) => Math.round((Number(riyals) || 0) * 100), riyals = (h) => h / 100;
export const per = () => Math.max(1, Math.round(S().earn.worth / 100)); // stars to the halala

// ---- months, as they begin and end in Riyadh
export const monthOf = (t = now()) => new Date(t + 3 * HOUR).toISOString().slice(0, 7);
export const step = (m, k = 1) => { const [y, x] = m.split('-').map(Number); return new Date(Date.UTC(y, x - 1 + k, 1)).toISOString().slice(0, 7); };
export const begins = (m) => Date.parse(`${m}-01T00:00:00Z`) - 3 * HOUR, ends = (m) => begins(step(m));
const firstDay = (m) => dayOf(begins(m)), lastDay = (m) => dayOf(ends(m)) - 1;
const MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
export const monthName = (m) => MONTHS[Number(m.slice(5)) - 1];

// ---- which views count
/** Somebody has watched a clip for so many seconds. It counts for its maker once for each person, and only if this looks like a person of their own. */
export function watchedFor(c, s, secs, phone) {
  const E = S().earn, t = now(); if (!E.on || s.audience !== 'public' || s.state !== 'live' || s.user === c.me || secs < E.secs || !phone) return false;
  if (c.user.demo || c.user.created_at > t - E.fresh * DAY || one("SELECT 1 FROM earners WHERE user=? AND state='out'", s.user)) return false;
  const v = one('SELECT first_at, last_at, hidden FROM story_views WHERE story=? AND user=?', s.id, c.me); if (!v || v.hidden || v.first_at < t - 7 * DAY) return false; // seen long ago: it has had its chance
  if (t - v.last_at < (E.secs - 1.5) * 1000) return false; // by our own clock too: the view is told about a second after the clip has begun
  if (one('SELECT 1 FROM earn_views WHERE story=? AND (user=? OR phone=?)', s.id, c.me, phone) || one('SELECT 1 FROM phones WHERE id=? AND user=?', phone, s.user)) return false; // the same phone again, or the maker's own
  const today = dayStart(dayOf(t)); if (val('SELECT COUNT(*) FROM earn_views WHERE user=? AND at>=?', c.me, today) >= MOST || val('SELECT COUNT(*) FROM earn_views WHERE user=? AND at>=? AND owner=?', c.me, today, s.user) >= SAME) return false;
  run('INSERT INTO earn_views(story,user,owner,phone,at) VALUES(?,?,?,?,?)', s.id, c.me, s.user, phone, t); return true;
}
export const views = (id, from, to = now() + 1) => val("SELECT COUNT(*) FROM earn_views v JOIN users u ON u.id=v.user WHERE v.owner=? AND v.at>=? AND v.at<? AND u.state='active'", id, from, to);
/** The phone somebody watches with is one the maker signs in on: a second account of theirs. */
export const samePhone = (phone, owner) => !!phone && !!one('SELECT 1 FROM phones WHERE id=? AND user=?', phone, owner);
/** The team has taken a clip down: that month brings them nothing. */
export const strike = (id) => run("INSERT INTO strikes(user,at,kind) VALUES(?,?,'down')", id, now());
/** Whoever deletes a clip that has brought them stars may do so, but the owner should know of it before he pays. */
export function gone(s) { const n = val('SELECT COUNT(*) FROM earn_views WHERE story=?', s.id); if (n >= 20) run("INSERT INTO strikes(user,at,kind) VALUES(?,?,'gone')", s.user, now()); }

// ---- what came in
const spentBefore = (owner, day) => cents(val('SELECT COALESCE(SUM(d.spent),0) FROM ad_days d JOIN ads a ON a.id=d.ad WHERE a.owner=? AND d.day<?', owner, day)), paidBefore = (owner, t) => cents(val("SELECT COALESCE(SUM(amount),0) FROM payments WHERE user=? AND kind='topup' AND state='approved' AND handled_at<?", owner, t));
const usedBefore = (owner, m) => (S().earn.since ? val('SELECT COALESCE(SUM(n),0) FROM earn_ads WHERE owner=? AND month<?', owner, m) : Math.min(spentBefore(owner, firstDay(m)), paidBefore(owner, begins(m))));
/** What merchants spent on their ads in a month out of money they had paid in. A balance that was a present from the panel is no income. */
function paidAds(m) {
  const list = all('SELECT a.owner, SUM(d.spent) AS n FROM ad_days d JOIN ads a ON a.id=d.ad JOIN users u ON u.id=a.owner WHERE d.day>=? AND d.day<=? AND u.demo=0 GROUP BY a.owner', firstDay(m), lastDay(m)).map((r) => ({ owner: r.owner, spent: cents(r.n), n: Math.max(0, Math.min(cents(r.n), paidBefore(r.owner, ends(m)) - usedBefore(r.owner, m))) }));
  return { list, sum: list.reduce((a, r) => a + r.n, 0), gifts: list.reduce((a, r) => a + r.spent - r.n, 0) };
}
const plusOf = (m, via) => cents(val(`SELECT COALESCE(SUM(p.amount),0) FROM payments p JOIN users u ON u.id=p.user WHERE p.kind='plus' AND p.state='approved' AND p.via${via === 'apple' ? '=' : '<>'}'apple' AND u.demo=0 AND p.handled_at>=? AND p.handled_at<?`, begins(m), ends(m)));
/** A month's money: what came in, what others take of it, what the server costs, what is left, and the part of it that is put aside. */
export function purse(m) {
  const E = S().earn, a = paidAds(m), ads = a.sum, plus = plusOf(m, 'bank'), apple = plusOf(m, 'apple'), all_ = ads + plus + apple, fee = Math.ceil((apple * E.apple) / 100), vat = Math.ceil(all_ - all_ / (1 + E.vat / 100)), cost = cents(E.cost), net = Math.max(0, all_ - fee - vat - cost);
  return { ads, gifts: a.gifts, plus, apple, fee, vat, cost, net, share: E.share, base: Math.floor((net * E.share) / 100), merchants: a.list };
}

// ---- the pot, in stars
const GIVEN = "kind IN ('month','take')"; // the other two, 'out' and 'back', only turn what somebody has into money, and back
const given = () => val(`SELECT COALESCE(SUM(n),0) FROM stars WHERE ${GIVEN}`), aside = (m) => val("SELECT COALESCE(SUM(base),0) FROM earn_months WHERE month<? AND state='done'", m);
/** What the months before have put aside and not given out. */
export const over = (m) => Math.max(0, aside(m) * per() - given());
/** A month's pot, and what each of those it is open for gets of it. One person cannot get more than a part of it, nor more than so many stars for a view; what these limits leave goes into the next one. */
export function divide(m) {
  const E = S().earn, p = purse(m), a = begins(m), b = ends(m), old = over(m), total = old + p.base * per(), days = lastDay(m) - firstDay(m) + 1, most = Math.floor((total * E.cap) / 100), ten = Math.floor((total * E.ten) / 100), pool = total - ten;
  const places = new Map(); for (const h of all('SELECT user, place, COUNT(*) AS n FROM ten_held WHERE day>=? AND day<=? AND place BETWEEN 1 AND 10 GROUP BY user, place', firstDay(m), lastDay(m))) places.set(h.user, [...(places.get(h.user) || []), h]);
  const list = all("SELECT e.user, e.skip FROM earners e JOIN users u ON u.id=e.user WHERE e.state='in' AND e.since<? AND u.state='active' AND u.demo=0", b).map((e) => { const u = user(e.user), held = places.get(u.id) || [], bar = e.skip === m ? 'skip' : (ageFrom(u.birth) ?? 0) < 18 ? 'grown' : one("SELECT 1 FROM strikes WHERE user=? AND kind='down' AND at>=? AND at<?", u.id, a, b) ? 'clean' : ''; return { user: u.id, views: views(u.id, a, b), days: held.reduce((x, h) => x + h.n, 0), top: held.reduce((x, h) => x + h.n * PLACES[h.place - 1], 0), bar }; });
  const sum = list.reduce((x, r) => x + (r.bar ? 0 : r.views), 0); for (const r of list) { r.stars = 0; if (r.bar) continue; const v = sum ? Math.min(Number((BigInt(pool) * BigInt(r.views)) / BigInt(sum)), r.views * E.rate) : 0, t = Math.floor((ten * r.top) / (100 * days)); r.stars = Math.max(0, Math.min(most, v + t)); r.ten = Math.min(t, r.stars); }
  return { month: m, ...p, old, total, given: list.reduce((x, r) => x + r.stars, 0), list: list.sort((x, y) => y.stars - x.stars || y.views - x.views || x.user - y.user) };
}

// ---- the end of a month
/** It is opened for somebody for the first time: the books begin with this month. What merchants had spent before is not income any more, so it is written down as used up. */
export function begin(t = now()) {
  const m = monthOf(t); tx(() => { for (const r of all('SELECT DISTINCT a.owner FROM ad_days d JOIN ads a ON a.id=d.ad WHERE d.day<?', firstDay(m))) run("INSERT OR REPLACE INTO earn_ads(month,owner,n) VALUES('',?,?)", r.owner, Math.min(spentBefore(r.owner, firstDay(m)), paidBefore(r.owner, begins(m)))); save('earn', { ...S().earn, since: m }); });
}
const book = (d, state, base) => { run(`INSERT INTO earn_months(month,ads,plus,apple,fee,vat,cost,net,share,base,stars,people,state,closed_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(month) DO UPDATE SET ads=excluded.ads, plus=excluded.plus, apple=excluded.apple, fee=excluded.fee, vat=excluded.vat, cost=excluded.cost, net=excluded.net, share=excluded.share, base=excluded.base, stars=excluded.stars, people=excluded.people, state=excluded.state, closed_at=excluded.closed_at`,
  d.month, d.ads, d.plus, d.apple, d.fee, d.vat, d.cost, d.net, d.share, base, state === 'done' ? d.given : 0, d.list.filter((r) => r.stars).length, state, now()); if (state === 'done') for (const r of d.merchants) run('INSERT OR REPLACE INTO earn_ads(month,owner,n) VALUES(?,?,?)', d.month, r.owner, r.n); };
/** Months that are over. One that has something to give waits for the owner's word, and whatever comes after it waits too, because each builds on what the one before has left; one that has nothing is simply closed. → those that have begun to wait */
export function closeMonths(t = now()) {
  const E = S().earn, fresh = []; if (!E.since) return fresh; ten(t); // that one writes down who held which place
  for (let m = E.since; m < monthOf(t); m = step(m)) {
    const has = one('SELECT state FROM earn_months WHERE month=?', m)?.state; if (has === 'done') continue; if (has === 'wait') break;
    const d = divide(m), idle = !d.list.length || (!E.on && E.until && m > E.until); tx(() => book(d, !idle && d.given ? 'wait' : 'done', idle ? 0 : d.base)); if (!idle && d.given) { fresh.push(d); break; } // open for nobody, or all of it stopped: nothing is put aside
  } return fresh;
}
export const waiting = () => one("SELECT month FROM earn_months WHERE state='wait' ORDER BY month LIMIT 1")?.month;
/** The owner's word: the month is worked out once more as things stand now, and the stars come down. */
export function hand(m) {
  return tx(() => { const d = divide(m); if (d.given > d.total) throw new Error(`earn: more than the pot of ${m}`); for (const r of d.list) if (r.stars) run("INSERT INTO stars(user,month,kind,n,ten,at) VALUES(?,?,'month',?,?,?)", r.user, m, r.stars, r.ten, now()); book(d, 'done', d.base); return d; });
}
/** The stars somebody has now: what came down for them, less what they have turned into riyals. */
export const balance = (id) => val('SELECT COALESCE(SUM(n),0) FROM stars WHERE user=?', id);
/** Whom it is open for, and who still has something left from when it was. Only they see it. → how many stars, or nothing at all */
export function starsOf(id) { const s = one('SELECT state FROM earners WHERE user=?', id)?.state; if (s !== 'in' && s !== 'no') return undefined; const n = balance(id); return s === 'in' || n > 0 ? Math.max(0, n) : undefined; }
/** Whoever has cheated or leaves gives them back: they go into the next pot. */
export const takeAll = (id, why = '') => { const n = balance(id); if (n > 0) run("INSERT INTO stars(user,month,kind,n,note,at) VALUES(?,?,'take',?,?,?)", id, monthOf(), -n, why, now()); };
/** Every star there ever was has its money: asked by the tests, and before stars come down. */
export const covered = () => given() <= val("SELECT COALESCE(SUM(base),0) FROM earn_months WHERE state='done'") * per() && val("SELECT COALESCE(SUM(stars),0) FROM payouts WHERE state IN ('pending','paid')") <= given();

// ---- who shows up in the panel, and what the owner should look at there
/** Where somebody stands between two moments: [what they have, what it takes], and what is simply so or not. */
export function stand(u, a, b = now() + 1) {
  const E = S().earn; return { followers: [val("SELECT COUNT(*) FROM follows f JOIN users x ON x.id=f.user WHERE f.target=? AND x.state='active'", u.id), E.followers], views: [views(u.id, a, b), E.views],
    clips: [val("SELECT COUNT(*) FROM stories WHERE user=? AND audience='public' AND state='live' AND created_at>=? AND created_at<?", u.id, a, b), E.clips],
    grown: (ageFrom(u.birth) ?? 0) >= 18, open: !!u.open, clean: !one("SELECT 1 FROM strikes WHERE user=? AND kind='down' AND at>=? AND at<?", u.id, a, b) };
}
export const short = (h) => ['grown', 'open', 'clean', 'followers', 'clips', 'views'].filter((k) => (Array.isArray(h[k]) ? h[k][0] < h[k][1] : !h[k]));
export const lately = () => now() - 30 * DAY;
const AGAIN = 14 * DAY; // after a no
/** Whoever has everything it takes now waits to be looked at. They hear nothing of it. → how many are new */
export function reach() {
  const E = S().earn, t = now(), from = lately(); let n = 0; if (!E.on) return n;
  for (const r of all('SELECT owner FROM earn_views WHERE at>=? GROUP BY owner HAVING COUNT(*)>=?', from, Math.max(1, E.views))) {
    const e = one('SELECT state, said_at FROM earners WHERE user=?', r.owner), u = user(r.owner); if ((e && (e.state !== 'no' || e.said_at + AGAIN > t)) || !u || u.state !== 'active' || u.demo || u.admin_role || short(stand(u, from)).length) continue;
    run("INSERT INTO earners(user,state,asked_at) VALUES(?,'ask',?) ON CONFLICT(user) DO UPDATE SET state='ask', asked_at=excluded.asked_at, note=''", r.owner, t); n++;
  } return n;
}
export function doubts(id, a, b = now() + 1) {
  const out = [], by = all('SELECT v.user, COUNT(*) AS n, u.created_at AS born FROM earn_views v JOIN users u ON u.id=v.user WHERE v.owner=? AND v.at>=? AND v.at<? GROUP BY v.user ORDER BY n DESC', id, a, b), sum = by.reduce((x, r) => x + r.n, 0);
  if (sum) { const top = by.slice(0, 10).reduce((x, r) => x + r.n, 0) / sum, young = by.filter((r) => r.born > a - 14 * DAY).length / by.length; if (top > 0.5 && sum > 50) out.push({ k: 'few', part: Math.round(top * 100) }); /* most of it comes from ten people */ if (young > 0.5 && by.length > 5) out.push({ k: 'young', part: Math.round(young * 100) }); /* most of them signed up not long before */ }
  const twins = all("SELECT DISTINCT q.user FROM phones p JOIN phones q ON q.id=p.id AND q.user<>p.user JOIN earners e ON e.user=q.user AND e.state IN ('in','ask') WHERE p.user=?", id).map((r) => user(r.user)?.username).filter(Boolean); if (twins.length) out.push({ k: 'phone', who: twins.slice(0, 5) }); // others who earn sign in on the same phone
  if (one('SELECT 1 FROM phones p JOIN barred b ON b.id=p.id WHERE p.user=?', id)) out.push({ k: 'barred' }); // somebody who was shut out has used this phone
  for (const [k, q] of [['reports', 'SELECT COUNT(*) FROM reports WHERE about=? AND created_at>=?'], ['down', "SELECT COUNT(*) FROM strikes WHERE user=? AND at>=? AND kind='down'"], ['gone', "SELECT COUNT(*) FROM strikes WHERE user=? AND at>=? AND kind='gone'"]]) { const n = val(q, id, a); if (n) out.push({ k, n }); }
  return out;
}
/** A Saudi account number, by its own check digits. */
export function iban(v) {
  const s = latinDigits(String(v ?? '')).toUpperCase().replace(/[^A-Z0-9]/g, ''); if (!/^SA\d{4}[A-Z0-9]{18}$/.test(s)) return null;
  let r = 0; for (const x of s.slice(4) + s.slice(0, 4)) for (const d of /\d/.test(x) ? x : String(x.charCodeAt(0) - 55)) r = (r * 10 + Number(d)) % 97; return r === 1 ? s : null;
}
