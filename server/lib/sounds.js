// Sounds under photos and videos: the app's own (server/sounds, written for it), what the panel adds, and what people record or bring.
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from '../config.js';
import { all, one, run, tx, val } from '../db.js';
import { DAY, bad, fold, json, notFound, now, num } from './util.js';
import * as media from './media.js';
import { areFriends, card, prefs, user } from './people.js';
import { can } from './auth.js';

export const KINDS = ['chill', 'happy', 'hype', 'arabic', 'beat', 'soft', 'cinema', 'nature', 'fx'];
const DIR = path.join(ROOT, 'server/sounds');
// The app's own sounds are put in when the server starts, and again when their file has changed. One that the panel has hidden stays hidden.
export function plant() {
  const list = json(fs.readFileSync(path.join(DIR, 'list.json'), 'utf8'), []);
  list.forEach((s, i) => {
    const file = path.join(DIR, s.key + '.mp3'), size = fs.statSync(file).size, mark = `${size}.${s.secs}.${s.title}.${s.cat}.${i}`, had = one('SELECT * FROM sounds WHERE key=?', s.key); if (had?.mark === mark && media.onDisk(had.media)) return;
    tx(() => {
      const m = media.importFile(file, { kind: 'audio', mime: 'audio/mpeg', w: null, h: null, secs: s.secs });
      if (had) { run('UPDATE sounds SET media=?, title=?, search=?, cat=?, secs=?, wave=?, mark=?, created_at=? WHERE id=?', m, s.title, fold(s.title), s.cat, s.secs, s.wave.join(','), mark, had.created_at, had.id); media.relink(m, 'sound', had.id); } else { const id = Number(run("INSERT INTO sounds(key,media,title,artist,search,cat,secs,wave,open,mark,created_at) VALUES(?,?,?,'BLINKCHAT',?,?,?,?,1,?,?)", s.key, m, s.title, fold(s.title), s.cat, s.secs, s.wave.join(','), mark, now() - i * 1000).lastInsertRowid); media.link(m, 'sound', id); }
    });
  });
}
const byName = (s) => (s.owner && !s.artist ? user(s.owner)?.name || '' : s.artist);
export const wave = (v) => (Array.isArray(v) ? v : []).slice(0, 160).map((x) => Math.round(num(x, 0, 99, 0))).join(',');
// in a blink or a snap: what is heard, from where, and what it is called. in: 0 in place of the video's own voice, 1 already mixed into the file, 2 beside that voice
export function brief(id, at, inside) {
  const s = id && one('SELECT * FROM sounds WHERE id=?', id); if (!s || (s.state !== 'live' && inside !== 1)) return undefined;
  return { id: s.id, title: s.title, by: byName(s), media: s.media, at: at || 0, secs: s.secs, in: inside || undefined, open: (s.open && s.state === 'live') || undefined, cat: s.cat || undefined, own: s.owner || undefined };
}
export const soundView = (s, me) => ({ id: s.id, title: s.title, by: byName(s), user: s.owner ? card(user(s.owner)) : undefined, media: s.media, secs: s.secs, wave: s.wave ? s.wave.split(',').map(Number) : [], cat: s.cat || undefined, uses: s.uses, open: !!s.open, mine: s.owner === me || undefined, saved: !!one('SELECT 1 FROM sound_saves WHERE sound=? AND user=?', s.id, me) || undefined });
// What somebody puts under their own blink or snap: their own sound, or one that is open to all.
export function useOf(c, b) {
  if (!b?.id) return null; const s = one("SELECT * FROM sounds WHERE id=? AND state='live'", Math.trunc(Number(b.id)) || 0); if (!s || (!s.open && s.owner !== c.me)) notFound('الصوت غير موجود');
  return { id: s.id, at: Math.round(num(b.at, 0, Math.max(0, s.secs - 0.5), 0) * 100) / 100, inside: [1, 2].includes(b.in) ? b.in : 0, s };
}
// A sound of one's own becomes everybody's when it goes out with a public blink. The count is of public blinks and of people, not of tries.
export function used(c, u, open) { if (!u) return; if (open && !u.s.open && u.s.owner === c.me && prefs(c.user).story.sound) run('UPDATE sounds SET open=1 WHERE id=?', u.id); if (open) run('UPDATE sounds SET uses=uses+1 WHERE id=?', u.id); }
export const find = (id, me, u) => { const s = one('SELECT * FROM sounds WHERE id=?', Math.trunc(Number(id)) || 0); if (!s || ((s.state !== 'live' || (!s.open && s.owner !== me)) && !can(u, 'content'))) notFound('الصوت غير موجود'); return s; };
export function dropSound(s) { if (s.key) bad('هذا من أصوات التطبيق، تقدر تخفيه'); media.unlink('sound', s.id); run('DELETE FROM sounds WHERE id=?', s.id); }
// one's own recordings are kept for a month after their last use
export function sweepSounds() { const t = now() - 30 * DAY, rows = all("SELECT * FROM sounds WHERE key IS NULL AND open=0 AND created_at<? AND NOT EXISTS (SELECT 1 FROM stories x WHERE x.sound=sounds.id) AND NOT EXISTS (SELECT 1 FROM memories x WHERE x.sound=sounds.id) AND NOT EXISTS (SELECT 1 FROM sound_saves x WHERE x.sound=sounds.id) AND NOT EXISTS (SELECT 1 FROM media_refs r WHERE r.media=sounds.media AND r.scope='msg')", t); rows.forEach(dropSound); return rows.length; }
// The voice of a public video is a sound too: it goes with its blink, unless others have taken it up or kept it in the meantime.
export function partSound(story) { const s = one('SELECT * FROM sounds WHERE from_story=?', story); if (s && !val('SELECT COUNT(*) FROM stories WHERE sound=? AND id<>?', s.id, story) && !one('SELECT 1 FROM sound_saves WHERE sound=? AND user<>?', s.id, s.owner)) dropSound(s); }
export const soundCount = () => val("SELECT COUNT(*) FROM sounds WHERE state='live' AND open=1");
