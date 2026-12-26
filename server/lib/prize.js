// «بلينكات الشهر»: a few cards of gold, silver and bronze are hidden in a round, each behind an hour that chance has picked and nobody knows, not even the owner. People post as always. The first
// clip after that hour which may have it is shown to the owner; when he says yes it wears its frame from one moment to the next, everybody finds it in «بلينك», and its maker is told what
// he has won. A round needs the licence that the law here asks for before prizes are drawn. Money in halalas.
import crypto from 'node:crypto';
import { all, one, run, tx, val } from '../db.js';
import { DAY, HOUR, ageFrom, dayOf, now } from './util.js';
import { S } from './settings.js';

export const KINDS = ['gold', 'silver', 'bronze'], NAMES = { gold: 'الذهبية', silver: 'الفضية', bronze: 'البرونزية' };
export const LONGEST = 50, CLAIM = 5; // days: a round, so that with the handing over it stays within the sixty the ministry allows; and how long somebody has to say where the money goes
const FRESH = 7 * DAY; // how old an account has to be
/** The round that runs or is about to. */
export const round = () => one("SELECT * FROM prize_rounds WHERE state='on' ORDER BY id DESC LIMIT 1");
export const isOn = (r = round(), t = now()) => !!r && t >= r.starts && t < r.ends;
// an hour somewhere between two moments; the last part of a round is left out, so that a clip still comes after it
const hour = (from, to) => { const end = Math.max(from + 6e4, to - Math.min(36 * HOUR, (to - from) / 4)); return from + crypto.randomInt(0, Math.min(2 ** 47, Math.max(1, Math.floor(end - from)))); };
/** cards: { gold: { n, sum }, … } with sums in halalas. */
export function open(licence, starts, ends, cards) {
  return tx(() => { const id = Number(run("INSERT INTO prize_rounds(licence,starts,ends,state,created_at) VALUES(?,?,?,'on',?)", licence, starts, ends, now()).lastInsertRowid); for (const k of KINDS) for (let i = 0; i < cards[k].n; i++) run("INSERT INTO prize_cards(round,kind,amount,at,state) VALUES(?,?,?,?,'hidden')", id, k, cards[k].sum, hour(Math.max(starts, now()), ends)); return id; });
}
/** Who may have a card for this clip. Everything a machine can say; whether it is any good is for the owner to see. */
function may(s, c) {
  const u = one('SELECT * FROM users WHERE id=?', s.user); if (!u || u.state !== 'active' || u.demo || u.admin_role || !u.open || u.created_at > s.created_at - FRESH || (ageFrom(u.birth) ?? 0) < 18) return false;
  if (one("SELECT 1 FROM prize_cards WHERE round=? AND state<>'hidden' AND id<>? AND (user=? OR user IN (SELECT q.user FROM phones p JOIN phones q ON q.id=p.id WHERE p.user=?))", c.round, c.id, s.user, s.user)) return false; // once in a round, and once for a phone
  if (one('SELECT 1 FROM phones p JOIN phones q ON q.id=p.id JOIN users a ON a.id=q.user WHERE p.user=? AND a.admin_role IS NOT NULL', s.user) || one('SELECT 1 FROM phones p JOIN barred b ON b.id=p.id WHERE p.user=?', s.user)) return false; // the team's own phones, and those of who was shut out for cheating
  return !one("SELECT 1 FROM earners WHERE user=? AND state='out'", s.user) && !one("SELECT 1 FROM strikes WHERE user=? AND kind='down' AND at>?", s.user, now() - 30 * DAY);
}
/** A clip has gone up. The first one of a person in a day takes part, whatever becomes of it: who sends a hundred, or deletes and sends again, has no more luck than who sends one. */
export function enter(s, t = now()) { const r = round(); if (isOn(r, t) && s.audience === 'public' && (s.kind === 'video' || S().blink.photos)) run('INSERT OR IGNORE INTO prize_entries(story,round,user,day,at) VALUES(?,?,?,?,?)', s.id, r.id, s.user, dayOf(t), s.created_at); }
const next = (c, r) => all("SELECT s.* FROM prize_entries e JOIN stories s ON s.id=e.story WHERE e.round=? AND e.at>=? AND e.story>? AND s.audience='public' AND s.state='live' ORDER BY e.story LIMIT 500", r.id, c.at, c.skip).find((s) => may(s, c));
/** The cards whose hour has come fall on the first clip after it. → those that have just been found */
export function seek(t = now()) {
  const r = round(), found = []; if (!r || t < r.starts) return found;
  for (const c of all("SELECT * FROM prize_cards WHERE round=? AND state='found' AND story NOT IN (SELECT id FROM stories WHERE audience='public' AND state='live')", r.id)) back(c); // its maker has deleted it in the meantime
  for (const c of all("SELECT * FROM prize_cards WHERE round=? AND state='hidden' AND at<=? ORDER BY at", r.id, t)) { const s = next(c, r); if (!s) continue; run("UPDATE prize_cards SET state='found', story=?, user=?, found_at=? WHERE id=?", s.id, s.user, t, c.id); found.push({ ...c, story: s.id, user: s.user }); }
  return found;
}
/** Not this one: the card goes on to the next clip after it, which may be there already. */
export const back = (c) => run("UPDATE prize_cards SET state='hidden', skip=MAX(skip,COALESCE(story,0)), story=NULL, user=NULL, found_at=NULL, won_at=NULL, holder='', iban='', claimed_at=NULL WHERE id=?", c.id);
/** The owner's yes: from this moment on it wears its frame. */
export const win = (c) => tx(() => { run("UPDATE prize_cards SET state='won', won_at=? WHERE id=?", now(), c.id); run('UPDATE stories SET prize=? WHERE id=?', `${c.kind} ${c.amount}`, c.story); });
export const unframe = (c) => run("UPDATE stories SET prize='' WHERE id=?", c.story);
/** A round whose time is over, and nothing in it waits for the owner any more. Cards that nobody found are gone. */
export function closeRounds(t = now()) {
  const r = round(); if (!r || t < r.ends) return false; if (one("SELECT 1 FROM prize_cards WHERE round=? AND state='found'", r.id)) return false; run("UPDATE prize_cards SET state='none' WHERE round=? AND state='hidden'", r.id); run("UPDATE prize_rounds SET state='over' WHERE id=?", r.id); return true;
}
/** What a clip shows of it. */
export const prizeOf = (s) => { if (!s.prize) return undefined; const [kind, sum] = s.prize.split(' '); return { kind, sum: Number(sum) / 100 }; };
/** The clips that have won in the last days and that this person has not watched since: everybody shall see them. */
export const parade = (me, t = now()) => all("SELECT s.* FROM prize_cards c JOIN stories s ON s.id=c.story LEFT JOIN story_views v ON v.story=s.id AND v.user=? WHERE c.state IN ('won','claimed','paid') AND c.won_at>? AND s.prize<>'' AND s.audience='public' AND s.state='live' AND s.user<>? AND (v.story IS NULL OR (v.last_at<c.won_at AND v.hidden=0)) ORDER BY c.amount DESC, c.won_at LIMIT 6", me, t - 5 * DAY, me);
/** A card that is somebody's: until the money is with them. */
export const cardOf = (id) => one("SELECT * FROM prize_cards WHERE user=? AND state IN ('won','claimed') ORDER BY id DESC LIMIT 1", id);
/** What everybody may know of a round: how many cards there are and which are found, and nothing about the hours. */
export function told(r = round()) {
  if (!r) return undefined; const cards = all('SELECT kind, amount, state FROM prize_cards WHERE round=? ORDER BY amount DESC, id', r.id);
  return { licence: r.licence, from: r.starts, to: r.ends, on: isOn(r), cards: KINDS.map((kind) => { const l = cards.filter((c) => c.kind === kind); return { kind, n: l.length, sum: (l[0]?.amount || 0) / 100, won: l.filter((c) => ['won', 'claimed', 'paid'].includes(c.state)).length }; }).filter((x) => x.n) };
}
export const budget = (r) => val('SELECT COALESCE(SUM(amount),0) FROM prize_cards WHERE round=?', r.id);
