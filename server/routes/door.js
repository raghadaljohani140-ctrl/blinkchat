// A friend's link, opened by somebody who has no account here: whose it is, so that the first page greets with a face and not only with a logo. The same goes
// into the card that WhatsApp draws for the link. Only what is open to everybody anyway: a name and a picture, a public blink, a place, and the name of a gathering for whoever holds its code.
import { one } from '../db.js';
import { GET } from '../lib/http.js';
import { card } from '../lib/people.js';
import { S } from '../lib/settings.js';
import { forGuest } from './stories.js';
import { lammaDoor } from './lamma.js';

export function door(path) {
  let m;
  if ((m = /^\/u\/([a-zA-Z0-9._]{1,32})\/?$/.exec(path))) { const u = one("SELECT * FROM users WHERE ukey=? AND state='active'", m[1].toLowerCase()); return u ? { kind: 'user', user: card(u), text: u.open ? u.bio : '' } : null; }
  if ((m = /^\/s\/(\d{1,12})(\/talk)?\/?$/.exec(path))) return S().app.open ? forGuest(Number(m[1])) : null;
  if ((m = /^\/s\/l([a-zA-Z0-9]{6})\/?$/.exec(path))) return lammaDoor(m[1]); // a gathering. Under /s/, which the iPhone app has been opening since before there were any
  if ((m = /^\/p\/(\d{1,12})\/?$/.exec(path))) { const p = one("SELECT id,name,about,city,cover,logo,stars,ratings FROM places WHERE id=? AND state='live'", Number(m[1])); return p ? { kind: 'place', place: p, text: p.about || p.city } : null; }
  return null;
}
GET('/api/door', { auth: false, limit: [120, 600] }, (c) => ({ door: door(String(c.query.at || '')) }));
