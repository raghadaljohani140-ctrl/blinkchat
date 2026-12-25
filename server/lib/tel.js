// Numbers and addresses as we keep them, the same on the server and in the app (web/src/app/contacts.jsx)
// digits typed on an Arabic keyboard work everywhere a number is expected
export const latinDigits = (s) => String(s ?? '').replace(/[٠-٩]/g, (d) => d.charCodeAt(0) - 0x660).replace(/[۰-۹]/g, (d) => d.charCodeAt(0) - 0x6f0);
export function email(v) {
  const s = latinDigits(v).trim().toLowerCase();
  return s.length <= 120 && /^[a-z0-9._%+-]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/.test(s) ? s : null;
}
// 05xxxxxxxx, 5xxxxxxxx, 9665…, 009665… and +9665… are the same number. Other countries need their + or 00 prefix. An address book has unseen marks in its
// numbers as well, for the direction they are read in
export function phone(v) {
  let s = latinDigits(v).replace(/[\s().\-\u200b-\u200f\u2010-\u2015\u202a-\u202e\u2066-\u2069]/g, '');
  if (s.startsWith('00')) s = '+' + s.slice(2);
  if (/^05\d{8}$/.test(s)) s = '+966' + s.slice(1);
  else if (/^5\d{8}$/.test(s)) s = '+966' + s;
  else if (/^9665\d{8}$/.test(s)) s = '+' + s;
  if (/^\+9660?5\d{8}$/.test(s)) return s.replace('+9660', '+966');
  if (s.startsWith('+966')) return null;
  return /^\+[1-9]\d{7,14}$/.test(s) ? s : null;
}
