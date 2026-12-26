// The games on the camera: a drawing over its live picture, played with a finger. Each of them is one file with its rules and its drawing (pour.js, games/); here is what they
// share: the board, the clock, the sound, the number at the end, and daring somebody, which is a message in the chat (Dare) that the other one answers by playing.
import { useEffect, useRef, useState } from 'react';
import { PiArrowClockwiseBold, PiChatCircleBold, PiCrownSimpleFill, PiPlayFill, PiSwordBold } from 'react-icons/pi';
import { api } from '../shared/api.js';
import { Arrow, Btn, sheet, toast, tryIt } from '../shared/ui.jsx';
import { buzz, cx, keep as store } from '../shared/util.js';
import { canvas, cover } from '../shared/picture.js';
import { app } from './state.js';
import { go, tab } from './nav.jsx';
import { PeoplePick, split } from './share.jsx';
import { Dot } from './row.jsx';
import { faceWatch } from './face.js';
import * as pour from './pour.js';
import * as tower from './games/tower.js';
import * as pop from './games/pop.js';
import * as light from './games/light.js';
import * as memo from './games/memo.js';
import * as blink from './games/blink.js';
import * as date from './games/date.js';

// en, p: what stands on the circle (Dot in row.jsx); on: its rules and its drawing; those with face in them are played with the face
export const PLAYS = [
  { k: 'pour', en: 'TAP', p: 38, name: 'لا يفيض', on: pour }, { k: 'date', en: 'DATES', p: 14, name: 'صيد التمر', on: date }, { k: 'blink', en: 'BLINK', p: 23, name: 'لا ترمش', on: blink }, { k: 'nose', en: 'NOSE', p: 9, name: 'فرقعها بخشمك', on: pop.nose },
  { k: 'tower', en: 'STACK', p: 25, name: 'البرج', on: tower }, { k: 'light', en: 'GO', p: 26, name: 'الإشارة', on: light }, { k: 'memo', en: 'MEMO', p: 20, name: 'الذاكرة', on: memo }, { k: 'pop', en: 'POP', p: 7, name: 'البالونات', on: pop },
], playOf = (k) => PLAYS.find((p) => p.k === k) || null;
export const mayPlay = () => { const s = app.get(); return !!(s.config?.flags.play || s.me?.admin); }; // as long as it is not open to everybody, the team tries it

