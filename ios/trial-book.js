// The phone's address book (Book.swift, web/src/app/contacts.jsx): refused, the page says what to open; let in, it shows who is here and whom to invite
const out = {}, $ = (q) => document.querySelector(q), all = (q) => [...document.querySelectorAll(q)], sleep = (ms) => new Promise((r) => setTimeout(r, ms)), shot = (n) => fetch('/__shot/' + n), app = (m) => window.webkit.messageHandlers.blink.postMessage({ t: 'trial', id: 0, ...m });
const until = async (f, what, ms = 60000) => { const t = Date.now(); for (;;) { const v = f(); if (v) return v; if (Date.now() - t > ms) throw new Error('waited in vain for ' + what); await sleep(80); } }; window.onerror = (m) => { out.error = String(m); };
try {
  out.may = (await window.BLINK_APP.book('may')).may; app({ link: '/contacts' }); await until(() => $('.bookw, .bookask, .book .prow'), 'the page'); await sleep(900);
  if (out.may !== 'all') { const r = await window.BLINK_APP.book('read'); out.read = r.list?.length; await shot('b1-refused'); out.done = out.may === 'no' && out.read === 0 && !!$('.bookw') && !out.error; return JSON.stringify(out); }
  const r = await window.BLINK_APP.book('read'); out.read = r.list.length; out.sample = r.list.filter((x) => /سارة|خالد|الصيدلية/.test(x.n)); const g = () => all('.book .group').map((x) => [...x.querySelectorAll('.prow-t b')].map((y) => y.textContent.trim())); out.rows = g(); await shot('b2-list');
  all('.book .group')[0].querySelector('.btn').click(); await until(() => /انرسل الطلب|تمت الإضافة/.test($('.book .group').textContent), 'the request'); all('.book .group')[1].querySelector('.btn').click(); await until(() => $('.sheet .menu'), 'the ways to invite'); await sleep(500); await shot('b3-invite');
  const t = await window.BLINK_APP.book('text', { to: [], body: '' }); out.text = t; // a simulator cannot send one: it has to say so
  out.done = out.rows[0].join() === 'سارة' && out.rows[1].includes('خالد') && out.rows[1].includes('أبو فهد') && !out.rows[1].includes('الصيدلية') && t.cannot === true && !out.error;
} catch (e) { out.failed = String(e && e.message || e); await shot('b9-failed').catch(() => {}); }
return JSON.stringify(out);
