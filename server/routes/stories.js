import { all, count, marks, one, run, tx, val } from '../db.js';
import { DAY, HOUR, ageFrom, bad, dayOf, denied, fail, fold, int, like, log, notFound, now, oneOf, text } from '../lib/util.js';
import { DEL, GET, PATCH, POST } from '../lib/http.js';
import { areFriends, blocked, card, follows, friendIds, isBest, isPlus, points, prefs, user } from '../lib/people.js';
import { emit } from '../lib/live.js';
import * as media from '../lib/media.js';
import { note } from '../lib/notify.js';
import { dm, mayMessage, post } from '../lib/chat.js';
import { fxRule } from './chats.js';
import { can, phoneOf } from '../lib/auth.js';
import { S } from '../lib/settings.js';
import { between, gapOf } from '../lib/adserver.js';
import { fine, learn, odds, tagsIn, watchedPoints } from '../lib/taste.js';
import { brief, find as findSound, isOpen, keepVoice, partSound, soundView, useOf, used, wasUnder } from '../lib/sounds.js';
import { namedOn, spotsIn, spotsOut } from '../lib/spots.js';
import * as talk from '../lib/talk.js';
import { LIFE, ROW, among, pool, stale, trend } from '../lib/pool.js';
import { ten, unwatched, watched } from '../lib/ten.js';
import { gone, samePhone, strike, watchedFor } from '../lib/earn.js';
import { enter, parade, prizeOf } from '../lib/prize.js';
import { prizeTime } from './prize.js';
import * as guard from '../lib/guard.js';

export function canSee(me, s) {
  if (!s) return false; if (s.user === me) return true;
  if (s.state !== 'live' || (s.expires_at && s.expires_at < now())) return false;
  const o = user(s.user); if (!o || o.state !== 'active' || blocked(me, s.user)) return false;
  if (s.audience === 'public') return true; if (s.audience === 'none') return false; // «بلينك» did not take it, and it was meant for nobody else
  if (prefs(o).privacy.hide.includes(me)) return false;
  if (s.audience === 'followers') return areFriends(me, s.user) || follows(me, s.user) || (!!s.wide && !!o.open); // «عام»: it goes to them, and whoever opens the page of an open account finds it there. Until 24 December 2026 it was called «المتابعون» and was for these alone, so what went out then stays so (wide = 0)
  if (s.audience === 'best') return isBest(s.user, me);
  return areFriends(me, s.user);
}
// whose rows it stands in: the bubbles, whom I follow, the point on the section (lib/pool.js, ROW)
function inRow(me, s) {
  if (!canSee(me, s) || !among(s, now())) return false; if (s.audience !== 'public' || s.user === me) return true;
  if (prefs(user(s.user)).privacy.hide.includes(me)) return false; return s.also === 'best' ? isBest(s.user, me) : s.also !== 'friends' || areFriends(me, s.user);
}
// supervisors see what is before everybody, in «بلينك» or in the trend; a private one only when someone reported it (the report keeps its own copy)
const before_ = (s) => s.audience === 'public' || (s.audience === 'followers' && !!s.wide);
media.allow('story', (u, ref) => { const s = one('SELECT * FROM stories WHERE id=?', ref); return canSee(u.id, s) || (!!s && before_(s) && can(u, 'content')); });
// a sound: open to all, my own, or under something that I may see
media.allow('sound', (u, ref) => { const s = one('SELECT * FROM sounds WHERE id=?', ref); return !!s && (can(u, 'content') || s.owner === u.id || (s.state === 'live' && (isOpen(s) || all('SELECT * FROM stories WHERE sound=? LIMIT 200', s.id).some((x) => canSee(u.id, x))))); });
media.allow('memory', (u, ref) => !!one('SELECT 1 FROM memories WHERE id=? AND user=?', ref, u.id));

