import { all, marks, one, run, val } from '../db.js';
import { DAY, denied, fail, fold, int, like, notFound, now, num, oneOf, text } from '../lib/util.js';
import { DEL, GET, PATCH, POST } from '../lib/http.js';
import * as media from '../lib/media.js';
import { KINDS, credits, dropSound, find, free, rising, soundView, users, wave } from '../lib/sounds.js';
import { blockedIds } from '../lib/people.js';
import { audit } from './admin.js';
import { S } from '../lib/settings.js';

// ---- the sounds somebody can choose from: what people take up this week (and after it the app's own, as they were put in order), what is new, what they kept and what they made themselves
GET('/api/sounds', { flag: 'stories' }, (c) => {
  const tab = oneOf(c.query.tab || 'hot', ['hot', 'new', 'mine', 'saved'], 'hot'), cat = oneOf(c.query.cat || '', ['', ...KINDS], ''), q = fold(c.query.q || ''), off = int(c.query.off, 0, 4000, 0), out = blockedIds(c.me), a = []; let w = "s.state='live'", by = 's.key IS NULL, s.rank, s.created_at DESC, s.id DESC', join = '';
  if (tab === 'mine') { w += ' AND s.owner=? AND s.picked=1'; a.push(c.me); by = 's.id DESC'; } else if (tab === 'saved') { join = 'JOIN sound_saves v ON v.sound=s.id AND v.user=?'; a.push(c.me); w += ' AND (s.open=1 OR s.owner=?)'; a.push(c.me); by = 'v.at DESC'; } else w += ' AND s.open=1'; if (tab !== 'mine') { w += ' AND (s.owner IS NULL OR s.owner=? OR EXISTS (SELECT 1 FROM users o WHERE o.id=s.owner AND o.open=1))'; a.push(c.me); }
  if (tab === 'new') by = 's.created_at DESC, s.id DESC'; const ours = S().flags.library; if (!ours) w += ' AND s.key IS NULL'; const kinds = off || ours ? undefined : all(`SELECT DISTINCT cat FROM sounds WHERE key IS NULL AND owner IS NULL AND cat<>'' AND state='live' AND open=1`).map((r) => r.cat); /* which kinds there is anything of */ if (cat) { w += ' AND s.cat=?'; a.push(cat); } if (q) { w += " AND (s.search LIKE ? ESCAPE '\\' OR s.owner IN (SELECT id FROM users WHERE search LIKE ? ESCAPE '\\'))"; a.push(like(q), like(q)); }
  if (out.length) { w += ` AND (s.owner IS NULL OR s.owner NOT IN (${marks(out)}))`; a.push(...out); }
  const up = tab === 'hot' ? rising() : [], at = new Map(up.map((id, i) => [id, i])), first = up.length ? all(`SELECT s.* FROM sounds s WHERE ${w} AND s.id IN (${marks(up)})`, ...a, ...up).sort((x, y) => at.get(x.id) - at.get(y.id)) : [];
  const then = first.length ? ` AND s.id NOT IN (${marks(first)})` : '', rows = [...first.slice(off, off + 31), ...all(`SELECT s.* FROM sounds s ${join} WHERE ${w}${then} ORDER BY ${by} LIMIT 31 OFFSET ?`, ...a, ...first.map((s) => s.id), Math.max(0, off - first.length))].slice(0, 31); return { list: rows.slice(0, 30).map((s) => soundView(s, c.me)), more: rows.length > 30, next: off + 30, kinds };
});
GET('/api/sounds/credits', () => ({ list: credits() }));
GET('/api/sounds/:id', { flag: 'stories' }, (c) => { const s = find(c.params.id, c.me, c.user); return { sound: soundView(s, c.me), people: s.owner === c.me ? users(s.id) : undefined }; });
// one's own: a recording, a file of the phone, or the voice of a video of theirs (story) that the server could not take out itself, because they want it saved (keep)
POST('/api/sounds', { flag: 'stories', limit: [40, 3600] }, (c) => {
  const b = c.body, f = media.take(c, b.media, ['audio']), secs = num(b.secs ?? f.secs, 0.3, 600, 0), title = text(b.title, 60, { name: 'اسم الصوت', open: true }) || 'صوت أصلي'; if (!secs) fail(400, 'bad_input', 'التسجيل غير صالح');
  const st = b.story ? one('SELECT * FROM stories WHERE id=? AND user=?', int(b.story, 1, 1e12), c.me) : null; if (b.story && !st) notFound(); if (st?.state === 'held') fail(409, 'held', 'المقطع قيد المراجعة'); if (st && !b.keep) fail(409, 'ask', 'احفظ الصوت من خيارات المقطع'); if (st && one('SELECT 1 FROM sounds WHERE from_story=?', st.id)) fail(409, 'exists', 'الصوت موجود');
  const id = Number(run('INSERT INTO sounds(media,owner,title,search,secs,wave,open,from_story,created_at) VALUES(?,?,?,?,?,?,?,?,?)', f.id, c.me, title, fold(title), secs, wave(b.wave), st && ['public', 'followers'].includes(st.audience) && c.user.open ? 1 : 0, st?.id ?? null, now()).lastInsertRowid);
  media.link(f.id, 'sound', id); if (st && !st.sound) run('UPDATE stories SET sound=?, sound_in=1 WHERE id=?', id, st.id); return { sound: soundView(one('SELECT * FROM sounds WHERE id=?', id), c.me) };
});
POST('/api/sounds/:id/save', { limit: [120, 600] }, (c) => {
  const s = find(c.params.id, c.me, c.user), had = one('SELECT 1 FROM sound_saves WHERE sound=? AND user=?', s.id, c.me); if (had) run('DELETE FROM sound_saves WHERE sound=? AND user=?', s.id, c.me); else run('INSERT INTO sound_saves(sound,user,at) VALUES(?,?,?)', s.id, c.me, now()); return { saved: !had };
});
PATCH('/api/sounds/:id', (c) => { const s = find(c.params.id, c.me, c.user), b = c.body; if (s.owner !== c.me) denied(); if ('title' in b) { const t = text(b.title, 60, { min: 1, name: 'اسم الصوت', open: true }); run('UPDATE sounds SET title=?, search=? WHERE id=?', t, fold(t), s.id); }
  if ('open' in b) { if (b.open && !c.user.open) fail(403, 'closed', 'فعّل الملف العام أولًا، ليستطيع الناس استخدام صوتك'); free(s.id, !!b.open); } return { sound: soundView(one('SELECT * FROM sounds WHERE id=?', s.id), c.me) }; });
