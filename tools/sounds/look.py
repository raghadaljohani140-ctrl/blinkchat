# What free sounds are there? Asks the open libraries and prints title, length, licence, author and address of each. Nothing is downloaded here.
import json, re, time, urllib.parse, urllib.request
UA = {'User-Agent': 'BLINKCHAT-sound-library/1.0 (https://github.com/raghadaljohani140-ctrl/blinkchat)'}
def get(u, tries=3):
    for k in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(u, headers=UA), timeout=60) as r: return r.read()
        except Exception as e:
            err = e; time.sleep(2 + 3 * k)
    print('FAILED', u, err); return b''
def js(u): b = get(u); return json.loads(b) if b else {}
clean = lambda s: re.sub(r'\s+', ' ', re.sub(r'<[^>]+>', ' ', s or '')).strip()
C = 'https://commons.wikimedia.org/w/api.php?'
def commons(name, search, n=60):
    print('## commons', name); q = {'action': 'query', 'format': 'json', 'generator': 'search', 'gsrnamespace': 6, 'gsrlimit': 50, 'gsrsearch': 'filetype:audio ' + search, 'prop': 'imageinfo', 'iiprop': 'url|size|mime|extmetadata|user', 'iiextmetadatafilter': 'LicenseShortName|Artist|ImageDescription|Credit'}; got = 0; cont = {}
    while got < n:
        d = js(C + urllib.parse.urlencode({**q, **cont}))
        for p in sorted(d.get('query', {}).get('pages', {}).values(), key=lambda p: p.get('index', 0)):
            i = (p.get('imageinfo') or [{}])[0]; m = i.get('extmetadata', {}); v = lambda k: clean(m.get(k, {}).get('value', '')); print('|'.join([p['title'][5:], str(round(i.get('duration', 0), 1)), v('LicenseShortName'), v('Artist')[:60], i.get('user', ''), i.get('url', ''), v('ImageDescription')[:110]])); got += 1
        cont = d.get('continue') or {}
        if not cont: break
commons('quran', 'Atcovi "Recitation of the Holy Qur\'an"', 150)
for n, s in (('quran2', 'quran recitation surah'), ('adhan', 'adhan OR azan OR "call to prayer"'), ('dua', 'dua OR dhikr OR takbir OR "islamic prayer" OR دعاء OR تكبير'), ('oud', 'oud arabic music OR maqam OR taqsim'), ('arab', 'saudi OR khaliji OR arabian music'), ('nasheed', 'nasheed OR anasheed OR inshad')): commons(n, s, 60)
print('## incompetech'); d = js('https://incompetech.com/music/royalty-free/pieces.json')
for p in d if isinstance(d, list) else []: print('|'.join(str(p.get(k, '')) for k in ('title', 'filename', 'length', 'bpm', 'genre', 'feel', 'instruments', 'uploaded'))[:260])
A = 'https://archive.org/advancedsearch.php?'
for n, q in (('holizna', 'creator:(HoliznaCC0) AND mediatype:audio'), ('loyalty', 'creator:("Loyalty Freak Music") AND mediatype:audio'), ('komiku', 'creator:(Komiku) AND mediatype:audio'), ('arab', 'mediatype:audio AND licenseurl:(*zero* OR *by/*) AND (subject:(arabic music) OR subject:(oud) OR subject:(nasheed) OR subject:(أناشيد))'), ('dua', 'mediatype:audio AND licenseurl:(*zero* OR *by/* OR *publicdomain*) AND (title:(dua) OR title:(دعاء) OR title:(أذكار) OR subject:(أدعية))'), ('quran', 'mediatype:audio AND licenseurl:(*zero* OR *publicdomain*) AND (subject:(quran) OR subject:(قرآن))')):
    print('## archive', n)
    for x in js(A + urllib.parse.urlencode({'q': q, 'fl[]': ['identifier', 'title', 'creator', 'licenseurl', 'downloads'], 'rows': 60, 'output': 'json', 'sort[]': 'downloads desc'}, doseq=True)).get('response', {}).get('docs', []): print('|'.join(str(x.get(k, '')) for k in ('identifier', 'title', 'creator', 'licenseurl', 'downloads'))[:260])
