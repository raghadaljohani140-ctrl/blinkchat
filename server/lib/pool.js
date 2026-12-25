// What «بلينك» chooses from, and the trend, read once for everybody. Whoever opens Explore is served from here, so that a thousand people who open it in the same moment cost one look
// at the table and not a thousand. It is read again after some seconds, and at once when something is published, taken away or meant for fewer people.
import { all } from '../db.js';
import { cfg } from '../config.js';
import { DAY } from './util.js';

// «بلينك» is a page of its own, and what is sent there goes nowhere else: it is found there and on the page of whoever made it, and stands in nobody's row of stories. Ticked
// together with others it goes to these as well (also: followers, friends or best)
export const ROW = "(audience<>'public' OR also<>'')";
let rows = [], order = [], at = 0;
export const stale = () => { at = 0; };
function read(t) {
  if (at && t - at < cfg.poolMs && t >= at) return; at = t;
  rows = all(`SELECT s.id, s.user, s.kind, s.place, s.created_at AS at, s.expires_at AS until, s.views, s.likes, s.boosted_until AS boost, s.plays, s.stayed, (SELECT city FROM users u WHERE u.id=s.user) AS city,
      s.likes*3 + s.comments*4 + s.shares*5 + (s.reposts - EXISTS (SELECT 1 FROM reposts o WHERE o.story=s.id AND o.user=s.user))*5 AS warm
    FROM stories s WHERE s.audience='public' AND s.state='live' AND (s.expires_at IS NULL OR s.expires_at>?) ORDER BY s.id DESC LIMIT 4000`, t);
  // the trend is made of what went out as «عام», alone or together with «بلينك» (wide = 1), as the owner wants it: each view more lifts a blink up. What went out in the last seven
  // days comes first, and what somebody has pinned long ago after it. What went out in «بلينك» alone is found there
  order = all(`SELECT s.id, s.kind FROM stories s JOIN users u ON u.id=s.user AND u.state='active' AND u.open=1 WHERE s.wide=1 AND s.audience IN ('followers','public') AND s.state='live' AND (s.expires_at IS NULL OR s.expires_at>?1)
    ORDER BY s.created_at<=?2, s.views DESC, s.likes DESC, s.id DESC LIMIT 3000`, t, t - 7 * DAY);
}
export const pool = (t) => { read(t); return rows; };                 // the newest first
export const trend = (t) => { read(t); return order; };                // the most watched first
