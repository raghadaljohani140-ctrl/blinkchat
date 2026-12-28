import { all, count, one, run, tx, val } from '../db.js';
import { DAY, ageFrom, bad, dayOf, denied, email, fail, fold, int, json, latinDigits, log, now, oneOf, phone, text } from '../lib/util.js';
import { DEL, GET, PATCH, POST, forget, limit } from '../lib/http.js';
import { S, save } from '../lib/settings.js';
import { byFace, checkPass, checkTotp, clearCookie, dropHere, endOthers, endSession, faceKey, forgetSaved, hashPass, makeCode, newTotp, saveHere, savedHere, startSession, useCode, usedSaved } from '../lib/auth.js';
import { card, counts, friendIds, isPlus, mergePrefs, owner, pair, prefs, shown, user } from '../lib/people.js';
import { dropUser, emit, online } from '../lib/live.js';
import { look, mustBeFree } from '../lib/names.js';
import { lang, say } from '../lib/lang.js';
import { mailOn, sendMail } from '../lib/mail.js';
import * as media from '../lib/media.js';
import { unread } from '../lib/notify.js';
import { publicKey } from '../lib/push.js';
import { forgetTaste } from '../lib/taste.js';
import { monthOf, starsOf, takeAll } from '../lib/earn.js';
import { back, cardOf, told } from '../lib/prize.js';
import { leaveAll } from '../lib/lamma.js';
import { recount as recountTalk } from '../lib/talk.js';
import { dropMedia } from '../lib/chat.js';
import { hello, host, hostUp } from '../lib/host.js';
import { most } from '../lib/looks.js';
import { VERSION, cfg } from '../config.js';
import { LIFE, ROW } from '../lib/pool.js';
import { face } from '../lib/faces.js';
import { on as guarded } from '../lib/guard.js';
import { speaks, hears } from '../lib/tongue.js';
import { knows, packed } from '../lib/pack.js';
import { called, greets } from '../lib/called.js';
import { aiOn } from '../lib/robot.js';


// my story as it lies in my circle at the top of the app
const tale = (id) => { const t = now(), s = one(`SELECT media,fx,overlay,created_at,expires_at FROM stories WHERE user=? AND state='live' AND (expires_at IS NULL OR expires_at>?) AND ${ROW(t)} ORDER BY id DESC LIMIT 1`, id, t); return s ? { media: media.info(s.media), fx: s.fx || undefined, overlay: s.overlay || undefined, exp: s.expires_at || s.created_at + LIFE } : undefined; };
const won = (id) => { const c = cardOf(id); return c ? { id: c.id, kind: c.kind, sum: c.amount / 100, state: c.state } : undefined; };
export function meView(u) {
  const m = one('SELECT state,verified,place,balance,doc_state,note FROM merchants WHERE user=?', u.id);
  return { id: u.id, username: u.username, name: u.name, phone: u.phone, email: u.email, emailOk: !!u.email_ok, phoneOk: !!u.phone_ok, birth: u.birth, gender: u.gender, city: u.city, bio: u.bio, status: u.status, statusAt: u.status_at,
    avatar: u.avatar, cover: u.cover, look: json(u.character, null), looks: json(u.looks, null), figure: u.figure || null, open: !!u.open, verified: !!u.verified, plus: isPlus(u), plusUntil: isPlus(u) ? u.plus_until : 0, score: u.score, prefs: prefs(u), interests: json(u.interests, []),
    account: u.account, merchant: m ? { state: m.state, verified: !!m.verified, place: m.place, balance: m.balance, doc: m.doc_state, note: m.note } : null,
    admin: u.admin_role || undefined, perms: u.admin_role ? json(u.admin_perms, []) : undefined, totp: !!u.totp_on, since: u.created_at, counts: counts(u.id), tale: tale(u.id), stars: starsOf(u.id), prize: won(u.id) };
}
export function publicConfig(u) {
  const s = S(), t = s.tongue, loud = t.on && (packed() || speaks());
  const by = loud && u ? called(u.name) : '', hi = by ? greets(by) : '';
  return { version: VERSION, site: cfg.siteUrl, flags: s.flags, blink: s.blink, maintenance: s.maintenance, names: s.names, minAge: s.signup.minAge, plus: s.plus, ads: s.ads, map: s.map, support: s.support, app: { ios: s.app.ios, links: !!s.apple.teamId }, pay: s.pay.iban ? s.pay : null, earn: s.earn.on || undefined, guard: guarded() || undefined, tongue: loud ? t.up : undefined, ear: (u && hears()) || undefined, hi: hi && (t.key || knows(hi, false) || knows(hi, true)) ? hi : undefined, tongueFree: (loud && speaks() && (t.free === 'all' || (t.free === 'plus' && u && isPlus(u)))) || undefined, clever: aiOn() || undefined, prizes: told(), looks: most(), mail: mailOn(), pushKey: publicKey,
    ready: !!owner(), ice: undefined };
}
const passRule = (p) => { if (typeof p !== 'string' || [...p].length < 8) bad('كلمة المرور 8 أحرف على الأقل'); if (p.length > 200) bad('كلمة المرور طويلة'); if (/^(\d)\1+$|^12345678|^password/i.test(p)) bad('كلمة المرور سهلة. اختر كلمة أصعب'); return p; };
const byLogin = (v) => {
  const s = latinDigits(v).trim(), e = email(s), p = !e && phone(s);
  return (e && one('SELECT * FROM users WHERE email=?', e)) || (p && one('SELECT * FROM users WHERE phone=?', p)) || one('SELECT * FROM users WHERE ukey=?', s.toLowerCase().replace(/^@/, ''));
};
const STOP = { banned: 'هذا الحساب محظور', suspended: 'هذا الحساب موقوف مؤقتًا' };

