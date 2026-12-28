// the character at the head of a page: whether this phone's graphics can bend it, whether it walks, and rests against its car
const out = {}, $ = (q) => document.querySelector(q), sleep = (ms) => new Promise((r) => setTimeout(r, ms)), shot = (n) => fetch('/__shot/' + n);
const until = async (f, what, ms = 60000) => { const t = Date.now(); for (;;) { const v = f(); if (v) return v; if (Date.now() - t > ms) throw new Error('waited in vain for ' + what); await sleep(60); } }; window.onerror = (m) => { out.error = String(m); };
const at = () => { const m = new DOMMatrix(getComputedStyle($('.ualive canvas')).transform); return Math.round(m.e); };
try {
  { const c = document.createElement('canvas'), g = c.getContext('webgl'); out.gl = !!g; out.gpu = g && g.getParameter(g.VERSION); out.high = g && g.getShaderPrecisionFormat(g.FRAGMENT_SHADER, g.HIGH_FLOAT).precision; g?.getExtension('WEBGL_lose_context')?.loseContext(); }
  (await until(() => $('.mebtn'), 'my picture', 90000)).click(); await until(() => $('.uhead .ufig'), 'the character'); const t0 = performance.now(); await until(() => $('.ualive[data-on]'), 'its first step', 20000); out.after = Math.round(performance.now() - t0); await sleep(700); await shot('w1-start');
  const a = at(); await until(() => Math.abs(at() - a) > 24, 'a walk', 20000); await shot('w2-walk'); await until(() => $('.uthing').dataset.hi !== undefined, 'the car', 30000); await sleep(350); await shot('w3-lean'); await sleep(900); await shot('w4-lean'); out.from = a; out.to = at();
  let n = 0, t = performance.now(); await new Promise((ok) => { const f = () => { n++; performance.now() - t < 2000 ? requestAnimationFrame(f) : ok(); }; f(); }); out.fps = Math.round(n / 2); $('.screen.me').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); const b = at(); await until(() => Math.abs(at() - b) > 14, 'its getting up', 20000); await shot('w5-up'); out.done = !out.error;
} catch (e) { out.failed = String(e && e.message || e); out.on = !!$('.ualive[data-on]'); await shot('w9-failed').catch(() => {}); }
return JSON.stringify(out);
