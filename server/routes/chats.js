import crypto from 'node:crypto';
import { all, count, one, run, tx, val } from '../db.js';
import { bad, dayOf, denied, fail, int, json, notFound, now, oneOf, rid, text } from '../lib/util.js';
import { DEL, GET, PATCH, POST } from '../lib/http.js';
import { cfg } from '../config.js';
import { areFriends, blocked, card, cardOf, isPlus, points, prefs, user } from '../lib/people.js';
import { emit, online } from '../lib/live.js';
import { push } from '../lib/push.js';
import * as media from '../lib/media.js';
import { convView, delivered, dm, dropMedia, extraPlays, listConvs, markRead, mayMessage, member, memberIds, openConv, otherOf, post, rowOf, view } from '../lib/chat.js';
import { S } from '../lib/settings.js';
import { learn } from '../lib/taste.js';
import { heard, hello, host, hostUp } from '../lib/host.js';
import { brief, useOf } from '../lib/sounds.js';
import { spotsIn, spotsOut } from '../lib/spots.js';
import { watched } from '../lib/ten.js';
import { phoneOf } from '../lib/auth.js';
import { samePhone } from '../lib/earn.js';
import { inLang, langOf, say } from '../lib/lang.js';

export const FX = ['', 'warm', 'cool', 'gold', 'rose', 'mono', 'film', 'vivid', 'dusk', 'crisp', 'matte', 'latte', 'candy', 'snow', 'lawn', 'noir', 'olden', 'desert', 'night', 'royal', 'pearl']; // web/src/app/fx.js says what they look like
export const PLUS_FX = ['desert', 'night', 'royal', 'pearl'];
export function fxRule(u, v) { const f = oneOf(v || '', FX, ''); if (PLUS_FX.includes(f) && !isPlus(u)) fail(402, 'plus', 'هذا الفلتر ضمن BLINKCHAT PLUS'); return f; }

POST('/api/host', { flag: 'chat', limit: [30, 600] }, (c) => { const h = hostUp(); if (!h) notFound(); return { id: hello(c.me) || dm(h, c.me) }; }); // the chat with the people behind the app
GET('/api/chats', { flag: 'chat' }, (c) => { if (c.query.only) return { row: rowOf(c.me, int(c.query.only, 1, 1e12)) }; /* something came in one of them: only that one is looked at again */ delivered(c.me); return { list: listConvs(c.me) }; });
POST('/api/chats', { flag: 'chat', limit: [60, 600] }, (c) => {
  if (c.body.user) { const u = mayMessage(c.me, int(c.body.user, 1, 1e12)); return { id: dm(c.me, u.id) }; }
  const name = text(c.body.name, 40, { min: 1, name: 'اسم المجموعة' });
  const ids = [...new Set((Array.isArray(c.body.users) ? c.body.users : []).map(Number))].filter((x) => Number.isInteger(x) && x !== c.me && areFriends(c.me, x)).slice(0, 99);
  if (!ids.length) bad('اختر صديقًا واحدًا على الأقل');
  const id = tx(() => {
    const t = now(), g = Number(run("INSERT INTO convs(kind,name,owner,ttl,created_at,last_at) VALUES('group',?,?,'day',?,?)", name, c.me, t, t).lastInsertRowid);
    run("INSERT INTO members(conv,user,role,joined_at) VALUES(?,?,'admin',?)", g, c.me, t);
    for (const u of ids) run('INSERT INTO members(conv,user,joined_at) VALUES(?,?,?)', g, u, t);
    return g;
  });
  post(id, c.me, { kind: 'system', body: `أنشأ ${c.user.name} المجموعة` });
  return { id };
});
GET('/api/chats/:id', { flag: 'chat' }, (c) => {
  const { c: v, m } = openConv(int(c.params.id, 1, 1e12), c.me), before = int(c.query.before, 1, 1e15, 1e15), to = int(c.query.to, 1, 1e15, 0), old = "conv=?1 AND id<?2 AND id>?3 AND (expires_at IS NULL OR expires_at>?4 OR EXISTS (SELECT 1 FROM saved_msgs s WHERE s.msg=messages.id))";
  const from = to ? val(`SELECT MIN(id) FROM (SELECT id FROM messages WHERE ${old} ORDER BY id DESC LIMIT 16)`, v.id, to + 1, m.cleared_id, now()) || to : 0, most = to ? 600 : 50; // to: everything down to the message somebody answered, and a little of what was before it
  const rows = all(`SELECT * FROM messages WHERE ${old} AND id>=?5 ORDER BY id DESC LIMIT ${most}`, v.id, before, m.cleared_id, now(), from).reverse();
  const people = all('SELECT x.*, u.id uid FROM members x JOIN users u ON u.id=x.user WHERE x.conv=?', v.id).map((x) => ({ ...cardOf(x.user), role: x.role, read: x.read_id, got: x.got_id }));
  return { conv: convView(v, c.me, c.user), people, list: rows.map((x) => view(x, c.me, c.user)), more: rows.length === most || (!!to && !!one(`SELECT 1 FROM messages WHERE ${old} LIMIT 1`, v.id, rows[0]?.id || from, m.cleared_id, now())), role: m.role };
});

