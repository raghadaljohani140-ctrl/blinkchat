// The voice of a video, taken out of its file (lib/voice.js): the same pieces of sound, whichever way the file was written.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { ROOT } from './helper.mjs'; import { voiceOf } from '../server/lib/voice.js';
const at = (n) => path.join(ROOT, 'tests/films', n), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'voice-')), put = (n, b) => { const f = path.join(dir, n); fs.writeFileSync(f, b); return f; }, sound = (b) => b.subarray(b.indexOf('mdat', 0, 'latin1') + 4); test.after(() => fs.rmSync(dir, { recursive: true, force: true }));
test('written in one piece, in many, and by a phone: the same sound comes out, and it can be read again', () => {
  const v = ['whole.mp4', 'parts.mp4', 'phone.mov'].map((n) => voiceOf(at(n))); for (const x of v) { assert.equal(x.data.toString('latin1', 4, 12), 'ftypM4A '); assert.ok(Math.abs(x.secs - 1.42) < 0.06, String(x.secs)); assert.ok(sound(x.data).equals(sound(v[0].data))); assert.ok(x.data.length < 9000); assert.ok(voiceOf(put('x.m4a', x.data)).data.equals(x.data), 'what it writes it can read'); }
  const t = voiceOf(path.join(ROOT, 'ios/trial.mp4')); assert.ok(t.secs > 2.5 && t.secs < 2.7);
});
test('nothing to be heard: no sound at all, or one that is silent', () => { assert.equal(voiceOf(at('mute.mp4')), 'none'); assert.equal(voiceOf(at('silent.mp4')), 'none'); });
test('what it cannot read it leaves alone, and never falls over it', () => {
  assert.equal(voiceOf(at('other.webm')), null); assert.equal(voiceOf(path.join(dir, 'nowhere')), null); let s = 7; const rnd = (n) => { s = (s * 1103515245 + 12345) % 2147483648; return s % n; };
  for (const b of ['whole.mp4', 'parts.mp4', 'phone.mov'].map((n) => fs.readFileSync(at(n)))) for (let i = 0; i < 300; i++) { const c = Buffer.from(b); for (let k = 0; k < 1 + (i % 6); k++) c[rnd(c.length)] = rnd(256); const x = voiceOf(put('broken.mp4', i % 5 ? c : c.subarray(0, rnd(c.length)))); assert.ok(x === null || x === 'none' || (x.data.length < 80000 && x.secs <= 1200)); }
});
