import { EN } from './lang.js';

export const cx = (...a) => a.filter(Boolean).join(' ');
/** How dates and times are written */
export const LOC = EN ? 'en-US' : 'ar-SA-u-ca-gregory-nu-latn';
export const MIN = 60e3, HOUR = 3600e3, DAY = 86400e3;
const TZ = 'Asia/Riyadh';
export function ago(t, long) {
  if (!t) return ''; const d = Date.now() - t; if (d < 45e3) return EN ? 'now' : 'الآن';
  const m = Math.round(d / MIN), h = Math.floor(d / HOUR + 0.02), y = Math.floor(d / DAY);
  if (EN) { const s = (v, one, short) => (long ? `${v} ${one}${v === 1 ? '' : 's'} ago` : `${v}${short} ago`); return m < 60 ? s(Math.max(1, m), 'minute', 'm') : h < 24 ? s(h, 'hour', 'h') : y < 30 ? s(y, 'day', 'd') : date(t); }
  if (long) return m < 60 ? /* ar */ `منذ ${plural(Math.max(1, m), 'دقيقة', 'دقيقتين', 'دقائق', 'دقيقة')}` : h < 24 ? /* ar */ `منذ ${plural(h, 'ساعة', 'ساعتين', 'ساعات', 'ساعة')}` : y < 30 ? /* ar */ `منذ ${plural(y, 'يوم', 'يومين', 'أيام', 'يومًا')}` : date(t);
  return m < 60 ? /* ar */ `منذ ${Math.max(1, m)} د` : h < 24 ? /* ar */ `منذ ${h} س` : y < 30 ? /* ar */ `منذ ${y} ي` : date(t);
}
export const n = (x) => { x = Number(x) || 0; const f = (v, s) => (v >= 100 ? Math.floor(v) : Math.floor(v * 10) / 10) + s; return x >= 1e6 ? f(x / 1e6, 'M') : x >= 1e4 || (x >= 1e3 && x < 1e4) ? f(x / 1e3, 'K') : String(x); };
export const full = (x) => (Number(x) || 0).toLocaleString('en-US', { maximumFractionDigits: 2 });
export const sar = (x) => `${full(x)} ر.س`;
export const date = (t) => new Intl.DateTimeFormat(LOC, { day: 'numeric', month: 'long', year: new Date(t).getFullYear() === new Date().getFullYear() ? undefined : 'numeric', timeZone: TZ }).format(t);
export const dateTime = (t) => new Intl.DateTimeFormat(LOC, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: TZ }).format(t);
export const clock = (t) => new Intl.DateTimeFormat(LOC, { hour: 'numeric', minute: '2-digit', timeZone: TZ }).format(t);
export const ymd = (t = Date.now()) => new Date(t + 3 * HOUR).toISOString().slice(0, 10);
export const fromDay = (d) => (typeof d === 'number' ? d * DAY : Date.parse(d + 'T00:00:00Z'));
export const mmss = (s) => `${Math.floor((s || 0) / 60)}:${String(Math.floor((s || 0) % 60)).padStart(2, '0')}`;
export const bytes = (b) => `\u2066${b >= 1073741824 ? (b / 1073741824).toFixed(1) + ' GB' : b >= 1048576 ? Math.round(b / 1048576) + ' MB' : Math.max(0, Math.round(b / 1024)) + ' KB'}\u2069`; // the marks keep the unit after the number inside Arabic text
export const dist = (k) => (k === undefined || k === null ? '' : k < 1 ? `${Math.max(10, Math.round(k * 100) * 10)} م` : `${k < 10 ? k.toFixed(1) : Math.round(k)} كم`);
/** A number with its word. Arabic has four forms, English takes the first and the third */
export const plural = (x, one, two, few, many) => (EN ? (x === 1 ? (!one || /\d/.test(one) ? one : `1 ${one}`) : `${x} ${few}`) : x === 1 ? one : x === 2 ? two : x % 100 >= 3 && x % 100 <= 10 ? `${x} ${few}` : `${x} ${x % 100 < 3 ? many.replace(/ًا$/, '') : many}`); // 15 «متابعًا», but 100 «متابع»
/** The same for numbers that are written short from a thousand on: 2.1K */
export const counted = (x, one, two, few, many) => (x >= 1000 ? `${n(x)} ${EN ? few : many.replace(/ًا$/, '')}` : plural(x, one, two, few, many)), views = (x) => counted(x, 'مشاهدة واحدة', 'مشاهدتان', 'مشاهدات', 'مشاهدة');
export const digits = (s) => String(s ?? '').replace(/[٠-٩]/g, (d) => d.charCodeAt(0) - 0x660).replace(/[۰-۹]/g, (d) => d.charCodeAt(0) - 0x6f0);

