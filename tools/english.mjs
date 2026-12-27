// The app speaks two languages out of one source. The Arabic stands in the code where it is used; its English stands in web/en.json, by the Arabic ({0}, {1} … where something is put in).
// While the app is built every Arabic text becomes  EN ? 'English' : 'عربي'  (EN: web/src/shared/lang.js, read once at the start). A text without its English stops the build.
// Left alone: what is null in en.json, what stands behind  /* ar */ , and what was written by hand as  EN ? … : …   One Arabic text with two meanings: "النص@file.jsx" goes before "النص".
// Names in the other language: what is put into an English sentence is kept apart from it (ISO), and before a dot between two things (· •) stands a mark of the direction (MARK), or the numbers after an
// Arabic name would stand on its wrong side.
import { createRequire } from 'node:module';
const AR = /[\u0600-\u06ff]/, J = (s) => JSON.stringify(s), SEP = /[·•](?=\s|$)/, dots = (s, m) => s.replace(/[·•](?=\s|$)/g, m + '$&');
export function translator(words, mods) {
  const ts = createRequire(mods + '/x.js')('typescript'), missing = new Map(), used = new Set();
  const look = (k, at) => { const own = `${k}@${at.replace(/:\d+$/, '').split('/').pop()}`; if (own in words) { used.add(own); return words[own]; } if (!(k in words)) { missing.set(k, at); return null; } used.add(k); return words[k] === null ? null : dots(words[k], '\u200e'); };
  const file = (src, name) => {
    if (!AR.test(src) && !SEP.test(src)) return src; const sf = ts.createSourceFile(name, src, ts.ScriptTarget.Latest, true, ts.ScriptKind.JSX), at = (n) => `${name}:${sf.getLineAndCharacterOfPosition(n.getStart(sf)).line + 1}`;
    const turn = (n) => { const l = []; visit(n, l); let out = '', p = n.getStart(sf); for (const [a, b, t] of l) { out += src.slice(p, a) + t; p = b; } return out + src.slice(p, n.end); };
    const left = (n) => (ts.isConditionalExpression(n) && ts.isIdentifier(n.condition) && n.condition.text === 'EN') || src.slice(n.getFullStart(), n.getStart(sf)).includes('/* ar */');
    function visit(n, l) {
      if (left(n)) return;
      if (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) {
        if (ts.isPropertyAssignment(n.parent) && n.parent.name === n) return; if (!AR.test(n.text)) { if (SEP.test(n.text) && !ts.isJsxAttribute(n.parent)) l.push([n.getStart(sf), n.end, `(${dots(src.slice(n.getStart(sf), n.end), '\0').split('\0').join("' + MARK + '").replaceAll("' + MARK + '", n.getText(sf)[0] + ' + MARK + ' + n.getText(sf)[0])})`]); return; } const en = look(n.text, at(n)); if (en === null) return;
        l.push([n.getStart(sf), n.end, ts.isJsxAttribute(n.parent) ? `{EN ? ${J(en)} : ${J(n.text)}}` : `(EN ? ${J(en)} : ${src.slice(n.getStart(sf), n.end)})`]); return;
      }
      if (ts.isTemplateExpression(n)) {
        const parts = [n.head, ...n.templateSpans.map((s) => s.literal)]; if (!parts.some((p) => AR.test(p.text))) { for (const p of parts) if (SEP.test(p.text)) l.push([p.getStart(sf), p.end, dots(src.slice(p.getStart(sf), p.end), '${MARK}')]); n.templateSpans.forEach((s) => visit(s.expression, l)); l.sort((a, b) => a[0] - b[0]); return; }
        const en = look(parts.map((p, i) => (i ? `{${i - 1}}` : '') + p.text).join(''), at(n)), put = n.templateSpans.map((s) => turn(s.expression)); if (en === null) { n.templateSpans.forEach((s) => visit(s.expression, l)); return; }
        const raw = parts.map((p, i) => dots(src.slice(p.getStart(sf) + 1, p.end - (i === parts.length - 1 ? 1 : 2)), '\u200f')), ar = raw.map((r, i) => (i ? '${' + put[i - 1] + '}' : '') + r).join('');
        l.push([n.getStart(sf), n.end, '(EN ? `' + en.replace(/[\\`]/g, '\\$&').replace(/\$\{/g, '\\${').replace(/\n/g, '\\n').replace(/\{(\d)\}/g, (_, i) => { if (!(i in put)) throw new Error(`${at(n)}: nothing to put into {${i}} of ${en}`); return '${ISO(' + put[i] + ')}'; }) + '` : `' + ar + '`)']); return;
      }
      if (ts.isJsxText(n)) { if (!AR.test(n.text)) { if (SEP.test(n.text)) l.push([n.pos, n.end, dots(src.slice(n.pos, n.end), '{MARK}')]); return; } const m = /^(\s*)([\s\S]*?)(\s*)$/.exec(src.slice(n.pos, n.end)), k = m[2].replace(/\s+/g, ' '), en = look(k, at(n)); if (en !== null) l.push([n.pos, n.end, `${m[1]}{EN ? ${J(en)} : ${J(k)}}${m[3]}`]); return; }
      ts.forEachChild(n, (c) => visit(c, l));
    }
    return turn(sf).length ? src.slice(0, sf.getStart(sf)) + turn(sf) : src;
  };
  return { file, missing, used };
}
