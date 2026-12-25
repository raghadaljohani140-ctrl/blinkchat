// What «بلينك» chooses from, and the trend, read once for everybody. Whoever opens Explore is served from here, so that a thousand people who open it in the same moment cost one look
// at the table and not a thousand. It is read again after some seconds, and at once when something is published, taken away or meant for fewer people.
import { all } from '../db.js';
import { cfg } from '../config.js';
import { DAY } from './util.js';

// «بلينك» is a page of its own, as Spotlight is: what is sent there is found there and is kept on the public page of whoever made it until they delete it. It goes nowhere else and
// stands in nobody's row of stories. Ticked together with others it goes to these as well (also: followers, friends or best), as a story, for a day like every other
export const LIFE = DAY;
export const ROW = (t) => `(audience IN ('followers','friends','best') OR (audience='public' AND also<>'' AND created_at>${t - LIFE}))`;
export const among = (s, t = Date.now()) => s.audience !== 'none' && (s.audience !== 'public' || (!!s.also && s.created_at > t - LIFE)); // the same for one of them
let rows = [], order = [], at = 0;
export const stale = () => { at = 0; };
function read(t) {
  if (at && t - at < cfg.poolMs && t >= at) return; at = t;
  rows = all(`SELECT s.id, s.user, s.kind, s.place, s.created_at AS at, s.expires_at AS until, s.views, s.likes, s.boosted_until AS boost, s.plays, s.stayed, (SELECT city FROM users u WHERE u.id=s.user) AS city,
      s.likes*3 + s.comments*4 + s.shares*5 + (s.reposts - EXISTS (SELECT 1 FROM reposts o WHERE o.story=s.id AND o.user=s.user))*5 AS warm
    FROM stories s WHERE s.audience='public' AND s.state='live' AND (s.expires_at IS NULL OR s.expires_at>?) ORDER BY s.id DESC LIMIT 4000`, t);
  // the trend is made of the stories that are «عام», alone or together with «بلينك» (wide = 1), as the owner wants it: for a day like every story, and each view more lifts one up
  order = all(`SELECT s.id, s.kind FROM stories s JOIN users u ON u.id=s.user AND u.state='active' AND u.open=1 WHERE s.wide=1 AND s.audience IN ('followers','public') AND s.state='live' AND s.created_at>? ORDER BY s.views DESC, s.likes DESC, s.id DESC LIMIT 3000`, t - LIFE);
}
export const pool = (t) => { read(t); return rows; };                 // the newest first
export const trend = (t) => { read(t); return order; };                // the most watched first
