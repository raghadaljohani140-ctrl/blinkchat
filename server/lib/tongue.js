// The voice of the character (web/src/app/buddy.jsx). The Arabic voice that a phone has by itself sounds like a machine; with the key of a company of voices it speaks like somebody from here.
// Two companies: HUMAIN Voice in Riyadh (Socket.IO, the way its own package speaks it) and ElevenLabs (plain HTTP). Both give bare sound: 24000 numbers a second, 16 bits each, one ear; a phone gets them as mu-law, half as big.
// The app's own sentences are the same for everybody: each is made once and kept (data/tongue). What Claude has answered somebody is made, sent and forgotten.
import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { cfg } from '../config.js';
import { count, val } from '../db.js';
import { DAY, dayOf, log, now, sha } from './util.js';
import { S } from './settings.js';

export const RATE = 24000, MAKERS = { humain: { name: 'HUMAIN Voice', per: 0.224 }, eleven: { name: 'ElevenLabs', per: 0.4 } }; // per: about how many riyals a thousand letters cost
const DIR = path.join(cfg.dataDir, 'tongue'), MOST = 90e6, month = () => { const d = dayOf(); return d - new Date(d * DAY).getUTCDate() + 1; };
export const letters = () => val("SELECT COALESCE(SUM(n),0) FROM counters WHERE name='tongue' AND day>=?", month()), spent = () => Math.round((letters() / 1000) * MAKERS[S().tongue.by].per * 100) / 100;
export const speaks = () => { const t = S().tongue; return !!(t.on && t.key && (t.him || t.her) && spent() < t.cap); };
const broke = (say, more = {}) => Object.assign(new Error(say), { say, ...more });
let trouble = null; export const tongueTrouble = () => trouble;

