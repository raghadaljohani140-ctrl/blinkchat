// Explore learns what somebody likes, the way Snapchat says its Spotlight does: from how much of a blink they watch, what they like and share, and
// what they skip at once. It only bends the odds: chance still brings new people and new things to everyone. What was learnt fades within weeks.
import { all, one, run } from '../db.js';
import { DAY, fold, now } from './util.js';

const HALF = 14 * DAY, faded = (r, t) => r.score * 0.5 ** ((t - r.at) / HALF), clamp = (x, a, b) => Math.max(a, Math.min(b, x));
export const tagsIn = (caption) => { const m = new Map(); for (const [, w] of String(caption || '').matchAll(/#([\p{L}\p{N}_]{2,30})/gu)) if (m.size < 5) m.set(fold(w), w); return [...m]; };
export function learn(me, s, points) {
  if (s.user === me || !points) return; const t = now();
  for (const [what, part] of [[`u:${s.user}`, 1], s.place && [`p:${s.place}`, 0.5], [`k:${s.kind}`, 0.15], ...all('SELECT tag FROM story_tags WHERE story=?', s.id).map((r) => [`t:${r.tag}`, 0.7])].filter(Boolean)) {
    const old = one('SELECT score, at FROM tastes WHERE user=? AND what=?', me, what);
    run('INSERT INTO tastes(user,what,score,at) VALUES(?,?,?,?) ON CONFLICT(user,what) DO UPDATE SET score=excluded.score, at=excluded.at', me, what, clamp((old ? faded(old, t) : 0) + points * part, -8, 8), t);
  }
}
// how much of it was watched (1 = to the end, 2 = twice) and for how long
export const watchedPoints = (part, secs) => (part >= 1.8 ? 1.5 : part >= 0.85 ? 1 : part >= 0.5 ? 0.3 : secs < 1.6 && part < 0.3 ? -0.6 : 0);
export function odds(me) { // → how likely a blink is to come early for this person, 1 being the usual
  const t = now(), T = new Map(all('SELECT what, score, at FROM tastes WHERE user=?', me).map((r) => [r.what, faded(r, t)])), tags = new Map(); if (!T.size) return () => 1;
  for (const r of all("SELECT t.story, t.tag FROM story_tags t JOIN tastes w ON w.user=? AND w.what='t:'||t.tag", me)) tags.set(r.story, (tags.get(r.story) || 0) + T.get('t:' + r.tag));
  return (s) => clamp(Math.exp(((T.get(`u:${s.user}`) || 0) + (T.get(`p:${s.place}`) || 0) + (T.get(`k:${s.kind}`) || 0) + clamp(tags.get(s.id) || 0, -4, 4)) / 3), 0.1, 6);
}
// how much of it people stay for, whoever they are: after some of them it tells a good one from a dull one. Until then every blink has the same chance
export const fine = (r) => clamp(((r.stayed + 3) / (r.plays + 5) / 0.6) ** 1.5, 0.3, 2.5);
export const forgetTaste = (me) => run('DELETE FROM tastes WHERE user=?', me);
