// One SQLite file (WAL mode) holds everything except the photos and videos, which are plain files next to it.
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { cfg } from './config.js';
import { HELLO, renewed, UPKEEP } from './lib/renew.js';

fs.mkdirSync(cfg.dataDir, { recursive: true, mode: 0o700 });
export const dbFile = path.join(cfg.dataDir, 'blinkchat.db');
export const db = new DatabaseSync(dbFile);
db.exec('PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL; PRAGMA synchronous=NORMAL; PRAGMA foreign_keys=ON; PRAGMA temp_store=MEMORY;'); // patience first: a command that runs beside the live app may find the file busy for a moment

const cache = new Map();
export function q(sql) {
  let s = cache.get(sql);
  if (!s) { s = db.prepare(sql); cache.set(sql, s); }
  return s;
}
export const one = (sql, ...a) => q(sql).get(...a);
export const all = (sql, ...a) => q(sql).all(...a);
export const run = (sql, ...a) => q(sql).run(...a);
export const val = (sql, ...a) => { const r = q(sql).get(...a); return r ? Object.values(r)[0] : undefined; };
export const marks = (list) => list.map(() => '?').join(',');

let depth = 0;
export function tx(fn) {
  if (depth) return fn();
  db.exec('BEGIN IMMEDIATE'); depth++;
  try { const r = fn(); db.exec('COMMIT'); return r; }
  catch (e) { db.exec('ROLLBACK'); throw e; }
  finally { depth--; }
}

