// A stand-in for HUMAIN Voice: a very small server of web sockets that speaks Socket.IO the way theirs does (server/lib/tongue.js is what talks to it)
import http from 'node:http'; import crypto from 'node:crypto';

export const tone = (n, loud = 6000) => { const b = Buffer.alloc(n * 2); for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(Math.sin(i / 6) * loud), i * 2); return b; };
/** a very small server of web sockets: one frame a message, as long as ours are */
export function company({ key = 'humain-key-1234567890', voices } = {}) {
  const got = { lines: 0, said: [], pongs: 0 }, l = voices || [{ id: 'u-fadi', label: 'mul_fadi', profile: { speaker: { gender: 'male', dialect: 'Levantine' } } }, { id: 'u-abd', label: 'mul_abdullah', profile: { speaker: { gender: 'male', dialect: 'Saudi' } } }, { id: 'u-nou', label: 'mul_nourah', profile: { speaker: { gender: 'female', dialect: 'Saudi' } } }];
  const srv = http.createServer((q, r) => { r.statusCode = q.headers['x-api-key'] === key ? 200 : 401; r.end('{}'); });
  srv.on('upgrade', (q, s) => {
    if (q.headers['x-api-key'] !== key || !q.url.startsWith('/socket.io/?EIO=4&transport=websocket')) { s.end('HTTP/1.1 401 Unauthorized\r\n\r\n'); return; } got.lines++;
    s.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${crypto.createHash('sha1').update(q.headers['sec-websocket-key'] + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64')}\r\n\r\n`);
    const send = (d) => { const b = Buffer.from(d), h = b.length < 126 ? Buffer.from([0, b.length]) : b.length < 65536 ? Buffer.from([0, 126, b.length >> 8, b.length & 255]) : (() => { const x = Buffer.alloc(10); x[1] = 127; x.writeBigUInt64BE(BigInt(b.length), 2); return x; })(); h[0] = typeof d === 'string' ? 0x81 : 0x82; s.write(Buffer.concat([h, b])); };
    send('0{"sid":"e","upgrades":[],"pingInterval":25000,"pingTimeout":20000,"maxPayload":1000000}'); const hear = (t) => {
      if (t === '40') { send('40{"sid":"a"}'); send('2'); return; } if (t === '3') { got.pongs++; return; } if (!t.startsWith('42')) return; const [name, d] = JSON.parse(t.slice(2));
      if (name === 'tts_voice_list') send(`42${JSON.stringify(['tts_voice_list_result', l])}`);
      if (name === 'tts') { got.said.push(d); if (/ممنوع/.test(d.text)) { send(`42${JSON.stringify(['error', { id: d.id, code: 'TTS_INPUT_NOT_ALLOWED', message: 'no' }])}`); return; } const id = Buffer.from(d.id.replace(/-/g, ''), 'hex'), out = (b, last) => { send('451-["tts_audio",{"_placeholder":true,"num":0}]'); send(Buffer.concat([id, Buffer.from([last ? 1 : 0]), b])); }; out(Buffer.alloc(9600), false); out(tone(24000), false); out(Buffer.concat([tone(4800), Buffer.alloc(24000)]), true); }
    };
    let buf = Buffer.alloc(0); s.on('error', () => {}); s.on('data', (d) => { buf = Buffer.concat([buf, d]); for (;;) { if (buf.length < 6) return; let n = buf[1] & 127, o = 2; if (n === 126) { n = buf.readUInt16BE(2); o = 4; } if (buf.length < o + 4 + n) return; const k = buf.subarray(o, o + 4), p = Buffer.from(buf.subarray(o + 4, o + 4 + n)); for (let i = 0; i < n; i++) p[i] ^= k[i & 3]; const op = buf[0] & 15; buf = buf.subarray(o + 4 + n); if (op === 8) { s.end(); return; } if (op === 1) hear(p.toString()); } });
  });
  return new Promise((ok) => srv.listen(0, '127.0.0.1', () => ok({ got, url: `http://127.0.0.1:${srv.address().port}`, close: () => { srv.closeAllConnections?.(); srv.close(); } })));
}
