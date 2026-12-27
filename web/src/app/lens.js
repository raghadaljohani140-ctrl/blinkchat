// The camera behind the camera screen, in two forms with one handle: the iPhone app's own camera, whose live picture lies under the page
// (ios/App/Camera.swift), and the browser's. Both give the same kind of shot: { kind, blob, base? | thumb, w, h, secs }.
import { buzz, native } from '../shared/util.js';
import { bitmap, canvas, cover, small, toBlob } from '../shared/picture.js';

export const W = 1080, H = 1920, appCam = native?.cam; // newer versions of the iPhone app have it
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
const say = (why, m) => Object.assign(new Error(m), { why });

export const bytes = (s) => { const r = atob(s), a = new Uint8Array(r.length); for (let i = 0; i < r.length; i++) a[i] = r.charCodeAt(i); return a; };
export const seeThrough = (on) => document.documentElement.classList.toggle('lens', on); // the page lets the picture under it show
const WHY = { denied: 'اسمح للتطبيق باستخدام الكاميرا من إعدادات الجوال، أو اختر صورة من الجهاز.', mic: 'اسمح للتطبيق بالمايك من إعدادات الجوال عشان يتسجل الصوت.', busy: 'الكاميرا مشغولة، جرّب مرة ثانية.' };
let left = -1e4, stands = false; // left: when the app's own camera was last asked to let go: it holds on for half a second. stands: it has let go at once, and its last picture is still there under the page (the app from v 7 on)
export const shed = () => { if (!stands) return; stands = false; seeThrough(false); appCam('gone'); }; // the other camera has a picture now
export function appLens(place) { // place(): where the picture lies on the page, or nothing when the screen is gone
  let turn = 0, eye = 0; const ask = async (a, o) => { const r = (await appCam(a, o)) || {}; if (r.err) throw say(r.err, WHY[r.err] || 'ما قدرنا نشغل الكاميرا.'); return r; };
  return {
    app: true,
    async open(side) {
      const my = ++turn, box = place(); clearInterval(eye); if (!box) return null; stands = false; seeThrough(true); let at = JSON.stringify(box), r; try { r = await ask('open', { side, ...JSON.parse(at) }); } catch (e) { if (my === turn) seeThrough(false); throw e; } if (my !== turn) return null;
      eye = setInterval(() => { const b = place(), x = b && JSON.stringify(b); if (x && x !== at) { at = x; appCam('place', b); } }, 150); return r; // the phone tells the page about its notch a moment late, and the picture moves with it
    },
    close(keep = 0, still = false) { turn++; clearInterval(eye); stands = still && native.v >= 7; if (!stands) seeThrough(false); left = performance.now() - (stands ? 400 : 0); appCam('close', { keep, still: stands }); }, // keep: seconds it stays warm for a quick return; still: the browser's camera takes over
    async photo({ flash, mirror }) { const r = await ask('photo', { flash, mirror }), blob = new Blob([bytes(r.data)], { type: 'image/jpeg' }); return { kind: 'image', blob, base: await bitmap(blob) }; },
    rec: ({ flash, secs }) => ask('rec', { flash, secs }),
    async stop() {
      const r = await ask('stop'); if (!r.size) return null; const parts = [];
      for (let i = 0, got = 0; got < r.size; i++) { const b = bytes((await ask('part', { i })).data || ''); if (!b.length) throw say('lost', 'ما قدرنا نجهز الفيديو.'); got += b.length; parts.push(b); }
      appCam('drop'); return { kind: 'video', blob: new Blob(parts, { type: 'video/mp4' }), thumb: new Blob([bytes(r.thumb)], { type: 'image/jpeg' }), w: r.w, h: r.h, secs: r.secs };
    },
    zoom: (z) => { appCam('zoom', { z }); }, focus: (x, y) => { appCam('focus', { x, y }); },
  };
}

