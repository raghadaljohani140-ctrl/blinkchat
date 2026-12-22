// node tools/art/make.mjs [names…] → server/demo/*.jpg (sample content) and web/static/art/*.jpg (backgrounds used by the app)
import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module';
const require = createRequire('/opt/npm-tools/node_modules/x.js'); const { chromium } = require('playwright');
const here = path.dirname(new URL(import.meta.url).pathname), root = path.join(here, '../..');
const demo = path.join(root, 'server/demo'), art = path.join(root, 'web/static/art'); fs.mkdirSync(demo, { recursive: true }); fs.mkdirSync(art, { recursive: true });
const P = [1080, 1920], jobs = [['arch', P, 7], ['palms', P, 21], ['city', P, 5], ['dunes', P, 11], ['camp', P, 3], ['sea', P, 9], ['falcon', P, 14], ['canyon', P, 6], ['camel', P, 8], ['moon', P, 12], ['coffee', P, 4], ['iced', P, 15], ['resort', [1440, 1080], 10], ['glasses', [1440, 1080], 2], ['bags', [1440, 1080], 13], ['gym', [1440, 1080], 16], ['burger', [1440, 1080], 17], ['car', P, 18], ['phone', P, 19]];
const only = process.argv.slice(2), b = await chromium.launch({ channel: 'chrome' }).catch(() => chromium.launch()), p = await b.newPage();
await p.addScriptTag({ path: path.join(here, 'scenes.js') });
const logo = 'data:image/svg+xml;base64,' + fs.readFileSync(path.join(root, 'web/static/brand/b-mark.svg')).toString('base64');
const save = (f, d) => { fs.writeFileSync(f, Buffer.from(d.split(',')[1], 'base64')); console.log(path.relative(root, f), Math.round(fs.statSync(f).size / 1024) + 'KB'); };
for (const [n, [w, h], s] of jobs) if (!only.length || only.includes(n)) {
  save(path.join(demo, n + '.jpg'), await p.evaluate(([n, w, h, s, l]) => shoot(n, w, h, s, 0.8, l), [n, w, h, s, n === 'iced' ? logo : null]));
  save(path.join(demo, n + '.t.jpg'), await p.evaluate(async ([n, w, h, s, l]) => { const c = await draw(n, w, h, s, l), t = document.createElement('canvas'), k = 480 / Math.max(w, h) * (h > w ? 1.25 : 1); t.width = Math.round(w * k); t.height = Math.round(h * k); const x = t.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(c, 0, 0, t.width, t.height); return t.toDataURL('image/jpeg', 0.78); }, [n, w, h, s, n === 'iced' ? logo : null]));
}
if (!only.length || only.includes('cover')) { save(path.join(art, 'cover.jpg'), await p.evaluate(() => shoot('cover', 1280, 560, 22, 0.82))); }
if (!only.length || only.includes('banner')) { save(path.join(art, 'banner.jpg'), await p.evaluate(async () => { const c = await draw('arch', 1100, 1500, 31), t = document.createElement('canvas'); t.width = 1100; t.height = 460; t.getContext('2d').drawImage(c, 0, 640, 1100, 460, 0, 0, 1100, 460); return t.toDataURL('image/jpeg', 0.82); })); }
await b.close();