// ---- the sound: water that rises with the glass, as in a real one, and a few notes
function band() {
  let ac = null, run = null, all = null, tape = null; const on = () => { if (!ac) { const A = window.AudioContext || window.webkitAudioContext; if (!A) return null; ac = new A(); all = ac.createGain(); all.connect(ac.destination); } if (ac.state !== 'running') ac.resume().catch(() => {}); return ac; };
  const note = (f, at, long, loud = 0.16, kind = 'triangle', to = f) => { const c = on(); if (!c) return; const o = c.createOscillator(), g = c.createGain(), t = c.currentTime + at; o.type = kind; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(to, t + long); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(loud, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + long); o.connect(g).connect(all); o.start(t); o.stop(t + long + 0.02); };
  const water = () => { const c = on(); if (!c || run) return; const n = c.sampleRate, b = c.createBuffer(1, n * 2, n), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; const s = c.createBufferSource(), low = c.createBiquadFilter(), ring = c.createBiquadFilter(), g = c.createGain(), r = c.createGain(); s.buffer = b; s.loop = true; low.type = 'lowpass'; low.frequency.value = 1500; ring.type = 'bandpass'; ring.Q.value = 9; ring.frequency.value = 340; g.gain.value = 0; r.gain.value = 0; s.connect(low).connect(g).connect(all); s.connect(ring).connect(r).connect(all); s.start(); run = { s, g, r, ring }; };
  return {
    wake: on,
    tell(what) { const n = +what.slice(-1); if (what === 'on') water(); else if (/^exact\d/.test(what)) { const f = 523 * 2 ** ((n * 2) / 12); note(f, 0, 0.13, 0.17); note(f * 1.5, 0.08, 0.24, 0.17); } else if (/^note/.test(what)) note([392, 494, 587, 784][n], 0, 0.32, 0.24); else if (what === 'pop') note(760, 0, 0.08, 0.26, 'sine', 170); else if (what === 'boom') { note(150, 0, 0.36, 0.3, 'sawtooth', 38); } else if (what === 'drop') note(230, 0, 0.1, 0.2, 'square', 140); else if (what === 'go') { note(523, 0, 0.1); note(784, 0.1, 0.18); } else if (what === 'tick') note(880, 0, 0.07, 0.12); else if (what === 'end') { note(784, 0, 0.16); note(587, 0.15, 0.16); note(392, 0.3, 0.42); } else if (what === 'eat') { note(300, 0, 0.05, 0.2, 'square', 520); note(660, 0.06, 0.1); } else if (what === 'boo') note(96, 0, 0.42, 0.3, 'sawtooth', 58); else if (what === 'buzz') note(188, 0, 1.1, 0.05, 'sawtooth', 236); else if (what === 'good') { note(660, 0, 0.14); note(880, 0.09, 0.2); } else if (what === 'exact') { note(784, 0, 0.13); note(988, 0.08, 0.13); note(1318, 0.16, 0.34, 0.18); } else if (what === 'over') { note(520, 0, 0.5, 0.17, 'sine', 90); } else if (what === 'short' || what === 'much') { note(330, 0, 0.16); note(233, 0.13, 0.34); } },
    pour(lands, level) { if (!run) return; const t = ac.currentTime; run.g.gain.setTargetAtTime(lands ? 0.05 : 0, t, 0.04); run.r.gain.setTargetAtTime(lands ? 0.34 : 0, t, 0.04); run.ring.frequency.setTargetAtTime(300 + 900 * level ** 1.5, t, 0.05); },
    /** For a film: the voice from the microphone with the game's own sound under it */
    mix(mic) { const c = on(); if (!c || !mic.getAudioTracks().length) return null; try { const out = c.createMediaStreamDestination(), voice = c.createMediaStreamSource(new MediaStream(mic.getAudioTracks())); voice.connect(out); all.connect(out); tape = { out, voice }; return out.stream.getAudioTracks(); } catch { return null; } },
    apart() { if (!tape) return; try { tape.voice.disconnect(); all.disconnect(tape.out); } catch { /* it is closed already */ } tape = null; },
    hush() { tape = null; if (run) { try { run.s.stop(); } catch { /* it has not begun */ } run = null; } ac?.close().catch(() => {}); ac = null; all = null; },
  };
}
const sfx = band(), stage = { g: null, on: null, font: '', mirror: false }; // what is on the board now: whoever films it draws it again under the camera's picture

/** Takes the camera's picture together with the game, as face.js does with a filter: for a photo, and as a film while somebody plays. eye(): the element that shows the camera */
export function playEye(eye) {
  let cv = null, id = 0; const as = (m) => (stage.on?.face ? stage.mirror : m), /* a game that is played with the face lies on it, so both have to be the same way round */ paint = (c, w, h, m) => { const mirror = as(m); const v = eye(); if (!v?.videoWidth) return false; c.setTransform(1, 0, 0, 1, 0, 0); cover(c, v, w, h, mirror); if (stage.g) { c.save(); c.scale(w / 1080, w / 1080); stage.on.draw(c, stage.g, (h / w) * 1080, { font: stage.font, hint: false }); c.restore(); } return true; };
  return {
    still(w, h, mirror) { const c = canvas(w, h); return paint(c.getContext('2d'), w, h, mirror) ? c : null; },
    film(on) { cancelAnimationFrame(id); if (!on) { sfx.apart(); return false; } cv = canvas(720, 1280); const c = cv.getContext('2d'); if (!paint(c, 720, 1280, false)) return false; const go_ = () => { paint(c, 720, 1280, false); id = requestAnimationFrame(go_); }; id = requestAnimationFrame(go_); return true; },
    stream: () => cv.captureStream(30), sound: (mic) => sfx.mix(mic),
  };
}

