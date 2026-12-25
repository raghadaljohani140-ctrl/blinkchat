// Sample content, clearly marked «تجريبي» in the app: people, chats, blinks, places and ads, so the owner can see every screen alive.
// It connects only to the account that loads it, nobody can sign in to the sample accounts, and one button removes all of it.
import path from 'node:path';
import { ROOT } from './config.js';
import { all, one, run, tx, val } from './db.js';
import { DAY, HOUR, MIN, dayOf, fold, now } from './lib/util.js';
import { S } from './lib/settings.js';
import * as media from './lib/media.js';
import { createUser, recount } from './routes/auth.js';
import { dm } from './lib/chat.js';
import { emitAll } from './lib/live.js';
import { pair } from './lib/people.js';
import { stale } from './lib/pool.js';

const DIR = path.join(ROOT, 'server/demo');
const WIDE = new Set(['resort', 'glasses', 'bags', 'gym', 'burger']);
export const demoState = () => ({ on: !!val('SELECT 1 FROM users WHERE demo=1 LIMIT 1'), users: val('SELECT COUNT(*) FROM users WHERE demo=1'), places: val('SELECT COUNT(*) FROM places WHERE demo=1') });

const PEOPLE = [ // username, name, avatar picture, streak, points
  ['saud', 'سعود', 'camel', 42, 8120], ['nawaf', 'نواف', 'city', 118, 20440], ['rakan', 'راكان', 'camp', 270, 51408], ['abdullah', 'عبدالله', 'canyon', 67, 12260], ['faisal', 'فيصل', 'dunes', 28, 5210], ['khalid', 'خالد', 'palms', 35, 7400],
  ['majed', 'ماجد', 'moon', 101, 18800], ['yasser', 'ياسر', 'falcon', 74, 9100], ['salman', 'سلمان', 'sea', 53, 8800], ['ibrahim', 'إبراهيم', 'arch', 96, 15010], ['turki', 'تركي', 'dunes', 88, 13900], ['omar', 'عمر', 'moon', 59, 9900], ['noura', 'نوره', 'palms', 12, 4100], ['sara', 'ساره', 'canyon', 7, 2900]];
const PAGES = [['riyadhnow', 'الرياض الآن', 'city'], ['trips', 'سفر ورحلات', 'dunes'], ['tech', 'تقنية', 'phone'], ['cars', 'سيارات', 'car'], ['coffee', 'قهوة مختصة', 'coffee'], ['nature', 'طبيعة', 'sea']];
const SHOPS = [ // username, place, category, picture, dLat, dLng, about
  ['cafe', 'مقهى بلينك', 'cafe', 'coffee', 0.006, 0.004, 'قهوة مختصة وأجواء مميزة'], ['resort', 'منتجع بلينك', 'hotel', 'resort', -0.012, 0.014, 'إقامة فاخرة في أجواء طبيعية مع خدمات متكاملة للعائلة'], ['optics', 'نظارات بلينك', 'shop', 'glasses', 0.010, -0.011, 'تشكيلة جديدة كل موسم'], ['store', 'متجر بلينك', 'shop', 'bags', -0.006, -0.008, 'عروض حصرية على التشكيلة الجديدة'], ['gym', 'نادي بلينك', 'gym', 'gym', 0.015, 0.012, 'اشتراك شهري ومدربين معتمدين'], ['burger', 'برجر بلينك', 'fastfood', 'burger', -0.004, 0.009, 'برجر طازج على الفحم']];

