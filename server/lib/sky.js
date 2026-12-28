// The weather and the times of prayer, for Saif and Qamar. The times are worked out here (sun and earth, and the angles of Umm al-Qura); the weather comes from the Norwegian weather service, whose forecasts are free for everybody
// who names them (CC BY 4.0). Where somebody is their phone says, to about ten kilometres, or they name a city; neither is kept.
import { cfg } from '../config.js';
import { log } from './util.js';
import { spelt } from './sums.js';

const fold = (s) => ` ${String(s || '').toLowerCase().replace(/[\u064b-\u065f\u0670\u0640]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim()} `;
// name | how else it is called | north | east | zone
const SA = `المدينة المنورة|المدينه,طيبه|24.47|39.61
مكة المكرمة|مكه|21.42|39.83
الرياض|رياض|24.71|46.68
جدة|جده|21.54|39.17
الدمام|دمام|26.42|50.09
الخبر|خبر|26.28|50.21
الظهران||26.29|50.11
الأحساء|الاحساء,الهفوف,الحسا|25.38|49.59
الجبيل||27.01|49.66
القطيف||26.56|50.01
الطائف|الطايف|21.27|40.42
تبوك||28.38|36.57
أبها|ابها|18.22|42.5
خميس مشيط|الخميس,خميس|18.3|42.73
بريدة|بريده,القصيم|26.33|43.97
عنيزة|عنيزه|26.09|43.99
حائل|حايل|27.52|41.69
جازان|جيزان|16.89|42.55
نجران||17.49|44.13
الباحة|الباحه|20.01|41.47
ينبع||24.09|38.06
عرعر||30.98|41.04
سكاكا|الجوف|29.97|40.2
القريات||31.33|37.34
حفر الباطن|الحفر|28.43|45.97
الخرج||24.15|47.31
الدوادمي||24.51|44.39
المجمعة|المجمعه|25.9|45.35
الزلفي||26.3|44.8
وادي الدواسر|الوادي|20.5|44.8
بيشة|بيشه|19.99|42.6
رابغ||22.8|39.03
القنفذة|القنفذه|19.13|41.08
العلا||26.61|37.92
الوجه||26.23|36.46
أملج|املج|25.02|37.27
ضباء|ضبا|27.35|35.7
نيوم||27.95|35.3
شرورة|شروره|17.49|47.12
رفحاء|رفحا|29.63|43.49
الخفجي||28.43|48.5
مهد الذهب|المهد|23.5|40.86
خيبر||25.69|39.29
بدر||23.78|38.79
الدرعية|الدرعيه|24.73|46.57
صبيا||17.15|42.63
النماص||19.12|42.13
تنومة|تنومه|19.03|42.17`, FAR = `دبي||25.2|55.27|Asia/Dubai
أبوظبي|ابوظبي,ابو ظبي|24.45|54.38|Asia/Dubai
الشارقة|الشارقه|25.35|55.4|Asia/Dubai
الكويت||29.38|47.98|Asia/Kuwait
الدوحة|الدوحه,قطر|25.29|51.53|Asia/Qatar
المنامة|المنامه,البحرين|26.23|50.59|Asia/Bahrain
مسقط|عمان مسقط|23.59|58.41|Asia/Muscat
القاهرة|القاهره,مصر|30.04|31.24|Africa/Cairo
الإسكندرية|الاسكندريه|31.2|29.92|Africa/Cairo
عمّان|عمان|31.95|35.93|Asia/Amman
بيروت|لبنان|33.89|35.5|Asia/Beirut
دمشق||33.51|36.29|Asia/Damascus
بغداد||33.31|44.37|Asia/Baghdad
صنعاء|صنعا|15.37|44.19|Asia/Aden
الخرطوم||15.5|32.56|Africa/Khartoum
القدس||31.77|35.21|Asia/Jerusalem
إسطنبول|اسطنبول,استنبول|41.01|28.98|Europe/Istanbul
طرابزون|طرابزون|41|39.72|Europe/Istanbul
لندن||51.51|-0.13|Europe/London
باريس||48.86|2.35|Europe/Paris
نيويورك||40.71|-74.01|America/New_York
كوالالمبور|ماليزيا|3.14|101.69|Asia/Kuala_Lumpur`;
export const CITIES = [...SA.split('\n').map((l) => `${l}|Asia/Riyadh`), ...FAR.split('\n')].map((l) => { const [n, also, lat, lng, zone] = l.split('|'); return { n, keys: [n, ...also.split(',')].filter(Boolean).map((x) => fold(x).trim()), lat: +lat, lng: +lng, zone }; });
const KEYS = CITIES.flatMap((c) => c.keys.map((k) => [k, c])).sort((a, b) => b[0].length - a[0].length);
/** the city that is named in a sentence */
export function cityIn(text) { const t = fold(text); for (const [k, c] of KEYS) for (const p of ['', 'ب', 'ف', 'لل', 'ل']) { const w = p === 'لل' ? (k.startsWith('ال') ? `لل${k.slice(2)}` : null) : p + k; if (w && t.includes(` ${w} `) && !(k === 'المدينه' && /اسم المدينه|وش المدينه/.test(t))) return c; } return null; }
/** the city nearest to a place, if one is near */
export function cityAt(lat, lng) { let best = null, d = 0.6; for (const c of CITIES) { const x = Math.hypot(c.lat - lat, (c.lng - lng) * Math.cos((lat * Math.PI) / 180)); if (x < d) { d = x; best = c; } } return best; }