// ---- HUMAIN: one line for everybody, laid when somebody speaks and taken up again after a quiet minute
let line = null; const hex = (b) => { const h = Buffer.from(b).toString('hex'); return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`; };
const WHY = (code, st) => (st === 401 || st === 403 || /AUTH|UNAUTHOR|API_KEY/i.test(code) ? 'المفتاح غير صحيح أو انلغى. انسخه من جديد.' : st === 402 || /CREDIT|BILLING|QUOTA|BALANCE/i.test(code) ? 'خلص رصيدك عند شركة الصوت.' : st === 404 || /VOICE.*(NOT|UNKNOWN)/i.test(code) ? 'هذا الصوت مو موجود عندهم. اختر صوت ثاني.' : st === 429 || /LIMIT/i.test(code) ? 'الطلبات كثيرة الحين عند شركة الصوت.' : /NOT_ALLOWED|MODERATION/i.test(code) ? 'شركة الصوت ما قبلت تنطق هذا الكلام.' : `شركة الصوت رفضت الطلب${code || st ? ` (${code || st})` : ''}.`);
function dial(key) {
  if (line?.key === key && line.w.readyState < 2) return line.up; const w = new WebSocket(`${cfg.humain.replace(/^http/, 'ws')}/socket.io/?EIO=4&transport=websocket`, { headers: { 'x-api-key': key, origin: cfg.humain } }), l = { key, w, asks: new Map(), lists: [], quiet: 0, parts: null }; w.binaryType = 'arraybuffer'; line = l;
  l.end = (e) => { if (line === l) line = null; for (const a of l.asks.values()) a.fail(e); l.asks.clear(); l.lists.splice(0).forEach((a) => a.fail(e)); clearTimeout(l.quiet); try { w.close(); } catch { /* it is closed */ } };
  l.up = new Promise((ok, no) => {
    const t = setTimeout(() => { no(broke('شركة الصوت ما ردت.')); l.end(broke('شركة الصوت ما ردت.')); }, cfg.voiceMs);
    const event = ([name, d], bin) => {
      if (name === 'tts_audio' && bin) { const b = Buffer.from(bin); if (b.length < 17) return; l.asks.get(hex(b.subarray(0, 16)))?.add(b.subarray(17), b[16] !== 0); }
      else if (name === 'tts_voice_list_result') l.lists.splice(0).forEach((a) => a.ok(d)); else if (name === 'error') { const e = broke(WHY(d?.code || '', d?.status), { code: d?.code }); if (d?.id && l.asks.has(d.id)) l.asks.get(d.id).fail(e); else if (/VOICE_LIST/.test(d?.code || '')) l.lists.splice(0).forEach((a) => a.fail(e)); else for (const a of [...l.asks.values()]) a.fail(e); }
    };
    w.onmessage = ({ data }) => {
      if (typeof data !== 'string') { const p = l.parts; l.parts = null; if (p) event(p, data); return; } const kind = data[0], rest = data.slice(1);
      if (kind === '0') w.send('40'); else if (kind === '2') w.send('3'); else if (kind === '1') l.end(broke('انقطع الخط مع شركة الصوت.')); else if (kind === '4') { const k = rest[0], j = rest.slice(1); try { if (k === '0') { clearTimeout(t); ok(l); } else if (k === '4') { clearTimeout(t); const e = broke(WHY('AUTH')); no(e); l.end(e); } else if (k === '1') l.end(broke('انقطع الخط مع شركة الصوت.')); else if (k === '2') event(JSON.parse(j)); else if (k === '5') l.parts = JSON.parse(j.replace(/^\d+-/, '')); } catch (e) { log('tongue', e.message); } }
    };
    w.onerror = () => { clearTimeout(t); const e = broke('ما قدرنا نوصل لشركة الصوت.', { shut: true }); no(e); l.end(e); }; w.onclose = () => { clearTimeout(t); const e = broke('انقطع الخط مع شركة الصوت.', { shut: true }); no(e); l.end(e); };
  }); l.up.catch(() => {}); return l.up;
}
const rest = (l) => { clearTimeout(l.quiet); l.quiet = setTimeout(() => { if (!l.asks.size) l.end(broke('')); }, 60e3); l.quiet.unref?.(); };
const humain = {
  say: async (text, voice, key) => { const l = await dial(key), id = randomUUID(); return new Promise((ok, no) => { const got = [], t = setTimeout(() => fin(broke('شركة الصوت تأخرت.')), cfg.voiceMs), fin = (e) => { clearTimeout(t); l.asks.delete(id); rest(l); if (e) no(e); else ok(Buffer.concat(got)); }; l.asks.set(id, { add: (b, last) => { if (b.length) got.push(b); if (last) fin(); }, fail: fin }); l.w.send(`42${JSON.stringify(['tts', { id, text, model: 'nebula', voice_id: voice }])}`); }); },
  list: async (key) => {
    let l; try { l = await dial(key); } catch (e) { // a line that is refused does not say why: the same question once more, without a line
      if (e.shut) { const r = await fetch(`${cfg.humain}/socket.io/?EIO=4&transport=polling`, { headers: { 'x-api-key': key, origin: cfg.humain }, signal: AbortSignal.timeout(cfg.voiceMs) }).catch(() => null); if (r && r.status >= 400) throw broke(WHY('', r.status), { st: r.status }); } throw e; }
    const d = await new Promise((ok, no) => { const t = setTimeout(() => a.fail(broke('شركة الصوت ما ردت.')), cfg.voiceMs), a = { ok: (x) => { clearTimeout(t); ok(x); }, fail: (e) => { clearTimeout(t); l.lists = l.lists.filter((x) => x !== a); no(e); } }; l.lists.push(a); l.w.send('42["tts_voice_list"]'); }); rest(l);
    return (Array.isArray(d) ? d : d?.voices || d?.data || []).map((x) => { const p = x.profile || {}, n = String(x.label || x.name || x.id), g = String(p.speaker?.gender || '').toLowerCase(); return { id: String(x.id), name: n.replace(/^mul_/, '').replace(/^./, (c) => c.toUpperCase()), sex: /^f/.test(g) || /nourah|sara|noura|reem|layla/i.test(n) ? 'f' : 'm', from: String(p.speaker?.dialect || '') }; });
  },
};
const shared = new Map(), eleven = {
  say: async (text, voice, key) => { let r; try { r = await fetch(`${cfg.eleven}/v1/text-to-speech/${encodeURIComponent(voice)}?output_format=pcm_24000`, { method: 'POST', headers: { 'xi-api-key': key, 'content-type': 'application/json' }, body: JSON.stringify({ text, model_id: 'eleven_flash_v2_5', voice_settings: { stability: 0.42, similarity_boost: 0.8, style: 0.35 } }), signal: AbortSignal.timeout(cfg.voiceMs) }); } catch { throw broke('ما قدرنا نوصل لشركة الصوت.'); } if (!r.ok) { const t = await r.text(); throw broke(WHY(/"status"\s*:\s*"([^"]+)"/.exec(t)?.[1] || '', r.status), { st: r.status }); } return Buffer.from(await r.arrayBuffer()); },
  // their own voices, and out of their library those that people here have spoken: these one takes into one's account before they speak
  list: async (key) => {
    const ask = async (p) => { let r; try { r = await fetch(cfg.eleven + p, { headers: { 'xi-api-key': key }, signal: AbortSignal.timeout(cfg.voiceMs) }); } catch { throw broke('ما قدرنا نوصل لشركة الصوت.'); } if (!r.ok) throw broke(WHY('', r.status), { st: r.status }); return (await r.json()).voices || []; }, from = (v) => String(v.accent || v.labels?.accent || v.labels?.language || ''), sex = (v) => (/^f/i.test(v.gender || v.labels?.gender || '') ? 'f' : 'm');
    const own = (await ask('/v1/voices')).map((v) => ({ id: String(v.voice_id), name: String(v.name || v.voice_id), sex: sex(v), from: from(v) })), more = await Promise.all(['search=saudi&page_size=60', 'accent=saudi&page_size=60', 'accent=saudi&gender=female&page_size=40', 'gender=female&page_size=30'].map((q) => ask(`/v1/shared-voices?language=ar&sort=trending&${q}`).catch(() => [])));
    shared.clear(); for (const v of more.flat()) if (v.voice_id && v.public_owner_id && !own.some((x) => x.id === v.voice_id)) shared.set(String(v.voice_id), { id: String(v.voice_id), name: String(v.name || v.voice_id), sex: sex(v), from: from(v), far: true, pub: String(v.public_owner_id), pre: String(v.preview_url || '') }); return [...own, ...[...shared.values()].map(({ pub, pre, ...v }) => v)];
  },
  /** a voice out of the library into the account → its number there */
  take: async (id, key) => { const v = shared.get(id); if (!v) return id; let r; try { r = await fetch(`${cfg.eleven}/v1/voices/add/${encodeURIComponent(v.pub)}/${encodeURIComponent(id)}`, { method: 'POST', headers: { 'xi-api-key': key, 'content-type': 'application/json' }, body: JSON.stringify({ new_name: v.name.slice(0, 80) }), signal: AbortSignal.timeout(cfg.voiceMs) }); } catch { throw broke('ما قدرنا نوصل لشركة الصوت.'); } if (!r.ok) { const t = await r.text(); log('tongue', r.status, t.slice(0, 200)); throw broke(r.status === 401 ? WHY('', 401) : 'أصوات المكتبة تحتاج اشتراك عندهم (Starter أو أعلى).', { st: r.status }); } shared.delete(id); return String((await r.json().catch(() => null))?.voice_id || id); },
  /** a piece of it as they recorded it: this costs nothing */
  sample: async (id) => { const u = shared.get(id)?.pre; if (!u || !/^https:\/\//.test(u)) return null; const r = await fetch(u, { signal: AbortSignal.timeout(cfg.voiceMs) }).catch(() => null); return r?.ok ? Buffer.from(await r.arrayBuffer()) : null; },
};
const BY = { humain, eleven };
/** a voice that was chosen: it is taken into the account first, where that is needed */
export const takeVoice = (by, id, key) => (BY[by].take ? BY[by].take(id, key) : id), sampleOf = (id) => eleven.sample(id);
/** which voices this key may use; the ones from here first */
export async function voicesOf(by, key) { const near = (v) => (/saudi|najd|hijaz|سعود/i.test(v.from) || /nourah|sara|abdul|سعودي|saudi|najd|hijaz/i.test(v.name) ? 0 : /gulf|khal|arab|ar\b/i.test(v.from) ? 1 : 2); return (await BY[by].list(key)).sort((a, b) => near(a) - near(b)).slice(0, 140); }

// ---- sound
const LAW = (() => { const t = new Uint8Array(65536); for (let i = -32768; i < 32768; i++) { let s = i, sign = 0; if (s < 0) { s = -s; sign = 0x80; } s = Math.min(32635, s) + 132; let e = 7; for (let m = 0x4000; e > 0 && !(s & m); m >>= 1) e--; t[i & 0xffff] = ~(sign | (e << 4) | ((s >> (e + 3)) & 15)) & 0xff; } return t; })();
/** bare sound → mu-law, without the silence before and after it */
export function law(pcm) { const n = pcm.length >> 1, a = new Int16Array(n); for (let i = 0; i < n; i++) a[i] = pcm.readInt16LE(i * 2); let p = 0, q = n; while (p < n && Math.abs(a[p]) < 260) p++; while (q > p && Math.abs(a[q - 1]) < 200) q--; p = Math.max(0, p - 700); q = Math.min(n, q + 2600); const o = Buffer.alloc(q - p); for (let i = p; i < q; i++) o[i - p] = LAW[a[i] & 0xffff]; return o; }

const asked = new Map(); let since = 0;
function prune() { try { const l = fs.readdirSync(DIR).map((f) => { const p = path.join(DIR, f), s = fs.statSync(p); return { p, n: s.size, t: s.atimeMs || s.mtimeMs }; }).sort((a, b) => a.t - b.t); let all = l.reduce((a, x) => a + x.n, 0); for (const x of l) { if (all < MOST * 0.8) break; fs.rmSync(x.p, { force: true }); all -= x.n; } } catch { /* nothing kept yet */ } }
/** Somebody's words as sound. her: with a woman's voice; own: one of the app's own sentences, which is kept */
export function speak(text, { her = false, own = false, voice: chosen = '' } = {}) {
  const t = S().tongue, voice = chosen || (her ? t.her || t.him : t.him || t.her), k = sha(`${t.by}|${voice}|${text}`), file = path.join(DIR, k), was = asked.get(k); if (was) return was;
  const p = (async () => {
    if (own) try { return await fs.promises.readFile(file); } catch { /* the first time */ } if (!speaks()) throw broke('الصوت متوقف');
    let pcm; try { pcm = await BY[t.by].say(text, voice, t.key); } catch (e) { if (!e.shut) throw e; pcm = await BY[t.by].say(text, voice, t.key); } if (pcm.length < 2400) throw broke('شركة الصوت ما رجعت صوت.'); count('tongue', text.length, dayOf()); trouble = null; const b = law(pcm);
    if (own) try { await fs.promises.mkdir(DIR, { recursive: true }); await fs.promises.writeFile(`${file}.tmp`, b); await fs.promises.rename(`${file}.tmp`, file); if (++since % 60 === 0) prune(); } catch (e) { log('tongue', e.message); } return b;
  })(); asked.set(k, p); p.catch((e) => { trouble = { say: e.say || 'صار خلل غير متوقع.', at: now() }; log('tongue', e.message); }).finally(() => setTimeout(() => asked.delete(k), 45e3).unref?.()); return p;
}