export function createUser(f) {
  const t = now();
  return Number(run('INSERT INTO users(username,ukey,name,search,phone,email,pass,birth,gender,city,created_at,seen_at,admin_role,demo,open,account,prefs,lang) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
    f.username, f.username, f.name, fold(`${f.name} ${f.username}`), f.phone || null, f.email || null, f.pass || null, f.birth || null, f.gender || null, f.city || '', f.at || t, t, f.admin || null, f.demo ? 1 : 0, f.open === false ? 0 : 1, f.account || 'personal', JSON.stringify(f.prefs || {}), lang()).lastInsertRowid);
}
export function birthRule(v) {
  const s = latinDigits(v), a = ageFrom(s);
  if (a === null || a > 110 || a < 0) bad('تاريخ الميلاد غير صحيح');
  if (a < S().signup.minAge) fail(403, 'too_young', `التطبيق لمن أعمارهم ${S().signup.minAge} سنة فأكثر`);
  return s;
}

GET('/api/config', { auth: false, always: true }, () => publicConfig());
GET('/api/me', { auth: false, always: true }, (c) => { if (c.user && c.user.lang !== lang()) run('UPDATE users SET lang=? WHERE id=?', lang(), c.me); return { user: c.user ? meView(c.user) : null, unread: c.user ? unread(c.me) : 0, config: publicConfig(c.user) }; }); // the language is asked for with every start: what is sent to them by itself is in it
GET('/api/names/check', { auth: false, limit: [90, 60] }, (c) => look(c.query.name || '', c.me));

POST('/api/auth/register', { auth: false, flag: 'signup', limit: [60, 3600] }, async (c) => {
  const b = c.body, name = text(b.name, 40, { min: 2, name: 'الاسم', open: true });
  // the address is what brings an account back when the password is forgotten, so there is none without it; a number is up to the person. contact: a page from before
  const old = String(b.contact ?? ''), mail = String(b.email ?? (old.includes('@') ? old : '')).trim(), tel = String(b.phone ?? (old.includes('@') ? '' : old)).trim(), e = email(mail), p = tel ? phone(tel) : null;
  if (!e) bad(mail ? 'البريد الإلكتروني غير صحيح' : 'اكتب بريدك الإلكتروني. عليه يصلك رمز إذا نسيت كلمة المرور.'); if (tel && !p) bad('رقم الجوال غير صحيح. اكتبه 05xxxxxxxx أو اتركه فارغًا.');
  const birth = birthRule(b.birth), gender = oneOf(b.gender, ['m', 'f', ''], '');
  if (b.terms !== true) bad('وافق على الشروط وسياسة الخصوصية أولًا');
  passRule(b.pass);
  if (one('SELECT 1 FROM users WHERE email=?', e)) fail(409, 'exists', 'هذا البريد الإلكتروني مسجل. سجّل دخولك.'); if (p && one('SELECT 1 FROM users WHERE phone=?', p)) fail(409, 'exists', 'هذا الرقم مسجل في حساب آخر. اتركه فارغًا، أو سجّل دخولك.');
  mustBeFree(b.username, 0);
  limit(`newuser|${c.ip}`, Number(process.env.SIGNUPS_PER_HOUR) || 12, 3600, 'أُنشئت حسابات كثيرة من الشبكة نفسها. حاول بعد ساعة.');
  const pass = await hashPass(b.pass);
  const uid = tx(() => {
    const username = mustBeFree(b.username, 0);
    if (one('SELECT 1 FROM users WHERE email=? OR phone=?', e, p || '-')) fail(409, 'exists', 'الحساب مسجل من قبل');
    // under 18: no public profile and no public posts until the person chooses otherwise at 18
    return createUser({ username, name, phone: p, email: e, pass, birth, gender, city: text(b.city, 40), open: ageFrom(birth) >= 18 });
  });
  count('signup', 1, dayOf());
  try { hello(uid); } catch (e) { log('ERROR hello', e?.stack || e); } // an account is made whether or not somebody greets it
  startSession(c, uid); face({ id: uid }, { name, username: user(uid).username });
  return { user: meView(user(uid)) };
});

