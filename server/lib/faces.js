// What of an account everybody sees, and lib/guard.js therefore looks at: the name, the words about oneself, the picture and the cover. It is there at once; what is
// plainly not allowed is taken away again afterwards, and comes back when the team says so. A username is never changed by itself: the team sees it in the panel
import { one, run } from '../db.js';
import { fold } from './util.js';
import * as guard from './guard.js';
import * as media from './media.js';
import { note } from './notify.js';
import { emit } from './live.js';
import { user } from './people.js';

const WORDS = { name: ['الاسم', 'the name of an account', 'اسمك'], bio: ['النبذة', 'what somebody says about themselves', 'نبذتك'], status: ['الحالة', 'the status of somebody', 'حالتك'], username: ['اليوزر', 'a username', ''] }, NONE = 'مستخدم بلينك';
const set = (k, v, id) => { run(`UPDATE users SET ${k}=? WHERE id=?`, v, id); if (k === 'name') run('UPDATE users SET search=? WHERE id=?', fold(`${v} ${user(id).username}`), id); emit(id, 'me', {}); };
const said = (r, what) => ({ title: `أزلنا ${what} لمخالفته الشروط`, body: `السبب: ${guard.CATS[r.cat]}. إذا رأيت أن هناك خطأ فتواصل مع فريق بلينك.`, link: '/editme' });
for (const [k, [, hint, what]] of Object.entries(WORDS)) guard.teach(k, {
  never: k === 'username',
  read: (r, w) => { const u = one('SELECT * FROM users WHERE id=?', r.ref); return u && u.state !== 'deleted' && u[k] === w.text ? { text: w.text, hint } : null; }, // it has been changed since: the newer one has a check of its own
  hide(r, w) { if (user(r.ref)?.[k] !== w.text) return; set(k, k === 'name' ? NONE : '', r.ref); note(r.ref, 'system', said(r, what)); },
  show(r, w, team) { if (team && k !== 'username' && user(r.ref)?.[k] === (k === 'name' ? NONE : '')) set(k, w.text, r.ref); },
  drop(r, w) { if (k !== 'username' && user(r.ref)?.[k] === w.text) { set(k, k === 'name' ? NONE : '', r.ref); note(r.ref, 'system', said(r, what)); } },
});
for (const [k, hint, what] of [['avatar', 'The picture of an account.', 'صورة حسابك'], ['cover', 'The cover picture of an account.', 'صورة الغلاف']]) guard.teach(k, {
  read: (r, w) => (user(r.ref)?.[k] === w.media ? { pics: [w.media], hint } : null),
  hide(r, w) { if (user(r.ref)?.[k] !== w.media) return; run('UPDATE checks SET held=0 WHERE id=?', r.id); media.unlink(k, r.ref); set(k, null, r.ref); note(r.ref, 'system', said(r, what)); },
  show(r, w, team) { if (team && !user(r.ref)?.[k] && one('SELECT 1 FROM media WHERE id=?', w.media)) { media.relink(w.media, k, r.ref); set(k, w.media, r.ref); } },
  drop(r, w) { if (user(r.ref)?.[k] === w.media) { media.unlink(k, r.ref); set(k, null, r.ref); note(r.ref, 'system', said(r, what)); } },
});
export const LABEL = { ...Object.fromEntries(Object.entries(WORDS).map(([k, v]) => [k, v[0]])), avatar: 'صورة الحساب', cover: 'صورة الغلاف' };
/** u: the account as it was, now: what is new of it */
export function face(u, now) {
  if (u?.demo || u?.account === 'host') return;
  for (const k of Object.keys(WORDS)) if (now[k] && now[k] !== u[k]) guard.look(k, u.id, u.id, { what: { text: now[k] } });
  for (const k of ['avatar', 'cover']) if (now[k] && now[k] !== u[k]) { const id = guard.look(k, u.id, u.id, { what: { media: now[k] } }); if (id) media.link(now[k], 'check', id); } // kept for the team when it is taken away
}
