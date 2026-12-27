// Comments under a blink. An answer hangs under the comment it answers (one level deep), and both can be liked.
import { all, marks, one, run, val } from '../db.js';
import { blocked, blockedIds, card, user } from './people.js';

export const recount = (story) => run('UPDATE stories SET comments=(SELECT COUNT(*) FROM story_comments WHERE story=?1 AND held=0) WHERE id=?1', story); // held: not looked at yet, or kept back (guard.js): only whoever wrote it sees it
export function dropComment(id) { const x = one('SELECT * FROM story_comments WHERE id=?', id); if (!x) return; run("UPDATE checks SET state='old', held=0 WHERE kind='comment' AND ref=? AND state IN ('wait','doubt','stop')", id); run('DELETE FROM story_comments WHERE id=?', id); recount(x.story); } // its answers go with it
// is there something under it that I have not looked at? (the red point on the bubble)
export const fresh = (story, me) => !!one('SELECT 1 FROM story_comments WHERE story=?1 AND user<>?2 AND held=0 AND id>COALESCE((SELECT last FROM talk_seen WHERE story=?1 AND user=?2),0) LIMIT 1', story, me);
export const looked = (story, me) => { const last = val('SELECT MAX(id) FROM story_comments WHERE story=?', story); if (last) run('INSERT INTO talk_seen(story,user,last) VALUES(?,?,?) ON CONFLICT(story,user) DO UPDATE SET last=excluded.last', story, me, last); };
export const view = (x, me, host) => ({ id: x.id, user: card(user(x.user)), body: x.body, at: x.created_at, top: !!x.priority || undefined, mine: x.user === me || undefined, host: x.user === host || undefined, to: x.parent || undefined, likes: x.likes, liked: !!one('SELECT 1 FROM comment_likes WHERE comment=? AND user=?', x.id, me) || undefined, replies: x.replies || undefined });
export function talk(s, me, off, n) { // the ones people liked come first; whoever I blocked, or who blocked me, is not there
  const out = blockedIds(me), no = out.length ? `AND user NOT IN (${marks(out)})` : '', my = Number(me) || 0;
  return all(`SELECT *, (SELECT COUNT(*) FROM story_comments r WHERE r.parent=x.id AND (r.held=0 OR r.user=${my}) ${no.replace('user', 'r.user')}) AS replies FROM story_comments x WHERE x.story=? AND x.parent IS NULL AND (x.held=0 OR x.user=${my}) ${no.replace('user', 'x.user')} ORDER BY x.priority DESC, x.likes DESC, x.id DESC LIMIT ? OFFSET ?`, ...out, s.id, ...out, n, off).map((x) => view(x, me, s.user));
}
export const answers = (x, me, host) => all('SELECT * FROM story_comments WHERE parent=? ORDER BY id LIMIT 300', x.id).filter((r) => !blocked(me, r.user) && (!r.held || r.user === me)).map((r) => view(r, me, host));
// @names in a comment: who they are
export const named = (body) => [...new Set([...String(body).matchAll(/@([a-z0-9._]{1,24})/gi)].map((m) => m[1].toLowerCase().replace(/[._]+$/, '')))].slice(0, 8).map((k) => one("SELECT * FROM users WHERE ukey=? AND state='active'", k)).filter(Boolean);