async function sendCode(uid, kind, to) {
  const code = makeCode(uid, kind, to, 20), u = user(uid), reset = kind === 'reset', what = reset ? 'رمز استعادة حسابك' : 'رمز تأكيد بريدك الإلكتروني';
  return sendMail(to, say(`${what} في بلينك شات`), {
    lang: lang(), title: say(what), peek: say('صالح لمدة 20 دقيقة. لا تشارك الرمز مع أحد.'), code, life: say('صالح لمدة 20 دقيقة'),
    name: u.email_ok && u.email === to ? u.name : '', // only to an address that is proven: nobody gets a stranger's words from us through a name
    before: [say(reset ? 'وصلنا طلب لاستعادة حسابك في بلينك شات. استخدم هذا الرمز لإكمال الطلب:' : 'استخدم هذا الرمز لتأكيد أن هذا البريد لك:')],
    after: [say(reset ? 'اكتب الرمز في صفحة استعادة الحساب، ثم اختر كلمة مرور جديدة.' : 'في التطبيق افتح الإعدادات، ثم «حسابي»، واضغط «تأكيد» بجانب البريد الإلكتروني، واكتب الرمز.')],
    note: [say('لم تطلب هذا الرمز؟'), say(`تجاهل هذه الرسالة، ${reset ? 'ولن يتغير شيء في حسابك' : 'فربما كتب أحدهم بريدك بالخطأ'}. لا تشارك الرمز مع أحد، ففريق بلينك شات لن يطلبه منك أبدًا.`)],
  });
}

POST('/api/auth/login', { auth: false, always: true, limit: [40, 600] }, async (c) => {
  const who = String(c.body.login ?? '').trim().toLowerCase().slice(0, 120), u = byLogin(who);
  limit(`login|${u?.id || who}`, 10, 900, 'محاولات دخول كثيرة. حاول بعد ربع ساعة.');
  const ok = await checkPass(c.body.pass, u?.pass);
  if (!ok || !u || u.state === 'deleted') fail(401, 'wrong', 'بيانات الدخول غير صحيحة');
  return letIn(c, u);
});
function letIn(c, u, face) { // whoever has shown that the account is theirs
  if (u.state === 'suspended' && u.state_until && u.state_until < now()) run("UPDATE users SET state='active' WHERE id=?", u.id);
  else if (u.state !== 'active') fail(403, u.state, STOP[u.state] + (u.state_note ? `: ${u.state_note}` : ''), { until: u.state_until || undefined });
  if (u.totp_on && !face) { // a phone that is theirs, and their face: that is two steps already
    if (!c.body.code) fail(401, 'need_code', 'اكتب رمز تطبيق المصادقة');
    if (!checkTotp(u.id, u.totp, latinDigits(c.body.code))) fail(401, 'wrong_code', 'رمز المصادقة غير صحيح');
  }
  forget(`login|${u.id}`);
  startSession(c, u.id);
  count('login', 1, dayOf());
  return { user: meView(u) };
}
// save: the account stays on this phone and comes back with one touch (lib/auth.js). Not said, as by a page from before: what is kept stays as it is
POST('/api/auth/logout', { always: true }, (c) => {
  endSession(c.session.id); clearCookie(c.res); const l = c.body.save === true ? saveHere(c, c.me, c.body.face === true) : c.body.save === false ? dropHere(c, c.me) : savedHere(c).map((x) => x.user); return { ok: true, saved: l.map((id) => { const v = savedView(id); return v && id === c.me && c.body.face === true ? { ...v, face: true } : v; }).filter(Boolean) };
});
const savedView = (id) => { const u = user(id); return u && u.state !== 'deleted' ? card(u) : null; };
GET('/api/auth/saved', { auth: false, always: true, limit: [120, 60] }, (c) => ({ list: savedHere(c).map((x) => { const v = savedView(x.user); return v && x.face ? { ...v, face: true } : v; }).filter(Boolean) }));
POST('/api/auth/saved', { auth: false, always: true, limit: [40, 600] }, (c) => {
  const id = int(c.body.user, 1, 1e12), x = savedHere(c).find((k) => k.user === id), u = x && user(id); if (!u || u.state === 'deleted') fail(401, 'gone', 'اكتب كلمة المرور مرة أخرى'); if (x.face) fail(401, 'gone', 'اكتب كلمة المرور مرة أخرى');
  limit(`login|${u.id}`, 10, 900, 'محاولات دخول كثيرة. حاول بعد ربع ساعة.'); const r = letIn(c, u); usedSaved(x.id); return r;
});
POST('/api/auth/face', { auth: false, always: true, limit: [40, 600] }, (c) => {
  const id = byFace(String(c.body.key ?? '')), u = id && user(id); if (!u || u.state === 'deleted') fail(401, 'gone', 'اكتب كلمة المرور مرة أخرى'); return letIn(c, u, true);
});
DEL('/api/auth/saved/:id', { auth: false, always: true, limit: [60, 600] }, (c) => ({ list: dropHere(c, int(c.params.id, 1, 1e12)).map(savedView).filter(Boolean) }));