const V1 = `
CREATE TABLE settings(key TEXT PRIMARY KEY, value TEXT NOT NULL, updated_at INTEGER NOT NULL);

CREATE TABLE users(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT NOT NULL, ukey TEXT NOT NULL UNIQUE, name TEXT NOT NULL, search TEXT NOT NULL DEFAULT '',
  phone TEXT UNIQUE, email TEXT UNIQUE, phone_ok INTEGER NOT NULL DEFAULT 0, email_ok INTEGER NOT NULL DEFAULT 0,
  pass TEXT, birth TEXT, gender TEXT, city TEXT NOT NULL DEFAULT '', bio TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT '', status_at INTEGER,
  avatar TEXT, cover TEXT, character TEXT,
  account TEXT NOT NULL DEFAULT 'personal', open INTEGER NOT NULL DEFAULT 1,
  verified INTEGER NOT NULL DEFAULT 0, plus_until INTEGER NOT NULL DEFAULT 0, score INTEGER NOT NULL DEFAULT 0,
  prefs TEXT NOT NULL DEFAULT '{}', interests TEXT NOT NULL DEFAULT '[]',
  admin_role TEXT, admin_perms TEXT, totp TEXT, totp_on INTEGER NOT NULL DEFAULT 0, totp_last INTEGER NOT NULL DEFAULT 0,
  state TEXT NOT NULL DEFAULT 'active', state_until INTEGER, state_note TEXT,
  demo INTEGER NOT NULL DEFAULT 0, views INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL, seen_at INTEGER NOT NULL DEFAULT 0, deleted_at INTEGER);
CREATE INDEX users_search ON users(search);
CREATE INDEX users_created ON users(created_at);
CREATE INDEX users_seen ON users(seen_at);

CREATE TABLE sessions(id TEXT PRIMARY KEY, user INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, created_at INTEGER NOT NULL,
  used_at INTEGER NOT NULL, ip TEXT, agent TEXT, admin_until INTEGER NOT NULL DEFAULT 0);
CREATE INDEX sessions_user ON sessions(user);
CREATE TABLE codes(id INTEGER PRIMARY KEY AUTOINCREMENT, user INTEGER REFERENCES users(id) ON DELETE CASCADE, kind TEXT NOT NULL, target TEXT,
  hash TEXT NOT NULL, tries INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL, used_at INTEGER);
CREATE INDEX codes_user ON codes(user, kind);

CREATE TABLE names(ukey TEXT PRIMARY KEY, note TEXT NOT NULL DEFAULT '', price REAL, created_by INTEGER, created_at INTEGER NOT NULL);
CREATE TABLE name_requests(id INTEGER PRIMARY KEY AUTOINCREMENT, user INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, wanted TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '', state TEXT NOT NULL DEFAULT 'pending', reply TEXT, handled_by INTEGER, created_at INTEGER NOT NULL, handled_at INTEGER);

CREATE TABLE friends(a INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, b INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  asked_by INTEGER NOT NULL, state TEXT NOT NULL DEFAULT 'pending', created_at INTEGER NOT NULL, accepted_at INTEGER,
  streak INTEGER NOT NULL DEFAULT 0, streak_day INTEGER NOT NULL DEFAULT 0, a_day INTEGER NOT NULL DEFAULT 0, b_day INTEGER NOT NULL DEFAULT 0,
  lost INTEGER NOT NULL DEFAULT 0, lost_at INTEGER, best_a INTEGER NOT NULL DEFAULT 0, best_b INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY(a,b), CHECK(a<b));
CREATE INDEX friends_b ON friends(b);
CREATE TABLE follows(user INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, target INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL, PRIMARY KEY(user,target));
CREATE INDEX follows_target ON follows(target);
CREATE TABLE blocks(user INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, target INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL, PRIMARY KEY(user,target));
CREATE INDEX blocks_target ON blocks(target);

CREATE TABLE media(id TEXT PRIMARY KEY, owner INTEGER REFERENCES users(id) ON DELETE SET NULL, kind TEXT NOT NULL, mime TEXT NOT NULL, size INTEGER NOT NULL,
  w INTEGER, h INTEGER, secs REAL, thumb INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL);
CREATE INDEX media_owner ON media(owner);
CREATE TABLE media_refs(media TEXT NOT NULL REFERENCES media(id) ON DELETE CASCADE, scope TEXT NOT NULL, ref INTEGER NOT NULL, PRIMARY KEY(media,scope,ref));
CREATE INDEX media_refs_ref ON media_refs(scope, ref);

CREATE TABLE convs(id INTEGER PRIMARY KEY AUTOINCREMENT, kind TEXT NOT NULL, pair TEXT UNIQUE, name TEXT NOT NULL DEFAULT '', avatar TEXT, owner INTEGER,
  ttl TEXT NOT NULL DEFAULT 'off', created_at INTEGER NOT NULL, last_id INTEGER NOT NULL DEFAULT 0, last_at INTEGER NOT NULL);
CREATE TABLE members(conv INTEGER NOT NULL REFERENCES convs(id) ON DELETE CASCADE, user INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'member', joined_at INTEGER NOT NULL, read_id INTEGER NOT NULL DEFAULT 0, got_id INTEGER NOT NULL DEFAULT 0,
  cleared_id INTEGER NOT NULL DEFAULT 0, muted_until INTEGER NOT NULL DEFAULT 0, pinned INTEGER NOT NULL DEFAULT 0, wall TEXT, PRIMARY KEY(conv,user));
CREATE INDEX members_user ON members(user);
CREATE TABLE messages(id INTEGER PRIMARY KEY AUTOINCREMENT, conv INTEGER NOT NULL REFERENCES convs(id) ON DELETE CASCADE, sender INTEGER NOT NULL,
  kind TEXT NOT NULL, body TEXT NOT NULL DEFAULT '', media TEXT, meta TEXT NOT NULL DEFAULT '{}', reply_to INTEGER, cid TEXT,
  created_at INTEGER NOT NULL, expires_at INTEGER, deleted INTEGER NOT NULL DEFAULT 0);
CREATE INDEX messages_conv ON messages(conv, id);
CREATE INDEX messages_expire ON messages(expires_at) WHERE expires_at IS NOT NULL;
CREATE UNIQUE INDEX messages_cid ON messages(sender, conv, cid) WHERE cid IS NOT NULL;
CREATE TABLE snap_views(msg INTEGER NOT NULL REFERENCES messages(id) ON DELETE CASCADE, user INTEGER NOT NULL, opened_at INTEGER, plays INTEGER NOT NULL DEFAULT 0,
  saved_at INTEGER, PRIMARY KEY(msg,user));
CREATE TABLE saved_msgs(msg INTEGER NOT NULL REFERENCES messages(id) ON DELETE CASCADE, user INTEGER NOT NULL, PRIMARY KEY(msg,user));

CREATE TABLE stories(id INTEGER PRIMARY KEY AUTOINCREMENT, user INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, kind TEXT NOT NULL, media TEXT NOT NULL,
  fx TEXT NOT NULL DEFAULT '', overlay TEXT, caption TEXT NOT NULL DEFAULT '', search TEXT NOT NULL DEFAULT '', audience TEXT NOT NULL DEFAULT 'friends', place INTEGER,
  secs REAL NOT NULL DEFAULT 6, created_at INTEGER NOT NULL, expires_at INTEGER, views INTEGER NOT NULL DEFAULT 0, likes INTEGER NOT NULL DEFAULT 0,
  comments INTEGER NOT NULL DEFAULT 0, shares INTEGER NOT NULL DEFAULT 0, boosted_until INTEGER NOT NULL DEFAULT 0, comments_on INTEGER NOT NULL DEFAULT 1,
  state TEXT NOT NULL DEFAULT 'live');
CREATE INDEX stories_user ON stories(user, created_at);
CREATE INDEX stories_live ON stories(state, audience, created_at);
CREATE INDEX stories_place ON stories(place) WHERE place IS NOT NULL;
CREATE TABLE story_views(story INTEGER NOT NULL REFERENCES stories(id) ON DELETE CASCADE, user INTEGER NOT NULL, first_at INTEGER NOT NULL, last_at INTEGER NOT NULL,
  times INTEGER NOT NULL DEFAULT 1, PRIMARY KEY(story,user));
CREATE TABLE story_likes(story INTEGER NOT NULL REFERENCES stories(id) ON DELETE CASCADE, user INTEGER NOT NULL, at INTEGER NOT NULL, PRIMARY KEY(story,user));
CREATE TABLE story_comments(id INTEGER PRIMARY KEY AUTOINCREMENT, story INTEGER NOT NULL REFERENCES stories(id) ON DELETE CASCADE, user INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  body TEXT NOT NULL, priority INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL);
CREATE INDEX story_comments_story ON story_comments(story, id);
CREATE TABLE memories(id INTEGER PRIMARY KEY AUTOINCREMENT, user INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, kind TEXT NOT NULL, media TEXT NOT NULL,
  fx TEXT NOT NULL DEFAULT '', overlay TEXT, caption TEXT NOT NULL DEFAULT '', created_at INTEGER NOT NULL);
CREATE INDEX memories_user ON memories(user, id);

CREATE TABLE places(id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, search TEXT NOT NULL DEFAULT '', category TEXT NOT NULL, about TEXT NOT NULL DEFAULT '',
  lat REAL NOT NULL, lng REAL NOT NULL, city TEXT NOT NULL DEFAULT '', address TEXT NOT NULL DEFAULT '', phone TEXT NOT NULL DEFAULT '', website TEXT NOT NULL DEFAULT '',
  hours TEXT NOT NULL DEFAULT '', cover TEXT, logo TEXT, owner INTEGER REFERENCES users(id) ON DELETE SET NULL, added_by INTEGER, source TEXT NOT NULL DEFAULT 'user', osm TEXT UNIQUE,
  state TEXT NOT NULL DEFAULT 'pending', note TEXT, verified INTEGER NOT NULL DEFAULT 0, featured_until INTEGER NOT NULL DEFAULT 0,
  stars REAL NOT NULL DEFAULT 0, ratings INTEGER NOT NULL DEFAULT 0, demo INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL);
CREATE INDEX places_geo ON places(state, lat, lng);
CREATE INDEX places_owner ON places(owner);
CREATE TABLE place_photos(id INTEGER PRIMARY KEY AUTOINCREMENT, place INTEGER NOT NULL REFERENCES places(id) ON DELETE CASCADE, media TEXT NOT NULL, user INTEGER, created_at INTEGER NOT NULL);
CREATE INDEX place_photos_place ON place_photos(place);
CREATE TABLE place_follows(place INTEGER NOT NULL REFERENCES places(id) ON DELETE CASCADE, user INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, created_at INTEGER NOT NULL, PRIMARY KEY(place,user));
CREATE TABLE place_saves(place INTEGER NOT NULL REFERENCES places(id) ON DELETE CASCADE, user INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, created_at INTEGER NOT NULL, PRIMARY KEY(place,user));
CREATE TABLE checkins(id INTEGER PRIMARY KEY AUTOINCREMENT, place INTEGER NOT NULL REFERENCES places(id) ON DELETE CASCADE, user INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  shared INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL);
CREATE INDEX checkins_user ON checkins(user, id);
CREATE INDEX checkins_place ON checkins(place, id);
CREATE TABLE reviews(id INTEGER PRIMARY KEY AUTOINCREMENT, place INTEGER NOT NULL REFERENCES places(id) ON DELETE CASCADE, user INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  stars INTEGER NOT NULL, body TEXT NOT NULL DEFAULT '', media TEXT NOT NULL DEFAULT '[]', reply TEXT, reply_at INTEGER, created_at INTEGER NOT NULL, state TEXT NOT NULL DEFAULT 'live', UNIQUE(place,user));
CREATE TABLE offers(id INTEGER PRIMARY KEY AUTOINCREMENT, place INTEGER NOT NULL REFERENCES places(id) ON DELETE CASCADE, title TEXT NOT NULL, details TEXT NOT NULL DEFAULT '',
  percent INTEGER NOT NULL DEFAULT 0, code TEXT NOT NULL DEFAULT '', media TEXT, starts INTEGER NOT NULL, ends INTEGER NOT NULL, state TEXT NOT NULL DEFAULT 'live', created_at INTEGER NOT NULL);
CREATE INDEX offers_place ON offers(place);

CREATE TABLE merchants(user INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, business TEXT NOT NULL, category TEXT NOT NULL, licence TEXT NOT NULL DEFAULT '',
  place INTEGER, state TEXT NOT NULL DEFAULT 'pending', note TEXT, verified INTEGER NOT NULL DEFAULT 0, doc TEXT, doc_state TEXT NOT NULL DEFAULT 'none',
  balance REAL NOT NULL DEFAULT 0, created_at INTEGER NOT NULL, approved_at INTEGER);

CREATE TABLE ads(id INTEGER PRIMARY KEY AUTOINCREMENT, owner INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, place INTEGER, type TEXT NOT NULL, title TEXT NOT NULL,
  body TEXT NOT NULL DEFAULT '', kind TEXT NOT NULL DEFAULT 'image', media TEXT, category TEXT NOT NULL DEFAULT 'other', cta TEXT NOT NULL DEFAULT '', url TEXT NOT NULL DEFAULT '',
  cities TEXT NOT NULL DEFAULT '[]', gender TEXT NOT NULL DEFAULT 'all', age_min INTEGER NOT NULL DEFAULT 18, age_max INTEGER NOT NULL DEFAULT 50, interests TEXT NOT NULL DEFAULT '[]',
  budget_kind TEXT NOT NULL DEFAULT 'daily', budget REAL NOT NULL DEFAULT 0, starts INTEGER NOT NULL, ends INTEGER NOT NULL,
  state TEXT NOT NULL DEFAULT 'review', note TEXT, spent REAL NOT NULL DEFAULT 0, views INTEGER NOT NULL DEFAULT 0, clicks INTEGER NOT NULL DEFAULT 0, likes INTEGER NOT NULL DEFAULT 0,
  shares INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL, approved_at INTEGER);
CREATE INDEX ads_state ON ads(state, starts, ends);
CREATE INDEX ads_owner ON ads(owner);
CREATE TABLE ad_days(ad INTEGER NOT NULL REFERENCES ads(id) ON DELETE CASCADE, day INTEGER NOT NULL, views INTEGER NOT NULL DEFAULT 0, clicks INTEGER NOT NULL DEFAULT 0,
  engage INTEGER NOT NULL DEFAULT 0, spent REAL NOT NULL DEFAULT 0, PRIMARY KEY(ad,day));
CREATE TABLE ad_seen(ad INTEGER NOT NULL REFERENCES ads(id) ON DELETE CASCADE, user INTEGER NOT NULL, day INTEGER NOT NULL, views INTEGER NOT NULL DEFAULT 0, clicks INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(ad,user,day));
CREATE TABLE ad_saves(ad INTEGER NOT NULL REFERENCES ads(id) ON DELETE CASCADE, user INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, created_at INTEGER NOT NULL, PRIMARY KEY(ad,user));
CREATE TABLE ad_likes(ad INTEGER NOT NULL REFERENCES ads(id) ON DELETE CASCADE, user INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, PRIMARY KEY(ad,user));
CREATE TABLE ad_alerts(merchant INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, user INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, PRIMARY KEY(merchant,user));

CREATE TABLE payments(id INTEGER PRIMARY KEY AUTOINCREMENT, user INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, kind TEXT NOT NULL, plan TEXT, for_user INTEGER, amount REAL NOT NULL,
  code TEXT NOT NULL UNIQUE, state TEXT NOT NULL DEFAULT 'pending', note TEXT NOT NULL DEFAULT '', reply TEXT, handled_by INTEGER, created_at INTEGER NOT NULL, handled_at INTEGER);
CREATE INDEX payments_user ON payments(user);
CREATE INDEX payments_state ON payments(state, kind);
CREATE TABLE plus_passes(id INTEGER PRIMARY KEY AUTOINCREMENT, giver INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, taker INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, created_at INTEGER NOT NULL);

CREATE TABLE locations(user INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, lat REAL NOT NULL, lng REAL NOT NULL, acc REAL, at INTEGER NOT NULL);

CREATE TABLE notes(id INTEGER PRIMARY KEY AUTOINCREMENT, user INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, kind TEXT NOT NULL, actor INTEGER, title TEXT NOT NULL, body TEXT NOT NULL DEFAULT '',
  link TEXT NOT NULL DEFAULT '', created_at INTEGER NOT NULL, read_at INTEGER);
CREATE INDEX notes_user ON notes(user, id);
CREATE TABLE push_subs(endpoint TEXT PRIMARY KEY, user INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, session TEXT, p256dh TEXT NOT NULL, auth TEXT NOT NULL, created_at INTEGER NOT NULL);
CREATE INDEX push_user ON push_subs(user);

CREATE TABLE reports(id INTEGER PRIMARY KEY AUTOINCREMENT, reporter INTEGER NOT NULL, kind TEXT NOT NULL, ref INTEGER NOT NULL, about INTEGER, reason TEXT NOT NULL, details TEXT NOT NULL DEFAULT '',
  copy TEXT NOT NULL DEFAULT '{}', state TEXT NOT NULL DEFAULT 'open', action TEXT, handled_by INTEGER, created_at INTEGER NOT NULL, handled_at INTEGER);
CREATE INDEX reports_state ON reports(state, id);
CREATE TABLE tickets(id INTEGER PRIMARY KEY AUTOINCREMENT, user INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, kind TEXT NOT NULL, body TEXT NOT NULL, media TEXT, state TEXT NOT NULL DEFAULT 'open',
  reply TEXT, handled_by INTEGER, created_at INTEGER NOT NULL, handled_at INTEGER);
CREATE TABLE audit(id INTEGER PRIMARY KEY AUTOINCREMENT, admin INTEGER, action TEXT NOT NULL, target TEXT NOT NULL DEFAULT '', details TEXT NOT NULL DEFAULT '', ip TEXT, created_at INTEGER NOT NULL);
CREATE TABLE counters(day INTEGER NOT NULL, name TEXT NOT NULL, n INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(day,name));
`;

