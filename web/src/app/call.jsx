import { useEffect, useRef, useState } from 'react';
import { PiPhoneFill, PiMicrophoneFill, PiMicrophoneSlashFill, PiVideoCameraFill, PiVideoCameraSlashFill, PiCameraRotateFill } from 'react-icons/pi';
import { api } from '../shared/api.js';
import { Avatar, oops, toast } from '../shared/ui.jsx';
import { cx, mmss, native } from '../shared/util.js';
import { app, bus, me, ring } from './state.js';
import { tab } from './nav.jsx';

// One call at a time. Sound and picture travel directly between the two phones (WebRTC); the server only passes the introductions.
// The sound has a player of its own: iOS stops a video when the phone is locked, and the call would fall silent with it.
let pc, local, queueIce = [], stopRing = () => {}, facing = 'user';
const set = (p) => app.set((s) => ({ call: s.call ? { ...s.call, ...p } : null })), cur = () => app.get().call, say = (what, data) => api(`/api/calls/${cur()?.id}`, { what, data });
async function mic(video) { try { return await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true }, video: video ? { facingMode: facing, width: { ideal: 1280 }, height: { ideal: 720 } } : false }); } catch (e) { if (video) { try { return await navigator.mediaDevices.getUserMedia({ audio: true }); } catch { /* falls to the message */ } } throw new Error(e?.name === 'NotAllowedError' ? 'اسمح للتطبيق باستخدام المايك والكاميرا' : 'ما لقينا مايك على هذا الجهاز'); } }
function clean() { stopRing(); stopRing = () => {}; local?.getTracks().forEach((t) => t.stop()); local = null; pc?.close(); pc = null; queueIce = []; }
function finish(msg) { clean(); if (cur()) { set({ st: 'over', msg }); setTimeout(() => { if (cur()?.st === 'over') app.set({ call: null }); }, 1500); } }
function peer(ice) {
  pc = new RTCPeerConnection({ iceServers: ice }); pc.onicecandidate = (e) => e.candidate && say('ice', e.candidate.toJSON()).catch(() => {}); pc.ontrack = (e) => set({ [e.track.kind === 'audio' ? 'voice' : 'remote']: new MediaStream([e.track]), tick: Date.now() });
  pc.onconnectionstatechange = () => { const s = pc?.connectionState; if (s === 'connected') { stopRing(); set({ st: 'on', since: cur()?.since || Date.now() }); } if (s === 'failed') { toast('ما قدرنا نوصل الجهازين ببعض على هذه الشبكة', 'bad'); hang(); } if (s === 'disconnected') set({ st: 'weak' }); };
  local.getTracks().forEach((t) => pc.addTrack(t, local)); eye(local); return pc;
}
// iOS takes the camera away while the phone is locked: the other side sees the face of the profile meanwhile, and not a picture that has frozen
function eye(s) { const t = s.getVideoTracks()[0]; if (t) { t.onmute = () => cur()?.cam && say('state', { cam: false }).catch(() => {}); t.onunmute = () => cur()?.cam && say('state', { cam: true }).catch(() => {}); } }
export async function startCall(u, video) {
  if (cur()) { toast('أنت في مكالمة', 'bad'); return; } if (!window.RTCPeerConnection) { toast('متصفحك ما يدعم المكالمات', 'bad'); return; } app.set({ call: { st: 'dial', user: u, video, out: true, muted: false, cam: video } });
  try { local = await mic(video); if (!cur()) { clean(); return; } set({ local, cam: video && local.getVideoTracks().length > 0 }); const r = await api('/api/calls', { to: u.id, video }); if (!cur()) { api(`/api/calls/${r.call}`, { what: 'end' }).catch(() => {}); clean(); return; } set({ id: r.call, conv: r.conv }); peer(r.ice); stopRing = ring('pulse', 0.05); } catch (e) { clean(); app.set({ call: null }); oops(e); }
}
export async function answer() { const c = cur(); if (!c || c.st !== 'ring') return; stopRing(); set({ st: 'join' }); try { local = await mic(c.video); set({ local, cam: c.video && local.getVideoTracks().length > 0 }); peer(c.ice); const r = await say('accept'); set({ dev: r.me }); } catch (e) { oops(e); say('reject').catch(() => {}); clean(); app.set({ call: null }); } }
export function hang() { const c = cur(); if (!c) return; if (c.id) say(c.st === 'ring' ? 'reject' : 'end').catch(() => {}); clean(); app.set({ call: null }); }
export function incoming(e) { if (cur()) { if (cur().id !== e.call) api(`/api/calls/${e.call}`, { what: 'reject' }).catch(() => {}); return; } app.set({ call: { st: 'ring', id: e.call, conv: e.conv, user: e.from, video: e.video, ice: e.ice, muted: false, cam: e.video } }); stopRing = ring(me().prefs.sound.ring); }
bus.on('call', async (e) => {
  if (e.what === 'ring') { incoming(e); return; } const c = cur(); if (!c || c.id !== e.call) return;
  try {
    if (e.what === 'end') { finish({ reject: 'ما قدر يرد الآن', timeout: 'ما تم الرد' }[e.why] || 'انتهت المكالمة'); return; }
    if (e.what === 'taken') { if (c.st === 'ring') { clean(); app.set({ call: null }); toast('تم الرد من جهاز ثاني'); } return; }
    if (e.what === 'accept' && c.out) { stopRing(); set({ st: 'join' }); const o = await pc.createOffer(); await pc.setLocalDescription(o); await say('offer', { type: o.type, sdp: o.sdp }); }
    if (!pc) return; const flush = async () => { for (const i of queueIce.splice(0)) await pc.addIceCandidate(i).catch(() => {}); };
    if (e.what === 'offer') { await pc.setRemoteDescription(e.data); await flush(); const a = await pc.createAnswer(); await pc.setLocalDescription(a); await say('answer', { type: a.type, sdp: a.sdp }); }
    if (e.what === 'answer') { await pc.setRemoteDescription(e.data); await flush(); } if (e.what === 'ice') { if (pc.remoteDescription) await pc.addIceCandidate(e.data).catch(() => {}); else queueIce.push(e.data); }
    if (e.what === 'state') set({ far: e.data });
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
const Voice = ({ s }) => { const r = useRef(); useEffect(() => { if (r.current && r.current.srcObject !== s) { r.current.srcObject = s; r.current.play?.().catch(() => {}); } }); return <audio ref={r} autoPlay />; };
const Key = ({ I, label, cls, onClick }) => <button className={cls} onClick={onClick}><span><I /></span><small>{label}</small></button>;
export function CallView() {
  const c = app.use((s) => s.call), [, tick] = useState(0); useEffect(() => { if (!c?.since) return undefined; const t = setInterval(() => tick((x) => x + 1), 1000); return () => clearInterval(t); }, [c?.since]); const seen = !!c?.video && ['dial', 'join', 'on', 'weak'].includes(c.st);
  useEffect(() => { if (!seen) return undefined; const v = () => { if (!document.hidden) lit(true); }; v(); document.addEventListener('visibilitychange', v); return () => { document.removeEventListener('visibilitychange', v); lit(false); }; }, [seen]); if (!c) return null;
  const far = c.remote?.getVideoTracks().length > 0 && c.far?.cam !== false, mute = () => { const m = !c.muted; local?.getAudioTracks().forEach((t) => { t.enabled = !m; }); set({ muted: m }); }, cam = () => { const v = !c.cam; local?.getVideoTracks().forEach((t) => { t.enabled = v; }); set({ cam: v }); say('state', { cam: v }).catch(() => {}); }, flip = async () => { facing = facing === 'user' ? 'environment' : 'user'; try { const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: facing } }), t = s.getVideoTracks()[0], o = local.getVideoTracks()[0]; await pc.getSenders().find((x) => x.track?.kind === 'video')?.replaceTrack(t); o.stop(); local.removeTrack(o); local.addTrack(t); eye(local); set({ local, tick: Date.now() }); } catch (e) { oops(e); } };
  const word = { dial: 'جاري الاتصال...', ring: c.video ? 'مكالمة فيديو واردة' : 'مكالمة صوتية واردة', join: 'جاري التوصيل...', weak: 'الشبكة ضعيفة...', over: c.msg }[c.st] || mmss((Date.now() - c.since) / 1000);
  return <div className={cx('callv', far && 'video', !far && c.local && c.video && c.cam && 'selfcam')} role="dialog" aria-label="مكالمة">{c.voice && <Voice s={c.voice} />}{c.remote && <Vid s={c.remote} cls={cx('remote', !far && 'hidden')} muted />}{c.local && c.video && c.cam && <Vid s={c.local} cls={cx('self', facing === 'user' && 'mirror')} muted />}
    <div className="call-t"><Avatar u={c.user} s={far ? 48 : 128} ring="gold" /><h2>{c.user.name}</h2><p role="status">{word}</p></div>
    <div className={cx('call-b', c.st === 'ring' && 'asks')}>{c.st === 'ring' ? <><Key cls="end" label="رفض" I={PiPhoneFill} onClick={hang} /><Key cls="yes" label="رد" I={c.video ? PiVideoCameraFill : PiPhoneFill} onClick={answer} /></> : c.st !== 'over' && <><Key cls={cx(c.muted && 'off')} label={c.muted ? 'مكتوم' : 'المايك'} I={c.muted ? PiMicrophoneSlashFill : PiMicrophoneFill} onClick={mute} />{c.video && c.local?.getVideoTracks().length > 0 && <><Key cls={cx(!c.cam && 'off')} label="الكاميرا" I={c.cam ? PiVideoCameraFill : PiVideoCameraSlashFill} onClick={cam} />{pc && <Key label="قلب" I={PiCameraRotateFill} onClick={flip} />}</>}<Key cls="end" label="إنهاء" I={PiPhoneFill} onClick={hang} /></>}</div></div>;
}
