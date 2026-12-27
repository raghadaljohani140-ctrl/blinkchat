// «نجوم بلينك» in the app, for whom the owner has opened it, and in his panel. How it is reckoned is in lib/earn.js
import { all, one, run, tx, val } from '../db.js';
import { ageFrom, bad, denied, int, notFound, now, oneOf, text } from '../lib/util.js';
import { GET, POST } from '../lib/http.js';
import { card, owner, user } from '../lib/people.js';
import { emit } from '../lib/live.js';
import { note } from '../lib/notify.js';
import { mailOn, sendMail } from '../lib/mail.js';
import { S } from '../lib/settings.js';
import { info } from '../lib/media.js';
import { say as put } from '../lib/lang.js';
import { balance, begin, begins, closeMonths, covered, divide, doubts, ends, hand, iban, lately, monthName, monthOf, per, reach, riyals, short, stand, starsOf, takeAll, views, waiting } from '../lib/earn.js';
import { audit, page, paged } from './admin.js';

const worth = (stars) => riyals(Math.floor(Math.max(0, stars) / per())), full = (n) => Number(n).toLocaleString('en-US'), folk = (n) => (n === 1 ? 'شخص واحد' : n === 2 ? 'شخصان' : `${n} ${n % 100 > 10 || n % 100 < 3 ? 'شخص' : 'أشخاص'}`), mine = (id) => one('SELECT * FROM earners WHERE user=?', id);
const outView = (p) => ({ id: p.id, stars: p.stars, amount: riyals(p.amount), state: p.state, reply: p.reply, at: p.created_at, doneAt: p.handled_at, iban: p.iban.slice(-4) }), tell = (title, body, link) => { const o = owner(); if (o) { note(o.id, 'system', { title, body, link }); emit(o.id, 'admin', { what: 'earn' }); } };
/** Once an hour, and whenever the panel looks: a month that is over waits for the owner's word, and who does well enough by now shows up. */
export function earnTime() {
  for (const d of closeMonths()) tell(`نجوم ${monthName(d.month)} جاهزة للتوزيع`, `${riyals(Math.floor(d.given / per()))} ريال لـ ${folk(d.list.filter((r) => r.stars).length)}`, '/admin/earn/' + d.month);
  const n = reach(); if (n) tell(n === 1 ? 'حساب يستحق «نجوم بلينك»' : n === 2 ? 'حسابان يستحقان «نجوم بلينك»' : `${n} ${n > 10 ? 'حسابًا تستحق' : 'حسابات تستحق'} «نجوم بلينك»`, 'اطّلع عليهم وقرر هل تفعّلها لهم أم لا', '/admin/earn/ask');
}

