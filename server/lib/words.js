// Words that do not go out where everybody can read them: captions, comments, names, places, sounds. The app has a list of its own (words.txt, written
// so that nobody has to read it) and the owner adds to it in the panel. Whole words only, so a harmless word that contains one is left alone.
import fs from 'node:fs';
import { bad, fold, onOpen } from './util.js';
import { S } from './settings.js';

const list = JSON.parse(Buffer.from(fs.readFileSync(new URL('../words.txt', import.meta.url), 'latin1'), 'base64').toString('utf8')), own = new Set(list.whole.split(' ').map(fold)), inside = list.inside.split(' ');
const more = () => new Set(String(S().filter.words || '').split(/[\s,،]+/).map(fold).filter((w) => w.length > 1)), one = (w) => w.replace(/(.)\1{2,}/gu, '$1'), bare = (w) => w.replace(/^(?:و|ف)?(?:يا|ال|بال|كال|لل)(?=.{3})/u, '');
export function rude(s) { if (!S().filter.on) return false; const x = more(); return fold(s).split(/[^\p{L}\p{N}]+/u).some((w) => w && [w, one(w), bare(w), one(bare(w))].some((k) => own.has(k) || x.has(k))); }
export const rudeName = (n) => { if (!S().filter.on) return false; const k = n.replace(/[^a-z]/g, ''); return own.has(k) || inside.some((w) => k.includes(w)) || rude(n); };
onOpen((s, name) => { if (s && rude(s)) bad(`${name}: فيه كلمة غير مقبولة هنا، عدّلها وحاول مجددًا`, 'words'); });