DEL('/api/sounds/:id', (c) => { const s = find(c.params.id, c.me, c.user); if (s.owner !== c.me) denied(); dropSound(s); return { ok: true }; });

// ---- the panel: sounds the owner has the right to, and everybody's under one roof
const row = (s, me) => ({ ...soundView(s, me, true), state: s.state, own: !!s.key, at: s.created_at, now: val("SELECT COUNT(*) FROM stories WHERE sound=? AND state='live'", s.id) });
GET('/api/admin/sounds', { admin: 'content' }, (c) => {
  const f = c.query.f || '', s = fold(c.query.q || ''), off = int(c.query.off, 0, 1e6, 0), a = []; let w = f === 'app' ? "key IS NOT NULL AND open=1 AND state='live'" : f === 'added' ? "key IS NULL AND owner IS NULL AND state='live'" : f === 'people' ? "owner IS NOT NULL AND open=1 AND state='live'" : f === 'hidden' ? "state='hidden'" : "(open=1 OR state='hidden')";
  if (s) { w += " AND search LIKE ? ESCAPE '\\'"; a.push(like(s)); } const rows = all(`SELECT * FROM sounds WHERE ${w} ORDER BY uses DESC, key IS NULL, rank, id DESC LIMIT 41 OFFSET ?`, ...a, off); return { list: rows.slice(0, 40).map((x) => row(x, c.me)), more: rows.length > 40, kinds: KINDS };
});
const words = (b) => { const title = text(b.title, 60, { min: 1, name: 'اسم الصوت' }), artist = text(b.artist, 60, { name: 'الفنان أو المصدر' }); return { title, artist, search: fold(`${title} ${artist}`), cat: oneOf(b.cat || '', ['', ...KINDS], '') }; };
POST('/api/admin/sounds', { admin: 'content' }, (c) => {
  const b = c.body, f = media.take(c, b.media, ['audio']), x = words(b); if (!b.right) fail(400, 'right', 'أكّد أن لك حق استخدام هذا الصوت'); const secs = num(b.secs ?? f.secs, 0.3, 900, 0); if (!secs) fail(400, 'bad_input', 'الملف غير صالح');
  const id = Number(run('INSERT INTO sounds(media,title,artist,search,cat,secs,wave,open,created_at) VALUES(?,?,?,?,?,?,?,1,?)', f.id, x.title, x.artist, x.search, x.cat, secs, wave(b.wave), now()).lastInsertRowid); media.link(f.id, 'sound', id); audit(c, 'sound.add', id, `${x.title}${x.artist ? ' · ' + x.artist : ''}`); return { sound: row(one('SELECT * FROM sounds WHERE id=?', id), c.me) };
});
const any = (c) => { const s = one('SELECT * FROM sounds WHERE id=?', int(c.params.id, 1, 1e12)); if (!s) notFound(); return s; };
PATCH('/api/admin/sounds/:id', { admin: 'content' }, (c) => {
  const s = any(c), b = c.body; if ('hidden' in b) { run('UPDATE sounds SET state=? WHERE id=?', b.hidden ? 'hidden' : 'live', s.id); audit(c, b.hidden ? 'sound.hide' : 'sound.show', s.id, s.title); }
  if ('title' in b) { const x = words(b); run('UPDATE sounds SET title=?, artist=?, search=?, cat=? WHERE id=?', x.title, x.artist, x.search, x.cat, s.id); audit(c, 'sound.edit', s.id, x.title); } return { sound: row(any(c), c.me) };
});
DEL('/api/admin/sounds/:id', { admin: 'content' }, (c) => { const s = any(c); dropSound(s); audit(c, 'sound.delete', s.id, s.title); return { ok: true }; });
