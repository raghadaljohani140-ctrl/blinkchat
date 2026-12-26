// The film of a gathering, drawn picture by picture on one canvas: that is what is watched, and what goes into a file, are the same thing. It begins with our face asleep, on which the
// eyes open; from one shot to the next it blinks; and at its end stand the names of those who were there.
import { canvas, bake, cover, size, small } from '../shared/picture.js';
import { clock, date, isIOS } from '../shared/util.js';
import { BUBBLE } from '../shared/ui.jsx';
import { FX, fxCss } from './bits.jsx';
import { audio } from './state.js';
import { bytes } from './lens.js';

export const W = 720, H = 1280; const ORANGE = '#ff6a13', PLUM = '#2a0f3a', NIGHT = '#14061d', FONT = 'Letters, Latin, "Geeza Pro", system-ui, sans-serif';
const INTRO = 2.7, OUTRO = 2.6, CLIP = 4.2, ROOM = 56, LID = 0.15; // seconds. ROOM: what all the shots together may take
// An iPhone whose bell is switched off lets no page make a sound by itself, unless the page says that something is being played; an older one is told so by a film without a sound
let hush; const aloud = (on) => { try { if (navigator.audioSession) navigator.audioSession.type = on ? 'playback' : 'auto'; else if (isIOS) { hush ||= Object.assign(new Audio(URL.createObjectURL(new Blob([bytes('UklGRigAAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YQQAAAAAAAAA')], { type: 'audio/wav' }))), { loop: true }); if (on) hush.play().catch(() => {}); else hush.pause(); } } catch { /* it is heard as the phone likes */ } };
const film = (s) => s.media.kind === 'video';
/** Which shots are in it, and how long each: all of them if they fit; otherwise everybody has one, then a second one, and so on, spread over the whole evening. */
export function plan(shots) {
  const all = [...shots].sort((a, b) => a.at - b.at), len = (s, still) => (film(s) ? Math.min(CLIP, Math.max(1.6, (s.media.secs || 3) - 0.1)) : still), sum = (l, still) => l.reduce((t, s) => t + len(s, still), 0);
  let still = all.length > 14 ? 1.6 : 1.9, take = all; if (sum(all, still) > ROOM) {
    still = 1.4; if (sum(all, still) > ROOM) { const by = new Map(); for (const s of all) by.set(s.user, [...(by.get(s.user) || []), s]); const turns = [...by.values()].map((l) => apart(l.length).map((i) => l[i])), got = []; let t = 0; for (let k = 0; turns.some((l) => l[k]); k++) for (const l of turns) if (l[k] && t + len(l[k], still) <= ROOM) { got.push(l[k]); t += len(l[k], still); } take = got.sort((a, b) => a.at - b.at); }
  }
  let t = INTRO; const scenes = [{ kind: 'in', t: 0, d: INTRO }]; for (const s of take) { const d = len(s, still); scenes.push({ kind: film(s) ? 'video' : 'image', s, t, d }); t += d; } scenes.push({ kind: 'out', t, d: OUTRO }); return { scenes, secs: t + OUTRO };
}
const apart = (n) => { let m = 1; while (m < n) m *= 2; return Array.from({ length: m }, (_, i) => { let r = 0, f = m / 2; for (let k = i; k > 0; k >>= 1) { if (k & 1) r += f; f /= 2; } return r; }).filter((x) => x < n); }; // 0, the middle, the quarters: however many of them are taken, they lie far from each other
const ease = (x) => { const k = Math.min(1, Math.max(0, x)); return k * k * (3 - 2 * k); };

