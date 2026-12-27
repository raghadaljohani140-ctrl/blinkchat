// «لمّة بلينك» in the app and in the panel. What it is and who may see what is in lib/lamma.js
import { all, count, one, run, val } from '../db.js';
import { DAY, HOUR, MIN, bad, dayOf, denied, fail, int, notFound, now, text } from '../lib/util.js';
import { DEL, GET, PATCH, POST } from '../lib/http.js';
import { blocked, card, user } from '../lib/people.js';
import { emit } from '../lib/live.js';
import { note } from '../lib/notify.js';
import { S } from '../lib/settings.js';
import * as media from '../lib/media.js';
import { dm, member, memberIds, post } from '../lib/chat.js';
import { find as findSound, soundView } from '../lib/sounds.js';
import { fxRule } from './chats.js';
import { say } from '../lib/lang.js';
import { CODE, begin, call, codeOf, drop, enter, erase, find, fresh, friendsOf, full, inside, leave, light, list, open, openDue, seat, shots, told, view } from '../lib/lamma.js';

export const lammaTime = () => openDue(); // every minute (jobs.js)
const F = { flag: 'lamma' }, id = (c) => int(c.params.id, 1, 1e12), gone = 'اللمّة غير موجودة';
const at = (c) => { const l = fresh(find(id(c))), p = l && seat(l.id, c.me); if (!p) notFound(gone); return { l, p }; }, mineIn = (c) => { const x = at(c); if (x.p.state !== 'in') denied('ادخل اللمّة أولًا'); return x; }, owned = (c) => { const x = mineIn(c); if (x.l.owner !== c.me) denied('هذا متاح لصاحب اللمّة فقط'); return x; };
const whenRule = (v) => { const t = int(v, 0, 1e15), from = now(); if (t < from + MIN) bad('اختر وقتًا قادمًا'); if (t > from + S().lamma.days * DAY) bad(`أبعد وقت ${S().lamma.days} يومًا`); return t; }, nameRule = (v) => text(v, 40, { min: 1, name: 'اسم اللمّة' });
const heard = (id, c) => { const s = id && one("SELECT * FROM sounds WHERE id=? AND state='live'", id); return s ? soundView(s, c.me) : undefined; }, under = (l, c) => { if (!l.opened) return {}; const id = light(l); return { sound: heard(id, c), beat: id === l.sound ? undefined : heard(l.sound, c) }; }, whole = (l, c) => ({ lamma: { ...view(l, c.me, true), ...under(l, c) } }); // sound: under the mini vlog; beat: under the one like a cinema's, where that is another

