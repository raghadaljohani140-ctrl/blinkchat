// The voice of a video, taken out of its file without touching a sample of it: read where the file says its sound lies (mp4 and mov, in one piece or in many),
// and written as a small m4a that begins at once wherever it is played. Nothing but reading and copying, so it takes a moment even for a long clip.
import fs from 'node:fs';

const MOST = 32 * 1048576, box = (type, ...parts) => { const b = Buffer.concat(parts.map((p) => (typeof p === 'number' ? u32(p) : p))), h = Buffer.alloc(8); h.writeUInt32BE(b.length + 8, 0); h.write(type, 4, 'latin1'); return Buffer.concat([h, b]); };
const u32 = (...n) => { const b = Buffer.alloc(n.length * 4); n.forEach((x, i) => b.writeUInt32BE(x >>> 0, i * 4)); return b; }, u16 = (...n) => { const b = Buffer.alloc(n.length * 2); n.forEach((x, i) => b.writeUInt16BE(x & 0xffff, i * 2)); return b; }, z = (n) => Buffer.alloc(n);
// the boxes inside b between from and to: [type, where its inside begins, where it ends]
function* boxes(b, from = 0, to = b.length) { for (let i = from; i + 8 <= to;) { let n = b.readUInt32BE(i), h = 8; if (n === 1 && i + 16 <= to) { n = Number(b.readBigUInt64BE(i + 8)); h = 16; } else if (n === 0) n = to - i; if (n < h || i + n > to) return; yield [b.toString('latin1', i + 4, i + 8), i + h, i + n, i]; i += n; } }
const find = (b, path, from, to) => { let at = [from ?? 0, to ?? b.length]; for (const p of path) { let got = null; for (const [t, i, e] of boxes(b, at[0], at[1])) if (t === p) { got = [i, e]; break; } if (!got) return null; at = got; } return at; };