export async function loadDemo(viewer) {
  setTimeout(stale, 50); // Explore reads again, once all of this is there
  if (demoState().on) clearDemo();
  const t = now(), d = dayOf(), files = {}, c0 = S().map;
  const pic = (n, owner) => { const k = n + '|' + owner; return (files[k] ||= media.importFile(path.join(DIR, n + '.jpg'), { owner, w: WIDE.has(n) ? 1440 : 1080, h: WIDE.has(n) ? 1080 : 1920, thumb: path.join(DIR, n + '.t.jpg') })); };
  tx(() => {
    const id = {};
    const add = (u, name, img, extra = {}) => { const x = createUser({ username: 'demo.' + u, name, demo: true, at: t - 40 * DAY, birth: '1998-05-10', gender: extra.f ? 'f' : 'm', city: 'المدينة المنورة', prefs: { privacy: { location: 'friends', contact: 'friends' } }, account: extra.shop ? 'merchant' : 'personal' }); const a = pic(img, x), cv = pic('cover' in extra ? extra.cover : 'arch', x); media.link(a, 'avatar', x); media.link(cv, 'cover', x); run('UPDATE users SET avatar=?, cover=?, score=?, verified=?, plus_until=? WHERE id=?', a, cv, extra.score || 0, extra.page || extra.shop ? 1 : 0, extra.plus ? t + 3650 * DAY : 0, x); id[u] = x; return x; };
    PEOPLE.forEach(([u, n, img, , sc], i) => add(u, n, img, { score: sc, f: u === 'noura' || u === 'sara', plus: ['abdullah', 'majed', 'ibrahim', 'khalid'].includes(u), cover: ['palms', 'city', 'canyon'][i % 3] }));
    PAGES.forEach(([u, n, img]) => add(u, n, img, { page: true, score: 90000, cover: img })); SHOPS.forEach(([u, n, , img]) => add(u, n, img, { shop: true, cover: img }));

    const story = (u, img, o = {}) => { const m = pic(img, id[u]), at = t - (o.min || 30) * MIN; const s = Number(run('INSERT INTO stories(user,kind,media,caption,search,audience,place,secs,created_at,expires_at,views,likes,comments,shares,wide,also) VALUES(?,?,?,?,?,?,?,6,?,?,?,?,?,?,?,?)', id[u], 'image', m, o.cap || '', fold(o.cap || ''), o.pub ? 'public' : 'friends', o.place || null, at, t + 3650 * DAY, o.v || 0, o.l || 0, 0, o.s || 0, o.pub ? 1 : 0, o.pub ? 'followers' : '').lastInsertRowid); media.link(m, 'story', s); return s; }; // pub: «بلينك» and «عام» are ticked
    const say = (s, u, body, min) => { run('INSERT INTO story_comments(story,user,body,created_at) VALUES(?,?,?,?)', s, id[u], body, t - min * MIN); run('UPDATE stories SET comments=comments+1 WHERE id=?', s); };

    // places around the middle of the map, each owned by a sample merchant
    const place = {};
    for (const [u, n, cat, img, a, b, about] of SHOPS) {
      const p = Number(run("INSERT INTO places(name,search,category,about,lat,lng,city,address,phone,hours,owner,added_by,source,state,verified,featured_until,demo,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,'merchant','live',1,?,1,?)", n, fold(n), cat, about, c0.lat + a, c0.lng + b, 'المدينة المنورة', 'عنوان تجريبي', '', 'يوميًا 7 ص – 12 م', id[u], id[u], ['cafe', 'resort'].includes(u) ? t + 3650 * DAY : 0, t - 30 * DAY).lastInsertRowid); place[u] = p;
      const cv = pic(img, id[u]); media.link(cv, 'place', p); run('UPDATE places SET cover=?, logo=? WHERE id=?', cv, cv, p); run('INSERT INTO place_photos(place,media,user,created_at) VALUES(?,?,?,?)', p, cv, id[u], t - 20 * DAY);
      run("INSERT INTO merchants(user,business,category,place,state,verified,doc_state,created_at,approved_at) VALUES(?,?,?,?,'live',1,'approved',?,?)", id[u], n, cat, p, t - 30 * DAY, t - 29 * DAY);
    }
    for (const x of ['iced', 'city', 'palms']) { const m = pic(x, id.cafe); media.link(m, 'place', place.cafe); run('INSERT INTO place_photos(place,media,user,created_at) VALUES(?,?,?,?)', place.cafe, m, id.cafe, t - DAY); }
    const rate = (u, p, n, body, h) => run('INSERT INTO reviews(place,user,stars,body,created_at) VALUES(?,?,?,?,?)', place[p], id[u], n, body, t - h * HOUR);
    rate('saud', 'cafe', 5, 'تقييم تجريبي: قهوة ممتازة وخدمة سريعة والجو رائع', 0.1); rate('noura', 'cafe', 5, 'تقييم تجريبي: المكان هادي ومناسب للشغل', 5); rate('omar', 'cafe', 4, 'تقييم تجريبي: حلو بس يزدحم بالليل', 26); rate('khalid', 'resort', 5, 'تقييم تجريبي: المسبح نظيف والإطلالة جميلة', 9); rate('sara', 'resort', 4, 'تقييم تجريبي: تجربة حلوة للعائلة', 50); rate('turki', 'optics', 5, 'تقييم تجريبي: تشكيلة واسعة', 30); rate('majed', 'store', 4, 'تقييم تجريبي: التوصيل سريع', 20); rate('yasser', 'gym', 5, 'تقييم تجريبي: أجهزة جديدة', 70); rate('faisal', 'burger', 4, 'تقييم تجريبي: الطعم ممتاز', 8);
    Object.values(place).forEach(recount);
    // days: 96 is Friday and Saturday, 15 is Sunday to Wednesday (lib/when.js)
    for (const [p, title, pct, code, pin = '', days = 127, from = null, to = null] of [['cafe', 'خصم على جميع المشروبات', 20, 'BLINK20'], ['store', 'تخفيضات نهاية الموسم', 50, ''], ['burger', 'عرض خاص على الوجبات', 25, 'BURGER25'], ['cafe', 'كل المشروبات بـ10 ريال', 0, '', 'بـ10', 96, 960, 0], ['burger', 'برجر ومعه برجر هدية', 0, '', '1+1', 15], ['resort', 'ليلة وسط الأسبوع بنص السعر', 50, '', 'نص', 15], ['gym', 'أسبوع تجربة مجاني', 0, '', 'مجانًا']]) run('INSERT INTO offers(place,title,details,percent,code,starts,ends,created_at,pin,days,from_min,to_min) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)', place[p], title, 'عرض تجريبي', pct, code, d - 1, d + 3650, t, pin, days, from, to);
    for (const [u, p] of [['saud', 'cafe'], ['noura', 'cafe'], ['khalid', 'resort']]) run('INSERT INTO checkins(place,user,shared,created_at) VALUES(?,?,1,?)', place[p], id[u], t - 3 * HOUR);

    // blinks
    story('khalid', 'arch', { min: 9 }); story('khalid', 'camp', { min: 7 }); story('noura', 'palms', { min: 12 }); story('abdullah', 'city', { min: 20 }); story('sara', 'canyon', { min: 51 }); story('saud', 'dunes', { min: 65 }); story('nawaf', 'moon', { min: 100 }); story('ibrahim', 'falcon', { min: 130 });
    const a = story('riyadhnow', 'city', { min: 60, pub: 1, cap: 'الرياض ليلًا', v: 6400, l: 640, s: 34 }); story('trips', 'dunes', { min: 95, pub: 1, cap: 'طلعة برّ', v: 4700, l: 470, s: 12 }); const cf = story('coffee', 'coffee', { min: 150, pub: 1, cap: 'لاتيه الصباح', v: 1100, l: 110, s: 4, place: place.cafe }); story('nature', 'sea', { min: 200, pub: 1, cap: 'قوس بحري', v: 4100, l: 410, s: 9 }); story('nature', 'falcon', { min: 240, pub: 1, cap: 'صقر وقت الغروب', v: 5900, l: 590, s: 21 }); story('tech', 'phone', { min: 300, pub: 1, cap: 'تصميم الجيل الجديد', v: 900, l: 88, s: 3 }); story('cars', 'car', { min: 330, pub: 1, cap: 'غروب على الطريق', v: 2300, l: 210, s: 8 }); story('trips', 'camp', { min: 400, pub: 1, cap: 'شبّة نار ونجوم', v: 3800, l: 402, s: 15 });
    story('cafe', 'iced', { min: 180, pub: 1, cap: 'القهوة الباردة وصلت', v: 1800, l: 180, s: 7, place: place.cafe }); story('cafe', 'coffee', { min: 260, pub: 1, v: 820, l: 90, place: place.cafe }); story('resort', 'palms', { min: 220, pub: 1, cap: 'غروب المنتجع', v: 760, l: 81, place: place.resort });
    say(a, 'saud', 'منظر خرافي', 40); say(a, 'noura', 'أحلى مدينة بالليل', 22); say(cf, 'omar', 'وين المكان؟', 60);

    // ads
    const ad = (u, type, cat, img, title, body, cta) => { const m = pic(img, id[u]), x = Number(run("INSERT INTO ads(owner,place,type,title,body,kind,media,category,cta,budget_kind,budget,starts,ends,state,created_at,approved_at) VALUES(?,?,?,?,?,'image',?,?,?,'daily',500,?,?,'active',?,?)", id[u], place[u], type, title, body, m, cat, cta, d - 1, d + 3650, t, t).lastInsertRowid); media.link(m, 'ad', x); };
    ad('cafe', 'story', 'food', 'iced', 'مقهى بلينك', 'عرض خاص على جميع المشروبات -20% لمدة 3 أيام فقط', 'اطلب الآن'); ad('optics', 'infeed', 'shopping', 'glasses', 'نظارات فاخرة', 'تشكيلة جديدة اليوم', 'شاهد التشكيلة'); ad('resort', 'featured', 'travel', 'resort', 'منتجع سياحي', 'إقامة فاخرة في أجواء طبيعية مع خدمات متكاملة للعائلة.', 'احجز الآن'); ad('store', 'infeed', 'shopping', 'bags', 'متجر إلكتروني', 'عروض حصرية', 'تسوق الآن'); ad('gym', 'places', 'health', 'gym', 'نادي رياضي', 'اشتراك شهري مميز', 'اشترك الآن'); ad('burger', 'featured', 'food', 'burger', 'برجر بلينك', 'عرض خاص -25%', 'اطلب الآن');

    // the owner's own circle: friends, streaks, chats, a group, people on the map
    if (viewer) {
      for (const [u, , , st] of PEOPLE) { const [x, y] = pair(viewer, id[u]); run("INSERT OR REPLACE INTO friends(a,b,asked_by,state,created_at,accepted_at,streak,streak_day,a_day,b_day) VALUES(?,?,?,'accepted',?,?,?,?,?,?)", x, y, id[u], t - 300 * DAY, t - 300 * DAY, st, d + 3650, d, d); }
      for (const [u] of [...PAGES, ...SHOPS.slice(0, 2)]) run('INSERT OR IGNORE INTO follows(user,target,created_at) VALUES(?,?,?)', viewer, id[u], t);
      run('INSERT OR IGNORE INTO place_saves(place,user,created_at) VALUES(?,?,?)', place.cafe, viewer, t); run('INSERT OR IGNORE INTO place_follows(place,user,created_at) VALUES(?,?,?)', place.cafe, viewer, t);
      const put = (conv, from, kind, o) => { const at = t - o.min * MIN, m = Number(run('INSERT INTO messages(conv,sender,kind,body,media,meta,created_at) VALUES(?,?,?,?,?,?,?)', conv, from, kind, o.body || '', o.img ? pic(o.img, from) : null, JSON.stringify(o.meta || {}), at).lastInsertRowid); if (o.img) media.link(pic(o.img, from), 'msg', m); run('UPDATE convs SET last_id=?, last_at=? WHERE id=?', m, at, conv); if (o.open) run('INSERT INTO snap_views(msg,user,opened_at,plays) VALUES(?,?,?,9)', m, o.open, at + MIN); return m; };
      const seen = (conv, user, m) => run('UPDATE members SET read_id=?, got_id=? WHERE conv=? AND user=?', m, m, conv, user), snap = { kind: 'image', mode: 'replay', secs: 0, fx: '' };
      const chat = (u, lines, unread = 0) => { const conv = dm(viewer, id[u]); let last = 0, before = 0; lines.forEach(([who, kind, o], i) => { const m = put(conv, who === 'me' ? viewer : id[u], kind, { ...o, meta: kind === 'snap' ? snap : o.meta, open: kind === 'snap' && o.seen ? (who === 'me' ? id[u] : viewer) : 0 }); if (i < lines.length - unread) before = m; last = m; }); seen(conv, viewer, before); seen(conv, id[u], lines.at(-1)[0] === 'me' && lines.at(-1)[2].sent ? before - 1 : last); return conv; };
      chat('omar', [['them', 'text', { body: 'متى الطلعة؟', min: 500 }], ['me', 'text', { body: 'الخميس إن شاء الله', min: 420, }]]); chat('turki', [['me', 'snap', { img: 'dunes', min: 300, sent: 1 }]]); chat('ibrahim', [['them', 'snap', { img: 'arch', min: 200 }]], 1); chat('salman', [['them', 'text', { body: 'وصلت؟', min: 130 }], ['me', 'snap', { img: 'sea', min: 120, seen: 1 }]]); chat('yasser', [['me', 'snap', { img: 'falcon', min: 60, seen: 1 }]]); chat('majed', [['them', 'text', { body: 'كفو', min: 50 }], ['me', 'snap', { img: 'moon', min: 46, sent: 1 }]]);
      chat('khalid', [['me', 'snap', { img: 'camp', min: 60, seen: 1 }], ['me', 'snap', { img: 'city', min: 58, seen: 1 }], ['them', 'snap', { img: 'arch', min: 50, seen: 1 }], ['them', 'text', { body: 'وش رايك بالمكان؟ تجي معنا الجمعة؟', min: 48 }], ['me', 'text', { body: 'جاهز، حددوا الوقت', min: 40 }], ['them', 'snap', { img: 'palms', min: 35, seen: 1 }]]);
      chat('faisal', [['me', 'text', { body: 'أرسل لي الموقع', min: 29 }], ['them', 'place', { meta: { id: place.cafe, name: 'مقهى بلينك', category: 'cafe', cover: pic('coffee', id.cafe), city: 'المدينة المنورة' }, min: 28 }]]); chat('abdullah', [['them', 'snap', { img: 'city', min: 22 }]], 1); chat('rakan', [['me', 'snap', { img: 'camp', min: 12, sent: 1 }]]); chat('nawaf', [['them', 'snap', { img: 'moon', min: 5 }], ['them', 'snap', { img: 'city', min: 4 }]], 2); chat('saud', [['them', 'text', { body: 'صباح الخير، نورتنا', min: 3 }], ['them', 'text', { body: 'شف البلينكس الجديدة', min: 1 }]], 2);
      const g = Number(run("INSERT INTO convs(kind,name,owner,created_at,last_at) VALUES('group','مجموعة الرحلات',?,?,?)", id.rakan, t - 9 * DAY, t).lastInsertRowid); for (const u of [viewer, id.rakan, id.saud, id.noura, id.khalid]) run('INSERT INTO members(conv,user,role,joined_at) VALUES(?,?,?,?)', g, u, u === id.rakan ? 'admin' : 'member', t - 9 * DAY);
      put(g, id.rakan, 'text', { body: 'المخيم جاهز، نتجمع العصر', min: 34 }); put(g, id.noura, 'text', { body: 'نجيب القهوة معنا', min: 33 }); run('UPDATE members SET read_id=(SELECT last_id FROM convs WHERE id=?1), got_id=(SELECT last_id FROM convs WHERE id=?1) WHERE conv=?1 AND user<>?2', g, viewer);
    }
    [['saud', 0.004, -0.006], ['khalid', -0.007, 0.003], ['noura', 0.009, 0.009], ['abdullah', -0.003, -0.012], ['rakan', 0.013, -0.002]].forEach(([u, a1, b1]) => run('INSERT OR REPLACE INTO locations(user,lat,lng,acc,at) VALUES(?,?,?,20,?)', id[u], c0.lat + a1, c0.lng + b1, t - 5 * MIN));
  });
  emitAll('friends', {}); emitAll('story', {});
  return demoState();
}
export function clearDemo() {
  setTimeout(stale, 50);
  const chats = "SELECT m.conv FROM members m JOIN users u ON u.id=m.user JOIN convs c ON c.id=m.conv WHERE u.demo=1 AND (c.kind='dm' OR c.owner IN (SELECT id FROM users WHERE demo=1))";
  const files = all('SELECT m.id FROM media m JOIN users u ON u.id=m.owner WHERE u.demo=1').map((r) => r.id), sent = all(`SELECT DISTINCT media FROM messages WHERE media IS NOT NULL AND conv IN (${chats})`).map((r) => r.media);
  tx(() => {
    const ids = all('SELECT id FROM users WHERE demo=1').map((r) => r.id); if (!ids.length) return;
    run(`DELETE FROM convs WHERE id IN (${chats})`);
    run('DELETE FROM messages WHERE sender IN (SELECT id FROM users WHERE demo=1)');
    const real = all('SELECT DISTINCT r.place FROM reviews r JOIN users u ON u.id=r.user WHERE u.demo=1').map((r) => r.place);
    run('DELETE FROM notes WHERE actor IN (SELECT id FROM users WHERE demo=1)'); run('DELETE FROM places WHERE demo=1'); run('DELETE FROM users WHERE demo=1');
    media.tidy(); real.forEach(recount);
  });
  files.forEach((f) => media.removeFile(f)); sent.filter((f) => !one('SELECT 1 FROM media_refs WHERE media=?', f)).forEach((f) => media.removeFile(f));
  emitAll('friends', {}); emitAll('story', {});
  return demoState();
}
// sample blinks and map pins stay "recent" while the samples are loaded
export function refreshDemo() {
  if (!demoState().on) return; const t = now();
  run('UPDATE stories SET created_at=created_at+? WHERE created_at<? AND user IN (SELECT id FROM users WHERE demo=1)', 20 * HOUR, t - 22 * HOUR);
  run("UPDATE stories SET wide=1, also='followers' WHERE wide=0 AND audience='public' AND user IN (SELECT id FROM users WHERE demo=1)"); // the trend is made of what is «عام» (lib/pool.js)
  run('UPDATE locations SET at=? WHERE user IN (SELECT id FROM users WHERE demo=1)', t - 6 * MIN);
}
