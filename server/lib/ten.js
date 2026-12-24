// The ten most watched people of the last seven days, today included: what others watched of theirs on the page «بلينك» (a clip counts once for each person
// who watched it). When a day in Riyadh is over it is written down who held which place. Whoever holds the same place the next day has a flame there, with the
// number of days in a row; it goes out when somebody else takes the place, and that one begins with the first day.
import { all, run, tx, val } from '../db.js';
import { cfg } from '../config.js';
import { host } from './host.js';
import { dayOf } from './util.js';

const WEEK = 7, PLACES = 10; let memo = null;
/** Somebody watched a clip of this person for the first time. */
export const watched = (user, day = dayOf()) => run('INSERT INTO ten_views(day,user,n) VALUES(?,?,1) ON CONFLICT(day,user) DO UPDATE SET n=n+1', day, user);
/** A clip that the team takes down brings nobody a place: what it was watched is taken off again. */
export function unwatched(s) { if (s.audience === 'public') for (const r of all('SELECT (first_at+10800000)/86400000 AS day, COUNT(*) AS n FROM story_views WHERE story=? AND user<>? GROUP BY 1', s.id, s.user)) run('UPDATE ten_views SET n=MAX(0,n-?) WHERE day=? AND user=?', r.n, r.day, s.user); memo = null; }
const held = (day) => new Map(all('SELECT place, user, days FROM ten_held WHERE day=? AND place>0', day).map((r) => [r.place, r]));
function places(day) {
  const was = held(day - 1), stood = new Map([...was.values()].map((r) => [r.user, r.place])), at = (u) => stood.get(u) || 99; // an even count takes nobody's place away
  return all(`SELECT v.user, SUM(v.n) AS n FROM ten_views v JOIN users u ON u.id=v.user WHERE v.day>? AND v.day<=? AND u.state='active' AND u.open=1 AND u.id<>? GROUP BY v.user HAVING SUM(v.n)>0`, day - WEEK, day, host())
    .sort((a, b) => b.n - a.n || at(a.user) - at(b.user) || a.user - b.user).slice(0, PLACES)
    .map((r, i) => { const w = was.get(i + 1); return { place: i + 1, user: r.user, n: r.n, days: w?.user === r.user ? w.days + 1 : 1 }; });
}
// every day that has ended since the last time, one after the other, because each builds on the one before it. Place 0 only says that the day has been closed
function close(today) {
  const last = val('SELECT MAX(day) FROM ten_held') ?? today - 1; if (last >= today - 1) return;
  tx(() => { for (let d = Math.max(last + 1, today - 2 * WEEK); d < today; d++) { run('INSERT OR REPLACE INTO ten_held(day,place,user,days,n) VALUES(?,0,0,0,0)', d); for (const p of places(d)) run('INSERT OR REPLACE INTO ten_held(day,place,user,days,n) VALUES(?,?,?,?,?)', d, p.place, p.user, p.days, p.n); } });
}
export function ten(t = Date.now()) {
  const day = dayOf(t); if (memo && memo.day === day && t >= memo.at && t - memo.at < cfg.poolMs) return memo.list; // one look at the table serves everybody who comes in the same seconds
  close(day); memo = { day, at: t, list: places(day) }; return memo.list;
}
