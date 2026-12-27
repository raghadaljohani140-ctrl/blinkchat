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
import * as race from './games/race.js';
import * as goal from './games/goal.js';
import * as kick from './games/kick.js';
import * as hoop from './games/hoop.js';
import * as slice from './games/slice.js';
import * as dune from './games/dune.js';

// en, p: what stands on the circle (Dot in row.jsx); on: its rules and its drawing; those with face in them are played with the face
export const PLAYS = [
  { k: 'pour', en: 'TAP', p: 38, name: 'لا يفيض', on: pour }, { k: 'race', en: 'RACE', p: 32, name: 'السباق', on: race }, { k: 'dune', en: 'DUNE', p: 14, name: 'سباق الكثبان', on: dune }, { k: 'goal', en: 'GOAL', p: 33, name: 'ضربات الجزاء', on: goal }, { k: 'kick', en: 'KICK', p: 28, name: 'تنطيط الكرة', on: kick },
  { k: 'hoop', en: 'HOOP', p: 31, name: 'السلة', on: hoop }, { k: 'slice', en: 'SLICE', p: 36, name: 'القطّاعة', on: slice }, { k: 'tower', en: 'STACK', p: 25, name: 'البرج', on: tower },
  { k: 'pop', en: 'POP', p: 7, name: 'البالونات', on: pop }, { k: 'memo', en: 'MEMO', p: 20, name: 'الذاكرة', on: memo }, { k: 'light', en: 'GO', p: 26, name: 'الإشارة', on: light }, { k: 'blink', en: 'BLINK', p: 23, name: 'لا ترمش', on: blink },
], playOf = (k) => PLAYS.find((p) => p.k === k) || null;
export const mayPlay = () => { const s = app.get(); return !!(s.config?.flags.play || s.me?.admin); }; // as long as it is not open to everybody, the team tries it

