// Conversations: who is in, what each person may see, and how a message reaches everyone.
import { all, one, run, tx, val } from '../db.js';
import { DAY, HOUR, fail, json, notFound, now } from './util.js';
import { emit, online } from './live.js';
import { push } from './push.js';
import * as media from './media.js';
import { named } from './talk.js';
import { inLang, langOf, say } from './lang.js';
import { areFriends, blocked, card, isPlus, lastHours, pair, points, prefs, snapSent, streak, friendRow, user, lostRun, shown } from './people.js';

export const member = (conv, me) => one('SELECT * FROM members WHERE conv=? AND user=?', conv, me);
export const memberIds = (conv) => all('SELECT user FROM members WHERE conv=?', conv).map((r) => r.user);
export function openConv(conv, me) {
  const c = one('SELECT * FROM convs WHERE id=?', conv), m = c && member(c.id, me);
  if (!m) notFound('المحادثة غير موجودة');
  return { c, m };
}
export const otherOf = (c, me) => (c.kind === 'dm' ? c.pair.split(':').map(Number).find((x) => x !== me) : 0);

export function mayMessage(me, other) {
  const u = user(other);
  if (!u || u.state === 'deleted') fail(404, 'gone', 'هذا الحساب غير موجود');
  if (u.state !== 'active') fail(403, 'denied', 'هذا الحساب موقوف حاليًا');
  if (blocked(me, other)) fail(403, 'blocked', 'لا يمكنك مراسلة هذا الحساب');
  if (areFriends(me, other) || prefs(u).privacy.contact === 'everyone' || u.account === 'merchant' || u.account === 'host') return u;
  // someone who wrote to you first can always be answered
  const c = one('SELECT id FROM convs WHERE pair=?', pair(me, other).join(':'));
  if (c && one('SELECT 1 FROM messages WHERE conv=? AND sender=? LIMIT 1', c.id, other)) return u;
  return fail(403, 'not_friends', 'أضفه صديقًا أولًا لتراسله');
}
export function dm(a, b) {
  const key = pair(a, b).join(':'), c = one('SELECT id FROM convs WHERE pair=?', key);
  if (c) return c.id;
  return tx(() => {
    const t = now(), team = [a, b].some((x) => user(x)?.account === 'host'), id = Number(run("INSERT INTO convs(kind,pair,ttl,created_at,last_at) VALUES('dm',?,?,?,?)", key, team ? 'off' : 'day', t, t).lastInsertRowid); // what is said in it goes a day after it was read, unless the two choose otherwise. What our team has written stays
    for (const u of [a, b]) run('INSERT INTO members(conv,user,joined_at) VALUES(?,?,?)', id, u, t);
    return id;
  });
}

const PREVIEW = { sticker: 'أرسل ملصقًا', snap: 'أرسل إليك لقطة', image: 'أرسل صورة', video: 'أرسل فيديو', voice: 'أرسل رسالة صوتية', story: 'شاركك بلينكس', place: 'شاركك مكانًا', profile: 'شاركك حسابًا', game: 'بدأ لعبة إكس أو', call: 'مكالمة', ad: 'شاركك إعلانًا', lamma: 'يدعوك إلى لمّة' };
export const preview = (m) => (m.kind === 'text' || (m.kind === 'sticker' && m.body) ? m.body : m.kind === 'system' ? say(m.body) : m.kind === 'lamma' && m.body ? say(`يدعوك إلى لمّة «${m.body}»`) : m.body && m.kind === 'story' ? m.body : m.kind === 'game' && json(m.meta, {}).g === 'dare' ? say(`يتحداك في «${json(m.meta, {}).name}»`) : say(PREVIEW[m.kind] || ''));