// o: { name, at, shots, people, sound (its address), names: whether it says who took what, onTime, onEnd, onWait }
export function reel(board, o) {
  board.width = W; board.height = H; const c = board.getContext('2d', { alpha: false }), { scenes, secs } = plan(o.shots), who = new Map(o.people.map((u) => [u.id, u])), got = new Map(), face = new Path2D(BUBBLE), brand = new Image(), night = new Image(); brand.src = '/brand/wordmark.svg'; night.src = '/brand/wordmark-dark.svg';
  let t = 0, on = false, raf = 0, last = 0, dead = false, muted = false, ac, out, tune, song, rec = null, wait = 0; const nook = document.createElement('div'); nook.className = 'reelnook'; document.body.append(nook);
  // ---- what is needed next, fetched a little ahead and let go again
  function want(i) {
    const x = scenes[i]; if (!x?.s || got.has(i)) return got.get(i)?.ready; const g = { i, ready: null, ok: false }, m = x.s.media; got.set(i, g); if (m.thumb) { g.still = new Image(); g.still.src = `/media/${m.id}/thumb`; } /* there at once, and stands for one that does not come */ const fail = () => { g.bad = true; g.ok = true; };
    if (x.kind === 'image') g.ready = (async () => { try { const p = new Image(); p.src = `/media/${m.id}`; await p.decode(); const k = canvas(W, H); cover(k.getContext('2d'), p, W, H); if (x.s.fx) bake(k.getContext('2d'), W, H, FX[x.s.fx]?.[1]); await over(k, x.s); g.pic = k; g.ok = true; } catch { fail(); } })();
    else g.ready = new Promise((done) => { const v = document.createElement('video'); g.v = v; v.playsInline = true; v.setAttribute('playsinline', ''); v.preload = 'auto'; v.muted = true; v.src = `/media/${m.id}`; nook.append(v); let begun = false; const come = () => { if (begun) return; begun = true; v.pause(); try { v.currentTime = 0; } catch { /* it stands there already */ } g.ok = true; done(); }; v.onplaying = come; v.onerror = () => { fail(); done(); }; v.play()?.catch(() => { if (v.readyState >= 2) come(); else v.onloadeddata = come; }); over(null, x.s).then((p) => { g.over = p; }); });
    return g.ready;
  }
  const over = async (k, s) => { if (!s.overlay) return null; try { const p = new Image(); p.src = `/media/${s.overlay}`; await p.decode(); if (k) k.getContext('2d').drawImage(p, 0, 0, W, H); return p; } catch { return null; } };
  const letGo = (i) => { const g = got.get(i); if (!g) return; got.delete(i); if (g.v) { g.v.pause(); g.v.removeAttribute('src'); g.v.load(); g.v.remove(); } }, at = () => { let i = scenes.length - 1; while (i > 0 && scenes[i].t > t) i--; return i; };
  // ---- sound: one tune under all of it, which steps back when somebody speaks
  function hear() { if (ac) return; ac = audio(); out = ac.createGain(); out.gain.value = muted ? 0 : 1; out.connect(ac.destination); tune = ac.createGain(); tune.gain.value = 0; tune.connect(out); if (o.sound) load(o.sound); }
  let which = 0; async function load(url) { const my = ++which; try { const b = await ac.decodeAudioData(await (await fetch(url)).arrayBuffer()); if (dead || my !== which) return; quiet(); song = { b, src: null }; if (on) sing(); } catch { /* it goes on without */ } }
  const quiet = () => { try { song?.src?.stop(); } catch { /* it had not begun */ } if (song) song.src = null; }, sing = () => { if (!song || song.src) return; const s = ac.createBufferSource(); s.buffer = song.b; s.loop = true; s.connect(tune); s.start(0, t % song.b.duration); song.src = s; };
  const loud = (v, ms = 0.25) => { if (!tune) return; tune.gain.cancelScheduledValues(ac.currentTime); tune.gain.setTargetAtTime(v, ac.currentTime, ms / 3); };
  // ---- the pictures
  const lids = (p) => { if (p <= 0) return; const h = H / 2 + 6, mid = h * p, side = h * Math.min(1.12, p * 1.5), b = 2 * mid - side; c.fillStyle = NIGHT; c.beginPath(); c.moveTo(0, 0); c.lineTo(W, 0); c.lineTo(W, side); c.quadraticCurveTo(W / 2, b, 0, side); c.fill(); c.beginPath(); c.moveTo(0, H); c.lineTo(W, H); c.lineTo(W, H - side); c.quadraticCurveTo(W / 2, H - b, 0, H - side); c.fill(); }; // as an eye does it: the corners first
  function eyes(x, y, r, body, eye, open, wink) { // open: 0 asleep, 1 awake
    c.save(); c.translate(x - r, y - r * 0.98); c.scale(r / 50, r / 50); c.fillStyle = body; c.fill(face); c.strokeStyle = c.fillStyle = eye; c.lineWidth = 8; c.lineCap = 'round'; const lid = (cx_, k) => { c.beginPath(); c.moveTo(cx_ - 10.5, 44.5); c.quadraticCurveTo(cx_, 44.5 + 13 * (1 - k), cx_ + 10.5, 44.5); c.stroke(); };
    if (open < 0.5) { lid(34, open * 2); lid(66, open * 2); } else { const k = (open - 0.5) * 2, e = (cx_) => { c.beginPath(); c.ellipse(cx_, 47, 9.5, 9.5 * k, 0, 0, 7); c.fill(); }; e(34); if (wink) { c.beginPath(); c.moveTo(56, 50); c.quadraticCurveTo(66, 50 - 14 * k, 76, 50); c.stroke(); } else e(66); } c.restore();
  }
  const words = (s, x, y, px, col, { align = 'center', max = W - 90 } = {}) => { c.font = `700 ${px}px ${FONT}`; c.textAlign = align; c.textBaseline = 'middle'; c.direction = 'rtl'; let k = px; while (c.measureText(s).width > max && k > 18) { k -= 2; c.font = `700 ${k}px ${FONT}`; } c.fillStyle = col; c.fillText(s, x, y); };
  function intro(k) { const open = ease((k - 1.1) / 0.28), up = 1 + 0.05 * Math.sin(k * 2.2) * (1 - open) + 0.16 * Math.sin(Math.PI * Math.min(1, Math.max(0, (k - 1.1) / 0.4))), a = ease((k - 1.25) / 0.35); c.fillStyle = ORANGE; c.fillRect(0, 0, W, H); eyes(W / 2, 500, 170 * up, PLUM, ORANGE, open, k > 1.95); c.globalAlpha = a; words(o.name, W / 2, 800 + 26 * (1 - a), 64, PLUM); words(date(o.at), W / 2, 880 + 26 * (1 - a), 32, PLUM); c.globalAlpha = 1; }
  function outro(k) {
    c.fillStyle = ORANGE; c.fillRect(0, 0, W, H); const w = k > 1.25, a = ease(k / 0.4); eyes(W / 2, 430, 120, PLUM, ORANGE, 1, w); c.globalAlpha = a; if (o.names) { const n = o.people.map((u) => u.name), l = []; let r = ''; c.font = `700 36px ${FONT}`; for (const x of n.slice(0, 24)) { const y = r ? `${r} · ${x}` : x; if (c.measureText(y).width > W - 120 && r) { l.push(r); r = x; } else r = y; } if (r) l.push(r); l.slice(0, 7).forEach((x, i) => words(x, W / 2, 640 + i * 56, 36, PLUM)); } else words(o.name, W / 2, 650, 52, PLUM);
    if (brand.complete && brand.naturalWidth) { const w_ = 330, h = (w_ * brand.naturalHeight) / brand.naturalWidth; c.drawImage(brand, (W - w_) / 2, H - 170, w_, h); } c.globalAlpha = 1;
  }
  function shot(i, k) {
    const x = scenes[i], g = got.get(i), src = g?.pic || (g?.v?.readyState >= 2 ? g.v : null) || (g?.still?.complete && g.still.naturalWidth ? g.still : null); if (!src) { if (!g?.kept) { c.fillStyle = NIGHT; c.fillRect(0, 0, W, H); } } else {
      const [w, h] = size(src), z = x.kind === 'image' ? 1 + 0.07 * (i % 2 ? k / x.d : 1 - k / x.d) : 1, f = Math.max(W / w, H / h) * z, wide = w / h > 0.8; if (g.v && x.s.fx && 'filter' in c) c.filter = fxCss(x.s.fx) || 'none'; if (wide && g.v) { c.fillStyle = NIGHT; c.fillRect(0, 0, W, H); const n = Math.min(W / w, H / h); c.drawImage(src, (W - w * n) / 2, (H - h * n) / 2, w * n, h * n); } else c.drawImage(src, (W - w * f) / 2, (H - h * f) / 2, w * f, h * f); if (g.v && x.s.fx && 'filter' in c) c.filter = 'none'; if (g.v && g.over) c.drawImage(g.over, 0, 0, W, H); }
    const s = c.createLinearGradient(0, H - 260, 0, H); s.addColorStop(0, 'rgba(20,6,29,0)'); s.addColorStop(1, 'rgba(20,6,29,.62)'); c.fillStyle = s; c.fillRect(0, H - 260, W, 260);
    if (o.names) words(who.get(x.s.user)?.name || '', W - 44, H - 104, 38, '#fff', { align: 'right', max: 420 }); words(clock(x.s.at), W - 44, H - (o.names ? 56 : 76), 27, 'rgba(255,255,255,.86)', { align: 'right' }); if (night.complete && night.naturalWidth) { const w_ = 176, h = (w_ * night.naturalHeight) / night.naturalWidth; c.globalAlpha = 0.95; c.drawImage(night, 44, H - 70 - h / 2, w_, h); c.globalAlpha = 1; }
  }
  function draw() { const i = at(), x = scenes[i], k = t - x.t, left = x.d - k; if (x.kind === 'in') intro(k); else if (x.kind === 'out') outro(k); else shot(i, k); if (i > 0 && k < LID + 0.03) lids(1 - ease(k / (LID + 0.03))); if (i < scenes.length - 1 && left < LID) lids(ease(1 - left / LID)); }
  // ---- its clock. A shot that has not come yet is waited for with the eyes shut
  let cur = -1; function enter(i) { if (cur === i) return; const old = got.get(cur)?.v; if (old) old.pause(); cur = i; for (const k of [...got.keys()]) if (k < i - 1 || k > i + 4) letGo(k); for (let k = i + 1; k <= i + 3; k++) want(k); const x = scenes[i], g = got.get(i); if (g?.v) { voice(g); g.v.play()?.catch(() => { g.v.muted = true; g.v.play()?.catch(() => {}); }); } loud(x.kind === 'video' ? 0.22 : x.kind === 'out' ? 0.7 : 0.85); }
  function voice(g) { try { if (!g.node) { g.node = ac.createMediaElementSource(g.v); g.node.connect(out); } g.v.muted = false; g.v.volume = 1; } catch { /* without its voice */ } }
  function tick(now) {
    if (!on) return; raf = requestAnimationFrame(tick); const step = Math.min(0.1, (now - last) / 1000); if (rec && now - last < 30) return; last = now; const i = at(), next = scenes[i + 1], due = next && t + step >= next.t, g = due && got.get(i + 1);
    if (due && next.s && !(g && g.ok)) { want(i + 1); if (!wait) { wait = now; if (rec?.r.state === 'recording') rec.r.pause(); o.onWait?.(true); } if (now - wait < (rec ? 15e3 : 5e3)) { t = next.t - 0.001; draw(); return; } got.get(i + 1).ok = true; } if (wait) { wait = 0; if (rec?.r.state === 'paused') rec.r.resume(); o.onWait?.(false); }
    t = Math.min(secs, t + step); enter(at()); draw(); o.onTime?.(t / secs); if (t >= secs) { pause(); if (rec) rec.end(); else o.onEnd?.(); }
  }
  function play() { if (on || dead) return; hear(); aloud(true); if (ac.state !== 'running') ac.resume().catch(() => {}); if (t >= secs) { t = 0; cur = -1; } on = true; last = performance.now(); sing(); const g = got.get(cur); if (g?.v) g.v.play()?.catch(() => {}); if (cur < 0) for (let k = 1; k <= 3; k++) want(k); raf = requestAnimationFrame(tick); }
  function pause() { if (!on) return; on = false; aloud(false); cancelAnimationFrame(raf); quiet(); got.get(cur)?.v?.pause(); }
  draw(); brand.onload = night.onload = () => { if (!on && !dead) draw(); }; document.fonts?.load(`700 40px Letters`, 'لمّة').then(() => { if (!on && !dead) draw(); }).catch(() => {});
  return {
    /** The picture at a moment, once all it needs is there. */
    async still(x) { pause(); t = Math.min(secs, Math.max(0, x)); const i = at(); await want(i); const g = got.get(i); if (g?.v) await new Promise((ok) => { g.v.onseeked = ok; g.v.currentTime = Math.max(0, t - scenes[i].t); setTimeout(ok, 1500); }); for (const k of [...got.keys()]) if (k !== i) letGo(k); draw(); },
    secs, scenes, play, pause, get on() { return on; }, get t() { return t; }, mute(x) { muted = x; if (out && !rec) out.gain.value = x ? 0 : 1; }, tune(url) { o.sound = url; quiet(); song = null; if (ac && url) load(url); },
    /** From its beginning into a file, as fast as it plays. → { blob, thumb, w, h, secs } */
    async take(mimes, bits = 6e6) {
      pause(); t = 0; cur = -1; hear(); if (ac.state !== 'running') await Promise.race([ac.resume().catch(() => {}), new Promise((ok) => setTimeout(ok, 700))]); for (let k = 1; k <= 3; k++) await want(k); const mix = ac.createMediaStreamDestination(); out.gain.value = 1; out.disconnect(); out.connect(mix); const ear = ac.createGain(); ear.gain.value = muted ? 0 : 1; out.connect(ear); ear.connect(ac.destination);
      draw(); const stream = new MediaStream([...board.captureStream(30).getVideoTracks(), ...mix.stream.getAudioTracks()]), mimeType = mimes.find((m) => MediaRecorder.isTypeSupported(m)), r = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: bits, audioBitsPerSecond: 128e3 }), parts = [];
      try { return await new Promise((ok, no) => { r.ondataavailable = (e) => e.data.size && parts.push(e.data); r.onerror = () => no(new Error('ما قدرنا نجهز الفيلم. جرّب مرة ثانية.')); r.onstop = async () => { try { const x = canvas(W, H); intro(2); x.getContext('2d').drawImage(board, 0, 0); ok({ kind: 'video', blob: new Blob(parts, { type: (r.mimeType || 'video/mp4').split(';')[0] }), thumb: await small(x), w: W, h: H, secs }); } catch (e) { no(e); } }; rec = { r, end: () => setTimeout(() => r.state !== 'inactive' && r.stop(), 120), quit: () => { if (r.state !== 'inactive') { r.onstop = null; r.stop(); } no(Object.assign(new Error(), { quit: true })); } }; r.start(500); play(); }); }
      finally { rec = null; stream.getTracks().forEach((x) => x.stop()); if (!dead) { out.disconnect(); out.connect(ac.destination); out.gain.value = muted ? 0 : 1; } }
    },
    quit: () => rec?.quit(), end() { dead = true; pause(); rec?.quit(); for (const k of [...got.keys()]) letGo(k); nook.remove(); try { out?.disconnect(); } catch { /* never begun */ } },
  };
}
