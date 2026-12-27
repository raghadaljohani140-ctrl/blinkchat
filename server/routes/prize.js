// «بلينكات الشهر» in the app and in the owner's panel. How a card finds its clip is in lib/prize.js
import { all, one, run, tx, val } from '../db.js';
import { DAY, HOUR, ageFrom, bad, dayStart, denied, int, notFound, now, num, oneOf, strDay, text } from '../lib/util.js';
import { GET, POST } from '../lib/http.js';
import { card, friendIds, owner, user } from '../lib/people.js';
import { emit, emitAll } from '../lib/live.js';
import { note } from '../lib/notify.js';
import { mailOn, sendMail } from '../lib/mail.js';
import { info } from '../lib/media.js';
import { doubts, iban } from '../lib/earn.js';
import { CLAIM, KINDS, LONGEST, NAMES, back, budget, cardOf, closeRounds, isOn, open, round, seek, told, unframe, win } from '../lib/prize.js';
import { audit } from './admin.js';

const full = (n) => Number(n).toLocaleString('en-US'), riyals = (c) => c.amount / 100, WITHIN = 7 * DAY; // the ministry wants a prize handed over within seven days
const tell = (title, body, link = '/admin/prizes') => { const o = owner(); if (o) { note(o.id, 'system', { title, body, link }); emit(o.id, 'admin', { what: 'prizes' }); } };
/** After every clip that goes up, and every ten minutes: has a card found its clip, is the round over, does somebody forget what is theirs? */
export function prizeTime() {
  for (const c of seek()) tell(`البلينكة ${NAMES[c.kind]} وقعت على مقطع`, `مقطع ${user(c.user).name}. وافق عليه أو مررها إلى من بعده`); if (closeRounds()) { emitAll('config', {}); tell('انتهت جولة «بلينكات الشهر»', ''); }
  for (const c of all("SELECT * FROM prize_cards WHERE state='won' AND told<2 AND won_at<?1-(told+1)*2*86400000", now())) { run('UPDATE prize_cards SET told=told+1 WHERE id=?', c.id); note(c.user, 'system', { title: `جائزتك تنتظرك: ${full(riyals(c))} ريال`, body: 'أرسل بيانات التحويل قبل أن تنتقل إلى غيرك', link: '/prize' }); }
  for (const c of all("SELECT * FROM prize_cards WHERE state='claimed' AND told<9 AND won_at<?", now() - 5 * DAY)) { run('UPDATE prize_cards SET told=9 WHERE id=?', c.id); tell(`سلّم جائزة ${user(c.user).name}`, `${full(riyals(c))} ريال، ويجب أن تصله خلال 7 أيام من فوزه`); }
}

// ---- in the app
const mineView = (c) => ({ id: c.id, kind: c.kind, sum: riyals(c), state: c.state, story: c.story });
GET('/api/prizes', () => { const r = round() || one('SELECT * FROM prize_rounds ORDER BY id DESC LIMIT 1'); if (!r) notFound(); return { round: told(r) }; }); // what everybody may know, from the frame of a clip that has won
GET('/api/prize', (c) => { const x = cardOf(c.me); if (!x) notFound(); return { card: mineView(x), until: x.won_at + CLAIM * DAY, last: one("SELECT holder, iban FROM payouts WHERE user=? AND state<>'rejected' ORDER BY id DESC LIMIT 1", c.me) || undefined }; });
POST('/api/prize/:id', { limit: [20, 3600] }, (c) => { // where the money goes
  const x = one("SELECT * FROM prize_cards WHERE id=? AND user=? AND state='won'", int(c.params.id, 1, 1e12), c.me); if (!x) notFound('لم نجد هذه الجائزة'); if ((ageFrom(c.user.birth) ?? 0) < 18) denied('الجوائز لمن أعمارهم 18 عامًا فأكثر');
  const holder = text(c.body.holder, 80, { min: 5, name: 'اسم صاحب الحساب' }), no = iban(c.body.iban); if (!no) bad('رقم الآيبان غير صحيح. يبدأ بـ SA وبعده 22 رقمًا.'); run("UPDATE prize_cards SET state='claimed', holder=?, iban=?, claimed_at=? WHERE id=?", holder, no, now(), x.id); emit(c.me, 'me', {});
  const line = `${c.user.name} أرسل بيانات التحويل للبلينكة ${NAMES[x.kind]}، ${full(riyals(x))} ريال.`, o = owner(); tell(`حوّل جائزة ${c.user.name}: ${full(riyals(x))} ريال`, `البلينكة ${NAMES[x.kind]}`); if (o?.email && mailOn()) sendMail(o.email, `جائزة ${full(riyals(x))} ريال تنتظر التحويل`, { title: 'جائزة تنتظر التحويل', peek: line, before: [line, 'تجد بياناته في لوحة الإدارة، «بلينكات الشهر».'] }); return { card: mineView({ ...x, state: 'claimed' }) };
});

