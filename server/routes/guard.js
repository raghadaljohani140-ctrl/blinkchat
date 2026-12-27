// The panel's side of lib/guard.js: on or off, how much it may spend, what waits for a decision, and what was kept back.
import { all, one, val } from '../db.js';
import { bad, int, json, notFound, num, oneOf, text } from '../lib/util.js';
import { GET, POST } from '../lib/http.js';
import { S, save } from '../lib/settings.js';
import { can } from '../lib/auth.js';
import { card, user } from '../lib/people.js';
import * as guard from '../lib/guard.js';
import { LABEL } from '../lib/faces.js';
import * as media from '../lib/media.js';
import { audit } from './admin.js';

media.allow('check', (u) => can(u, 'content')); // a picture that was taken away stays for whoever has to decide
const KIND = { story: 'مقطع', photo: 'صورة', comment: 'تعليق', ...LABEL }, OUT = "s.state='live' AND (s.audience='public' OR (s.audience='followers' AND s.wide=1)) AND s.user IN (SELECT id FROM users WHERE demo=0)";
const past = () => all(`SELECT s.id, s.user FROM stories s WHERE ${OUT} AND NOT EXISTS (SELECT 1 FROM checks c WHERE c.kind='story' AND c.ref=s.id AND c.state NOT IN ('old','none')) ORDER BY s.id DESC LIMIT 5000`).map((s) => [s.id, s.user]);
const state = (u) => ({ ...S().guard, ready: guard.ready(), may: can(u, 'settings'), past: past().length, ...guard.numbers() });
GET('/api/admin/guard', { admin: 'content' }, (c) => state(c.user));
POST('/api/admin/guard', { admin: 'settings', limit: [60, 600] }, (c) => {
  const b = c.body, out = { ...S().guard }; if ('on' in b) { if (b.on && !guard.ready()) bad('أضف مفتاح Claude أول من «الدعم الفني» ← «الرد الآلي»'); out.on = !!b.on; } if ('hold' in b) out.hold = !!b.hold; if ('day' in b) out.day = num(b.day, 0, 1000, 1);
  save('guard', out); audit(c, 'settings.guard', '', Object.keys(b).join(' ')); return state(c.user);
});
POST('/api/admin/guard/past', { admin: 'settings', limit: [6, 3600] }, (c) => { if (!guard.on()) bad('شغّل الفحص أول'); const n = guard.old('story', past()); audit(c, 'guard.past', '', String(n)); return { n, ...state(c.user) }; });
GET('/api/admin/checks', { admin: 'content' }, (c) => {
  const f = oneOf(c.query.f || '', ['', 'stop', 'all'], ''), off = int(c.query.off, 0, 1e6, 0), w = f === 'stop' ? "state='stop'" : f === 'all' ? "state NOT IN ('old','wait')" : "(state='doubt' OR (state='stop' AND asked=1))";
  const l = all(`SELECT * FROM checks WHERE kind<>'report' AND ${w} ORDER BY ${f ? 'id DESC' : "cat='self' DESC, id"} LIMIT 31 OFFSET ?`, off), more = l.length > 30; return { more, next: off + 30, list: l.slice(0, 30).map((r) => row(r)) };
});
function row(r) {
  const what = json(r.what, {}), s = r.kind === 'story' && one('SELECT * FROM stories WHERE id=?', r.ref), x = r.kind === 'comment' && one('SELECT * FROM story_comments WHERE id=?', r.ref), m = what.media && media.info(what.media);
  return { id: r.id, what: KIND[s?.kind === 'image' ? 'photo' : r.kind], name: r.kind === 'username' || undefined, state: r.state, cat: guard.CATS[r.cat], close: ['sex', 'child', 'violence', 'refused'].includes(r.cat) || undefined, self: r.cat === 'self' || undefined, why: r.why, at: r.at, held: !!r.held, asked: !!r.asked, by: r.by ? user(r.by)?.name : undefined, user: card(user(r.user)),
    gone: ((r.kind === 'story' && !s) || (r.kind === 'comment' && !x)) || undefined, story: s ? { id: s.id, media: media.info(s.media), fx: s.fx || undefined, overlay: s.overlay || undefined, caption: s.caption || undefined } : undefined, text: what.text || x?.body || undefined, pic: m || undefined };
}
POST('/api/admin/checks/:id', { admin: 'content' }, (c) => {
  const act = oneOf(c.body.action, ['pass', 'drop']), why = text(c.body.why, 200) || 'مخالفة شروط الاستخدام', r = guard.decide(int(c.params.id, 1, 1e12), act, c.me, why); if (!r) notFound('تمت مراجعته'); audit(c, 'check.' + act, r.id, `${r.kind} ${r.ref} ${r.cat}`); return { ok: true };
});
