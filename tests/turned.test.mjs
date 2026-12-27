// A film that a phone made upright lies on its side in its file, and says how it is to be turned (web/src/app/turned.js). The clip is made as an iPhone makes them: red, green, blue and white corners
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { back, laid, sideways, turned } from '../web/src/app/turned.js';
const file = fs.readFileSync(new URL('films/upright.mov', import.meta.url)), bytes = async (b) => Buffer.from(await b.arrayBuffer()), of = (l) => new Blob(l, { type: 'video/quicktime' });
// where the marks of the film track stand: the first track of this clip
const marks = (b) => { const s = b.indexOf('tkhd') - 4, at = s + (b[s + 8] ? 60 : 48); return { at, m: Array.from({ length: 9 }, (_, i) => b.readInt32BE(at + i * 4)) }; };

test('the turn is taken out of a film and put into the new one, and nothing else changes', async () => {
  const was = marks(file); assert.deepEqual(was.m, [0, 65536, 0, -65536, 0, 0, 1080 * 65536, 0, 1 << 30]);
  const x = await laid(of([file])); assert.deepEqual(x.turn, [0, 1, -1, 0]); assert.equal(sideways(x.turn), true); assert.equal(x.film.type, 'video/quicktime'); const flat = await bytes(x.film); assert.equal(flat.length, file.length); assert.deepEqual(marks(flat).m, [65536, 0, 0, 0, 65536, 0, 0, 0, 1 << 30]);
  const a = Buffer.from(flat), b = Buffer.from(file); a.fill(0, was.at, was.at + 36); b.fill(0, was.at, was.at + 36); assert.ok(a.equals(b), 'only the marks');
  assert.equal(await laid(x.film), null, 'it is not turned any more'); assert.ok((await bytes(await turned(x.film, x.turn))).equals(file), 'the same file again');
});
test('a turn without a place, as other apps write it, gets one; and half a turn, and a mirror', async () => {
  const { at } = marks(file), as = (m) => { const b = Buffer.from(file); m.forEach((v, i) => b.writeInt32BE(v, at + i * 4)); return b; }, O = 65536, W = 1 << 30, again = async (m) => { const x = await laid(of([as(m)])); return [x.turn, marks(await bytes(await turned(x.film, x.turn))).m]; };
  assert.deepEqual(await again([0, O, 0, -O, 0, 0, 0, 0, W]), [[0, 1, -1, 0], [0, O, 0, -O, 0, 0, 1080 * O, 0, W]]);
  assert.deepEqual(await again([0, -O, 0, O, 0, 0, 0, 1920 * O, W]), [[0, -1, 1, 0], [0, -O, 0, O, 0, 0, 0, 1920 * O, W]]);
  assert.deepEqual(await again([-O, 0, 0, 0, -O, 0, 1920 * O, 1080 * O, W]), [[-1, 0, 0, -1], [-O, 0, 0, 0, -O, 0, 1920 * O, 1080 * O, W]]); assert.equal(sideways([-1, 0, 0, -1]), false);
  assert.deepEqual(await again([0, O, 0, O, 0, 0, 0, 0, W]), [[0, 1, 1, 0], [0, O, 0, O, 0, 0, 0, 0, W]]);
  const [a, b, c, d] = [0, 1, -1, 0], [e, f, g, h] = back([a, b, c, d]); assert.deepEqual([a * e + c * f, b * e + d * f, a * g + c * h, b * g + d * h].map((v) => v + 0), [1, 0, 0, 1]);
});
test('the list of contents at the end, a long box, and what is no film at all', async () => {
  const i = file.indexOf('moov') - 4, n = file.readUInt32BE(i), moov = file.subarray(i, i + n), rest = [file.subarray(0, i), file.subarray(i + n)], x = await laid(of([...rest, moov])); assert.deepEqual(x.turn, [0, 1, -1, 0]);
  const long = Buffer.alloc(16 + 40); long.writeUInt32BE(1, 0); long.write('mdat', 4, 'latin1'); long.writeBigUInt64BE(56n, 8); assert.deepEqual((await laid(of([long, moov]))).turn, [0, 1, -1, 0]);
  const plain = fs.readFileSync(new URL('../ios/trial.mp4', import.meta.url)); assert.equal(await laid(of([plain])), null); for (const junk of [Buffer.alloc(3000), Buffer.from('not a film at all, only words that go on and on'), Buffer.alloc(0), file.subarray(0, i + 200)]) assert.equal(await laid(of([junk])), null);
});
