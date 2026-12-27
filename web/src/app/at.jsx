// To name somebody with an @: while it is being written, the people it could be stand above the keyboard, and a touch puts the name there. In a chat, and in the words on a picture.
import { useEffect, useState } from 'react';
import { api } from '../shared/api.js';
import { Avatar, keyed } from '../shared/ui.jsx';
import { usePeople } from './share.jsx';

export const AT = '@(?:[a-zA-Z0-9][a-zA-Z0-9._]{0,22}[a-zA-Z0-9]|[a-zA-Z0-9])'; // how a name may look
const plain = (s) => String(s || '').toLowerCase().replace(/[\u064b-\u0652\u0640]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي');
/** What stands after the last @, as far as the cursor, or undefined where nobody is being named. */
export const naming = (s, at = s.length) => /(?:^|[\s\u200e(«"'،])@([^\s@]{0,24})$/.exec(s.slice(0, at))?.[1];
// Between Arabic words the @ would jump to the other end of the name: a mark that nobody sees keeps it where it belongs
export const steady = (s) => s.replace(/(^|[^\u200e\w.])@(?=[a-zA-Z0-9])/g, '$1\u200e@');
/** The words with the name in them, and where the cursor stands after it. */
export const named = (s, at, u) => { const head = s.slice(0, at).replace(/\u200e?@[^\s@]{0,24}$/, `\u200e@${u.username} `); return [head + s.slice(at).replace(/^ /, ''), head.length]; };
export function AtRow({ q, first = [], not, onPick }) { // first: who is offered before the friends (the people of a group); not: me
  const { friends } = usePeople(), [more, setMore] = useState([]), k = plain(q), fits = (u) => !k || u.username.toLowerCase().startsWith(k) || plain(u.name).split(/\s+/).some((w) => w.startsWith(k));
  useEffect(() => { setMore([]); if (k.length < 2) return undefined; let on = true; const t = setTimeout(() => api('/api/people/search?q=' + encodeURIComponent(q)).then((r) => on && setMore(r.list)).catch(() => {}), 260); return () => { on = false; clearTimeout(t); }; }, [k]);
  const l = [...new Map([...first.filter(fits), ...friends.filter(fits), ...more].filter((u) => u.id !== not && u.username).map((u) => [u.id, u])).values()].slice(0, 20); if (!l.length) return null;
  return <div className="atrow" role="listbox" aria-label="إشارة">{l.map((u) => <button key={u.id} type="button" role="option" aria-selected="false" aria-label={u.name} {...keyed(() => onPick(u))}><Avatar u={u} s={46} /><small>{u.name}</small></button>)}</div>;
}