export function view(m, me, u) {
  const meta = json(m.meta, {});
  const out = { id: m.id, conv: m.conv, from: m.sender, kind: m.kind, at: m.created_at, cid: m.sender === me ? m.cid || undefined : undefined, exp: m.expires_at || undefined };
  if (m.deleted) { out.kind = 'gone'; return out; }
  out.body = (m.kind === 'system' ? say(m.body) : m.body) || undefined;
  if (m.kind === 'snap') {
    out.snap = snapState(m, meta, me, u);
  } else {
    if (m.media) out.media = media.info(m.media);
    out.meta = meta;
  }
  if (m.reply_to) { const r = one('SELECT id,sender,kind,body,deleted FROM messages WHERE id=? AND conv=?', m.reply_to, m.conv); if (r) out.reply = { id: r.id, from: r.sender, text: r.deleted ? say('رسالة محذوفة') : preview(r).slice(0, 80) }; }
  const saved = all('SELECT user FROM saved_msgs WHERE msg=?', m.id).map((r) => r.user);
  if (saved.length) out.saved = saved;
  return out;
}
// how many more times may this person watch the snap?
export const extraPlays = (u) => (isPlus(u) ? 3 : 1);
function snapState(m, meta, me, u) {
  const v = one('SELECT * FROM snap_views WHERE msg=? AND user=?', m.id, me);
  const views = all('SELECT user,opened_at,saved_at,plays,shot_at FROM snap_views WHERE msg=? AND opened_at IS NOT NULL', m.id);
  const s = { video: meta.kind === 'video', mode: meta.mode, secs: meta.secs || 0, gone: !m.media };
  if (m.sender === me) {
    s.opened = views.filter((x) => x.user !== me).map((x) => ({ user: x.user, at: x.opened_at, again: x.plays > 1, saved: !!x.saved_at, shot: !!x.shot_at || undefined }));
    s.canPlay = !!m.media && isPlus(u || user(me));
  } else {
    s.isNew = !v?.opened_at && !!m.media; s.missed = !v?.opened_at && !m.media; s.saved = !!v?.saved_at;
    const max = meta.mode === 'keep' || v?.saved_at ? 99 : 1 + (meta.mode === 'once' ? 0 : extraPlays(u || user(me)));
    s.left = m.media ? Math.max(0, max - (v?.plays || 0)) : 0;
    s.canSave = meta.mode === 'keep' && !v?.saved_at && !!m.media;
  }
  return s;
}

export function post(conv, sender, { kind = 'text', body = '', mediaId = null, meta = {}, replyTo = null, cid = null, silent = false, at = now() }) {
  if (cid) { const d = one('SELECT * FROM messages WHERE sender=? AND conv=? AND cid=?', sender, conv, cid); if (d) return d; }
  const c = one('SELECT * FROM convs WHERE id=?', conv);
  const m = tx(() => {
    const id = Number(run('INSERT INTO messages(conv,sender,kind,body,media,meta,reply_to,cid,created_at) VALUES(?,?,?,?,?,?,?,?,?)', conv, sender, kind, body, mediaId, JSON.stringify(meta), replyTo, cid, at).lastInsertRowid);
    if (mediaId) media.link(mediaId, 'msg', id);
    if (meta.overlay) media.link(meta.overlay, 'msg', id); if (meta.sound) media.link(meta.sound.media, 'msg', id);
    run('UPDATE convs SET last_id=?, last_at=? WHERE id=?', id, at, conv);
    run('UPDATE members SET read_id=?, got_id=? WHERE conv=? AND user=?', id, id, conv, sender);
    return one('SELECT * FROM messages WHERE id=?', id);
  });
  const s = user(sender), people = memberIds(conv), called = new Set(c.kind === 'group' && kind === 'text' ? named(body).map((u) => u.id) : []); // whoever is named in a group hears of it, also with the group muted
  if (kind === 'snap' && s.account !== 'host') { points(sender, 1); if (c.kind === 'dm') { const o = otherOf(c, sender); snapSent(sender, o); points(o, 1); } }
  for (const id of people) {
    const u = user(id); if (!u) continue;
    const mem = member(conv, id);
    if (id !== sender && online(id)) run('UPDATE members SET got_id=? WHERE conv=? AND user=?', m.id, conv, id);
    inLang(langOf(u), () => { emit(id, 'msg', { conv, msg: view(m, id, u), who: card(s) });
    if (id !== sender && !silent && (mem.muted_until < now() || called.has(id)) && !u.demo) {
      const p = prefs(u).notify;
      if (kind === 'snap' ? p.snaps : p.messages) {
        const line = kind === 'snap' ? say('لقطة جديدة') : kind === 'text' && !p.preview ? say(called.has(id) ? 'ذكرك في رسالة' : 'رسالة جديدة') : (called.has(id) ? say('ذكرك: ') : '') + preview(m).slice(0, 140);
        push(id, { title: c.kind === 'group' ? c.name : card(s).name, body: c.kind === 'group' ? `${s.name}: ${line}` : line, link: `/c/${conv}`, tag: `c${conv}`, urgent: true });
      }
    } });
  }
  if (people.some((id) => id !== sender && online(id))) emit(sender, 'got', { conv, id: m.id });
  return m;
}

