// Everything public, read once for everybody. Whoever opens Explore is served from here, so that a thousand people who open it in the same moment cost one look
// at the table and not a thousand. It is read again after some seconds, and at once when something is published, taken away or meant for fewer people.
import { all } from '../db.js';
import { cfg } from '../config.js';
import { DAY } from './util.js';

let rows = [], best = [], order = [], at = 0;
export const stale = () => { at = 0; };
function read(t) {
  if (at && t - at < cfg.poolMs && t >= at) return; at = t;
  rows = all(`SELECT s.id, s.user, s.kind, s.place, s.created_at AS at, s.expires_at AS until, s.views, s.likes, s.boosted_until AS boost, s.plays, s.stayed, (SELECT city FROM users u WHERE u.id=s.user) AS city,
      s.likes*3 + s.comments*4 + s.shares*5 + (s.reposts - EXISTS (SELECT 1 FROM reposts o WHERE o.story=s.id AND o.user=s.user))*5 AS warm
    FROM stories s WHERE s.audience='public' AND s.state='live' AND (s.expires_at IS NULL OR s.expires_at>?) ORDER BY s.id DESC LIMIT 4000`, t);
  // the trend: each view more lifts a blink up. What went out in the last seven days comes first, and what somebody has pinned long ago after it
  const old = (r) => r.at <= t - 7 * DAY; order = [...rows].sort((a, b) => old(a) - old(b) || b.views - a.views || b.likes - a.likes || b.id - a.id); best = order.filter((r) => !old(r)).slice(0, 60).map((r) => r.id);
}
export const pool = (t) => { read(t); return rows; };                 // the newest first
export const trend = (t) => { read(t); return order; };                // the most watched first
export const mostWatched = (t) => { read(t); return best; };          // of the last seven days, as numbers