GET('/api/lamma', F, (c) => ({ list: list(c.me), days: S().lamma.days }));
POST('/api/lamma', { ...F, limit: [20, 3600] }, (c) => { if (val('SELECT COUNT(*) FROM lammas WHERE owner=? AND opened IS NULL', c.me) >= 10) bad('لديك 10 لمّات لم تُفتح بعد'); const l = begin(c.me, { name: nameRule(c.body.name), opens: whenRule(c.body.opens), shut: !!c.body.shut }); ask_(c, l); return whole(l, c); });
// by its code: what it is, before one goes in. Once it has opened, the code brings nobody in any more
const coded = (v, me) => { const k = codeOf(v), l = CODE.test(k) ? fresh(one('SELECT * FROM lammas WHERE code=?', k)) : null; if (!l || blocked(l.owner, me) || (l.opened && !seat(l.id, me))) notFound(l?.opened ? 'فُتحت اللمّة وأُغلق الدخول' : 'الرمز غير صحيح'); return l; };
GET('/api/lamma/code/:code', { ...F, limit: [60, 600] }, (c) => ({ lamma: view(coded(c.params.code, c.me), c.me) }));
const goIn = (c, l) => { if (seat(l.id, c.me)?.state !== 'in') { if (full(l)) fail(409, 'full', `اكتملت اللمّة (${S().lamma.people})`); enter(l, c.user); } return whole(find(l.id), c); };
POST('/api/lamma/join', { ...F, limit: [30, 600] }, (c) => goIn(c, coded(c.body.code, c.me)));
POST('/api/lamma/:id/in', F, (c) => goIn(c, at(c).l)); // called by name
GET('/api/lamma/:id', F, (c) => { const { l, p } = at(c); return p.state === 'in' ? whole(l, c) : { lamma: view(l, c.me) }; });
PATCH('/api/lamma/:id', F, (c) => {
  const { l } = owned(c), b = c.body; if ('name' in b) run('UPDATE lammas SET name=? WHERE id=?', nameRule(b.name), l.id); if ('shut' in b) { if (l.opened && !b.shut && l.shut) bad('دخلها الجميع على أنها دون حفظ ولا نشر'); run('UPDATE lammas SET shut=? WHERE id=?', b.shut ? 1 : 0, l.id); }
  if ('opens' in b) { if (l.opened) bad('فُتحت اللمّة'); run('UPDATE lammas SET opens=? WHERE id=?', whenRule(b.opens), l.id); } if ('sound' in b) run('UPDATE lammas SET sound=?, tuned=1 WHERE id=?', b.sound ? findSound(b.sound, c.me, c.user).id : null, l.id); told(l.id, 'edit'); return whole(find(l.id), c);
});
POST('/api/lamma/:id/open', F, (c) => { const { l } = owned(c); if (!l.opened && !shots(l.id)) bad('لا توجد فيها لقطات بعد'); return whole(open(l), c); });
// who else is there: friends, or whoever is in one of my groups. The call comes into the chat, and stands in their list of gatherings
function ask_(c, l) {
  const meta = { id: l.id, name: l.name, opens: l.opens, code: l.opened ? undefined : l.code }, to = call(l, c.me, friendsOf(c.me, c.body.users)); let n = to.length; for (const u of to) post(dm(c.me, u), c.me, { kind: 'lamma', body: l.name, meta });
  for (const g of (Array.isArray(c.body.chats) ? c.body.chats : []).map(Number).slice(0, 20)) { if (!Number.isInteger(g) || !member(g, c.me) || one('SELECT kind FROM convs WHERE id=?', g)?.kind !== 'group') continue; const more = call(l, c.me, memberIds(g)); if (!more.length) continue; n += more.length; post(g, c.me, { kind: 'lamma', body: l.name, meta }); } return n;
}
POST('/api/lamma/:id/ask', { ...F, limit: [60, 600] }, (c) => { const { l } = mineIn(c), sent = ask_(c, l); if (!sent) bad('جميعهم داخلها أو وصلتهم الدعوة'); return { sent }; });
POST('/api/lamma/:id/seen', F, (c) => { const { l } = mineIn(c); if (l.opened) run('UPDATE lamma_people SET seen=COALESCE(seen,?) WHERE lamma=? AND user=?', now(), l.id, c.me); return { ok: true }; });
// a picture was taken of the screen, or it is being filmed, in one that nothing is to leave (peek.js): everybody in it is told who it was
POST('/api/lamma/:id/shot', { ...F, limit: [20, 600] }, (c) => { const { l } = mineIn(c); if (l.shut && l.opened) for (const u of inside(l.id)) if (u !== c.me) note(u, 'lamma', { actor: c.me, title: `${c.user.name} ${c.body.film ? 'يسجّل الشاشة' : 'التقط صورة للشاشة'}`, body: `في لمّة «${l.name}»`, link: `/lamma/${l.id}` }); return { ok: true }; });
// what somebody took. It may come late, from a place without a network: what counts is when it was taken. As long as the gathering is shut the answer says no more than that it is there
POST('/api/lamma/:id/shots', { ...F, limit: [300, 3600] }, (c) => {
  const { l } = mineIn(c), t = int(c.body.at, l.created_at, now(), now()), cid = text(c.body.cid, 40, { min: 4, name: 'اللقطة' }), had = one('SELECT id FROM lamma_shots WHERE lamma=? AND user=? AND cid=?', l.id, c.me, cid); if (had) return { id: had.id, again: true };
  if (l.opened && (t > l.opened || now() - l.opened > 7 * DAY)) fail(409, 'opened', 'فُتحت اللمّة، ولم تعد تستقبل لقطات'); if (val('SELECT COUNT(*) FROM lamma_shots WHERE lamma=? AND user=?', l.id, c.me) >= S().lamma.shots) fail(409, 'enough', `وصلت إلى حدك: ${S().lamma.shots} لقطة`);
  const m = media.take(c, c.body.media, ['image', 'video']), o = media.take(c, c.body.overlay, ['image'], { optional: true }); if (m.kind === 'video' && m.secs > 61) bad('المقطع طويل، أقصى مدة دقيقة'); const n = Number(run('INSERT INTO lamma_shots(lamma,user,media,overlay,fx,cid,at,created_at) VALUES(?,?,?,?,?,?,?,?)', l.id, c.me, m.id, o?.id || null, fxRule(c.user, c.body.fx), cid, t, now()).lastInsertRowid);
  media.link(m.id, 'lamma', n); if (o) media.link(o.id, 'lamma', n); count('lamma_shot', 1, dayOf()); told(l.id, 'shot', { n: shots(l.id), user: { id: c.me } }); return { id: n };
});
DEL('/api/lamma/:id/shots/:shot', F, (c) => { const { l } = mineIn(c), s = one('SELECT * FROM lamma_shots WHERE id=? AND lamma=?', int(c.params.shot, 1, 1e12), l.id); if (!s || (s.user !== c.me && !(l.opened && l.owner === c.me))) notFound('اللقطة غير موجودة'); drop(s); told(l.id, 'shot', { n: shots(l.id) }); return { ok: true }; });
DEL('/api/lamma/:id/people/:user', F, (c) => { const { l, p } = at(c), who = int(c.params.user, 1, 1e12); if (who === c.me) { if (p.state === 'in') leave(l, c.me); else run('DELETE FROM lamma_people WHERE lamma=? AND user=?', l.id, c.me); return { ok: true }; } if (l.owner !== c.me) denied('هذا متاح لصاحب اللمّة فقط'); if (!seat(l.id, who)) notFound(); leave(l, who); emit(who, 'lamma', { id: l.id, what: 'gone' }); return { ok: true }; });
DEL('/api/lamma/:id', F, (c) => { erase(owned(c).l); return { ok: true }; });

