// Everything about "who is this person to me": cards, privacy choices, friendship, streaks, points.
import { all, one, run, val } from '../db.js';
import { DAY, HOUR, dayOf, json, now } from './util.js';
import { online } from './live.js';
import { say } from './lang.js';

export const PREFS = {
  theme: 'light', accent: 'maroon', saver: false, mapIcon: '',
  privacy: { location: 'ghost', people: [], story: 'friends', hide: [], contact: 'friends', seen: 'friends', find: true, activity: true, count: true },
  notify: { messages: true, snaps: true, streaks: true, stories: true, friends: true, likes: true, comments: true, ads: true, news: true, preview: true },
  sound: { ring: 'classic', note: 'blink' },
  camera: { mirror: true, keep: false, mode: 'replay', secs: 0 },
  story: { autosave: true, comments: 'everyone', voice: false, save: true }, // save: others may put a clip of «بلينك» into their phone, with its sign and its maker's name on it (web/src/app/mark.js)
  ads: { personal: true },
  buddy: '', // who goes along and talks (web/src/app/buddy.jsx): saif, qamar, or me: one's own character. Nothing: Saif for a man, Qamar for a woman
};
const CHOICES = {
  theme: ['light', 'dark', 'auto'], accent: ['maroon', 'gold', 'emerald', 'royal', 'rose', 'violet'],
  'privacy.location': ['ghost', 'friends', 'best', 'custom'], 'privacy.story': ['friends', 'best', 'public', 'followers'], 'privacy.contact': ['friends', 'everyone'], 'privacy.seen': ['friends', 'nobody'],
  'sound.ring': ['classic', 'oud', 'bells', 'pulse', 'desert'], 'sound.note': ['blink', 'drop', 'coin', 'soft', 'none'],
  'camera.mode': ['once', 'replay', 'keep'], 'camera.secs': [0, 3, 5, 10], 'story.comments': ['everyone', 'friends', 'off'],
  buddy: ['', 'saif', 'qamar', 'me'],
  mapIcon: ['', 'car', 'cat', 'falcon', 'camel', 'coffee', 'home', 'plane', 'star', 'rocket', 'palm'],
};
export const PLUS_ONLY = { accent: (v) => v !== 'maroon', mapIcon: (v) => v !== '', 'sound.ring': (v) => !['classic', 'bells'].includes(v), 'sound.note': (v) => !['blink', 'drop', 'none'].includes(v), 'camera.mode': (v) => v === 'keep' };
export function prefs(u) {
  const p = json(u.prefs, {}), out = { ...PREFS, ...p };
  for (const k of ['privacy', 'notify', 'sound', 'camera', 'story', 'ads']) out[k] = { ...PREFS[k], ...(p[k] || {}) };
  return out;
}
// applies only known keys with allowed values; returns all of it as it is now, what of it they have chosen themselves (only that is written down, so that whoever left something
// alone keeps going by what the app starts with), and which refused keys need PLUS
export function mergePrefs(u, patch) {
  const cur = prefs(u), own = json(u.prefs, {}), plus = isPlus(u), needPlus = [];
  const apply = (dst, own, src, base, pre) => {
    for (const k of Object.keys(src || {})) {
      if (!(k in base)) continue;
      const key = pre + k, v = src[k], d = base[k];
      if (d && typeof d === 'object' && !Array.isArray(d)) { if (v && typeof v === 'object') apply(dst[k], own[k] = { ...own[k] }, v, d, key + '.'); continue; }
      if (CHOICES[key]) { if (!CHOICES[key].includes(v)) continue; if (!plus && PLUS_ONLY[key]?.(v)) { needPlus.push(key); continue; } dst[k] = own[k] = v; }
      else if (typeof d === 'boolean') dst[k] = own[k] = !!v;
      else if (Array.isArray(d)) dst[k] = own[k] = [...new Set((Array.isArray(v) ? v : []).map(Number).filter(Number.isInteger))].slice(0, 500);
    }
  };
  apply(cur, own, patch, PREFS, '');
  return { prefs: cur, own, needPlus };
}

export const isPlus = (u) => (u.plus_until || 0) > now();
export const user = (id) => one('SELECT * FROM users WHERE id=?', id);
export const alive = (id) => { const u = user(id); return u && u.state !== 'deleted' ? u : null; };
export function card(u) {
  if (!u || u.state === 'deleted') return { id: u?.id || 0, username: '', name: say('حساب محذوف'), avatar: null, gone: true };
  return { id: u.id, username: u.username, name: u.account === 'host' ? say(u.name) : u.name, avatar: u.avatar, look: u.avatar ? undefined : json(u.character, undefined), plus: isPlus(u) || undefined, verified: !!u.verified || undefined, demo: !!u.demo || undefined, shop: u.account === 'merchant' || undefined, host: u.account === 'host' || undefined };
}
export const cardOf = (id) => card(user(id));

