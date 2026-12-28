// What a character says while it does something on this phone (buddy.jsx), as people here speak. Each of these is spoken once by a voice, kept on our server and played for everybody (server/lib/pack.js), so a name or a number
// stands in the text only and the voice says the same without it. What they say when one just talks to them lies on the server: server/lib/bank.js. {to a man|to a woman}, <Saif says|Qamar says>.
const any = (l) => l[Math.floor(Math.random() * l.length)];
/** a sentence as this one says it to that one. her: Qamar speaks; she: a woman listens */
export const form = (s, her = false, she = false) => s.replace(/<([^<>|]*)\|([^<>|]*)>/g, (_, a, b) => (her ? b : a)).replace(/\{([^{}|]*)\|([^{}|]*)\}/g, (_, a, b) => (she ? b : a));
export const YES = ['أبشر{|ي}، ', 'من عيوني، ', 'تفضّل{|ي}، '];
export const PAGES = { map: 'هذي الخريطة', chats: 'هذي محادثاتك', blinks: 'هذي البلينكسات', ten: 'هذي قائمة توب عشرة', blink: 'هذا بلينك', camera: 'الكاميرا جاهزة', lamma: 'هذي لمّة', me: 'هذا ملفك', settings: 'هذي الإعدادات', notes: 'هذي إشعاراتك', friends: 'هذول أصحابك', contacts: 'هذي جهات الاتصال', looks: 'هنا نغيّر الشكل', wear: 'هنا الملابس', memories: 'هذي ذكرياتك', places: 'هذي الأماكن', plus: 'هذي مزايا الاشتراك', liked: 'هذا اللي عجبك', support: 'هذا فريق بلينك', back: 'رجعنا', chat: 'هذي المحادثة', search: 'هذي النتائج' };
export const TRICKS = { dance: 'يلا نرقص!', jump: 'هوب!', spin: 'شوف{|ي} من كل الجهات!', wave: 'هلا وغلا!', bow: 'تحت أمرك!', walk: 'خلنا نتمشى شوي.' };
export const HELLO = ['هلا والله!', 'يا هلا فيك!', 'هلا وغلا!', 'هلا، حيّاك الله!'];
/** when the server cannot be asked just now */
export const SMALL = { salam: 'وعليكم السلام ورحمة الله.', hello: 'هلا والله!', how: 'بخير الله يسلمك. وأنت{|ي} كيفك؟', who: 'أنا <سيف|قمر>! أفتح لك أي صفحة، وأسولف معك بعد.', thanks: 'العفو، تامر{|ين} أمر.', love: 'الله يسعدك!', yes: 'تفضّل{|ي}، أسمعك.', no: 'طيب، على راحتك.', can: 'أفتح لك أي صفحة، وأتصل على أصحابك، وأكتب لهم، وأقول مين أرسل ومين متصل. وعندي نكت وألغاز بعد.', laugh: 'سألوا السمكة: وش أخبارك؟ قالت: عايمة على الله.' };
export const SAID = { best: 'تم، الحين يشوفك أعز أصدقائك على الخريطة.', friends: 'تم، الحين يشوفونك أصحابك على الخريطة.', ghost: 'تم، محد يشوف موقعك الحين.', whom: 'لمين أظهر موقعك؟', hidden: 'طيب، موقعك مخفي.', dark: 'تم، صار غامق.', light: 'تم، صار فاتح.', nocall: 'طيب، ما راح أتصل.', call: 'أتصل؟', noname: 'ما لقيت هالاسم بين أصحابك.', wrote: 'كتبتها لك. إذا تمام اضغط{|ي} إرسال.', read: 'ما عندك شي جديد، كله مقروء.', news: 'عندك جديد، شوف{|ي}.', alone: 'محد متصل الحين من أصحابك.', online: 'هذول المتصلين الحين.', bye: 'مع السلامة!', what: 'ما فهمت عليك. قول{|ي} لي مثلًا: افتح الخريطة.', mic: 'اسمح{|ي} لي بالميكروفون من إعدادات الجوال، أو اكتب{|ي} لي هنا.', deaf: 'ما سمعتك زين. اكتب{|ي} لي هنا.', broke: 'صار خلل بسيط. نجرّب مرة ثانية؟', me: 'أنا هنا، وش نسوي؟', full: 'سولفنا كثير اليوم! نكمّل بكرة، وللحين أفتح لك أي صفحة.', city: 'في أي مدينة؟', nocity: 'ما عرفت هالمدينة. قول{|ي} لي أقرب مدينة كبيرة.' };
/** said while an answer takes its time */
export const MORE_WAIT = /* ar */ 'لسى أدوّر لك، ثواني.', WAIT = /* ar */ 'لحظة، خلني أفكر.|خلني أشوف.|ثواني بس.|سؤال حلو، لحظة.|أفكر لك فيها.'.split('|');
const H = /* ar */ 'ثنعش|وحدة|ثنتين|ثلاث|أربع|خمس|ست|سبع|ثمان|تسع|عشر|إحدعش'.split('|'), M = /* ar */ '| وخمس| وعشر| وربع| وثلث| ونص إلا خمس| ونص| ونص وخمس| إلا ثلث| إلا ربع| إلا عشر| إلا خمس'.split('|');
/** what time it is, to five minutes, as one says it */
export const clock = (h, m) => { const q = Math.round(m / 5) % 12, late = m >= 38 ? 1 : 0; return (/* ar */ 'الساعة ') + H[(h + late) % 12] + M[q] + '.'; };
export const WEEK = /* ar */ 'اليوم الأحد.|اليوم الاثنين.|اليوم الثلاثاء.|اليوم الأربعاء.|اليوم الخميس.|اليوم الجمعة، جمعة مباركة.|اليوم السبت.'.split('|');
const turns = {}; /** the word that goes before «here is the map»: always the same one before the same page, so that not everything has to be spoken three times */
export const yes = (k) => YES[Object.keys(PAGES).indexOf(k) % YES.length] || YES[0];
export const one = { hello: () => { const l = HELLO.filter((x) => x !== turns.h); turns.h = any(l); return turns.h; } };
/** every sentence in here that a voice has to speak: the ones needed most, then the hours of the day */
export const everyLine = () => { const l = [...HELLO, ...WAIT, MORE_WAIT, ...Object.values(SAID), ...Object.values(TRICKS), ...Object.keys(PAGES).map((k) => yes(k) + PAGES[k] + '.'), ...WEEK], hours = []; for (let h = 0; h < 12; h++) for (let m = 0; m < 60; m += 5) hours.push(clock(h, m)); return { lines: [...new Set(l)], hours }; };