export function storyView(s, me) {
  const mine = s.user === me, p = s.place && one('SELECT id,name,logo,cover,verified,owner FROM places WHERE id=?', s.place);
  return { id: s.id, user: card(user(s.user)), kind: s.kind, media: media.info(s.media), fx: s.fx || undefined, overlay: s.overlay || undefined, caption: s.caption || undefined, sound: brief(s.sound, s.sound_at, s.sound_in), spots: spotsOut(s.spots), audience: mine ? s.audience : undefined, also: (mine && s.also) || undefined,
    place: p ? { id: p.id, name: p.name, logo: p.logo || p.cover, own: p.owner === s.user } : undefined, secs: s.secs, at: s.created_at, exp: s.expires_at || undefined, keep: !s.expires_at || undefined, pin: s.pin || undefined, public: s.audience === 'public' || undefined, save: (!mine && s.audience === 'public' && prefs(user(s.user)).story.save) || undefined, solo: !among(s, now()) || undefined, wide: s.audience === 'followers' || undefined,
    views: s.views, likes: s.likes, comments: s.comments, shares: s.shares, reposts: s.reposts, passed: s.audience === 'public' && !!one('SELECT 1 FROM reposts WHERE story=? AND user=?', s.id, me) || undefined, talk: !!s.comments_on, news: (s.comments > 0 && !!s.comments_on && s.audience === 'public' && talk.fresh(s.id, me)) || undefined, boosted: mine && s.boosted_until > now() ? s.boosted_until : undefined, refused: (mine && s.refused) || undefined, check: (mine && s.state === 'held' && (guard.word('story', s.id) || {})) || undefined, prize: prizeOf(s),
    liked: !!one('SELECT 1 FROM story_likes WHERE story=? AND user=?', s.id, me), seen: mine || !!one('SELECT 1 FROM story_views WHERE story=? AND user=?', s.id, me) };
}
// What «بلينك» takes is the owner's to say (settings, blink): videos from six seconds on, and no pictures. What does not fit is not turned away while it is
// being sent. It goes to whoever else was ticked, or stays with its maker alone, who finds it marked and reads why: photo, short
const unfit = (kind, secs) => { const r = S().blink; return kind !== 'video' ? (r.photos ? '' : 'photo') : (secs || 0) < r.secs - 0.2 ? 'short' : ''; };
const LIVE = "state='live' AND (expires_at IS NULL OR expires_at>?)", MINE = LIVE.replace("='live'", " IN ('live','held')"); // held: it is being looked at, or was kept back (lib/guard.js). Its maker sees it, with a mark
// a public blink for somebody without an account who opened its link: the blink and whose it is, for as long as it is public. Its files are asked for the
// same way, so nothing stays open once it is deleted, over, or meant for fewer people
const openNow = (sql, id) => { const s = S().app.open && one(`SELECT * FROM stories WHERE ${sql}=? AND audience='public' AND ${LIVE} LIMIT 1`, id, now()), u = s && user(s.user); return u?.state === 'active' ? s : null; };
media.allowGuest('story', (ref) => !!openNow('id', ref)); media.allowGuest('sound', (ref) => !!openNow('sound', ref));
export function forGuest(id) {
  const s = openNow('id', id), m = s && media.info(s.media); if (!m) return null;
  return { kind: 'story', user: card(user(s.user)), text: s.caption, prize: prizeOf(s), media: m, fx: s.fx || undefined, overlay: s.overlay || undefined, sound: brief(s.sound, s.sound_at, s.sound_in), spots: spotsOut(s.spots), pic: m.thumb || m.kind === 'image' ? `/media/${m.id}${m.thumb ? '/thumb' : ''}` : undefined };
}
POST('/api/stories', { flag: 'stories', limit: [40, 3600] }, async (c) => {
  const b = c.body, f = media.take(c, b.media, ['image', 'video']), o = media.take(c, b.overlay, ['image'], { optional: true }), sheet = media.take(c, b.sheet, ['image'], { optional: true });
  let audience = oneOf(b.audience, ['friends', 'best', 'followers', 'public'], prefs(c.user).privacy.story);
  if (audience === 'public' && !c.user.open) fail(403, 'closed', (ageFrom(c.user.birth) ?? 18) < 18 ? 'النشر العام لمن أعمارهم 18 عامًا فأكثر' : 'فعّل الملف العام من الإعدادات لتنشر للجميع');
  const refused = audience === 'public' ? unfit(f.kind, f.secs) : ''; if (refused) audience = oneOf(b.also || '', ['followers', 'friends', 'best'], 'none');
  const also = audience === 'public' ? oneOf(b.also || '', ['', 'followers', 'friends', 'best'], '') : ''; // who else gets it, beside the page «بلينك»
  let place = null;
  if (b.place) { const p = one("SELECT * FROM places WHERE id=? AND state='live'", int(b.place, 1, 1e12)); if (!p) notFound('المكان غير موجود'); place = p.id; }
  const snd = useOf(c, b.sound), t = now(), caption = text(b.caption, 200, { name: 'التعليق', open: true });
  const id = tx(() => {
    const id = Number(run('INSERT INTO stories(user,kind,media,fx,overlay,caption,search,audience,place,secs,created_at,expires_at,comments_on,sound,sound_at,sound_in,wide,also,refused,spots) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
      c.me, f.kind, f.id, fxRule(c.user, b.fx), o?.id || null, caption, fold(caption), audience, place, f.kind === 'video' ? Math.max(1, f.secs || 1) : snd ? 10 : 6, t, audience === 'public' ? null : t + LIFE, b.talk === false || prefs(c.user).story.comments === 'off' ? 0 : 1, snd?.id ?? null, snd?.at || 0, f.kind === 'video' ? snd?.inside || 0 : 0, audience === 'followers' || also === 'followers' ? 1 : 0, also, refused, spotsIn(b.spots, snd, c.me)).lastInsertRowid); // wide: it is in the trend. Whoever ticked «بلينك» and «عام» finds it in both
    stale(); used(c, snd, ['public', 'followers'].includes(audience), b.voice); media.link(f.id, 'story', id); if (o) media.link(o.id, 'story', id); for (const [tag, word] of tagsIn(caption)) run('INSERT INTO story_tags(story,tag,word) VALUES(?,?,?)', id, tag, word);
    return id;
  });
  points(c.me, 1); count('story', 1, dayOf()); count(f.kind === 'video' ? 'video' : 'photo', 1, dayOf());
  let voice; if (b.voice === true && !snd && f.kind === 'video' && ['public', 'followers'].includes(audience)) try { voice = (await keepVoice(one('SELECT * FROM stories WHERE id=?', id), { title: text(b.name, 60, { name: 'اسم الصوت', open: true }), open: true })) ? undefined : 'ask'; } catch (x) { voice = 'none'; if (x?.code !== 'silent') log('voice', String(x?.message || x)); } // its maker wants the sound of it saved
  if (['public', 'followers'].includes(audience) && guard.on()) { back_(id); guard.look('story', id, c.me, { held: true, sheet: sheet?.id }); emit([c.me], 'story', { user: c.me }); } else announce(id);
  return { story: storyView(one('SELECT * FROM stories WHERE id=?', id), c.me), voice };
});
// it is out: who gets to know of it. Once for each clip, when people can see it
function announce(id) {
  const s = one('SELECT * FROM stories WHERE id=?', id), me = s.user, audience = s.audience, caption = s.caption, place = s.place, fr = friendIds(me).filter((x) => inRow(x, s));
  if (audience === 'public') { enter(s); prizeTime(); } // it may be the one that a hidden card has been waiting for
  emit([...fr, me], 'story', { user: me });
  for (const x of fr) if (isBest(x, me)) note(x, 'story', { actor: me, title: 'نشر بلينكس جديدة', link: `/s/${id}` });
  for (const x of new Set([...namedOn(s.spots), ...talk.named(caption).map((u) => u.id)])) if (x !== me && canSee(x, s)) note(x, 'comment', { actor: me, title: 'ذكرك في بلينكس', link: `/s/${id}` }); // whoever is named on it or under it, if it is there for them
  if (place) for (const x of all('SELECT user FROM place_follows WHERE place=? AND user<>? LIMIT 5000', place, me)) if (audience === 'public' && one('SELECT owner FROM places WHERE id=?', place)?.owner === me) note(x.user, 'story', { actor: me, title: 'نشر بلينكس من مكان تتابعه', link: `/s/${id}`, silent: true });
}
// how lib/guard.js gets to see a clip, and what it can do with it. A sound that was saved from it goes the same way
const back_ = (id) => { run("UPDATE stories SET state='held' WHERE id=?", id); under(id, 'held', 'live'); stale(); };
const under = (id, state, was) => run('UPDATE sounds SET state=? WHERE from_story=? AND state=?', state, id, was), told = (r, what) => run('UPDATE checks SET what=? WHERE id=?', JSON.stringify({ ...what, told: true }), r.id);
guard.teach('story', {
  holds: true,
  read(r, what) { const s = one('SELECT * FROM stories WHERE id=?', r.ref); return s && { text: s.caption, pics: what.sheet ? [what.sheet] : [s.media, s.overlay].filter(Boolean), hint: s.kind === 'video' ? (what.sheet ? 'A clip: stills of it on one sheet, from left to right and from top to bottom.' : 'A clip: one still of it.') : what.sheet ? 'A photo.' : s.overlay ? 'A photo, and what was written or drawn on it as a second picture.' : 'A photo.' }; },
  hide(r) { const s = one('SELECT * FROM stories WHERE id=?', r.ref); if (!s) return; back_(s.id); emit([s.user], 'story', { user: s.user }); if (r.state === 'stop') note(s.user, 'system', kindly(r, 'لم يُنشر مقطعك', `/s/${s.id}`)); },
  show(r, what, team) { const s = one('SELECT * FROM stories WHERE id=?', r.ref); if (!s) return; if (s.state === 'held') { run("UPDATE stories SET state='live' WHERE id=?", s.id); under(s.id, 'live', 'held'); stale(); } if (!what.told) { announce(s.id); told(r, what); } else emit([s.user], 'story', { user: s.user }); if (team && s.state === 'held') note(s.user, 'system', { title: 'نُشر مقطعك بعد المراجعة', link: `/s/${s.id}` }); },
  drop(r, what, why) { const s = one('SELECT * FROM stories WHERE id=?', r.ref); if (!s) return; unwatched(s); strike(s.user); dropStory(s); emit([s.user], 'story', { user: s.user }); note(s.user, 'system', { title: 'حذفت الإدارة إحدى بلينكساتك', body: why, link: '/settings/account' }); },
});
// told to whoever posted it. Who seems to be in danger is not told off
export const kindly = (r, title, link) => (r.cat === 'self' ? { title: 'نتمنى أن تكون بخير', body: 'إذا كنت تمر بوقت صعب فكلّم شخصًا قريبًا تثق به، أو اتصل بوزارة الصحة 937 في أي وقت.', link } : { title, body: `السبب: ${guard.CATS[r.cat]}. إذا رأيت أن هناك خطأ فاطلب مراجعته.`, link });
const heldBack = () => fail(409, 'held', 'المقطع قيد المراجعة');
POST('/api/checks/:id/ask', { limit: [10, 3600] }, (c) => { if (!guard.plead(int(c.params.id, 1, 1e12), c.me)) notFound('تمت مراجعة طلبك'); return { ok: true }; });
// the sound of a video of mine, saved under my name: others can use it from then on, and it stays when the video is gone
POST('/api/stories/:id/sound', { limit: [40, 3600] }, async (c) => {
  const s = find(c), had = s.sound && brief(s.sound, 0, 1); if (s.user !== c.me) denied(); if (s.state === 'held') heldBack(); if (s.kind !== 'video' || had) bad(had ? 'المقطع عليه صوت محفوظ' : 'هذا المقطع دون صوت');
  const x = await keepVoice(s, { title: text(c.body.title, 60, { name: 'اسم الصوت', open: true }), open: true }); return x ? { story: storyView(one('SELECT * FROM stories WHERE id=?', s.id), c.me), sound: soundView(x, c.me) } : { voice: 'ask' };
});

