// The server speaks Arabic in its code. Whoever uses the app in English gets what it says in English, put into it at the last moment: the answers to a request by what the phone says of itself
// (a cookie, web/src/shared/lang.js), and what comes by itself (notes, lines between messages, notifications, letters) by the language somebody used last (users.lang).
// The English stands in server/en.json by its Arabic; {0} is something that was put in. Only texts of our own go through here, never what people have written.
import fs from 'node:fs'; import { AsyncLocalStorage } from 'node:async_hooks';
const AR = /[\u0600-\u06ff]/, exact = new Map(), made = [], tails = new Map(), at = new AsyncLocalStorage();
for (const [ar, en] of Object.entries(JSON.parse(fs.readFileSync(new URL('../en.json', import.meta.url), 'utf8')))) {
  if (/\{\d\}/.test(ar)) made.push({ re: new RegExp('^' + ar.replace(/[.*+?^$()|[\]\\]/g, '\\$&').replace(/\{\d\}/g, '([\\s\\S]*?)') + '$', 'u'), en, holes: [...ar.matchAll(/\{(\d)\}/g)].map((m) => m[1]), n: ar.replace(/\{\d\}/g, '').length });
  else { exact.set(ar, en); if (ar[0] === ' ') tails.set(ar, en); } // « دقيقة», after a number
}
made.sort((a, b) => b.n - a.n);
export function english(s, deep = 0) {
  if (typeof s !== 'string' || !AR.test(s)) return s; const e = exact.get(s); if (e !== undefined) return e; const c = /^([\d.,]+)( \D+)$/.exec(s); if (c && tails.has(c[2])) return c[1] + tails.get(c[2]);
  const w = /^([\d.,]+) (\S+)$/.exec(s); if (w && exact.has(w[2])) return `${w[1]} ${exact.get(w[2])}`; if (!deep) { const t = times(s); if (t) return t; }
  if (deep < 3) for (const x of made) { const m = x.re.exec(s); if (m) return x.en.replace(/\{(\d)\}/g, (_, i) => apart(english(m[x.holes.indexOf(i) + 1], deep + 1))); }
  return s;
}
// when an offer is on (when.js), by itself or after its title: «خصم الجمعة، من الأحد إلى الأربعاء، من 5 م إلى 9 م»
const DAY = { 'الأحد': 'Sunday', 'الإثنين': 'Monday', 'الثلاثاء': 'Tuesday', 'الأربعاء': 'Wednesday', 'الخميس': 'Thursday', 'الجمعة': 'Friday', 'السبت': 'Saturday' }, D = Object.keys(DAY).join('|'), H = '\\d{1,2}(?::\\d\\d)? [صم]', days = (s) => s.replace(new RegExp(D, 'g'), (d) => DAY[d]).replace(/ و/g, ' and ');
const RULES = [[/^كل يوم$/, () => 'every day'], [new RegExp(`^كل يوم ما عدا (${D})$`), (m) => `every day except ${DAY[m[1]]}`], [new RegExp(`^من (${D}) إلى (${D})$`), (m) => `${DAY[m[1]]} to ${DAY[m[2]]}`], [new RegExp(`^(?:${D})(?: و(?:${D}))*$`), (m) => days(m[0])], [new RegExp(`^من (${H}) إلى (${H})$`), (m) => `${m[1]} to ${m[2]}`.replace(/ص/g, 'AM').replace(/م/g, 'PM')]];
function times(s) { const l = s.split('، '), out = []; let i = l.length; for (; i > 0; i--) { const r = RULES.map(([re, f]) => { const m = re.exec(l[i - 1]); return m && f(m); }).find(Boolean); if (!r) break; out.unshift(r); } return out.length ? [...(i ? [apart(l.slice(0, i).join('، '))] : []), ...out].join(', ') : null; }
const apart = (v) => (AR.test(v) ? `\u2068${v}\u2069` : v); // a name in Arabic keeps its own order inside the English sentence, and leaves the sentence its own
export const inLang = (l, fn) => at.run(l === 'en' ? 'en' : 'ar', fn);
export const lang = () => at.getStore() || 'ar';
export const langOf = (u) => (u?.lang === 'en' ? 'en' : 'ar');
/** One of our own texts in the language of whoever it is for */
export const say = (s, l = lang()) => (l === 'en' ? english(s) : s);
/** What the phone says of itself; one that says nothing (an app from before, a link opened by a machine) is spoken to in Arabic */
export const phoneLang = (req) => (/(?:^|;\s*)lang=(ar|en)\b/.exec(req.headers.cookie || '')?.[1] === 'en' ? 'en' : 'ar');
