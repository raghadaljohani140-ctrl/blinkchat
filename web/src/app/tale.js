// The vlog of a gathering as its maker has it: what comes after what, and when each word appears. Numbers and lists only; vlog.js plays it, vlog.jsx is where it is worked on, and tests/tale.test.mjs holds what has been promised:
// everything stands in the order in which it was taken, nothing is chosen or left out by itself, and a video is there from its first moment to its last.
export const STILL = 4, LEAST = 1, MOST = 15, GAP = 0.3; // seconds a picture stays; the shortest and the longest somebody may set; the shortest time for a word
/** a clip's name: a shot of the gathering, or something out of the maker's own phone */
export const keyOf = (s) => (s.own ? 'x' : 's') + s.id;
const clip = (s) => ({ k: keyOf(s), items: [], ink: [] }), film = (s) => s.media.kind === 'video';
const byTime = (a, b) => a.at - b.at || (a.id > b.id ? 1 : -1);
/** a new one: all there is, from the oldest to the newest, and the name of the gathering as words on the first, to be changed or taken away like any others */
export function begin(shots, { name = '', id = 'title', song = null } = {}) { const clips = [...shots].sort(byTime).map(clip); if (clips[0] && name) clips[0] = { ...clips[0], items: [{ id, t: 'text', v: name, f: 'big', c: '#ffffff', on: true, soft: true, sh: '#120a0c', x: 0.5, y: 0.36, s: 1, r: 0, from: 0, to: 3 }] }; return { v: 1, clips, gone: [], hand: false, song, music: 0.6, duck: true, way: 'soft' }; }
/** what was worked on before, with what there is today: whatever was deleted meanwhile is out of it; whatever is new goes in where its time is */
export function settle(p, shots) {
  const all = new Map(shots.map((s) => [keyOf(s), s])), clips = p.clips.filter((c) => all.has(c.k)), known = new Set([...clips.map((c) => c.k), ...p.gone]); const gone = p.gone.filter((k) => all.has(k));
  for (const s of [...shots].sort(byTime)) if (!known.has(keyOf(s))) place(clips, clip(s), s, all); return clips.length === p.clips.length && gone.length === p.gone.length && clips.every((c, i) => c === p.clips[i]) ? p : { ...p, clips, gone };
}
function place(clips, c, s, all) { let i = clips.length; while (i > 0 && byTime(all.get(clips[i - 1].k), s) > 0) i--; clips.splice(i, 0, c); return i; }
/** puts something in: where its time is, or, once somebody has made an order of their own, at the end */
export function add(p, list, shots) { const all = new Map(shots.map((s) => [keyOf(s), s])), clips = [...p.clips]; for (const s of list) { const k = keyOf(s); if (clips.some((c) => c.k === k)) continue; const c = p.kept?.[k] || clip(s); if (p.hand) clips.push(c); else place(clips, c, s, all); } const in_ = new Set(clips.map((c) => c.k)); return { ...p, clips, gone: p.gone.filter((k) => !in_.has(k)) }; }
/** takes one out: what was made of it is kept, in case it comes back */
export const drop = (p, k) => { const c = p.clips.find((x) => x.k === k); return c ? { ...p, clips: p.clips.filter((x) => x !== c), gone: [...p.gone, k], kept: { ...p.kept, [k]: c } } : p; };
export function move(p, from, to) { if (from === to || !p.clips[from] || to < 0 || to >= p.clips.length) return p; const clips = [...p.clips], [c] = clips.splice(from, 1); clips.splice(to, 0, c); return { ...p, clips, hand: true }; }
export const sorted = (p, shots) => { const all = new Map(shots.map((s) => [keyOf(s), s])); return { ...p, hand: false, clips: [...p.clips].sort((a, b) => byTime(all.get(a.k), all.get(b.k))) }; };
export const change = (p, k, o) => ({ ...p, clips: p.clips.map((c) => (c.k === k ? { ...c, ...(typeof o === 'function' ? o(c) : o) } : c)) });
/** how long a clip is there. A video: as long as it is, whatever anybody sets. real: what the player has found out about its length */
export const lasts = (c, s, real) => (film(s) ? real || s.media.secs || 1 : Math.min(MOST, Math.max(LEAST, c.d || STILL)));
/** → { scenes: [{ c, s, film, t, d }], secs } */
export function line(p, shots, real = new Map()) { const all = shots instanceof Map ? shots : new Map(shots.map((s) => [keyOf(s), s])); let t = 0; const scenes = []; for (const c of p.clips) { const s = all.get(c.k); if (!s) continue; const d = lasts(c, s, real.get(c.k)); scenes.push({ c, s, film: film(s), t, d }); t += d; } return { scenes, secs: t }; }

// ---- when a word or a sticker is there. No «to»: until its clip is over
export const span = (i, d) => { const from = Math.min(Math.max(0, i.from || 0), Math.max(0, d - GAP)); return [from, Math.max(from + GAP, Math.min(d, i.to ?? d))]; };
/** how much of it is to be seen at a moment: it comes and goes within a fifth of a second, inside its time */
export function seen(i, t, d) { const [a, b] = span(i, d); if (t < a || t > b) return 0; const in_ = a > 0.01 ? (t - a) / 0.2 : 1, out = b < d - 0.01 ? (b - t) / 0.2 : 1; return Math.max(0, Math.min(1, in_, out)); }
/** one of its two ends is moved; the other stays */
export function timed(i, d, end, v) { let [a, b] = span(i, d); const x = Math.round(Math.min(d, Math.max(0, v)) * 10) / 10; if (end === 'from') a = Math.min(x, b - GAP); else b = Math.max(x, a + GAP); return { from: Math.max(0, Math.round(a * 10) / 10), to: b >= d - 0.05 ? undefined : Math.round(b * 10) / 10 }; }
