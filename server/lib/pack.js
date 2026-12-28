// What Saif and Qamar have by heart (lib/bank.js, and lines.json: what the phone says by itself). A voice of the company speaks each sentence once (lib/tongue.js), it lies here (data/voice/<voice>/…) and is played for everybody
// from then on, also when the subscription is over and the key is gone. Nothing in here is ever thrown away: another voice has a folder of its own.
import fs from 'node:fs';
import path from 'node:path';
import { cfg } from '../config.js';
import { log, sha } from './util.js';
import { S, save } from './settings.js';
import { fine, left } from './tongue.js';
import { bankLines, form, forms } from './bank.js';
import { GREETS } from './called.js';
import { NUMBERS } from './sums.js';
import { favourites } from './recall.js';

const DIR = path.join(cfg.dataDir, 'voice'), PHONE = JSON.parse(fs.readFileSync(new URL('./lines.json', import.meta.url), 'utf8')), TYPE = { mp3: 'audio/mpeg', law: 'application/octet-stream' };
const name = (t) => sha(t).slice(0, 24), good = (v) => /^[\w-]{4,80}$/.test(v || ''), shelves = new Map();
const shelf = (v) => { if (!good(v)) return new Map(); if (!shelves.has(v)) { const m = new Map(); try { for (const f of fs.readdirSync(path.join(DIR, v))) { const [n, e] = f.split('.'); if (TYPE[e]) m.set(n, e); } } catch { /* nothing spoken yet */ } shelves.set(v, m); } return shelves.get(v); };
export const voiceOf = (her) => { const t = S().tongue; return her ? t.her || t.him : t.him || t.her; };
/** is there anything to hear? */
export const packed = () => S().tongue.on && [false, true].some((h) => shelf(voiceOf(h)).size > 0);
export const knows = (text, her) => shelf(voiceOf(her)).has(name(text));
/** a sentence as sound, if it has been spoken: { file, type } */
export function heard(text, her) { const v = voiceOf(her), n = name(text), e = shelf(v).get(n); return e ? { file: path.join(DIR, v, `${n}.${e}`), type: TYPE[e] } : null; }

/** has it spoken and keeps it */
const coming = new Map();
export function put(text, her) {
  const v = voiceOf(her), n = name(text), k = v + n; if (!good(v)) return Promise.reject(new Error('no voice')); if (coming.has(k)) return coming.get(k);
  const p = (async () => { let o = await fine(text, v); if (odd(text, o)) { const x = await fine(text, v).catch(() => null); if (x && !odd(text, x)) o = x; } const d = path.join(DIR, v), f = path.join(d, `${n}.${o.ext}`), was = shelf(v).get(n); await fs.promises.mkdir(d, { recursive: true }); await fs.promises.writeFile(`${f}.tmp`, o.b); await fs.promises.rename(`${f}.tmp`, f); if (was && was !== o.ext) await fs.promises.rm(path.join(d, `${n}.${was}`), { force: true }); shelf(v).set(n, o.ext); return { file: f, type: TYPE[o.ext] }; })().finally(() => coming.delete(k)); coming.set(k, p); return p;
}
/** such voices now and then go on after the sentence, or swallow it: it is far longer or shorter than people take for it */
const odd = (text, { b, ext }) => { const secs = ext === 'mp3' ? b.length / 16000 : b.length / 24000, n = text.length; return secs > 2.6 + n * 0.17 || secs < n * 0.028; };

