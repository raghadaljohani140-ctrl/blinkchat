// The app's own account. It greets whoever signs up with a few words and a first snap, so that nobody opens an empty app. What people write to it
// comes to the support page of the panel, and the answer goes back into the same chat. Nobody can sign in to it, and it is in none of the numbers.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from '../config.js';
import { one, run } from '../db.js';
import { DAY, fold, now, rid } from './util.js';
import { S, save } from './settings.js';
import { emit } from './live.js';
import * as media from './media.js';
import { note } from './notify.js';
import { blocked, owner, prefs, user } from './people.js';
import { dm, member, post } from './chat.js';

const NAME = 'فريق بلينك', PIC = path.join(ROOT, 'server/host/hello.jpg'), GOT = 'وصلت رسالتك لفريق بلينك. نقرأها ونرد عليك هنا.';
let id = 0, sum = '';
export const host = () => (id ||= one("SELECT id FROM users WHERE account='host' LIMIT 1")?.id || 0);
export function hostUp() { // made once, and only after the owner has taken the name he wants
  if (host() || !owner()) return host();
  const name = ['blinkchat', 'blink', 'team', 'official'].find((n) => !one('SELECT 1 FROM users WHERE ukey=?', n)) || 'blink' + rid(6).toLowerCase().replace(/[^a-z0-9]/g, '0');
  id = Number(run("INSERT INTO users(username,ukey,name,search,account,verified,bio,created_at) VALUES(?,?,?,?,'host',1,?,?)", name, name, NAME, fold(`${NAME} ${name}`), 'الحساب الرسمي لبلينك شات. راسلنا بأي سؤال أو مشكلة.', now()).lastInsertRowid);
  return id;
}

// the picture of the first snap: the owner's own, or the one that comes with the app. One file, whoever opens it
export function helloPic() {
  const own = S().hello.pic; if (own && media.onDisk(own)) return own;
  sum ||= crypto.createHash('sha1').update(fs.readFileSync(PIC)).digest('hex').slice(0, 12);
  const k = S().hostpic; if (k?.v === sum && media.onDisk(k.id)) return k.id;
  const m = media.importFile(PIC, { w: 1080, h: 1920 }); media.relink(m, 'host', 1); save('hostpic', { id: m, v: sum }); return m;
}
media.allow('host', (u) => !!u.admin_role);

export function hello(uid, again = false) { // once for everybody; again: whoever writes the greeting looks at it
  const h = hostUp(), s = S(); if (!h || !s.flags.chat || !(s.hello.on || again)) return 0;
  const conv = dm(h, uid); if (!again && one('SELECT 1 FROM convs WHERE id=? AND last_id>0', conv)) return conv;
  post(conv, h, { body: s.hello.text.replaceAll('{الاسم}', () => user(uid).name.trim().split(/\s+/)[0]), silent: true });
  if (s.flags.snaps) post(conv, h, { kind: 'snap', mediaId: helloPic(), meta: { kind: 'image', mode: 'replay', secs: 0, fx: '' }, silent: true });
  return conv;
}
// words that nobody wrote after reading the chat: they do not make its messages look read
function say(conv, body, silent) { const h = host(), was = member(conv, h).read_id; post(conv, h, { body, silent }); run('UPDATE members SET read_id=? WHERE conv=? AND user=?', was, conv, h); }
const open = (uid) => { const h = hostUp(), u = user(uid); return h && u && u.state !== 'deleted' && !blocked(h, uid) ? dm(h, uid) : 0; };
export function tell(uid, body) { const c = open(uid); if (c) say(c, body, !prefs(user(uid)).notify.news); } // the same news for many
export function answer(uid, body) { const c = open(uid); if (!c) return; const m = post(c, host(), { body }); emit(uid, 'read', { conv: c, id: m.id, user: host() }); }

// somebody wrote to it: one open question on the support page for each person, however many messages it takes
export function heard(u, m) {
  const h = host(), pic = m.kind === 'image' ? m.media : null, line = [m.body, pic && '[صورة]'].filter(Boolean).join(' '), cur = one("SELECT id FROM tickets WHERE user=? AND kind='chat' AND state='open' ORDER BY id DESC LIMIT 1", u.id);
  if (cur) run('UPDATE tickets SET body=substr(body||char(10)||?,1,6000), media=COALESCE(media,?) WHERE id=?', line, pic, cur.id);
  const k = cur?.id || Number(run("INSERT INTO tickets(user,kind,body,media,created_at) VALUES(?,'chat',?,?,?)", u.id, line, pic, now()).lastInsertRowid);
  if (pic) media.link(pic, 'ticket', k);
  run('UPDATE members SET got_id=? WHERE conv=? AND user=?', m.id, m.conv, h); emit(u.id, 'got', { conv: m.conv, id: m.id }); if (cur) return;
  const o = owner(); if (o) { emit(o.id, 'admin', { what: 'ticket' }); if (o.id !== u.id) note(o.id, 'system', { title: `${u.name} كتب لفريق بلينك`, body: line.slice(0, 140), link: '/admin/tickets' }); }
  if (!one('SELECT 1 FROM messages WHERE conv=? AND sender=? AND body=? AND created_at>?', m.conv, h, GOT, now() - DAY)) say(m.conv, GOT, true);
}
