// «بلينك» goes on by itself: through the smooth scrolling and the snapping of a real iPhone page
const out = {}, $ = (q) => document.querySelector(q), sleep = (ms) => new Promise((r) => setTimeout(r, ms)), shot = (n) => fetch('/__shot/' + n);
const until = async (f, what, ms = 60000) => { const t = Date.now(); for (;;) { const v = f(); if (v) return v; if (Date.now() - t > ms) throw new Error('waited in vain for ' + what); await sleep(80); } }; window.onerror = (m) => { out.error = String(m); };
try {
  (await until(() => $('[aria-label="الأقسام"] [aria-label="بلينك"]'), 'the row of sections', 90000)).click(); await until(() => $('.fslide:not([inert]) .f-name'), 'the first clip'); await sleep(1500);
  const b = $('.feed'), cur = () => $('.fslide:not([inert])'), film = () => cur()?.querySelector('video'), log = []; let last = -1, t0 = performance.now(), sound = 0; out.high = b.getBoundingClientRect().height;
  while (performance.now() - t0 < 75000 && log.length < 9) { const a = b.scrollTop / b.clientHeight, i = Math.round(a); if (i !== last && Math.abs(a - i) < 0.004) { last = i; const v = film(); log.push([i, Math.round((performance.now() - t0) / 100) / 10, v ? `film ${Math.round((v.duration || 0) * 10) / 10}` : 'picture', cur().querySelector('.f-cap')?.classList.contains('ad') ? 'ad' : '']); if (log.length === 3) shot('o1-third'); } const v = film(); if (v && !v.paused && !v.muted && v.currentTime > 0.3) sound++; await sleep(50); }
  out.log = log; out.sound = sound > 10; out.moves = log.length - 1;
  // a menu over it: it stays
  const at = last; cur().querySelector('[aria-label="خيارات"]').click(); await until(() => $('.sheet .menu'), 'the menu'); await sleep(9000); out.stays = Math.round(b.scrollTop / b.clientHeight) === at; const v = film(); out.round = v ? !v.paused : 'picture'; [...document.querySelectorAll('.menu .btn')].pop().click(); await until(() => Math.round(b.scrollTop / b.clientHeight) > at, 'the next one after the menu', 30000); await sleep(900); const g = (b.scrollTop / b.clientHeight) % 1; out.rests = g < 0.004 || g > 0.996; await shot('o2-after');
  out.done = out.moves >= 4 && out.stays && out.rests && !out.error;
} catch (e) { out.failed = String(e && e.message || e); await shot('o9-failed').catch(() => {}); }
return JSON.stringify(out);
