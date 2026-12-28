// Saif and Qamar on the page where one talks (web/src/app/pair.js): how long until they stand there, how smoothly they move, and what they look like on this phone
const out = {}, $ = (q) => document.querySelector(q), sleep = (ms) => new Promise((r) => setTimeout(r, ms)), shot = (n) => fetch('/__shot/' + n);
const until = async (f, what, ms = 60000) => { const t = Date.now(); for (;;) { const v = f(); if (v) return v; if (Date.now() - t > ms) throw new Error('waited in vain for ' + what); await sleep(30); } }; window.onerror = (m) => { out.error = String(m); };
const fps = () => new Promise((ok) => { let n = 0; const t = performance.now(), f = () => { n++; performance.now() - t < 2000 ? requestAnimationFrame(f) : ok(Math.round(n / 2)); }; f(); });
try {
  const a = window.BLINK_APP, v = a.voice; try { a.voice = (x, o) => (x === 'hear' ? new Promise(() => {}) : v(x, o)); } catch (e) { out.fixed = String(e); } // it would ask for the microphone, and the question would stand over the pictures
  const t = performance.now(); await until(() => $('.bud'), 'the circle', 120000); out.circle = Math.round(performance.now() - t); await sleep(500); await shot('p0-circle');
  for (const [i, who] of [[0, 'saif'], [1, 'qamar']]) {
    const t0 = performance.now(); if (!i) $('.bud').click(); else { const was = $('.budbody canvas'); document.querySelectorAll('.budwho button')[1].click(); await until(() => $('.budbody canvas') && $('.budbody canvas') !== was, 'the other one'); }
    await until(() => $('.budbody canvas[data-on]'), who, 60000); out[who] = Math.round(performance.now() - t0); const c = $('.budbody canvas'); out[who + 'Size'] = `${c.width}x${c.height}`; await sleep(1000); await shot(`p1-${who}`); out[who + 'Fps'] = await fps(); await sleep(900); await shot(`p2-${who}`);
    const b = [...document.querySelectorAll('.budchips button')].find((x) => x.textContent.includes('ارقص')); if (b) { b.click(); await sleep(1500); await shot(`p3-${who}-dance`); out[who + 'Dance'] = await fps(); await sleep(6500); }
  }
  out.done = !out.error;
} catch (e) { out.failed = String(e && e.message || e); await shot('p9-failed').catch(() => {}); }
return JSON.stringify(out);