// what someone may put in a message; anything else is refused
function compose(c, conv, b) {
  const kind = oneOf(b.kind || 'text', ['text', 'sticker', 'image', 'video', 'voice', 'place', 'story', 'profile', 'ad', 'game']);
  const out = { kind, cid: typeof b.cid === 'string' ? b.cid.slice(0, 40) : null };
  if (b.reply) { const r = one('SELECT id FROM messages WHERE id=? AND conv=?', int(b.reply, 1, 1e15), conv.id); out.replyTo = r?.id || null; }
  if (kind === 'text') out.body = text(b.body, 4000, { min: 1, name: 'الرسالة', lines: true });
  else if (kind === 'sticker') { if (b.media) { const m = media.take(c, b.media, ['image']); if (m.size > 9e5) bad('الملصق كبير'); out.mediaId = m.id; } else out.body = text(b.body, 16, { min: 1, name: 'الملصق' }); } // a sign, or somebody's own figure
  else if (['image', 'video', 'voice'].includes(kind)) { const m = media.take(c, b.media, [kind === 'voice' ? 'audio' : kind]); out.mediaId = m.id; out.body = text(b.body, 500, { lines: true }); if (kind === 'voice') out.meta = { wave: (Array.isArray(b.wave) ? b.wave : []).slice(0, 48).map((x) => Math.round(Math.min(1, Math.max(0, Number(x) || 0)) * 100) / 100) }; }
  else if (kind === 'place') { const p = one("SELECT id,name,category,cover,city FROM places WHERE id=? AND state='live'", int(b.ref, 1, 1e12)); if (!p) notFound('المكان غير موجود'); out.meta = { id: p.id, name: p.name, category: p.category, cover: p.cover, city: p.city }; }
  else if (kind === 'ad') { const a = one("SELECT id,title,media,kind FROM ads WHERE id=? AND state IN ('active','ended')", int(b.ref, 1, 1e12)); if (!a) notFound('الإعلان غير موجود'); out.meta = { id: a.id, title: a.title, media: a.media, video: a.kind === 'video' }; run('UPDATE ads SET shares=shares+1 WHERE id=?', a.id); }
  else if (kind === 'profile') { const u = user(int(b.ref, 1, 1e12)); if (!u || u.state !== 'active') notFound('الحساب غير موجود'); out.meta = { user: card(u) }; }
  else if (kind === 'story') {
    const s = one("SELECT * FROM stories WHERE id=? AND state='live'", int(b.ref, 1, 1e12)); if (!s) notFound('البلينكس غير موجودة');
    if (s.audience !== 'public' && s.user !== c.me) denied('هذه البلينكس خاصة، ولا يمكن إرسالها لغيرك');
    run('UPDATE stories SET shares=shares+1 WHERE id=?', s.id); learn(c.me, s, 2.5); out.meta = { id: s.id, by: cardOf(s.user), caption: s.caption, video: s.kind === 'video' };
  } else if (kind === 'game') { if (!S().flags.games) fail(503, 'off', 'الألعاب متوقفة مؤقتًا'); out.meta = { g: 'xo', b: '.........', x: c.me, o: conv.kind === 'dm' ? otherOf(conv, c.me) : 0, turn: 'x', win: '' }; }
  return out;
}
POST('/api/chats/:id/messages', { flag: 'chat', limit: [120, 60] }, (c) => {
  const { c: v } = openConv(int(c.params.id, 1, 1e12), c.me), us = v.kind === 'dm' && otherOf(v, c.me) === host();
  if (v.kind === 'dm') mayMessage(c.me, otherOf(v, c.me)); if (us && !['text', 'sticker', 'image'].includes(c.body.kind || 'text')) bad('فريق بلينك يستقبل الكتابة والصور فقط');
  const m = post(v.id, c.me, compose(c, v, c.body)); if (us) heard(c.user, m);
  count('msg', 1, dayOf()); if (c.body.kind === 'voice') count('voice', 1, dayOf());
  return { msg: view(m, c.me, c.user) };
});
// one thing to many chats at once (share a place, a public blink, an ad or an account)
POST('/api/share', { flag: 'chat', limit: [40, 600] }, (c) => {
  const kind = oneOf(c.body.kind, ['place', 'story', 'profile', 'ad']); let sent = 0;
  for (const id of targets(c)) { const v = one('SELECT * FROM convs WHERE id=?', id); const o = compose(c, v, { kind, ref: c.body.ref }); post(id, c.me, o); if (c.body.body) post(id, c.me, { kind: 'text', body: text(c.body.body, 500, { lines: true }) }); sent++; }
  if (!sent) bad('اختر من ترسل إليه');
  return { sent };
});
export function targets(c) {
  const out = new Set();
  for (const id of (Array.isArray(c.body.users) ? c.body.users : []).map(Number).slice(0, 60)) if (Number.isInteger(id) && id !== c.me && areFriends(c.me, id)) out.add(dm(c.me, id));
  for (const id of (Array.isArray(c.body.chats) ? c.body.chats : []).map(Number).slice(0, 60)) { const m = member(id, c.me), v = m && one('SELECT * FROM convs WHERE id=?', id); if (v && (v.kind === 'group' || (otherOf(v, c.me) !== host() && !blocked(c.me, otherOf(v, c.me))))) out.add(id); }
  return out;
}
POST('/api/chats/:id/read', (c) => { const { c: v, m } = openConv(int(c.params.id, 1, 1e12), c.me); markRead(v, m, c.me, int(c.body.id, 0, 1e15, 0)); return { ok: true }; });
POST('/api/chats/:id/typing', { limit: [40, 60] }, (c) => { const { c: v } = openConv(int(c.params.id, 1, 1e12), c.me); emit(memberIds(v.id).filter((x) => x !== c.me), 'typing', { conv: v.id, user: c.me, voice: !!c.body.voice }); return { ok: true }; });
PATCH('/api/chats/:id', (c) => {
  const { c: v, m } = openConv(int(c.params.id, 1, 1e12), c.me), b = c.body;
  if ('muted' in b) run('UPDATE members SET muted_until=? WHERE conv=? AND user=?', b.muted ? now() + 3650 * 864e5 : 0, v.id, c.me);
  if ('pinned' in b) { if (b.pinned && val('SELECT COUNT(*) FROM members WHERE user=? AND pinned=1', c.me) >= 5) bad('يمكنك تثبيت 5 محادثات'); run('UPDATE members SET pinned=? WHERE conv=? AND user=?', b.pinned ? 1 : 0, v.id, c.me); }
  if ('wall' in b) {
    const w = String(b.wall || ''); if (!/^(|[a-z]{3,10}|m:[A-Za-z0-9_-]{24})$/.test(w)) bad('الخلفية غير صحيحة');
    if (!['', 'cream', 'rose', 'mint'].includes(w) && !isPlus(c.user)) fail(402, 'plus', 'هذه الخلفية ضمن BLINKCHAT PLUS');
    if (w.startsWith('m:')) { const f = media.take(c, w.slice(2), ['image']); media.link(f.id, 'wall', c.me); }
    run('UPDATE members SET wall=? WHERE conv=? AND user=?', w, v.id, c.me);
  }
  if ('ttl' in b) {
    const t = oneOf(b.ttl, ['off', 'day', 'view']); if (v.kind === 'group' && m.role !== 'admin') denied('لا يغيّر هذا إلا مشرف المجموعة');
    if (t !== v.ttl) { run('UPDATE convs SET ttl=? WHERE id=?', t, v.id); if (t === 'off') run("UPDATE messages SET expires_at=NULL WHERE conv=? AND expires_at>? AND kind<>'snap'", v.id, now()); /* what is still there stays from now on */ post(v.id, c.me, { kind: 'system', body: { off: `${c.user.name}: الرسائل لا تختفي`, day: `${c.user.name}: الرسائل تختفي بعد 24 ساعة من قراءتها`, view: `${c.user.name}: الرسائل تختفي بعد قراءتها` }[t], silent: true }); }
  }
  if ('name' in b || 'avatar' in b) {
    if (v.kind !== 'group') bad('هذه محادثة خاصة'); if (m.role !== 'admin') denied('لا يغيّر هذا إلا مشرف المجموعة');
    if ('name' in b) { const n = text(b.name, 40, { min: 1, name: 'اسم المجموعة' }); run('UPDATE convs SET name=? WHERE id=?', n, v.id); post(v.id, c.me, { kind: 'system', body: `غيّر ${c.user.name} اسم المجموعة إلى ${n}`, silent: true }); }
    if ('avatar' in b) { const f = media.take(c, b.avatar, ['image']); media.relink(f.id, 'group', v.id); run('UPDATE convs SET avatar=? WHERE id=?', f.id, v.id); }
  }
  emit(memberIds(v.id), 'conv', { conv: v.id });
  return { conv: convView(one('SELECT * FROM convs WHERE id=?', v.id), c.me, c.user) };
});
// "clear" empties my copy; the other person keeps theirs
DEL('/api/chats/:id', (c) => { const { c: v } = openConv(int(c.params.id, 1, 1e12), c.me); run('UPDATE members SET cleared_id=?, read_id=?, pinned=0 WHERE conv=? AND user=?', v.last_id, v.last_id, v.id, c.me); return { ok: true }; });