/** Whose link it is, for somebody who has no account yet (door.js). */
export function lammaDoor(code) { const k = codeOf(code), l = S().flags.lamma && CODE.test(k) ? fresh(one('SELECT * FROM lammas WHERE code=?', k)) : null, u = l && !l.opened && user(l.owner); return u?.state === 'active' ? { kind: 'lamma', user: card(u), lamma: { name: l.name, opens: l.opens, size: inside(l.id).length }, text: say(`${u.name} يدعوك. صوّروا معًا، وتُفتح لكم جميعًا مرة واحدة`) } : null; }

// ---- the panel: how much it is used, and how many people it has brought. Never what is in one
const since = (name, days) => val('SELECT COALESCE(SUM(n),0) FROM counters WHERE name=? AND day>?', name, dayOf() - days);
GET('/api/admin/lamma', { admin: 'content' }, () => ({
  on: S().flags.lamma, set: S().lamma, now: val('SELECT COUNT(*) FROM lammas WHERE opened IS NULL'), all: val('SELECT COUNT(*) FROM lammas'), people: val("SELECT COUNT(DISTINCT user) FROM lamma_people WHERE state='in'"), shots: val('SELECT COUNT(*) FROM lamma_shots'), size: Math.round(val("SELECT COALESCE(AVG(n),0) FROM (SELECT COUNT(*) AS n FROM lamma_people WHERE state='in' GROUP BY lamma)") * 10) / 10,
  bytes: val("SELECT COALESCE(SUM(size),0) FROM media WHERE id IN (SELECT media FROM media_refs WHERE scope='lamma')"), month: { made: since('lamma', 30), shots: since('lamma_shot', 30), fresh: since('lamma_new', 30) }, days: all("SELECT day, SUM(CASE WHEN name='lamma' THEN n ELSE 0 END) AS made, SUM(CASE WHEN name='lamma_new' THEN n ELSE 0 END) AS fresh FROM counters WHERE name IN ('lamma','lamma_new') AND day>? GROUP BY day ORDER BY day", dayOf() - 30),
}));
