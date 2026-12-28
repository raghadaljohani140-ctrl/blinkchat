// the voice of the character (ios/App/Voice.swift): which languages this phone hears, and that it says a sentence aloud and tells the page how far it has come
const out = {}, sleep = (ms) => new Promise((r) => setTimeout(r, ms)), until = async (f, what, ms = 60000) => { const t = Date.now(); for (;;) { const v = f(); if (v) return v; if (Date.now() - t > ms) throw new Error('waited in vain for ' + what); await sleep(60); } }; window.onerror = (m) => { out.error = String(m); };
try {
  const a = window.BLINK_APP; out.v = a.v; out.ar = await a.voice('can', { lang: 'ar-SA' }); out.en = await a.voice('can', { lang: 'en-US' }); const said = []; const was = window.blinkVoice; window.blinkVoice = (e) => { said.push({ ...e, t: Math.round(performance.now()) }); };
  for (const [lang, text] of [['ar-SA', 'هلا أحمد، فتحت لك الخريطة'], ['en-US', 'Hello, here is your map']]) { said.length = 0; const t0 = performance.now(); await a.voice('say', { lang, text, rate: 1.05, pitch: 1.2 }); await until(() => said.some((e) => e.k === 'done'), 'the end of ' + lang, 40000).catch((e) => { out['late-' + lang] = e.message; }); out['say-' + lang] = { n: said.length, kinds: [...new Set(said.map((e) => e.k))].join(), first: Math.round((said[0]?.t || 0) - t0), at: said.filter((e) => e.k === 'at').map((e) => e.i), ms: Math.round(performance.now() - t0) }; }
  window.blinkVoice = was; out.done = !out.error && out.ar.voice !== undefined;
} catch (e) { out.failed = String(e && e.message || e); }
return JSON.stringify(out);