/** The board over the camera's picture. onLive: a round is being played, so everything else steps aside; dare: { id, conv, n, name }, the message that is answered */
export function Play({ k, turn, dare, active, kit, eye, mirror, onSeen, onLive, onAgain, onDone }) { // kit: what finds a face, as soon as it is there; eye(): the element that shows the camera, mirror: whether it is turned round
  const P = playOf(k), cv = useRef(null), now = useRef({}), [end, setEnd] = useState(null); Object.assign(now.current, { onLive, onSeen, kit, mirror }); stage.mirror = mirror;
  useEffect(() => { let on = true; api(`/api/play/${k}`).then((r) => on && store.set('play.' + k, Math.max(r.best, store.get('play.' + k, 0)))).catch(() => {}); return () => { on = false; }; }, [k]);
  useEffect(() => {
    if (!active) return undefined; const el = cv.current, c = el.getContext('2d'), g = P.on.game((Math.random() * 2 ** 31) | 0), font = `TypeFun, ${getComputedStyle(document.body).fontFamily}`; let id = 0, last = 0, left = 0, held = false, live = false, over = false, watch = null, none = 0; setEnd(null); el.dataset.at = ''; el.game = g; // game: for the tests
    Object.assign(stage, { g, on: P.on, font }); document.fonts?.load('700 20px TypeFun', 'فاض').catch(() => {});
    const size = () => { const r = el.getBoundingClientRect(), d = Math.min(3, devicePixelRatio || 1), w = Math.round(r.width * d), h = Math.round(r.height * d); if (w && (el.width !== w || el.height !== h)) { el.width = w; el.height = h; } };
    const done = async () => { over = true; const n = g.score, was = store.get('play.' + k, 0); store.set('play.' + k, Math.max(was, n)); setEnd({ n, best: Math.max(was, n), record: n > was && n > 0 }); now.current.onLive(false); try { const r = await api(dare ? `/api/games/${dare.id}/score` : `/api/play/${k}`, { n }); store.set('play.' + k, r.best); } catch { /* the number stays on the phone, and goes along with the next one */ } };
    const step = (t) => {
      id = requestAnimationFrame(step); const dt = Math.min(0.05, (t - (last || t)) / 1000); last = t; left += dt; let f; if (P.on.face) { if (now.current.kit) watch ||= faceWatch(now.current.kit); try { f = watch?.look(eye(), now.current.mirror) || null; } catch { f = null; } none = f ? 0 : none + dt; now.current.onSeen(!watch || none < 1.2); } while (left >= 1 / 120) { g.step(1 / 120, held, f); left -= 1 / 120; }
      for (const x of g.news.splice(0)) { sfx.tell(x); if (!['on', 'off', 'tick', 'buzz'].includes(x)) buzz(/^exact|over|boom|boo$/.test(x) ? 'firm' : ''); } if (g.flow) sfx.pour(g.lands && g.at !== 'good' && g.at !== 'lost', g.level);
      if (!live && !['idle', 'lost'].includes(g.at)) { live = true; now.current.onLive(true); } if (g.at === 'lost' && g.t > 0.95 && !over) done(); el.dataset.at = g.at; size(); const s = el.width / 1080; if (!s) return; c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, el.width, el.height); c.setTransform(s, 0, 0, s, 0, 0); P.on.draw(c, g, el.height / s, { font, hint: true });
    }; id = requestAnimationFrame(step);
    const down = (e) => { e.preventDefault(); e.stopPropagation(); held = true; sfx.wake(); const r = el.getBoundingClientRect(), z = 1080 / r.width; g.tap?.((e.clientX - r.left) * z, (e.clientY - r.top) * z, Math.max(0, Math.min(0.04, (performance.now() - last) / 1000))); try { el.setPointerCapture(e.pointerId); } catch { /* it was let go already */ } }, up = (e) => { e.stopPropagation(); held = false; }, away = () => { held = false; }; el.addEventListener('pointerdown', down); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); el.addEventListener('contextmenu', (e) => e.preventDefault()); window.addEventListener('blur', away); document.addEventListener('visibilitychange', away);
    return () => { cancelAnimationFrame(id); sfx.pour(false, 0); el.removeEventListener('pointerdown', down); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up); window.removeEventListener('blur', away); document.removeEventListener('visibilitychange', away); now.current.onLive(false); };
  }, [k, turn, active]);
  useEffect(() => () => { stage.g = null; sfx.hush(); }, []);
  const vs = dare && end && (end.n > dare.n ? `غلبت ${dare.name}` : end.n === dare.n ? `تعادلت مع ${dare.name}` : `${dare.name} غلبك`), send = app.use((s) => !!s.config?.flags.play);
  return <><canvas ref={cv} className="playing" aria-label={P.name} />{end && <><div className={cx('pl-best', k !== 'pour' && 'mid')} role="status">{vs ? <><b dir="ltr">{end.n} : {dare.n}</b><span>{vs}</span></> : <><PiCrownSimpleFill /><b>{end.best}</b>{end.record && <span>رقم جديد!</span>}</>}</div>
    <div className="pl-end"><Btn cls="gold small" icon={<PiArrowClockwiseBold />} onClick={onAgain}>مرة ثانية</Btn>{dare ? <Btn cls="small" icon={<PiChatCircleBold />} onClick={() => { onDone?.(); go('chat', { id: dare.conv }); }}>المحادثة</Btn> : send && end.n > 0 && <Btn cls="small" icon={<PiSwordBold />} onClick={() => challenge(P, end.n)}>تحدَّ صديق</Btn>}</div></>}</>;
}

