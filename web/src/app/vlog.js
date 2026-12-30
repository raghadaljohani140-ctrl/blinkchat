// Plays the vlog of a gathering (tale.js) on one canvas, and writes what it plays into a file: what was looked at and what comes out are the same thing. In the editor (vlog.jsx) the same player shows one clip
// again and again, without its words, which lie on it as things to be pushed about. A video is the clock of its own clip: the next one comes when it is over, not when somebody thinks it should be.
import { bake, canvas, cover, matrix, size, small } from '../shared/picture.js';
import { FX } from './fx.js';
import { audio } from './state.js';
import { draw as paintAll } from './editor.jsx';
import { filterOf, letters } from './filters.js';
import { aloud } from './reel.js';
import { layout, ready as fonts, strip } from './type.jsx';
import { line, seen } from './tale.js';

export const W = 1080, H = 1920; const NIGHT = '#14061d', SOFT = 0.4, LID = 0.15, END = 1.3;
const ease = (x) => { const k = Math.min(1, Math.max(0, x)); return k * k * (3 - 2 * k); };

// ---- the colours of a video, picture by picture. A canvas of an iPhone knows no filters, so the chip does it
function dyer() {
  let g, c, p, u; try { c = canvas(8, 8); g = c.getContext('webgl', { premultipliedAlpha: false, preserveDrawingBuffer: true, alpha: false }); const sh = (t, s) => { const x = g.createShader(t); g.shaderSource(x, s); g.compileShader(x); g.attachShader(p, x); }; p = g.createProgram(); sh(g.VERTEX_SHADER, 'attribute vec2 a;varying vec2 v;void main(){v=vec2(a.x*.5+.5,.5-a.y*.5);gl_Position=vec4(a,0.,1.);}'); sh(g.FRAGMENT_SHADER, 'precision mediump float;varying vec2 v;uniform sampler2D t;uniform vec4 r,g,b;void main(){vec4 c=vec4(texture2D(t,v).rgb,1.);gl_FragColor=vec4(dot(c,r),dot(c,g),dot(c,b),1.);}'); g.linkProgram(p); g.useProgram(p); const b = g.createBuffer(); g.bindBuffer(g.ARRAY_BUFFER, b); g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), g.STATIC_DRAW); g.enableVertexAttribArray(0); g.bindAttribLocation(p, 0, 'a'); g.vertexAttribPointer(g.getAttribLocation(p, 'a'), 2, g.FLOAT, false, 0, 0); g.bindTexture(g.TEXTURE_2D, g.createTexture()); for (const [k, v] of [[g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE], [g.TEXTURE_MIN_FILTER, g.LINEAR], [g.TEXTURE_MAG_FILTER, g.LINEAR]]) g.texParameteri(g.TEXTURE_2D, k, v); u = ['r', 'g', 'b'].map((k) => g.getUniformLocation(p, k)); if (!g.getProgramParameter(p, g.LINK_STATUS)) g = null; } catch { g = null; }
  return (src, list) => { if (!g || g.isContextLost()) return src; try { const [a, b] = size(src), k = Math.min(1, H / Math.max(a, b)), w = Math.round(a * k), h = Math.round(b * k); if (c.width !== w || c.height !== h) { c.width = w; c.height = h; g.viewport(0, 0, w, h); } g.texImage2D(g.TEXTURE_2D, 0, g.RGB, g.RGB, g.UNSIGNED_BYTE, src); const m = matrix(list); u.forEach((x, i) => g.uniform4f(x, m[i * 4], m[i * 4 + 1], m[i * 4 + 2], m[i * 4 + 3] / 255)); g.drawArrays(g.TRIANGLES, 0, 3); return c; } catch { return src; } };
}
/** how a clip lies on the screen: filling it, or whole with itself, blurred, behind it */
export const fits = (c, w, h) => c.fit || (w / h > 0.8 ? 'whole' : 'fill');

