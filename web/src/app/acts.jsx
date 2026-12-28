// What can be done with a blink, the same wherever it is shown; every place that shows it hears of the change («blink» on the bus)
import { useEffect, useState } from 'react';
import { EN } from '../shared/lang.js';
import { PiChatSlashBold, PiChatTextBold, PiClockBold, PiDeviceMobileBold, PiDownloadSimpleBold, PiEyeBold, PiEyeSlashBold, PiFlagBold, PiGlobeBold, PiHeartBold, PiLinkSimpleBold, PiLockBold, PiMusicNotesPlusBold, PiProhibitBold, PiPushPinBold, PiRocketLaunchBold, PiSpeakerSlashBold, PiStarBold, PiTimerBold, PiTrashBold, PiUserBold, PiUsersThreeBold, PiVideoCameraBold } from 'react-icons/pi';
import { api, del, put } from '../shared/api.js';
import { Face, ask, forgetAll, oops, pick, tryIt } from '../shared/ui.jsx';
import { buzz, cx, plural } from '../shared/util.js';
import { ownVoice } from './tune.js';
import { app, bus } from './state.js';
import { canMark, toPhone } from './mark.js';
import { go, tab } from './nav.jsx';
import { share } from './bits.jsx';
import { reportSheet } from './report.jsx';

