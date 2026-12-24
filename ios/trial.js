// The steps that the app walks through on the simulator; whatever goes wrong comes back as text (see Trial in WebViewController.swift)
const out = {}, $ = (q) => document.querySelector(q), sleep = (ms) => new Promise((r) => setTimeout(r, ms)), shot = (n) => fetch('/__shot/' + n).then((r) => r.text());
const until = async (f, what, ms = 20000) => { const t = Date.now(); for (;;) { const v = f(); if (v) return v; if (Date.now() - t > ms) throw new Error('waited in vain for ' + what); await sleep(60); } };
const press = async (e, ms = 0) => { const r = e.getBoundingClientRect(), o = { bubbles: true, cancelable: true, pointerId: 7, pointerType: 'touch', isPrimary: true, clientX: r.x + r.width / 2, clientY: r.y + r.height / 2 }; e.dispatchEvent(new PointerEvent('pointerdown', o)); if (ms) await sleep(ms); e.dispatchEvent(new PointerEvent('pointerup', o)); };
const by = (l) => document.querySelector(`[aria-label="${l}"]`); window.onerror = (m) => { out.error = String(m); };
try {
  await shot('0-start');
  out.app = Object.keys(window.BLINK_APP).join(','); out.path = location.pathname; out.size = [innerWidth, innerHeight, screen.height].join('x'); out.sat = getComputedStyle(document.documentElement).getPropertyValue('--h');
  (await until(() => $('.tabbar') && by('الكاميرا'), 'the row of sections', 90000)).click(); const go = await until(() => $('.shutter:not([disabled])'), 'the shutter', 90000); out.lens = document.documentElement.className; const b = $('.cam .stage').getBoundingClientRect(); out.stage = [b.x, b.y, b.width, b.height].map(Math.round).join(','); await sleep(500); await shot('1-camera');
  by('فلاتر').click(); await sleep(300); [...document.querySelectorAll('.cam .chip')].find((x) => /أسود/.test(x.textContent)).click(); await sleep(600); await shot('2-filter'); [...document.querySelectorAll('.cam .chip')][0].click(); by('فلاتر').click();
  let t = performance.now(); await press(go); await until(() => $('.sendbtn'), 'the editor'); out.photoMs = Math.round(performance.now() - t); await sleep(700); await shot('3-editor'); out.lensAfter = document.documentElement.className;
  by('رجوع').click(); await until(() => $('.shutter:not([disabled])'), 'the shutter again'); await sleep(400);
  t = performance.now(); await press($('.shutter'), 1500); const v = await until(() => $('.ed video'), 'the video', 120000); out.videoMs = Math.round(performance.now() - t); await sleep(1500); out.video = [v.videoWidth, v.videoHeight, Math.round(v.duration * 10) / 10, v.error?.message || 'ok'].join(' '); await shot('4-video'); by('رجوع').click(); await sleep(600);
  by('البلينكسات').click(); await sleep(2500); out.lensTab = document.documentElement.className; await shot('5-blinks'); const c = $('.scard, .bubble:nth-child(3)'); if (c) { c.click(); await sleep(2500); await shot('6-story'); by('إغلاق')?.click(); await sleep(700); }
  by('المحادثات').click(); await sleep(1500); await shot('7-chats'); by('الكاميرا').click(); await sleep(1200); await shot('8-camera-again'); out.done = true;
} catch (e) { out.failed = String(e && e.message || e); await shot('9-failed').catch(() => {}); }
return JSON.stringify(out);
