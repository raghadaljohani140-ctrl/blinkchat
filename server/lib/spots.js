// What lies on a picture and has a place there: the name of the sound that is heard. A place is a part of the picture, counted from its left and its top (0 to 1), so that it
// is the same on every screen. It comes with a new blink, a snap or a memory, and goes out with it.
import { one } from '../db.js';
import { blocked, user } from './people.js';
import { json, num } from './util.js';
const part = (v, lo, hi, or) => Math.round(num(v, lo, hi, or) * 1000) / 1000;
// sound: [x, y, size, turn], or 0: heard, but its name is not on the picture. Not said at all (what was made before there were places): the name stands under the blink
// at: [[name, x, y, width, height]], who is named in the words on it, as somebody and not as a name, which they may change. Nobody who does not want to hear from me
export function spotsIn(b, snd, me) {
  const x = b && typeof b === 'object' ? b : {}, o = {};
  if (snd && x.sound === 0) o.sound = 0; else if (snd && Array.isArray(x.sound)) { const [l, t, s, r] = x.sound; o.sound = [part(l, 0, 1, 0.5), part(t, 0, 1, 0.76), part(s, 0.35, 4, 1), part(r, -7, 7, 0)]; }
  if (Array.isArray(x.at)) { const l = []; for (const q of x.at.slice(0, 10)) { const u = Array.isArray(q) && one("SELECT * FROM users WHERE ukey=? AND state='active'", String(q[0]).toLowerCase()); if (u && !blocked(me, u.id)) l.push([u.id, part(q[1], 0, 1, 0.5), part(q[2], 0, 1, 0.5), part(q[3], 0, 1, 0.2), part(q[4], 0, 1, 0.05)]); } if (l.length) o.at = l; }
  return Object.keys(o).length ? JSON.stringify(o) : '';
}
export function spotsOut(raw) {
  const o = raw && json(raw, undefined); if (!o) return undefined; if (o.at) { o.at = o.at.map(([id, ...r]) => { const u = user(id); return u?.state === 'active' && [u.username, ...r]; }).filter(Boolean); if (!o.at.length) delete o.at; }
  return Object.keys(o).length ? o : undefined;
}
export const namedOn = (raw) => { const l = raw ? json(raw, {}).at : null; return Array.isArray(l) ? l.map(([id]) => id) : []; };