// ---- groups
const groupAdmin = (c) => { const r = openConv(int(c.params.id, 1, 1e12), c.me); if (r.c.kind !== 'group') bad('هذه محادثة خاصة'); if (r.m.role !== 'admin') denied('هذا متاح لمشرف المجموعة فقط'); return r; };
POST('/api/chats/:id/people', (c) => {
  const { c: v } = groupAdmin(c), ids = [...new Set((Array.isArray(c.body.users) ? c.body.users : []).map(Number))].filter((x) => Number.isInteger(x) && areFriends(c.me, x) && !member(v.id, x));
  if (!ids.length) bad('اختر صديقًا واحدًا على الأقل');
  if (memberIds(v.id).length + ids.length > 100) bad('الحد 100 عضو في المجموعة');
  for (const u of ids) { run('INSERT INTO members(conv,user,joined_at,cleared_id,read_id) VALUES(?,?,?,?,?)', v.id, u, now(), v.last_id, v.last_id); post(v.id, c.me, { kind: 'system', body: `أضاف ${c.user.name}\u2063 ${user(u).name}` }); }
  return { ok: true };
});
DEL('/api/chats/:id/people/:user', (c) => {
  const id = int(c.params.user, 1, 1e12), leaving = id === c.me, { c: v } = leaving ? openConv(int(c.params.id, 1, 1e12), c.me) : groupAdmin(c);
  if (v.kind !== 'group' || !member(v.id, id)) notFound();
  if (!leaving && v.owner === id) denied('لا يمكنك إزالة منشئ المجموعة');
  post(v.id, c.me, { kind: 'system', body: leaving ? `غادر ${c.user.name}` : `أزال ${c.user.name}\u2063 ${user(id).name}`, silent: true });
  run('DELETE FROM members WHERE conv=? AND user=?', v.id, id); emit(id, 'conv', { conv: v.id, left: true });
  const left = all('SELECT user,role FROM members WHERE conv=? ORDER BY joined_at', v.id);
  if (!left.length) { for (const m of all('SELECT * FROM messages WHERE conv=?', v.id)) dropMedia(m); run('DELETE FROM convs WHERE id=?', v.id); } else if (!left.some((x) => x.role === 'admin')) run("UPDATE members SET role='admin' WHERE conv=? AND user=?", v.id, left[0].user);
  return { ok: true };
});
POST('/api/chats/:id/people/:user/role', (c) => { const { c: v } = groupAdmin(c), id = int(c.params.user, 1, 1e12); if (!member(v.id, id) || v.owner === id) denied(); run('UPDATE members SET role=? WHERE conv=? AND user=?', c.body.admin ? 'admin' : 'member', v.id, id); return { ok: true }; });

