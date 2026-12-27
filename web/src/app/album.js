// Pictures and videos out of the phone's album, in the iPhone app from version 9 on (ios/App/Album.swift). The field of a page has iOS write every video anew before it hands it over, as large as it was: that takes longer than
// the video lasts, and then it had to be made smaller once more. The app takes it as it is and makes the small one at once, and only that one comes into the page. Meanwhile the picture of the video is there (Preparing in main.jsx)
import { native } from '../shared/util.js';
import { usePicker } from '../shared/picture.js';
import { app } from './state.js';
import { MOST, fromPhoneAlbum, share } from './cut.jsx';

const LONG = 600; // of a longer one only so much is offered to choose from
async function pick(many) {
  const { n = 0 } = await native.album('pick', { many: many ? 10 : 1 }); if (!n) return []; const l = []; let gone = false;
  const tell = (x) => app.set({ prep: { ...app.get().prep, ...x } }); app.set({ prep: { p: 0, stop: () => { gone = true; app.set({ prep: null }); native.album('stop'); } } });
  try {
    for (let i = 0; i < n && !gone; i++) {
      const at = (p) => { if (!gone) tell({ p: (i + p) / n }); }, cloud = setInterval(() => native.album('how').then((r) => { if (!gone && r.p > 0 && r.p < 1) at(r.p * 0.4); }), 300); let r; try { r = await native.album('load', { i }); } finally { clearInterval(cloud); }
      if (gone) break; if (r.err) throw new Error('تعذّر فتحه من الاستديو. حاول مرة أخرى.'); if (r.kind === 'video') tell({ film: true, ...(!many && { pic: `data:image/jpeg;base64,${r.thumb}`, wide: r.w / r.h > 0.8 }) });
      const light = r.plain && Math.max(r.w, r.h) <= 1920 && r.size / r.secs < share(r.secs) * 1.3 && r.secs <= MOST + 1, long = !many && r.secs > MOST + 1; // light: small enough as it is. long: a part of it is chosen first
      l.push(await fromPhoneAlbum(r, { light, how: long ? { to: LONG, small: true, rate: 1.1e5 } : { to: MOST, rate: share(r.secs) }, only: !many, said: at, gone: () => gone }));
    }
    return gone ? [] : l;
  } catch (e) { if (gone) return []; throw e; } finally { if (!gone) app.set({ prep: null }); }
}
if (native?.album) usePicker(pick);