// ---- the "البلينكسات" page
function groups(rows, me, keyOf, headOf) {
  const m = new Map();
  for (const s of rows) { if (!inRow(me, s)) continue; const k = keyOf(s); if (!m.has(k)) m.set(k, { ...headOf(s), stories: [] }); m.get(k).stories.push(storyView(s, me)); }
  return [...m.values()].map((g) => ({ ...g, seen: g.stories.every((s) => s.seen), at: Math.max(...g.stories.map((s) => s.at)) })).sort((a, b) => a.seen - b.seen || b.at - a.at);
}
// the stories of one of the ten that I may see, in the order they happened. What they sent to «بلينك» brings them views, and is shown there and nowhere else
const ofTen = (id, me, t) => { const mine = id === me, to = ['public', 'followers', ...(mine || areFriends(me, id) ? ['friends'] : []), ...(mine || isBest(id, me) ? ['best'] : [])]; return all(`SELECT * FROM stories WHERE user=? AND audience IN (${marks(to)}) AND ${LIVE} AND ${ROW(t)} ORDER BY created_at DESC LIMIT 12`, id, ...to, t).filter((s) => inRow(me, s)).slice(0, 8).reverse().map((s) => storyView(s, me)); };
GET('/api/stories', { flag: 'stories' }, (c) => {
  const me = c.me, t = now(), fr = friendIds(me), day = t - 30 * DAY;
  const mine = all(`SELECT * FROM stories WHERE user=? AND ${MINE} AND ${ROW(t)} ORDER BY id`, me, t).map((s) => storyView(s, me));
  const friends = fr.length ? groups(all(`SELECT * FROM stories WHERE user IN (${marks(fr)}) AND ${LIVE} AND ${ROW(t)} AND created_at>? ORDER BY id`, ...fr, t, t - 3 * DAY), me, (s) => s.user, (s) => ({ user: card(user(s.user)) })) : [];
  const f = new Set(fr);
  const subs = groups(all(`SELECT * FROM stories WHERE (user IN (SELECT target FROM follows WHERE user=?1) OR place IN (SELECT place FROM place_follows WHERE user=?1)) AND user<>?1 AND (audience='followers' OR (audience='public' AND also='followers' AND created_at>${t - LIFE})) AND state='live' AND (expires_at IS NULL OR expires_at>?2) AND created_at>?3 ORDER BY id`, me, t, t - 3 * DAY), me, (s) => s.user, (s) => ({ user: card(user(s.user)) })).filter((g) => !f.has(g.user.id));
  const mineToo = `(user IN (SELECT target FROM follows WHERE user=?1) OR place IN (SELECT place FROM place_follows WHERE user=?1) OR user IN (SELECT CASE WHEN a=?1 THEN b ELSE a END FROM friends WHERE (a=?1 OR b=?1) AND state='accepted'))`; // whom I follow, the places too, and my friends
  const latest = all(`SELECT * FROM stories WHERE ${mineToo} AND user<>?1 AND ${ROW(t)} AND state='live' AND (expires_at IS NULL OR expires_at>?2) AND created_at>?3 ORDER BY id DESC LIMIT 80`, me, t, day).filter((s) => inRow(me, s)).slice(0, 40).map((s) => ({ ...storyView(s, me), friend: f.has(s.user) || undefined }));
  return { mine, friends, subs, latest, ten: ten(t).map((x) => (blocked(me, x.user) ? { place: x.place } : { place: x.place, days: x.days, n: x.place === 1 ? x.n : undefined, user: card(user(x.user)), stories: ofTen(x.user, me, t) })), ads: between(c.user, 24), gap: gapOf() };
});
GET('/api/stories/trend', { flag: 'stories' }, (c) => { // what went out as «عام», the most watched first, page after page
  const l = trend(now()), kind = oneOf(c.query.kind, ['image', 'video'], ''), no = new Set(all('SELECT story FROM story_views WHERE user=? AND hidden=1', c.me).map((v) => v.story)), list = []; let i = int(c.query.off, 0, 1e6, 0);
  for (; i < l.length && list.length < 24; i++) { if ((kind && l[i].kind !== kind) || no.has(l[i].id)) continue; const s = one('SELECT * FROM stories WHERE id=?', l[i].id); if (s && canSee(c.me, s)) list.push(storyView(s, c.me)); }
  return { list, next: i, more: i < l.length };
});
GET('/api/stories/new', { flag: 'stories' }, (c) => { // when the newest thing my friends posted, that I have not opened, went out: the point on the section
  const fr = friendIds(c.me); return { at: fr.length ? all(`SELECT * FROM stories WHERE user IN (${marks(fr)}) AND ${LIVE} AND ${ROW(now())} AND created_at>? AND NOT EXISTS (SELECT 1 FROM story_views v WHERE v.story=stories.id AND v.user=?) ORDER BY id DESC LIMIT 60`, ...fr, now(), now() - 3 * DAY, c.me).find((s) => inRow(c.me, s))?.created_at || 0 : 0 };
});
GET('/api/stories/liked', { flag: 'stories' }, (c) => { // what I put a heart on, while it lasts
  return { list: all(`SELECT s.* FROM story_likes l JOIN stories s ON s.id=l.story WHERE l.user=? AND s.user<>? AND s.state='live' AND (s.expires_at IS NULL OR s.expires_at>?) ORDER BY l.at DESC LIMIT 200`, c.me, c.me, now()).filter((s) => canSee(c.me, s)).map((s) => storyView(s, c.me)) };
});
GET('/api/stories/of/:user', { flag: 'stories' }, (c) => {
  const id = int(c.params.user, 1, 1e12), rows = all(`SELECT * FROM stories WHERE user=? AND ${id === c.me ? MINE : LIVE} ORDER BY pin>0 DESC, id DESC LIMIT 300`, id, now()).filter((s) => canSee(c.me, s));
  const passed = all(`SELECT s.* FROM reposts r JOIN stories s ON s.id=r.story WHERE r.user=? AND s.audience='public' AND s.state='live' AND (s.expires_at IS NULL OR s.expires_at>?) ORDER BY r.at DESC LIMIT 60`, id, now()).filter((s) => canSee(c.me, s));
  return { live: rows.filter((s) => s.expires_at).reverse().map((s) => storyView(s, c.me)), kept: rows.filter((s) => !s.expires_at).map((s) => storyView(s, c.me)), passed: passed.map((s) => storyView(s, c.me)) };
});

