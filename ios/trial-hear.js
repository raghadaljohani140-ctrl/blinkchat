// whether the ear of the app opens and closes without a word being said (ios/App/Voice.swift)
const out = {}, sleep = (ms) => new Promise((r) => setTimeout(r, ms)); window.onerror = (m) => { out.error = String(m); };
try {
  const a = window.BLINK_APP; await sleep(3000); const got = []; window.blinkVoice = (e) => got.push(e); out.can = await a.voice('can', { lang: 'ar-SA' });
  for (const n of [1, 2]) { got.length = 0; const t = performance.now(), r = await Promise.race([a.voice('hear', { lang: 'ar-SA', words: ['بلينك', 'الخريطة'] }), sleep(12000).then(() => ({ err: 'no answer' }))]); out['open' + n] = { ...r, ms: Math.round(performance.now() - t) }; await fetch('/__shot/h' + n); await sleep(2500); out['levels' + n] = got.filter((e) => e.k === 'level').length; const t1 = performance.now(); a.voice('enough'); while (!got.some((e) => e.k === 'end') && performance.now() - t1 < 6000) await sleep(50); out['end' + n] = { ms: Math.round(performance.now() - t1), e: got.find((e) => e.k === 'end') || null }; await sleep(600); }
  { got.length = 0; const r = await Promise.race([a.voice('hear', { lang: 'ar-SA', words: [], raw: true }), sleep(12000).then(() => ({ err: 'no answer' }))]); await sleep(1800); a.voice('enough'); const t2 = performance.now(); while (!got.some((e) => e.k === 'end') && performance.now() - t2 < 4000) await sleep(50); const e = got.find((x) => x.k === 'end'); out.raw = { ...r, ms: Math.round(performance.now() - t2), keys: e && Object.keys(e).join(), pcm: (e?.pcm || '').length }; await sleep(500); }
  await a.voice('hear', { lang: 'ar-SA', words: [] }); await sleep(400); await a.voice('stop'); await sleep(400); out.done = !out.error;
} catch (e) { out.failed = String(e && e.message || e); }
return JSON.stringify(out);
