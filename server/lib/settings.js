// What the owner can change from the admin panel. Stored as one JSON value per group, merged over these defaults.
import { all, run } from '../db.js';
import { json, now } from './util.js';

export const DEFAULTS = {
  flags: { signup: true, explore: true, stories: true, snaps: true, chat: true, calls: true, map: true, places: true, ads: true, comments: true, games: true, lamma: true, lambar: true, talerow: true, lamlook: true, lamvlog: true, alive: true, buddy: true, faces: false, play: false, library: false }, // lamvlog: everybody makes the vlog of a gathering themselves, clip by clip; off: it directs itself. lamlook: the page of the gatherings begins with a large picture, then one's own and those of friends; off: one list. talerow: the stories of friends stand above the chats; off: at the top of «البلينكسات». lambar: «لمّة» has the last place in the bar below, and the map the second word above the chats; off: the other way round. alive: the character at the head of a page walks about and sits down; off: it stands there. play: the games on the camera; as long as it is off only the team sees them. faces: the face filters wait until they are as good as people are used to. library: the app's own sounds (server/sounds) are offered; the owner wants only what he and people bring
  maintenance: { on: false, message: 'نعمل على تحديث سريع وسنعود إليك.' },
  names: { min: 4, max: 24 },
  signup: { minAge: 13 },
  review: { places: true, merchants: true, ads: true },
  plus: { monthly: 14.99, half: 79.99, yearly: 119.99, freeMb: 300, plusMb: 3000, passes: 2 },
  blink: { secs: Number(process.env.BLINK_SECS ?? 6), photos: process.env.BLINK_PHOTOS === '1' }, // what the page «بلينك» takes: videos from so many seconds on, and pictures or not (the tests take everything)
  ads: { cpm: 10, cpc: 0.5, minDaily: 10, cap: 4, every: 6 }, // every: how many clips go by before another ad
  pay: { bank: '', holder: '', iban: '', note: '' },
  // «نجوم بلينك» (lib/earn.js). since: the month it was first opened for somebody; until: the last month, while all of it is stopped; share: the pot's part of what came in, in percent;
  // worth: stars to the riyal; ten: what of the pot is for «توب 10», in percent; cap: how much of a month's pot one person can get, in percent; rate: the most stars for one view; min: riyals; apple, vat: percent; cost: riyals in a month;
  // followers, views, clips: who shows up in the panel by himself; secs: how long a view has to last; fresh: days until a new account's views count
  earn: { on: true, since: '', until: '', share: 30, worth: 1000, ten: 20, cap: 20, rate: 10, min: 100, apple: 15, vat: 0, cost: 0, followers: 100, views: 1000, clips: 5, secs: 3, fresh: 7 },
  lamma: { people: 50, shots: 50, days: 30 }, // «لمّة» (lib/lamma.js): how many people, how many shots of each, and how far ahead it may open
  map: { tiles: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png', credit: '© OpenStreetMap', lat: 24.4709, lng: 39.6111, zoom: 12 },
  support: { email: '', whatsapp: '' },
  app: { ios: 'https://testflight.apple.com/join/Dqp9VwTv', open: true }, // ios: where an iPhone gets the app; open: a public blink opens from its link without an account
  mail: { key: '', from: '', name: 'BLINKCHAT' },
  store: { on: false, url: '', bucket: '', id: '', key: '' }, // where the heavy files live: lib/store.js
  apple: { key: '', keyId: '', teamId: '' },
  keep: { snapHours: 24, snapDays: 30, backups: 7 },
  hello: { on: true, pic: '', text: 'أهلًا {الاسم} 👋\nمعك فريق بلينك. اكتب هنا أي سؤال أو مشكلة ونرد عليك.\n\nابدأ بهذه الثلاث:\n1. افتح اللقطة في الأسفل، وشاهدها وهي تختفي.\n2. أضف أصدقاءك من زر الأصدقاء في الأعلى.\n3. افتح «الخريطة» وشاهد العروض القريبة منك.' }, // what a new account finds in its chats: lib/host.js
  robot: { on: true, key: '', cap: 5, extra: '', own: null, off: null, web: false, webcap: 300 }, // who answers first when somebody writes to the team: lib/robot.js. cap: dollars in a month
  tongue: { on: true, by: 'eleven', key: '', him: '', her: '', how: 'new', free: 'none', cap: 20, up: 1, rec: false, ear: false, earcap: 20, hold: null, was: null }, // the voices of Saif and Qamar: lib/tongue.js, lib/pack.js. by: which company; him, her: its voices; how: its newest way to speak or the calmer one; free: who hears whole answers and not only what is kept (none, plus, all), and cap: riyals in a month for that; up: how much higher than the voice itself; rec: the sentences are being spoken; ear: whoever allows it is heard by the company, which hardly ever gets a word wrong, and earcap: riyals in a month for that; was: what was set for the other company
  guard: { on: false, day: 1, hold: true }, // Claude looks at what people put before everybody: lib/guard.js. day: dollars in a day; hold: what it is not sure of waits for the team, unseen
  filter: { on: true, words: '' },
};
// never sent to the app, and shown masked in the admin panel
export const SECRET = new Set(['mail', 'store', 'apple', 'robot', 'tongue']);

let cur;
export function load() {
  cur = structuredClone(DEFAULTS);
  for (const r of all('SELECT key,value FROM settings')) {
    if (DEFAULTS[r.key]) cur[r.key] = { ...cur[r.key], ...json(r.value, {}) };
    else cur[r.key] = json(r.value, null);
  }
  return cur;
}
export const S = () => cur || load();
export function save(key, value) {
  run('INSERT INTO settings(key,value,updated_at) VALUES(?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value, updated_at=excluded.updated_at', key, JSON.stringify(value), now());
  load();
}
