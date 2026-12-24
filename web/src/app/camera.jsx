import { useEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { PiXBold, PiLightningFill, PiLightningSlashBold, PiCameraRotateBold, PiTimerBold, PiSlidersHorizontalBold, PiImagesBold, PiImagesSquareBold, PiCameraSlashBold, PiMagnifyingGlassBold, PiUsersThreeBold, PiStarBold, PiBroadcastBold, PiGlobeBold, PiEyeBold, PiCaretDownBold, PiMapPinBold, PiPushPinBold, PiGridNineBold, PiMusicNotesBold, PiMusicNotesFill, PiSmileyWinkBold } from 'react-icons/pi';
import { api } from '../shared/api.js';
import { Arrow, Back, Btn, Chips, Empty, IconBtn, Row, Spin, ask, forgetAll, oops, pick, sheet, toast } from '../shared/ui.jsx';
import { cx, keep as store, mmss, native, uid } from '../shared/util.js';
import { bitmap, choose, fitTall, send, size, small, toBlob } from '../shared/picture.js';
import { H, W, appCam, appLens, webLens } from './lens.js';
import { FX, Mine, fxCss } from './bits.jsx';
import { Editor } from './editor.jsx';
import { MOST, readFilm } from './cut.jsx';
import { app, bus, loadChats, useConfig, useMe } from './state.js';
import { back, go, nav, tab } from './nav.jsx';
import { PeoplePick, PickRow, split, usePeople } from './share.jsx';
import { minor, saveMe } from './profile.jsx';
import { PlacePick } from './placepick.jsx';
import { pickSound } from './sounds.jsx';
import { ownVoice } from './tune.js';
import { faceEye, faceKit, dropKit } from './face.js';
import { FACES, faceOf } from './facelist.js';
import { FaceRow } from './faces.jsx';

// One of the five sections of the app (tabbed), and also opened on top of a page to send to somebody, to a place or to my story.
export function Camera({ to, place, memory, active, tabbed }) {
  const me = useMe(), config = useConfig(), [shot, setShot] = useState(null), [ready, setReady] = useState(null), [st, setSt] = useState('live'), urls = useRef([]);
  const url = (b) => { const u = URL.createObjectURL(b); urls.current.push(u); return u; }, drop = () => urls.current.splice(0).forEach((u) => URL.revokeObjectURL(u)); useEffect(() => drop, []);
  const took = async (s, fx = '') => { const x = { ...s, id: uid(), fx, src: url(s.blob), poster: s.thumb && url(s.thumb) }; if (x.kind === 'image') { const i = new Image(); i.src = x.src; await i.decode().catch(() => {}); } setShot(x); setSt('edit'); };
  const again = () => { setShot(null); setReady(null); setSt('live'); drop(); }, refit = async () => { const fill = !shot.fill, base = fitTall(shot.pic, W, H, fill), src = url(await toBlob(base, 'image/jpeg', 0.92)); setShot((x) => ({ ...x, fill, base, src })); };
  useEffect(() => { if (memory) (async () => { try { if (memory.sound && !memory.sound.in) app.set({ tune: memory.sound }); await took(await fromFile(await (await fetch(`/media/${memory.media.id}`)).blob())); } catch (e) { oops(e); back(); } })(); }, []);
  const calling = app.use((s) => !!s.call); useEffect(() => { if (calling && appCam) appCam('close'); }, [calling]); useEffect(() => () => { if (appCam) appCam('close'); }, []); // a call needs the camera for itself
  useEffect(() => { if (tabbed) nav.set({ bare: !!shot }); }, [!!shot]); // no bottom bar while a shot is being edited
  useEffect(() => { bus.emit('sky'); }, [st]); // the list of who gets it is a light page, the camera is a dark one: the clock above it changes its colour (main.jsx)
  const leave = () => { app.set({ tune: null }); if (tabbed) again(); else back(); }, sent = { caption: '', keep: false, place: place?.id, mode: me.prefs.camera.mode, secs: me.prefs.camera.secs, memory: me.prefs.camera.keep }; // straight from the editor, with the usual choices
  const pub = to === 'public', aud = open_(me, place || pub ? 'public' : me.prefs.privacy.story), direct = to?.key ? async (r) => { queue({ ...sent, r, ...split([to.key]), audience: '' }); leave(); } : null, story = config.flags.stories ? async (r) => { queue({ ...sent, r, ...split([]), audience: aud, keep: pub && aud === 'public' }); leave(); } : null;
  if (st === 'send') return <Send r={ready} to={to} place={place} onBack={() => setSt('edit')} done={() => { app.set({ tune: null }); if (tabbed) again(); }} tabbed={tabbed} />;
  return <>{shot && <div className="camlayer"><Editor key={shot.id} shot={shot} tune={app.get().tune} place={place} onFit={shot.pic && refit} onBack={() => { again(); if (memory) { app.set({ tune: null }); back(); } }} onNext={direct || ((r) => { setReady(r); setSt('send'); })} onStory={story} open={aud === 'public'} next={to?.name ? `إرسال إلى ${to.name}` : 'إرسال إلى'} /></div>}{!shot && !memory && <Live active={active} took={took} story={to === 'story' || pub} tabbed={tabbed} />}</>;
}
// from the phone's photos: a tall picture fills the screen, a wide or square one is shown whole (the editor has a button for the other way)
async function fromFile(f) {
  if (f.type.startsWith('video/') || /\.(mov|mp4|m4v)$/i.test(f.name || '')) return { kind: 'video', ...(await readFilm(f)) };
  const pic = await bitmap(f), [w, h] = size(pic), fill = w / h < 0.8, base = fitTall(pic, W, H, fill); return { kind: 'image', base, blob: await toBlob(base, 'image/jpeg', 0.92), fill, pic: Math.abs(w / h - W / H) > 0.02 ? pic : null };
}

const kept = { on: false, kit: null }; // the face filters: whether they were on when the last shot was taken, and what they need, once it has been fetched
const MAX = MOST, HOLD = 230, sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
function Live({ active, took, story, tabbed }) {
  const me = useMe(), tune = app.use((s) => s.tune), unread = app.use((s) => s.unread || s.reqs), calling = app.use((s) => !!s.call), on = active && !calling, box = useRef(), v = useRef();
  const lenses = useConfig().flags.faces, [mine, setMine] = useState(!!appCam), [faced, setFaced] = useState(kept.on && lenses), [fk, setFk] = useState(() => store.get('face', FACES[0].k)), [load, setLoad] = useState(kept.kit ? 1 : 0), [seen, setSeen] = useState(true), [ck, setCk] = useState(0), cv = useRef(), face = useRef(null), own = mine && !faced; // own: the app's own camera shows the picture; the face filters need the browser's
  const [vk, setVk] = useState(0), [side, setSide] = useState('user'), [ok, setOk] = useState(false), [err, bad] = useState(null), [mode, setMode] = useState(story ? 'story' : 'photo'); // mine: the app's own camera
  const [flash, setFlash] = useState(false), [timer, setTimer] = useState(0), [grid, setGrid] = useState(false), [fx, setFx] = useState(''), [showFx, setShow] = useState(false), [count, setCount] = useState(0), [white, setWhite] = useState(false), [secs, setSecs] = useState(0), [busy, setBusy] = useState(false), [zl, setZl] = useState(0), [spot, setSpot] = useState(null);
  const zoom = useRef(1), lim = useRef({ min: 1, max: 1 }), work = useRef(false), rec = useRef(''), tick = useRef(0), zt = useRef(0);
  face.current ||= faceEye({ seen: setSeen, lost: () => setCk((k) => k + 1), /* the phone took the drawing board away: a new one */ sorry: (e) => broke(e) });
  const lens = useMemo(() => (own ? appLens(() => { const b = box.current; return b && { x: b.offsetLeft, y: b.offsetTop, w: b.offsetWidth, h: b.offsetHeight, tab: !!tabbed }; }) : webLens(() => v.current, () => { flushSync(() => setVk((k) => k + 1)); return v.current; }, { white: setWhite, note: (t) => toast(t, 'bad'), face: faced ? face.current : null })), [own, faced]);
  const start = async () => {
    bad(null); try { const r = await lens.open(side, mode === 'video'); if (!r) return; lim.current = { min: r.min || 1, max: r.max || 1 }; zoom.current = 1; setOk(true); }
    catch (e) { setOk(false); if (own && e.why !== 'denied') setMine(false); else bad(e); } // the app's camera would not start: the browser's takes over
  };
  useEffect(() => {
    if (!on) { lens.close(tabbed && !calling ? 5 : 0); clearInterval(tick.current); rec.current = ''; setSecs(0); setOk(false); if (!calling) { kept.on = false; setFaced(false); } return undefined; } start(); if (own) return undefined; // the app looks after its own camera when it goes to the background
    const h = () => { if (document.hidden) { lens.close(); setOk(false); } else start(); }; document.addEventListener('visibilitychange', h); return () => document.removeEventListener('visibilitychange', h);
  }, [side, on, lens]);
  const warm = useRef(0); useEffect(() => () => { clearInterval(tick.current); lens.close(warm.current); }, [lens]); // after a shot the camera stays warm for a while: most people come right back to it

  // the face filters: a row under the shutter. What they need is fetched the first time (about 6 MB), and meanwhile the picture is there already
  const faces = async (yes) => { if (rec.current || work.current) return; kept.on = yes; setOk(false); setShow(false); setFaced(yes); if (yes && !kept.kit) tools(); }, plain = (e) => { kept.on = false; setLoad(0); oops(e); setOk(false); setFaced(false); };
  const tools = async () => { try { kept.kit = await faceKit((p) => setLoad(p)); setLoad(1); } catch (e) { plain(e); } };
  // a phone takes the drawing boards away when the app was in the background for long or when it is short of memory: everything is made anew, and only if that does not help twice in a minute is it said
  const tries = useRef([]), broke = (e) => {
    const t = Date.now(); console.warn('faces', e); kept.kit = null; dropKit(); tries.current = tries.current.filter((x) => t - x < 60e3); if (tries.current.length > 1) { tries.current = []; plain(new Error('الفلاتر ما اشتغلت على جوالك الحين. سكّر التطبيق وافتحه وجرّب مرة ثانية.')); return; }
    tries.current.push(t); setLoad(0); setCk((k) => k + 1); setTimeout(() => { if (kept.on) tools(); }, 400);
  };
  useEffect(() => { if (!faced || !ok || load < 1 || !v.current || !cv.current) return undefined; try { face.current.on(cv.current, v.current, kept.kit); } catch (e) { broke(e); } return () => face.current.off(); }, [faced, ok, load, vk, ck]);
  useEffect(() => { face.current.set(faced ? faceOf(fk) : null); if (faced) store.set('face', fk); }, [faced, fk]); useEffect(() => () => face.current.end(), []);

  useEffect(() => { if (mode === 'video' && !own && !faced && ok) lens.open(side, true).catch(() => {}); }, [mode]); // the browser needs its microphone before the recording

  const wait = async () => { for (let i = timer; i > 0; i--) { setCount(i); await sleep(1000); } setCount(0); };
  const snap = async () => { if (!ok || count || work.current) return; work.current = true; try { if (timer) await wait(); const s = await lens.photo({ flash, mirror: me.prefs.camera.mirror }); if (s) { warm.current = 20; await took(s, fx); } } catch (e) { oops(e); } finally { work.current = false; } };
  const record = async () => {
    if (rec.current || !ok || count || work.current) return; rec.current = 'wait'; try { if (timer) await wait(); await lens.rec({ flash, secs: MAX }); } catch (e) { rec.current = ''; oops(e); return; }
    const let_go = rec.current === 'stop'; rec.current = 'on'; if (let_go) { finish(); return; } const t0 = performance.now(); setSecs(0.01); tick.current = setInterval(() => { const x = (performance.now() - t0) / 1000; setSecs(Math.min(MAX, x)); if (x >= MAX) finish(); }, 100);
  };
  const finish = async () => {
    if (rec.current === 'wait') { rec.current = 'stop'; return; } if (rec.current !== 'on') return; rec.current = 'end'; clearInterval(tick.current); setBusy(true); let s = null, fine = true;
    try { s = await lens.stop(); if (s) { warm.current = 20; await took(s, fx); } } catch (e) { fine = false; oops(e); } finally { rec.current = ''; setSecs(0); setBusy(false); } if (!s && fine && mode !== 'video') snap(); // hardly held at all: it was meant as a photo
  };
  const zoomTo = (z) => { const { min, max } = lim.current; if (max <= min) return; const x = Math.min(max, Math.max(min, z)); zoom.current = x; lens.zoom(x); setZl(x); clearTimeout(zt.current); zt.current = setTimeout(() => setZl(0), 900); };
  const flip = () => { if (!rec.current && !work.current) setSide((x) => (x === 'user' ? 'environment' : 'user')); };
  // the shutter: a tap takes a photo, holding records, and sliding up while holding comes closer
  const press = useRef(null), drop = () => { const p = press.current; press.current = null; if (!p) return; clearTimeout(p.t); if (p.held) finish(); }, down = (e) => { if (rec.current === 'on') { finish(); return; } if (mode === 'video') { record(); return; } const p = { y: e?.clientY || 0, z: zoom.current, held: false }; p.t = setTimeout(() => { p.held = true; record(); }, HOLD); press.current = p; }, slide = (e) => { const p = press.current; if (p?.held && e.clientY < p.y - 14) zoomTo(p.z * 2 ** ((p.y - 14 - e.clientY) / 130)); }, up = () => { const p = press.current; press.current = null; if (!p) return; clearTimeout(p.t); if (p.held) finish(); else snap(); };
  // the picture: a tap sets the focus, two taps turn the camera round, two fingers zoom (the row of sections stands still meanwhile)
  const pts = useRef(new Map()), g = useRef({}), hold = (x) => { const p = box.current?.closest('.pages'); if (p) p.style.overflowX = x ? 'hidden' : ''; }, gap = () => { const [a, b] = [...pts.current.values()]; return Math.hypot(a[0] - b[0], a[1] - b[1]) || 1; };
  const gd = (e) => { if (e.target.closest('button')) return; pts.current.set(e.pointerId, [e.clientX, e.clientY]); if (pts.current.size === 1) g.current = { ...g.current, x: e.clientX, y: e.clientY, two: 0 }; else if (pts.current.size === 2) { g.current.two = gap(); g.current.z = zoom.current; hold(true); } };
  const gm = (e) => { if (!pts.current.has(e.pointerId)) return; pts.current.set(e.pointerId, [e.clientX, e.clientY]); if (g.current.two && pts.current.size === 2) zoomTo((g.current.z * gap()) / g.current.two); };
  const gu = (e) => {
    if (!pts.current.delete(e.pointerId) || pts.current.size) return; if (g.current.two) hold(false); if (g.current.two || e.type === 'pointercancel') return; const q = g.current, dx = e.clientX - q.x, dy = e.clientY - q.y; if (Math.hypot(dx, dy) > 14) return;
    if (e.timeStamp - (q.last || 0) < 320) { q.last = 0; flip(); return; } q.last = e.timeStamp; if (lens.focus && ok) { const r = box.current.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top; lens.focus(x / r.width, y / r.height); setSpot({ x, y, k: uid() }); }
  };
  const now = useRef({}); now.current = { down, up, finish }; useEffect(() => { if (!own || !on) return undefined; window.blinkCam = (e) => { if (e.t === 'end') now.current.finish(); else if (e.t === 'down') now.current.down(); else if (e.t === 'up') now.current.up(); }; return () => { window.blinkCam = undefined; }; }, [own, on]); // the volume buttons, and a recording that iOS ended
  const gallery = async () => { const [f] = await choose('image/*,video/*'); if (!f) return; setBusy(true); try { await took(await fromFile(f), fx); } catch (e) { oops(e); } finally { setBusy(false); } };
  const ring = <svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="46" /><circle className="p" cx="50" cy="50" r="46" pathLength="1" style={{ strokeDashoffset: 1 - (faced && load < 1 ? load : secs / MAX) }} /></svg>;
  return <div className={cx('cam lv', tabbed && 'tabbed', secs > 0 && 'busy', faced && 'faced')}><div className="stage" ref={box} onPointerDown={gd} onPointerMove={gm} onPointerUp={gu} onPointerCancel={gu}>{!own && <video key={vk} ref={v} playsInline muted autoPlay className={cx('live', side === 'user' && 'mirror')} style={{ filter: fxCss(fx) }} />}{faced && <canvas key={ck} ref={cv} className={cx('live', side === 'user' && 'mirror', !(ok && load >= 1) && 'off')} style={{ filter: fxCss(fx) }} />}{own && fx && <div className="fxlay" style={{ WebkitBackdropFilter: fxCss(fx), backdropFilter: fxCss(fx) }} />}<div className="shade" />{grid && <div className="gridlines" />}{flash && side === 'user' && !err && <div className="facelight" />}{white && <div className="flashw" />}{count > 0 && <div className="count" key={count}>{count}</div>}{spot && <i key={spot.k} className="spot" style={{ left: spot.x, top: spot.y }} />}{zl > 0 && <span className="zoomn">{zl.toFixed(1)}×</span>}{busy && <div className="center abs"><Spin big /></div>}
    {err && <Empty icon={<PiCameraSlashBold />} title="الكاميرا مو متاحة" text={err.message}><div className="two"><Btn cls="gold small" icon={<PiImagesSquareBold />} onClick={gallery}>اختر من الصور</Btn><Btn cls="line small" onClick={() => (mine && err.why === 'denied' ? native.settings('app') : start())}>{mine && err.why === 'denied' ? 'فتح الإعدادات' : 'إعادة المحاولة'}</Btn></div></Empty>}</div>
    <div className="c-top">{tabbed ? <IconBtn label="بحث" cls="c-find" onClick={() => go('search')}><PiMagnifyingGlassBold /></IconBtn> : <span />}{secs > 0 ? <span className="rectime"><i />{mmss(secs)}</span> : tabbed && !tune && <img className="c-name" src="/brand/wordmark-dark.svg" alt="" />}{tabbed ? <div className="c-me"><button className="mebtn" aria-label="حسابي" onClick={() => go('me')}><Mine size={38} />{unread > 0 && <b className="bub">{unread > 99 ? '99+' : unread}</b>}</button></div> : <IconBtn label="إغلاق" onClick={back}><PiXBold /></IconBtn>}</div>
    {tune && !secs && !err && <div className="tunechip"><PiMusicNotesFill /><span className="mq">{tune.title}</span><button aria-label="إلغاء الصوت" onClick={() => app.set({ tune: null })}><PiXBold /></button></div>}
    {!err && <div className="c-side">{lenses && <IconBtn label="قلب الكاميرا" onClick={flip}><PiCameraRotateBold /></IconBtn>}<IconBtn label={flash ? 'إيقاف الفلاش' : 'تشغيل الفلاش'} cls={cx(flash && 'on')} onClick={() => setFlash(!flash)}>{flash ? <PiLightningFill /> : <PiLightningSlashBold />}</IconBtn><IconBtn label="إضافة صوت" cls={cx(tune && 'on')} onClick={async () => { const s = await pickSound(); if (s) app.set({ tune: s }); if (own) start(); /* a recording has borrowed the microphone from the camera */ }}><PiMusicNotesBold /></IconBtn><IconBtn label="مؤقت" cls={cx(timer && 'on')} onClick={() => setTimer(timer === 0 ? 3 : timer === 3 ? 10 : 0)}><PiTimerBold />{timer > 0 && <b>{timer}</b>}</IconBtn><IconBtn label="فلاتر" cls={cx((showFx || fx) && 'on')} onClick={() => setShow(!showFx)}><PiSlidersHorizontalBold /></IconBtn><IconBtn label="شبكة" cls={cx(grid && 'on')} onClick={() => setGrid(!grid)}><PiGridNineBold /></IconBtn></div>}
    {showFx && !err && <Chips value={fx} onChange={(f) => (FX[f]?.[2] && !me.plus ? oops({ code: 'plus', message: 'هذا الفلتر ضمن BLINKCHAT PLUS' }) : setFx(f))} items={[{ v: '', label: 'بدون' }, ...Object.entries(FX).map(([k, [l, , p]]) => ({ v: k, label: l + (p && !me.plus ? ' 👑' : '') }))]} />}
    {faced && !err ? <FaceRow value={fk} onPick={setFk} press={{ down, slide, up, drop, held: () => !!press.current?.held }} held={secs > 0 || busy} off={!ok || busy} load={load} hint={seen ? '' : 'حط وجهك قدام الكاميرا'} ring={<span className={cx('fc-ring', mode === 'video' && 'vid', secs > 0 && 'rec', load < 1 && 'load')}>{ring}</span>} onClose={() => faces(false)} />
    : <div className="shootrow">{lenses ? <IconBtn label="فلاتر الوجه" cls="side" onClick={() => faces(true)}><PiSmileyWinkBold /></IconBtn> : <IconBtn label="قلب الكاميرا" cls="side" onClick={flip}><PiCameraRotateBold /></IconBtn>}<button className={cx('shutter', mode === 'video' && 'vid', secs > 0 && 'rec')} aria-label={mode === 'video' ? 'تسجيل' : 'التقاط'} disabled={!ok || busy} onPointerDown={down} onPointerMove={slide} onPointerUp={up} onPointerCancel={up} onContextMenu={(e) => e.preventDefault()}>{ring}<i /></button><IconBtn label="من الصور" cls="side" onClick={gallery}><PiImagesBold /></IconBtn></div>}
    <div className="modes" role="tablist">{[['video', 'فيديو'], ['photo', 'صورة'], ['story', 'قصة']].map(([k, l]) => <button key={k} role="tab" aria-selected={mode === k} className={cx(mode === k && 'on')} onClick={() => setMode(k)}>{l}</button>)}</div></div>;
}

// ---- who gets it. One list to tick, as in Snapchat: whoever is ticked gets it, and what is not ticked does not go out
const open_ = (me, aud) => (aud && (aud === 'public' || aud === 'followers') && !me.open ? 'friends' : aud); // only an open account can publish to everyone
const AUD = [['friends', 'أصدقائي', 'كل أصدقائك', PiUsersThreeBold, 'لأصدقائي'], ['best', 'أعز الأصدقاء', 'اللي اخترتهم بس', PiStarBold, 'لأعز الأصدقاء'], ['followers', 'المتابعون', 'أصدقاؤك واللي يتابعونك', PiBroadcastBold, 'للمتابعين'], ['public', 'الجميع', 'تظهر في اكسبلور والترند', PiGlobeBold, 'للجميع']];
const AFTER = { replay: ['مشاهدة وإعادة', 'يشوفها، ويقدر يعيدها مرة وحدة'], once: ['مرة وحدة فقط', 'تختفي بعد ما يشوفها'], keep: ['يقدر يحفظها', 'تبقى في المحادثة إذا حفظها'] }, SHOWN = { 0: ['بدون حد', 'تبقى لين يلمس الشاشة'], 3: ['3 ثواني'], 5: ['5 ثواني'], 10: ['10 ثواني'] };
function Send({ r, to, place, onBack, done, tabbed }) {
  const me = useMe(), config = useConfig(), { friends, groups } = usePeople(), preset = to?.key ? [to.key] : [], [people, setP] = useState(preset), [aud, setA] = useState(to === 'public' || place ? 'public' : to === 'story' ? me.prefs.privacy.story : ''), [cap, setCap] = useState(''), [keep, setKeep] = useState(to === 'public'), [pl, setPl] = useState(place || null), [mode, setMode] = useState(me.prefs.camera.mode), [secs, setSecs] = useState(me.prefs.camera.secs), mine = r.sound ? r.sound.mine : r.kind === 'video' && !r.hush && !!native?.vid, [voice, setVoice] = useState(r.sound?.open || r.sound?.kept ? !!r.sound.open : me.prefs.story.sound), story = config.flags.stories, snaps = config.flags.snaps;
  const audience = open_(me, aud), go_ = () => { if (!people.length && !audience) return; queue({ r, ...split(people), audience, caption: cap.trim(), keep: keep && audience === 'public', voice: mine ? voice : undefined, place: pl?.id, mode, secs, memory: me.prefs.camera.keep }); const s = nav.get(); done(); if (tabbed) tab(people.length ? 'chats' : 'blinks'); else if (to?.key) back(); else if (s.stack.length > 1) back(); else tab(people.length ? 'chats' : 'blinks'); };
  const want = async (v) => { // ticked again, it goes out to nobody
    if (audience === v) { setA(''); return; } if ((v === 'public' || v === 'followers') && !me.open) { if (!(await ask('تفتح ملفك للجميع؟', 'عشان يشوفها غير أصدقائك لازم يكون ملفك ظاهر. تقدر تقفله متى ما تبغى.', { ok: 'افتحه' })) || !(await saveMe({ open: true }, 'صار ملفك عام'))) return; } setA(v);
  };
  const who = (k) => (k[0] === 'g' ? groups.find((g) => 'g' + g.id === k)?.name : friends.find((u) => 'u' + u.id === k)?.name) || (k === to?.key ? to.name : ''), names = [audience && `بلينكستي ${AUD.find(([v]) => v === audience)[4]}`, ...people.map(who)].filter(Boolean), choice = (title, T, now, set, no) => () => pick(Object.entries(T).map(([v, [l, sub]]) => ({ label: l + (no?.(v) ? ' 👑' : ''), sub, on: String(now) === v, do: () => (no?.(v) ? oops({ code: 'plus', message: 'حفظ اللقطة في المحادثة ضمن BLINKCHAT PLUS' }) : set(typeof now === 'number' ? +v : v)) })), title);
  return <div className="screen sendto"><header className="bar"><IconBtn label="رجوع" onClick={onBack}><Back /></IconBtn><div className="bar-t"><h1>إرسال إلى</h1></div><div className="bar-e" /></header><div className="body">
    {story && <section className="group"><h2>بلينكستي<small>مين يشوفها؟</small></h2><div className="ppl">{AUD.filter(([v]) => !minor(me) || !['public', 'followers'].includes(v)).map(([v, label, sub, I]) => <PickRow key={v} on={audience === v} onClick={() => want(v)} av={<span className="audi"><I /></span>} name={label} sub={sub} />)}</div>
      {audience && <div className="card list"><div className="row in-row"><input value={cap} maxLength={200} placeholder={audience === 'public' ? 'أضف تعليق، وتقدر تكتب #وسم' : 'أضف تعليق على البلينكس...'} onChange={(e) => setCap(e.target.value)} /></div><Row icon={<PiMapPinBold />} title={pl ? pl.name : 'إضافة مكان'} sub={pl ? 'اضغط لتغييره' : 'تظهر البلينكس في صفحة المكان'} onClick={async () => { const x = await sheet((close) => <PlacePick close={close} clear={!!pl} />, { tall: true }); if (x !== undefined) setPl(x); }} />{audience === 'public' && <Row icon={<PiPushPinBold />} title="تثبيت في ملفي العام" sub="تبقى دائمًا بدل 24 ساعة" on={keep} onChange={setKeep} />}{audience === 'public' && mine && <Row icon={<PiMusicNotesBold />} title={voice ? 'صوتك عام' : 'صوتك خاص'} sub={voice ? 'أي أحد يقدر يستخدمه، ويوصلك تنبيه' : 'بس أنت تقدر تستخدمه'} on={voice} onChange={setVoice} />}</div>}</section>}
    {snaps && <section className="group"><h2>لقطة خاصة<small>لمين ترسلها؟</small></h2><PeoplePick value={people} onChange={setP} /></section>}</div>
    {names.length > 0 && <div className="foot sendfoot">{people.length > 0 && <div className="snapopts"><button className="chip" onClick={choice('كم مرة يشوفها؟', AFTER, mode, setMode, (v) => v === 'keep' && !me.plus)}><PiEyeBold />{AFTER[mode][0]}<PiCaretDownBold /></button>{r.kind === 'image' && <button className="chip" onClick={choice('كم تبقى على الشاشة؟', SHOWN, secs, setSecs)}><PiTimerBold />{SHOWN[secs][0]}<PiCaretDownBold /></button>}</div>}<button className="sendbar" onClick={go_}><span>{names.join('، ')}</span><i><Arrow />{people.length ? 'إرسال' : 'نشر'}</i></button></div>}</div>;
}
// the upload goes on behind the scenes; a small bar shows how far it got, and a failed one can be tried again
export async function queue(j) {
  const show = (p) => app.set({ sending: { p } }); show(0.02);
  try {
    if (!j.media) { const { r } = j; j.media = (await send(r.blob, r.kind, { w: r.w, h: r.h, secs: r.secs, thumb: r.thumb || (r.canvas && (await small(r.canvas))), onProgress: (p) => show(0.03 + p * 0.82) })).id; } if (j.r.overlay && !j.overlay) j.overlay = (await send(j.r.overlay, 'image')).id; show(0.92);
    const base = { media: j.media, overlay: j.overlay, fx: j.r.kind === 'video' ? j.r.fx || '' : '', sound: j.r.sound }; if ((j.users.length || j.chats.length) && !j.sent) { await api('/api/snaps', { ...base, users: j.users, chats: j.chats, mode: j.mode, secs: j.r.kind === 'image' ? j.secs : 0 }); j.sent = true; } if (j.audience && !j.told) { const { story } = await api('/api/stories', { ...base, audience: j.audience, caption: j.caption, keep: j.keep, voice: j.voice, place: j.place }); j.told = true; if (j.audience === 'public' && j.r.kind === 'video' && !j.r.sound && !j.r.hush) ownVoice(j.r.blob, story.id, j.voice).catch(() => {}); } if (j.memory) await api('/api/memories', { ...base, caption: j.caption }).catch(() => {});
    app.set({ sending: null }); toast(j.sent && j.told ? 'انرسلت اللقطة وانتشرت البلينكس' : j.sent ? 'انرسلت اللقطة' : 'انتشرت البلينكس'); forgetAll(); loadChats(); bus.emit('story', {});
  } catch (e) { app.set({ sending: { bad: e.message, again: () => queue(j) } }); }
}
