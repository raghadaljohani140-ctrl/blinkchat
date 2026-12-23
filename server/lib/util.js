import crypto from 'node:crypto';

export const now = () => Date.now();
export const MIN = 60e3, HOUR = 3600e3, DAY = 86400e3;
// Saudi Arabia is UTC+3 all year: days (streaks, budgets, reports) start at midnight there
export const dayOf = (t = Date.now()) => Math.floor((t + 3 * HOUR) / DAY);
export const dayStart = (d) => d * DAY - 3 * HOUR;
export const dayStr = (d) => new Date(d * DAY).toISOString().slice(0, 10);
export const strDay = (s) => (/^\d{4}-\d{2}-\d{2}$/.test(s || '') && !Number.isNaN(Date.parse(s)) ? Math.floor(Date.parse(s + 'T00:00:00Z') / DAY) : null);

export const rid = (bytes = 16) => crypto.randomBytes(bytes).toString('base64url');
export const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');
export const hmac = (key, s) => crypto.createHmac('sha256', key).update(s).digest('base64url');
export function same(a, b) {
  const x = Buffer.from(String(a)), y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

export class Fail extends Error {
  constructor(status, code, message, extra) { super(message || code); this.status = status; this.code = code; this.extra = extra; }
}
export const fail = (status, code, message, extra) => { throw new Fail(status, code, message, extra); };
export const bad = (message, code = 'bad_input') => fail(400, code, message);
export const notFound = (message = 'غير موجود') => fail(404, 'not_found', message);
export const denied = (message = 'ما عندك صلاحية لهذا الإجراء') => fail(403, 'denied', message);

export const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
export function json(s, dflt) { try { const v = JSON.parse(s); return v ?? dflt; } catch { return dflt; } }

// digits typed on an Arabic keyboard work everywhere a number is expected
export const latinDigits = (s) => String(s ?? '').replace(/[٠-٩]/g, (d) => d.charCodeAt(0) - 0x660).replace(/[۰-۹]/g, (d) => d.charCodeAt(0) - 0x6f0);

// control characters and invisible direction overrides are dropped: they are used to disguise names and links
const CTRL = /[\u0000-\u0008\u000b-\u001f\u007f\u200b\u2028-\u202e\u2060-\u2069\ufeff]/g;
let guard = () => {}; export const onOpen = (f) => { guard = f; }; // open: everybody can read it, so its words are looked at (words.js)
export function text(v, max, { min = 0, name = 'النص', lines = false, open = false } = {}) {
  let s = typeof v === 'string' ? v.replace(/\r\n?/g, '\n').replace(CTRL, '') : '';
  s = lines ? s.replace(/\n{4,}/g, '\n\n\n').trim() : s.replace(/\s+/g, ' ').trim();
  const len = [...s].length;
  if (len < min) bad(min === 1 ? `اكتب ${name}` : `${name} لازم يكون ${min} أحرف على الأقل`);
  if (len > max) bad(`${name} طويل (الحد ${max} حرف)`);
  if (open) guard(s, name); return s;
}
export function int(v, lo, hi, dflt) {
  const n = Number(latinDigits(v));
  if (v === undefined || v === null || v === '' || !Number.isFinite(n)) { if (dflt !== undefined) return dflt; bad('رقم غير صحيح'); }
  return clamp(Math.trunc(n), lo, hi);
}
export function num(v, lo, hi, dflt) {
  const n = Number(latinDigits(v));
  if (v === undefined || v === null || v === '' || !Number.isFinite(n)) { if (dflt !== undefined) return dflt; bad('رقم غير صحيح'); }
  return clamp(n, lo, hi);
}
export const oneOf = (v, list, dflt) => (list.includes(v) ? v : dflt !== undefined ? dflt : bad('اختيار غير صحيح'));
export const money = (n) => Math.round((Number(n) || 0) * 100) / 100;

export function email(v) {
  const s = latinDigits(v).trim().toLowerCase();
  return s.length <= 120 && /^[a-z0-9._%+-]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/.test(s) ? s : null;
}
// 05xxxxxxxx, 5xxxxxxxx, 9665…, 009665… and +9665… are the same number. Other countries need their + or 00 prefix.
export function phone(v) {
  let s = latinDigits(v).replace(/[\s().-]/g, '');
  if (s.startsWith('00')) s = '+' + s.slice(2);
  if (/^05\d{8}$/.test(s)) s = '+966' + s.slice(1);
  else if (/^5\d{8}$/.test(s)) s = '+966' + s;
  else if (/^9665\d{8}$/.test(s)) s = '+' + s;
  if (/^\+9660?5\d{8}$/.test(s)) return s.replace('+9660', '+966');
  if (s.startsWith('+966')) return null;
  return /^\+[1-9]\d{7,14}$/.test(s) ? s : null;
}
// the same word written with or without hamza, taa marbuta or diacritics is found by one search
export const fold = (s) => latinDigits(String(s ?? '')).toLowerCase().normalize('NFKC')
  .replace(/[\u064b-\u065f\u0670\u0640]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي')
  .replace(/\s+/g, ' ').trim();
export const like = (s) => '%' + fold(s).replace(/[\\%_]/g, (c) => '\\' + c) + '%';

export function km(a, b) {
  const r = Math.PI / 180, dLat = (b.lat - a.lat) * r, dLng = (b.lng - a.lng) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLng / 2) ** 2;
  return 12742 * Math.asin(Math.min(1, Math.sqrt(h)));
}
export function point(lat, lng) {
  const a = Number(lat), b = Number(lng);
  if (!Number.isFinite(a) || !Number.isFinite(b) || Math.abs(a) > 85 || Math.abs(b) > 180) bad('حدد الموقع على الخريطة');
  return { lat: Math.round(a * 1e6) / 1e6, lng: Math.round(b * 1e6) / 1e6 };
}
export function webUrl(v) {
  const s = String(v ?? '').trim();
  if (!s) return '';
  try {
    const u = new URL(/^https?:\/\//i.test(s) ? s : 'https://' + s);
    if ((u.protocol === 'https:' || u.protocol === 'http:') && u.hostname.includes('.') && !u.username && s.length <= 400) return u.href;
  } catch { /* falls through to the message */ }
  return bad('الرابط غير صحيح');
}
export function ageFrom(birth, t = Date.now()) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(birth || '')) return null;
  const b = new Date(birth + 'T00:00:00Z'), d = new Date(t + 3 * HOUR);
  let a = d.getUTCFullYear() - b.getUTCFullYear();
  if (d.getUTCMonth() < b.getUTCMonth() || (d.getUTCMonth() === b.getUTCMonth() && d.getUTCDate() < b.getUTCDate())) a--;
  return a;
}
export const csvCell = (v) => { let s = String(v ?? ''); if (/^[=+\-@\t]/.test(s)) s = "'" + s; return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
export const log = (...a) => console.log(new Date().toISOString(), ...a);