export function convView(c, me, u = user(me)) {
  const m = c.read_id === undefined ? { ...c, ...member(c.id, me) } : c;
  const o = otherOf(c, me), out = { id: c.id, kind: c.kind, ttl: c.ttl, muted: m.muted_until > now(), pinned: !!m.pinned, at: c.last_at, wall: m.wall || '' };
  if (c.kind === 'dm') {
    const x = user(o); out.user = card(x);
    const f = friendRow(me, o); out.streak = streak(f); if (lastHours(f)) out.ends = true; const lost = lostRun(f); if (lost) out.lost = lost;
    out.friend = f?.state === 'accepted';
    out.online = out.friend && online(o) && shown(x);
  } else { out.name = c.name; out.avatar = c.avatar; out.owner = c.owner; out.size = val('SELECT COUNT(*) FROM members WHERE conv=?', c.id); }
  const last = one('SELECT * FROM messages WHERE conv=? AND id>? AND deleted=0 AND (expires_at IS NULL OR expires_at>?) ORDER BY id DESC LIMIT 1', c.id, m.cleared_id, now());
  if (last) {
    out.last = view(last, me, u); out.last.text = (last.kind === 'lamma' && last.sender === me ? say(`لمّة «${last.body}»`) : preview(last)).slice(0, 90);
    if (last.sender === me && c.kind === 'dm') { const r = member(c.id, o) || { read_id: 0, got_id: 0 }; out.last.state = last.kind === 'snap' ? (out.last.snap.opened.length ? 'opened' : r.got_id >= last.id ? 'got' : 'sent') : r.read_id >= last.id ? 'opened' : r.got_id >= last.id ? 'got' : 'sent'; }
    if (c.kind === 'group' && last.sender !== me) out.last.who = user(last.sender)?.name;
  }
  out.unread = val("SELECT COUNT(*) FROM messages WHERE conv=? AND id>? AND id>? AND sender<>? AND deleted=0 AND kind<>'system' AND (expires_at IS NULL OR expires_at>?)", c.id, m.read_id, m.cleared_id, me, now());
  const fresh = all("SELECT id FROM messages x WHERE conv=? AND id>? AND sender<>? AND kind='snap' AND deleted=0 AND media IS NOT NULL AND NOT EXISTS (SELECT 1 FROM snap_views v WHERE v.msg=x.id AND v.user=? AND v.opened_at IS NOT NULL) ORDER BY id", c.id, m.cleared_id, me, me).map((x) => x.id);
  out.snaps = fresh.length; if (fresh.length) out.fresh = fresh.slice(0, 60); // which ones: a touch on the row opens them, without going into the chat
  return out;
}
// one of them as it stands in the list, or null where it does not stand there: cleared, left, or with somebody I have blocked
export function rowOf(me, id) {
  const c = one('SELECT * FROM convs WHERE id=?', id), m = c && member(id, me); if (!m || (c.kind !== 'group' && (c.last_id <= m.cleared_id || blockedByMe(me, otherOf(c, me))))) return null; return convView(c, me);
}
export function listConvs(me) {
  const u = user(me);
  return all('SELECT c.*, m.read_id, m.got_id, m.cleared_id, m.muted_until, m.pinned, m.wall FROM members m JOIN convs c ON c.id=m.conv WHERE m.user=? AND (c.kind=\'group\' OR c.last_id>m.cleared_id) ORDER BY m.pinned DESC, c.last_at DESC LIMIT 300', me)
    .filter((c) => c.kind === 'group' || !blockedByMe(me, otherOf(c, me))).map((c) => convView(c, me, u));
}
const blockedByMe = (me, o) => !!one('SELECT 1 FROM blocks WHERE user=? AND target=?', me, o);

