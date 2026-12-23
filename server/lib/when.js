// When an offer is on, and what stands on its pin. Plain functions without anything of the server or the page in them: both use this file.
// days: one bit for each day of the week (Sunday is bit 0). from, to: minutes after midnight in Riyadh, null for the whole day; an end that lies
// before the beginning is after midnight, and what is left of that night belongs to the evening it began.
const HOUR = 3600e3, DAY = 864e5, SA = 3 * HOUR;
export const WHOLE = 127, today = (t = Date.now()) => Math.floor((t + SA) / DAY), minute = (t = Date.now()) => Math.floor((((t + SA) % DAY) + DAY) % DAY / 60e3), weekday = (d) => (((d + 4) % 7) + 7) % 7;
export const onDay = (o, d) => o.starts <= d && o.ends >= d && !!((o.days >> weekday(d)) & 1);
export function onNow(o, t = Date.now()) {
  const d = today(t), m = minute(t); if (o.from === null || o.from === undefined || o.from === o.to) return onDay(o, d);
  return o.from < o.to ? onDay(o, d) && m >= o.from && m < o.to : (onDay(o, d) && m >= o.from) || (onDay(o, d - 1) && m < o.to);
}
export const timed = (o) => o.days !== WHOLE || (o.from !== null && o.from !== undefined); // only at some times: old offers are not
// the next day it is on: today only while its hours have not passed
export function nextDay(o, t = Date.now()) { const d = today(t), late = o.from !== null && o.from !== undefined && o.from < o.to && minute(t) >= o.to; for (let i = Math.max(late ? 1 : 0, o.starts - d); i < Math.max(8, o.starts - d + 8); i++) if (onDay(o, d + i)) return d + i; return null; }

// the kinds of business an offer is looked for by, and which one a place has if its owner says nothing
export const KINDS = ['food', 'cafe', 'shop', 'rest', 'other'], KIND = { cafe: 'cafe', restaurant: 'food', fastfood: 'food', sweets: 'food', shop: 'shop', mall: 'shop', hotel: 'rest', rest: 'rest' };

// ---- in words
export const DAYS = ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'], WEEK = [6, 0, 1, 2, 3, 4, 5]; // the week as people here count it, from Saturday
export function daysText(days) {
  const on = WEEK.filter((k) => (days >> k) & 1); if (on.length === 7) return 'كل يوم'; if (!on.length) return ''; if (on.length === 6) return `كل يوم ما عدا ${DAYS[WEEK.find((k) => !((days >> k) & 1))]}`;
  const first = on.find((k) => !((days >> ((k + 6) % 7)) & 1)), run = []; for (let k = first; (days >> k) & 1; k = (k + 1) % 7) run.push(k); // Friday and Saturday, not Saturday and Friday
  if (run.length === on.length && run.length > 2) return `من ${DAYS[run[0]]} إلى ${DAYS[run.at(-1)]}`;
  return (run.length === on.length ? run : on).map((k) => DAYS[k]).join(' و');
}
export const clock = (m) => { const h = Math.floor(m / 60), x = m % 60; return `${h % 12 || 12}${x ? ':' + String(x).padStart(2, '0') : ''} ${h < 12 ? 'ص' : 'م'}`; };
export const hoursText = (o) => (o.from === null || o.from === undefined ? '' : `من ${clock(o.from)} إلى ${clock(o.to)}`);
export const whenText = (o) => [daysText(o.days), hoursText(o)].filter(Boolean).join('، ');
// the few letters on its pin: what the merchant wrote, or else the discount or the price in its title
export function pinOf(o) {
  if (o.pin) return o.pin; if (o.percent) return `${o.percent}%`; const t = String(o.title || '').replace(/[٠-٩]/g, (c) => c.charCodeAt(0) - 1632);
  let m = /(\d{1,2})\s*[%٪]/.exec(t); if (m) return `${m[1]}%`; if (/1\s*\+\s*1/.test(t)) return '1+1'; m = /(?:^|\s)بـ?\s?(\d{1,4})(?!\d)/.exec(t) || /(\d{1,4})\s*(?:ريال|ر\.?\s?س)/.exec(t); return m ? `بـ${m[1]}` : 'عرض';
}
