// The app speaks as the phone does. build.sh runs this once on a phone in English and once on one in Arabic: what the page is told, what it shows, and what iOS asks by itself
const out = {}, $ = (q) => document.querySelector(q), sleep = (ms) => new Promise((r) => setTimeout(r, ms)), shot = (n) => fetch('/__shot/' + n), app = (m) => window.webkit.messageHandlers.blink.postMessage({ t: 'trial', id: 0, ...m });
const until = async (f, what, ms = 60000) => { const t = Date.now(); for (;;) { const v = f(); if (v) return v; if (Date.now() - t > ms) throw new Error('waited in vain for ' + what); await sleep(80); } }; window.onerror = (m) => { out.error = String(m); };
try {
  const root = document.documentElement, L = root.lang; out.told = window.BLINK_APP.lang; out.web = navigator.language; out.page = L + ' ' + root.dir; await until(() => $('.tabbar'), 'the app', 90000); await sleep(1500); app({ link: '/chats' }); await until(() => $('.page.on .crow'), 'the chats'); await sleep(900); out.words = [...document.querySelectorAll('.page.on .tabhead .seg button')].map((x) => x.textContent); await shot(`y-${L}-chats`);
  app({ link: '/contacts' }); await until(() => $('.bookask, .bookw, .book .prow'), 'the page about the address book'); await sleep(900); window.BLINK_APP.book('ask'); await sleep(3000); await shot(`y-${L}-ask`); // iOS asks now
  out.done = out.told.slice(0, 2) === L && root.dir === (L === 'ar' ? 'rtl' : 'ltr') && /[\u0600-\u06ff]/.test(out.words.join('')) === (L === 'ar') && !out.error;
} catch (e) { out.failed = String(e && e.message || e); await shot('y-failed').catch(() => {}); }
return JSON.stringify(out);
