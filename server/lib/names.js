// The username rules: one character is for the owner only, two and three need approval, four to twenty-four are open, and no name is ever used twice.
import { one, run, val } from '../db.js';
import { S } from './settings.js';
import { bad, latinDigits, now } from './util.js';
import { rudeName } from './words.js';
import { say } from './lang.js';

const WORDS = ('admin administrator blinkchat blink blinkplus blinkplaces blinkmap plus support help helpdesk security system root owner moderator staff team official api app www mail info news ads ad store shop pay payment ' +
  'privacy terms settings login signup register setup me you null undefined anonymous everyone all saudi ksa police gov government').split(' ');
export const clean = (v) => latinDigits(v).trim().toLowerCase();

export function shape(name) {
  if (/@/.test(name)) return 'علامة @ غير مسموحة في اسم المستخدم';
  if (!/^[a-z0-9._]+$/.test(name)) return 'استخدم حروفًا إنجليزية وأرقامًا ونقطة أو شرطة سفلية فقط';
  if (!/[a-z]/.test(name)) return 'يجب أن يحتوي على حرف واحد على الأقل';
  if (/^[._]|[._]$|[._]{2}/.test(name)) return 'لا تكون النقطة أو الشرطة في البداية أو النهاية أو مكررة';
  if (name.length > S().names.max) return `الحد ${S().names.max} حرفًا`;
  return null;
}
// tier: admin (1), approval (2-3), open (4+), reserved
export function look(raw, me = 0) { const r = judge(raw, me); return { ...r, message: say(r.message) }; }
function judge(raw, me) {
  const name = clean(raw), problem = !name ? 'اكتب اسم المستخدم' : shape(name);
  if (problem) return { name, ok: false, state: 'bad', message: problem };
  const u = one('SELECT id FROM users WHERE ukey=?', name);
  if (u) return u.id === me ? { name, ok: true, state: 'mine', message: 'هذا اسم المستخدم الحالي' } : { name, ok: false, state: 'taken', message: 'اسم المستخدم مأخوذ' };
  if (rudeName(name)) return { name, ok: false, state: 'bad', message: 'اسم المستخدم هذا غير مقبول، اختر غيره' };
  if (name.length === 1) return { name, ok: false, state: 'admin', message: 'الأسماء المكوّنة من حرف واحد للإدارة فقط' };
  if (one('SELECT 1 FROM names WHERE ukey=?', name) || WORDS.includes(name)) return { name, ok: false, state: 'reserved', message: 'اسم المستخدم هذا محجوز' };
  if (name.length < S().names.min) return { name, ok: false, state: 'approval', message: 'الأسماء المكوّنة من حرفين أو ثلاثة تحتاج إلى موافقة الإدارة' };
  return { name, ok: true, state: 'free', message: 'اسم المستخدم متاح' };
}
export function mustBeFree(raw, me) { const r = look(raw, me); if (!r.ok) bad(r.message, 'name_' + r.state); return r.name; }
export function give(user, name) { run('UPDATE users SET username=?, ukey=? WHERE id=?', name, name, user); run('DELETE FROM names WHERE ukey=?', name); }
export function reserve(name, note, price, by) {
  run('INSERT INTO names(ukey,note,price,created_by,created_at) VALUES(?,?,?,?,?) ON CONFLICT(ukey) DO UPDATE SET note=excluded.note, price=excluded.price', name, note, price, by, now());
}
export const RESERVED_WORDS = WORDS;
export function autoName(base) {
  let b = clean(base).replace(/[^a-z0-9]/g, '').slice(0, 14); if (b.length < 4 || !/[a-z]/.test(b)) b = 'blink' + b;
  for (let i = 0; i < 50; i++) { const n = b + (i ? Math.floor(Math.random() * 9000 + 1000) : ''); if (look(n).ok) return n; }
  return 'user' + (val('SELECT COALESCE(MAX(id),0)+1 FROM users') + 10000);
}