// ---- in the panel
const boss = (c) => { if (c.user.admin_role !== 'owner') denied('المالك فقط يتحكم في الجوائز'); }, who = (id) => (id && user(id) ? { ...card(user(id)), state: user(id).state } : undefined);
const clip = (id) => { const s = id && one('SELECT * FROM stories WHERE id=?', id); return s ? { id: s.id, media: info(s.media), at: s.created_at, secs: s.secs, views: s.views, caption: s.caption || undefined } : undefined; };
const row = (c) => ({ id: c.id, kind: c.kind, name: NAMES[c.kind], sum: riyals(c), state: c.state, ...(c.state === 'hidden' || c.state === 'none' ? {} : { user: who(c.user), clip: clip(c.story), doubts: ['found', 'claimed'].includes(c.state) && user(c.user) ? doubts(c.user, now() - 60 * DAY) : [], wonAt: c.won_at, due: ['won', 'claimed'].includes(c.state) ? c.won_at + WITHIN : undefined, late: c.state === 'won' && now() > c.won_at + CLAIM * DAY, holder: c.holder, iban: c.iban, paidAt: c.paid_at }) }); // nobody is told the hour of a card that is hidden, not even here
GET('/api/admin/prizes', { admin: 'finance' }, () => {
  prizeTime(); const r = round(), rows = (w, ...a) => all(`SELECT * FROM prize_cards WHERE ${w} ORDER BY CASE state WHEN 'found' THEN 0 WHEN 'claimed' THEN 1 WHEN 'won' THEN 2 ELSE 3 END, amount DESC, id`, ...a).map(row);
  return { round: r && { id: r.id, licence: r.licence, from: r.starts, to: r.ends, on: isOn(r), budget: budget(r) / 100, cards: rows('round=?', r.id) }, open: rows("round<>? AND state IN ('found','won','claimed')", r?.id || 0), longest: LONGEST,
    past: all("SELECT * FROM prize_rounds WHERE state<>'on' ORDER BY id DESC LIMIT 24").map((x) => ({ id: x.id, licence: x.licence, from: x.starts, to: x.ends, budget: budget(x) / 100, paid: val("SELECT COALESCE(SUM(amount),0) FROM prize_cards WHERE round=? AND state='paid'", x.id) / 100, won: all("SELECT * FROM prize_cards WHERE round=? AND state IN ('won','claimed','paid') ORDER BY amount DESC, id", x.id).map((k) => ({ kind: k.kind, sum: riyals(k), user: who(k.user), state: k.state })) })) };
});
POST('/api/admin/prizes', { admin: 'finance' }, (c) => { // a round begins. Without the licence for it there is none
  boss(c); if (round()) bad('توجد جولة جارية'); const licence = text(c.body.licence, 60, { min: 4, name: 'رقم الترخيص' }), a = strDay(c.body.from), b = strDay(c.body.to); if (a === null || b === null || b < a) bad('حدد تاريخ البداية والنهاية'); const from = dayStart(a), to = dayStart(b + 1), t = now();
  if (to <= t + HOUR) bad('تاريخ النهاية قد مضى'); if (b - a + 1 > LONGEST) bad(`أقصى مدة للجولة ${LONGEST} يومًا، لتُسلَّم الجوائز قبل الـ60 يومًا التي تحددها الوزارة`);
  const cards = Object.fromEntries(KINDS.map((k) => { const x = c.body.cards?.[k] || {}, n = Math.floor(num(x.n || 0, 0, 50)), sum = Math.round(num(x.sum || 0, 0, 1e6) * 100); if (n && sum < 100) bad(`اكتب مبلغ البلينكة ${NAMES[k]}`); return [k, { n, sum }]; })); if (!KINDS.some((k) => cards[k].n)) bad('اكتب عدد البطاقات');
  const id = open(licence, from, to, cards); audit(c, 'prize.open', id, `${KINDS.map((k) => `${NAMES[k]} ${cards[k].n}×${cards[k].sum / 100}`).join(' · ')} · ${licence}`); emitAll('config', {}); return { ok: true };
});
POST('/api/admin/prizes/stop', { admin: 'finance' }, (c) => { // what is still hidden is taken out; whoever has won keeps it
  boss(c); const r = round(); if (!r) notFound(); tx(() => { run("UPDATE prize_cards SET state='none', story=NULL, user=NULL WHERE round=? AND state IN ('hidden','found')", r.id); run("UPDATE prize_rounds SET state='off', ends=MIN(ends,?) WHERE id=?", now(), r.id); }); audit(c, 'prize.stop', r.id); emitAll('config', {}); return { ok: true };
});
POST('/api/admin/prizes/:id', { admin: 'finance' }, (c) => {
  boss(c); const x = one('SELECT * FROM prize_cards WHERE id=?', int(c.params.id, 1, 1e12)), what = oneOf(c.body.do, ['yes', 'next', 'take', 'paid']); if (!x) notFound(); const must = (...l) => { if (!l.includes(x.state)) notFound('تغيرت حالة هذه البطاقة. حدّث الصفحة.'); }, sum = full(riyals(x));
  if (what === 'yes') { // from one moment to the next it wears its frame, and its maker hears of it
    must('found'); if (!one("SELECT 1 FROM stories WHERE id=? AND audience='public' AND state='live'", x.story)) { back(x); prizeTime(); bad('حذف صاحب المقطع مقطعه. انتقلت البطاقة إلى من بعده.'); } win(x);
    note(x.user, 'system', { title: `مبارك! حصلت على البلينكة ${NAMES[x.kind]}`, body: `فزت بـ ${sum} ريال. افتح واستلمها`, link: '/prize' }); emit(x.user, 'me', {}); emit([x.user, ...friendIds(x.user)], 'story', { user: x.user });
  } else if (what === 'next') { must('found'); back(x); prizeTime(); } else if (what === 'take') { // it was stolen, or nobody said where the money goes: the card is free again while the round lasts
    must('won', 'claimed'); const why = text(c.body.why, 200, { min: 3, name: 'السبب' }); tx(() => { unframe(x); if (isOn(one('SELECT * FROM prize_rounds WHERE id=?', x.round)) && round()?.id === x.round) { back(x); run('UPDATE prize_cards SET at=? WHERE id=?', now(), x.id); } else run("UPDATE prize_cards SET state='none' WHERE id=?", x.id); }); note(x.user, 'system', { title: `سُحبت منك البلينكة ${NAMES[x.kind]}`, body: why }); emit(x.user, 'me', {}); prizeTime();
  } else { must('claimed'); run("UPDATE prize_cards SET state='paid', paid_at=? WHERE id=?", now(), x.id); note(x.user, 'system', { title: `حوّلنا إليك ${sum} ريال`, body: `جائزة البلينكة ${NAMES[x.kind]}، على الآيبان المنتهي بـ ${x.iban.slice(-4)}`, link: `/s/${x.story}` }); emit(x.user, 'me', {}); }
  audit(c, 'prize.' + what, x.user || x.id, `${NAMES[x.kind]} ${sum}${c.body.why ? ` · ${String(c.body.why).slice(0, 200)}` : ''}`); return { ok: true };
});
