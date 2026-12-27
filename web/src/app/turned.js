// How a film is turned. A phone that is held upright films lying down all the same, and writes into the file that its pictures are to be turned by a quarter. The iPhone app up to version 8
// forgot about that when it wrote a video anew: the upright picture stood in a frame that lies down, half of the frame black and the lower half of the picture gone. So those get the film as it
// lies in its file, with the turn taken out, and what they give back is told the turn again. Nothing but 36 bytes in the list of contents changes, no picture is touched.
const u32 = (d, i) => d.getUint32(i), name = (d, i) => String.fromCharCode(d.getUint8(i), d.getUint8(i + 1), d.getUint8(i + 2), d.getUint8(i + 3)), ONE = 65536;
const matrix = (a, b, c, d, x, y) => { const v = new DataView(new ArrayBuffer(36)); [a, b, 0, c, d, 0, x, y].forEach((n, i) => v.setInt32(i * 4, Math.round(n * ONE))); v.setInt32(32, 1 << 30); return v.buffer; };
const boxes = (d, from, to) => { const l = []; for (let i = from; i + 8 <= to;) { const n = u32(d, i); if (n < 8 || i + n > to) break; l.push({ t: name(d, i + 4), at: i, end: i + n }); i += n; } return l; };

/** The list of contents of a film: where it lies in the file, and what is in it. */
async function contents(blob) {
  for (let at = 0, n = 0; at + 16 <= blob.size && n < 500; n++) {
    const d = new DataView(await blob.slice(at, at + 16).arrayBuffer()); let size = u32(d, 0); if (size === 1) size = u32(d, 8) * 2 ** 32 + u32(d, 12); else if (!size) size = blob.size - at; if (size < 8) return null;
    if (name(d, 4) === 'moov') return size > 64 * 1048576 ? null : { at, d: new DataView(await blob.slice(at, at + size).arrayBuffer()) }; at += size;
  }
  return null;
}
/** Where the pictures' turn stands in it, and how large the pictures are as they lie there. */
function turnIn(d) {
  for (const k of boxes(d, 8, d.byteLength).filter((x) => x.t === 'trak')) {
    const l = boxes(d, k.at + 8, k.end), head = l.find((x) => x.t === 'tkhd'), media = l.find((x) => x.t === 'mdia'), kind = media && boxes(d, media.at + 8, media.end).find((x) => x.t === 'hdlr');
    if (!head || !kind || name(d, kind.at + 16) !== 'vide') continue; const at = head.at + (d.getUint8(head.at + 8) ? 60 : 48); return { at, w: u32(d, at + 36) / ONE, h: u32(d, at + 40) / ONE };
  }
  return null;
}
const put = (blob, at, m) => new Blob([blob.slice(0, at), m, blob.slice(at + 36)], { type: blob.type });

/** A film that is turned, as it lies in its file, and its turn [a, b, c, d]; null when it is not turned at all. */
export async function laid(blob) {
  const s = await contents(blob), t = s && turnIn(s.d); if (!t) return null; const m = [0, 4, 12, 16].map((o) => s.d.getInt32(t.at + o) / ONE), [a, b, c, d] = m;
  if ((a > 0 && d > 0 && !b && !c) || Math.abs(Math.abs(a * d - b * c) - 1) > 0.02) return null; return { turn: m, film: put(blob, s.at + t.at, matrix(1, 0, 0, 1, 0, 0)) };
}
/** The same turn for another film, whose pictures may be smaller. */
export async function turned(blob, [a, b, c, d]) {
  const s = await contents(blob), t = s && turnIn(s.d); if (!t) throw new Error('turn'); const { w, h } = t; return put(blob, s.at + t.at, matrix(a, b, c, d, -Math.min(0, a * w, c * h, a * w + c * h), -Math.min(0, b * w, d * h, b * w + d * h)));
}
export const back = ([a, b, c, d]) => [a, c, b, d]; // a turn that undoes it
export const sideways = ([a]) => Math.abs(a) < 0.5; // by a quarter: width and height change places
