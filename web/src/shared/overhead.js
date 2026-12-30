import { native } from './util.js';
// the clock and battery of the iPhone app: white on dark headers and on pictures, dark on light pages. What counts is the topmost thing that covers
export function clock() {
  if (!native?.bar) return;
  const lit = (e) => { if (/^(IMG|VIDEO|CANVAS)$/.test(e.tagName)) return 0; const s = getComputedStyle(e), m = /rgba?\(([\d.]+), ([\d.]+), ([\d.]+)(?:, ([\d.]+))?\)/.exec(s.backgroundImage.includes('gradient') ? s.backgroundImage : s.backgroundColor); return m && (m[4] === undefined || +m[4] > 0.6) ? +m[1] * 0.3 + +m[2] * 0.59 + +m[3] * 0.11 : null; };
  let v = null; for (const e of document.elementsFromPoint(window.innerWidth * 0.3, 6)) { v = lit(e); if (v !== null) break; } native.bar(v === null || v < 140);
}
