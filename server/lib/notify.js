// The notification centre: one row in the app, one live event, and a push when the app is closed.
import { all, one, run, val } from '../db.js';
import { HOUR, dayOf, now } from './util.js';
import { emit } from './live.js';
import { push } from './push.js';
import { blocked, cardOf, prefs, user } from './people.js';
import { inLang, langOf, say } from './lang.js';

const GROUP = { friend: 'friends', follow: 'friends', story: 'stories', like: 'likes', sound: 'likes', comment: 'comments', ad: 'ads', news: 'news', system: null, place: null };
export function note(to, kind, { actor = null, title, body = '', link = '', silent = false } = {}) {
  const u = user(to);
  if (!u || u.state === 'deleted' || u.demo || actor === to || (actor && blocked(to, actor))) return;
  // the same person liking twice is one line, not two
  if (actor && ['like', 'follow', 'friend'].includes(kind)) run('DELETE FROM notes WHERE user=? AND kind=? AND actor=? AND link=?', to, kind, actor, link);
  const id = run('INSERT INTO notes(user,kind,actor,title,body,link,created_at) VALUES(?,?,?,?,?,?,?)', to, kind, actor, title, body, link, now()).lastInsertRowid;
  const g = GROUP[kind], p = prefs(u).notify;
  inLang(langOf(u), () => { // it is kept in Arabic, and said in the language of whoever it is for
    emit(to, 'note', { note: { id: Number(id), kind, actor: actor ? cardOf(actor) : null, title: say(title), body: say(body), link, at: now(), read: false }, unread: unread(to) });
    if (!silent && (!g || p[g])) push(to, { title: actor ? cardOf(actor).name : 'BLINKCHAT', body: say(title) + (body && !actor ? '\n' + say(body) : ''), link, tag: kind + (actor || '') });
  });
}
export const runWords = (l, en) => (en ? (l.length === 1 ? { title: `🔥 ${l[0].n} with ${l[0].name}`, body: 'Your streak ends tonight. Send a shot before midnight.' } : { title: `${l.length} streaks end tonight`, body: `${l.slice(0, 3).map((r) => `${r.name} 🔥 ${r.n}`).join(', ')}${l.length > 3 ? ' and others' : ''}. Send them a shot before midnight.` })
  : l.length === 1 ? { title: `🔥 ${l[0].n} مع ${l[0].name}`, body: 'تنتهي سلسلتكما الليلة. أرسل لقطة قبل الساعة 12.' }
  : { title: `تنتهي الليلة ${l.length === 2 ? 'سلسلتان' : `${l.length} سلاسل`}`, body: `${l.slice(0, 3).map((r) => `${r.name} 🔥 ${r.n}`).join('، ')}${l.length > 3 ? ' وغيرهم' : ''}. أرسل إليهم قبل الساعة 12.` });
// The evening before a run of snaps ends: one notification to whoever has not sent one yet today, for all of their runs together. Between eight and
// eleven in Riyadh, once a day, and never about somebody they have blocked or whose account is gone.
export function streaksTonight(t = now()) {
  const h = new Date(t + 3 * HOUR).getUTCHours(), d = dayOf(t), by = new Map(); if (h < 20 || h > 22) return 0;
  for (const f of all("SELECT a,b,streak,a_day,b_day FROM friends WHERE state='accepted' AND streak>1 AND streak_day=? ORDER BY streak DESC", d - 1)) for (const [me, other, sent] of [[f.a, f.b, f.a_day], [f.b, f.a, f.b_day]]) if (sent !== d) by.set(me, [...(by.get(me) || []), { other, n: f.streak }]);
  let told = 0; for (const [id, runs] of by) {
    const u = user(id); if (!u || u.state !== 'active' || u.demo || u.told_streak === d || !prefs(u).notify.streaks) continue;
    const l = runs.map((r) => ({ ...r, u: user(r.other) })).filter((r) => r.u?.state === 'active' && !r.u.demo && !blocked(id, r.other)); if (!l.length) continue;
    run('UPDATE users SET told_streak=? WHERE id=?', d, id); const c = l.length === 1 && one('SELECT id FROM convs WHERE pair=?', [id, l[0].other].sort((x, y) => x - y).join(':'));
    push(id, { ...runWords(l.map((r) => ({ n: r.n, name: r.u.name })), langOf(u) === 'en'), link: c ? `/c/${c.id}` : '/chats', tag: 'streak' }); told++;
  } return told;
}
export const unread = (id) => val('SELECT COUNT(*) FROM notes WHERE user=? AND read_at IS NULL', id);
export function list(id, before = Number.MAX_SAFE_INTEGER) {
  return all('SELECT * FROM notes WHERE user=? AND id<? ORDER BY id DESC LIMIT 40', id, before)
    .map((n) => ({ id: n.id, kind: n.kind, actor: n.actor ? cardOf(n.actor) : null, title: say(n.title), body: say(n.body), link: n.link, at: n.created_at, read: !!n.read_at }));
}
