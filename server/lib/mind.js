// What Saif and Qamar answer by heart (lib/bank.js): whoever asks for a joke or says good morning gets it at once, in their own voice, and nobody has to be paid for it. Here is found what somebody means and which sentence comes next.
import { BANK, form } from './bank.js';
import { bare, cut as cut_, like } from './robot.js';
import { sha } from './util.js';
import { knows } from './pack.js';
import { ears } from './ears.js';

const WANT = new Set(['ابغي', 'ابغى', 'ابي', 'ابا', 'بغيت', 'نبغي', 'نبغا', 'نبي']), cut = (s) => cut_(s).map((w) => (WANT.has(w) ? 'ابغا' : w)); // «I want», however one says it
const words = (s) => bare(s).split(' ').filter(Boolean), ASKS = [...BANK.values()].filter((c) => c.asks).map((c) => { const l = c.asks.split(',').map(cut).filter((x) => x.length); return { k: c.k, l, own: new Set(l.flat()) }; });
// words that change nothing in what is asked for
const IDLE = new Set(cut('يا والله الله طيب الحين لو سمحت سمحتي بليز ممكن ابي ابغى ابغا ابا نبغى نبي عطني اعطني عطيني اعطيني قول قل قولي قوللي لي لنا شوي شويه وحده واحد واحده ثاني ثانيه اخرى كمان بعد بس انا انت انتي من فضلك حلو حلوه قويه جديد جديده قمر سيف هيا يلا تكفى تكفين ايش وش شي شيء عندك عندي اليوم الليله الان مره جدا كثير صعب صعبه سهل سهله جميل جميله رايع بكره بكرا الصبح هذا هذي ذا غيرها سوي سو لك في على مع ما هو هي ايه اي حبيبي اخوي عزيزي نفسي الحمد لله ماشاء ما شاء ودي والحين او كذا هههه'));
const AGAIN = new Set(cut('وحده ثانيه غيرها غيره كمان زيد زيدني زيديني بعد ثاني اخرى اخر كمل كملي التالي اللي بعده عطني ابغى قول قولي هات يلا طيب واحد واحده مره واحده غير و في عندك مزيد المزيد'));
const same = (p, m) => p === m || (p.length > 3 && like(p, m));
/** which of them somebody asks for: { k, sure }. sure: nothing else was said, so nobody cleverer has to be asked. last: what they had just before */
export function meantBy(text, last = '') { const m = meantAs(text, last); if (m?.sure) return m; const x = mended(text), n = x && meantAs(x, last); return n?.sure ? n : m; }
/** the same with the words that only sound like what is asked for here: «قول نقطة» is a joke that is wanted */
const catchIt = ears(ASKS.filter((x) => x.k !== 'right').flatMap((x) => [...x.own])), mended = (text) => { const l = cut(text); if (l.length > 5) return ''; let n = 0; const o = l.map((w) => { const y = !IDLE.has(w) && catchIt(w); if (!y) return w; n++; return y; }); return n ? o.join(' ') : ''; };
function meantAs(text, last = '') {
  const said = cut(text); if (!said.length || said.length > 14) return null; if (last && BANK.has(last) && !last.includes(':') && (BANK.get(last).lines.length > 1) && said.length < 5 && said.every((w) => AGAIN.has(w))) return { k: last, sure: true, again: true };
  let best = null; for (const { k, l, own } of ASKS) for (const p of l) { const at = []; let off = 0; if (!p.every((w) => { let i = said.findIndex((m, n) => !at.includes(n) && w === m); if (i < 0) { off++; i = said.findIndex((m, n) => !at.includes(n) && same(w, m)); } if (i < 0) return false; at.push(i); return true; })) continue; const over = said.filter((w, i) => !at.includes(i) && !IDLE.has(w) && !own.has(w)).length, n = p.join('').length + p.length * 2 - over * 6 - off * 2; if (!best || n > best.n) best = { k, n, over }; }
  return best && best.over < 4 ? { k: best.k, sure: best.over === 0 } : null;
}

/** the order in which this one hears the sentences of a kind: each once before any comes again */
const order = (n, seed) => Array.from({ length: n }, (_, i) => [sha(`${seed}|${i}`), i]).sort((a, b) => (a[0] < b[0] ? -1 : 1)).map((x) => x[1]);
/** the next sentence of a kind. turn: how many this one has had of it. Those that have been spoken come first */
export function next(k, { me = '', turn = 0, her = false, she = false } = {}) {
  const c = BANK.get(k); if (!c?.lines.length) return null; const all = order(c.lines.length, `${me}|${k}`), loud = all.filter((i) => knows(form(c.lines[i].t, her, she), her)), l = loud.length ? loud : all, i = l[turn % l.length], x = c.lines[i]; return { c, i, x, t: form(x.t, her, she) };
}

const GIVE = new Set(words('ما ادري مدري مادري استسلم استسلمت الجواب الحل الاجابه قول قولي قل لي وش ايش هو هي عطني اعطني جاوب جاوبي لا اعرف اعرفه عرفت عرفته ماعرف ما ابي طيب خلاص الله اعلم'));
/** somebody answers what they were asked. → { right } or { given } or { wrong } with the answer, or nothing when they speak of something else */
export function played(game, text, { her = false, she = false } = {}) {
  const c = BANK.get(game?.k), x = c?.lines[game?.i]; if (!x?.a) return null; const said = words(text), plain = said.map((w) => w.replace(/^(?:وال|بال|فال|ال|لل)(?=..)/, '').replace(/^و(?=.{3})/, '')), all = ` ${said.join(' ')} `, a = form(x.a, her, she);
  const hit = x.ok.split(',').map((o) => words(o)).some((o) => (o.length > 1 ? all.includes(` ${o.join(' ')} `) || o.every((w) => plain.includes(w.replace(/^(?:وال|ال)(?=..)/, ''))) : [o[0], `ال${o[0]}`].some((w) => said.includes(w)) || plain.includes(o[0]) || (o[0].length > 3 && plain.some((w) => w.startsWith(o[0]) && w.length - o[0].length < 3))));
  if (hit) return { right: true, a }; if (said.length && said.every((w) => GIVE.has(w))) return { given: true, a }; return said.length < 6 ? { wrong: true, a } : null;
}

