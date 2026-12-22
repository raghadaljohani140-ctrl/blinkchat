import { useSyncExternalStore } from 'react';
export function createStore(init) {
  let s = init; const subs = new Set();
  const get = () => s, set = (p) => { const x = typeof p === 'function' ? p(s) : p; s = { ...s, ...x }; subs.forEach((f) => f()); };
  const use = (pick = (x) => x) => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => pick(s));
  return { get, set, use };
}
const map = new Map();
export const bus = { on(t, f) { if (!map.has(t)) map.set(t, new Set()); map.get(t).add(f); return () => map.get(t).delete(f); }, emit(t, d) { map.get(t)?.forEach((f) => f(d)); } };
