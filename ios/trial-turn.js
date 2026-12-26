// Turning the camera round on the simulator, whose made-up camera is as slow as a real one then (Camera.swift): what lies over it meanwhile, and the zoom
const out = {}, $ = (q) => document.querySelector(q), sleep = (ms) => new Promise((r) => setTimeout(r, ms)), shot = (n) => fetch('/__shot/' + n).then((r) => r.text()), by = (l) => document.querySelector(`.page.on .cam [aria-label="${l}"]`);
const until = async (f, what, ms = 60000) => { const t = Date.now(); for (;;) { const v = f(); if (v) return v; if (Date.now() - t > ms) throw new Error('waited in vain for ' + what); await sleep(40); } }; window.onerror = (m) => { out.error = String(m); };
try {
  (await until(() => $('.tabbar [aria-label="الكاميرا"]'), 'the row of sections')).click(); await until(() => $('.page.on .fc-row .on:not([disabled]), .page.on .shutter:not([disabled])') && document.documentElement.classList.contains('lens'), 'the camera'); await sleep(700); await shot('t0-front'); out.front = !$('.zooms');
  by('قلب الكاميرا').click(); await until(() => $('.camblur'), 'the blur'); out.over = true; await shot('t1-turning'); let t = performance.now(); await until(() => !$('.camblur'), 'the other camera'); out.waited = Math.round(performance.now() - t); await sleep(4000); await shot('t2-back'); out.zooms = $('.zooms')?.innerText.replace(/\s+/g, ' ');
  $('.zooms button').click(); await sleep(700); out.wide = $('.zooms')?.innerText.replace(/\s+/g, ' '); by('فلاتر').click(); await sleep(600); await shot('t3-colours'); by('فلاتر').click();
  by('قلب الكاميرا').click(); await sleep(300); await until(() => !$('.camblur'), 'the first camera again'); await sleep(4000); await shot('t4-front'); out.again = !$('.zooms'); out.done = out.front && out.over && out.again && /1x/.test(out.zooms);
} catch (e) { out.failed = String(e && e.message || e); await shot('t9-failed').catch(() => {}); }
return JSON.stringify(out);
