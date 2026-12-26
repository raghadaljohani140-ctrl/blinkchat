// The games on the camera: a drawing over its live picture, played with a finger. One of them is one file with its rules and its drawing (pour.js); here is what they
// share: the board, the clock, the sound, the number at the end, and daring somebody, which is a message in the chat (Dare) that the other one answers by playing.
import { useEffect, useRef, useState } from 'react';
import { PiArrowClockwiseBold, PiChatCircleBold, PiCrownSimpleFill, PiPlayFill, PiSwordBold } from 'react-icons/pi';
import { api } from '../shared/api.js';
import { Arrow, Btn, sheet, toast, tryIt } from '../shared/ui.jsx';
import { buzz, cx, keep as store } from '../shared/util.js';
import { app } from './state.js';
import { go, tab } from './nav.jsx';
import { PeoplePick, split } from './share.jsx';
import * as pour from './pour.js';

const PourPic = () => <svg viewBox="0 0 64 64" aria-hidden="true"><rect width="64" height="64" fill="#d9c2f7" /><path d="M66 9H36C27 9 22 14 22 21V24H33V22C33 20 34 19 36 19H66Z" fill="#ff6a13" stroke="#2a0f3a" strokeWidth="2.4" /><path d="M20 23.500H35V28H20Z" fill="#ff8a42" stroke="#2a0f3a" strokeWidth="2.4" strokeLinejoin="round" /><path d="M25 28H30V42H25Z" fill="#35b6f2" stroke="#2a0f3a" strokeWidth="2" /><path d="M14 34H41L38 56.500H17Z" fill="#fff" fillOpacity=".75" stroke="#2a0f3a" strokeWidth="2.6" strokeLinejoin="round" /><path d="M16 42Q21.500 39.500 27.500 42T39 42L37.200 55.200H17.800Z" fill="#35b6f2" /><circle cx="23" cy="47.500" r="2.300" fill="#2a0f3a" /><path d="M29.500 48.500q2.700-3.800 5.400 0" fill="none" stroke="#2a0f3a" strokeWidth="2.200" strokeLinecap="round" /></svg>;
export const PLAYS = [{ k: 'pour', name: 'لا يفيض', on: pour, Pic: PourPic }], playOf = (k) => PLAYS.find((p) => p.k === k) || null;
export const PlayPic = ({ f }) => <f.Pic />;
export const mayPlay = () => { const s = app.get(); return !!(s.config?.flags.play || s.me?.admin); }; // as long as it is not open to everybody, the team tries it

// ---- the sound: water that rises with the glass, as in a real one, and a few notes
function band() {
  let ac = null, run = null; const on = () => { if (!ac) { const A = window.AudioContext || window.webkitAudioContext; if (!A) return null; ac = new A(); } if (ac.state !== 'running') ac.resume().catch(() => {}); return ac; };
  const note = (f, at, long, loud = 0.16, kind = 'triangle', to = f) => { const c = on(); if (!c) return; const o = c.createOscillator(), g = c.createGain(), t = c.currentTime + at; o.type = kind; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(to, t + long); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(loud, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + long); o.connect(g).connect(c.destination); o.start(t); o.stop(t + long + 0.02); };
  const water = () => { const c = on(); if (!c || run) return; const n = c.sampleRate, b = c.createBuffer(1, n * 2, n), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; const s = c.createBufferSource(), low = c.createBiquadFilter(), ring = c.createBiquadFilter(), g = c.createGain(), r = c.createGain(); s.buffer = b; s.loop = true; low.type = 'lowpass'; low.frequency.value = 1500; ring.type = 'bandpass'; ring.Q.value = 9; ring.frequency.value = 340; g.gain.value = 0; r.gain.value = 0; s.connect(low).connect(g).connect(c.destination); s.connect(ring).connect(r).connect(c.destination); s.start(); run = { s, g, r, ring }; };
  return {
    wake: on,
    tell(what) { if (what === 'on') water(); else if (what === 'good') { note(660, 0, 0.14); note(880, 0.09, 0.2); } else if (what === 'exact') { note(784, 0, 0.13); note(988, 0.08, 0.13); note(1318, 0.16, 0.34, 0.18); } else if (what === 'over') { note(520, 0, 0.5, 0.17, 'sine', 90); } else if (what === 'short' || what === 'much') { note(330, 0, 0.16); note(233, 0.13, 0.34); } },
    pour(lands, level) { if (!run) return; const t = ac.currentTime; run.g.gain.setTargetAtTime(lands ? 0.05 : 0, t, 0.04); run.r.gain.setTargetAtTime(lands ? 0.34 : 0, t, 0.04); run.ring.frequency.setTargetAtTime(300 + 900 * level ** 1.5, t, 0.05); },
    hush() { if (run) { try { run.s.stop(); } catch { /* it has not begun */ } run = null; } ac?.close().catch(() => {}); ac = null; },
  };
}