// ---- explore: whoever comes in finds what everybody is watching, what is new, and what chance picks, in turns: one of each, again and again. What the
// person has not watched comes first. What they like, what people stay for to the end, their own city, what others liked and a boosted blink have better
// odds (lib/taste.js). Every visit is another
// mix; it hangs on the moment it began (the seed), so going on through it shows nothing twice. gone: what was on their screen a moment ago, the
// latest first. It comes after everything else, the longest ago first, so another pull always brings something other than what they were looking at.
const dice = (id, seed) => { let h = Math.imul(id ^ (seed % 4294967296), 2654435761) ^ Math.floor(seed / 4294967296); h = Math.imul(h ^ (h >>> 15), 2246822519); h = Math.imul(h ^ (h >>> 13), 3266489917); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
function mix(me, seed, gone, need) { // need: how many of them are asked for; what would come after that is not worked out
  const t = now(), likes = odds(me), city = user(me)?.city, all_ = pool(t), past = new Map(gone.map((id, i) => [id, i])), by = new Map(), mine = new Map(), rows = [], out = [], used = new Set();
  for (const v of all('SELECT story, first_at, last_at, hidden FROM story_views WHERE user=? AND story>=?', me, all_.at(-1)?.id || 0)) mine.set(v.story, v);
  for (const r of all(`SELECT r.story, r.user FROM reposts r WHERE r.at<=?1 AND r.at>?1-86400000*3 AND r.user<>?2 AND (r.user IN (SELECT target FROM follows WHERE user=?2) OR r.user IN (SELECT CASE WHEN a=?2 THEN b ELSE a END FROM friends WHERE state='accepted' AND (a=?2 OR b=?2))) ORDER BY r.at`, seed, me)) by.set(r.story, r.user); // what my people passed on
  for (const r of all_) {
    const v = mine.get(r.id); if (r.at > seed || (r.until && r.until <= t) || v?.hidden) continue;
    const u = dice(r.id, seed), age = (seed - r.at) / HOUR, last = past.has(r.id) ? 2 : (v && v.first_at < seed) || (r.user === me && age > 0.2) ? 1 : 0, good = fine(r), odd = likes(r) * good * (city && r.city === city ? 1.4 : 1) * (r.boost > seed ? 5 : 1) * (by.has(r.id) ? 4 : 1);
    let luck = -Math.log(1 - u) / (odd * (1 + Math.min(1.5, r.warm / (r.views + 12))));
    if (last === 1) luck /= 1 + Math.min(48, v ? (seed - v.last_at) / HOUR : 6); // the longer ago it was watched, the sooner it may come back
    if (last === 2) { const i = past.get(r.id), rest = Math.max(1, Math.floor(gone.length / 3)); luck = i >= rest ? luck - 1e4 : 1 - i / rest; } // what was on the screen just now is the very last, and the few before it are left out for a while; the others come by chance, not in the order they were in
    rows.push({ id: r.id, user: r.user, last, luck, heat: ((r.warm + r.views * 0.2) / (age + 3)) * odd * (0.6 + u * 0.8), born: r.at + (u - 0.5) * 2 * HOUR, isNew: age < 6 && good > 0.5, isHot: r.warm >= 3 || r.views >= 10 });
  }
  const first = Math.floor(dice(me, seed) * 3); // whose turn it is to begin
  for (const last of [0, 1, 2]) {
    const l = rows.filter((r) => r.last === last), ways = [['hot', l.filter((r) => r.isHot && last < 2).sort((a, b) => b.heat - a.heat).slice(0, 40), 0], ['new', l.filter((r) => r.isNew && last < 1).sort((a, b) => b.born - a.born), 0], ['', [...l].sort((a, b) => a.luck - b.luck), 0]]; let left = l.length;
    for (let k = last ? 2 : first; left > 0 && out.length < need; k++) { // the same person does not come twice in a row where somebody else can
      const way = ways[k % 3], [why, list] = way, before = out.at(-1)?.user; while (way[2] < list.length && used.has(list[way[2]].id)) way[2]++; if (way[2] >= list.length) continue;
      let r = null; for (let x = way[2], n = 0; x < list.length && n < 40; x++) { const c = list[x]; if (used.has(c.id)) continue; n++; if (c.user !== before && (last < 2 || c.id !== gone[0])) { r = c; break; } }
      if (!r) { if (why) continue; r = list[way[2]]; } used.add(r.id); left--; out.push({ id: r.id, user: r.user, why: why || (r.isNew && !last ? 'new' : ''), by: by.get(r.id) });
    }
  }
  return out;
}
// Somebody goes through one mix page by page, and mixing looks at everything there is: the next twenty pages of it are kept for a while, as numbers only
const PAGE = 24, mixes = new Map();
function mixed(me, seed, gone, off) {
  const key = `${me}.${seed}.${gone.join()}`; let m = mixes.get(key); if (m && off >= m.from && off < m.from + m.list.length && m.at > now() - 20 * 60e3) return m.list.slice(off - m.from, off - m.from + PAGE);
  m = { at: now(), from: off, list: mix(me, seed, gone, off + PAGE * 20).slice(off) }; mixes.delete(key); if (m.list.length > PAGE) mixes.set(key, m); while (mixes.size > 500) mixes.delete(mixes.keys().next().value); return m.list.slice(0, PAGE);
}
GET('/api/explore', { flag: 'explore' }, (c) => {
  const tab = oneOf(c.query.tab, ['public', 'friends'], 'public'), tag = fold(c.query.tag || ''), off = int(c.query.off, 0, 4000, 0), t = now(), s = String(c.query.q || '').trim(), seed = int(c.query.seed, t - 2 * DAY, t, t), gone = [...new Set(String(c.query.gone || '').split(',').map(Number).filter((x) => Number.isSafeInteger(x) && x > 0))].slice(0, 120);
  let rows, count_ = -1;
  if (tab === 'friends') { const fr = friendIds(c.me), m = marks(fr); rows = fr.length ? all(`SELECT stories.*, (SELECT r.user FROM reposts r WHERE r.story=stories.id AND r.user IN (${m}) ORDER BY r.at DESC LIMIT 1) AS by FROM stories WHERE (user IN (${m}) OR (audience='public' AND user<>? AND id IN (SELECT story FROM reposts WHERE user IN (${m})))) AND ${LIVE} ORDER BY id DESC LIMIT 24 OFFSET ?`, ...fr, ...fr, c.me, ...fr, t, off) : []; } // theirs, and what they passed on
  else if (tag) rows = all(`SELECT s.* FROM story_tags t JOIN stories s ON s.id=t.story WHERE t.tag=? AND s.audience='public' AND s.state='live' AND (s.expires_at IS NULL OR s.expires_at>?) ORDER BY s.id DESC LIMIT 24 OFFSET ?`, tag, t, off);
  else if (c.query.sound) rows = all(`SELECT * FROM stories WHERE sound=? AND audience='public' AND ${LIVE} ORDER BY id DESC LIMIT 24 OFFSET ?`, findSound(c.query.sound, c.me, c.user).id, t, off);
  else if (!s) { // one that was deleted since is left out below
    const got = mixed(c.me, seed, gone, off); rows = got.map((r) => ({ ...one('SELECT * FROM stories WHERE id=?', r.id), why: r.why || undefined, by: r.by })); count_ = got.length;
    const won = off ? null : parade(c.me).find((x) => !gone.includes(x.id) && canSee(c.me, x)); if (won) { rows = rows.filter((r) => r.id !== won.id); rows.splice(Math.min(1, rows.length), 0, won); } // whoever has won comes right after the first one, until this person has watched it with its frame
  }
  else rows = all(`SELECT *, (likes*3 + comments*4 + shares*5 + reposts*5 + views*0.2 + 1 + (boosted_until>?1)*60) / ((?1-created_at)/3600000.0 + 3) AS heat FROM stories
      WHERE audience='public' AND state='live' AND (expires_at IS NULL OR expires_at>?1) AND (?2='' OR search LIKE ?3 ESCAPE '\\' OR user IN (SELECT id FROM users WHERE search LIKE ?3 ESCAPE '\\') OR place IN (SELECT id FROM places WHERE search LIKE ?3 ESCAPE '\\'))
      ORDER BY heat DESC, id DESC LIMIT 24 OFFSET ?4`, t, fold(s), like(s), off);
  const list = rows.filter((x) => x.id && canSee(c.me, x)).map((x) => ({ ...storyView(x, c.me), why: x.why, by: x.by && !blocked(c.me, x.by) ? card(user(x.by)) : undefined, near: x.user === c.me || areFriends(c.me, x.user) || follows(c.me, x.user) || undefined })); // near: nothing to add or follow any more
  const k = count_ < 0 ? rows.length : count_; return { list, more: k === 24, next: off + k, seed, ads: !s && !tag && !c.query.sound ? between(c.user, list.length) : [], gap: gapOf() };
});

// the #words people use now
GET('/api/tags', { flag: 'explore' }, (c) => {
  const t = now(), q = fold(c.query.q || '').replace(/^#/, '');
  return { list: all(`SELECT t.tag, MAX(t.word) word, COUNT(*) n, SUM(s.views) views FROM story_tags t JOIN stories s ON s.id=t.story WHERE s.audience='public' AND s.state='live' AND (s.expires_at IS NULL OR s.expires_at>?1) AND (?2='' OR t.tag LIKE ?3 ESCAPE '\\') GROUP BY t.tag ORDER BY n DESC, views DESC LIMIT 20`, t, q, like(q)) };
});

// ---- one story
const find = (c) => { const s = one('SELECT * FROM stories WHERE id=?', int(c.params.id, 1, 1e12)); if (!s || (!canSee(c.me, s) && !(before_(s) && can(c.user, 'content')))) notFound('انتهت هذه البلينكس أو حُذفت'); return s; };
const wish = (c, had) => (typeof c.body?.on === 'boolean' ? c.body.on : !had); // a button says how it should be now, so nothing turns back when it was touched twice or sent twice
GET('/api/stories/:id', { flag: 'stories' }, (c) => ({ story: storyView(find(c), c.me) }));
POST('/api/stories/:id/view', { limit: [600, 60] }, (c) => {
  const s = find(c); if (s.user === c.me) return { ok: true }; const t = now();
  const had = one('SELECT 1 FROM story_views WHERE story=? AND user=?', s.id, c.me);
  run('INSERT INTO story_views(story,user,first_at,last_at) VALUES(?,?,?,?) ON CONFLICT(story,user) DO UPDATE SET last_at=excluded.last_at, times=times+1', s.id, c.me, t, t);
  if (!had) { run('UPDATE stories SET views=views+1 WHERE id=?', s.id); count('view', 1, dayOf()); if (!samePhone(phoneOf(c), s.user)) watched(s.user); /* not from a second account of their own */ }
  return { ok: true };
});
POST('/api/stories/:id/watched', { limit: [600, 60] }, (c) => { // sent when the person goes on: how much of it they stayed for
  const s = find(c), part = Math.max(0, Math.min(5, Number(c.body.part) || 0)), secs = Math.max(0, Math.min(600, Number(c.body.secs) || 0)); if (s.user === c.me) return { ok: true }; watchedFor(c, s, secs, phoneOf(c)); if (c.body.page) return { ok: true }; // opened by hand somewhere else than in «بلينك»: that says nothing about what should come there
  if (s.audience === 'public' && one('SELECT 1 FROM story_views WHERE story=? AND user=? AND watched IS NULL', s.id, c.me)) run('UPDATE stories SET plays=plays+1, stayed=stayed+? WHERE id=?', Math.min(1.5, part), s.id); // the first time each person sees it
  run('UPDATE story_views SET watched=MAX(COALESCE(watched,0),?) WHERE story=? AND user=?', part, s.id, c.me); learn(c.me, s, watchedPoints(part, secs)); return { ok: true };
});
POST('/api/stories/:id/shot', { limit: [20, 60] }, (c) => { const s = find(c); if (s.user !== c.me && s.audience !== 'public') run('UPDATE story_views SET shot_at=COALESCE(shot_at,?) WHERE story=? AND user=?', now(), s.id, c.me); return { ok: true }; }); // a picture was taken of the screen: its owner sees it in the list of who watched. What is public anybody may keep
POST('/api/stories/:id/repost', { limit: [60, 600] }, (c) => { // passed on to my own people: friends and whoever follows me see it with my name on it. My own too, but that does not count for the trend
  const s = find(c); if (s.audience !== 'public') fail(403, 'closed', 'إعادة النشر للبلينكسات العامة'); const had = !!one('SELECT 1 FROM reposts WHERE story=? AND user=?', s.id, c.me), on = wish(c, had); if (on === had) return { passed: had, reposts: s.reposts };
  if (had) run('DELETE FROM reposts WHERE story=? AND user=?', s.id, c.me); else { run('INSERT INTO reposts(story,user,at) VALUES(?,?,?)', s.id, c.me, now()); if (s.user !== c.me) note(s.user, 'like', { actor: c.me, title: 'أعاد نشر بلينكس لك', link: `/s/${s.id}` }); }
  run('UPDATE stories SET reposts=(SELECT COUNT(*) FROM reposts WHERE story=?1) WHERE id=?1', s.id); learn(c.me, s, had ? -2.5 : 2.5);
  return { passed: !had, reposts: val('SELECT reposts FROM stories WHERE id=?', s.id) };
});
POST('/api/stories/:id/less', { limit: [120, 600] }, (c) => { // «not for me»: it does not come again, and the likes of it come less
  const s = find(c), t = now(); if (s.user === c.me) bad('هذه بلينكستك'); run('INSERT INTO story_views(story,user,first_at,last_at,hidden) VALUES(?,?,?,?,1) ON CONFLICT(story,user) DO UPDATE SET hidden=1', s.id, c.me, t, t); learn(c.me, s, -5); return { ok: true };
});
POST('/api/stories/:id/like', { limit: [120, 60] }, (c) => {
  const s = find(c), had = !!one('SELECT 1 FROM story_likes WHERE story=? AND user=?', s.id, c.me), on = wish(c, had); if (on === had) return { liked: had, likes: s.likes };
  if (had) run('DELETE FROM story_likes WHERE story=? AND user=?', s.id, c.me); else { run('INSERT INTO story_likes(story,user,at) VALUES(?,?,?)', s.id, c.me, now()); note(s.user, 'like', { actor: c.me, title: 'أعجبه بلينكس لك', link: `/s/${s.id}` }); }
  run('UPDATE stories SET likes=(SELECT COUNT(*) FROM story_likes WHERE story=?1) WHERE id=?1', s.id); learn(c.me, s, had ? -2 : 2);
  return { liked: !had, likes: val('SELECT likes FROM stories WHERE id=?', s.id) };
});
GET('/api/stories/:id/viewers', (c) => {
  const s = find(c); if (s.user !== c.me) denied(); const plus = isPlus(c.user);
  const rows = all('SELECT v.*, (SELECT 1 FROM story_likes l WHERE l.story=v.story AND l.user=v.user) liked FROM story_views v WHERE story=? ORDER BY last_at DESC LIMIT 500', s.id);
  // the time of each view and how often it was watched again are PLUS features
  return { plus, list: rows.map((v) => ({ ...card(user(v.user)), liked: !!v.liked, shot: !!v.shot_at || undefined, at: plus ? v.first_at : undefined, times: plus && v.times > 1 ? v.times : undefined })) };
});
POST('/api/stories/:id/reply', { flag: 'chat', limit: [60, 600] }, (c) => {
  const s = find(c); if (s.user === c.me) bad('هذه بلينكستك'); mayMessage(c.me, s.user);
  const conv = dm(c.me, s.user); post(conv, c.me, { kind: 'story', body: text(c.body.body, 500, { min: 1, name: 'الرد', lines: true }), meta: { id: s.id, by: card(user(s.user)), caption: s.caption, video: s.kind === 'video', reply: true } });
  return { conv };
});
const mayTalk = (c, s) => { if (!s.comments_on) fail(403, 'closed', 'التعليقات مقفلة'); const o = user(s.user), rule = prefs(o).story.comments; if (s.user !== c.me && (rule === 'off' || (rule === 'friends' && !areFriends(c.me, s.user)))) fail(403, 'closed', rule === 'off' ? 'التعليقات مقفلة' : 'التعليق للأصدقاء فقط'); };
GET('/api/stories/:id/comments', (c) => {
  const s = find(c), off = int(c.query.off, 0, 1e5, 0), list = talk.talk(s, c.me, off, 41); if (!off) talk.looked(s.id, c.me);
  return { list: list.slice(0, 40), more: list.length > 40, next: off + 40, open: !!s.comments_on, owner: s.user === c.me, count: s.comments };
});
const said = (c) => { const x = one('SELECT * FROM story_comments WHERE id=?', int(c.params.id, 1, 1e12)), s = x && one('SELECT * FROM stories WHERE id=?', x.story); if (!x || !canSee(c.me, s) || blocked(c.me, x.user) || (x.held && x.user !== c.me)) notFound('حُذف التعليق'); return [x, s]; };
GET('/api/comments/:id/replies', (c) => { const [x, s] = said(c); return { list: talk.answers(x, c.me, s.user) }; });
POST('/api/stories/:id/comments', { flag: 'comments', limit: [20, 60] }, (c) => {
  const s = find(c); mayTalk(c, s); if (s.audience !== 'public' && s.audience !== 'followers') fail(403, 'closed', 'التعليقات على البلينكسات العامة. رد على صاحبها برسالة.');
  const body = text(c.body.body, 300, { min: 1, name: 'التعليق', open: true }), to = c.body.to ? one('SELECT * FROM story_comments WHERE id=? AND story=?', int(c.body.to, 1, 1e12), s.id) : null; if (c.body.to && (!to || blocked(c.me, to.user))) notFound('حُذف التعليق');
  const watched_ = guard.on(), id = Number(run('INSERT INTO story_comments(story,user,body,priority,parent,held,created_at) VALUES(?,?,?,?,?,?,?)', s.id, c.me, body, isPlus(c.user) && !to ? 1 : 0, to ? to.parent || to.id : null, watched_ ? 1 : 0, now()).lastInsertRowid);
  talk.recount(s.id); count('comment', 1, dayOf()); learn(c.me, s, 2); if (watched_) guard.look('comment', id, c.me, { held: true, what: { to: to?.user } }); else heard(id, to?.user);
  return { comment: talk.view(one('SELECT * FROM story_comments WHERE id=?', id), c.me, s.user), comments: val('SELECT comments FROM stories WHERE id=?', s.id) };
});
// whom a comment concerns gets to know of it: one line for each person, the closest reason first
function heard(id, to) {
  const x = one('SELECT * FROM story_comments WHERE id=?', id), s = x && one('SELECT * FROM stories WHERE id=?', x.story); if (!s) return; const link = `/s/${s.id}/talk`, words = x.body.length > 60 ? x.body.slice(0, 59) + '…' : x.body, done = new Set([x.user]);
  const say = (who, title) => { if (done.has(who)) return; done.add(who); note(who, 'comment', { actor: x.user, title, link }); }; if (to) say(to, `رد عليك: ${words}`); for (const u of talk.named(x.body)) if (canSee(u.id, s)) say(u.id, `ذكرك في تعليق: ${words}`); say(s.user, `علّق: ${words}`);
}
guard.teach('comment', {
  read(r) { const x = one('SELECT * FROM story_comments WHERE id=?', r.ref); return x && { text: x.body, hint: 'comment' }; },
  hide(r) { const x = one('SELECT * FROM story_comments WHERE id=?', r.ref); if (!x) return; run('UPDATE story_comments SET held=1 WHERE id=?', x.id); talk.recount(x.story); note(x.user, 'system', kindly(r, `لم يُنشر تعليقك: ${x.body.slice(0, 40)}`, `/s/${x.story}/talk`)); },
  show(r, what) { const x = one('SELECT * FROM story_comments WHERE id=?', r.ref); if (!x) return; run('UPDATE story_comments SET held=0 WHERE id=?', x.id); talk.recount(x.story); if (!what.told) { told(r, what); heard(x.id, what.to); } },
  drop(r) { talk.dropComment(r.ref); },
});
POST('/api/comments/:id/like', { limit: [120, 60] }, (c) => {
  const [x, s] = said(c), had = !!one('SELECT 1 FROM comment_likes WHERE comment=? AND user=?', x.id, c.me), on = wish(c, had); if (on === had) return { liked: had, likes: x.likes };
  if (had) run('DELETE FROM comment_likes WHERE comment=? AND user=?', x.id, c.me); else { run('INSERT INTO comment_likes(comment,user,at) VALUES(?,?,?)', x.id, c.me, now()); note(x.user, 'like', { actor: c.me, title: `أعجبه تعليقك: ${x.body.slice(0, 40)}`, link: `/s/${s.id}/talk` }); }
  run('UPDATE story_comments SET likes=(SELECT COUNT(*) FROM comment_likes WHERE comment=?1) WHERE id=?1', x.id); return { liked: on, likes: val('SELECT likes FROM story_comments WHERE id=?', x.id) };
});
DEL('/api/comments/:id', (c) => {
  const x = one('SELECT x.*, s.user owner FROM story_comments x JOIN stories s ON s.id=x.story WHERE x.id=?', int(c.params.id, 1, 1e12)); if (!x) notFound();
  if (x.user !== c.me && x.owner !== c.me && !can(c.user, 'content')) denied();
  talk.dropComment(x.id); return { ok: true, comments: val('SELECT comments FROM stories WHERE id=?', x.story) };
});
PATCH('/api/stories/:id', (c) => {
  const s = find(c); if (s.user !== c.me) denied(); stale(); if (s.state === 'held' && ['audience', 'keep', 'pin'].some((k) => k in c.body)) heldBack();
  if ('talk' in c.body) run('UPDATE stories SET comments_on=? WHERE id=?', c.body.talk ? 1 : 0, s.id);
  if ('audience' in c.body) { const a = oneOf(c.body.audience, ['friends', 'best', 'followers', 'public']); if (a === 'public' && !c.user.open) fail(403, 'closed', 'فعّل الملف العام أولًا'); if (a === 'public' && unfit(s.kind, one('SELECT secs FROM media WHERE id=?', s.media)?.secs)) fail(400, 'unfit', `«بلينك» للمقاطع التي مدتها ${S().blink.secs} ثوانٍ فأكثر`); const also = a === 'public' ? oneOf(c.body.also || '', ['', 'followers', 'friends', 'best'], '') : ''; run('UPDATE stories SET audience=?, wide=?, also=?, expires_at=? WHERE id=?', a, a === 'followers' || also === 'followers' ? 1 : 0, also, a === 'public' ? null : s.expires_at ?? Math.max(now() + HOUR, s.created_at + LIFE), s.id); if (a !== 'public') run('UPDATE stories SET pin=0 WHERE id=?', s.id); const was = ['public', 'followers'].includes(s.audience), will = ['public', 'followers'].includes(a); if (will && !was && guard.on()) { back_(s.id); guard.look('story', s.id, c.me, { held: true, what: { told: true } }); } else if (!will) guard.forget('story', s.id); }
  if ('keep' in c.body) { if (c.body.keep && s.audience !== 'public') bad('الإبقاء الدائم للبلينكسات العامة'); run('UPDATE stories SET expires_at=? WHERE id=?', c.body.keep ? null : Math.max(now() + HOUR, s.created_at + LIFE), s.id); }
  if ('pin' in c.body) { // three at most stand first on one's page, the one pinned last before the others
    if (c.body.pin && one('SELECT audience FROM stories WHERE id=?', s.id).audience !== 'public') bad('التثبيت لمقاطع «بلينك»'); if (c.body.pin && !s.pin && val("SELECT COUNT(*) FROM stories WHERE user=? AND pin>0 AND audience='public' AND state='live'", c.me) >= 3) fail(400, 'full', 'يمكنك تثبيت 3 مقاطع. ألغِ تثبيت واحد أولًا.');
    if (c.body.pin) run('UPDATE stories SET pin=?, expires_at=NULL WHERE id=?', now(), s.id); else run('UPDATE stories SET pin=0 WHERE id=?', s.id);
  }
  return { story: storyView(one('SELECT * FROM stories WHERE id=?', s.id), c.me) };
});
POST('/api/stories/:id/boost', (c) => {
  const s = find(c); if (s.user !== c.me) denied(); if (!isPlus(c.user)) fail(402, 'plus', 'تعزيز البلينكس ضمن BLINKCHAT PLUS'); if (s.state === 'held') heldBack(); if (s.audience !== 'public') bad('التعزيز للبلينكسات العامة');
  const last = val("SELECT MAX(created_at) FROM audit WHERE admin=? AND action='me.boost'", c.me); if (last && last > now() - 7 * DAY) bad('عززت بلينكس هذا الأسبوع. يمكنك ذلك مرة كل 7 أيام.');
  stale(); run('UPDATE stories SET boosted_until=? WHERE id=?', now() + DAY, s.id); run("INSERT INTO audit(admin,action,target,created_at) VALUES(?,'me.boost',?,?)", c.me, String(s.id), now());
  return { story: storyView(one('SELECT * FROM stories WHERE id=?', s.id), c.me) };
});
export function dropStory(s, keepCopy = false) {
  if (keepCopy) toMemories(s);
  stale(); guard.forget('story', s.id); media.unlink('story', s.id); run('DELETE FROM stories WHERE id=?', s.id); partSound(s.id);
}
DEL('/api/stories/:id', (c) => { const s = find(c); if (s.user !== c.me) denied(); gone(s); dropStory(s); emit([c.me, ...friendIds(c.me)], 'story', { user: c.me }); return { ok: true }; });

// ---- memories: my own photos, kept until I delete them, up to the space of my plan
export const quota = (u) => (isPlus(u) ? S().plus.plusMb : S().plus.freeMb) * 1048576;
function keepIn(uid, x) { const id = Number(run('INSERT INTO memories(user,kind,media,fx,overlay,caption,created_at,sound,sound_at,sound_in,spots) VALUES(?,?,?,?,?,?,?,?,?,?,?)', uid, x.kind, x.media, x.fx || '', x.overlay || null, x.caption || '', x.at || now(), x.sound || null, x.sound_at || 0, x.sound_in || 0, x.spots || '').lastInsertRowid); media.link(x.media, 'memory', id); if (x.overlay) media.link(x.overlay, 'memory', id); return id; }
function toMemories(s) {
  const u = user(s.user); if (!u || u.demo || !prefs(u).story.autosave || one('SELECT 1 FROM memories WHERE user=? AND media=?', s.user, s.media)) return;
  const size = one('SELECT size FROM media WHERE id=?', s.media)?.size; if (!size || media.usage(s.user) + size > quota(u)) return;
  keepIn(s.user, { ...s, at: s.created_at });
}
const memView = (m) => ({ id: m.id, kind: m.kind, media: media.info(m.media), fx: m.fx || undefined, overlay: m.overlay || undefined, caption: m.caption || undefined, sound: brief(m.sound, m.sound_at, m.sound_in), spots: spotsOut(m.spots), at: m.created_at });
GET('/api/memories', (c) => { const rows = all('SELECT * FROM memories WHERE user=? AND id<? ORDER BY created_at DESC, id DESC LIMIT 60', c.me, int(c.query.before, 1, 1e15, 1e15)); return { list: rows.map(memView), more: rows.length === 60, used: media.usage(c.me), quota: quota(c.user) }; });
POST('/api/memories', { limit: [60, 600] }, (c) => {
  const f = media.take(c, c.body.media, ['image', 'video']), o = media.take(c, c.body.overlay, ['image'], { optional: true });
  if (media.usage(c.me) + f.size > quota(c.user)) fail(402, isPlus(c.user) ? 'full' : 'plus', isPlus(c.user) ? 'مساحة الذكريات ممتلئة، احذف القديم' : 'مساحة الذكريات ممتلئة. احذف القديم أو وسّعها مع PLUS.');
  const snd = useOf(c, c.body.sound), had = one('SELECT * FROM memories WHERE user=? AND media=?', c.me, f.id); if (had) return { memory: memView(had) };
  return { memory: memView(one('SELECT * FROM memories WHERE id=?', keepIn(c.me, { kind: f.kind, media: f.id, fx: fxRule(c.user, c.body.fx), overlay: o?.id, caption: text(c.body.caption, 200), sound: snd?.id, sound_at: snd?.at, sound_in: f.kind === 'video' ? snd?.inside : 0, spots: spotsIn(c.body.spots, snd, c.me) }))) };
});
DEL('/api/memories/:id', (c) => { const m = one('SELECT * FROM memories WHERE id=? AND user=?', int(c.params.id, 1, 1e12), c.me); if (!m) notFound(); media.unlink('memory', m.id); run('DELETE FROM memories WHERE id=?', m.id); return { ok: true }; });
// a memory can be sent or published again without uploading it twice
export function expireStories() { const rows = all("SELECT * FROM stories WHERE expires_at IS NOT NULL AND expires_at<? LIMIT 1000", now()); for (const s of rows) { if (s.state === 'live') wasUnder(s); dropStory(s, s.state === 'live'); } return rows.length; }

GET('/api/stats', (c) => {
  const d = dayOf(), t = now() - 30 * DAY;
  return { views: val('SELECT COALESCE(SUM(views),0) FROM stories WHERE user=?', c.me), likes: val('SELECT COALESCE(SUM(likes),0) FROM stories WHERE user=?', c.me), comments: val('SELECT COALESCE(SUM(comments),0) FROM stories WHERE user=?', c.me), stories: val('SELECT COUNT(*) FROM stories WHERE user=?', c.me),
    profile: c.user.views, score: c.user.score, snaps: val("SELECT COUNT(*) FROM messages WHERE sender=? AND kind='snap'", c.me), visits: val('SELECT COUNT(*) FROM checkins WHERE user=?', c.me), reviews: val('SELECT COUNT(*) FROM reviews WHERE user=?', c.me),
    streaks: val("SELECT COUNT(*) FROM friends WHERE (a=?1 OR b=?1) AND streak>0 AND streak_day>=?2", c.me, d - 1), best: val("SELECT COALESCE(MAX(streak),0) FROM friends WHERE (a=?1 OR b=?1)", c.me),
    days: Array.from({ length: 14 }, (_, i) => { const x = d - 13 + i, a = x * DAY - 3 * HOUR; return { day: x, n: a + DAY < t ? 0 : val('SELECT COUNT(*) FROM story_views v JOIN stories s ON s.id=v.story WHERE s.user=? AND v.first_at>=? AND v.first_at<?', c.me, a, a + DAY) }; }) };
});