// opening the app marks everything waiting as delivered, so the sender sees it arrived
export function delivered(me) {
  const list = all('SELECT m.conv, c.last_id FROM members m JOIN convs c ON c.id=m.conv WHERE m.user=? AND c.last_id>m.got_id', me);
  for (const r of list) {
    run('UPDATE members SET got_id=? WHERE conv=? AND user=?', r.last_id, r.conv, me);
    emit(memberIds(r.conv).filter((x) => x !== me), 'got', { conv: r.conv, id: r.last_id, user: me });
  }
}
export function markRead(c, m, me, upto) {
  const id = Math.min(upto || c.last_id, c.last_id);
  if (id <= m.read_id) return;
  run('UPDATE members SET read_id=?, got_id=MAX(got_id,?) WHERE conv=? AND user=?', id, id, c.id, me);
  if (c.ttl !== 'off') {
    // a message starts its countdown when the others have read it; saved ones stay
    const others = Math.min(...all('SELECT read_id FROM members WHERE conv=?', c.id).map((r) => r.read_id));
    run("UPDATE messages SET expires_at=? WHERE conv=? AND id<=? AND expires_at IS NULL AND kind NOT IN ('snap','system') AND NOT EXISTS (SELECT 1 FROM saved_msgs s WHERE s.msg=messages.id)", now() + (c.ttl === 'view' ? 60e3 : DAY), c.id, others);
  }
  emit(memberIds(c.id).filter((x) => x !== me), 'read', { conv: c.id, id, user: me });
  emit(me, 'myread', { conv: c.id, id });
}
export function dropMedia(m) {
  const x = json(m.meta, {}); for (const id of [m.media, x.overlay, x.sound?.media]) if (id) media.unlinkOne(id, 'msg', m.id);
}
export function expire(keep) {
  const t = now(); let n = 0;
  for (const m of all("SELECT * FROM messages WHERE expires_at IS NOT NULL AND expires_at<? AND NOT EXISTS (SELECT 1 FROM saved_msgs s WHERE s.msg=messages.id) LIMIT 2000", t)) { dropMedia(m); run('DELETE FROM messages WHERE id=?', m.id); emit(memberIds(m.conv), 'gone', { conv: m.conv, id: m.id }); n++; }
  // opened snaps lose their file after a day, unopened ones after a month; the "opened" line itself stays in the chat
  const old = t - keep.snapDays * DAY, seen = t - keep.snapHours * HOUR;
  for (const m of all(`SELECT * FROM messages m WHERE kind='snap' AND media IS NOT NULL AND created_at<?3 AND (created_at<?1 OR
      (created_at<?2 AND NOT EXISTS (SELECT 1 FROM members x WHERE x.conv=m.conv AND x.user<>m.sender AND NOT EXISTS (SELECT 1 FROM snap_views v WHERE v.msg=m.id AND v.user=x.user AND v.opened_at IS NOT NULL AND v.opened_at<?2))))
      AND NOT EXISTS (SELECT 1 FROM snap_views v WHERE v.msg=m.id AND v.saved_at IS NOT NULL) LIMIT 1000`, old, seen, Math.max(old, seen))) {
    dropMedia(m); run('UPDATE messages SET media=NULL WHERE id=?', m.id); n++;
  }
  return n;
}
media.allow('msg', (u, ref) => {
  const m = one('SELECT conv,kind,deleted FROM messages WHERE id=?', ref);
  return !!m && !m.deleted && m.kind !== 'snap' && !!member(m.conv, u.id);
});