// what a person likes to watch (it fades with time), the #words of the blinks, how much of each was watched, and what was passed on to one's own people
const V2 = `
CREATE TABLE tastes(user INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, what TEXT NOT NULL, score REAL NOT NULL, at INTEGER NOT NULL, PRIMARY KEY(user,what)) WITHOUT ROWID;
CREATE TABLE story_tags(story INTEGER NOT NULL REFERENCES stories(id) ON DELETE CASCADE, tag TEXT NOT NULL, word TEXT NOT NULL, PRIMARY KEY(story,tag)) WITHOUT ROWID;
CREATE INDEX story_tags_tag ON story_tags(tag, story);
CREATE TABLE reposts(story INTEGER NOT NULL REFERENCES stories(id) ON DELETE CASCADE, user INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, at INTEGER NOT NULL, PRIMARY KEY(story,user)) WITHOUT ROWID;
CREATE INDEX reposts_user ON reposts(user, at);
ALTER TABLE stories ADD COLUMN reposts INTEGER NOT NULL DEFAULT 0;
ALTER TABLE story_views ADD COLUMN watched REAL;
ALTER TABLE story_views ADD COLUMN hidden INTEGER NOT NULL DEFAULT 0;
`;
// sounds: the app's own (key), what the panel added, and what people recorded or brought themselves. open: everybody may use it. from_story: taken from a blink that has a voice of its own
const V3 = `
CREATE TABLE sounds(id INTEGER PRIMARY KEY AUTOINCREMENT, key TEXT UNIQUE, media TEXT, owner INTEGER REFERENCES users(id) ON DELETE CASCADE, title TEXT NOT NULL, artist TEXT NOT NULL DEFAULT '', search TEXT NOT NULL DEFAULT '', cat TEXT NOT NULL DEFAULT '',
  secs REAL NOT NULL DEFAULT 0, wave TEXT NOT NULL DEFAULT '', state TEXT NOT NULL DEFAULT 'live', open INTEGER NOT NULL DEFAULT 0, uses INTEGER NOT NULL DEFAULT 0, from_story INTEGER, mark TEXT NOT NULL DEFAULT '', created_at INTEGER NOT NULL);
CREATE INDEX sounds_live ON sounds(state, open, uses); CREATE INDEX sounds_owner ON sounds(owner);
CREATE TABLE sound_saves(sound INTEGER NOT NULL REFERENCES sounds(id) ON DELETE CASCADE, user INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, at INTEGER NOT NULL, PRIMARY KEY(sound,user)) WITHOUT ROWID;
ALTER TABLE stories ADD COLUMN sound INTEGER; ALTER TABLE stories ADD COLUMN sound_at REAL NOT NULL DEFAULT 0; ALTER TABLE stories ADD COLUMN sound_in INTEGER NOT NULL DEFAULT 0;
CREATE INDEX stories_sound ON stories(sound) WHERE sound IS NOT NULL;
ALTER TABLE memories ADD COLUMN sound INTEGER; ALTER TABLE memories ADD COLUMN sound_at REAL NOT NULL DEFAULT 0; ALTER TABLE memories ADD COLUMN sound_in INTEGER NOT NULL DEFAULT 0;
`;
// comments: an answer hangs under the comment it answers, each can be liked, and it is known who has looked at them since the last one came
const V4 = `
ALTER TABLE story_comments ADD COLUMN parent INTEGER REFERENCES story_comments(id) ON DELETE CASCADE; ALTER TABLE story_comments ADD COLUMN likes INTEGER NOT NULL DEFAULT 0;
CREATE INDEX story_comments_parent ON story_comments(parent, id) WHERE parent IS NOT NULL;
CREATE TABLE comment_likes(comment INTEGER NOT NULL REFERENCES story_comments(id) ON DELETE CASCADE, user INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, at INTEGER NOT NULL, PRIMARY KEY(comment,user)) WITHOUT ROWID;
CREATE TABLE talk_seen(story INTEGER NOT NULL REFERENCES stories(id) ON DELETE CASCADE, user INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, last INTEGER NOT NULL, PRIMARY KEY(story,user)) WITHOUT ROWID;
`;
const STEPS = [V1, V2, V3, V4];
export function migrate() {
  const at = val('PRAGMA user_version');
  if (at > STEPS.length) throw new Error(`the data was written by a newer version (schema ${at}); this one knows ${STEPS.length}`);
  for (let i = at; i < STEPS.length; i++) {
    db.exec('BEGIN IMMEDIATE');
    try { db.exec(STEPS[i]); db.exec(`PRAGMA user_version=${i + 1}`); db.exec('COMMIT'); }
    catch (e) { db.exec('ROLLBACK'); throw e; }
  }
  return { from: at, to: STEPS.length };
}
export const count = (name, n = 1, day) => run('INSERT INTO counters(day,name,n) VALUES(?,?,?) ON CONFLICT(day,name) DO UPDATE SET n=n+excluded.n', day, name, n);
// columns that came later without a new version number: an earlier version of the app does not mind them, so the owner can always go back to it with today's data
const MORE = { stories: { wide: 'INTEGER NOT NULL DEFAULT 0', also: "TEXT NOT NULL DEFAULT ''", pin: 'INTEGER NOT NULL DEFAULT 0', refused: "TEXT NOT NULL DEFAULT ''", plays: 'INTEGER NOT NULL DEFAULT 0', stayed: 'REAL NOT NULL DEFAULT 0', prize: "TEXT NOT NULL DEFAULT ''", spots: "TEXT NOT NULL DEFAULT ''" }, memories: { spots: "TEXT NOT NULL DEFAULT ''" }, snap_views: { shot_at: 'INTEGER' }, story_views: { shot_at: 'INTEGER' }, media: { away: 'INTEGER NOT NULL DEFAULT 0' }, users: { told_streak: 'INTEGER NOT NULL DEFAULT 0', looks: 'TEXT', figure: 'TEXT', lang: "TEXT NOT NULL DEFAULT ''" }, story_comments: { held: 'INTEGER NOT NULL DEFAULT 0' }, sounds: { picked: 'INTEGER NOT NULL DEFAULT 1', lock: 'INTEGER NOT NULL DEFAULT 0', rank: 'INTEGER', work: "TEXT NOT NULL DEFAULT ''", licence: "TEXT NOT NULL DEFAULT ''", link: "TEXT NOT NULL DEFAULT ''" }, tickets: { auto: 'TEXT', note: "TEXT NOT NULL DEFAULT ''", urgent: 'INTEGER NOT NULL DEFAULT 0', told: 'INTEGER NOT NULL DEFAULT 1' }, payments: { via: "TEXT NOT NULL DEFAULT 'bank'" }, offers: { days: 'INTEGER NOT NULL DEFAULT 127', from_min: 'INTEGER', to_min: 'INTEGER', pin: "TEXT NOT NULL DEFAULT ''", kind: "TEXT NOT NULL DEFAULT ''" } }; // see lib/when.js
migrate(); const asked = all('PRAGMA table_info(sounds)').some((c) => c.name === 'picked'), measured = all('PRAGMA table_info(stories)').some((c) => c.name === 'plays');
for (const [t, cols] of Object.entries(MORE)) { const has = new Set(all(`PRAGMA table_info(${t})`).map((c) => c.name)); for (const [k, v] of Object.entries(cols)) if (!has.has(k)) db.exec(`ALTER TABLE ${t} ADD COLUMN ${k} ${v}`); }
if (!measured) run("UPDATE stories SET (plays, stayed)=(SELECT COUNT(*), COALESCE(SUM(MIN(v.watched,1.5)),0) FROM story_views v WHERE v.story=stories.id AND v.watched IS NOT NULL) WHERE audience='public'"); // how much of it people stayed for, out of what is known already
// Until then the voice of every public video had become a sound by itself. Now its maker saves it, or nobody does: what others have taken up stays as it was, the rest is put away
if (!asked) run('UPDATE sounds SET picked=0, open=0 WHERE from_story IS NOT NULL AND uses=0 AND NOT EXISTS (SELECT 1 FROM sound_saves v WHERE v.sound=sounds.id AND v.user<>sounds.owner)');
// The switch that saves them without asking used to be on, and whoever had ever changed any setting had that written down with the rest. It starts off for everybody (now story.voice); what it saved meanwhile under no name of its own is put away too
const WAS = "CASE WHEN json_valid(prefs) THEN json_extract(prefs,'$.story.sound') END"; if (val(`SELECT 1 FROM users WHERE ${WAS} IS NOT NULL LIMIT 1`)) {
  run(`UPDATE sounds SET picked=0, open=0 WHERE from_story IS NOT NULL AND title='صوت أصلي' AND uses=0 AND owner IN (SELECT id FROM users WHERE ${WAS}=1) AND NOT EXISTS (SELECT 1 FROM sound_saves v WHERE v.sound=sounds.id AND v.user<>sounds.owner)`);
  run(`UPDATE users SET prefs=json_remove(prefs,'$.story.sound') WHERE ${WAS} IS NOT NULL`);
}
db.exec("CREATE TABLE IF NOT EXISTS facekeys(id TEXT PRIMARY KEY, user INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, created_at INTEGER NOT NULL, used_at INTEGER NOT NULL, agent TEXT NOT NULL DEFAULT '', ip TEXT NOT NULL DEFAULT '')"); db.exec('CREATE INDEX IF NOT EXISTS facekeys_user ON facekeys(user)'); // phones that sign somebody in by the face (lib/auth.js)
db.exec("CREATE TABLE IF NOT EXISTS saved(id TEXT PRIMARY KEY, user INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, created_at INTEGER NOT NULL, used_at INTEGER NOT NULL, agent TEXT NOT NULL DEFAULT '', ip TEXT NOT NULL DEFAULT '')"); db.exec('CREATE INDEX IF NOT EXISTS saved_user ON saved(user)'); if (!all('PRAGMA table_info(saved)').some((c) => c.name === 'face')) db.exec('ALTER TABLE saved ADD COLUMN face INTEGER NOT NULL DEFAULT 0'); // accounts that a phone may sign in again with one touch (lib/auth.js)
db.exec('CREATE TABLE IF NOT EXISTS sound_uses(sound INTEGER NOT NULL REFERENCES sounds(id) ON DELETE CASCADE, user INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, at INTEGER NOT NULL, PRIMARY KEY(sound,user)) WITHOUT ROWID'); // who has put a sound under a public blink
// who had a sound under a blink that is over by now: it still speaks for the sound for a week (lib/sounds.js, rising). It begins with what is known of the last one
if (!val("SELECT 1 FROM sqlite_master WHERE name='sound_days'")) {
  db.exec('BEGIN; CREATE TABLE sound_days(sound INTEGER NOT NULL REFERENCES sounds(id) ON DELETE CASCADE, user INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, at INTEGER NOT NULL, PRIMARY KEY(sound,user)) WITHOUT ROWID;');
  run('INSERT INTO sound_days(sound,user,at) SELECT sound, user, MAX(at) FROM (SELECT sound, user, at FROM sound_uses UNION ALL SELECT sound, user, created_at FROM memories WHERE sound IS NOT NULL) WHERE at>? AND sound IN (SELECT id FROM sounds) GROUP BY sound, user', Date.now() - 7 * 86400000); db.exec('COMMIT');
}
// heavy files on their way to the store (lib/store.js): what waits, what is to be deleted there, and what of it still lies here
db.exec('CREATE TABLE IF NOT EXISTS store_todo(id TEXT PRIMARY KEY, at INTEGER NOT NULL, tries INTEGER NOT NULL DEFAULT 0) WITHOUT ROWID; CREATE TABLE IF NOT EXISTS store_gone(id TEXT PRIMARY KEY, at INTEGER NOT NULL) WITHOUT ROWID; CREATE TABLE IF NOT EXISTS store_here(id TEXT PRIMARY KEY, at INTEGER NOT NULL) WITHOUT ROWID;');
// the ten most watched people (lib/ten.js): how often each was watched on each day, and who held which place when the day ended. It begins with what is known
// of the clips that are still there; the days in a row are counted from the day it came
if (!val("SELECT 1 FROM sqlite_master WHERE name='ten_views'")) {
  db.exec('BEGIN; CREATE TABLE ten_views(day INTEGER NOT NULL, user INTEGER NOT NULL, n INTEGER NOT NULL, PRIMARY KEY(day,user)) WITHOUT ROWID; CREATE TABLE ten_held(day INTEGER NOT NULL, place INTEGER NOT NULL, user INTEGER NOT NULL, days INTEGER NOT NULL, n INTEGER NOT NULL, PRIMARY KEY(day,place)) WITHOUT ROWID;');
  run("INSERT INTO ten_views(day,user,n) SELECT (v.first_at+10800000)/86400000, s.user, COUNT(*) FROM story_views v JOIN stories s ON s.id=v.story WHERE s.audience='public' AND v.hidden=0 AND v.user<>s.user GROUP BY 1,2"); run('INSERT INTO ten_held(day,place,user,days,n) VALUES(?,0,0,0,0)', Math.floor((Date.now() + 10800000) / 86400000) - 1); db.exec('COMMIT');
}
// what is done once over what was there already, however often the app is started or taken back to an earlier version
db.exec('CREATE TABLE IF NOT EXISTS once(key TEXT PRIMARY KEY, at INTEGER NOT NULL) WITHOUT ROWID');
function once(key, fn) { if (val('SELECT 1 FROM once WHERE key=?', key)) return; db.exec('BEGIN IMMEDIATE'); try { fn(); run('INSERT INTO once(key,at) VALUES(?,?)', key, Date.now()); db.exec('COMMIT'); } catch (e) { db.exec('ROLLBACK'); throw e; } }
// until 25 December 2026 only what was watched in «بلينك» counted for the ten; now all of it does: what is known of the week before, of clips that are still there and of snaps
once('ten: every view', () => run(`INSERT INTO ten_views(day,user,n) SELECT day, user, COUNT(*) FROM (
    SELECT (v.first_at+10800000)/86400000 AS day, s.user AS user FROM story_views v JOIN stories s ON s.id=v.story WHERE s.audience NOT IN ('public','none') AND v.hidden=0 AND v.user<>s.user
    UNION ALL SELECT (v.opened_at+10800000)/86400000, m.sender FROM snap_views v JOIN messages m ON m.id=v.msg WHERE m.kind='snap' AND v.opened_at IS NOT NULL AND v.user<>m.sender)
  WHERE day>? GROUP BY day, user ON CONFLICT(day,user) DO UPDATE SET n=n+excluded.n`, Math.floor((Date.now() + 10800000) / 86400000) - 8));
