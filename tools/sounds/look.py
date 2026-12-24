# What free sounds are there? Asks the open libraries and prints title, length, licence, author and address of each. Nothing is downloaded here.
import json, re, time, urllib.parse, urllib.request
UA = {'User-Agent': 'BLINKCHAT-sound-library/1.0 (https://github.com/raghadaljohani140-ctrl/blinkchat; public repository)'}
def get(u, tries=3):
    for k in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(u, headers=UA), timeout=60) as r: return r.read()
        except Exception as e:
            err = e; time.sleep(2 + 3 * k)
    print('FAILED', u[:200], err); return b''
def js(u): b = get(u); return json.loads(b) if b else {}
clean = lambda s: re.sub(r'\s+', ' ', re.sub(r'<[^>]+>', ' ', s or '')).strip()
C = 'https://commons.wikimedia.org/w/api.php?'
def show(d):
    n = 0
    for p in sorted(d.get('query', {}).get('pages', {}).values(), key=lambda p: (p.get('index', 0), p['title'])):
        i = (p.get('imageinfo') or [{}])[0]; m = i.get('extmetadata', {}); v = lambda k: clean(m.get(k, {}).get('value', '')); n += 1
        print('|'.join([p['title'][5:], str(round(i.get('duration', 0) or 0, 1)), v('LicenseShortName'), v('Artist')[:60], i.get('user', ''), i.get('url', ''), v('ImageDescription')[:110]]))
    return n
def commons(name, q, n=60):
    print('## commons', name); got = 0; cont = {}; q = {'action': 'query', 'format': 'json', 'prop': 'imageinfo', 'iiprop': 'url|size|mime|user|extmetadata', **q}
    while got < n:
        d = js(C + urllib.parse.urlencode({**q, **cont}))
        if d.get('error') or d.get('warnings'): print('SAID', json.dumps(d.get('error') or d.get('warnings'))[:300])
        k = show(d); got += k; cont = d.get('continue') or {}
        if not cont or not k: break
S = lambda s: {'generator': 'search', 'gsrnamespace': 6, 'gsrlimit': 50, 'gsrsearch': s}
commons('atcovi', {'generator': 'allimages', 'gaisort': 'timestamp', 'gaiuser': 'Atcovi', 'gailimit': 50}, 400)
for n, s in (('quran', 'intitle:recitation quran filetype:audio'), ('surah', 'surah filetype:audio'), ('adhan', 'adhan filetype:audio'), ('azan', 'azan filetype:audio'), ('takbir', 'takbir filetype:audio'), ('dhikr', 'dhikr filetype:audio'), ('dua', 'dua islam filetype:audio'), ('dua_ar', 'دعاء filetype:audio'), ('oud', 'oud filetype:audio'), ('maqam', 'maqam filetype:audio'), ('nasheed', 'nasheed filetype:audio'), ('saudi', 'saudi filetype:audio'), ('arabic', 'arabic song filetype:audio')): commons(n, S(s), 50)
