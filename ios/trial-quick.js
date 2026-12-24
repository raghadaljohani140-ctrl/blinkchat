// Between the clips of a story: how long until there is a picture, and until the video itself, when each question costs a phone's round trip
const out = {}, $ = (q) => document.querySelector(q), sleep = (ms) => new Promise((r) => setTimeout(r, ms)), log = [], now = () => Math.round(performance.now()); window.onerror = (m) => { if (!/pointer|object can not be found/i.test(String(m))) out.error = String(m); };
const until = async (f, what, ms = 60000) => { const t = Date.now(); for (;;) { const v = f(); if (v) return v; if (Date.now() - t > ms) throw new Error('waited in vain for ' + what); await sleep(40); } };
const top = () => { const s = [...document.querySelectorAll('.layer')].pop()?.querySelector('.slot:not(.next):not(.prev)'); return s?.querySelector('.turn:not(.wait)') || s; }, no = (t) => /مقطع (\d)/.exec(t?.querySelector?.('.s-cap')?.textContent || '')?.[1] || '?';
const look = () => { const t = top(); if (!t) return 'nothing'; const v = t.querySelector('.stage video'), u = t.querySelector('.stage .under-pic'); if (v && v.readyState > 1 && !v.seeking) return 'video'; return u && u.complete && u.naturalWidth ? 'picture' : 'empty'; };
try {
  await until(() => $('.tabbar'), 'the row'); document.querySelector('.tabbar [aria-label="البلينكسات"]').click(); const b = await until(() => [...document.querySelectorAll('.page.on .bubble')].find((x) => x.textContent.includes('سريع')), 'the bubble'); await sleep(6000);
  const f = () => { const x = no(top()) + look(), l = log.at(-1); if (!l || l[1] !== x) log.push([now(), x]); requestAnimationFrame(f); }; f(); for (const k of ['playing', 'loadeddata', 'error']) document.addEventListener(k, (e) => { const t = e.target.closest?.('.turn, .slot'); if (t) log.push([now(), k + ' of ' + no(t)]); }, true);
  const marks = [], mark = async (was) => { const t = now(); await until(() => top() && no(top()) !== was, 'another clip', 20000); await until(() => look() !== 'empty' && look() !== 'nothing' && no(top()) !== '?', 'a picture', 20000); const pic = now() - t; await until(() => look() === 'video', 'the video', 30000); marks.push([no(top()), pic, now() - t]); };
  log.push([now(), 'open']); b.click(); await sleep(60); await mark(); out.marks = marks;
  for (let i = 0; i < 4; i++) {
    const n = no(top()), v = top()?.querySelector('.stage video'); if (v) { v.loop = true; } const t = Date.now(); await until(() => Date.now() - t > 7000 || [...document.querySelectorAll('.turn.wait .stage video')].some((x) => no(x.closest('.turn')) === String(+n + 1) && x.readyState > 2 && x.paused && !x.seeking), 'the next one', 9000); await sleep(400);
    const z = top()?.querySelector('.tapzone'); if (!z || no(top()) !== n) { log.push([now(), 'went on by itself']); continue; } const r = z.getBoundingClientRect(), o = { bubbles: true, cancelable: true, pointerId: 9, pointerType: 'touch', isPrimary: true, clientX: r.x + r.width * 0.25, clientY: r.y + r.height * 0.6 };
    log.push([now(), 'touch']); const m = mark(n); z.dispatchEvent(new PointerEvent('pointerdown', o)); z.dispatchEvent(new PointerEvent('pointerup', o)); await m;
  }
  out.videos = document.querySelectorAll('video').length; out.seen = await (await fetch('/__seen')).json(); out.done = true;
} catch (e) { out.failed = String(e && e.message || e); await fetch('/__shot/q9'); }
const t0 = log[0]?.[0] || 0; out.log = log.map(([t, x]) => [t - t0, x]); return JSON.stringify(out);