/** The board over the camera's picture. onLive: a round is being played, so everything else steps aside; dare: { id, conv, n, name }, the message that is answered */
export function Play({ k, turn, dare, active, onLive, onAgain, onDone }) {
  const P = playOf(k), cv = useRef(null), now = useRef({}), [end, setEnd] = useState(null); now.current.onLive = onLive;
  useEffect(() => { let on = true; api(`/api/play/${k}`).then((r) => on && store.set('play.' + k, Math.max(r.best, store.get('play.' + k, 0)))).catch(() => {}); return () => { on = false; }; }, [k]);
  useEffect(() => {
    if (!active) return undefined; const el = cv.current, c = el.getContext('2d'), g = P.on.game((Math.random() * 2 ** 31) | 0), sfx = band(); let id = 0, last = 0, left = 0, held = false, live = false, over = false; setEnd(null); el.dataset.at = ''; el.game = g; // game: for the tests
    const font = getComputedStyle(document.body).fontFamily; document.fonts?.load('700 20px TypeFun', 'فاض').catch(() => {});
    const size = () => { const r = el.getBoundingClientRect(), d = Math.min(3, devicePixelRatio || 1), w = Math.round(r.width * d), h = Math.round(r.height * d); if (w && (el.width !== w || el.height !== h)) { el.width = w; el.height = h; } };
    const done = async () => { over = true; const n = g.score, was = store.get('play.' + k, 0); store.set('play.' + k, Math.max(was, n)); setEnd({ n, best: Math.max(was, n), record: n > was && n > 0 }); now.current.onLive(false); try { const r = await api(dare ? `/api/games/${dare.id}/score` : `/api/play/${k}`, { n }); store.set('play.' + k, r.best); } catch { /* the number stays on the phone, and goes along with the next one */ } };
    const step = (t) => {
      id = requestAnimationFrame(step); const dt = Math.min(0.05, (t - (last || t)) / 1000); last = t; left += dt; while (left >= 1 / 120) { g.step(1 / 120, held); left -= 1 / 120; }
      for (const x of g.news.splice(0)) { sfx.tell(x); if (x !== 'on' && x !== 'off') buzz(x === 'exact' || x === 'over' ? 'firm' : ''); } sfx.pour(g.lands && g.at !== 'good' && g.at !== 'lost', g.level);
      if (!live && g.at === 'pour') { live = true; now.current.onLive(true); } if (g.at === 'lost' && g.t > 0.95 && !over) done(); el.dataset.at = g.at; size(); const s = el.width / 1080; if (!s) return; c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, el.width, el.height); c.setTransform(s, 0, 0, s, 0, 0); P.on.draw(c, g, el.height / s, { font: `TypeFun, ${font}`, hint: true });
    }; id = requestAnimationFrame(step);
    const down = (e) => { e.preventDefault(); e.stopPropagation(); held = true; sfx.wake(); try { el.setPointerCapture(e.pointerId); } catch { /* it was let go already */ } }, up = (e) => { e.stopPropagation(); held = false; }, away = () => { held = false; }; el.addEventListener('pointerdown', down); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); el.addEventListener('contextmenu', (e) => e.preventDefault()); window.addEventListener('blur', away); document.addEventListener('visibilitychange', away);
    return () => { cancelAnimationFrame(id); sfx.hush(); el.removeEventListener('pointerdown', down); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up); window.removeEventListener('blur', away); document.removeEventListener('visibilitychange', away); now.current.onLive(false); };
  }, [k, turn, active]);
  const vs = dare && end && (end.n > dare.n ? `غلبت ${dare.name}` : end.n === dare.n ? `تعادلت مع ${dare.name}` : `${dare.name} غلبك`), send = app.use((s) => !!s.config?.flags.play);
  return <><canvas ref={cv} className="playing" aria-label={P.name} />{end && <><div className="pl-best" role="status">{vs ? <><b dir="ltr">{end.n} : {dare.n}</b><span>{vs}</span></> : <><PiCrownSimpleFill /><b>{end.best}</b>{end.record && <span>رقم جديد!</span>}</>}</div>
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
  return <div className="game dare"><i><P.Pic /></i><b>{P.name}</b><div className="dare-n" dir="ltr"><strong>{g.n}</strong>{n !== null && <><span>:</span><strong className={cx(n > g.n && 'up')}>{n}</strong></>}</div>{said ? <b className={cx('dare-w', said === 'فزت' && 'won')}>{said}</b> : !mine && open && <Btn cls="gold small" icon={<PiPlayFill />} onClick={(e) => { e?.stopPropagation?.(); app.set({ dare: { k: g.k, id: m.id, conv: m.conv, n: g.n, name } }); tab('camera'); }}>العب</Btn>}</div>;
}
