const out = {}, sleep = (ms) => new Promise((r) => setTimeout(r, ms)); window.onerror = (m) => { out.error = String(m); };
const ask = (a, o, ms = 25000) => Promise.race([window.BLINK_APP.face(a, o), sleep(ms).then(() => ({ err: 'no answer' }))]);
try {
  await fetch('/__shot/f-' + PART + '0'); if (PART === 'b') { await sleep(5000); await fetch('/__shot/f-b2'); await sleep(50000); } else await sleep(2500); out.can = await ask('can');
  if (PART === 'a') { const m = await ask('make', { user: '7', name: 'ahmed' }); out.made = (m.key || '').length || m; out.list = (await ask('can')).list; const g = await ask('get', { user: '7' }); out.same = g.key ? g.key === m.key : g; out.none = await ask('get', { user: '9' }); await ask('drop', { user: '7' }); out.dropped = [await ask('get', { user: '7' }), (await ask('can')).list]; out.lock = await ask('lock', { on: true }); out.done = !out.error; }
  else { await fetch('/__shot/f-b1'); out.off = await ask('lock', { on: false }); out.done = !out.error; }
} catch (e) { out.failed = String(e && e.message || e); }
return JSON.stringify(out);