// until the night of 25 December 2026 a clip sent to «بلينك» lasted a day; since then it stays until it is deleted. What is still there of the clips from before stays as well
once('blink: it stays', () => run("UPDATE stories SET expires_at=NULL WHERE audience='public' AND state='live' AND expires_at<=created_at+?", 2 * 86400000));
db.exec('CREATE INDEX IF NOT EXISTS stories_wide ON stories(created_at) WHERE wide=1'); // the trend (lib/pool.js)
// since 28 December 2026 the voices are played as they are, no longer a little higher
once('voice: as it is', () => { const v = val("SELECT value FROM settings WHERE key='tongue'"), t = v && JSON.parse(v); if (t?.up === 1.06) run("UPDATE settings SET value=? WHERE key='tongue'", JSON.stringify({ ...t, up: 1 })); });
// what is before everybody is looked at (lib/guard.js). state: wait, ok, doubt, stop, then what the team said: pass, gone; none: it could not be looked at; old: something newer came. held: people do not see it as long as that is so
db.exec("CREATE TABLE IF NOT EXISTS checks(id INTEGER PRIMARY KEY AUTOINCREMENT, kind TEXT NOT NULL, ref INTEGER NOT NULL, user INTEGER NOT NULL, state TEXT NOT NULL DEFAULT 'wait', held INTEGER NOT NULL DEFAULT 0, cat TEXT NOT NULL DEFAULT '', why TEXT NOT NULL DEFAULT '', what TEXT NOT NULL DEFAULT '{}', micro INTEGER NOT NULL DEFAULT 0, tries INTEGER NOT NULL DEFAULT 0, asked INTEGER NOT NULL DEFAULT 0, by INTEGER, at INTEGER NOT NULL, done_at INTEGER)"); db.exec('CREATE INDEX IF NOT EXISTS checks_ref ON checks(kind, ref)'); db.exec('CREATE INDEX IF NOT EXISTS checks_state ON checks(state, id)');
// from the night of 27 December 2026 on the app writes proper Arabic: so does what it had written itself before (lib/renew.js)
once('words: proper Arabic', () => {
  for (const r of all("SELECT id,body FROM messages WHERE deleted=0 AND (kind='system' OR (kind='text' AND body LIKE 'هلا % 👋%'))")) { const b = renewed(r.body); if (b) run('UPDATE messages SET body=? WHERE id=?', b, r.id); }
  for (const r of all('SELECT id,title,body FROM notes')) { const t = renewed(r.title), b = r.body && renewed(r.body); if (t || b) run('UPDATE notes SET title=?, body=? WHERE id=?', t || r.title, b || r.body, r.id); }
  for (const [k, f, [was, now]] of [['hello', 'text', HELLO], ['maintenance', 'message', UPKEEP]]) { const r = one('SELECT value FROM settings WHERE key=?', k); if (!r) continue; const v = JSON.parse(r.value); if (v?.[f] === was) run('UPDATE settings SET value=? WHERE key=?', JSON.stringify({ ...v, [f]: now }), k); }
});
// looked through every minute (lib/chat.js, expire) and every hour: without these the whole table of messages, or of friends, would be read each time
db.exec("CREATE INDEX IF NOT EXISTS messages_snap ON messages(created_at) WHERE kind='snap' AND media IS NOT NULL; CREATE INDEX IF NOT EXISTS friends_run ON friends(streak_day) WHERE streak>0; CREATE INDEX IF NOT EXISTS friends_asked ON friends(asked_by, created_at); CREATE INDEX IF NOT EXISTS story_views_user ON story_views(user, story); CREATE INDEX IF NOT EXISTS media_away ON media(away) WHERE away=1;")
// the rewards (lib/earn.js), all money in halalas. phones: which accounts were signed in on one and the same phone; earn_views: the views that count for whoever made the clip;
// earners: who is far enough and waits to be looked at (ask), for whom the owner has opened it (in, since when), not for now (no), or is shut out of it (out), and the month they are left out of (skip); stars: every star that came down or was turned
// into money, so that what somebody has is the sum of their rows; earn_months: the books of the months that are over, and whether the owner has let their stars come down; earn_ads: how much of
// a merchant's spending had really been paid for, so that nothing counts twice; barred: the phones of those who were shut out, which are known again when they come back with another account
db.exec(`CREATE TABLE IF NOT EXISTS phones(id TEXT NOT NULL, user INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, first_at INTEGER NOT NULL, last_at INTEGER NOT NULL, PRIMARY KEY(id,user)) WITHOUT ROWID;
  CREATE INDEX IF NOT EXISTS phones_user ON phones(user);
  CREATE TABLE IF NOT EXISTS earners(user INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, state TEXT NOT NULL, asked_at INTEGER, since INTEGER, said_at INTEGER, note TEXT NOT NULL DEFAULT '', skip TEXT NOT NULL DEFAULT '');
  CREATE TABLE IF NOT EXISTS earn_views(story INTEGER NOT NULL REFERENCES stories(id) ON DELETE CASCADE, user INTEGER NOT NULL, owner INTEGER NOT NULL, phone TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY(story,user)) WITHOUT ROWID;
  CREATE INDEX IF NOT EXISTS earn_views_owner ON earn_views(owner, at); CREATE INDEX IF NOT EXISTS earn_views_user ON earn_views(user, at); CREATE INDEX IF NOT EXISTS earn_views_phone ON earn_views(story, phone);
  CREATE TABLE IF NOT EXISTS stars(id INTEGER PRIMARY KEY, user INTEGER NOT NULL, month TEXT NOT NULL, kind TEXT NOT NULL, n INTEGER NOT NULL, ten INTEGER NOT NULL DEFAULT 0, note TEXT NOT NULL DEFAULT '', at INTEGER NOT NULL);
  CREATE INDEX IF NOT EXISTS stars_user ON stars(user, n); CREATE INDEX IF NOT EXISTS stars_kind ON stars(kind, n);
  CREATE TABLE IF NOT EXISTS earn_months(month TEXT PRIMARY KEY, ads INTEGER NOT NULL, plus INTEGER NOT NULL, apple INTEGER NOT NULL, fee INTEGER NOT NULL, vat INTEGER NOT NULL, cost INTEGER NOT NULL, net INTEGER NOT NULL, share REAL NOT NULL, base INTEGER NOT NULL, stars INTEGER NOT NULL, people INTEGER NOT NULL, state TEXT NOT NULL, closed_at INTEGER NOT NULL) WITHOUT ROWID;
  CREATE TABLE IF NOT EXISTS earn_ads(month TEXT NOT NULL, owner INTEGER NOT NULL, n INTEGER NOT NULL, PRIMARY KEY(month,owner)) WITHOUT ROWID;
  CREATE TABLE IF NOT EXISTS payouts(id INTEGER PRIMARY KEY AUTOINCREMENT, user INTEGER NOT NULL, stars INTEGER NOT NULL, amount INTEGER NOT NULL, holder TEXT NOT NULL, iban TEXT NOT NULL, state TEXT NOT NULL DEFAULT 'pending', reply TEXT NOT NULL DEFAULT '', handled_by INTEGER, created_at INTEGER NOT NULL, handled_at INTEGER);
  CREATE INDEX IF NOT EXISTS payouts_user ON payouts(user); CREATE INDEX IF NOT EXISTS payouts_state ON payouts(state);
  CREATE TABLE IF NOT EXISTS barred(id TEXT PRIMARY KEY, at INTEGER NOT NULL) WITHOUT ROWID;
  CREATE TABLE IF NOT EXISTS strikes(user INTEGER NOT NULL, at INTEGER NOT NULL, kind TEXT NOT NULL DEFAULT 'down'); CREATE INDEX IF NOT EXISTS strikes_user ON strikes(user, at)`);