export const CATS = { cafe: 'المقاهي', restaurant: 'مطاعم', fastfood: 'وجبات سريعة', sweets: 'حلويات', shop: 'متاجر', mall: 'مراكز تسوق', hotel: 'فنادق ومنتجعات', fuel: 'محطات وقود', gym: 'أندية رياضية', health: 'صحة', beauty: 'جمال وعناية', park: 'حدائق', landmark: 'معالم', mosque: 'مساجد', service: 'خدمات', rest: 'استراحات', other: 'أخرى' };
export const CAT1 = { cafe: 'مقهى', restaurant: 'مطعم', fastfood: 'وجبات سريعة', sweets: 'حلويات', shop: 'متجر', mall: 'مركز تسوق', hotel: 'فندق أو منتجع', fuel: 'محطة وقود', gym: 'نادي رياضي', health: 'صحة', beauty: 'جمال وعناية', park: 'حديقة', landmark: 'معلم', mosque: 'مسجد', service: 'خدمات', rest: 'استراحة', other: 'أخرى' };
export const OFFER_KINDS = { food: 'مطاعم', cafe: 'مقاهٍ', shop: 'محلات', rest: 'استراحات', other: 'غيرها' };
export const INTERESTS = { coffee: 'قهوة', food: 'مطاعم وطعام', travel: 'سفر', cars: 'سيارات', sports: 'رياضة', fitness: 'لياقة', tech: 'تقنية', games: 'ألعاب', fashion: 'أزياء', beauty: 'جمال', photo: 'تصوير', camping: 'رحلات برية', books: 'كتب', music: 'فن', business: 'أعمال', family: 'عائلة' };
/* The Arabic name is what is kept of a city, whatever is shown for it */
export const CITIES = /* ar */ ['الرياض', 'جدة', 'مكة المكرمة', 'المدينة المنورة', 'الدمام', 'الخبر', 'الظهران', 'الأحساء', 'الطائف', 'تبوك', 'بريدة', 'عنيزة', 'حائل', 'أبها', 'خميس مشيط', 'جازان', 'نجران', 'الباحة', 'ينبع', 'الجبيل', 'العلا', 'سكاكا', 'عرعر', 'القطيف', 'حفر الباطن', 'الخرج'];
const CITY_EN = ['Riyadh', 'Jeddah', 'Makkah', 'Madinah', 'Dammam', 'Khobar', 'Dhahran', 'Al-Ahsa', 'Taif', 'Tabuk', 'Buraydah', 'Unaizah', 'Hail', 'Abha', 'Khamis Mushait', 'Jazan', 'Najran', 'Al Bahah', 'Yanbu', 'Jubail', 'AlUla', 'Sakaka', 'Arar', 'Qatif', 'Hafar Al-Batin', 'Al Kharj']; // in the same order
/** What a city is called in the language of this phone; one that somebody wrote himself stays as it is */
/** English writes a time inside a sentence small, and with a capital where it stands alone */
export const cap = (s) => (EN ? s.slice(0, 1).toUpperCase() + s.slice(1) : s), low = (s) => (EN ? s.replace(/^Every/, 'every') : s);
export const cityName = (c) => (EN ? CITY_EN[CITIES.indexOf(c)] || c : c);
export const cityItems = (own) => [...(own && !CITIES.includes(own) ? [own] : []), ...CITIES].map((c) => [c, cityName(c)]);
export const REASONS = { nudity: 'محتوى غير لائق', harass: 'إزعاج أو مضايقة', fake: 'حساب مزيف أو انتحال', spam: 'رسائل دعائية مزعجة', violence: 'عنف أو تهديد', minor: 'سلامة طفل', scam: 'احتيال', privacy: 'انتهاك خصوصية', wrong: 'معلومات غير صحيحة', rights: 'هذا الصوت ملكي', other: 'سبب آخر' };
export const AD_CATS = { food: 'مطاعم ومقاهٍ', shopping: 'متاجر وتسوق', travel: 'سياحة وسفر', health: 'صحة وجمال', other: 'أخرى' };
export const AD_TYPES = { story: ['قصة (Story)', 'إعلان بين البلينكسات بصيغة صورة أو فيديو'], infeed: ['إعلان داخل المحتوى', 'يظهر بين البلينكسات والمنشورات'], featured: ['إعلان مميز', 'ظهور أعلى وانتشار أكبر'], places: ['إعلان للمواقع (BLINK PLACES)', 'الترويج لموقع أو نشاط تجاري داخل خريطة بلينك'] };
export const AD_STATE = { review: 'قيد المراجعة', active: 'نشط', soon: 'مجدول', paused: 'موقوف', ended: 'منتهٍ', rejected: 'مرفوض' };
export const PLANS = { monthly: 'شهري', half: 'نصف سنوي', yearly: 'سنوي' };
const Z = [[120, 'goat'], [219, 'water'], [321, 'fish'], [420, 'ram'], [521, 'bull'], [622, 'twins'], [723, 'crab'], [823, 'lion'], [923, 'maid'], [1023, 'scales'], [1122, 'scorpion'], [1222, 'archer'], [1232, 'goat']];
export const SIGNS = { goat: 'الجدي', water: 'الدلو', fish: 'الحوت', ram: 'الحمل', bull: 'الثور', twins: 'الجوزاء', crab: 'السرطان', lion: 'الأسد', maid: 'العذراء', scales: 'الميزان', scorpion: 'العقرب', archer: 'القوس' };
export const zodiac = (b) => { const m = /^\d+-(\d+)-(\d+)$/.exec(b || ''); if (!m) return ''; const k = +m[1] * 100 + +m[2]; return Z.find(([t]) => k < t)[1]; }; // the sign's key in SIGNS
export const ageOf = (b) => { if (!b) return null; const x = new Date(b), t = new Date(); let a = t.getFullYear() - x.getFullYear(); if (t.getMonth() < x.getMonth() || (t.getMonth() === x.getMonth() && t.getDate() < x.getDate())) a--; return a; };
export function device(ua = '') { const os = /iPhone/.test(ua) ? 'آيفون' : /iPad/.test(ua) ? 'آيباد' : /Android/.test(ua) ? 'أندرويد' : /Mac OS/.test(ua) ? 'ماك' : /Windows/.test(ua) ? 'ويندوز' : /Linux/.test(ua) ? 'لينكس' : 'جهاز'; const b = /EdgA?\//.test(ua) ? 'إيدج' : /CriOS|Chrome\//.test(ua) ? 'كروم' : /FxiOS|Firefox\//.test(ua) ? 'فايرفوكس' : /Safari\//.test(ua) ? 'سفاري' : ''; return b ? `${os} · ${b}` : os; }
export const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
export const native = window.BLINK_APP; // inside the iPhone app
export const sells = !native; // Apple lets nothing be sold inside an iPhone app except through itself: until that is there, PLUS and advertising money are bought on the website only
export const buzz = (k = '') => { if (native?.tap) native.tap(k); else navigator.vibrate?.(k === 'firm' ? 12 : 8); }; // a small knock that the finger feels: firm, notch, or a light one
export const standalone = () => !!native || matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
export async function copy(s) { try { await navigator.clipboard.writeText(s); return true; } catch { const t = document.createElement('textarea'); t.value = s; document.body.append(t); t.select(); const ok = document.execCommand('copy'); t.remove(); return ok; } }
export const keep = { get(k, d) { try { const v = localStorage.getItem('bc.' + k); return v === null ? d : JSON.parse(v); } catch { return d; } }, set(k, v) { try { localStorage.setItem('bc.' + k, JSON.stringify(v)); } catch { /* private mode */ } } };
export const uid = () => Math.random().toString(36).slice(2) + Date.now().toString(36);
