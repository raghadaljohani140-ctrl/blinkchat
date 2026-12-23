// in the web app that lies on the home screen: how big is the page said to be, and what is really painted
(async () => {
  if (!navigator.standalone) return; const wait = (ms) => new Promise((r) => setTimeout(r, ms)), note = (o) => fetch('/__note', { method: 'POST', body: JSON.stringify(o) }).catch(() => {}), R = document.documentElement;
  const px = (h) => { const e = document.createElement('i'); e.style.cssText = `position:absolute;visibility:hidden;width:1px;height:${h}`; document.body.append(e); const r = e.getBoundingClientRect().height; e.remove(); return Math.round(r * 10) / 10; };
  const look = (name) => { const b = document.querySelector('.tabbar')?.getBoundingClientRect(), r = document.getElementById('root').getBoundingClientRect(); return { name, screen: screen.height, inner: innerHeight, outer: outerHeight, vv: [visualViewport.height, visualViewport.offsetTop], client: R.clientHeight, vh: px('100vh'), svh: px('100svh'), lvh: px('100lvh'), dvh: px('100dvh'), pc: px('100%'), sat: px('env(safe-area-inset-top)'), sab: px('env(safe-area-inset-bottom)'), h: R.style.getPropertyValue('--h'), hh: R.style.getPropertyValue('--hh'), root: [r.top, r.bottom], bar: b && [b.top, b.bottom], all: document.scrollingElement.scrollHeight, y: scrollY, lens: R.className }; };
  const shot = async (n) => { await note(look(n)); await fetch('/__shot/' + n); }; await note(look('at once')); await wait(7000); document.querySelector('[aria-label="اكسبلور"]')?.click(); await wait(2500); await shot('d0-as-it-is');
  const st = document.createElement('style'); document.head.append(st); const WAYS = {
    'd1-min-height': 'html { min-height: calc(100% + env(safe-area-inset-top)); }',
    'd2-min-height-free': 'html { min-height: calc(100% + env(safe-area-inset-top)); overflow: visible !important; }',
    'd3-100vh': 'html, body { height: 100vh !important; }',
    'd4-body-not-fixed': 'html { height: 100vh !important; overflow: visible !important; } body { position: static !important; height: 100vh !important; overflow: visible !important; }',
    'd5-lvh-all': 'html { height: 100lvh !important; min-height: calc(100% + env(safe-area-inset-top)); overflow: visible !important; } body { position: static !important; min-height: 100lvh; overflow: visible !important; }',
    'd6-absolute': 'html { height: calc(100% + env(safe-area-inset-top)) !important; } body { position: absolute !important; inset: 0 0 auto 0 !important; height: 100% !important; } #root { position: absolute !important; }',
  };
  for (const [n, css] of Object.entries(WAYS)) { st.textContent = css; await wait(900); dispatchEvent(new Event('resize')); await wait(900); await shot(n); }
  st.textContent = ''; await wait(600); await shot('d9-back'); await fetch('/__finish');
})();
