// node tools/art/hello.mjs → server/host/hello.jpg and hello.en.jpg: the first shot that waits for everybody who signs up, in their language (server/lib/host.js)
import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module';
const require = createRequire('/opt/npm-tools/node_modules/x.js'); const { chromium } = require('playwright'), here = path.dirname(new URL(import.meta.url).pathname), root = path.join(here, '../..');
const data = (f, t) => `data:${t};base64,${fs.readFileSync(f).toString('base64')}`, font = data(path.join(here, 'baloo-bhaijaan.woff2'), 'font/woff2'), face = data(path.join(root, 'web/static/brand/b-mark-plum.svg'), 'image/svg+xml');
const SAY = { ar: ['أهلًا بك!', 'هذه أول لقطة لك في بلينك', 'تُشاهَد مرة، وتختفي', 'صوّر واحدة، وأرسلها إلى صديقك'], en: ['Welcome!', 'This is your first shot on Blink', 'Seen once, then gone', 'Take one and send it to a friend'] };
const b = await chromium.launch({ channel: 'chrome' }).catch(() => chromium.launch()), p = await b.newPage({ viewport: { width: 1080, height: 1920 } });
for (const [l, [big, sub, one, two]] of Object.entries(SAY)) {
  await p.setContent(`<html><style>@font-face{font-family:B;src:url(${font});font-weight:400 800}*{margin:0;box-sizing:border-box}body{width:1080px;height:1920px;background:#ff6a13;overflow:hidden;position:relative;font-family:B;color:#2a0f3a;text-align:center}i{position:absolute;border-radius:50%;left:50%;transform:translateX(-50%)}
    h1{position:absolute;left:0;right:0;top:${l === 'ar' ? 232 : 250}px;font-size:${l === 'ar' ? 210 : 190}px;line-height:1.35;font-weight:800}h2{position:absolute;left:0;right:0;top:532px;font-size:${l === 'ar' ? 66 : 60}px;line-height:1.3;font-weight:700}img{position:absolute;left:242px;top:728px;width:594px}
    div{position:absolute;left:130px;right:130px;top:1400px;height:277px;background:#f1e8fb;border-radius:86px 86px 86px 22px;display:grid;align-content:center;gap:4px}b{font-size:${l === 'ar' ? 70 : 64}px;line-height:1.35;font-weight:800}small{font-size:${l === 'ar' ? 45 : 42}px;line-height:1.4;font-weight:500;color:#5a4168}</style>
    <i style="width:1514px;height:1514px;top:560px;background:#ff8c43"></i><i style="width:1130px;height:1130px;top:770px;background:#ffaf7a"></i><h1 dir="auto">${big}</h1><h2 dir="auto">${sub}</h2><img src="${face}"><div><b dir="auto">${one}</b><small dir="auto">${two}</small></div></html>`);
  await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(200); const f = path.join(root, 'server/host', l === 'ar' ? 'hello.jpg' : `hello.${l}.jpg`); await p.screenshot({ path: f, type: 'jpeg', quality: 86 }); console.log(path.relative(root, f), Math.round(fs.statSync(f).size / 1024) + 'KB');
}
await b.close();
