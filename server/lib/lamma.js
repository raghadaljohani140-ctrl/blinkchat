// «لمّة بلينك»: a gathering has one camera, and everybody who is there holds it. What they take is shut away until the hour that was chosen: then it opens for
// all of them at once. Until then everybody sees only what they took themselves, so that a mistake can be found and taken away. Only they see it. A short code brings people in, by a link or a QR code, as long as it is still shut; afterwards only somebody who was called by name.
import crypto from 'node:crypto';
import { all, count, one, run, tx, val } from '../db.js';
import { DAY, dayOf, now } from './util.js';
import { emit } from './live.js';
import { note } from './notify.js';
import { areFriends, blocked, card, user } from './people.js';
import { S } from './settings.js';
import * as media from './media.js';

const LETTERS = '23456789ABCDEFGHJKMNPQRSTUVWXYZ'; // none that is read as another one
export const CODE = /^[2-9A-HJKMNP-Z]{6}$/;
export const codeOf = (v) => String(v ?? '').toUpperCase().replace(/[^0-9A-Z]/g, '');
function newCode() { for (;;) { const c = Array.from({ length: 6 }, () => LETTERS[crypto.randomInt(LETTERS.length)]).join(''); if (!val('SELECT 1 FROM lammas WHERE code=?', c)) return c; } }

export const find = (id) => one('SELECT * FROM lammas WHERE id=?', id);
export const seat = (id, me) => one('SELECT * FROM lamma_people WHERE lamma=? AND user=?', id, me);
export const inside = (id) => all("SELECT user FROM lamma_people WHERE lamma=? AND state='in' ORDER BY at, user", id).map((r) => r.user);
export const shots = (id) => val('SELECT COUNT(*) FROM lamma_shots WHERE lamma=?', id);
export const told = (id, what, more) => emit(inside(id), 'lamma', { id, what, ...more });
const many = (n) => (n === 1 ? 'لقطة واحدة' : n === 2 ? 'لقطتان' : n % 100 >= 3 && n % 100 <= 10 ? `${n} لقطات` : `${n} لقطة`);

/** Its hour has come, or its owner does not want to wait: all of them see it now. */
export function open(l) {
  if (l.opened || !run('UPDATE lammas SET opened=?, sound=COALESCE(sound,?) WHERE id=? AND opened IS NULL', now(), tune(), l.id).changes) return find(l.id);
  const n = shots(l.id); run("DELETE FROM lamma_people WHERE lamma=? AND state='asked'", l.id); if (n) for (const u of inside(l.id)) note(u, 'lamma', { title: `فُتحت لمّة «${l.name}»`, body: many(n), link: `/lamma/${l.id}` }); told(l.id, 'open'); return find(l.id);
}
// under the film: a piece of our own whose beat holds, as the film is cut on it; never a recitation. CUT: for the one like a cinema's; LIGHT: for the mini vlog
const CUT = ['juggernaut', 'movement', 'hitman', 'chance', 'legionnaire', 'glow', 'onfire', 'myfeet', 'boom', 'cantstop', 'chibi', 'sk8', 'hypra', 'ownplace', 'pyramids', 'desertcity', 'nightowl', 'hopehappy'];
const LIGHT = ['nightowl', 'hopehappy', 'mood', 'sugar', 'wallpaper', 'onlyknows', 'colourful', 'carefree', 'lounge', 'shuffle', 'daybird', 'zazie', 'ukulele', 'riley', 'picnic'];
/** What the mini vlog of it is cut on: a light piece, unless somebody has chosen one (tuned): that is heard under both. */
export const light = (l) => { if (!l.sound || l.tuned || !CUT.includes(val('SELECT key FROM sounds WHERE id=?', l.sound))) return l.sound; const a = all(`SELECT id FROM sounds WHERE key IN (${LIGHT.map(() => '?')}) AND state='live' AND open=1 ORDER BY id`, ...LIGHT); return a.length ? a[l.id % a.length].id : l.sound; };
const tune = () => val(`SELECT id FROM sounds WHERE key IN (${CUT.map(() => '?')}) AND state='live' AND open=1 ORDER BY RANDOM() LIMIT 1`, ...CUT) ?? val("SELECT id FROM sounds WHERE key IS NOT NULL AND state='live' AND open=1 AND cat IN ('happy','hype','chill','arabic') AND secs>=8 ORDER BY RANDOM() LIMIT 1") ?? null;
/** One that is looked at after its hour, before the clock below has come round to it, opens there and then. */
export const fresh = (l) => (l && !l.opened && l.opens <= now() ? open(l) : l);
export const openDue = () => { const l = all('SELECT * FROM lammas WHERE opened IS NULL AND opens<=? LIMIT 200', now()); l.forEach(open); return l.length; };