/** every sentence that is to be spoken, those that are needed most first: { t, her } */
export function everything() {
  const two = [voiceOf(false), voiceOf(true)], seen = new Set(), out = [], add = (l, cross) => { for (const s of l) if (!cross || forms(s)) for (const her of [false, true]) { const v = two[her ? 1 : 0], t = form(s, her, cross ? !her : her), k = v + t; if (!v || seen.has(k)) continue; seen.add(k); out.push({ t, her }); } }, { need, rest } = bankLines(), first = [...PHONE.lines, ...need];
  add(first); add(first, true); add(rest); add(rest, true); add(NUMBERS); add(PHONE.hours); add(favourites()); add(GREETS); return out;
}
let own = null; /** is this one of their sentences? Nobody else's words are spoken for good */
export const ours = (text, her) => { own ||= new Map([false, true].map((h) => [h, new Set([...PHONE.lines, ...PHONE.hours, ...NUMBERS, ...GREETS, ...Object.values(bankLines()).flat()].flatMap((s) => [form(s, h, false), form(s, h, true)]))])); return own.get(!!her).has(text); };
const missing = () => everything().filter((x) => !knows(x.t, x.her)), sum = (l) => l.reduce((n, x) => n + x.t.length, 0);
let job = null, rate = null; /* how much of the subscription a letter takes: the company counts in points of its own */
export const pack = () => { const all = everything(), no = all.filter((x) => !knows(x.t, x.her)), one = (h) => { const l = all.filter((x) => x.her === h); return { all: l.length, have: l.filter((x) => knows(x.t, h)).length }; }; return { all: all.length, have: all.length - no.length, him: one(false), hers: one(true), letters: sum(no), rate, on: !!job?.on, say: job?.say || '' }; };
const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
/** what the recording leaves of the month: its ears and whole answers take from the same points. The owner may set it; otherwise so much for each of them that is switched on */
export const held = () => { const t = S().tongue; return Number.isFinite(t.hold) && t.hold !== null ? t.hold : (t.ear ? 5000 : 0) + (t.free !== 'none' ? 8000 : 0); };
/** has everything spoken that is not here yet. It ends by itself: when all is there, when the month of the subscription is used up, or when the company says no */
export async function record() {
  if (job?.on) return; const my = job = { on: true, say: '' }, l = missing(); if (!l.length) { my.on = false; return; } save('tongue', { ...S().tongue, rec: true }); const DONE = 'خلصت حروف هذا الشهر. اللي انسجل محفوظ عندك، والباقي ينسجل مع الشهر الجديد.'; let first = await left().catch(() => null); const free_ = (x) => Math.max(0, x.left - held()); let room = first ? free_(first) : Infinity, at = 0, bad = 0, told = 0, n_ = 0;
  const count_ = async () => { if (!first || ++n_ % 12) return; const x = await left().catch(() => null), letters = told; if (!x) return; const used = first.left - x.left; if (used < 0) { first = x; told = 0; return; } if (letters > 200 && used > 0) rate = Math.round((used / letters) * 1000) / 1000; room = free_(x) / Math.max(0.2, rate || 1); };
  const end = (say) => { if (!my.on) return; my.on = false; my.say = say || ''; if (S().tongue.rec) save('tongue', { ...S().tongue, rec: false }); }, one = async () => {
    while (my.on && job === my && at < l.length) { const x = l[at++]; if (knows(x.t, x.her)) continue; if (room < x.t.length + 60) { end(held() ? `وقف التسجيل وترك ${held().toLocaleString('en-US')} نقطة للسماع والأجوبة الجديدة. اللي انسجل محفوظ عندك.` : DONE); return; } room -= x.t.length;
      for (let n = 0; ; n++) { try { await put(x.t, x.her); bad = 0; told += x.t.length; await count_(); break; } catch (e) { if (!my.on) return; if ((e.st === 429 || e.away || e.st >= 500) && n < 5) { await wait(cfg.voiceMs < 2000 ? 20 : 3000 * (n + 1)); continue; } log('pack', e.message); if (e.st === 402 || /quota|credit/i.test(e.code || '')) { end(DONE); return; } if ([401, 403].includes(e.st) || ++bad > 4) { end(e.say || 'توقف التسجيل. جرّب بعد شوي.'); return; } break; } } }
  }; await Promise.all([one(), one(), one()]); if (job === my) end(bad ? 'بقيت جمل ما انسجلت. اضغط التسجيل مرة ثانية.' : '');
}
export const halt = () => { if (job) { job.on = false; job.say = ''; } if (S().tongue.rec) save('tongue', { ...S().tongue, rec: false }); };
/** after a restart in the middle of it */
export const goOn = () => { if (S().tongue.rec && S().tongue.key) record().catch((e) => log('pack', e.message)); };