POST('/api/auth/forgot', { auth: false, limit: [8, 3600] }, async (c) => {
  const u = byLogin(String(c.body.login ?? ''));
  if (!mailOn()) return { by: 'support' };
  if (u && !u.email && u.state === 'active') return { by: 'support' }; // an account from before, with a number only
  if (u?.email && u.state === 'active') await sendCode(u.id, 'reset', u.email);
  return { by: 'email' };
});
POST('/api/auth/reset', { auth: false, limit: [12, 3600] }, async (c) => {
  const u = byLogin(String(c.body.login ?? '')); passRule(c.body.pass);
  if (!u || !useCode(u.id, 'reset', latinDigits(c.body.code).trim())) fail(400, 'wrong_code', 'الرمز غير صحيح أو انتهى');
  run('UPDATE users SET pass=? WHERE id=?', await hashPass(c.body.pass), u.id); forgetSaved(u.id);
  endOthers(u.id); forget(`login|${u.id}`);
  startSession(c, u.id);
  return { user: meView(user(u.id)) };
});
POST('/api/me/email/send', { limit: [5, 3600] }, async (c) => {
  if (!c.user.email) bad('أضف بريدك الإلكتروني أولًا');
  const r = await sendCode(c.me, 'email', c.user.email); if (!r.ok) fail(503, 'mail', r.message);
  return { ok: true };
});
POST('/api/me/email/confirm', (c) => {
  const r = useCode(c.me, 'email', latinDigits(c.body.code).trim());
  if (!r || r.target !== c.user.email) fail(400, 'wrong_code', 'الرمز غير صحيح أو انتهى');
  run('UPDATE users SET email_ok=1 WHERE id=?', c.me); return { user: meView(user(c.me)) };
});

// ---- first start: the owner proves access to the server with the code the installer shows
export function setupCode() { return owner() ? null : makeCode(null, 'setup', null, 24 * 60); }
GET('/api/setup', { auth: false, always: true }, () => ({ needed: !owner() }));
POST('/api/setup', { auth: false, always: true, limit: [15, 900] }, async (c) => {
  if (owner()) fail(409, 'done', 'تم إعداد التطبيق من قبل');
  const b = c.body, name = text(b.name, 40, { min: 2, name: 'الاسم', open: true }), id = String(b.contact ?? ''), e = email(id), p = e ? null : phone(id);
  if (!e && !p) bad('اكتب رقم الجوال (05xxxxxxxx) أو البريد الإلكتروني');
  const username = String(b.username ?? '').trim().toLowerCase();
  const r = look(username, 0);
  // the owner may take any well-formed free name, including one letter and reserved words
  if (['bad', 'taken'].includes(r.state)) bad(r.message);
  passRule(b.pass); if ([...b.pass].length < 10) bad('كلمة مرور المالك 10 أحرف على الأقل');
  if (!useCode(null, 'setup', latinDigits(b.code).trim())) fail(400, 'wrong_code', 'رمز الإعداد غير صحيح أو انتهى');
  const uid = createUser({ username: r.name, name, phone: p, email: e, pass: await hashPass(b.pass), birth: null, gender: '', admin: 'owner' });
  run('UPDATE users SET verified=1 WHERE id=?', uid); hostUp(); hello(uid);
  startSession(c, uid, { admin: true });
  if (b.demo) { const { loadDemo } = await import('../demo.js'); await loadDemo(uid); }
  return { user: meView(user(uid)) };
});