// ---- single messages
function openMsg(c) { const m = one('SELECT * FROM messages WHERE id=? AND deleted=0', int(c.params.id, 1, 1e15)), x = m && member(m.conv, c.me); if (!x || m.id <= x.cleared_id) notFound('الرسالة غير موجودة'); return m; }
const again = (m) => { for (const u of memberIds(m.conv)) inLang(langOf(user(u)), () => emit(u, 'upd', { conv: m.conv, msg: view(one('SELECT * FROM messages WHERE id=?', m.id), u) })); };
DEL('/api/messages/:id', (c) => {
  const m = openMsg(c); if (m.sender !== c.me) denied('يمكنك حذف رسائلك فقط'); if (m.kind === 'system') denied();
  dropMedia(m); run("UPDATE messages SET deleted=1, body='', media=NULL, meta='{}' WHERE id=?", m.id); run('DELETE FROM saved_msgs WHERE msg=?', m.id); again(m); return { ok: true };
});
POST('/api/messages/:id/save', (c) => {
  const m = openMsg(c); if (['snap', 'system', 'call'].includes(m.kind)) bad('لا يمكن حفظ هذا النوع');
  const had = one('SELECT 1 FROM saved_msgs WHERE msg=? AND user=?', m.id, c.me);
  if (had) run('DELETE FROM saved_msgs WHERE msg=? AND user=?', m.id, c.me); else run('INSERT INTO saved_msgs(msg,user) VALUES(?,?)', m.id, c.me);
  again(m); return { saved: !had };
});