export const MIMES = ['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
// video(): the element that shows the picture; fresh(): a new one in its place. iPhones draw the picture small and turned when a second
// stream is put into the element that showed the first, so every stream gets its own.
// face: what draws the face filters over that picture (face.js), if somebody wants them. Then the photo and the film are taken from its canvas
export function webLens(video, fresh, { white, note, face }) {
  let s = null, rec = null, side = 'user', turn = 0;
  const stop = () => { s?.getTracks().forEach((t) => t.stop()); s = null; }, eye = () => s?.getVideoTracks()[0], can = () => eye()?.getCapabilities?.() || {};
  const torch = async (on) => { try { if (can().torch) { await eye().applyConstraints({ advanced: [{ torch: on }] }); return true; } } catch { /* no lamp */ } return false; };
  const ear = { echoCancellation: true, noiseSuppression: true }, open = async (to, audio) => {
    if (!navigator.mediaDevices?.getUserMedia) throw say('none', 'المتصفح ما يدعم الكاميرا. اختر صورة من الجهاز.'); const my = ++turn; let x; if (face && appCam) { await sleep(Math.max(0, left + 620 - performance.now())); if (my !== turn) return null; }
    const get = async (o, k = 0) => { try { return await navigator.mediaDevices.getUserMedia(o); } catch (e) { if (!face || !appCam || k > 2 || my !== turn || e?.name === 'NotAllowedError') throw e; await sleep(450); return get(o, k + 1); } }; // the other camera may still be on its way out
    try { x = await get({ video: { facingMode: to, width: { ideal: 1920 }, height: { ideal: 1080 }, frameRate: { ideal: 30 } }, audio: audio && !face ? ear : false }); } catch (e) { if (my !== turn) return null; throw e?.name === 'NotAllowedError' ? say('denied', 'اسمح للتطبيق باستخدام الكاميرا من إعدادات المتصفح، أو اختر صورة من الجهاز.') : say('none', 'ما لقينا كاميرا على هذا الجهاز. اختر صورة من الجهاز.'); }
    if (my !== turn) { x.getTracks().forEach((t) => t.stop()); return null; } // the screen was left meanwhile
    stop(); s = x; side = to; const v = fresh(); if (!v) { stop(); return null; } v.srcObject = x; await v.play().catch(() => {}); if (my !== turn) return null;
    const z = can().zoom; return z ? { min: z.min || 1, max: Math.min(8, z.max) } : {};
  };
  return {
    open, close() { turn++; if (rec?.r.state === 'recording') rec.r.stop(); rec = null; stop(); face?.film(false); },
    async photo({ flash, mirror }) {
      const v = video(); if (!v?.videoWidth) return null; let lamp = false;
      if (flash) { lamp = side !== 'user' && (await torch(true)); if (!lamp) white(true); await sleep(lamp ? 320 : 700); }
      let c = face?.still(W, H, side === 'user' && mirror); if (!c) { c = canvas(W, H); cover(c.getContext('2d'), v, W, H, side === 'user' && mirror); } if (lamp) torch(false); white(false); buzz(); return { kind: 'image', blob: await toBlob(c, 'image/jpeg', 0.92), base: c };
    },
    async rec({ flash, mute }) { // mute: a sound plays along, and it is that one that will be heard: no microphone
      if (!window.MediaRecorder) throw say('none', 'جهازك ما يدعم تسجيل الفيديو من هنا. اختر فيديو من الصور.');
      if (!mute && !s?.getAudioTracks().length) { try { if (face) (await navigator.mediaDevices.getUserMedia({ audio: ear })).getAudioTracks().forEach((t) => (s ? s.addTrack(t) : t.stop())); else await open(side, true); } catch { note('ما قدرنا نفتح المايك، التصوير بدون صوت'); } } if (!s) throw say('busy', WHY.busy); if (flash && side !== 'user') torch(true);
      const mimeType = MIMES.find((m) => MediaRecorder.isTypeSupported(m)), from = face?.film(true) ? new MediaStream([...face.stream().getVideoTracks(), ...(mute ? [] : face.sound?.(s) || s.getAudioTracks())]) : s, r = new MediaRecorder(from, { mimeType, videoBitsPerSecond: from === s ? 3.2e6 : 4.5e6, audioBitsPerSecond: 96e3 }), parts = []; r.ondataavailable = (e) => e.data.size && parts.push(e.data); r.start(500); rec = { r, parts, at: performance.now(), own: from === s ? null : from.getVideoTracks() };
    },
    async stop() {
      if (!rec) return null; const { r, parts, at, own } = rec, secs = (performance.now() - at) / 1000; rec = null; await new Promise((ok) => { r.onstop = ok; setTimeout(ok, 6000); /* an iPhone never says that it is over when its microphone gave nothing */ if (r.state === 'recording') r.stop(); else ok(); }); torch(false); own?.forEach((t) => t.stop());
      const blob = new Blob(parts, { type: (r.mimeType || 'video/webm').split(';')[0] }), v = video(); if (secs < 0.7 || !v?.videoWidth || blob.size < 2000) { face?.film(false); if (secs > 1.5) throw say('busy', 'ما قدرنا نسجّل الفيديو. جرّب مرة ثانية.'); return null; } let c = face?.still(720, 1280, false); face?.film(false); if (!c) { c = canvas(v.videoWidth, v.videoHeight); c.getContext('2d').drawImage(v, 0, 0); } return { kind: 'video', blob, thumb: await small(c), w: c.width, h: c.height, secs };
    },
    zoom: (z) => { if (can().zoom) eye().applyConstraints({ advanced: [{ zoom: z }] }).catch(() => {}); },
  };
}
