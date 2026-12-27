// The buttons beside a blink, and what they do under the finger, as in Snapchat's Spotlight: the heart jumps and throws little hearts, the two arrows
// turn half round and become yellow, the plus becomes a tick and goes. Seen at once; the server is told meanwhile (acts.jsx).
import { useState } from 'react';
import { PiChatCircleFill, PiCheckBold, PiFireFill, PiHeartBold, PiHeartFill, PiPlusBold, PiRepeatBold, PiShareFatFill, PiSparkleFill } from 'react-icons/pi';
import { api } from '../shared/api.js';
import { Avatar, oops } from '../shared/ui.jsx';
import { buzz, cx, n } from '../shared/util.js';
import { bus, me, useMe } from './state.js';
import { likeStory, repost } from './acts.jsx';
import { openShare } from './share.jsx';

// how often it was switched while it was being looked at: what comes already liked does not jump
export function useTurns(on) { const [was, setWas] = useState(on), [k, setK] = useState(0); if (was !== on) { setWas(on); setK(k + 1); } return k; }
const EIGHT = [0, 45, 90, 135, 180, 225, 270, 315];
export const Burst = ({ k }) => <i key={'b' + k} className="burst" aria-hidden="true"><i />{EIGHT.map((a) => <PiHeartFill key={a} style={{ '--a': `${a}deg` }} />)}</i>;

export function HeartBtn({ s, line, bare }) { // line: an empty heart as long as it is not liked
  const on = !!s.liked, k = useTurns(on), I = line && !on ? PiHeartBold : PiHeartFill;
  return <button type="button" className={cx('b-heart', bare && 'ib')} aria-label="إعجاب" aria-pressed={on} onClick={() => likeStory(s)}><span className="hb"><I key={k} className={cx(on && 'red', on && k > 0 && 'jump')} />{on && k > 0 && <Burst k={k} />}</span>{!bare && <small>{n(s.likes)}</small>}</button>;
}
export function PassBtn({ s }) {
  const on = !!s.passed, k = useTurns(on);
  return <button className={cx('b-pass', on && 'on')} aria-label="إعادة نشر" aria-pressed={on} onClick={() => repost(s)}><span className="hb"><PiRepeatBold key={k} className={cx(k > 0 && 'halfway')} /></span><small>{n(s.reposts)}</small></button>;
}
export const TalkBtn = ({ s, onClick }) => <button className="b-talk" aria-label="التعليقات" onClick={onClick}><span className="hb"><PiChatCircleFill />{s.news && <i className="newdot" />}</span><small>{n(s.comments)}</small></button>;
export const SendBtn = ({ kind = 'story', x, url, text, onClick }) => { const send = () => openShare({ kind, ref: x.id, url, text }); return <button className="b-send" aria-label="مشاركة" onClick={onClick ? () => onClick(send) : send}><span className="hb"><PiShareFatFill /></span><small>{n(x.shares)}</small></button>; };
// follow whoever made it
export function PlusBtn({ u }) {
  const [done, set] = useState(false);
  const go = async () => { if (done) return; set(true); buzz('firm'); const t = performance.now(); try { await api(`/api/follow/${u.id}`, {}); setTimeout(() => bus.emit('near', u.id), Math.max(0, 950 - (performance.now() - t))); } catch (e) { set(false); oops(e); } };
  return <button className={cx('f-add', done && 'ticked')} aria-label={done ? `تتابع ${u.name}` : `متابعة ${u.name}`} onClick={go}>{done ? <PiCheckBold /> : <PiPlusBold />}</button>;
}
// above the words of a blink: I passed it on, somebody of mine did, or why it came
export function Why({ s }) {
  const my = useMe(); if (s.passed) return <span className="f-why"><Avatar u={my} s={22} />أعدت نشرها</span>; if (s.by && s.by.id !== s.user.id && s.by.id !== me()?.id) return <span className="f-why"><Avatar u={s.by} s={22} />أعاد نشرها {s.by.name}</span>;
  return s.why === 'hot' ? <span className="f-why hot"><PiFireFill />ترند</span> : s.why === 'new' ? <span className="f-why"><PiSparkleFill />جديد</span> : null;
}