// ---- snaps
POST('/api/snaps', { flag: 'snaps', limit: [40, 60] }, (c) => {
  const b = c.body, f = media.take(c, b.media, ['image', 'video']), o = media.take(c, b.overlay, ['image'], { optional: true });
  const mode = oneOf(b.mode, ['once', 'replay', 'keep'], 'replay'); if (mode === 'keep' && !isPlus(c.user)) fail(402, 'plus', 'حفظ اللقطة في المحادثة ضمن BLINKCHAT PLUS');
  const meta = { kind: f.kind, mode, secs: oneOf(Number(b.secs) || 0, [0, 3, 5, 10], 0), fx: fxRule(c.user, b.fx), overlay: o?.id || undefined }, snd = useOf(c, b.sound); if (snd) meta.sound = { id: snd.id, at: snd.at, in: f.kind === 'video' ? snd.inside : 0, media: snd.s.media }; meta.spots = spotsIn(b.spots, snd, c.me) || undefined;
  const list = [...targets(c)]; if (!list.length) bad('اختر من ترسل إليه');
  const out = [];
  for (const id of list) { const v = one('SELECT * FROM convs WHERE id=?', id); if (v.kind === 'dm') mayMessage(c.me, otherOf(v, c.me)); out.push(post(id, c.me, { kind: 'snap', mediaId: f.id, meta }).conv); }
  count(f.kind === 'video' ? 'video' : 'photo', out.length, dayOf());
  return { sent: out.length, chats: out };
});
POST('/api/snaps/:id/open', { limit: [120, 60] }, (c) => {
  const m = openMsg(c); if (m.kind !== 'snap') notFound(); if (!m.media) fail(410, 'gone', 'انتهت مدة هذه اللقطة');
  const meta = json(m.meta, {});
  if (m.sender === c.me) { if (!isPlus(c.user)) fail(402, 'plus', 'مشاهدة لقطاتك المرسلة ضمن BLINKCHAT PLUS'); } else {
    const v = one('SELECT * FROM snap_views WHERE msg=? AND user=?', m.id, c.me), plays = v?.plays || 0, max = meta.mode === 'keep' || v?.saved_at ? 99 : 1 + (meta.mode === 'once' ? 0 : extraPlays(c.user));
    if (plays >= max) fail(410, 'played', isPlus(c.user) || meta.mode === 'once' ? 'شاهدت هذه اللقطة' : 'انتهت الإعادة. مع PLUS يمكنك الإعادة أكثر.');
    run('INSERT INTO snap_views(msg,user,opened_at,plays) VALUES(?,?,?,1) ON CONFLICT(msg,user) DO UPDATE SET plays=plays+1', m.id, c.me, now());
    if (!plays) { points(c.me, 1); if (!samePhone(phoneOf(c), m.sender)) watched(m.sender); }
    const x = member(m.conv, c.me); if (x.read_id < m.id) markRead(one('SELECT * FROM convs WHERE id=?', m.conv), x, c.me, m.id);
    again(m);
  }
  const f = media.info(m.media), snd = meta.sound && brief(meta.sound.id, meta.sound.at, meta.sound.in);
  return { snap: { sound: snd && { ...snd, k: media.viewKey(snd.media, c.me) }, spots: spotsOut(meta.spots), id: m.id, from: cardOf(m.sender), at: m.created_at, media: f, k: media.viewKey(f.id, c.me), fx: meta.fx || '', secs: meta.secs || 0, mode: meta.mode, overlay: meta.overlay ? { id: meta.overlay, k: media.viewKey(meta.overlay, c.me) } : null } };
});
POST('/api/snaps/:id/save', (c) => {
  const m = openMsg(c); if (m.kind !== 'snap' || m.sender === c.me || !m.media) notFound();
  if (json(m.meta, {}).mode !== 'keep') denied('المرسل لم يسمح بحفظ هذه اللقطة');
  const v = one('SELECT * FROM snap_views WHERE msg=? AND user=?', m.id, c.me); if (!v?.opened_at) bad('افتح اللقطة أولًا');
  run('UPDATE snap_views SET saved_at=? WHERE msg=? AND user=?', v.saved_at ? null : now(), m.id, c.me); again(m); return { saved: !v.saved_at };
});