// «بلينكات الشهر» (lib/prize.js). A card: hidden until its hour (at) → found, on a clip that waits for the owner → won → claimed, with the account the money goes to → paid; none: nobody found it.
// skip: the last clip he has passed over. prize_entries: the clips that take part, the first one of each person in a day
db.exec(`CREATE TABLE IF NOT EXISTS prize_rounds(id INTEGER PRIMARY KEY, licence TEXT NOT NULL, starts INTEGER NOT NULL, ends INTEGER NOT NULL, state TEXT NOT NULL, created_at INTEGER NOT NULL);
  CREATE TABLE IF NOT EXISTS prize_cards(id INTEGER PRIMARY KEY, round INTEGER NOT NULL REFERENCES prize_rounds(id) ON DELETE CASCADE, kind TEXT NOT NULL, amount INTEGER NOT NULL, at INTEGER NOT NULL, state TEXT NOT NULL, skip INTEGER NOT NULL DEFAULT 0, story INTEGER, user INTEGER,
    found_at INTEGER, won_at INTEGER, holder TEXT NOT NULL DEFAULT '', iban TEXT NOT NULL DEFAULT '', claimed_at INTEGER, paid_at INTEGER, told INTEGER NOT NULL DEFAULT 0);
  CREATE TABLE IF NOT EXISTS prize_entries(story INTEGER PRIMARY KEY, round INTEGER NOT NULL, user INTEGER NOT NULL, day INTEGER NOT NULL, at INTEGER NOT NULL, UNIQUE(round,user,day));
  CREATE INDEX IF NOT EXISTS prize_cards_round ON prize_cards(round, state); CREATE INDEX IF NOT EXISTS prize_cards_user ON prize_cards(user, state); CREATE INDEX IF NOT EXISTS prize_cards_story ON prize_cards(story)`);