const challenge = (P, n) => sheet((close) => <Whom P={P} n={n} close={close} />, { tall: true });
function Whom({ P, n, close }) {
  const [v, set] = useState([]), send = () => tryIt(async () => { const r = await api(`/api/play/${P.k}/dare`, { n, ...split(v) }); close(); toast(`انرسل لـ ${r.sent}`); });
  return <div className="sharebox"><h3>تحدَّ صديق</h3><div className="sharelist"><PeoplePick value={v} onChange={set} /></div>{v.length > 0 && <div className="sharefoot"><Btn cls="wide" icon={<Arrow />} onClick={send}>إرسال ({v.length})</Btn></div>}</div>;
}

// ---- in the chat
export function Dare({ m, me, who }) {
  const g = m.meta, P = playOf(g.k), mine = g.by === me.id, his = mine ? Object.values(g.res) : g.res[me.id] === undefined ? [] : [g.res[me.id]], n = his.length ? Math.max(...his) : null, open = app.use((s) => !!(s.config?.flags.play || s.me?.admin)); if (!P) return <p className="tx">{g.name}</p>;
  const name = who || 'صديقك', said = n === null ? '' : n === g.n ? 'تعادل' : n > g.n === mine ? 'خسرت' : 'فزت';
  return <div className="game dare"><i><Dot en={P.en} p={P.p} /></i><b>{P.name}</b><div className="dare-n" dir="ltr"><strong>{g.n}</strong>{n !== null && <><span>:</span><strong className={cx(n > g.n && 'up')}>{n}</strong></>}</div>{said ? <b className={cx('dare-w', said === 'فزت' && 'won')}>{said}</b> : !mine && open && <Btn cls="gold small" icon={<PiPlayFill />} onClick={(e) => { e?.stopPropagation?.(); app.set({ dare: { k: g.k, id: m.id, conv: m.conv, n: g.n, name } }); tab('camera'); }}>العب</Btn>}</div>;
}
