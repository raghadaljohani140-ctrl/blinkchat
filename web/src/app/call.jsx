import { useEffect, useRef, useState } from 'react';
import { PiPhoneFill, PiMicrophoneFill, PiMicrophoneSlashFill, PiVideoCameraFill, PiVideoCameraSlashFill, PiCameraRotateFill, PiSpeakerHighFill, PiCaretDownBold } from 'react-icons/pi';
import { api } from '../shared/api.js';
import { Avatar, IconBtn, oops, pick, toast } from '../shared/ui.jsx';
import { cx, mmss, native } from '../shared/util.js';
import { app, bus, me, ring } from './state.js';
import { tab } from './nav.jsx';

// One call at a time. Sound and picture travel directly between the two phones (WebRTC); the server only passes the introductions.
// The sound has a player of its own: iOS stops a video when the phone is locked, and the call would fall silent with it. That player stands beside the pages, so that a call goes on
// while somebody looks around in the app.
let pc, local, queueIce = [], stopRing = () => {}, facing = 'user', making = false, met = false; // making: something of ours is on its way to be agreed on; met: the two phones have agreed once
const set = (p) => app.set((s) => ({ call: s.call ? { ...s.call, ...p } : null })), cur = () => app.get().call, say = (what, data) => api(`/api/calls/${cur()?.id}`, { what, data });
async function mic(video) { try { return await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true }, video: video ? { facingMode: facing, width: { ideal: 1280 }, height: { ideal: 720 } } : false }); } catch (e) { if (video) { try { return await navigator.mediaDevices.getUserMedia({ audio: true }); } catch { /* falls to the message */ } } throw new Error(e?.name === 'NotAllowedError' ? 'اسمح للتطبيق باستخدام الميكروفون والكاميرا' : 'لم نجد ميكروفونًا على هذا الجهاز'); } }
function clean() { stopRing(); stopRing = () => {}; local?.getTracks().forEach((t) => t.stop()); local = null; pc?.close(); pc = null; queueIce = []; making = met = false; hush(); }
// ---- which way the voice comes out. A voice call begins at the ear, as with any phone, and a video call aloud. An iPhone sends the sound of a call to its loudspeaker, unless the
// player of the call has been given the earpiece (since iOS 18.4). It takes that only from a finger, and what comes after a wait may not count as one: so what the phone has to offer is
// known before the button is touched, and kept for the next call
const EAR = /receiver|earpiece|\bear\b|استقبال|مستقبل|الأذن/i, LOUD = /speaker|مكبر|سماعات/i; let voice = null, outs = null;
const player = () => { if (!voice) { voice = document.createElement('audio'); voice.autoplay = true; voice.setAttribute('playsinline', ''); voice.hidden = true; document.body.append(voice); } return voice; };
async function look() { if (!window.HTMLMediaElement?.prototype.setSinkId) { if (native && cur()) set({ ways: -1 }); return; } try { const l = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'audiooutput' && d.deviceId && d.deviceId !== 'default'); outs = l.length > 1 ? { l, ear: l.find((d) => EAR.test(d.label) && !LOUD.test(d.label)) } : null; } catch { return; } if (cur()) set({ ways: !outs ? 0 : outs.ear ? 2 : outs.l.length + 1 }); }
// An iPhone that has been told to leave the ear remembers it, but may keep the way it has until its sound is set up anew: so the loudspeaker is asked for, the kind of sound is named again,
// the player starts over, and the microphone is opened afresh in place of the old one. Only where the sound had been at the ear. Whoever touches the button reads when nothing helped
const turn = async (ear, tell) => {
  if (!outs?.ear) return; const v = player(), was = !!cur()?.ear; let ok = true; try { await v.setSinkId(ear ? outs.ear.deviceId : ''); } catch (e) { console.warn('sink', e?.name, e?.message); ok = false; }
  if (!ok && !ear) { v.srcObject && again(v.srcObject); ok = true; } // a player that nobody has sent anywhere speaks aloud
  if (!ok) { if (tell) toast('تعذّر تحويل الصوت. المس الزر مرة أخرى', 'bad'); return; } set({ ear }); native?.near?.(ear); if (!ear && was && !cur()?.video) await afresh().catch((e) => console.warn('afresh', e));
};
const again = (s) => { const o = voice; voice = null; const v = player(); v.srcObject = s; v.play().catch(() => {}); if (o) { o.srcObject = null; o.remove(); } };
async function afresh() {
  const a = navigator.audioSession; if (a) { try { a.type = 'auto'; a.type = 'play-and-record'; } catch { /* it does not know that one */ } } const o = local?.getAudioTracks()[0], q = pc, l = local, to = q?.getSenders().find((x) => x.track === o); if (o && to) { const n = (await mic(false)).getAudioTracks()[0]; if (pc !== q || local !== l) { n.stop(); return; } n.enabled = !cur()?.muted; await to.replaceTrack(n); l.removeTrack(o); l.addTrack(n); o.stop(); }
  const v = voice; if (v?.srcObject) { v.pause(); await v.play().catch(() => {}); }
}
const begin = (ear) => { set({ ear: false }); const first = turn(ear); return async () => { await Promise.all([look(), first]); if (cur() && !!cur().ear !== ear) await turn(ear); }; }; // with the touch itself if it is known by now, and else as soon as the microphone is on
const choose = () => pick([{ icon: <PiSpeakerHighFill />, label: 'مكبّر الصوت', do: () => player().setSinkId('').catch(oops) }, ...outs.l.map((d) => ({ icon: <PiPhoneFill />, label: d.label || 'سماعة الأذن', do: () => player().setSinkId(d.deviceId).catch(oops) }))]); // the phone has several, and says of none that it is the one at the ear
navigator.mediaDevices?.addEventListener?.('devicechange', () => { if (cur()) look(); });
function hush() { if (navigator.audioSession) { try { navigator.audioSession.type = 'auto'; } catch { /* as it is */ } } // the ear is given back too, or whatever plays while something is recorded would come out there. Without a finger the phone does not take that either: then with the next touch
  native?.near?.(false); const v = voice; if (!v) return; const off = () => { if (v.srcObject && !v.srcObject.getAudioTracks().some((t) => t.readyState === 'live')) v.srcObject = null; }; if (!v.sinkId) { off(); return; }
  v.setSinkId('').then(off, () => document.addEventListener('click', () => { if (!cur()) v.setSinkId('').then(off, off); }, { once: true, capture: true }));
}
function finish(msg) { clean(); if (cur()) { set({ st: 'over', msg }); setTimeout(() => { if (cur()?.st === 'over') app.set({ call: null }); }, 1500); } }
function peer(ice) {
  pc = new RTCPeerConnection({ iceServers: ice }); pc.onicecandidate = (e) => e.candidate && say('ice', e.candidate.toJSON()).catch(() => {}); pc.ontrack = (e) => { const s = new MediaStream([e.track]); if (e.track.kind === 'audio') { const v = player(); v.srcObject = s; v.play().catch(() => {}); } else { set({ remote: s, tick: Date.now() }); e.track.onunmute = () => set({ tick: Date.now() }); } }; pc.onnegotiationneeded = () => { if (met) offer().catch((x) => console.warn(x)); };
  pc.onconnectionstatechange = () => { const s = pc?.connectionState; if (s === 'connected') { stopRing(); set({ st: 'on', since: cur()?.since || Date.now() }); } if (s === 'failed') { toast('تعذّر توصيل الجهازين على هذه الشبكة', 'bad'); hang(); } if (s === 'disconnected') set({ st: 'weak' }); };
  local.getTracks().forEach((t) => pc.addTrack(t, local)); eye(local); return pc;
}
// iOS takes the camera away while the phone is locked: the other side sees the face of the profile meanwhile, and not a picture that has frozen
function eye(s) { const t = s.getVideoTracks()[0]; if (t) { t.onmute = () => cur()?.cam && say('state', { cam: false }).catch(() => {}); t.onunmute = () => cur()?.cam && say('state', { cam: true }).catch(() => {}); } }
// one of the two has something new to show. If both begin at once, whoever called goes first, and the other one takes it and answers with their own
async function offer() { making = true; try { const o = await pc.createOffer(); if (pc.signalingState !== 'stable') return; await pc.setLocalDescription(o); await say('offer', { type: o.type, sdp: o.sdp }); } finally { making = false; } }
export async function startCall(u, video) {
  if (cur()) { if (cur().user?.id === u.id) set({ small: false }); else toast('أنت في مكالمة', 'bad'); return; } if (!window.RTCPeerConnection) { toast('متصفحك لا يدعم المكالمات', 'bad'); return; } app.set({ call: { st: 'dial', user: u, video, out: true, muted: false, cam: video } }); const way = begin(!video);
  try { local = await mic(video); if (!cur()) { clean(); return; } set({ local, cam: video && local.getVideoTracks().length > 0 }); way(); const r = await api('/api/calls', { to: u.id, video }); if (!cur()) { api(`/api/calls/${r.call}`, { what: 'end' }).catch(() => {}); clean(); return; } set({ id: r.call, conv: r.conv }); peer(r.ice); stopRing = ring('pulse', 0.05); } catch (e) { clean(); app.set({ call: null }); oops(e); }
}
export async function answer() { const c = cur(); if (!c || c.st !== 'ring') return; stopRing(); set({ st: 'join' }); const way = begin(!c.video); try { local = await mic(c.video); set({ local, cam: c.video && local.getVideoTracks().length > 0 }); way(); peer(c.ice); const r = await say('accept'); set({ dev: r.me }); } catch (e) { oops(e); say('reject').catch(() => {}); clean(); app.set({ call: null }); } }
export function hang() { const c = cur(); if (!c) return; if (c.id) say(c.st === 'ring' ? 'reject' : 'end').catch(() => {}); clean(); app.set({ call: null }); }
export function incoming(e) { if (cur()) { if (cur().id !== e.call) api(`/api/calls/${e.call}`, { what: 'reject' }).catch(() => {}); return; } app.set({ call: { st: 'ring', id: e.call, conv: e.conv, user: e.from, video: e.video, ice: e.ice, muted: false, cam: e.video } }); stopRing = ring(me().prefs.sound.ring); }
bus.on('call', async (e) => {
  if (e.what === 'ring') { incoming(e); return; } const c = cur(); if (!c || c.id !== e.call) return;
  try {
    if (e.what === 'end') { finish({ reject: 'لا يستطيع الرد الآن', timeout: 'لم يُرَدّ' }[e.why] || 'انتهت المكالمة'); return; }
    if (e.what === 'taken') { if (c.st === 'ring') { clean(); app.set({ call: null }); toast('تم الرد من جهاز آخر'); } return; }
    if (e.what === 'accept' && c.out) { stopRing(); set({ st: 'join' }); await offer(); }
    if (!pc) return; const flush = async () => { for (const i of queueIce.splice(0)) await pc.addIceCandidate(i).catch(() => {}); };
    if (e.what === 'offer') { if (making || pc.signalingState !== 'stable') { if (c.out) return; await pc.setLocalDescription({ type: 'rollback' }).catch(() => {}); } await pc.setRemoteDescription(e.data); await flush(); const a = await pc.createAnswer(); await pc.setLocalDescription(a); await say('answer', { type: a.type, sdp: a.sdp }); met = true; }
    if (e.what === 'answer') { if (pc.signalingState !== 'have-local-offer') return; await pc.setRemoteDescription(e.data); await flush(); met = true; } if (e.what === 'ice') { if (pc.remoteDescription) await pc.addIceCandidate(e.data).catch(() => {}); else queueIce.push(e.data); }
    if (e.what === 'state') { if (e.data?.cam && !c.video && c.far?.cam !== true && !c.remote) toast(`فتح ${c.user.name} الكاميرا`); set({ far: e.data }); }
  } catch (x) { console.warn(x); finish('تعذر الاتصال'); }
});
// opened by the notification of a call: it is shown at once, and answered if that was said there already
bus.on('ringing', async ({ id, yes }) => {
  try {
    if (document.hidden) await new Promise((ok) => document.addEventListener('visibilitychange', ok, { once: true })); // iOS gives the microphone only to an app that is seen
    if (cur()?.id !== id) { const r = await api('/api/calls/waiting'); if (r.call && !cur()) incoming(r.call); } if (cur()?.id !== id) { toast('انتهت المكالمة'); tab('chats'); return; } if (yes && cur().st === 'ring') answer();
  } catch (e) { oops(e); }
});
bus.on('open', () => { if (!cur()) api('/api/calls/waiting').then((r) => r.call && incoming(r.call)).catch(() => {}); });
// A video call keeps the screen lit; a voice call lets it go dark, and goes on
let lamp = null; export async function lit(on) { if (native) { native.awake?.(on); return; } try { if (!on) { const l = lamp; lamp = null; await l?.release(); } else if (!lamp || lamp.released) lamp = await navigator.wakeLock?.request('screen'); } catch { /* not on this device */ } }
const Vid = ({ s, cls, muted }) => { const r = useRef(); useEffect(() => { if (r.current && r.current.srcObject !== s) { r.current.srcObject = s; r.current.play?.().catch(() => {}); } }); return <video ref={r} className={cls} playsInline autoPlay muted={muted} />; };
const Key = ({ I, label, cls, onClick }) => <button className={cls} onClick={onClick}><span><I /></span><small>{label}</small></button>;
// my camera comes into a call that began without it, or goes on and off in one that has it. The other one keeps the choice about theirs
async function camera() {
  if (local?.getVideoTracks().length) { const v = !cur().cam; local.getVideoTracks().forEach((t) => { t.enabled = v; }); set({ video: true, cam: v }); say('state', { cam: v }).catch(() => {}); return; }
  turn(false); let s; try { s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: facing, width: { ideal: 1280 }, height: { ideal: 720 } } }); } catch (e) { oops(new Error(e?.name === 'NotAllowedError' ? 'اسمح للتطبيق باستخدام الكاميرا' : 'تعذّر فتح الكاميرا')); return; }
  const t = s.getVideoTracks()[0]; if (!cur() || !pc || !local) { t.stop(); return; } local.addTrack(t); eye(local); set({ video: true, cam: true, local, tick: Date.now() }); say('state', { cam: true }).catch(() => {}); pc.addTrack(t, local);
}
const flip = async () => { facing = facing === 'user' ? 'environment' : 'user'; try { const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: facing } }), t = s.getVideoTracks()[0], o = local.getVideoTracks()[0]; await pc.getSenders().find((x) => x.track?.kind === 'video')?.replaceTrack(t); o.stop(); local.removeTrack(o); local.addTrack(t); eye(local); set({ local, tick: Date.now() }); } catch (e) { oops(e); } };
// While somebody looks around in the app the call is a strip under the clock, which leads back to it, and everything else moves down by as much. Whoever is seen stays in sight, in a
// small picture that a finger can push about
function Small({ c, word, far }) {
  const [at, setAt] = useState([0, 0]), d = useRef(null), full = () => set({ small: false }); useEffect(() => { document.documentElement.classList.add('incall'); return () => document.documentElement.classList.remove('incall'); }, []);
  const down = (e) => { e.currentTarget.setPointerCapture?.(e.pointerId); d.current = { x: e.clientX, y: e.clientY, at, far: false }; }, move = (e) => { const q = d.current; if (!q) return; const x = e.clientX - q.x, y = e.clientY - q.y; if (!q.far && Math.hypot(x, y) < 8) return; q.far = true; setAt([q.at[0] + x, q.at[1] + y]); }, up = (e) => { const q = d.current; d.current = null; if (!q) return; if (!q.far) { if (e.type === 'pointerup') full(); return; } const r = e.currentTarget.getBoundingClientRect(), w = innerWidth, h = innerHeight, x = r.left + r.width / 2 < w / 2 ? 12 - r.left : w - 12 - r.right, y = Math.min(0, h - 110 - r.bottom) + Math.max(0, 100 - r.top); setAt((a) => [a[0] + x, a[1] + y]); };
  return <><button className="callbar" aria-label="العودة إلى المكالمة" onClick={full}><span><PiPhoneFill /><b>{c.user.name}</b><time>{word}</time></span></button>{far && <div className="callpip" role="button" aria-label="العودة إلى المكالمة" style={{ transform: `translate(${at[0]}px, ${at[1]}px)` }} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}><Vid s={c.remote} muted /></div>}</>;
}
export function CallView() {
  const c = app.use((s) => s.call), [, tick] = useState(0); useEffect(() => { if (!c?.since) return undefined; const t = setInterval(() => tick((x) => x + 1), 1000); return () => clearInterval(t); }, [c?.since]); const far = c?.remote?.getVideoTracks().length > 0 && c.far?.cam !== false, seen = !!(c?.video || far) && ['dial', 'join', 'on', 'weak'].includes(c.st);
  useEffect(() => { if (!seen) return undefined; const v = () => { if (!document.hidden) lit(true); }; v(); document.addEventListener('visibilitychange', v); return () => { document.removeEventListener('visibilitychange', v); lit(false); }; }, [seen]); if (!c) return null;
  const mute = () => { const m = !c.muted; local?.getAudioTracks().forEach((t) => { t.enabled = !m; }); set({ muted: m }); };
  const word = { dial: 'جارٍ الاتصال...', ring: c.video ? 'مكالمة فيديو واردة' : 'مكالمة صوتية واردة', join: 'جارٍ التوصيل...', weak: 'الشبكة ضعيفة...', over: c.msg }[c.st] || mmss((Date.now() - c.since) / 1000); if (c.small && c.st !== 'ring') return <Small c={c} word={word} far={far} />;
  const has = c.local?.getVideoTracks().length > 0, mine = has && c.video && c.cam, talk = c.st !== 'ring' && c.st !== 'over', both = ['on', 'weak'].includes(c.st);
  return <div className={cx('callv', far && 'video', !far && mine && 'selfcam')} role="dialog" aria-label="مكالمة">{c.remote && <Vid s={c.remote} cls={cx('remote', !far && 'hidden')} muted />}{mine && <Vid s={c.local} cls={cx('self', facing === 'user' && 'mirror')} muted />}
    {talk && <IconBtn label="تصغير المكالمة" cls="call-m" onClick={() => set({ small: true })}><PiCaretDownBold /></IconBtn>}<div className="call-t"><Avatar u={c.user} s={far ? 48 : 128} ring="gold" /><h2>{c.user.name}</h2><p role="status">{word}</p></div>
    <div className={cx('call-b', c.st === 'ring' && 'asks', (c.ways ? 1 : 0) + (has ? 2 : 1) > 2 && 'many')}>{c.st === 'ring' ? <><Key cls="end" label="رفض" I={PiPhoneFill} onClick={hang} /><Key cls="yes" label="رد" I={c.video ? PiVideoCameraFill : PiPhoneFill} onClick={answer} /></> : talk && <><Key cls={cx(c.muted && 'off')} label={c.muted ? 'مكتوم' : 'الميكروفون'} I={c.muted ? PiMicrophoneSlashFill : PiMicrophoneFill} onClick={mute} />{c.ways > 0 && <Key cls={cx(!c.ear && 'lit')} label="مكبّر الصوت" I={PiSpeakerHighFill} onClick={() => (c.ways === 2 ? turn(!c.ear, true) : choose())} />}{c.ways === -1 && <Key cls="lit" label="مكبّر الصوت" I={PiSpeakerHighFill} onClick={() => toast('الصوت على المكبّر. لتحويله إلى سماعة الأذن حدّث iOS من إعدادات جوالك')} />}
      {(has || both) && <Key cls={cx(has && !c.cam && 'off')} label={has ? 'الكاميرا' : 'فيديو'} I={has && !c.cam ? PiVideoCameraSlashFill : PiVideoCameraFill} onClick={camera} />}{has && pc && <Key label="قلب" I={PiCameraRotateFill} onClick={flip} />}<Key cls="end" label="إنهاء" I={PiPhoneFill} onClick={hang} /></>}</div></div>;
}
