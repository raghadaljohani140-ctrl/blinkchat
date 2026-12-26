// A video whose list of contents lies at its end is turned round when it comes in, so that a phone can begin before it has all of it
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'blink-film-')); process.env.DATA_DIR = dir; const { front } = await import('../server/lib/media.js'), eq = assert.equal;
const box = (type, ...parts) => { const b = Buffer.concat(parts), h = Buffer.alloc(8); h.writeUInt32BE(b.length + 8, 0); h.write(type, 4, 'latin1'); return Buffer.concat([h, b]); }, n32 = (...v) => { const b = Buffer.alloc(v.length * 4); v.forEach((x, i) => b.writeUInt32BE(x, i * 4)); return b; }, n64 = (v) => { const b = Buffer.alloc(8); b.writeBigUInt64BE(BigInt(v)); return b; };
const ftyp = box('ftyp', Buffer.from('isom0000isomiso2')), free = box('free'), words = ['first-picture', 'second-picture', 'some-sound'], data = box('mdat', Buffer.from(words.join('|'))), base = ftyp.length + free.length + 8, places = words.map((w, i) => base + words.slice(0, i).join('|').length + (i ? 1 : 0));
const track = (...tables) => box('trak', box('mdia', box('minf', box('stbl', box('stsz', n32(0, 5, 0)), ...tables)))), moov = box('moov', box('mvhd', Buffer.alloc(100)), track(box('stco', n32(0, 2, places[0], places[1]))), track(box('co64', n32(0, 1), n64(places[2]))));
const types = (b) => { const o = []; for (let i = 0; i < b.length; i += b.readUInt32BE(i)) o.push(b.toString('latin1', i + 4, i + 8)); return o.join(' '); }, write = (name, ...parts) => { const f = path.join(dir, name); fs.writeFileSync(f, Buffer.concat(parts)); return f; };
test('the list comes to the front, and still points at the same words', async () => {
  const f = write('end.mp4', ftyp, free, data, moov), size = fs.statSync(f).size; eq(await front(f), true); const b = fs.readFileSync(f); eq(types(b), 'ftyp moov free mdat'); eq(b.length, size);
  const a = b.indexOf('stco') + 12, c = b.indexOf('co64') + 12, at = [b.readUInt32BE(a), b.readUInt32BE(a + 4), Number(b.readBigUInt64BE(c))]; at.forEach((p, i) => eq(b.toString('latin1', p, p + words[i].length), words[i])); eq(await front(f), false, 'once is enough');
});
test('what is in order already, comes in pieces, or is broken stays as it is', async () => {
  for (const [name, parts] of [['front.mp4', [ftyp, moov, data]], ['pieces.mp4', [ftyp, data, box('moof', Buffer.alloc(8)), moov]], ['cut.mp4', [ftyp, data, moov.subarray(0, moov.length - 9)]], ['small.mp4', [ftyp, data, box('moov', box('cmov', Buffer.alloc(20)))]], ['wrong.mp4', [ftyp, data, box('moov', track(box('stco', n32(0, 900, 1))))]], ['none.mp4', [Buffer.from('not a video at all')]]]) { const f = write(name, ...parts), was = fs.readFileSync(f); eq(await front(f), false, name); assert.ok(was.equals(fs.readFileSync(f)), name); }
  assert.deepEqual(fs.readdirSync(dir).filter((x) => x.endsWith('.front')), []);
});
test.after(() => fs.rmSync(dir, { recursive: true, force: true }));
