// The app's own account. It greets whoever signs up with a few words and a first snap, so that nobody opens an empty app. What people write to it
// is answered at once by the robot where it can, comes to the support page of the panel where it cannot, and the answer goes back into the same chat.
// Nobody can sign in to it, and it is in none of the numbers.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, cfg } from '../config.js';
import { all, count, one, run } from '../db.js';
import { DAY, dayOf, fold, log, now, rid } from './util.js';
import { S, save } from './settings.js';
import { emit } from './live.js';
import * as media from './media.js';
import { note } from './notify.js';
import { blocked, owner, prefs, user } from './people.js';
import { dm, member, post } from './chat.js';
import { aiOn, answered, decide, thanks } from './robot.js';
import { langOf, say as said_ } from './lang.js';

const NAME = 'فريق بلينك', PIC = path.join(ROOT, 'server/host/hello.jpg'), GOT = 'وصلت رسالتك إلى فريق بلينك. نقرؤها ونرد عليك هنا.';
let id = 0; const sums = {};
export const host = () => (id ||= one("SELECT id FROM users WHERE account='host' LIMIT 1")?.id || 0);
export function hostUp() { // made once, and only after the owner has taken the name he wants
  if (host() || !owner()) return host();
  const name = ['blinkchat', 'blink', 'team', 'official'].find((n) => !one('SELECT 1 FROM users WHERE ukey=?', n)) || 'blink' + rid(6).toLowerCase().replace(/[^a-z0-9]/g, '0');
  id = Number(run("INSERT INTO users(username,ukey,name,search,account,verified,bio,created_at) VALUES(?,?,?,?,'host',1,?,?)", name, name, NAME, fold(`${NAME} ${name}`), 'الحساب الرسمي لبلينك شات. راسلنا بأي سؤال أو مشكلة.', now()).lastInsertRowid);
  return id;
}

// the picture of the first snap: the owner's own, or the one that comes with the app, in the language of whoever gets it. One file, whoever opens it
export function helloPic(l = 'ar') {
  const own = S().hello.pic; if (own && media.onDisk(own)) return own; const en = l === 'en', file = en ? PIC.replace(/\.jpg$/, '.en.jpg') : PIC, k = en ? 'hostpic_en' : 'hostpic', v = (sums[k] ||= crypto.createHash('sha1').update(fs.readFileSync(file)).digest('hex').slice(0, 12)), kept = S()[k];
  if (kept?.v === v && media.onDisk(kept.id)) return kept.id; const m = media.importFile(file, { w: 1080, h: 1920 }); media.relink(m, 'host', en ? 2 : 1); save(k, { id: m, v }); return m;
}
media.allow('host', (u) => !!u.admin_role);

export function hello(uid, again = false) { // once for everybody; again: whoever writes the greeting looks at it
  const h = hostUp(), s = S(); if (!h || !s.flags.chat || !(s.hello.on || again)) return 0;
  const conv = dm(h, uid); if (!again && one('SELECT 1 FROM convs WHERE id=? AND last_id>0', conv)) return conv;
  post(conv, h, { body: said_(s.hello.text, langOf(user(uid))).replaceAll('{الاسم}', () => user(uid).name.trim().split(/\s+/)[0]), silent: true });
  if (s.flags.snaps) post(conv, h, { kind: 'snap', mediaId: helloPic(langOf(user(uid))), meta: { kind: 'image', mode: 'replay', secs: 0, fx: '' }, silent: true });
  return conv;
}
// words that nobody wrote after reading the chat: they do not make its messages look read
function say(conv, body, { silent = false, meta = {} } = {}) { const h = host(), was = member(conv, h).read_id; post(conv, h, { body, silent, meta }); run('UPDATE members SET read_id=? WHERE conv=? AND user=?', was, conv, h); }
const open = (uid) => { const h = hostUp(), u = user(uid); return h && u && u.state !== 'deleted' && !blocked(h, uid) ? dm(h, uid) : 0; };
export function tell(uid, body) { const c = open(uid); if (c) say(c, body, { silent: !prefs(user(uid)).notify.news }); } // the same news for many
export function answer(uid, body) { hush(uid); const c = open(uid); if (!c) return; const m = post(c, host(), { body }); emit(uid, 'read', { conv: c, id: m.id, user: host() }); }

