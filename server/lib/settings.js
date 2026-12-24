// What the owner can change from the admin panel. Stored as one JSON value per group, merged over these defaults.
import { all, run } from '../db.js';
import { json, now } from './util.js';

export const DEFAULTS = {
  flags: { signup: true, explore: true, stories: true, snaps: true, chat: true, calls: true, map: true, places: true, ads: true, comments: true, games: true, faces: false }, // faces: the face filters wait until they are as good as people are used to
  maintenance: { on: false, message: 'نشتغل على تحديث سريع ونرجع لك.' },
  names: { min: 4, max: 24 },
  signup: { minAge: 13 },
  review: { places: true, merchants: true, ads: true },
  plus: { monthly: 14.99, half: 79.99, yearly: 119.99, freeMb: 300, plusMb: 3000, passes: 2 },
  blink: { secs: Number(process.env.BLINK_SECS ?? 6), photos: process.env.BLINK_PHOTOS === '1' }, // what the page «بلينك» takes: videos from so many seconds on, and pictures or not (the tests take everything)
  ads: { cpm: 10, cpc: 0.5, minDaily: 10, cap: 4, every: 6 }, // every: how many clips go by before another ad
  pay: { bank: '', holder: '', iban: '', note: '' },
  map: { tiles: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png', credit: '© OpenStreetMap', lat: 24.4709, lng: 39.6111, zoom: 12 },
  support: { email: '', whatsapp: '' },
  app: { ios: 'https://testflight.apple.com/join/Dqp9VwTv', open: true }, // ios: where an iPhone gets the app; open: a public blink opens from its link without an account
  mail: { key: '', from: '', name: 'BLINKCHAT' },
  store: { on: false, url: '', bucket: '', id: '', key: '' }, // where the heavy files live: lib/store.js
  apple: { key: '', keyId: '', teamId: '' },
  keep: { snapHours: 24, snapDays: 30, backups: 7 },
  hello: { on: true, pic: '', text: 'هلا {الاسم} 👋\nمعك فريق بلينك. أي سؤال أو مشكلة اكتبها هنا ونرد عليك.\n\nابدأ بهذي الثلاث:\n1. افتح اللقطة اللي تحت، وشوفها وهي تختفي.\n2. أضف أصدقاءك من زر الأصدقاء فوق.\n3. افتح «حولك» وشوف العروض القريبة منك.' }, // what a new account finds in its chats: lib/host.js
  robot: { on: true, key: '', cap: 5, extra: '', own: null, off: null }, // who answers first when somebody writes to the team: lib/robot.js. cap: dollars in a month
  filter: { on: true, words: '' },
};
// never sent to the app, and shown masked in the admin panel
export const SECRET = new Set(['mail', 'store', 'apple', 'robot']);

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
