// What the server sends besides answers: the pages, their rules, and the large files of the face filters.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import crypto from 'node:crypto'; import fs from 'node:fs'; import http from 'node:http'; import path from 'node:path';
import { ROOT, startServer } from './helper.mjs';
const eq = assert.equal, S = await startServer(); test.after(async () => { await S.stop(); S.wipe(); });
const get = (p, headers = {}, method = 'GET') => new Promise((ok, no) => { http.request(S.base + p, { method, headers }, (r) => { const b = []; r.on('data', (d) => b.push(d)); r.on('end', () => ok({ status: r.statusCode, h: r.headers, body: Buffer.concat(b) })); }).on('error', no).end(); });

test('the page says what it may load, and what has a fingerprint is kept for good', async () => {
  const r = await get('/'), rules = r.h['content-security-policy']; eq(r.status, 200); eq(r.h['cache-control'], 'no-cache'); assert.match(rules, /script-src 'self' 'wasm-unsafe-eval';/); assert.match(rules, /connect-src 'self';/, 'nothing is reported to anybody else'); assert.doesNotMatch(rules, /unsafe-eval'(?<!wasm-unsafe-eval')/);
  const js = /\/app-[A-Z0-9]{8}\.js/.exec(r.body.toString())[0], a = await get(js, { 'accept-encoding': 'br, gzip' }); eq(a.h['content-encoding'], 'br'); assert.match(a.h['cache-control'], /immutable/); eq((await get(js, { 'if-none-match': a.h.etag })).status, 304); eq((await get('/nothing.js')).status, 404); eq((await get('/chats')).status, 200, 'an address of the app');
});
test('the face filters: squeezed files, opened for the few that cannot do it themselves', async () => {
  for (const [f, type, size] of [['vision.wasm', 'application/wasm', 13793926], ['face.task', 'application/octet-stream', 3758596]]) {
    const r = await get('/face/1/' + f, { 'accept-encoding': 'gzip, br' }); eq(r.status, 200); eq(r.h['content-type'], type); eq(r.h['content-encoding'], 'br'); eq(Number(r.h['content-length']), fs.statSync(path.join(ROOT, 'public/face/1', f + '.br')).size); assert.match(r.h['cache-control'], /immutable/);
    const plain = await get('/face/1/' + f); eq(plain.h['content-encoding'], undefined); eq(plain.body.length, size, 'as long as face.js expects'); eq((await get('/face/1/' + f, { 'accept-encoding': 'br' }, 'HEAD')).body.length, 0); eq((await get('/face/1/' + f + '.br')).status, 404);
    if (f === 'vision.wasm') eq(crypto.createHash('sha256').update(plain.body.subarray(0, 4)).digest('hex'), crypto.createHash('sha256').update(Buffer.from([0, 0x61, 0x73, 0x6d])).digest('hex'), 'the beginning of every wasm file');
  }
  const lib = await get('/face/1/vision.mjs'); eq(lib.h['content-type'], 'text/javascript; charset=utf-8'); assert.match(lib.body.toString(), /flush\(t,e\)\{this\.j=\[\];return;/, 'it does not tell Google how it is used'); const mesh = JSON.parse((await get('/face/1/mesh.json')).body); eq(mesh.uv.length, 936); eq(mesh.pos.length, 1404); eq(mesh.out.length, mesh.jaw.length * 3); eq((await get('/face/1/beard.webp')).h['content-type'], 'image/webp'); assert.match((await get('/face/1/LICENSE.txt')).body.toString(), /Apache License/);
});