// how the sound is written (esds), wherever the entry keeps it: a mov wraps it once more
function esdsOf(b, i, e) { const v = b.readUInt16BE(i + 8), head = i + 28 + (v === 1 ? 16 : v === 2 ? 36 : 0); for (const [t, a, z_, at] of boxes(b, head, e)) { if (t === 'esds') return b.subarray(at, z_); if (t === 'wave') for (const [t2, , z2, at2] of boxes(b, a, z_)) if (t2 === 'esds') return b.subarray(at2, z2); } return null; }
// what is inside it: the kind of sound (only AAC is taken), how many channels and how fast
function asc(esds) {
  let p = 12; const end = esds.length, size = () => { let v = 0; for (let k = 0; k < 4 && p < end; k++) { const c = esds[p++]; v = v * 128 + (c & 127); if (c < 128) break; } return v; };
  while (p < end) { const tag = esds[p++], n = size(); if (tag === 3) { const f = esds[p + 2]; p += 3 + (f & 128 ? 2 : 0) + (f & 64 ? 1 + esds[p + 3] : 0) + (f & 32 ? 2 : 0); } else if (tag === 4) { if (![0x40, 0x67].includes(esds[p])) return null; p += 13; } else if (tag === 5) { if (n < 2 || p + 2 > end) return null; const w = (esds[p] << 8) | esds[p + 1], f = (w >> 7) & 15, ch = (w >> 3) & 15; return { rate: [96000, 88200, 64000, 48000, 44100, 32000, 24000, 22050, 16000, 12000, 11025, 8000, 7350][f] || 0, ch: ch === 7 ? 8 : ch || 2 }; } else p += n; }
  return null;
}
/** { data, secs }; 'none' when nothing is to be heard in it; null when it cannot be read here. */
export function voiceOf(file) {
  let f = null; try {
    f = fs.openSync(file, 'r'); const size = fs.fstatSync(f).size, get = (at, n) => { const b = Buffer.alloc(n); if (at < 0 || at + n > size || fs.readSync(f, b, 0, n, at) !== n) throw new Error('short'); return b; }, tops = [];
    for (let at = 0; at + 8 <= size;) { const h = get(at, Math.min(16, size - at)); let n = h.readUInt32BE(0); if (n === 1 && h.length === 16) n = Number(h.readBigUInt64BE(8)); else if (n === 0) n = size - at; if (n < 8 || tops.length > 20000) return null; tops.push([h.toString('latin1', 4, 8), at, Math.min(n, size - at)]); at += n; }
    const m = tops.find((x) => x[0] === 'moov'); if (tops[0]?.[0] !== 'ftyp' && !m) return null; if (!m || m[2] > MOST) return null; const b = get(m[1], m[2]); let heard = false, a = null;
    for (const [t, i, e] of boxes(b, 8)) {
      if (t !== 'trak' || a) continue; const hd = find(b, ['mdia', 'hdlr'], i, e); if (!hd || b.toString('latin1', hd[0] + 8, hd[0] + 12) !== 'soun') continue; heard = true;
      const st = find(b, ['mdia', 'minf', 'stbl'], i, e), sd = st && find(b, ['stsd'], ...st), mh = find(b, ['mdia', 'mdhd'], i, e), tk = find(b, ['tkhd'], i, e); if (!sd || !mh || !tk) continue;
      const en = [...boxes(b, sd[0] + 8, sd[1])][0]; if (en?.[0] !== 'mp4a') continue; const es = esdsOf(b, en[1], en[2]), how = es && asc(es); if (!how) continue; a = { st, es, how, scale: b.readUInt32BE(mh[0] + (b[mh[0]] === 1 ? 20 : 12)), id: b.readUInt32BE(tk[0] + (b[tk[0]] === 1 ? 20 : 12)) };
    }
    if (!heard) return 'none'; if (!a || !a.scale) return null; const S = []; // the pieces of the sound: [where, how many bytes, how long]
    const most = 1e5, tab = (n) => find(b, [n], ...a.st), sz = tab('stsz'), sc = tab('stsc'), tt = tab('stts'), co = tab('stco') || tab('co64'), wide = !tab('stco'), many = sz ? b.readUInt32BE(sz[0] + 8) : 0;
    if (many) {
      if (!sc || !tt || !co || many > most) return null; const same = b.readUInt32BE(sz[0] + 4), nc = b.readUInt32BE(co[0] + 4), ns = b.readUInt32BE(sc[0] + 4), nt = b.readUInt32BE(tt[0] + 4); let i = 0, k = 0, left = 0, long = 0, r = 0;
      for (let c = 0; c < nc && i < many; c++) { while (r + 1 < ns && b.readUInt32BE(sc[0] + 8 + (r + 1) * 12) <= c + 1) r++; let at = wide ? Number(b.readBigUInt64BE(co[0] + 8 + c * 8)) : b.readUInt32BE(co[0] + 8 + c * 4); for (let q = b.readUInt32BE(sc[0] + 12 + r * 12); q > 0 && i < many; q--, i++) { while (!left && k < nt) { left = b.readUInt32BE(tt[0] + 8 + k * 8); long = b.readUInt32BE(tt[0] + 12 + k * 8); k++; } if (left) left--; const n = same || b.readUInt32BE(sz[0] + 12 + i * 4); S.push([at, n, long]); at += n; } }
    } else { // written while it was being filmed: a small list before every part
      const ex = find(b, ['mvex'], 8); let D = [0, 0]; if (ex) for (const [t, i] of boxes(b, ...ex)) if (t === 'trex' && b.readUInt32BE(i + 4) === a.id) D = [b.readUInt32BE(i + 12), b.readUInt32BE(i + 16)];
      for (const [t, at, n] of tops) { if (t !== 'moof' || n > MOST) continue; const x = get(at, n); for (const [t2, i, e] of boxes(x, 8)) { if (t2 !== 'traf') continue; const h = find(x, ['tfhd'], i, e); if (!h || x.readUInt32BE(h[0] + 4) !== a.id) continue; const fl = x.readUInt32BE(h[0]) & 0xffffff; let p = h[0] + 8, base = at, [dl, ds] = D; if (fl & 1) { base = Number(x.readBigUInt64BE(p)); p += 8; } if (fl & 2) p += 4; if (fl & 8) { dl = x.readUInt32BE(p); p += 4; } if (fl & 16) { ds = x.readUInt32BE(p); p += 4; } let go = base;
        for (const [t3, j] of boxes(x, i, e)) { if (t3 !== 'trun') continue; const g = x.readUInt32BE(j) & 0xffffff, c = x.readUInt32BE(j + 4); let q = j + 8; if (c > most) return null; if (g & 1) { go = base + x.readInt32BE(q); q += 4; } if (g & 4) q += 4; for (let k = 0; k < c; k++) { let l = dl, s = ds; if (g & 0x100) { l = x.readUInt32BE(q); q += 4; } if (g & 0x200) { s = x.readUInt32BE(q); q += 4; } if (g & 0x400) q += 4; if (g & 0x800) q += 4; S.push([go, s, l]); go += s; } } } }
    }
    if (!S.length || S.length > most || S.some((s) => s[1] > 65536 || s[0] + s[1] > size)) return S.length ? null : 'none';
    const times = new Map(); for (const [, , l] of S) times.set(l, (times.get(l) || 0) + 1); const long = [...times].sort((x, y) => y[1] - x[1])[0][0] || Math.round(1024 * a.scale / (a.how.rate || a.scale)), secs = S.length * long / a.scale; // every piece lasts as long as the others
    if (secs > 1200) return null; if (secs < 0.4 || S.filter((s) => s[1] > 32).length < S.length * 0.02) return 'none'; // a piece without anything to hear takes six bytes
    const parts = []; let n = 0; for (let i = 0; i < S.length;) { const at = S[i][0]; let k = 0; while (i < S.length && S[i][0] === at + k && k < 4e6) k += S[i++][1]; if (k) parts.push(get(at, k)); else i++; n += k; } // what lies side by side is read in one go
    const data = Buffer.concat(parts); return data.length === S.reduce((x, s) => x + s[1], 0) ? { data: m4a(S.map((s) => s[1]), long, data, a), secs: Math.round(secs * 100) / 100 } : null;
  } catch { return null; } finally { if (f !== null) fs.closeSync(f); }
}
function m4a(sizes, long, data, a) { // about a second in every chunk, one after the other
  const T = a.scale, N = sizes.length, all = N * long, per = Math.max(1, Math.round(T / long)), nc = Math.ceil(N / per), last = N - (nc - 1) * per, runs = nc > 1 && last !== per ? [1, per, 1, nc, last, 1] : [1, Math.min(N, per), 1], at = []; let p = 0; sizes.forEach((n, i) => { if (i % per === 0) at.push(p); p += n; });
  const unit = u32(0x10000, 0, 0, 0, 0x10000, 0, 0, 0, 0x40000000), entry = box('mp4a', z(6), u16(1), z(8), u16(a.how.ch, 16, 0, 0), u32((T < 65536 ? T : a.how.rate) * 65536), a.es), head = box('ftyp', Buffer.from('M4A '), u32(0), Buffer.from('M4A mp42isom'));
  const stbl = (from) => box('stbl', box('stsd', u32(0, 1), entry), box('stts', u32(0, 1, N, long)), box('stsc', u32(0, runs.length / 3, ...runs)), box('stsz', u32(0, 0, N), u32(...sizes)), box('stco', u32(0, nc), u32(...at.map((x) => x + from))));
  const moov = (from) => box('moov', box('mvhd', u32(0, 0, 0, T, all, 0x10000), u16(0x100, 0), z(8), unit, z(24), u32(2)), box('trak', box('tkhd', u32(7, 0, 0, 1, 0, all), z(8), u16(0, 0, 0x100, 0), unit, z(8)), box('mdia', box('mdhd', u32(0, 0, 0, T, all), u16(0x55c4, 0)), box('hdlr', u32(0, 0), Buffer.from('soun'), z(12), Buffer.from('sound\0')), box('minf', box('smhd', z(8)), box('dinf', box('dref', u32(0, 1), box('url ', u32(1)))), stbl(from)))));
  return Buffer.concat([head, moov(head.length + moov(0).length + 8), box('mdat', data)]);
}
