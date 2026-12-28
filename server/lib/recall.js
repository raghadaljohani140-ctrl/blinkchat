// What was asked and holds for everybody (a fact, a meaning, how something is done) is kept with its answer: whoever asks the same has it at once, and nobody is paid for it twice, neither for the words (lib/robot.js) nor for the
// voice (lib/pack.js). Who asked is not kept. What is about somebody, about today or about what was said before is not kept at all: Claude says which is which, and a few plain signs are looked for here as well.
import { all, one, run, val } from '../db.js';
import { DAY, now, sha } from './util.js';
import { bare } from './robot.js';

const LONG = 120 * DAY, MOST = 20000, KINDS = new Set(['fact', 'how', 'idea', 'words', 'math']), words = (s) => bare(s).split(' ').filter(Boolean), set = (s) => new Set(words(s));
// words that change nothing in a question, and those that say the same as another
const IDLE = set('يا طيب لو سمحت سمحتي بليز ممكن ابي ابغى ابغا ابا نبغى نبي ودي اعرف عطني اعطني عطيني اعطيني قول قل قولي قوللي علمني علميني تعرف تعرفين تدري تدرين لي لنا سيف قمر هيا يلا تكفى تكفين ايش وش شنو هو هي'), SAME = new Map(Object.entries({ ليش: 'ليه لماذا علاش', كيف: 'شلون كيفيه', وين: 'اين فين', مين: 'منو' }).flatMap(([k, l]) => words(l).map((w) => [w, k])));
// words that point at something that only those two know, or at a day
const POINTS = set('هذا هذي هذه ذا ذي ذاك هذاك هذيك ذلك تلك غيرها غيره ثانيه ثاني كمان بعدين قبل اليوم الحين الان بكره بكرا امس الليله الاسبوع الشهر السنه انا عندي عنده عندها معي صديقي صديقتي صاحبي امي ابوي زوجتي زوجي ولدي بنتي اخوي اختي خطيبتي خطيبي مديري'), ENDS = /(?:^|\s)(?!(?:مهم|أهم|اهم|فهم|درهم|سهم|وهم|فيها|منها)(?:\s|$|[؟?.!،]))\S{2,}(?:ها|هم)(?=\s|$|[؟?.!،])/;
export function plain(q) { let l = words(String(q).replace(/من فضلك/g, ' ')).filter((w) => !IDLE.has(w)).map((w) => SAME.get(w) || w); if (l[0] === 'ما' && l.length > 2) l = l.slice(1); return l.join(' '); }
const at = (p, she) => sha(`${she}|${p}`).slice(0, 24), alone = (q) => !ENDS.test(q) && !words(q).some((w) => POINTS.has(w));

/** has this been asked before? → { a, tone } */
export function recall(q, she = false) {
  const p = plain(q); if (!p.includes(' ') || !alone(q)) return null; const x = one('SELECT * FROM answers WHERE k=? OR k=? ORDER BY n DESC LIMIT 1', at(p, ''), at(p, she ? 'f' : 'm')); if (!x || now() - x.at > LONG) return null;
  run('UPDATE answers SET n=n+1 WHERE k=?', x.k); return { a: x.a, tone: x.tone };
}
/** keeps an answer that holds for everybody. Steps and ideas speak to a man or to a woman, the rest to anybody. name: of whoever asked: nothing in which that stands is kept */
export function keepIt(q, a, { tone, she = false, name = '' } = {}) {
  const p = plain(q), l = p.split(' '), own = words(name).filter((w) => w.length > 2); if (!KINDS.has(tone) || l.length < 2 || l.length > 12 || !a || a.length > 300 || /\d{5}|@|https?:/.test(`${q} ${a}`) || !alone(q) || [...l, ...words(a)].some((w) => own.includes(w))) return false;
  run('INSERT INTO answers(k,q,a,tone,n,at) VALUES(?,?,?,?,0,?) ON CONFLICT(k) DO UPDATE SET q=excluded.q, a=excluded.a, tone=excluded.tone, at=excluded.at', at(p, ['how', 'idea'].includes(tone) ? (she ? 'f' : 'm') : ''), String(q).trim().slice(0, 160), a, tone, now());
  if (val('SELECT COUNT(*) FROM answers') > MOST) run('DELETE FROM answers WHERE k IN (SELECT k FROM answers ORDER BY n, at LIMIT 500)'); return true;
}
/** is this one of the answers that are kept? */
export const learned = (a) => !!one('SELECT 1 FROM answers WHERE a=?', a);
/** those that are asked for again and again: they are worth a recording */
export const favourites = () => all('SELECT a FROM answers WHERE n>1 ORDER BY n DESC, at LIMIT 1500').map((x) => x.a);
export const lessons = () => ({ n: val('SELECT COUNT(*) FROM answers'), used: val('SELECT COALESCE(SUM(n),0) FROM answers') });
export const lessonList = () => all('SELECT k, q, a, n, at FROM answers ORDER BY n DESC, at DESC LIMIT 300');
export const unlearn = (k) => run('DELETE FROM answers WHERE k=?', String(k)).changes > 0;
