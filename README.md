<div dir="rtl">

# BLINKCHAT · بلينك شات

تطبيق تواصل عربي: سنابات تختفي، بلينكسات (قصص)، محادثات ومجموعات، مكالمات صوت وفيديو، خريطة أصدقاء، دليل أماكن مع حسابات تجار وإعلانات، عروض تظهر دبابيس على الخريطة في أيامها وساعاتها، اشتراك PLUS، ولوحة إدارة كاملة. وكل حساب جديد يلقى ترحيبًا ولقطة أولى من «فريق بلينك» (نصّه وصورته في لوحة الإدارة ← الإشعارات العامة)، واللي يكتبه الناس له يجاوب عليه الرد الآلي أول، وما لا يعرفه يوصل صفحة الدعم الفني.
يشتغل من المتصفح ويتثبت على الجوال كتطبيق (PWA).

- التطبيق: `https://blinkchat.duckdns.org`
- لوحة الإدارة: `https://blinkchat.duckdns.org/admin`

## التثبيت أو التحديث

في كونسول سيرفر Aqar، الصق هذا السطر (نفسه يثبّت أول مرة ويحدّث بعدها):

</div>

```bash
bash <(curl -fsSL https://raw.githubusercontent.com/raghadaljohani140-ctrl/blinkchat/main/get.sh)
```

<div dir="rtl">

في النهاية يعطيك رابط `/setup` ورمزًا من 6 أرقام: افتح الرابط واكتب الرمز، وتسوي حساب المالك.

المثبّت يفحص قبل ما يلمس أي شي، ويوقف إذا كنت في سيرفر ثاني أو الذاكرة ما تكفي. ما يوقف ولا يعيد تشغيل ولا يعدّل مشاريعك الثانية: كل شي في `/opt/blinkchat`، ويضيف كتلة وحدة معلّمة في آخر ملف Caddy بعد ما ينسخه، ويرجّعه كما كان إذا صار أي خطأ.

## أوامر السيرفر

| الأمر | وش يسوي |
|---|---|
| `blinkchat status` | شغال؟ يرد من برا؟ كم ياخذ من المساحة والذاكرة |
| `blinkchat update` | آخر نسخة من GitHub، ويرجع للنسخة السابقة لحاله إذا الجديدة ما اشتغلت |
| `blinkchat code` | رمز إعداد جديد (قبل إنشاء حساب المالك) |
| `blinkchat owner` | رمز دخول للمالك إذا نسي كلمة المرور أو ضاع جواله |
| `blinkchat push-test` | إشعار تجريبي لجوال المالك، ومعه رد أبل كما هو (ولغيره: `blinkchat push-test اسم_المستخدم`) |
| `blinkchat reviewer` | حساب جاهز لمراجع أبل بكلمة مرور جديدة كل مرة، تكتبه في App Store Connect ← TestFlight ← Test Information |
| `blinkchat backup` | نسخة كاملة في ملف واحد: الحسابات والرسائل والصور |
| `blinkchat restore FILE` | إرجاع نسخة |
| `blinkchat calls on` / `off` | مرحّل للمكالمات بين شبكات ترفض الاتصال المباشر (يفتح المنافذ 3478 و49160-49259) |
| `blinkchat web on` / `off` | إضافة أو إزالة الموقع من خادم الويب |
| `blinkchat logs` | آخر السجل |
| `blinkchat uninstall` | إزالة التطبيق (البيانات تبقى، ومع `--purge` تنحذف) |

قاعدة البيانات تنّسخ تلقائيًا كل يوم داخل التطبيق، وتقدر تنزّلها من لوحة الإدارة ← النسخ الاحتياطي. الصور والفيديو يدخلون فقط في `blinkchat backup`.

## تطبيق الآيفون (TestFlight)

مجلد `ios/`: تطبيق أصلي يفتح الموقع بملء الشاشة، ومعه إشعارات أبل والكاميرا والموقع. معرّفه `org.duckdns.blinkchat`.

- أي تعديل داخل `ios/` يبني نسخة جديدة في GitHub Actions (TestFlight) ويرفعها لحاله، وتوصل صاحب الحساب في تطبيق TestFlight. ما ينشر شيئًا في App Store.
- تعديلات الموقع نفسه ما تحتاج نسخة جديدة: يكفي `blinkchat update`.
- الإشعارات تحتاج مفتاح أبل (APNs) من لوحة الإدارة ← إعدادات التطبيق ← «إشعارات الآيفون (أبل)».
- أسرار المستودع المطلوبة للرفع: `ASC_KEY_ID` و`ASC_ISSUER_ID` و`ASC_KEY_P8` و`APPLE_TEAM_ID`.

## قبل ما تفتحه للناس

1. فعّل «تسجيل الدخول بخطوتين» لحساب المالك.
2. احذف المحتوى التجريبي من لوحة الإدارة ← النظام.
3. اكتب بيانات الحساب البنكي في الإعدادات (الاشتراكات وشحن المعلنين يتأكدون يدويًا بعد التحويل).
4. راجع نصوص الشروط والخصوصية مع مختص: الموجودة مسودة.
5. أضف مفتاح Brevo إذا تبي رسائل الإيميل (استعادة كلمة المرور).
6. أضف مفتاح Claude من لوحة الإدارة ← الدعم الفني ← الرد الآلي إذا تبيه يرد بالذكاء الاصطناعي. بدونه يرد من الأجوبة الجاهزة، وله حد صرف شهري تحدده من نفس الصفحة.

## غير موجود في هذه النسخة

دفع بالبطاقة أو مدى أو Apple Pay، التحقق برسالة SMS، مكتبة موسيقى، عدسات وجه، والنشر في App Store.

## للمطورين

Node 22 بدون أي مكتبات على السيرفر (`node:http` و`node:sqlite`). الواجهة React مبنية مسبقًا داخل `public/`.

الهوية «غمزة»: الألوان والخط والظلال كلها متغيرات في أول `web/styles/base.css`، والشعار يرسمه `tools/brand.py` ومنه تطلع كل الأيقونات بـ `tools/art/icons.mjs`. كل ما يعرفه الرد الآلي عن التطبيق في `server/lib/facts.js`: إذا تغيّر زر أو إعداد في التطبيق يتغيّر جوابه هناك. متى يظهر العرض ووش ينكتب على دبوسه في ملف واحد يستخدمه السيرفر والواجهة: `server/lib/when.js`. النسخة اللي قبل هذه الهوية في فرع `before-ghamza`، وتشتغل على نفس البيانات.

</div>

```bash
node --disable-warning=ExperimentalWarning server/index.js   # COOKIE_SECURE=0 for a local run without https
node server/index.js setup-code                              # the code for /setup
npm test                                                     # the server's tests
npm install && npm run build                                 # only after changing web/
BLINK_THROWAWAY=1 bash tests/installer.sh                    # the installer on real Docker: a throwaway machine only
```

| | |
|---|---|
| `server/` | the server: `routes/` (what the app may ask), `lib/` (the rules), `db.js`, `jobs.js`, `demo.js` |
| `web/` | the app (`src/app`), the admin panel (`src/admin`), shared pieces, styles |
| `public/` | the built site, served as it is |
| `ios/` | the iPhone app, and how it is built, signed and sent to TestFlight |
| `get.sh`, `server.sh` | the installer and the `blinkchat` command |
