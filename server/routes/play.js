// The games on the camera (web/src/app/play.jsx): the best number of each, and daring a friend, whose answer is written into the same message
import { one, run, val } from '../db.js';
import { bad, int, json, notFound, now } from '../lib/util.js';
import { GET, POST } from '../lib/http.js';
import { emit } from '../lib/live.js';
import { user } from '../lib/people.js';
import { push } from '../lib/push.js';
import { member, memberIds, post, view } from '../lib/chat.js';
import { targets } from './chats.js';
import { used } from '../lib/looks.js';
import { langOf, say } from '../lib/lang.js';

const PLAYS = { pour: 'لا يفيض', race: 'السباق', dune: 'سباق الكثبان', goal: 'ضربات الجزاء', kick: 'تنطيط الكرة', hoop: 'السلة', slice: 'القطّاعة', tower: 'البرج', pop: 'البالونات', memo: 'الذاكرة', light: 'الإشارة', blink: 'لا ترمش' }, F = { flag: 'play', limit: [120, 600] }, MOST = 9999;
const game = (c) => (Object.hasOwn(PLAYS, c.params.k) ? c.params.k : notFound('اللعبة غير موجودة')), number = (c) => int(c.body.n, 0, MOST);
const keep = (me, k, n) => { const was = val('SELECT best FROM plays WHERE user=? AND game=?', me, k) || 0; if (n > was) run('INSERT INTO plays(user,game,best,at) VALUES(?,?,?,?) ON CONFLICT(user,game) DO UPDATE SET best=excluded.best, at=excluded.at', me, k, n, now()); return { best: Math.max(n, was), record: n > was }; };

GET('/api/play/:k', { flag: 'play' }, (c) => ({ best: val('SELECT best FROM plays WHERE user=? AND game=?', c.me, game(c)) || 0 }));
POST('/api/play/:k', F, (c) => keep(c.me, game(c), number(c)));
POST('/api/play/:k/dare', { flag: 'play', limit: [40, 600] }, (c) => {
  const k = game(c), n = number(c); keep(c.me, k, n); let sent = 0; for (const id of targets(c)) { post(id, c.me, { kind: 'game', meta: { g: 'dare', k, name: PLAYS[k], by: c.me, n, res: {} } }); sent++; }
  if (!sent) bad('اختر من تتحدى'); return { sent };
});
// the answer to a dare: the first try counts, as it did for whoever dared
POST('/api/games/:id/score', F, (c) => {
  const m = one('SELECT * FROM messages WHERE id=? AND deleted=0', int(c.params.id, 1, 1e15)), x = m && member(m.conv, c.me); if (!x || m.id <= x.cleared_id || m.kind !== 'game') notFound('الرسالة غير موجودة');
  const g = json(m.meta, {}), n = number(c); if (g.g !== 'dare') notFound(); if (!Object.hasOwn(PLAYS, g.k)) bad('هذه اللعبة لم تعد موجودة'); const kept = keep(c.me, g.k, n); if (g.by === c.me || g.res[c.me] !== undefined) return { ...kept, g };
  g.res[c.me] = n; run('UPDATE messages SET meta=? WHERE id=?', JSON.stringify(g), m.id); const now_ = one('SELECT * FROM messages WHERE id=?', m.id); for (const u of memberIds(m.conv)) emit(u, 'upd', { conv: m.conv, msg: view(now_, u) });
  push(g.by, { title: c.user.name, body: say(n > g.n ? `غلبك في «${PLAYS[g.k]}»: ${n} مقابل ${g.n}` : `لعب تحديك في «${PLAYS[g.k]}» وحقق ${n}`, langOf(user(g.by))), link: `/c/${m.conv}`, tag: 'dare' + m.id });
  return { ...kept, g };
});
// a picture or a film with a face filter on it was sent
POST('/api/looks', { flag: 'faces', limit: [120, 3600] }, (c) => { const k = String(c.body.k || ''); if (!/^[a-z][a-z0-9]{1,15}$/.test(k)) bad('الفلتر غير معروف'); used(c.me, k); return { ok: true }; });