// ---- the sound: water that rises with the glass, as in a real one, a motor that rises with the speed, and for everything else a few notes [how high, when, how long, how loud, kind, up or down to]
// or a rush of air [when, how long, how loud, how high, to, how narrow, how slowly it swells]
const NOTES = {
  pop: [[760, 0, 0.08, 0.26, 'sine', 170]], boom: [[150, 0, 0.36, 0.3, 'sawtooth', 38]], drop: [[230, 0, 0.1, 0.2, 'square', 140]], go: [[523, 0, 0.1], [784, 0.1, 0.18]], tick: [[880, 0, 0.07, 0.12]], end: [[784, 0, 0.16], [587, 0.15, 0.16], [392, 0.3, 0.42]], boo: [[96, 0, 0.42, 0.3, 'sawtooth', 58]], buzz: [[188, 0, 1.1, 0.05, 'sawtooth', 236]], good: [[660, 0, 0.14], [880, 0.09, 0.2]],
  exact: [[784, 0, 0.13], [988, 0.08, 0.13], [1318, 0.16, 0.34, 0.18]], over: [[520, 0, 0.5, 0.17, 'sine', 90]], short: [[330, 0, 0.16], [233, 0.13, 0.34]], much: [[330, 0, 0.16], [233, 0.13, 0.34]], crash: [[118, 0, 0.55, 0.34, 'sawtooth', 34], [2100, 0.03, 0.2, 0.05], [2700, 0.08, 0.24, 0.05], [3150, 0.15, 0.2, 0.04]], turbo: [[196, 0, 0.75, 0.13, 'sawtooth', 880], [784, 0.1, 0.12, 0.12], [1047, 0.2, 0.26, 0.12]],
  land: [[120, 0, 0.12, 0.34, 'sine', 48]], tock: [[320, 0, 0.06, 0.12, 'square', 190]], slice: [[760, 0, 0.07, 0.12, 'sine', 300]], kick: [[190, 0, 0.13, 0.5, 'sine', 54]], cheer: [[523, 0.02, 0.12, 0.13], [659, 0.1, 0.12, 0.13], [784, 0.18, 0.12, 0.13], [1047, 0.26, 0.36, 0.14]], held: [[150, 0, 0.12, 0.4, 'sine', 70], [349, 0.14, 0.2, 0.12], [262, 0.3, 0.36, 0.12]], post: [[1180, 0, 0.55, 0.2], [1770, 0, 0.36, 0.1], [262, 0.24, 0.36, 0.11]], whistle: [0, 1, 2, 3, 4, 5, 6].map((i) => [2480 + (i % 2) * 150, i * 0.035, 0.05, 0.05, 'square']),
}, AIR = { slice: [[0, 0.18, 0.4, 3000, 900, 1, 0.012]], land: [[0, 0.16, 0.22, 900, 260, 0.7, 0.01]], crash: [[0, 0.7, 0.6, 2600, 160, 0.4, 0.01]], turbo: [[0, 0.9, 0.24, 380, 2800, 1.1, 0.4]], kick: [[0, 0.06, 0.4, 1900, 800, 0.8, 0.006]], cheer: [[0, 1.5, 0.42, 620, 1150, 0.7, 0.22], [0.05, 1.2, 0.2, 1500, 2300, 1, 0.3]], held: [[0, 0.13, 0.4, 620, 220, 0.8, 0.006]], swish: [[0, 0.3, 0.26, 800, 3200, 1.3, 0.1]], pass: [[0, 0.24, 0.1, 900, 320, 1, 0.06]] };
function band() {
  let ac = null, run = null, all = null, tape = null, hiss = null, engine = null; const on = () => { if (!ac) { const A = window.AudioContext || window.webkitAudioContext; if (!A) return null; ac = new A(); all = ac.createGain(); all.connect(ac.destination); } if (ac.state !== 'running') ac.resume().catch(() => {}); return ac; };
  const note = (f, at, long, loud = 0.16, kind = 'triangle', to = f) => { const c = on(); if (!c) return; const o = c.createOscillator(), g = c.createGain(), t = c.currentTime + at; o.type = kind; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(to, t + long); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(loud, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + long); o.connect(g).connect(all); o.start(t); o.stop(t + long + 0.02); };
  const rush = () => { if (hiss) return hiss; const n = ac.sampleRate; hiss = ac.createBuffer(1, n * 2, n); const d = hiss.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; return hiss; };
  const air = (at, long, loud, f, to, q, swell) => { const c = on(); if (!c) return; const s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(), t = c.currentTime + at; s.buffer = rush(); s.loop = true; b.type = 'bandpass'; b.Q.value = q; b.frequency.setValueAtTime(f, t); b.frequency.exponentialRampToValueAtTime(to, t + long); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(loud, t + swell); g.gain.exponentialRampToValueAtTime(0.0001, t + long); s.connect(b).connect(g).connect(all); s.start(t, Math.random()); s.stop(t + long + 0.05); };
  const water = () => { const c = on(); if (!c || run) return; const s = c.createBufferSource(), low = c.createBiquadFilter(), ring = c.createBiquadFilter(), g = c.createGain(), r = c.createGain(); s.buffer = rush(); s.loop = true; low.type = 'lowpass'; low.frequency.value = 1500; ring.type = 'bandpass'; ring.Q.value = 9; ring.frequency.value = 340; g.gain.value = 0; r.gain.value = 0; s.connect(low).connect(g).connect(all); s.connect(ring).connect(r).connect(all); s.start(); run = { s, g, r, ring }; };
  return {
    wake: on,
    tell(what) {
      const n = +what.slice(-1); if (what === 'on') water(); else if (/^exact\d/.test(what)) { const f = 523 * 2 ** ((n * 2) / 12); note(f, 0, 0.13, 0.17); note(f * 1.5, 0.08, 0.24, 0.17); } else if (/^coin/.test(what)) { const f = 880 * 2 ** (n / 12); note(f, 0, 0.07, 0.14); note(f * 1.335, 0.06, 0.24, 0.15); } else if (/^bounce/.test(what)) { const f = 210 * 2 ** (n / 12); note(f, 0, 0.13, 0.42, 'sine', f * 0.42); note(f * 3, 0, 0.05, 0.09); } else if (/^note/.test(what)) note([392, 494, 587, 784][n], 0, 0.32, 0.24);
      for (const x of NOTES[what] || []) note(...x); for (const x of AIR[what] || []) air(...x);
    },
    /** k: 0 is silence, up to 1 */
    motor(k) {
      if (!k) { if (engine) engine.g.gain.setTargetAtTime(0, ac.currentTime, 0.06); return; } const c = on(); if (!c) return; if (!engine) { const a = c.createOscillator(), b = c.createOscillator(), low = c.createBiquadFilter(), g = c.createGain(); a.type = 'sawtooth'; b.type = 'square'; low.type = 'lowpass'; g.gain.value = 0; a.connect(low); b.connect(low); low.connect(g).connect(all); a.start(); b.start(); engine = { a, b, low, g }; }
      const t = c.currentTime, f = 62 + 108 * k; engine.a.frequency.setTargetAtTime(f, t, 0.08); engine.b.frequency.setTargetAtTime(f * 0.503, t, 0.08); engine.low.frequency.setTargetAtTime(420 + 900 * k, t, 0.08); engine.g.gain.setTargetAtTime(0.045 + 0.025 * k, t, 0.08);
    },
    pour(lands, level) { if (!run) return; const t = ac.currentTime; run.g.gain.setTargetAtTime(lands ? 0.05 : 0, t, 0.04); run.r.gain.setTargetAtTime(lands ? 0.34 : 0, t, 0.04); run.ring.frequency.setTargetAtTime(300 + 900 * level ** 1.5, t, 0.05); },
    /** For a film: the voice from the microphone with the game's own sound under it */
    mix(mic) { const c = on(); if (!c || !mic.getAudioTracks().length) return null; try { const out = c.createMediaStreamDestination(), voice = c.createMediaStreamSource(new MediaStream(mic.getAudioTracks())); voice.connect(out); all.connect(out); tape = { out, voice }; return out.stream.getAudioTracks(); } catch { return null; } },
    apart() { if (!tape) return; try { tape.voice.disconnect(); all.disconnect(tape.out); } catch { /* it is closed already */ } tape = null; },
    hush() { tape = null; if (run) { try { run.s.stop(); } catch { /* it has not begun */ } run = null; } hiss = engine = null; ac?.close().catch(() => {}); ac = null; all = null; },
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
export function Play({ k, turn, dare, active, kit, eye, mirror, onLive, onAgain, onDone }) { // kit: what finds a face, as soon as it is there; eye(): the element that shows the camera, mirror: whether it is turned round
  const P = playOf(k), cv = useRef(null), now = useRef({}), [end, setEnd] = useState(null); Object.assign(now.current, { onLive, kit, mirror }); stage.mirror = mirror;
  useEffect(() => { let on = true; api(`/api/play/${k}`).then((r) => on && store.set('play.' + k, Math.max(r.best, store.get('play.' + k, 0)))).catch(() => {}); return () => { on = false; }; }, [k]);
  useEffect(() => {
    if (!active) return undefined; const el = cv.current, c = el.getContext('2d'), g = P.on.game((Math.random() * 2 ** 31) | 0), font = `TypeFun, ${getComputedStyle(document.body).fontFamily}`; let id = 0, last = 0, left = 0, held = false, live = false, over = false, watch = null; setEnd(null); el.dataset.at = ''; el.game = g; // game: for the tests
    Object.assign(stage, { g, on: P.on, font }); document.fonts?.load('700 20px TypeFun', 'فاض').catch(() => {});
    const size = () => { const r = el.getBoundingClientRect(), d = Math.min(3, devicePixelRatio || 1), w = Math.round(r.width * d), h = Math.round(r.height * d); if (w && (el.width !== w || el.height !== h)) { el.width = w; el.height = h; } };
    const done = async () => { over = true; const n = g.score, was = store.get('play.' + k, 0); store.set('play.' + k, Math.max(was, n)); setEnd({ n, best: Math.max(was, n), record: n > was && n > 0 }); now.current.onLive(false); try { const r = await api(dare ? `/api/games/${dare.id}/score` : `/api/play/${k}`, { n }); store.set('play.' + k, r.best); } catch { /* the number stays on the phone, and goes along with the next one */ } };
    const step = (t) => {
      id = requestAnimationFrame(step); const dt = Math.min(0.05, (t - (last || t)) / 1000); last = t; left += dt; let f; if (P.on.face) { if (now.current.kit) watch ||= faceWatch(now.current.kit); try { f = watch?.look(eye(), now.current.mirror) || null; } catch { f = null; } } while (left >= 1 / 120) { g.step(1 / 120, held, f); left -= 1 / 120; }
      for (const x of g.news.splice(0)) { sfx.tell(x); if (!['on', 'off', 'tick', 'buzz', 'pass', 'whistle'].includes(x)) buzz(/^exact|over|boom|boo$|crash|cheer|post/.test(x) ? 'firm' : ''); } if (g.flow) sfx.pour(g.lands && g.at !== 'good' && g.at !== 'lost', g.level); if (g.motor !== undefined) sfx.motor(g.at === 'play' ? g.motor : 0);
      if (!live && !['idle', 'lost'].includes(g.at)) { live = true; now.current.onLive(true); } if (g.at === 'lost' && g.t > 0.95 && !over) done(); el.dataset.at = g.at; size(); const s = el.width / 1080; if (!s) return; c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, el.width, el.height); c.setTransform(s, 0, 0, s, 0, 0); P.on.draw(c, g, el.height / s, { font, hint: true });
    }; id = requestAnimationFrame(step);
    const where = (e) => { const r = el.getBoundingClientRect(), z = 1080 / r.width; return [(e.clientX - r.left) * z, (e.clientY - r.top) * z]; }, move = (e) => { if (held) g.move?.(...where(e)); };
    const down = (e) => { e.preventDefault(); e.stopPropagation(); held = true; sfx.wake(); g.tap?.(...where(e), Math.max(0, Math.min(0.04, (performance.now() - last) / 1000))); try { el.setPointerCapture(e.pointerId); } catch { /* it was let go already */ } }, up = (e) => { e.stopPropagation(); if (held && e.type === 'pointerup') g.lift?.(...where(e)); held = false; }, away = () => { held = false; sfx.motor(0); }; el.addEventListener('pointermove', move); el.addEventListener('pointerdown', down); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); el.addEventListener('contextmenu', (e) => e.preventDefault()); window.addEventListener('blur', away); document.addEventListener('visibilitychange', away);
    return () => { cancelAnimationFrame(id); sfx.pour(false, 0); sfx.motor(0); el.removeEventListener('pointermove', move); el.removeEventListener('pointerdown', down); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up); window.removeEventListener('blur', away); document.removeEventListener('visibilitychange', away); now.current.onLive(false); };
  }, [k, turn, active]);
  useEffect(() => () => { stage.g = null; sfx.hush(); }, []);
  const vs = dare && end && (end.n > dare.n ? `غلبت ${dare.name}` : end.n === dare.n ? `تعادلت مع ${dare.name}` : `غلبك ${dare.name}`), send = app.use((s) => !!s.config?.flags.play);
  return <><canvas ref={cv} className="playing" aria-label={P.name} />{end && <><div className={cx('pl-best', k !== 'pour' && 'mid')} role="status">{vs ? <><b dir="ltr">{end.n} : {dare.n}</b><span>{vs}</span></> : <><PiCrownSimpleFill /><b>{end.best}</b>{end.record && <span>رقم قياسي جديد!</span>}</>}</div>
    <div className="pl-end"><Btn cls="gold small" icon={<PiArrowClockwiseBold />} onClick={onAgain}>مرة أخرى</Btn>{dare ? <Btn cls="small" icon={<PiChatCircleBold />} onClick={() => { onDone?.(); go('chat', { id: dare.conv }); }}>المحادثة</Btn> : send && end.n > 0 && <Btn cls="small" icon={<PiSwordBold />} onClick={() => challenge(P, end.n)}>تحدَّ صديق</Btn>}</div></>}</>;
}

