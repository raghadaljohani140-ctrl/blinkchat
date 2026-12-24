// What only the app can do, on the simulator: it says when the screen is pictured, it opens a link that was touched outside, and it plays a clip that lives in a
// store at another address (as with R2)
const out = {}, $ = (q) => document.querySelector(q), sleep = (ms) => new Promise((r) => setTimeout(r, ms)), app = (m) => window.webkit.messageHandlers.blink.postMessage({ t: 'trial', id: 0, ...m }), store = () => fetch('/__store').then((r) => r.json());
const until = async (f, what, ms = 60000) => { const t = Date.now(); for (;;) { const v = f(); if (v) return v; if (Date.now() - t > ms) throw new Error('waited in vain for ' + what); await sleep(80); } }, shot = async (n) => { await sleep(1500); await fetch('/__shot/' + n); }; window.onerror = (m) => { out.error = String(m); };
try {
  out.v = window.BLINK_APP.v; out.team = window.BLINK_APP.team; const l = (await (await fetch('/api/chats')).json()).list.find((c) => c.kind === 'dm' && c.friend && c.user.username !== 'blinkchat'); out.with = l.user.username;
  app({ link: '/c/' + l.id }); await until(() => $('.chat .cin textarea'), 'the chat, opened by a link'); await sleep(800); app({ do: 'picture' }); await until(() => /📸/.test($('.msgs')?.textContent || ''), 'the line about the picture'); out.line = [...document.querySelectorAll('.msgs *')].map((x) => x.textContent).filter((x) => /^📸/.test(x)).pop(); await shot('p1-pictured');
  app({ link: '/u/' + l.user.username }); await until(() => [...document.querySelectorAll('.layer:not(.under)')].pop()?.textContent.includes(l.user.name), 'the person'); await shot('p2-link');
  const s = await store(); out.there = s.there; out.far = !!$('meta[name=far]'); app({ link: '/s/' + s.clip }); const v = await until(() => [...document.querySelectorAll('.layer:not(.under) .stage video')].pop(), 'the clip'); await until(() => v.currentTime > 0.5 || v.error, 'it to play'); out.plays = [v.videoWidth, v.videoHeight, v.error?.message || 'ok'].join(' '); out.asked = (await store()).asked.slice(0, 5); await shot('p3-store');
  out.done = !!out.line && out.far && out.there && !v.error && out.asked.length > 0;
} catch (e) { out.failed = String(e && e.message || e); await shot('p9-failed').catch(() => {}); }
return JSON.stringify(out);