export function begin(me, { name, opens, shut }) {
  return tx(() => { const t = now(), id = Number(run('INSERT INTO lammas(code,name,owner,opens,shut,created_at) VALUES(?,?,?,?,?,?)', newCode(), name, me, opens, shut ? 1 : 0, t).lastInsertRowid); run("INSERT INTO lamma_people(lamma,user,state,at) VALUES(?,?,'in',?)", id, me, t); count('lamma', 1, dayOf()); return find(id); });
}
export const full = (l) => val("SELECT COUNT(*) FROM lamma_people WHERE lamma=? AND state='in'", l.id) >= S().lamma.people;
/** Sits down with the others. by: the code, or the call of a friend. */
export function enter(l, u) {
  const p = seat(l.id, u.id); if (p?.state === 'in') return; const first = now() - u.created_at < DAY && !val("SELECT 1 FROM lamma_people WHERE user=? AND state='in' LIMIT 1", u.id);
  run("INSERT INTO lamma_people(lamma,user,state,at) VALUES(?,?,'in',?) ON CONFLICT(lamma,user) DO UPDATE SET state='in', at=excluded.at", l.id, u.id, now()); if (first && l.owner !== u.id) count('lamma_new', 1, dayOf()); // somebody whom a gathering has brought to the app
  told(l.id, 'in', { user: card(u) });
}
/** Friends are called by name: it stands in their own list from then on. → those who had not been called before */
export function call(l, me, ids) { const out = []; for (const id of new Set(ids)) { const u = user(id); if (id === me || !u || u.state !== 'active' || blocked(id, me) || blocked(id, l.owner) || seat(l.id, id)) continue; run("INSERT INTO lamma_people(lamma,user,state,asker,at) VALUES(?,?,'asked',?,?)", l.id, id, me, now()); emit(id, 'lamma', { id: l.id, what: 'call' }); out.push(id); } return out; }
/** Whoever leaves before it has opened takes along what they took; afterwards it stays with the others. The one who began it hands it on. */
export function leave(l, me) {
  if (!l.opened) for (const s of all('SELECT * FROM lamma_shots WHERE lamma=? AND user=?', l.id, me)) drop(s); run('DELETE FROM lamma_people WHERE lamma=? AND user=?', l.id, me); const rest = inside(l.id);
  if (!rest.length) { erase(l); return; } if (l.owner === me) run('UPDATE lammas SET owner=? WHERE id=?', rest[0], l.id); told(l.id, 'out', { user: { id: me } });
}
export function leaveAll(me) { for (const r of all('SELECT lamma FROM lamma_people WHERE user=?', me)) { const l = find(r.lamma); if (l) leave(l, me); } for (const s of all('SELECT * FROM lamma_shots WHERE user=?', me)) drop(s); }
export function drop(s) { media.unlink('lamma', s.id); run('DELETE FROM lamma_shots WHERE id=?', s.id); }
export function erase(l) { const who = all('SELECT user FROM lamma_people WHERE lamma=?', l.id).map((r) => r.user); for (const s of all('SELECT * FROM lamma_shots WHERE lamma=?', l.id)) drop(s); run('DELETE FROM lammas WHERE id=?', l.id); emit(who, 'lamma', { id: l.id, what: 'gone' }); }

// ---- how it looks to one of them. all_: with everybody and every shot; as long as it is shut, a shot of somebody else is no more than who took it and when
const shotView = (s, me, is) => ({ id: s.id, at: s.at, user: s.user, mine: s.user === me || undefined, ...(is || s.user === me ? { media: media.info(s.media), overlay: s.overlay || undefined, fx: s.fx } : {}) });
export function view(l, me, all_) {
  const p = seat(l.id, me), who = inside(l.id), n = shots(l.id), is = !!l.opened && p?.state === 'in';
  const out = { id: l.id, name: l.name, by: card(user(l.owner)), mine: l.owner === me || undefined, opens: l.opens, opened: l.opened || undefined, shut: !!l.shut || undefined, in: p?.state === 'in', seen: !!p?.seen || undefined, asker: p?.asker ? card(user(p.asker)) : undefined, code: p?.state === 'in' && !l.opened ? l.code : undefined, n, size: who.length, at: l.created_at, day: l.opened && n ? val('SELECT MIN(at) FROM lamma_shots WHERE lamma=?', l.id) : undefined }; // day: when it was, which is not when it opened: that may be after midnight
  if (!all_) { out.people = who.slice(0, 6).map((u) => card(user(u))); if (is) out.face = all('SELECT * FROM lamma_shots WHERE lamma=? ORDER BY RANDOM() LIMIT 5', l.id).map((s) => shotView(s, me, true)); return out; }
  const each = new Map(all('SELECT user, COUNT(*) AS n FROM lamma_shots WHERE lamma=? GROUP BY user', l.id).map((r) => [r.user, r.n])); out.people = who.map((u) => ({ ...card(user(u)), n: each.get(u) || 0 }));
  for (const id of each.keys()) if (!who.includes(id)) (out.gone ||= []).push(card(user(id))); out.left = Math.max(0, S().lamma.shots - (each.get(me) || 0)); out.shots = (is ? all('SELECT * FROM lamma_shots WHERE lamma=? ORDER BY at, id', l.id) : all('SELECT * FROM lamma_shots WHERE lamma=? AND (user=? OR id IN (SELECT id FROM lamma_shots WHERE lamma=? ORDER BY at DESC, id DESC LIMIT 100)) ORDER BY at, id', l.id, me, l.id)).map((s) => shotView(s, me, is)); return out; // shut, a hundred of them stand for all: there is nothing to see on them
}
export const list = (me) => all('SELECT l.* FROM lamma_people p JOIN lammas l ON l.id=p.lamma WHERE p.user=? ORDER BY (l.opened IS NOT NULL), CASE WHEN l.opened IS NULL THEN l.opens ELSE -l.opened END LIMIT 200', me).map((l) => view(fresh(l), me));
export const friendsOf = (me, ids) => (Array.isArray(ids) ? ids : []).map(Number).filter((x) => Number.isInteger(x) && x !== me && areFriends(me, x)).slice(0, 60);


media.allow('lamma', (u, ref) => { const s = one('SELECT lamma,user FROM lamma_shots WHERE id=?', ref), l = s && fresh(find(s.lamma)); return !!l && (!!l.opened || s.user === u.id) && seat(l.id, u.id)?.state === 'in'; });