// ---- in the app
GET('/api/earn', (c) => {
  const n = starsOf(c.me), E = S().earn; if (n === undefined) notFound(); const on = mine(c.me).state === 'in';
  return { stars: n, worth: E.worth, least: (on ? E.min : 1) * E.worth, months: all("SELECT month, n, ten FROM stars WHERE user=? AND kind='month' ORDER BY month DESC LIMIT 24", c.me).map((r) => ({ month: r.month, name: put(monthName(r.month)), stars: r.n, ten: r.ten })), payouts: all('SELECT * FROM payouts WHERE user=? ORDER BY id DESC LIMIT 24', c.me).map(outView), last: one("SELECT holder, iban FROM payouts WHERE user=? AND state<>'rejected' ORDER BY id DESC LIMIT 1", c.me) || undefined };
});
POST('/api/earn/out', { limit: [20, 3600] }, (c) => { // so many stars into riyals, to a bank account of their own. Nobody takes that back: the money may have left the bank already, and would then be asked for twice
  const E = S().earn, e = mine(c.me); if (starsOf(c.me) === undefined) notFound(); if ((ageFrom(c.user.birth) ?? 0) < 18) denied('التحويل لمن أعمارهم 18 عامًا فأكثر');
  const least = (e.state === 'in' ? E.min : 1) * E.worth, asked = int(c.body.stars, 1, 1e12), n = asked - (asked % per()), holder = text(c.body.holder, 80, { min: 5, name: 'اسم صاحب الحساب' }), no = iban(c.body.iban); if (!no) bad('رقم الآيبان غير صحيح. يبدأ بـ SA وبعده 22 رقمًا.');
  if (n < least) bad(`أقل عدد للتحويل ${full(least)} نجمة`); if (one("SELECT 1 FROM payouts WHERE iban=? AND user<>? AND state<>'rejected'", no, c.me)) bad('هذا الآيبان مستخدم في حساب آخر');
  const p = tx(() => {
    if (one("SELECT 1 FROM payouts WHERE user=? AND state='pending'", c.me)) bad('لديك طلب تحويل لم ينتهِ'); if (n > balance(c.me)) bad('نجومك أقل من هذا العدد');
    const id = Number(run('INSERT INTO payouts(user,stars,amount,holder,iban,created_at) VALUES(?,?,?,?,?,?)', c.me, n, n / per(), holder, no, now()).lastInsertRowid); run("INSERT INTO stars(user,month,kind,n,note,at) VALUES(?,?,'out',?,?,?)", c.me, monthOf(), -n, String(id), now()); return one('SELECT * FROM payouts WHERE id=?', id);
  });
  const o = owner(), sum = riyals(p.amount), line = `يطلب ${c.user.name} تحويل ${full(n)} نجمة، وتساوي ${full(sum)} ريال.`; tell(`طلب تحويل ${full(sum)} ريال`, `${c.user.name}، ${full(n)} نجمة`, '/admin/earn/pay'); emit(c.me, 'me', {});
  if (o?.email && mailOn()) sendMail(o.email, `طلب تحويل ${full(sum)} ريال في بلينك شات`, { title: 'طلب تحويل نجوم', peek: line, before: [line, 'تجده في لوحة الإدارة، «نجوم بلينك»، «التحويل».'] }); return { payout: outView(p) };
});

