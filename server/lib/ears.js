// What was meant, when a phone wrote down something that only sounds like it: «ظهري» for «ظهوري», «نقطة» for «نكتة», «بلنق» for «بلينك». Used by the phone (web/src/app/orders.js) and by the server (mind.js).
const CLASS = { ظ: 'ز', ض: 'ز', ذ: 'ز', ز: 'ز', ط: 'ت', ت: 'ت', ث: 'س', ص: 'س', س: 'س', ش: 'ش', ق: 'ك', ك: 'ك', ج: 'ك', غ: 'ك', چ: 'ك', گ: 'ك', ح: 'ه', ه: 'ه', خ: 'خ', ة: 'ه', ب: 'ب', پ: 'ب', ف: 'ف', ڤ: 'ف' }, SOFT = new Set('اويىأإآءئؤٱع');
const core = (w) => { let c = String(w).replace(/[\u064b-\u065f\u0670\u0640]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه'); if (c.length > 4) c = c.replace(/^(?:وال|بال|فال|كال|لل|ال)(?=..)/, ''); return c; };
/** a word as its strong letters alone, those that sound alike made one */
export const bones = (w) => { const c = core(w); let o = ''; for (const x of c) { if (SOFT.has(x)) continue; const y = CLASS[x] || x; if (y !== o.at(-1)) o += y; } return o.length > 2 && o.endsWith('ه') ? o.slice(0, -1) : o; };
const near = (w) => [...core(w)].map((x) => CLASS[x] || x).join('');
/** how many letters have to be changed; more than `far` is all the same */
export function apart(a, b, far = 3) { if (Math.abs(a.length - b.length) > far) return far + 1; let p = Array.from({ length: b.length + 1 }, (_, i) => i); for (let i = 1; i <= a.length; i++) { const q = [i]; for (let j = 1; j <= b.length; j++) q[j] = Math.min(p[j] + 1, q[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); p = q; } return p[b.length]; }
/** the words of the app: whoever listens is told them, and hears them better */
export const WORDS = 'بلينك|البلينكسات|بلينكستي|توب عشرة|لمّة|الخريطة|المحادثات|الكاميرا|الإشعارات|الإعدادات|أصدقائي|أعز الأصدقاء|الذكريات|ملفي|سيف|قمر|نادي قمر|نادي سيف|فعّل ظهوري على الخريطة|أظهرني على الخريطة|أخفِ موقعي|الوضع الداكن|الوضع الفاتح|نكتة|لغز|قصة|معلومة|مسابقة|تحدي|وش أطبخ|وحدة ثانية|ما أدري|مين متصل|مين أرسل لي|كم الساعة|ارقص|اتصل على|اكتب لـ'.split('|');
/** a list of words one listens for → a function that gives the one a heard word may have been, or nothing */
export function ears(words) {
  const l = [...new Set(words.flatMap((s) => String(s).split(/\s+/)).map(core))].filter((w) => w.length > 2).map((w) => ({ w, b: bones(w), n: near(w) })), own = new Set(l.map((x) => x.w));
  return (heard) => { const c = core(heard); if (c.length < 3 || own.has(c)) return ''; const b = bones(c), n = near(c); let best = null; for (const x of l) { const d = apart(n, x.n, 2), same = b.length > 1 && b === x.b, v = same ? d * 0.5 : d <= (x.w.length > 6 ? 2 : x.w.length > 3 ? 1 : 0) && b[0] === x.b[0] ? d : 9; if (v < 3 && (!best || v < best.v)) best = { v, w: x.w }; } return best?.w || ''; };
}
