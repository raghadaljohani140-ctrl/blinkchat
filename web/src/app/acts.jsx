// What can be done with a blink, the same wherever it is shown; every place that shows it hears of the change («blink» on the bus)
import { PiChatSlash, PiChatText, PiDownloadSimple, PiEye, PiEyeSlash, PiFlag, PiLinkSimple, PiPushPin, PiRocketLaunch, PiTrash, PiUser } from 'react-icons/pi';
import { api, del, put } from '../shared/api.js';
import { ask, forgetAll, pick, tryIt } from '../shared/ui.jsx';
import { buzz } from '../shared/util.js';
import { bus } from './state.js';
import { go } from './nav.jsx';
import { share } from './bits.jsx';
import { reportSheet } from './report.jsx';

const tell = (id, r) => bus.emit('blink', { id, ...r });
export async function likeStory(s) { buzz(); const r = await tryIt(() => api(`/api/stories/${s.id}/like`, {})); if (r) tell(s.id, { liked: r.liked, likes: r.likes }); }
export async function repost(s) { buzz('firm'); const r = await tryIt(() => api(`/api/stories/${s.id}/repost`, {}), s.passed ? 'ألغيت إعادة النشر' : 'انتشرت عند أصدقائك ومتابعينك'); if (r) tell(s.id, { passed: r.passed, reposts: r.reposts }); }
// change(p): the blink is different now; drop(): it is gone from the list; less: offered where the app chose it, not the person
export const blinkMenu = (s, { mine, change, drop, viewers, less }) => pick(mine ? [
  viewers && { icon: <PiEye />, label: 'من شاهدها', do: viewers }, s.public && { icon: <PiPushPin />, label: s.keep ? 'إلغاء التثبيت في ملفي' : 'تثبيت دائم في ملفي العام', do: () => tryIt(async () => change((await put(`/api/stories/${s.id}`, { keep: !s.keep })).story), 'تم') }, s.public && { icon: <PiRocketLaunch />, label: 'تعزيز البلينكس', sub: 'PLUS: ظهور أعلى في اكسبلور ليوم كامل', do: () => tryIt(async () => change((await api(`/api/stories/${s.id}/boost`, {})).story), 'انطلق التعزيز') },
  { icon: s.talk ? <PiChatSlash /> : <PiChatText />, label: s.talk ? 'إقفال التعليقات' : 'فتح التعليقات', do: () => tryIt(async () => change((await put(`/api/stories/${s.id}`, { talk: !s.talk })).story)) }, { icon: <PiDownloadSimple />, label: 'حفظ في الذكريات', do: () => tryIt(() => api('/api/memories', { media: s.media.id, overlay: s.overlay, fx: s.fx, caption: s.caption, sound: s.sound }), 'انحفظت في الذكريات') },
  { icon: <PiTrash />, label: 'حذف', danger: true, do: async () => { if (await ask('حذف البلينكس؟', 'تختفي عند الجميع ولا ترجع.', { ok: 'حذف', danger: true })) if (await tryIt(() => del(`/api/stories/${s.id}`))) { forgetAll(); drop(); } } }]
  : [less && s.public && { icon: <PiEyeSlash />, label: 'مو مهتم', sub: 'ما ترجع لك، ونقلل من مثلها', do: () => tryIt(async () => { await api(`/api/stories/${s.id}/less`, {}); drop(); }, 'تمام، بنقلل من هذا النوع') }, s.public && { icon: <PiLinkSimple />, label: 'نسخ أو مشاركة الرابط', do: () => share(`/s/${s.id}`, s.caption) }, { icon: <PiUser />, label: `ملف ${s.user.name}`, do: () => go('user', { name: s.user.username }) }, { icon: <PiFlag />, label: 'إبلاغ', danger: true, do: () => reportSheet('story', s.id) }]);