export const pair = (x, y) => (x < y ? [x, y] : [y, x]);
export const friendRow = (x, y) => one('SELECT * FROM friends WHERE a=? AND b=?', ...pair(x, y));
export const areFriends = (x, y) => friendRow(x, y)?.state === 'accepted';
export const blockedIds = (me) => all('SELECT CASE WHEN user=?1 THEN target ELSE user END id FROM blocks WHERE user=?1 OR target=?1', me).map((r) => r.id);
export const blocked = (x, y) => !!one('SELECT 1 FROM blocks WHERE (user=? AND target=?) OR (user=? AND target=?)', x, y, y, x);
export const follows = (x, y) => !!one('SELECT 1 FROM follows WHERE user=? AND target=?', x, y);
export const friendIds = (me) => all("SELECT CASE WHEN a=?1 THEN b ELSE a END id FROM friends WHERE (a=?1 OR b=?1) AND state='accepted'", me).map((r) => r.id);
// did `owner` mark `who` as one of their best friends?
export function isBest(owner, who) { const f = friendRow(owner, who); return !!f && f.state === 'accepted' && !!(owner < who ? f.best_a : f.best_b); }

export function streak(f) { return f && f.streak > 0 && f.streak_day >= dayOf() - 1 ? f.streak : 0; }
// it ends at midnight in Riyadh unless both still send one: said from six in the evening on
export const lastHours = (f, t = now()) => !!f && f.streak > 1 && f.streak_day === dayOf(t) - 1 && new Date(t + 3 * HOUR).getUTCHours() >= 18;
// one day counts when both sent a snap on it; missing a full day ends the run (it can be restored for a week)
export function snapSent(from, to) {
  const f = friendRow(from, to); if (!f || f.state !== 'accepted') return;
  const d = dayOf(), mine = from < to ? 'a_day' : 'b_day', theirs = from < to ? 'b_day' : 'a_day';
  if (f[mine] !== d) run(`UPDATE friends SET ${mine}=? WHERE a=? AND b=?`, d, f.a, f.b);
  if (f[theirs] === d && f.streak_day !== d) {
    const run_ = f.streak_day === d - 1 ? f.streak + 1 : 1;
    if (f.streak_day < d - 1 && f.streak > 1) run('UPDATE friends SET lost=?, lost_at=? WHERE a=? AND b=?', f.streak, now(), f.a, f.b);
    run('UPDATE friends SET streak=?, streak_day=? WHERE a=? AND b=?', run_, d, f.a, f.b);
  }
}
export function closeStreaks() {
  const d = dayOf();
  run('UPDATE friends SET lost=CASE WHEN streak>1 THEN streak ELSE lost END, lost_at=CASE WHEN streak>1 THEN ? ELSE lost_at END, streak=0 WHERE streak>0 AND streak_day<?', now(), d - 1);
}
// the run that was just lost, whether the hourly job has already noticed or not
export function lostRun(f) {
  if (!f || streak(f)) return 0;
  if (f.streak > 1) return f.streak_day > dayOf() - 9 ? f.streak : 0;
  return f.lost > 1 && f.lost_at > now() - 7 * DAY ? f.lost : 0;
}

export function points(id, n) { run('UPDATE users SET score=score+(CASE WHEN plus_until>? THEN ? ELSE ? END) WHERE id=?', now(), n * 2, n, id); }

export function rel(me, other) {
  if (me === other) return { me: true };
  const f = friendRow(me, other);
  const b = one('SELECT 1 FROM blocks WHERE user=? AND target=?', me, other);
  const state = !f ? 'none' : f.state === 'accepted' ? 'friends' : f.asked_by === me ? 'sent' : 'got';
  return { friend: state, best: state === 'friends' && !!(me < other ? f.best_a : f.best_b), streak: streak(f), restore: lostRun(f), following: follows(me, other), blocked: !!b };
}
/** Whether this person lets friends see the green dot and when they were here last. */
export const shown = (u) => { const p = prefs(u).privacy; return p.activity && p.seen !== 'nobody'; };
export function seenFor(u, viewer) {
  if (u.id === viewer) return { online: true, seen: now() };
  if (!shown(u) || !areFriends(u.id, viewer)) return { online: false, seen: 0 };
  return { online: online(u.id), seen: u.seen_at };
}
// of what somebody follows (f): whoever is not a friend of theirs too
export const apart = "NOT EXISTS (SELECT 1 FROM friends x WHERE x.a=MIN(f.user,f.target) AND x.b=MAX(f.user,f.target) AND x.state='accepted')";
export const counts = (id) => ({
  friends: val("SELECT COUNT(*) FROM friends WHERE (a=?1 OR b=?1) AND state='accepted'", id),
  followers: val('SELECT COUNT(*) FROM follows WHERE target=?', id),
  following: val(`SELECT COUNT(*) FROM follows f WHERE f.user=? AND ${apart}`, id),
  stories: val('SELECT COUNT(*) FROM stories WHERE user=? AND audience<>\'none\'', id),
  views: val('SELECT COALESCE(SUM(views),0) FROM stories WHERE user=?', id),
});
export function owner() { return one("SELECT * FROM users WHERE admin_role='owner' AND state='active' ORDER BY id LIMIT 1"); }