// «لمّة» (lib/lamma.js): one camera for everybody at a gathering. Nobody sees what was taken until it opens (opens), and then all of them at once (opened). shut: nothing of it is saved or
// passed on; sound: what is heard under its film. lamma_people: state in|asked, asker: who called them, seen: when they looked at it after it had opened. lamma_shots: at: when it was taken, which
// may be long before it arrived, and cid: what the phone calls it, so that a second try does not count twice
db.exec(`CREATE TABLE IF NOT EXISTS lammas(id INTEGER PRIMARY KEY AUTOINCREMENT, code TEXT NOT NULL UNIQUE, name TEXT NOT NULL, owner INTEGER NOT NULL, opens INTEGER NOT NULL, opened INTEGER, shut INTEGER NOT NULL DEFAULT 0, sound INTEGER, created_at INTEGER NOT NULL);
  CREATE INDEX IF NOT EXISTS lammas_due ON lammas(opens) WHERE opened IS NULL;
  CREATE TABLE IF NOT EXISTS lamma_people(lamma INTEGER NOT NULL REFERENCES lammas(id) ON DELETE CASCADE, user INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, state TEXT NOT NULL, asker INTEGER, at INTEGER NOT NULL, seen INTEGER, PRIMARY KEY(lamma,user)) WITHOUT ROWID;
  CREATE INDEX IF NOT EXISTS lamma_people_user ON lamma_people(user);
  CREATE TABLE IF NOT EXISTS lamma_shots(id INTEGER PRIMARY KEY AUTOINCREMENT, lamma INTEGER NOT NULL REFERENCES lammas(id) ON DELETE CASCADE, user INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, media TEXT NOT NULL, overlay TEXT, fx TEXT NOT NULL DEFAULT '', cid TEXT NOT NULL, at INTEGER NOT NULL, created_at INTEGER NOT NULL, UNIQUE(lamma,user,cid));
  CREATE INDEX IF NOT EXISTS lamma_shots_at ON lamma_shots(lamma, at)`);
db.exec('CREATE TABLE IF NOT EXISTS plays(user INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, game TEXT NOT NULL, best INTEGER NOT NULL, at INTEGER NOT NULL, PRIMARY KEY(user,game)) WITHOUT ROWID'); // the games on the camera
if (!all('PRAGMA table_info(lammas)').some((c) => c.name === 'tuned')) db.exec('ALTER TABLE lammas ADD COLUMN tuned INTEGER NOT NULL DEFAULT 0'); // somebody has chosen what is heard under it
db.exec("CREATE TABLE IF NOT EXISTS answers(k TEXT PRIMARY KEY, q TEXT NOT NULL, a TEXT NOT NULL, tone TEXT NOT NULL DEFAULT '', n INTEGER NOT NULL DEFAULT 0, at INTEGER NOT NULL) WITHOUT ROWID; CREATE INDEX IF NOT EXISTS answers_a ON answers(a)"); // what Saif and Qamar were asked and holds for everybody: lib/recall.js; not by whom
db.exec('CREATE TABLE IF NOT EXISTS look_days(day INTEGER NOT NULL, look TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY(day,look)) WITHOUT ROWID'); // how often each face filter was sent, a day in a row; not by whom