// where a blink can go, by the names and signs of the page «إرسال إلى». «بلينك» is the page that everybody sees; the app's own mark stands for it. Names only: the owner wants no explanations there
export const AUD = [['public', 'بلينك', Face], ['friends', 'أصدقائي', PiUsersThreeBold], ['best', 'أعز الأصدقاء', PiStarBold], ['followers', 'عام', PiGlobeBold]];
/** Where one of mine went. The same signs tell it on its card and, with the names, when it is open */
export const went = (s) => [s.audience, s.also].map((k) => AUD.find((a) => a[0] === k)).filter(Boolean);
// a sound: put under something new, or given to everybody and taken back by whoever made it
export const takeSound = (s) => { app.set({ tune: { ...s, at: 0 } }); tab('camera'); };
export const freeSound = (s, open) => tryIt(() => put('/api/sounds/' + s.id, { open }), open ? 'أصبح صوتك عامًا، ويمكن لأي شخص استخدامه' : 'أصبح صوتك خاصًا، ولا يستخدمه سواك');
// What «بلينك» takes is the owner's to say (config.blink): videos from so many seconds on, and no pictures. The app says so beforehand and stops nobody; the server
// decides, and what it refuses stays with its maker, marked, with the reason beside it
const secsOf = (n) => (EN ? `${n} second${n === 1 ? '' : 's'}` : plural(n, 'ثانية', 'ثانيتان', 'ثوانٍ', 'ثانية')), rule = () => app.get().config?.blink;
export const unfit = (r) => { const b = rule(); return !b ? '' : r.kind !== 'video' ? (b.photos ? '' : 'photo') : (r.secs || 0) < b.secs - 0.2 ? 'short' : ''; };
/* Why it is not taken, said without a box and without red: a ring with the seconds that are there out of those that are wanted, or a film camera where a picture is not enough */
export function Refusal({ k, secs, after }) {
  const of = rule()?.secs || 0, want = of ? `${secsOf(of)} وأكثر` : '', has = secs ? Math.max(1, Math.floor(secs)) : 0, mine = has ? `مقطعك ${secsOf(has)}` : 'المقطع قصير', ring = k === 'short' && has && of;
  const [head, more] = k === 'photo' ? ['لا تُنشر الصور هنا', `يلزم مقطع مدته ${want || 'فيديو'}`] : [mine, `يلزم ${want}`], why = k === 'photo' ? `لا تُنشر الصور فيه${want && `، يلزم مقطع مدته ${want}`}` : `${mine}${want && `، ويلزم ${want}`}`;
  return <div className={cx('refusal', after && 'after')}>{ring ? <svg className="r-ring" viewBox="0 0 38 38" aria-hidden="true"><circle cx="19" cy="19" r="16" /><circle className="on" cx="19" cy="19" r="16" strokeDasharray={`${(100.5 * Math.min(1, secs / of)).toFixed(1)} 101`} /><text x="19" y="24.5">{has}</text></svg> : <i className="r-ic">{k === 'photo' ? <PiVideoCameraBold /> : <PiTimerBold />}</i>}<span><b>{after ? 'مرفوض من «بلينك»' : head}</b><small>{after ? why : more}</small></span></div>;
}
// What is looked at before others see it, or was kept back (server/lib/guard.js): said to its maker alone, on its card and where it is open
export const Mark = ({ s }) => (s.refused ? <em className="nogo"><PiProhibitBold />مرفوض</em> : s.check ? <em className="nogo">{s.check.no ? <PiProhibitBold /> : <PiClockBold />}{s.check.no ? 'لم يُنشر' : 'قيد المراجعة'}</em> : null);
const WHY = { sex: 'محتوى جنسي أو عُري', child: 'إساءة إلى صغار السن', violence: 'عنف أو دم', threat: 'تهديد أو ابتزاز أو تحرش', hate: 'كراهية أو عنصرية', insult: 'سب أو إساءة', terror: 'ترويج للإرهاب', drugs: 'مخدرات أو ممنوعات', gambling: 'قمار', fraud: 'احتيال', private: 'صور أو معلومات خاصة بشخص', law: 'مخالفة للأنظمة', spam: 'إعلانات مزعجة', refused: 'محتوى ممنوع' };
export function Checked({ s, change }) {
  const c = s.check; useEffect(() => bus.on('story', () => api(`/api/stories/${s.id}`).then((r) => change({ check: r.story.check }), () => {})), []); /* the answer may come while it is being watched */ const [asked, set] = useState(!!c.asked), kind = c.cat === 'self', ask_ = () => tryIt(async () => { await api(`/api/checks/${c.id}/ask`, {}); set(true); }, 'وصل طلبك إلى فريق بلينك');
  return <div className="refusal after checked"><i className="r-ic">{!c.no ? <PiClockBold /> : kind ? <PiHeartBold /> : <PiProhibitBold />}</i><span><b>{!c.no ? 'قيد المراجعة' : kind ? 'نتمنى أن تكون بخير' : 'لم يُنشر'}</b><small>{!c.no ? 'يظهر للناس بعدها' : kind ? 'كلّم شخصًا قريبًا تثق به، أو اتصل بالرقم 937 في أي وقت' : WHY[c.cat] || WHY.law}</small></span>{c.no && c.id && <button className="askagain" disabled={asked} onClick={ask_} onPointerDown={(e) => e.stopPropagation()}>{asked ? 'طُلبت المراجعة' : 'طلب مراجعة'}</button>}</div>;
}
// The sound of a video of mine is nobody's to use until I save it: under my name, and it stays when the video is gone
export async function saveVoice(s, change) {
  const title = await ask('اسم الصوت', '', { field: true, value: '', max: 60, ok: 'حفظ' }); if (typeof title !== 'string') return;
  const r = await tryIt(async () => { const a = await api(`/api/stories/${s.id}/sound`, { title: title.trim() }); if (a.voice !== 'ask') return a; await ownVoice(await (await fetch(`/media/${s.media.id}`)).blob(), s.id, title.trim()); return api(`/api/stories/${s.id}`); }, 'تم حفظ الصوت باسمك'); if (r?.story) change({ sound: r.story.sound });
}
const tell = (id, r) => bus.emit('blink', { id, ...r }), turns = new Map();
// A touch is seen at once and the server is told meanwhile. It is told how things should be, so a second touch before its answer does no harm: the last
// one counts. If the server says no, everything is as it was.
async function press(s, what, on, now) {
  const key = what + s.id, my = {}, was = Object.fromEntries(Object.keys(now).map((k) => [k, s[k]])); turns.set(key, my); tell(s.id, now);
  try { const r = await api(`/api/stories/${s.id}/${what}`, { on }); if (turns.get(key) === my) tell(s.id, r); } catch (e) { if (turns.get(key) === my) tell(s.id, was); oops(e); }
}
export function likeStory(s) { const on = !s.liked; buzz(on ? 'firm' : ''); return press(s, 'like', on, { liked: on, likes: Math.max(0, (s.likes || 0) + (on ? 1 : -1)) }); }
export function repost(s) { const on = !s.passed; buzz(on ? 'firm' : ''); return press(s, 'repost', on, { passed: on, reposts: Math.max(0, (s.reposts || 0) + (on ? 1 : -1)) }); }
// change(p): the blink is different now; drop(): it is gone from the list; less: offered where the app chose it, not the person; hush: its sound off
export const blinkMenu = (s, { mine, change, drop, viewers, less, hush }) => pick(mine ? [
  viewers && { icon: <PiEyeBold />, label: 'من شاهدها', do: viewers }, hush && { icon: <PiSpeakerSlashBold />, label: 'كتم الصوت', do: hush }, s.public && !s.keep && { icon: <PiPushPinBold />, label: 'احفظه في ملفي', do: () => tryIt(async () => change((await put(`/api/stories/${s.id}`, { keep: true })).story), 'تم الحفظ في ملفك') /* from the time when they lasted a day */ }, s.public && { icon: <PiPushPinBold />, label: s.pin ? 'إلغاء التثبيت' : 'التثبيت في أول ملفي', do: () => tryIt(async () => { change((await put(`/api/stories/${s.id}`, { pin: !s.pin })).story); bus.emit('story', {}); }, s.pin ? 'تم إلغاء التثبيت' : 'تم التثبيت في أول ملفك') }, s.public && { icon: <PiRocketLaunchBold />, label: 'تعزيز البلينكس', sub: 'PLUS: ظهور أعلى في «بلينك» ليوم كامل', do: () => tryIt(async () => change((await api(`/api/stories/${s.id}/boost`, {})).story), 'بدأ التعزيز') },
  s.kind === 'video' && !s.sound && { icon: <PiMusicNotesPlusBold />, label: 'احفظ الصوت', do: () => saveVoice(s, change) },
  s.sound?.own === s.user.id && { icon: s.sound.open ? <PiLockBold /> : <PiGlobeBold />, label: s.sound.open ? 'اجعل صوتك خاصًا' : 'اجعل صوتك عامًا', do: async () => { const r = await freeSound(s.sound, !s.sound.open); if (r) change({ sound: { ...s.sound, open: r.sound.open || undefined } }); } },
  { icon: s.talk ? <PiChatSlashBold /> : <PiChatTextBold />, label: s.talk ? 'إقفال التعليقات' : 'فتح التعليقات', do: () => tryIt(async () => change((await put(`/api/stories/${s.id}`, { talk: !s.talk })).story)) }, { icon: <PiDeviceMobileBold />, label: 'الحفظ في الجوال', do: () => tryIt(() => toPhone(s, s.user.username)) }, { icon: <PiDownloadSimpleBold />, label: 'الحفظ في الذكريات', do: () => tryIt(() => api('/api/memories', { media: s.media.id, overlay: s.overlay, fx: s.fx, caption: s.caption, sound: s.sound, spots: s.spots }), 'تم الحفظ في الذكريات') },
  { icon: <PiTrashBold />, label: 'حذف', danger: true, do: async () => { if (await ask('هل تريد حذف البلينكس؟', 'تختفي لدى الجميع ولا يمكن استعادتها.', { ok: 'حذف', danger: true })) if (await tryIt(() => del(`/api/stories/${s.id}`))) { forgetAll(); drop(); } } }]
  : [s.sound?.open && { icon: <PiMusicNotesPlusBold />, label: 'استخدم هذا الصوت', sub: `${s.sound.title}${s.sound.by ? ` · ${s.sound.by}` : ''}`, do: () => takeSound(s.sound) }, less && s.public && { icon: <PiEyeSlashBold />, label: 'غير مهتم', do: () => tryIt(async () => { await api(`/api/stories/${s.id}/less`, {}); drop(); }, 'حسنًا، سنقلل من هذا النوع') }, hush && { icon: <PiSpeakerSlashBold />, label: 'كتم الصوت', do: hush }, s.public && { icon: <PiLinkSimpleBold />, label: 'نسخ أو مشاركة الرابط', do: () => share(`/s/${s.id}`, s.caption) }, s.save && (canMark || s.media.kind === 'image') && { icon: <PiDeviceMobileBold />, label: 'الحفظ في الجوال', do: () => tryIt(() => toPhone(s, s.user.username)) }, { icon: <PiUserBold />, label: `ملف ${s.user.name}`, do: () => go('user', { name: s.user.username }) }, { icon: <PiFlagBold />, label: 'إبلاغ', danger: true, do: () => reportSheet('story', s.id) }]);
