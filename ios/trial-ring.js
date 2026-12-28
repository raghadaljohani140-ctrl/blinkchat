// the circle of the camera on the card of a gathering: is it whole on an iPhone?
const out = {}, $ = (q) => document.querySelector(q), sleep = (ms) => new Promise((r) => setTimeout(r, ms)), shot = (n) => fetch('/__shot/' + n);
const until = async (f, what, ms = 60000) => { const t = Date.now(); for (;;) { const v = f(); if (v) return v; if (Date.now() - t > ms) throw new Error('waited in vain for ' + what); await sleep(30); } }; window.onerror = (m) => { out.error = String(m); };
try {
  await fetch('/api/lamma', { method: 'POST', headers: { 'content-type': 'application/json', 'x-blink': '1' }, body: JSON.stringify({ name: 'تجهيز الديكور', opens: Date.now() + 6.48 * 3600e3 }) }).then((r) => { out.made = r.status; });
  const st = document.createElement('style'); document.head.append(st); st.textContent = '.bud{display:none!important}'; (await until(() => $('.tabbar button[aria-label="لمّة"]'), 'the bar', 120000)).click(); await until(() => $('.lamc-c'), 'the card'); await sleep(2500); await shot('r0-now');
  const E = '.lamc-e.nap{animation:doze 4.2s ease-in-out infinite!important}'; st.textContent = '.bud{display:none!important}' + E + '.lamc-c{z-index:auto!important;transform:none!important}'; await sleep(2500); await shot('r1-as-it-was'); st.textContent = '.bud{display:none!important}' + E; await sleep(2500); await shot('r2-breathing-own-layer'); out.done = true;
} catch (e) { out.failed = String(e && e.message || e); }
return JSON.stringify(out);