// ---- somebody took a picture of the screen, or films it: the iPhone app says so (web/src/app/peek.js), and it stands in the chat for both to see. A browser is told nothing about it
const peeked = (c, conv, what) => {
  const f = c.user.gender === 'f', body = c.body.film ? `🎥 ${c.user.name} ${f ? 'تسجّل' : 'يسجّل'} الشاشة` : `📸 ${c.user.name} ${f ? 'التقطت' : 'التقط'} صورة ${what}`;
  if (!one("SELECT 1 FROM messages WHERE conv=? AND sender=? AND kind='system' AND body=? AND created_at>?", conv, c.me, body, now() - 60e3)) post(conv, c.me, { kind: 'system', body }); // ten pictures one after the other are one line
};
POST('/api/chats/:id/shot', { limit: [8, 60] }, (c) => { const { c: v } = openConv(int(c.params.id, 1, 1e12), c.me); if (v.kind === 'dm' && (otherOf(v, c.me) === host() || blocked(c.me, otherOf(v, c.me)))) return { ok: true }; peeked(c, v.id, 'للشاشة'); return { ok: true }; });
POST('/api/snaps/:id/shot', { limit: [8, 60] }, (c) => {
  const m = openMsg(c); if (m.kind !== 'snap') notFound(); if (m.sender === c.me || m.sender === host()) return { ok: true }; const v = one('SELECT * FROM snap_views WHERE msg=? AND user=?', m.id, c.me); if (!v?.opened_at) bad('افتح اللقطة أولًا');
  const first = !v.shot_at; run('UPDATE snap_views SET shot_at=COALESCE(shot_at,?) WHERE msg=? AND user=?', now(), m.id, c.me); if (first) { peeked(c, m.conv, 'للقطة'); again(m); } return { ok: true };
});