// ---- in the panel. Whoever looks after the money sees it; only the owner opens it for somebody, lets stars come down and pays
const boss = (c) => { if (c.user.admin_role !== 'owner') denied('المالك فقط يتحكم في «نجوم بلينك»'); }, who = (id) => ({ ...card(user(id)), state: user(id)?.state }), MONTH = /^20\d\d-(0[1-9]|1[0-2])$/, monthIn = (c) => (MONTH.test(c.params.month) ? c.params.month : notFound());
const money = (d) => Object.fromEntries(['ads', 'gifts', 'plus', 'apple', 'fee', 'vat', 'cost', 'net', 'base'].filter((k) => k in d).map((k) => [k, riyals(d[k])])), sums = (d) => ({ month: d.month, name: monthName(d.month), ...money(d), share: d.share, old: worth(d.old), pot: worth(d.total), stars: d.given, riyals: worth(d.given), people: d.list.filter((r) => r.stars).length });
const rows = (d) => d.list.map((r) => ({ user: who(r.user), views: r.views, days: r.days, stars: r.stars, ten: r.ten || 0, riyals: worth(r.stars), bar: r.bar, doubts: doubts(r.user, begins(d.month), ends(d.month)) }));
GET('/api/admin/earn', { admin: 'finance' }, () => {
  earnTime(); const w = waiting(), d = divide(monthOf());
  return { rules: S().earn, now: { ...sums(d), ends: ends(d.month) - 1 }, wait: w && sums(divide(w)), counts: Object.fromEntries(all('SELECT state, COUNT(*) AS n FROM earners GROUP BY state').map((r) => [r.state, r.n])), pending: val("SELECT COUNT(*) FROM payouts WHERE state='pending'"),
    owed: worth(val('SELECT COALESCE(SUM(n),0) FROM stars')) + riyals(val("SELECT COALESCE(SUM(amount),0) FROM payouts WHERE state='pending'")), paid: riyals(val("SELECT COALESCE(SUM(amount),0) FROM payouts WHERE state='paid'")), covered: covered(), months: all("SELECT * FROM earn_months WHERE state='done' ORDER BY month DESC LIMIT 36").map((r) => ({ month: r.month, name: monthName(r.month), ...money(r), share: r.share, stars: r.stars, riyals: worth(r.stars), people: r.people })) };
});
GET('/api/admin/earn/:month', { admin: 'finance' }, (c) => { // the list of a month: as it would come down now, or as it did
  earnTime(); const m = monthIn(c), r = one('SELECT * FROM earn_months WHERE month=?', m); if (!r) notFound(); if (r.state === 'wait') { const d = divide(m); return { wait: true, now: sums(d), list: rows(d) }; }
  return { wait: false, now: { month: m, name: monthName(m), ...money(r), share: r.share, stars: r.stars, riyals: worth(r.stars), people: r.people }, list: all("SELECT * FROM stars WHERE month=? AND kind='month' ORDER BY n DESC LIMIT 500", m).map((x) => ({ user: who(x.user), stars: x.n, ten: x.ten, riyals: worth(x.n) })) };
});
POST('/api/admin/earn/:month', { admin: 'finance' }, (c) => { // his word: the stars come down
  boss(c); const m = monthIn(c); if (waiting() !== m) notFound('هذا الشهر موزّع من قبل'); const d = hand(m), l = d.list.filter((r) => r.stars);
  for (const r of l) { note(r.user, 'system', { title: `أُضيفت إليك ${full(r.stars)} نجمة`, body: `نجوم ${monthName(m)}`, link: '/earn' }); emit(r.user, 'me', {}); } audit(c, 'earn.give', m, `${l.length} · ${worth(d.given)}`); earnTime(); return { people: l.length, stars: d.given };
});
POST('/api/admin/earn/:month/:user', { admin: 'finance' }, (c) => { // somebody is left out of the month that waits, or put back into it. Their part goes to the others and into the next pot
  boss(c); const m = monthIn(c), id = int(c.params.user, 1, 1e12); if (waiting() !== m || mine(id)?.state !== 'in') notFound(); run('UPDATE earners SET skip=? WHERE user=?', c.body.out ? m : '', id); audit(c, c.body.out ? 'earn.skip' : 'earn.back', id, m); return { ok: true };
});
// ---- for whom it is open. Whoever does well shows up here; he looks at them and is free in what he does: somebody who has everything may wait, and somebody well known may have it long before
const best = (id) => all("SELECT s.*, COUNT(*) AS n FROM earn_views v JOIN stories s ON s.id=v.story WHERE v.owner=? AND v.at>=? GROUP BY v.story ORDER BY n DESC LIMIT 8", id, lately()).map((s) => ({ id: s.id, media: info(s.media), counted: s.n, views: s.views }));
const asks = () => all("SELECT * FROM earners WHERE state='ask' ORDER BY asked_at LIMIT 100").map((e) => { const u = user(e.user), have = stand(u, lately()); return { user: who(e.user), since: u.created_at, have, short: short(have), doubts: doubts(e.user, lately()), clips: best(e.user) }; });
GET('/api/admin/earners', { admin: 'finance' }, (c) => {
  const f = oneOf(c.query.f || 'in', ['ask', 'in', 'no', 'out']); if (f === 'ask') { earnTime(); return { list: asks() }; } const m = monthOf();
  return { list: all('SELECT * FROM earners WHERE state=? ORDER BY COALESCE(said_at,since) DESC LIMIT 300', f).map((e) => { const n = balance(e.user); return { user: who(e.user), at: e.said_at || e.since, note: e.note, stars: n, riyals: worth(n), views: views(e.user, begins(m)), doubts: f === 'in' ? doubts(e.user, lately()) : [] }; }) };
});
POST('/api/admin/earners', { admin: 'finance' }, (c) => { // by name: from this moment they see it
  boss(c); const u = one("SELECT * FROM users WHERE ukey=? AND state='active'", String(c.body.user ?? '').trim().toLowerCase().replace(/^@/, '')); if (!u || u.demo) notFound('لم نجد اسم المستخدم هذا'); if (mine(u.id)?.state === 'in') bad('مفعّلة له من قبل'); say(c, u.id, 'in'); return { user: who(u.id) };
});
function say(c, id, state, why = '') {
  const e = mine(id), t = now(); if (e?.state === state) return; if (state === 'in') { if (!S().earn.on) bad('«نجوم بلينك» متوقفة كلها. شغّلها من «القواعد» أولًا.'); if ((ageFrom(user(id)?.birth) ?? 0) < 18) bad('هذا الحساب أقل من 18 سنة'); if (!S().earn.since) begin(t); }
  run("INSERT INTO earners(user,state,since,said_at,note) VALUES(?1,?2,?3,?4,?5) ON CONFLICT(user) DO UPDATE SET state=?2, since=CASE WHEN ?2='in' THEN ?3 ELSE since END, said_at=?4, note=?5", id, state, state === 'in' ? t : null, t, why);
  if (state === 'out') { run('INSERT OR IGNORE INTO barred(id,at) SELECT id, ? FROM phones WHERE user=?', t, id); takeAll(id, why); } else if (state === 'in') run('DELETE FROM barred WHERE id IN (SELECT id FROM phones WHERE user=?)', id);
  if (state === 'in') note(id, 'system', { title: 'فُتحت لك «نجوم بلينك»', body: 'تصلك نجومك أول كل شهر على مشاهدات مقاطعك، وتحوّلها إلى ريالات', link: '/earn' }); else if (state === 'out') note(id, 'system', { title: 'أُغلقت عنك «نجوم بلينك»', body: why }); emit(id, 'me', {}); audit(c, 'earner.' + state, id, why);
}
POST('/api/admin/earners/:id', { admin: 'finance' }, (c) => { // no: not for now, or closed again; nothing is said about it, and whoever still has stars can turn them into money. out: they lose them
  boss(c); const id = int(c.params.id, 1, 1e12), state = oneOf(c.body.state, ['in', 'no', 'out']); if (!mine(id)) notFound(); say(c, id, state, state === 'in' ? '' : text(c.body.why, 200, state === 'out' ? { min: 3, name: 'السبب' } : {})); return { ok: true }; });