// ---- my account
PATCH('/api/me', async (c) => {
  const b = c.body, u = c.user, set = {};
  if ('name' in b) set.name = text(b.name, 40, { min: 2, name: 'الاسم', open: true });
  if ('bio' in b) set.bio = text(b.bio, 200, { name: 'النبذة', lines: true, open: true });
  if ('city' in b) set.city = text(b.city, 40, { name: 'المدينة' });
  if ('gender' in b) set.gender = oneOf(b.gender, ['m', 'f', ''], '');
  if ('birth' in b) set.birth = birthRule(b.birth);
  if ('open' in b) { if (b.open && (ageFrom(set.birth || u.birth) ?? 18) < 18) fail(403, 'too_young', 'الملف العام لمن أعمارهم 18 عامًا فأكثر'); set.open = b.open ? 1 : 0; }
  if ('status' in b) { set.status = text(b.status, 80, { name: 'الحالة', open: true }); set.status_at = now(); }
  if ('interests' in b) set.interests = JSON.stringify([...new Set((Array.isArray(b.interests) ? b.interests : []).map(String))].filter((x) => INTERESTS.includes(x)));
  if ('look' in b) set.character = b.look ? JSON.stringify(lookRule(b.look)) : null;
  if ('looks' in b) set.looks = b.looks ? JSON.stringify(looksRule(b.looks)) : null;
  if ('email' in b) {
    const e = b.email ? email(b.email) : null; if (b.email && !e) bad('البريد الإلكتروني غير صحيح');
    if (!e && u.email) bad('يبقى البريد الإلكتروني في حسابك: به تستعيده إذا نسيت كلمة المرور. يمكنك تغييره.');
    if (e && one('SELECT 1 FROM users WHERE email=? AND id<>?', e, c.me)) bad('هذا البريد الإلكتروني مستخدم في حساب آخر');
    if (e !== u.email) { // whoever has the address can take the account back, so it is not exchanged by somebody who only picked up the phone
      if (u.email) { limit(`mail|${c.me}`, 10, 3600); if (!b.pass) fail(403, 'need_pass', 'اكتب كلمة المرور لتغيير بريدك الإلكتروني'); if (!(await checkPass(b.pass, u.pass))) fail(403, 'wrong', 'كلمة المرور غير صحيحة'); }
      set.email = e; set.email_ok = 0;
    }
  }
  if ('phone' in b) {
    const p = b.phone ? phone(b.phone) : null; if (b.phone && !p) bad('رقم الجوال غير صحيح');
    if (!p && !(set.email ?? u.email)) bad('أضف بريدك الإلكتروني أولًا، وبعدها يمكنك إزالة الرقم');
    if (p && one('SELECT 1 FROM users WHERE phone=? AND id<>?', p, c.me)) bad('هذا الرقم مستخدم في حساب آخر');
    if (p !== u.phone) { set.phone = p; set.phone_ok = 0; }
  }
  for (const k of ['avatar', 'cover', 'figure']) if (k in b) {
    if (b[k]) { const m = media.take(c, b[k], ['image']); media.relink(m.id, k, c.me); set[k] = m.id; } else { media.unlink(k, c.me); set[k] = null; }
  }
  if (set.name) set.search = fold(`${set.name} ${u.username}`);
  const keys = Object.keys(set);
  if (keys.length) run(`UPDATE users SET ${keys.map((k) => k + '=?').join(', ')} WHERE id=?`, ...keys.map((k) => set[k]), c.me); face(u, set);
  if (set.open && !u.open) run("INSERT OR IGNORE INTO follows(user,target,created_at) SELECT asked_by,?1,created_at FROM friends WHERE (a=?1 OR b=?1) AND state='pending' AND asked_by<>?1", c.me); // whoever added me while my page was closed follows me now that it is open, as they would today (social.js)
  return { user: meView(user(c.me)) };
});
export const INTERESTS = ['coffee', 'food', 'travel', 'cars', 'sports', 'fitness', 'tech', 'games', 'fashion', 'beauty', 'photo', 'camping', 'books', 'music', 'business', 'family'];
const LOOK = { skin: 6, head: 7, hair: 7, tint: 6, beard: 5, glasses: 4, wear: 6, color: 11, back: 11, mouth: 4 };
// the person out of drawn pieces (web/src/app/looks.jsx): which pieces, in which colours, drawn out how much. The owner of the account gets it back whole; others, where they see the figure on its page, what it is put together of (social.js)
export function looksRule(v) { if (!['m', 'f'].includes(v?.sex)) bad('اختر رجل أو امرأة'); const o = { sex: v.sex, shape: {} }; for (const k of ['hair', 'beard', 'tash', 'brow', 'hat', 'glass']) o[k] = Math.min(99, Math.max(0, Math.trunc(Number(v[k]) || 0))); for (const k of ['tint', 'btint', 'wtint', 'skin', 'iris', 'cloth', 'ground']) if (/^#[0-9a-f]{6}$/i.test(v[k])) o[k] = v[k].toLowerCase(); for (const k of ['nw', 'nl', 'nt', 'es', 'eg', 'mw', 'fw', 'bt', 'bw']) { const x = Number(v.shape?.[k]); if (x) o.shape[k] = +Math.min(1, Math.max(-1, x)).toFixed(2); }
  for (const k of ['full', 'top', 'low', 'over', 'shoe', 'place']) { const x = Math.min(99, Math.max(0, Math.trunc(Number(v[k]) || 0))); if (x) o[k] = x; } for (const k of ['fullc', 'topc', 'lowc', 'overc', 'shoec']) if (/^#[0-9a-f]{6}$/i.test(v[k])) o[k] = v[k].toLowerCase(); if (/^[\w-]{6,64}$/.test(v.pic)) o.pic = v.pic; /* clothes, where they stand, and which picture of the account was made of this figure */ return o; }
export function lookRule(v) { const o = {}; for (const [k, n] of Object.entries(LOOK)) o[k] = Math.min(n - 1, Math.max(0, Math.trunc(Number(v?.[k]) || 0))); return o; }

// The iPhone app knows the Team ID it was signed with, and our links open in it only once Apple finds that here (index.js, links). It is taken from the owner's own phone, and only while there is none
POST('/api/me/team', { limit: [6, 3600] }, (c) => { const t = String(c.body.team || ''); if (c.user.admin_role !== 'owner') denied(); if (!/^[A-Z0-9]{10}$/.test(t)) bad('Team ID غير صحيح'); if (!S().apple.teamId) save('apple', { ...S().apple, teamId: t }); return { links: true }; });
PATCH('/api/me/prefs', (c) => {
  const { prefs: p, own, needPlus } = mergePrefs(c.user, c.body), dot = shown(c.user);
  run('UPDATE users SET prefs=? WHERE id=?', JSON.stringify(own), c.me); const u = user(c.me); if (shown(u) !== dot && online(c.me)) emit(friendIds(c.me), 'here', { user: c.me, on: !dot }); // the green dot goes, or comes, at once
  if (p.privacy.location === 'ghost') run('DELETE FROM locations WHERE user=?', c.me); if (c.body.privacy?.location || c.body.privacy?.people) emit(friendIds(c.me), 'moved', { user: c.me }); // whoever may see where I am now, or no longer, has it on the map at once
  if (needPlus.length) fail(402, 'plus', 'هذا الاختيار ضمن BLINKCHAT PLUS');
  return { user: meView(u) };
});
PATCH('/api/me/username', { limit: [6, 3600] }, (c) => {
  const last = val("SELECT MAX(created_at) FROM audit WHERE admin=? AND action='me.username'", c.me);
  if (last && last > now() - 14 * DAY && c.user.admin_role !== 'owner') bad('يمكنك تغيير اسم المستخدم مرة كل 14 يومًا');
  const r = look(c.body.username, c.me);
  if (r.state === 'mine') return { user: meView(c.user) };
  if (!r.ok && !(c.user.admin_role === 'owner' && ['admin', 'reserved', 'approval'].includes(r.state))) bad(r.message, 'name_' + r.state);
  tx(() => {
    run('UPDATE users SET username=?, ukey=?, search=? WHERE id=?', r.name, r.name, fold(`${c.user.name} ${r.name}`), c.me);
    run('DELETE FROM names WHERE ukey=?', r.name);
    run("INSERT INTO audit(admin,action,target,details,ip,created_at) VALUES(?,'me.username',?,?,?,?)", c.me, r.name, c.user.username, c.ip, now()); setImmediate(() => face(c.user, { username: r.name }));
  });
  return { user: meView(user(c.me)) };
});
GET('/api/me/names', (c) => ({ list: all('SELECT id,wanted,note,state,reply,created_at at FROM name_requests WHERE user=? ORDER BY id DESC LIMIT 20', c.me) }));
POST('/api/me/names', { limit: [6, 86400] }, (c) => {
  const r = look(c.body.name, c.me);
  if (r.state === 'free') bad('اسم المستخدم متاح، غيّره مباشرة دون طلب');
  if (!['approval', 'reserved'].includes(r.state)) bad(r.message, 'name_' + r.state);
  if (one("SELECT 1 FROM name_requests WHERE user=? AND state='pending'", c.me)) bad('لديك طلب اسم مستخدم قيد المراجعة');
  run('INSERT INTO name_requests(user,wanted,note,created_at) VALUES(?,?,?,?)', c.me, r.name, text(c.body.note, 200), now());
  return { ok: true };
});

POST('/api/me/password', { limit: [10, 3600] }, async (c) => {
  if (!(await checkPass(c.body.old, c.user.pass))) fail(403, 'wrong', 'كلمة المرور الحالية غير صحيحة');
  passRule(c.body.pass); if (c.user.admin_role && [...c.body.pass].length < 10) bad('كلمة مرور الإدارة 10 أحرف على الأقل');
  run('UPDATE users SET pass=? WHERE id=?', await hashPass(c.body.pass), c.me); forgetSaved(c.me, c.body.face); endOthers(c.me, c.session.id); // face: the phone in hand goes on knowing them
  return { ok: true };
});
// signing in by the face: this phone's word is made only by somebody who also knows the password
GET('/api/me/face', (c) => ({ list: all('SELECT id FROM facekeys WHERE user=?', c.me).map((x) => x.id.slice(0, 16)) }));
POST('/api/me/face', { limit: [10, 3600] }, async (c) => {
  if (!(await checkPass(c.body.pass, c.user.pass))) fail(403, 'wrong', 'كلمة المرور غير صحيحة');
  if (!/^[A-Za-z0-9_-]{43}$/.test(String(c.body.key ?? ''))) bad('تعذّر التفعيل. حاول مرة أخرى.'); return { id: faceKey(c, c.me, c.body.key) };
});
DEL('/api/me/face/:id', (c) => { for (const x of all('SELECT id FROM facekeys WHERE user=?', c.me)) if (x.id.slice(0, 16) === c.params.id) run('DELETE FROM facekeys WHERE id=?', x.id); return { ok: true }; });
POST('/api/me/totp', { limit: [20, 3600] }, async (c) => {
  if (!(await checkPass(c.body.pass, c.user.pass))) fail(403, 'wrong', 'كلمة المرور غير صحيحة');
  const secret = newTotp(); run('UPDATE users SET totp=?, totp_on=0 WHERE id=?', secret, c.me);
  return { secret, url: `otpauth://totp/BLINKCHAT:${encodeURIComponent(c.user.username)}?secret=${secret}&issuer=BLINKCHAT` };
});
POST('/api/me/totp/on', { limit: [20, 3600] }, (c) => {
  if (!c.user.totp || !checkTotp(c.me, c.user.totp, latinDigits(c.body.code))) fail(400, 'wrong_code', 'الرمز غير صحيح. تأكد من وقت جهازك.');
  run('UPDATE users SET totp_on=1 WHERE id=?', c.me); return { user: meView(user(c.me)) };
});
POST('/api/me/totp/off', { limit: [20, 3600] }, async (c) => {
  if (!(await checkPass(c.body.pass, c.user.pass))) fail(403, 'wrong', 'كلمة المرور غير صحيحة');
  run('UPDATE users SET totp=NULL, totp_on=0 WHERE id=?', c.me); return { user: meView(user(c.me)) };
});
GET('/api/me/sessions', (c) => ({ list: all('SELECT id,created_at,used_at,ip,agent FROM sessions WHERE user=? ORDER BY used_at DESC', c.me).map((s) => ({ id: s.id.slice(0, 16), at: s.used_at, since: s.created_at, ip: s.ip, agent: s.agent, here: s.id === c.session.id })), saved: all('SELECT id,used_at,ip,agent FROM saved WHERE user=? ORDER BY used_at DESC', c.me).map((s) => ({ id: 's' + s.id.slice(0, 16), at: s.used_at, ip: s.ip, agent: s.agent })) })); // saved: phones that are signed out and may come back without the password
DEL('/api/me/sessions/:id', (c) => {
  if (c.params.id === 'others') { endOthers(c.me, c.session.id); forgetSaved(c.me, c.body?.face); }
  else for (const s of all('SELECT id FROM sessions WHERE user=?', c.me)) if (s.id.slice(0, 16) === c.params.id && s.id !== c.session.id) endSession(s.id);
  for (const s of all('SELECT id FROM saved WHERE user=?', c.me)) if ('s' + s.id.slice(0, 16) === c.params.id) run('DELETE FROM saved WHERE id=?', s.id);
  return { ok: true };
});

// ---- take my data, or leave
DEL('/api/me/taste', (c) => { forgetTaste(c.me); return { ok: true }; });
GET('/api/me/export', { limit: [4, 3600] }, (c) => {
  const id = c.me, u = c.user;
  const data = {
    account: { username: u.username, name: u.name, phone: u.phone, email: u.email, birth: u.birth, gender: u.gender, city: u.city, bio: u.bio, status: u.status, since: new Date(u.created_at).toISOString(), points: u.score, settings: prefs(u), interests: json(u.interests, []), figure: json(u.looks, null) },
    friends: all("SELECT x.username,x.name,f.state FROM friends f JOIN users x ON x.id=CASE WHEN f.a=?1 THEN f.b ELSE f.a END WHERE f.a=?1 OR f.b=?1", id),
    following: all('SELECT x.username FROM follows f JOIN users x ON x.id=f.target WHERE f.user=?', id).map((r) => r.username),
    messages: all("SELECT conv,kind,body,created_at FROM messages WHERE sender=? AND deleted=0 ORDER BY id DESC LIMIT 20000", id).map((m) => ({ ...m, created_at: new Date(m.created_at).toISOString() })),
    stories: all('SELECT id,kind,caption,audience,created_at,views,likes,comments FROM stories WHERE user=?', id),
    comments: all('SELECT story,body,created_at FROM story_comments WHERE user=?', id),
    reviews: all('SELECT p.name place,r.stars,r.body,r.created_at FROM reviews r JOIN places p ON p.id=r.place WHERE r.user=?', id),
    visits: all('SELECT p.name place,c.created_at FROM checkins c JOIN places p ON p.id=c.place WHERE c.user=?', id),
    payments: all('SELECT kind,plan,amount,code,state,created_at FROM payments WHERE user=?', id),
    prizes: all('SELECT kind, amount/100.0 AS amount, state, holder, iban, won_at, paid_at FROM prize_cards WHERE user=?', id), stars: { list: all('SELECT month, kind, n, note, at FROM stars WHERE user=? ORDER BY id', id), payouts: all('SELECT stars, amount/100.0 AS amount, holder, iban, state, created_at FROM payouts WHERE user=?', id) },
    gatherings: all("SELECT l.name, l.created_at, l.opened, (SELECT COUNT(*) FROM lamma_shots s WHERE s.lamma=l.id AND s.user=p.user) AS shots FROM lamma_people p JOIN lammas l ON l.id=p.lamma WHERE p.user=? AND p.state='in'", id),
    location: one('SELECT lat,lng,at FROM locations WHERE user=?', id) || null,
    sounds: all('SELECT title,secs,open,uses,created_at FROM sounds WHERE owner=?', id),
    explore: all('SELECT what,score,at FROM tastes WHERE user=?', id).map((r) => ({ what: r.what.startsWith('u:') ? '@' + (user(+r.what.slice(2))?.username || '') : r.what, score: Math.round(r.score * 10) / 10 })), // what explore learnt from what was watched
    devices: all('SELECT created_at,used_at,ip,agent FROM sessions WHERE user=?', id), face_logins: all('SELECT created_at,used_at,ip,agent FROM facekeys WHERE user=?', id), saved_logins: all('SELECT created_at,used_at,ip,agent FROM saved WHERE user=?', id), phones: all('SELECT first_at,last_at FROM phones WHERE user=?', id),
  };
  const b = Buffer.from(JSON.stringify(data, null, 2));
  c.res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Content-Length': b.length, 'Content-Disposition': `attachment; filename="blinkchat-${u.username}.json"`, 'Cache-Control': 'no-store' });
  c.res.end(b);
});
export function eraseUser(id) {
  tx(() => {
    const files = all('SELECT id FROM media WHERE owner=?', id).map((r) => r.id), rated = all('SELECT place FROM reviews WHERE user=?', id), said = all('SELECT DISTINCT story FROM story_comments WHERE user=?', id), liked = all('SELECT DISTINCT comment FROM comment_likes WHERE user=?', id);
    for (const t of ['push_subs', 'codes', 'name_requests', 'follows', 'memories', 'checkins', 'reviews', 'place_follows', 'place_saves', 'locations', 'notes', 'tickets', 'ad_saves', 'ad_likes', 'ad_alerts', 'stories', 'story_comments', 'members', 'blocks', 'story_views', 'story_likes', 'snap_views', 'saved_msgs', 'ad_seen', 'sound_saves', 'sound_days', 'comment_likes', 'talk_seen', 'ten_views', 'ten_held']) run(`DELETE FROM ${t} WHERE user=?`, id);
    leaveAll(id);
    for (const p of all("SELECT stars FROM payouts WHERE user=? AND state='pending'", id)) run("INSERT INTO stars(user,month,kind,n,at) VALUES(?,?,'back',?,?)", id, monthOf(), p.stars, now()); // what they had not turned into money yet goes back into the pot; the rest stays in his books, without a name
    takeAll(id);
    for (const x of all("SELECT * FROM prize_cards WHERE user=? AND state='found'", id)) back(x); run("UPDATE prize_cards SET state='none' WHERE user=? AND state IN ('won','claimed')", id); run("UPDATE prize_cards SET holder='', iban=substr(iban,-4) WHERE user=?", id); run('DELETE FROM prize_entries WHERE user=?', id);
    run('DELETE FROM earn_views WHERE user=? OR owner=?', id, id); run('DELETE FROM phones WHERE user=?', id); run('DELETE FROM earners WHERE user=?', id); run('DELETE FROM strikes WHERE user=?', id); run("UPDATE stars SET note='' WHERE user=?", id); run("UPDATE payouts SET state='cancelled', handled_at=? WHERE user=? AND state='pending'", now(), id); run("UPDATE payouts SET holder='', iban=substr(iban,-4) WHERE user=?", id);
    run('DELETE FROM sounds WHERE owner=?', id); const h = one('SELECT id FROM convs WHERE pair=?', pair(host(), id).join(':')); if (h) { all('SELECT * FROM messages WHERE conv=?', h.id).forEach(dropMedia); run('DELETE FROM convs WHERE id=?', h.id); } // the greeting has the name in it
    run('DELETE FROM follows WHERE target=?', id); run('DELETE FROM friends WHERE a=? OR b=?', id, id);
    run("UPDATE messages SET body='', media=NULL, meta='{}', deleted=1 WHERE sender=?", id);
    run("UPDATE ads SET state='ended' WHERE owner=?", id); run('UPDATE places SET owner=NULL WHERE owner=?', id); run('DELETE FROM merchants WHERE user=?', id);
    run("UPDATE users SET state='deleted', deleted_at=?, username=?, ukey=?, name='حساب محذوف', search='', phone=NULL, email=NULL, pass=NULL, birth=NULL, gender=NULL, city='', bio='', status='', avatar=NULL, cover=NULL, character=NULL, looks=NULL, figure=NULL, prefs='{}', interests='[]', totp=NULL, totp_on=0, admin_role=NULL WHERE id=?", now(), `deleted-${id}`, `deleted-${id}`, id);
    for (const f of files) run('DELETE FROM media_refs WHERE media=?', f);
    run('DELETE FROM sessions WHERE user=?', id); run('DELETE FROM saved WHERE user=?', id); run('DELETE FROM facekeys WHERE user=?', id);
    for (const p of rated) recount(p.place); for (const s of said) recountTalk(s.story); for (const x of liked) run('UPDATE story_comments SET likes=(SELECT COUNT(*) FROM comment_likes WHERE comment=?1) WHERE id=?1', x.comment);
    return files;
  }).forEach((f) => media.removeFile(f));
  dropUser(id);
}
export function recount(place) { run("UPDATE places SET ratings=(SELECT COUNT(*) FROM reviews WHERE place=?1 AND state='live'), stars=COALESCE((SELECT AVG(stars) FROM reviews WHERE place=?1 AND state='live'),0) WHERE id=?1", place); }
POST('/api/me/delete', { limit: [6, 3600] }, async (c) => {
  if (!(await checkPass(c.body.pass, c.user.pass))) fail(403, 'wrong', 'كلمة المرور غير صحيحة');
  if (c.user.admin_role === 'owner') bad('لا يمكن حذف حساب المالك من التطبيق');
  eraseUser(c.me); clearCookie(c.res); return { ok: true };
});
