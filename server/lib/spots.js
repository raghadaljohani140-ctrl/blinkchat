// What lies on a picture and has a place there: the name of the sound that is heard. A place is a part of the picture, counted from its left and its top (0 to 1), so that it
// is the same on every screen. It comes with a new blink, a snap or a memory, and goes out with it.
import { json, num } from './util.js';
const part = (v, lo, hi, or) => Math.round(num(v, lo, hi, or) * 1000) / 1000;
// sound: [x, y, size, turn], or 0: heard, but its name is not on the picture. Not said at all (what was made before there were places): the name stands under the blink
export function spotsIn(b, snd) {
  const x = b && typeof b === 'object' ? b : {}, o = {};
  if (snd && x.sound === 0) o.sound = 0; else if (snd && Array.isArray(x.sound)) { const [l, t, s, r] = x.sound; o.sound = [part(l, 0, 1, 0.5), part(t, 0, 1, 0.76), part(s, 0.35, 4, 1), part(r, -7, 7, 0)]; }
  return Object.keys(o).length ? JSON.stringify(o) : '';
}
export const spotsOut = (raw) => (raw && json(raw, undefined)) || undefined;
