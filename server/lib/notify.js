// The notification centre: one row in the app, one live event, and a push when the app is closed.
import { all, run, val } from '../db.js';
import { now } from './util.js';
import { emit, online } from './live.js';
import { push } from './push.js';
import { blocked, cardOf, prefs, user } from './people.js';

const GROUP = { friend: 'friends', follow: 'friends', story: 'stories', like: 'likes', comment: 'comments', ad: 'ads', news: 'news', system: null, place: null };
export function note(to, kind, { actor = null, title, body = '', link = '', silent = false } = {}) {
  const u = user(to);
  if (!u || u.state === 'deleted' || u.demo || actor === to || (actor && blocked(to, actor))) return;
  // the same person liking twice is one line, not two
  if (actor && ['like', 'follow', 'friend'].includes(kind)) run('DELETE FROM notes WHERE user=? AND kind=? AND actor=? AND link=?', to, kind, actor, link);
  const id = run('INSERT INTO notes(user,kind,actor,title,body,link,created_at) VALUES(?,?,?,?,?,?,?)', to, kind, actor, title, body, link, now()).lastInsertRowid;
  const g = GROUP[kind], p = prefs(u).notify;
  emit(to, 'note', { note: { id: Number(id), kind, actor: actor ? cardOf(actor) : null, title, body, link, at: now(), read: false }, unread: unread(to) });
  if (!silent && !online(to) && (!g || p[g])) push(to, { title: actor ? cardOf(actor).name : 'BLINKCHAT', body: title + (body && !actor ? '\n' + body : ''), link, tag: kind + (actor || '') });
}
export const unread = (id) => val('SELECT COUNT(*) FROM notes WHERE user=? AND read_at IS NULL', id);
export function list(id, before = Number.MAX_SAFE_INTEGER) {
  return all('SELECT * FROM notes WHERE user=? AND id<? ORDER BY id DESC LIMIT 40', id, before)
    .map((n) => ({ id: n.id, kind: n.kind, actor: n.actor ? cardOf(n.actor) : null, title: n.title, body: n.body, link: n.link, at: n.created_at, read: !!n.read_at }));
}