GET('/api/admin/payouts', { admin: 'finance' }, (c) => {
  const p = page(c), f = oneOf(c.query.f || '', ['', 'pending', 'paid', 'rejected', 'cancelled']);
  return paged(all(`SELECT * FROM payouts ${f ? `WHERE state='${f}'` : ''} ORDER BY (state='pending') DESC, id DESC LIMIT ? OFFSET ?`, p.size + 1, p.off).map((x) => ({ ...outView(x), user: who(x.user), holder: x.holder, iban: x.iban, doubts: x.state === 'pending' ? doubts(x.user, now() - 60 * 864e5) : [] })), p.size);
});
POST('/api/admin/payouts/:id', { admin: 'finance' }, (c) => { // he has sent it from his bank, or will not: then the stars are theirs again
  boss(c); const p = one("SELECT * FROM payouts WHERE id=? AND state='pending'", int(c.params.id, 1, 1e12)); if (!p) notFound('تمت معالجة الطلب'); const ok = !!c.body.ok, reply = text(c.body.reply, 200, ok ? {} : { min: 3, name: 'السبب' });
  tx(() => { run('UPDATE payouts SET state=?, reply=?, handled_by=?, handled_at=? WHERE id=?', ok ? 'paid' : 'rejected', reply, c.me, now(), p.id); if (!ok) { run("INSERT INTO stars(user,month,kind,n,note,at) VALUES(?,?,'back',?,?,?)", p.user, monthOf(), p.stars, String(p.id), now()); if (mine(p.user)?.state === 'out') takeAll(p.user); } });
  note(p.user, 'system', { title: ok ? `حوّلنا إليك ${full(riyals(p.amount))} ريال` : 'تعذّر تحويل نجومك', body: ok ? `على الآيبان المنتهي بـ ${p.iban.slice(-4)}` : reply, link: '/earn' }); emit(p.user, 'me', {}); audit(c, ok ? 'payout.paid' : 'payout.refused', p.user, `${riyals(p.amount)}${reply ? ` · ${reply}` : ''}`); return { ok: true };
});
