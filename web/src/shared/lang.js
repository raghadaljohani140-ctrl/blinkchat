// Which language this phone speaks: Arabic when it is set to Arabic, English for everybody else, or what was chosen in the settings of the app (kept on this phone). Read once, before anything is drawn:
// tools/english.mjs has put both languages into the code. The owner's panel is in Arabic only. The server hears of it by a cookie, for what it writes itself (server/lib/lang.js).
const page = typeof document === 'undefined' ? null : document, panel = !page || /^\/admin(\/|$)/.test(location.pathname);
export const phoneLang = () => (/^ar\b/i.test((page && (window.BLINK_APP?.lang || navigator.language)) || 'ar') ? 'ar' : 'en'); // the iPhone app says what the phone is set to (ios/App/WebViewController.swift)
export const chosenLang = () => { try { const v = JSON.parse(localStorage.getItem('bc.lang')); return v === 'ar' || v === 'en' ? v : ''; } catch { return ''; } };
export const LANG = panel ? 'ar' : chosenLang() || phoneLang();
export const EN = LANG === 'en';
/** The way one reads: 1 from the left to the right, -1 the other way */
export const WAY = EN ? 1 : -1;
/** What is put into an English sentence, kept apart from it when it is Arabic: a name, and the full stop after it stays after it. And the mark that ends such a name before a dot (tools/english.mjs puts both in) */
export const ISO = (v) => (typeof v === 'string' && /[\u0590-\u08ff]/.test(v) ? `\u2068${v}\u2069` : v), MARK = EN ? '\u200e' : '\u200f';
if (page) {
  page.documentElement.lang = LANG; page.documentElement.dir = EN ? 'ltr' : 'rtl';
  // the list of chats that this phone keeps for the start holds words of the server: in the other language it is fetched anew
  if (!panel) try { if ((localStorage.getItem('bc.spoke') || 'ar') !== LANG) localStorage.removeItem('bc.chats'); localStorage.setItem('bc.spoke', LANG); } catch { /* private mode */ }
  if (!panel) { page.cookie = `lang=${LANG}; path=/; max-age=31536000; samesite=lax${location.protocol === 'https:' ? '; secure' : ''}`; addEventListener('languagechange', () => { if (!chosenLang() && phoneLang() !== LANG) location.reload(); }); }
}
export function setLang(v) { try { if (v) localStorage.setItem('bc.lang', JSON.stringify(v)); else localStorage.removeItem('bc.lang'); } catch { /* private mode: for as long as the page is open */ } if ((v || phoneLang()) !== LANG) location.reload(); }