const challenge = (P, n) => sheet((close) => <Whom P={P} n={n} close={close} />, { tall: true });
function Whom({ P, n, close }) {
  const [v, set] = useState([]), send = () => tryIt(async () => { const r = await api(`/api/play/${P.k}/dare`, { n, ...split(v) }); close(); toast(`أُرسل إلى ${r.sent}`); });
  return <div className="sharebox"><h3>تحدَّ صديق</h3><div className="sharelist"><PeoplePick value={v} onChange={set} /></div>{v.length > 0 && <div className="sharefoot"><Btn cls="wide" icon={<Arrow />} onClick={send}>إرسال ({v.length})</Btn></div>}</div>;
}

// ---- in the chat
export function Dare({ m, me, who }) {
  const g = m.meta, P = playOf(g.k), mine = g.by === me.id, his = mine ? Object.values(g.res) : g.res[me.id] === undefined ? [] : [g.res[me.id]], n = his.length ? Math.max(...his) : null, open = app.use((s) => !!(s.config?.flags.play || s.me?.admin)); if (!P) return <p className="tx">{g.name}</p>;
  const name = who || 'صديقك', said = n === null ? '' : n === g.n ? 'تعادل' : n > g.n === mine ? 'خسرت' : 'فزت';
  return <div className="game dare"><i><Dot en={P.en} p={P.p} /></i><b>{P.name}</b><div className="dare-n" dir="ltr"><strong>{g.n}</strong>{n !== null && <><span>:</span><strong className={cx(n > g.n && 'up')}>{n}</strong></>}</div>{said ? <b className={cx('dare-w', said === 'فزت' && 'won')}>{said}</b> : !mine && open && <Btn cls="gold small" icon={<PiPlayFill />} onClick={(e) => { e?.stopPropagation?.(); app.set({ dare: { k: g.k, id: m.id, conv: m.conv, n: g.n, name } }); tab('camera'); }}>العب</Btn>}</div>;
}