// ---- somebody wrote to it. One question on the support page for each person, however many messages it takes: first the robot answers (lib/robot.js), and
// what it settles is only there to be looked at (state auto); the rest is open and the owner is told (told). While a person of the team talks with somebody, the robot keeps out of it
const busy = new Map(), PERSON = 30 * 60e3; // user → the answer that is being written
function hush(uid) { const b = busy.get(uid); if (b) { clearTimeout(b.t); b.stop.abort(); busy.delete(uid); } }
export function heard(u, m) {
  const h = host(), pic = m.kind === 'image' ? m.media : null, line = [m.body, pic && '[صورة]'].filter(Boolean).join(' '), t = now(); run('UPDATE members SET got_id=? WHERE conv=? AND user=?', m.id, m.conv, h); emit(u.id, 'got', { conv: m.conv, id: m.id });
  let cur = one("SELECT id,state,handled_at FROM tickets WHERE user=? AND kind='chat' AND state IN ('open','auto') ORDER BY id DESC LIMIT 1", u.id); if (cur?.state === 'auto' && cur.handled_at < t - DAY) { run("UPDATE tickets SET state='closed' WHERE id=?", cur.id); cur = null; }
  const live = !!one("SELECT 1 FROM tickets WHERE user=? AND kind='chat' AND reply IS NOT NULL AND handled_at>?", u.id, t - PERSON); if (live && !cur && !pic && thanks(m.body)) return; // «thank you» to a person of the team
  if (cur) run("UPDATE tickets SET state='open', body=substr(body||char(10)||?,1,6000), media=COALESCE(media,?) WHERE id=?", line, pic, cur.id);
  const k = cur?.id || Number(run("INSERT INTO tickets(user,kind,body,media,told,created_at) VALUES(?,'chat',?,?,0,?)", u.id, line, pic, t).lastInsertRowid); if (pic) media.link(pic, 'ticket', k);
  if (!S().robot.on || live) { settle(u, m.conv, k, null, live); return; } hush(u.id);
  const b = { stop: new AbortController() }; busy.set(u.id, b); b.t = setTimeout(() => think(u, m.conv, k, b), aiOn() ? cfg.robotWait : Math.min(700, cfg.robotWait));
}
async function think(u, conv, k, b) {
  let dots; try {
    const h = host(), t = one('SELECT * FROM tickets WHERE id=?', k); if (!t || t.state !== 'open') return; if (aiOn()) { const d = () => emit(u.id, 'typing', { conv, user: h }); d(); dots = setInterval(d, 4000); }
    const rows = all("SELECT sender,kind,body,media,meta FROM messages WHERE conv=? AND deleted=0 AND kind IN ('text','image','sticker') AND created_at>? ORDER BY id DESC LIMIT 16", conv, now() - 2 * DAY).reverse(), turns = rows.map((x) => ({ me: x.sender === h, text: x.body || '', pics: x.kind === 'image' && x.media ? [x.media] : [] }));
    let i = turns.length; while (i && !turns[i - 1].me) i--; const said = turns.slice(i).map((x) => x.text).filter(Boolean).join('\n');
    const r = await decide({ u, turns, said, often: answered(u.id, conv, h), signal: b.stop.signal, state: t.told ? 'حالة المحادثة: محوّلة إلى الفريق وتنتظر ردهم. إذا كان كلامه إضافة على الموضوع نفسه فاجعل reply نصًا فارغًا، وإذا كان سؤالًا جديدًا تعرف جوابه فأجبه.' : '' });
    if (!b.stop.signal.aborted) settle(u, conv, k, r);
  } catch (e) { if (!b.stop.signal.aborted) { log('robot', e?.stack || e); settle(u, conv, k, null); } } finally { clearInterval(dots); if (busy.get(u.id) === b) busy.delete(u.id); }
}
function settle(u, conv, k, r, live) { // r: what the robot has to say; nothing when it does not know, or when it is not its turn
  const t = one('SELECT * FROM tickets WHERE id=?', k); if (!t || t.state === 'closed') return; if (r?.reply) { say(conv, r.reply, { meta: { auto: true, hand: r.hand || undefined } }); count('robot', 1, dayOf()); }
  const wait = t.told > 0, need = !r || r.hand; run('UPDATE tickets SET auto=COALESCE(?,auto), note=?, urgent=MAX(urgent,?), told=?, state=?, handled_at=? WHERE id=?', r?.reply || null, r?.note || t.note, r?.urgent ? 1 : 0, wait ? t.told : need ? now() : 0, wait || need ? 'open' : r.done ? 'closed' : 'auto', wait || need ? null : now(), k);
  const got = said_(GOT, langOf(u)); if (!r && !wait && !live && !one('SELECT 1 FROM messages WHERE conv=? AND sender=? AND body=? AND created_at>?', conv, host(), got, now() - DAY)) say(conv, got, { silent: true });
  const o = owner(); if (!o || (wait && !(r?.urgent && !t.urgent)) || !need) { if (o) emit(o.id, 'admin', { what: 'ticket' }); return; }
  emit(o.id, 'admin', { what: 'ticket' }); if (o.id !== u.id) note(o.id, 'system', { title: r?.urgent ? `عاجل: ${u.name} يحتاج إلى الفريق` : `كتب ${u.name} إلى فريق بلينك`, body: (r?.note || t.body).slice(0, 140), link: '/admin/tickets' });
}
// the form of «الدعم والمساعدة»: it is always for the team, and the robot says at once what it can
const FORM = { bug: 'الإبلاغ عن خطأ', idea: 'اقتراح', streak: 'فقدت سلسلة اللقطات', safety: 'السلامة والخصوصية', payment: 'مشكلة في الدفع', account: 'الحساب', other: 'رسالة' };
export async function form(u, k) {
  if (!S().robot.on) return; const t = one('SELECT * FROM tickets WHERE id=?', k); let r; try { r = await decide({ u, turns: [{ me: false, text: `[من نموذج «${FORM[t.kind] || FORM.other}»]\n${t.body}`, pics: t.media ? [t.media] : [] }], said: t.body, state: 'هذه رسالة من نموذج الدعم، وليست من المحادثة. وصلت إلى الفريق وسيقرؤها، ويرد عليه الفريق في صفحة «الدعم والمساعدة». طمئنه بجملة، وإذا كانت هناك خطوة تفيده الآن فاكتبها. لا تسأله أسئلة.' }); } catch (e) { log('robot', e?.stack || e); }
  if (!r?.reply || !one("SELECT 1 FROM tickets WHERE id=? AND state='open'", k)) return; run('UPDATE tickets SET auto=?, note=?, urgent=? WHERE id=?', r.reply, r.note || '', r.urgent ? 1 : 0, k); count('robot', 1, dayOf()); note(u.id, 'system', { title: 'رد آلي من الدعم', body: r.reply.slice(0, 200), link: '/settings/support' });
}
// what was left lying when the server stopped, and what was settled days ago
export function sweepTickets() { for (const t of all("SELECT * FROM tickets WHERE kind='chat' AND state='open' AND told=0 AND created_at<?", now() - 2 * 60e3)) { const u = user(t.user); if (u && !busy.has(t.user)) settle(u, dm(host(), t.user), t.id, null); } run("UPDATE tickets SET state='closed' WHERE state='auto' AND handled_at<?", now() - 3 * DAY); }
