// The row of face filters stands as people use them: what was sent most in the last seven days comes first. Only how often is kept, a day in a row, and not by whom
import { all, run } from '../db.js';
import { dayOf } from './util.js';
import { hit } from './http.js';

const WEEK = 7, EACH = 5; // of one person not more than so many a day count for one filter: nobody alone decides what comes first
let list = [], till = 0;
export function used(me, look) {
  if (hit(`look:${me}:${look}`, EACH, 86400)) return;
  const day = dayOf(); run('INSERT INTO look_days(day,look,n) VALUES(?,?,1) ON CONFLICT(day,look) DO UPDATE SET n=n+1', day, look); run('DELETE FROM look_days WHERE day<=?', day - WEEK);
}
export function most() {
  if (Date.now() < till) return list; till = Date.now() + Number(process.env.LOOKS_MS ?? 60e3);
  list = all('SELECT look, SUM(n) AS n FROM look_days WHERE day>? GROUP BY look ORDER BY n DESC, look LIMIT 60', dayOf() - WEEK).map((r) => r.look); return list;
}