// ---- X-O inside the chat
const LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
POST('/api/games/:id/move', { flag: 'games', limit: [60, 60] }, (c) => {
  const m = openMsg(c); if (m.kind !== 'game') notFound(); const g = json(m.meta, {}), i = int(c.body.i, 0, 8); if (g.g !== 'xo') bad('هذه ليست لعبة إكس أو');
  if (!g.o && g.x !== c.me) g.o = c.me;                       // in a group the first to answer is the other player
  const me = g.x === c.me ? 'x' : g.o === c.me ? 'o' : null;
  if (!me) denied('اللعبة بين لاعبين فقط'); if (g.win) bad('انتهت اللعبة'); if (g.turn !== me) bad('الدور على الطرف الآخر'); if (g.b[i] !== '.') bad('الخانة مشغولة');
  g.b = g.b.slice(0, i) + me + g.b.slice(i + 1); g.turn = me === 'x' ? 'o' : 'x';
  if (LINES.some((l) => l.every((k) => g.b[k] === me))) g.win = me; else if (!g.b.includes('.')) g.win = 'draw';
  run('UPDATE messages SET meta=? WHERE id=?', JSON.stringify(g), m.id); again(m); return { g };
});

// ---- calls: the server only introduces the two phones to each other; sound and picture go directly between them
const calls = new Map();
export const callCount = () => calls.size;
const endCall = (k, why, by) => {
  const x = calls.get(k); if (!x) return; calls.delete(k); clearTimeout(x.timer); clearTimeout(x.bell);
  emit([x.from, x.to], 'call', { call: k, what: 'end', why });
  const secs = x.live ? Math.round((now() - x.live) / 1000) : 0;
  post(x.conv, x.from, { kind: 'call', meta: { video: x.video, secs, missed: !x.live, why }, silent: true });
  if (!x.live && by !== x.to) push(x.to, { title: user(x.from).name, body: say('مكالمة فائتة', langOf(user(x.to))), link: `/c/${x.conv}`, tag: 'call' + x.from, sound: null });
};
// The other phone rings even while the app is closed: the notification comes again as soon as its ringtone ends, until somebody answers or gives up
function bell(k, again) {
  const x = calls.get(k); if (!x || x.live) return;
  push(x.to, { title: user(x.from).name, body: say(x.video ? 'مكالمة فيديو واردة' : 'مكالمة صوتية واردة', langOf(user(x.to))), link: `/call/${k}`, tag: 'call' + x.from, urgent: true, ttl: again ? 6 : 30, ring: true, sound: `ring-${prefs(user(x.to)).sound.ring}.wav` }, { again });
  x.bell = setTimeout(() => bell(k, true), cfg.ringMs);
}
// A call that nobody ended: the phone closed the app, or both lost the network. It must not leave anybody «busy» until the server starts again.
setInterval(() => { const t = now(); for (const [k, x] of calls) if (x.live) { if (online(x.from) || online(x.to)) x.gone = 0; else if (!x.gone) x.gone = t; else if (t - x.gone >= cfg.callGoneMs) endCall(k, 'end', 0); } }, Math.min(15e3, cfg.callGoneMs / 2)).unref();
export function ice(me) {
  const out = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }];
  if (cfg.turnUrl && cfg.turnSecret) { const u = `${Math.floor(now() / 1000) + 6 * 3600}:${me}`; out.push({ urls: cfg.turnUrl.split(','), username: u, credential: crypto.createHmac('sha1', cfg.turnSecret).update(u).digest('base64') }); }
  return out;
}
POST('/api/calls', { flag: 'calls', limit: [20, 300] }, (c) => {
  const to = int(c.body.to, 1, 1e12), u = user(to); if (!areFriends(c.me, to) || u?.state !== 'active') fail(403, 'not_friends', 'المكالمات بين الأصدقاء فقط');
  for (const [k, x] of calls) if (x.dev[c.me] === c.session.id) endCall(k, 'end', c.me); // this very phone asks for a new one: it has no other on its screen, so what is left of the last one is over
  for (const x of calls.values()) if ([x.from, x.to].includes(to)) fail(409, 'busy', 'الطرف الآخر في مكالمة'); else if ([x.from, x.to].includes(c.me)) fail(409, 'busy', 'أنت في مكالمة أخرى');
  const k = rid(12), video = !!c.body.video, conv = dm(c.me, to);
  calls.set(k, { from: c.me, to, video, conv, live: 0, dev: { [c.me]: c.session.id }, timer: setTimeout(() => endCall(k, 'timeout'), 45e3) });
  emit(to, 'call', { call: k, what: 'ring', from: card(c.user), video, conv, ice: ice(to) });
  bell(k, false);
  count('call', 1, dayOf());
  return { call: k, conv, ice: ice(c.me), ring: prefs(c.user).sound.ring };
});
GET('/api/calls/waiting', (c) => { for (const [k, x] of calls) if (x.to === c.me && !x.live) return { call: { call: k, what: 'ring', from: cardOf(x.from), video: x.video, conv: x.conv, ice: ice(c.me) } }; return { call: null }; });
POST('/api/calls/:id', { always: true, limit: [600, 60] }, (c) => {
  const x = calls.get(c.params.id); if (!x || ![x.from, x.to].includes(c.me)) fail(410, 'gone', 'انتهت المكالمة');
  const other = x.from === c.me ? x.to : x.from, what = oneOf(c.body.what, ['accept', 'reject', 'end', 'offer', 'answer', 'ice', 'state']);
  if (what === 'accept') { if (c.me !== x.to) denied(); x.live = now(); x.dev[c.me] = c.session.id; clearTimeout(x.timer); clearTimeout(x.bell); emit(other, 'call', { call: c.params.id, what }); emit(c.me, 'call', { call: c.params.id, what: 'taken', by: c.session.id.slice(0, 8) }); return { ok: true, me: c.session.id.slice(0, 8) }; }
  if (what === 'reject' || what === 'end') { endCall(c.params.id, what, c.me); return { ok: true }; }
  const data = JSON.stringify(c.body.data ?? null); if (data.length > 60000) bad('الطلب كبير');
  if (what === 'state' && c.body.data?.cam === true) x.video = true; // it has become a video call
  emit(other, 'call', { call: c.params.id, what, data: JSON.parse(data) }); return { ok: true };
});
media.allow('group', (u, ref) => !!member(ref, u.id));
media.allow('wall', (u, ref) => ref === u.id);
