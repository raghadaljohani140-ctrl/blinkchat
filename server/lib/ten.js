// The ten most watched people of the last seven days, today included: what others watched of theirs, wherever it went: «بلينك», «عام», friends, and the snaps they sent
// (each counts once for each person who opened it). When a day in Riyadh is over it is written down who held which place. Whoever holds the same place the next day has a
// flame there, with the number of days in a row; it goes out when somebody else takes the place, and that one begins with the first day. Everybody sees these places, so
// whoever keeps their page closed is not among them.
import { all, run, tx, val } from '../db.js';
import { cfg } from '../config.js';
import { host } from './host.js';
import { dayOf } from './util.js';

const WEEK = 7, PLACES = 10; let memo = null;
/** Somebody watched something of this person for the first time. */
export const watched = (user, day = dayOf()) => run('INSERT INTO ten_views(day,user,n) VALUES(?,?,1) ON CONFLICT(day,user) DO UPDATE SET n=n+1', day, user);
/** What the team takes down brings nobody a place: what it was watched is taken off again. */
const off = (user, rows) => { for (const r of rows) run('UPDATE ten_views SET n=MAX(0,n-?) WHERE day=? AND user=?', r.n, r.day, user); memo = null; };
export const unwatched = (s) => off(s.user, all('SELECT (first_at+10800000)/86400000 AS day, COUNT(*) AS n FROM story_views WHERE story=? AND user<>? GROUP BY 1', s.id, s.user));
export const unopened = (m) => off(m.sender, all('SELECT (opened_at+10800000)/86400000 AS day, COUNT(*) AS n FROM snap_views WHERE msg=? AND user<>? AND opened_at IS NOT NULL GROUP BY 1', m.id, m.sender));
const held = (day) => new Map(all('SELECT place, user, days FROM ten_held WHERE day=? AND place>0', day).map((r) => [r.place, r]));
function places(day) { // an even count takes nobody's place away: whoever stood higher the evening before stays there
  const was = held(day - 1), rows = all(`SELECT v.user, SUM(v.n) AS n FROM ten_views v JOIN users u ON u.id=v.user LEFT JOIN ten_held h ON h.day=?1-1 AND h.user=v.user AND h.place>0
    WHERE v.day>?1-${WEEK} AND v.day<=?1 AND u.state='active' AND u.open=1 AND u.id<>?2 GROUP BY v.user HAVING SUM(v.n)>0 ORDER BY 2 DESC, COALESCE(MIN(h.place),99), v.user LIMIT ${PLACES}`, day, host());
  return rows.map((r, i) => { const w = was.get(i + 1); return { place: i + 1, user: r.user, n: r.n, days: w?.user === r.user ? w.days + 1 : 1 }; });
}
// every day that has ended since the last time, one after the other, because each builds on the one before it. Place 0 only says that the day has been closed
function close(today) {
  const last = val('SELECT MAX(day) FROM ten_held') ?? today - 1; if (last >= today - 1) return;
  tx(() => { for (let d = Math.max(last + 1, today - 2 * WEEK); d < today; d++) { run('INSERT OR REPLACE INTO ten_held(day,place,user,days,n) VALUES(?,0,0,0,0)', d); for (const p of places(d)) run('INSERT OR REPLACE INTO ten_held(day,place,user,days,n) VALUES(?,?,?,?,?)', d, p.place, p.user, p.days, p.n); } });
}
/** The places as they stand now. One look serves everybody who asks in the same seconds, and the longer the looking took the longer it is good for. */
export function ten(t = Date.now()) {
  const day = dayOf(t); if (memo && memo.day === day && t >= memo.at && t < memo.till) return memo.list;
  const from = performance.now(); close(day); const list = places(day); memo = { day, at: t, till: t + cfg.poolMs * Math.max(1, Math.floor((performance.now() - from) / 50)), list }; return list;
}