// ---- the sun
const rad = Math.PI / 180, sin = (d) => Math.sin(d * rad), cos = (d) => Math.cos(d * rad), acos = (x) => Math.acos(x) / rad, wrap = (x, n) => ((x % n) + n) % n;
function sun(jd) { const d = jd - 2451545, g = wrap(357.529 + 0.98560028 * d, 360), q = wrap(280.459 + 0.98564736 * d, 360), l = wrap(q + 1.915 * sin(g) + 0.02 * sin(2 * g), 360), e = 23.439 - 0.00000036 * d, ra = wrap(Math.atan2(cos(e) * sin(l), cos(l)) / rad / 15, 24); return { dec: Math.asin(sin(e) * sin(l)) / rad, eq: q / 15 - ra }; }
const hijriMonth = (t) => +new Intl.DateTimeFormat('en-u-ca-islamic-umalqura-nu-latn', { timeZone: 'UTC', month: 'numeric' }).format(t);
/** the times of a day, in hours of the world's clock. y, m, d: the day there */
export function prayers(lat, lng, y, m, d, home = true) {
  const jd = Date.UTC(y, m - 1, d) / 86400000 + 2440587.5, of = (h) => sun(jd + (h - lng / 15) / 24), noon = (h) => 12 - lng / 15 - ((e) => (e > 12 ? e - 24 : e < -12 ? e + 24 : e))(of(h).eq), when = (angle, h, back) => { const { dec } = of(h), x = (-sin(angle) - sin(dec) * sin(lat)) / (cos(dec) * cos(lat)); return Math.abs(x) > 1 ? NaN : noon(h) + (back ? -1 : 1) * (acos(x) / 15); }, asr = (h) => { const { dec } = of(h), a = -Math.atan(1 / (1 + Math.tan(Math.abs(lat - dec) * rad))) / rad; return when(a, h, false); };
  const twice = (f, h) => f(f(h) + lng / 15), sunset = twice((h) => when(0.833, h), 18); // the second time with the sun as it stands then
  return { fajr: twice((h) => when(home ? 18.5 : 18, h, true), 5), rise: twice((h) => when(0.833, h, true), 6), dhuhr: twice((h) => noon(h), 12) + 1 / 60, asr: twice(asr, 15), maghrib: sunset, isha: home ? sunset + (hijriMonth(Date.UTC(y, m - 1, d, 12)) === 9 ? 2 : 1.5) : twice((h) => when(17, h), 19) };
}
