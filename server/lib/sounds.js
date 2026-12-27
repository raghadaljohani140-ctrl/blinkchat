// Sounds under photos and videos: the app's own (server/sounds, written for it), what the panel adds, and what people record or bring.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, cfg } from '../config.js';
import { all, one, run, tx, val } from '../db.js';
import { DAY, bad, fail, fold, json, notFound, now, num } from './util.js';
import * as media from './media.js';
import { voiceOf } from './voice.js';
import { S } from './settings.js';
import { areFriends, card, prefs, user } from './people.js';
import { can } from './auth.js';
import { note } from './notify.js';
import { say } from './lang.js';

export const KINDS = ['quran', 'dua', 'song', 'fun', 'hype', 'chill', 'happy', 'arabic', 'soft', 'cinema', 'beat', 'nature', 'fx'];
const DIR = path.join(ROOT, 'server/sounds');
// The app's own sounds are put in when the server starts, and again when their file has changed. One that the panel has hidden stays hidden. What is no longer on
// the list is not offered any more, but goes on sounding wherever somebody has put it. by: who made it. work, licence, link: what its maker asks to be said (credits)
export function plant() {
  const list = json(fs.readFileSync(path.join(DIR, 'list.json'), 'utf8'), []), keys = new Set(list.map((s) => s.key));
  for (const s of all("SELECT id,key FROM sounds WHERE key IS NOT NULL AND open=1")) if (!keys.has(s.key)) run('UPDATE sounds SET open=0 WHERE id=?', s.id);
  list.forEach((s, i) => {
    const file = path.join(DIR, s.key + '.mp3'), size = fs.statSync(file).size, v = [s.title, s.by || 'BLINKCHAT', fold([s.title, s.work, s.by, s.words].filter(Boolean).join(' ')), s.cat, s.secs, s.wave.join(','), s.work || '', s.licence || '', s.link || ''], mark = crypto.createHash('sha1').update(JSON.stringify([size, i, v])).digest('hex').slice(0, 16), had = one('SELECT * FROM sounds WHERE key=?', s.key); if (had?.mark === mark && media.onDisk(had.media)) return;
    tx(() => {
      const same = had && media.onDisk(had.media) && one('SELECT size FROM media WHERE id=?', had.media)?.size === size, m = same ? had.media : media.importFile(file, { kind: 'audio', mime: 'audio/mpeg', w: null, h: null, secs: s.secs });
      if (had) run('UPDATE sounds SET media=?, title=?, artist=?, search=?, cat=?, secs=?, wave=?, work=?, licence=?, link=?, mark=?, rank=?, open=1 WHERE id=?', m, ...v, mark, i, had.id); const id = had?.id || Number(run('INSERT INTO sounds(key,media,title,artist,search,cat,secs,wave,work,licence,link,open,mark,rank,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,1,?,?,?)', s.key, m, ...v, mark, i, now() - i * 1000).lastInsertRowid); media.relink(m, 'sound', id);
    });
  });
}
// whose the app's sounds are, and under which licence: shown in the app, as the licences ask
export const credits = () => all("SELECT id,title,work,artist,licence,link,cat FROM sounds WHERE key IS NOT NULL AND open=1 AND state='live' AND licence<>'' ORDER BY artist, title");
export const isOpen = (s) => !!s.open && (!s.owner || !!user(s.owner)?.open); // somebody whose page is closed keeps their sounds to themselves meanwhile
export const offered = (s) => isOpen(s) && (!s.key || !!S().flags.library); // while the app's own are put away they go on sounding where they are, and nobody takes up a new one
const ORIGINAL = 'صوت أصلي', titled = (s) => (s.title === ORIGINAL ? say(ORIGINAL) : s.title); // a voice that nobody gave a name
const byName = (s) => (s.owner && !s.artist ? user(s.owner)?.name || '' : s.artist);
export const wave = (v) => (Array.isArray(v) ? v : []).slice(0, 160).map((x) => Math.round(num(x, 0, 99, 0))).join(',');
// in a blink or a snap: what is heard, from where, and what it is called. in: 0 in place of the video's own voice, 1 already mixed into the file, 2 beside that voice
export function brief(id, at, inside) {
  const s = id && one('SELECT * FROM sounds WHERE id=?', id); if (!s || !s.picked || (s.state !== 'live' && inside !== 1)) return undefined;
  return { id: s.id, title: titled(s), by: byName(s), media: s.media, at: at || 0, secs: s.secs, in: inside || undefined, open: (s.state === 'live' && offered(s)) || undefined, cat: s.cat || undefined, own: s.owner || undefined };
}
export const soundView = (s, me, full) => ({ id: s.id, title: titled(s), by: byName(s), user: s.owner ? card(user(s.owner)) : undefined, media: s.media, secs: s.secs, wave: s.wave ? s.wave.split(',').map(Number) : [], work: s.work || undefined, licence: s.licence || undefined, link: s.link || undefined, cat: s.cat || undefined, uses: s.uses >= 1000 || s.owner === me || full ? s.uses : 0, open: offered(s), mine: s.owner === me || undefined, kept: (s.owner === me && !!s.lock) || undefined, saved: !!one('SELECT 1 FROM sound_saves WHERE sound=? AND user=?', s.id, me) || undefined });
// What somebody puts under their own blink or snap: their own sound, or one that is open to all.
export function useOf(c, b) {
  if (!b?.id) return null; const s = one("SELECT * FROM sounds WHERE id=? AND state='live'", Math.trunc(Number(b.id)) || 0); if (!s) notFound('الصوت غير موجود'); if (s.key && !offered(s)) notFound('الصوت غير موجود'); if (s.owner !== c.me && !isOpen(s)) fail(404, 'closed', 'جعل صاحب هذا الصوت صوته خاصًا. اختر صوتًا آخر.');
  return { id: s.id, at: Math.round(num(b.at, 0, Math.max(0, s.secs - 0.5), 0) * 100) / 100, inside: [1, 2].includes(b.in) ? b.in : 0, s };
}
// Whoever made a sound decides about it: for everybody (open), or for nobody else (lock: it stays so whatever it goes out with). Only if their settings say so does it become
// everybody's with their public blink without a word from them. What is counted are the blinks of others in «بلينك» and «عام»; the owner is told of each person once.
export function free(id, on) { run('UPDATE sounds SET open=?, lock=? WHERE id=?', on ? 1 : 0, on ? 0 : 1, id); }
export function used(c, u, open, voice) {
  if (!u || !open) return; const s = u.s; if (s.owner === c.me) { if (typeof voice === 'boolean') free(s.id, voice); else if (!s.open && !s.lock && prefs(c.user).story.voice) run('UPDATE sounds SET open=1 WHERE id=?', s.id); return; }
  run('UPDATE sounds SET uses=uses+1 WHERE id=?', s.id); if (run('INSERT OR IGNORE INTO sound_uses(sound,user,at) VALUES(?,?,?)', s.id, c.me, now()).changes && s.owner) note(s.owner, 'sound', { actor: c.me, title: 'استخدم صوتك', body: s.title, link: `/sound/${s.id}` });
}
// What people take up now, the one that most of them have first: how many different people put it under a blink within seven days, for friends or for everybody, its maker
// among them. Ten times by one person is one. Of two that are even the one used last comes first. What nobody uses any more goes down by itself
const WEEK = 7 * DAY; let up = [], upAt = 0, upTill = 0;
export function rising(t = now()) {
  if (t >= upAt && t < upTill) return up; const from = performance.now();
  up = all(`SELECT x.sound, COUNT(*) AS n, MAX(x.at) AS last FROM (SELECT sound, user, MAX(at) AS at FROM (SELECT sound, user, created_at AS at FROM stories WHERE sound IS NOT NULL AND state='live' AND audience<>'none' AND created_at>?1 UNION ALL SELECT sound, user, at FROM sound_days WHERE at>?1) GROUP BY sound, user) x
    JOIN sounds s ON s.id=x.sound AND s.state='live' AND s.open=1 JOIN users u ON u.id=x.user AND u.state='active' GROUP BY x.sound ORDER BY n DESC, last DESC LIMIT 400`, t - WEEK).map((r) => r.sound); upAt = t; upTill = t + cfg.poolMs * Math.max(1, Math.floor((performance.now() - from) / 50)); return up;
}
export const wasUnder = (s) => s.sound && s.audience !== 'none' && run('INSERT INTO sound_days(sound,user,at) VALUES(?,?,?) ON CONFLICT(sound,user) DO UPDATE SET at=MAX(at,excluded.at)', s.sound, s.user, s.created_at); // the blink is over
export const users = (id) => all("SELECT u.id FROM sound_uses x JOIN users u ON u.id=x.user AND u.state='active' WHERE x.sound=? ORDER BY x.at DESC LIMIT 60", id).map((r) => card(user(r.id)));
export const find = (id, me, u) => { const s = one('SELECT * FROM sounds WHERE id=?', Math.trunc(Number(id)) || 0); if (!s || ((s.state !== 'live' || (s.owner !== me && !isOpen(s))) && !can(u, 'content'))) notFound('الصوت غير موجود'); return s; };
export function dropSound(s) { if (s.key) bad('هذا من أصوات التطبيق، يمكنك إخفاؤه'); media.unlink('sound', s.id); run('DELETE FROM sounds WHERE id=?', s.id); }
// one's own recordings are kept for a month after their last use
export function sweepSounds() { const t = now() - 30 * DAY, rows = all("SELECT * FROM sounds WHERE key IS NULL AND open=0 AND created_at<? AND (from_story IS NULL OR picked=0) AND NOT EXISTS (SELECT 1 FROM stories x WHERE x.sound=sounds.id) AND NOT EXISTS (SELECT 1 FROM memories x WHERE x.sound=sounds.id) AND NOT EXISTS (SELECT 1 FROM sound_saves x WHERE x.sound=sounds.id) AND NOT EXISTS (SELECT 1 FROM media_refs r WHERE r.media=sounds.media AND r.scope='msg')", t); rows.forEach(dropSound); return rows.length; }
/** The voice of somebody's own video becomes a sound under their name, because they say so; it is theirs from then on and outlives the video. null: this file cannot be read here, the page takes the voice out itself. */
export async function keepVoice(st, { title = '', open = false } = {}) {
  const name = title || 'صوت أصلي', on = open && ['public', 'followers'].includes(st.audience) && user(st.user)?.open ? 1 : 0; let s = one('SELECT * FROM sounds WHERE from_story=?', st.id); if (s?.picked) return s;
  if (!s) {
    const v = await media.reading(st.media, voiceOf); if (v === 'none') fail(400, 'silent', 'هذا المقطع دون صوت'); if (!v) return null; s = one('SELECT * FROM sounds WHERE from_story=?', st.id);
    if (!s) { const m = media.importData(v.data, { owner: st.user, kind: 'audio', mime: 'audio/mp4', secs: v.secs }), id = Number(run('INSERT INTO sounds(media,owner,title,search,secs,from_story,created_at) VALUES(?,?,?,?,?,?,?)', m, st.user, name, fold(name), v.secs, st.id, now()).lastInsertRowid); media.link(m, 'sound', id); s = { id }; }
  }
  run('UPDATE sounds SET picked=1, open=?, title=?, search=? WHERE id=?', on, name, fold(name), s.id); run('UPDATE stories SET sound=?, sound_in=1 WHERE id=?', s.id, st.id); return one('SELECT * FROM sounds WHERE id=?', s.id);
}
// What nobody saved on purpose goes with its blink, unless others have taken it up in the meantime.
export function partSound(story) { const s = one('SELECT * FROM sounds WHERE from_story=? AND picked=0', story); if (s && !val('SELECT COUNT(*) FROM stories WHERE sound=? AND id<>?', s.id, story) && !one('SELECT 1 FROM sound_saves WHERE sound=? AND user<>?', s.id, s.owner)) dropSound(s); }
export const soundCount = () => val("SELECT COUNT(*) FROM sounds WHERE state='live' AND open=1");