// o: { url(shot, small), place: { name, her, city }, onTime({ k, s, d, p }), onEnd, onWait }
export function vlog(board, o) {
  board.width = W; board.height = H; const x = board.getContext('2d', { alpha: false }), got = new Map(), real = new Map(), words = new Map(), dye = dyer(), nook = document.createElement('div'); nook.className = 'reelnook'; document.body.append(nook);
  let p = null, shots = new Map(), L = { scenes: [], secs: 0 }, i = 0, s = 0, on = false, dead = false, raf = 0, last = 0, solo = null, bare = false, muted = false, held = false, rec = null, wait = 0, stuck = 0, was = -1, prev = null, since = 9, ac, out, tune, song = null, which = 0;
  const now = () => L.scenes[i], time = () => (now() ? now().t + Math.min(s, now().d) : 0);

  // ---- what is needed next is fetched ahead, and let go again behind
  function want(sc) {
    if (!sc) return null; const k = sc.c.k; if (got.has(k)) return got.get(k); const m = sc.s.media, g = { k, ok: false, s: sc.s }; got.set(k, g); const fail = () => { g.bad = true; g.ok = true; };
    if (m.thumb || sc.s.own) { g.still = new Image(); g.still.src = o.url(sc.s, true); }
    const over = sc.s.overlay ? (async () => { try { const q = new Image(); q.src = `/media/${sc.s.overlay}`; await q.decode(); g.over = q; } catch { /* without it */ } })() : null;
    if (!sc.film) g.ready = (async () => { try { const q = new Image(); q.src = o.url(sc.s); await q.decode(); g.img = q; await over; } catch { fail(); } g.ok = true; if (!on) draw(); })();
    else g.ready = new Promise((done) => { const v = document.createElement('video'); g.v = v; v.playsInline = true; v.setAttribute('playsinline', ''); v.preload = 'auto'; v.muted = true; let begun = false; const come = () => { if (begun) return; begun = true; if (now()?.c.k !== k || !on) { v.pause(); try { v.currentTime = 0; } catch { /* it stands there */ } } if (Number.isFinite(v.duration) && v.duration > 0.2) { real.set(k, v.duration); plan(); } g.ok = true; done(); if (!on) draw(); }; v.onplaying = come; v.onseeked = () => { if (!on) draw(); }; v.onerror = () => { fail(); done(); }; v.src = o.url(sc.s); nook.append(v); v.play()?.catch(() => { if (v.readyState >= 2) come(); else v.onloadeddata = come; }); });
    return g;
  }
  const letGo = (k) => { const g = got.get(k); if (!g) return; got.delete(k); if (g.pic) g.pic.width = 0; if (g.v) { g.v.onplaying = g.v.onerror = null; g.v.pause(); g.v.removeAttribute('src'); g.v.load(); g.v.remove(); } }; const near = () => { const keep = new Set(L.scenes.slice(Math.max(0, i - 1), i + 4).map((q) => q.c.k)); for (const k of [...got.keys()]) if (!keep.has(k)) letGo(k); for (let q = i; q < Math.min(L.scenes.length, i + 3); q++) want(L.scenes[q]); };
  const plan = () => { const k = now()?.c.k; L = line(p, shots, real); if (k) { const j = L.scenes.findIndex((q) => q.c.k === k); if (j >= 0) i = j; } i = Math.min(Math.max(0, i), Math.max(0, L.scenes.length - 1)); };

  // ---- the pictures. Colours, and what a filter lays over it, are made once for each clip
  const dyes = (sc) => [...(sc.film && FX[sc.s.fx] ? FX[sc.s.fx][1] : []), ...(FX[filterOf(sc.c.fx).fx]?.[1] || [])];
  function lay(g, sc, src) { const [w, h] = size(src); if (fits(sc.c, w, h) === 'whole') { if (!g.blur) { const a = canvas(18, 32); cover(a.getContext('2d'), g.still?.complete && g.still.naturalWidth ? g.still : src, 18, 32); if (!sc.film || g.still) g.blur = a; x.imageSmoothingQuality = 'high'; x.drawImage(a, 0, 0, W, H); } else x.drawImage(g.blur, 0, 0, W, H); x.fillStyle = 'rgba(20,6,29,.34)'; x.fillRect(0, 0, W, H); const n = Math.min(W / w, H / h); x.drawImage(src, (W - w * n) / 2, (H - h * n) / 2, w * n, h * n); } else { const f = Math.max(W / w, H / h); x.drawImage(src, (W - w * f) / 2, (H - h * f) / 2, w * f, h * f); } }
  function sheetOf(g, sc) { const F = filterOf(sc.c.fx); if (g.fk !== F.k) { g.fk = F.k; g.sheet = null; if (F.over) letters().then(() => { if (g.fk !== F.k || dead) return; const c = canvas(W, H); F.over(c.getContext('2d'), { ...o.place, now: new Date(sc.s.at) }); g.sheet = c; if (!on) draw(); }); } return g.sheet; }
  function base(sc) {
    const g = got.get(sc.c.k); let src = g?.img || (g?.v?.readyState >= 2 && !g.bad ? g.v : null) || (g?.still?.complete && g.still.naturalWidth ? g.still : null); if (!src) { x.fillStyle = NIGHT; x.fillRect(0, 0, W, H); return false; }
    const list = dyes(sc); if (g.img) { const tag = `${sc.c.fit || ''}|${sc.c.fx || ''}`; if (g.tag !== tag) { g.tag = tag; lay(g, sc, g.img); if (list.length) bake(x, W, H, list); if (g.over) x.drawImage(g.over, 0, 0, W, H); g.pic ||= canvas(W, H); g.pic.getContext('2d').drawImage(board, 0, 0); } else x.drawImage(g.pic, 0, 0); }
    else { lay(g, sc, list.length && src === g.v ? dye(src, list) : src); if (g.over) x.drawImage(g.over, 0, 0, W, H); } const sh = sheetOf(g, sc); if (sh) x.drawImage(sh, 0, 0); return true;
  }
  // a word is drawn once, at its size, and after that it is a picture that comes and goes
  function word(it) { let w = words.get(it.id); if (w && w.it === it) return w; const bar = strip(it), b = it.t === 'emoji' ? { w: 220, h: 230 } : layout(it), k = bar ? 1 : Math.min(3, it.s), m = bar ? 0 : 90 * k, c = canvas(Math.min(2600, b.w * k + m * 2), Math.min(2600, b.h * k + m * 2)), q = c.getContext('2d'); q.translate(c.width / 2 - (bar ? 0.5 : it.x) * W, c.height / 2 - it.y * H); paintAll(q, [], [{ ...it, s: bar ? it.s : k, r: bar ? it.r : 0 }]); w = { it, c, bar, k: bar ? 1 : it.s / k }; words.set(it.id, w); return w; }
  const inks = new Map(); function ink(c) { if (!c.ink?.length) return null; let q = inks.get(c.k); if (!q || q.ink !== c.ink) { const a = q?.a || canvas(W, H), z = a.getContext('2d'); z.clearRect(0, 0, W, H); paintAll(z, c.ink, []); q = { ink: c.ink, a }; inks.set(c.k, q); } return q.a; }
  function lids(q) { if (q <= 0) return; const h = H / 2 + 6, mid = h * q, side = h * Math.min(1.12, q * 1.5), b = 2 * mid - side; x.fillStyle = NIGHT; x.beginPath(); x.moveTo(0, 0); x.lineTo(W, 0); x.lineTo(W, side); x.quadraticCurveTo(W / 2, b, 0, side); x.fill(); x.beginPath(); x.moveTo(0, H); x.lineTo(W, H); x.lineTo(W, H - side); x.quadraticCurveTo(W / 2, H - b, 0, H - side); x.fill(); }
  function draw() {
    const sc = now(); if (!sc) { x.fillStyle = NIGHT; x.fillRect(0, 0, W, H); return; } base(sc); if (!bare) { const a = ink(sc.c); if (a) x.drawImage(a, 0, 0); for (const it of sc.c.items) { const v = seen(it, s, sc.d); if (v <= 0) continue; const w = word(it); x.save(); x.globalAlpha = v; x.translate(w.bar ? W / 2 : it.x * W, it.y * H); if (!w.bar) { x.rotate(it.r); const z = w.k * (0.94 + 0.06 * v); x.scale(z, z); } x.drawImage(w.c, -w.c.width / 2, -w.c.height / 2); x.restore(); } }
    if (solo || !p) return; if (p.way === 'soft' && prev && since < SOFT) { x.globalAlpha = 1 - ease(since / SOFT); x.drawImage(prev, 0, 0); x.globalAlpha = 1; } else if (p.way === 'lid') { if (i > 0 && s < LID) lids(1 - ease(s / LID)); if (i < L.scenes.length - 1 && sc.d - s < LID) lids(ease(1 - (sc.d - s) / LID)); }
  }

  // ---- what is heard: every clip as loud as its maker wants it, and under all of them one piece of music
  function hear() { if (ac) return; ac = audio(); out = ac.createGain(); out.gain.value = muted ? 0 : 1; out.connect(ac.destination); tune = ac.createGain(); tune.gain.value = 0; tune.connect(out); }
  async function load(url) { const my = ++which; hush(); song = null; if (!url) return; hear(); try { const b = await ac.decodeAudioData(await (await fetch(url)).arrayBuffer()); if (dead || my !== which) return; song = { b, url, src: null }; if (on && !wait) sing(); } catch { if (my === which) song = { url }; } }
  const hush = () => { try { song?.src?.stop(); } catch { /* it had not begun */ } if (song) song.src = null; }, sing = () => { if (!song?.b || song.src) return; const q = ac.createBufferSource(); q.buffer = song.b; q.loop = true; q.connect(tune); q.start(0, ((p.song?.at || 0) + time()) % song.b.duration); song.src = q; level(0.02); };
  const vol = (sc) => sc.c.vol ?? 1, level = (ms = 0.3) => { const sc = now(); if (!tune || !sc) return; const v = p.music * (p.duck && sc.film && vol(sc) > 0.05 ? 0.32 : 1), q = got.get(sc.c.k); tune.gain.cancelScheduledValues(ac.currentTime); tune.gain.setTargetAtTime(v, ac.currentTime, ms / 3); if (q?.gain) q.gain.gain.setTargetAtTime(vol(sc), ac.currentTime, 0.03); };
  const voice = (g) => { try { if (!g.gain) { g.gain = ac.createGain(); ac.createMediaElementSource(g.v).connect(g.gain); g.gain.connect(out); } g.v.muted = false; g.v.volume = 1; } catch { /* without its voice */ } };

  // ---- its clock
  function enter() { near(); was = i; const g = got.get(now()?.c.k); for (const [k, q] of got) if (q.v && k !== now()?.c.k) q.v.pause(); if (g?.v && g.ok) { try { if (Math.abs(g.v.currentTime - s) > 0.05) g.v.currentTime = s; } catch { /* it stands there */ } if (on) { hear(); voice(g); g.v.play()?.catch(() => { g.v.muted = true; g.v.play()?.catch(() => {}); }); } } if (on) level(); }
  function next() { if (solo) { s = 0; const g = got.get(now()?.c.k); if (g?.v) { try { g.v.currentTime = 0; } catch { /* it will */ } if (on) g.v.play()?.catch(() => {}); } if (song?.src) { hush(); sing(); } return; } if (i >= L.scenes.length - 1) { pause(); if (rec) rec.end(); else o.onEnd?.(); return; } if (p.way === 'soft') { prev ||= canvas(W, H); prev.getContext('2d').drawImage(board, 0, 0); since = 0; } i++; s = 0; was = -1; }
  const hold = (y, t) => { if (y) { if (!wait) { wait = t; hush(); if (rec?.r.state === 'recording') rec.r.pause(); o.onWait?.(true); } } else if (wait) { wait = 0; if (rec?.r.state === 'paused') rec.r.resume(); sing(); o.onWait?.(false); } };
  function tick(t) {
    if (!on) return; raf = requestAnimationFrame(tick); if (rec && t - last < 30) return; const step = Math.min(0.1, (t - last) / 1000); last = t; const sc = now(); if (!sc) { pause(); return; } const g = want(sc);
    if (!g.ok) { hold(true, t); if (rec && t - wait > 45e3) rec.bad(); if (rec || t - wait < 12e3) { draw(); return; } g.bad = g.ok = true; } if (was !== i) enter(); since += step;
    if (g.v && !g.bad) { const v = g.v, d = real.get(sc.c.k) || sc.d; if (held) { s = v.currentTime; } else if (v.ended || v.currentTime >= d - 0.012) { s = d; draw(); hold(false); say(); next(); return; } else { if (Math.abs(v.currentTime - s) < 0.001) { stuck += step; if (v.paused && stuck > 0.25) v.play()?.catch(() => {}); if (stuck > 0.6 && v.readyState < 3) hold(true, t); if (rec && wait && t - wait > 45e3) rec.bad(); } else { stuck = 0; hold(false); } s = v.currentTime; } }
    else { if (rec && g.bad) { rec.bad(); return; } hold(false); if (!held) s += step; if (s >= sc.d) { s = sc.d; draw(); say(); next(); return; } }
    if (tune && !solo && i === L.scenes.length - 1 && sc.d - s < END) tune.gain.setTargetAtTime(0, ac.currentTime, 0.35); draw(); if (rec && !rec.pic && time() > Math.min(1.2, L.secs / 3)) { const c = canvas(W, H); c.getContext('2d').drawImage(board, 0, 0); rec.pic = c; } say();
  }
  const say = () => { const sc = now(); if (sc) o.onTime?.({ k: sc.c.k, s, d: sc.d, p: L.secs ? time() / L.secs : 0 }); };
  function play() { if (on || dead || !L.scenes.length) return; hear(); aloud(true); if (ac.state !== 'running') ac.resume().catch(() => {}); if (!solo && i === L.scenes.length - 1 && s >= (now()?.d || 0) - 0.02) { i = 0; s = 0; } on = true; was = -1; last = performance.now(); stuck = 0; sing(); raf = requestAnimationFrame(tick); }
  function pause() { if (!on) return; on = false; wait = 0; o.onWait?.(false); aloud(false); cancelAnimationFrame(raf); hush(); got.get(now()?.c.k)?.v?.pause(); }

  return {
    get on() { return on; }, get secs() { return L.secs; }, get at() { return { k: now()?.c.k, s, d: now()?.d }; }, play, pause, draw,
    /** what it plays from now on; what lies on the screen changes at once */
    set(q, list) { p = q; shots = list; const k = now()?.c.k; plan(); if (k !== now()?.c.k) { s = 0; was = -1; } if (s > (now()?.d || 0)) s = 0; near(); const u = p.song?.url || null; if ((song?.url || null) !== u) load(u); else if (on) level(0.1); fonts(p.clips.flatMap((c) => c.items.filter((it) => it.t !== 'emoji'))).then(() => { if (!dead && !on) draw(); }); if (!on) draw(); },
    /** one clip again and again (its name), or all of them (nothing). bare: without what lies on it */
    only(k, no) { solo = k || null; bare = !!no; if (k) { const j = L.scenes.findIndex((q) => q.c.k === k); if (j >= 0 && j !== i) { i = j; s = 0; was = -1; } } if (on) { hush(); sing(); } since = 9; near(); if (!on) draw(); },
    go(k, t = 0) { const j = k ? L.scenes.findIndex((q) => q.c.k === k) : 0; if (j >= 0) i = j; s = t; was = -1; since = 9; near(); if (on) { hush(); sing(); } if (!on) { const g = got.get(now()?.c.k); if (g?.v && g.ok) try { g.v.currentTime = t; } catch { /* it will */ } draw(); } },
    /** a finger holds a moment of the clip (t), or lets go of it (nothing) */
    hold(t) { const g = got.get(now()?.c.k); if (t === undefined) { held = false; if (g?.v && on) g.v.play()?.catch(() => {}); return; } held = true; s = Math.min(t, now()?.d || 0); if (g?.v) { g.v.pause(); try { g.v.currentTime = Math.min(s, g.v.duration - 0.05 || s); } catch { /* not yet */ } } },
    mute(m) { muted = m; const g = rec ? rec.ear : out; if (g) g.gain.value = m ? 0 : 1; },
    forget: (k) => letGo(k), real,
    /** From its beginning into a file, as long as it lasts. → { blob, thumb, w, h, secs } */
    async take(mimes) {
      const no_ = 'جهازك لا يدعم حفظ الفيلم من هنا. جرّبه من تطبيق الآيفون.'; if (!window.MediaRecorder || !board.captureStream) throw new Error(no_); pause(); solo = null; bare = false; i = 0; s = 0; was = -1; since = 9; hear(); if (ac.state !== 'running') await Promise.race([ac.resume().catch(() => {}), new Promise((ok) => setTimeout(ok, 700))]); near(); await Promise.race([Promise.all(L.scenes.slice(0, 2).map((q) => want(q).ready)), new Promise((ok) => setTimeout(ok, 12e3))]); await fonts(p.clips.flatMap((c) => c.items.filter((it) => it.t !== 'emoji'))); words.clear();
      const mix = ac.createMediaStreamDestination(); out.gain.value = 1; out.disconnect(); out.connect(mix); const ear = ac.createGain(); ear.gain.value = muted ? 0 : 1; out.connect(ear); ear.connect(ac.destination); draw(); const mimeType = mimes.find((m) => MediaRecorder.isTypeSupported(m)); if (!mimeType) throw new Error(no_);
      const stream = new MediaStream([...board.captureStream(30).getVideoTracks(), ...mix.stream.getAudioTracks()]), r = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: L.secs > 240 ? 6e6 : 9e6, audioBitsPerSecond: 128e3 }), parts = [];
      try { return await new Promise((ok, no) => { r.ondataavailable = (e) => e.data.size && parts.push(e.data); r.onerror = () => no(new Error('تعذّر تجهيز الفيلم. حاول مرة أخرى.')); r.onstop = async () => { try { ok({ kind: 'video', blob: new Blob(parts, { type: (r.mimeType || 'video/mp4').split(';')[0] }), thumb: await small(rec?.pic || board), w: W, h: H, secs: L.secs }); } catch (e) { no(e); } }; const cut = (e) => { if (r.state !== 'inactive') { r.onstop = null; r.stop(); } pause(); no(e); }; rec = { r, ear, end: () => setTimeout(() => r.state !== 'inactive' && r.stop(), 160), quit: () => cut(Object.assign(new Error(), { quit: true })), bad: () => cut(new Error('تعذّر تحميل إحدى اللقطات، فلم نحفظ الفلوق ناقصًا. تأكد من الشبكة وحاول مرة أخرى.')) }; r.start(500); play(); }); }
      finally { rec = null; stream.getTracks().forEach((q) => q.stop()); if (!dead) { out.disconnect(); out.connect(ac.destination); out.gain.value = muted ? 0 : 1; } }
    },
    quit: () => rec?.quit(), end() { dead = true; pause(); rec?.quit(); for (const k of [...got.keys()]) letGo(k); nook.remove(); for (const q of inks.values()) q.a.width = 0; if (prev) prev.width = 0; try { out?.disconnect(); } catch { /* never begun */ } },
  };
}
