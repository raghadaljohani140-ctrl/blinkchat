# What free sounds are there? Fourth look: the songs inside the chosen albums, effects by category, and a few names that the search was too busy for.
import functools, json, re, time, urllib.parse, urllib.request
UA = {'User-Agent': 'BLINKCHAT-sound-library/1.0 (https://github.com/raghadaljohani140-ctrl/blinkchat; public repository)'}
def get(u, tries=4, wait=2):
    err = None
    for k in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(u, headers=UA), timeout=60) as r: return r.read()
        except Exception as e: err = e; time.sleep(wait + 3 * k)
    print('FAILED', u[:160], err); return b''
def js(u, **k): b = get(u, **k); return json.loads(b) if b else {}
clean = lambda s: re.sub(r'\s+', ' ', re.sub(r'<[^>]+>', ' ', s or '')).strip()
print = functools.partial(print, flush=True)
C = 'https://commons.wikimedia.org/w/api.php?'; seen = set()
FREE = re.compile(r'^(CC0|CC BY \d|Public domain|PDM|No restrictions|Attribution$)', re.I)
def show(d, most=61):
    n = 0
    for p in sorted(d.get('query', {}).get('pages', {}).values(), key=lambda p: (p.get('index', 0), p['title'])):
        n += 1; i = (p.get('imageinfo') or [{}])[0]; m = i.get('extmetadata', {}); v = lambda k: clean(m.get(k, {}).get('value', '')); t = p['title'][5:]; s = round(i.get('duration', 0) or 0, 1)
        if t in seen or not FREE.match(v('LicenseShortName')) or not 0.4 <= s <= most or t.startswith('LL-Q') or 'audio' not in (i.get('mime') or '') + ('audio' if t.lower().endswith(('.ogg', '.oga')) else ''): continue
        seen.add(t); print('|'.join([t, str(s), v('LicenseShortName'), v('Artist')[:50], i.get('url', '').split('?')[0], v('ImageDescription')[:120]]))
    return n
II = {'action': 'query', 'format': 'json', 'prop': 'imageinfo', 'iiprop': 'url|size|mime|user|extmetadata'}
def cat(name, depth, most=61):
    todo = [(name, 0)]; been = set()
    while todo and len(been) < 260:
        c, d = todo.pop(0)
        if c in been: continue
        been.add(c); print('## cat', c, d); cont = {}
        while True:
            r = js(C + urllib.parse.urlencode({**II, 'generator': 'categorymembers', 'gcmtype': 'file', 'gcmtitle': 'Category:' + c, 'gcmlimit': 50, **cont})); show(r, most); cont = r.get('continue') or {}
            if not cont: break
        if d < depth:
            r = js(C + urllib.parse.urlencode({'action': 'query', 'format': 'json', 'list': 'categorymembers', 'cmtype': 'subcat', 'cmtitle': 'Category:' + c, 'cmlimit': 200})); subs = [x['title'][9:] for x in r.get('query', {}).get('categorymembers', [])]; print('   sub', '; '.join(subs)[:900]); todo += [(s, d + 1) for s in subs if not re.search(r'pronunciation|spoken|Lingua Libre|by language|heart sounds|bird|Birds|video|Video|Speech|speech|birdsong', s)]
        time.sleep(0.2)
def find(w, n=20, most=400):
    print('## find', w)
    for k in range(5):
        d = js(C + urllib.parse.urlencode({**II, 'generator': 'search', 'gsrnamespace': 6, 'gsrlimit': n, 'gsrsearch': w + ' filetype:audio'}))
        if d.get('error'): time.sleep(4 + 4 * k); continue
        show(d, most); return
    print('still too busy')
def item(i):
    d = js('https://archive.org/metadata/' + i); m = d.get('metadata', {}); print('## item', i, '|', m.get('title'), '|', m.get('creator'), '|', m.get('licenseurl'), '|', d.get('server'), d.get('dir')); fs = d.get('files', [])
    for f in fs:
        if re.search(r'\.(mp3|flac|wav|ogg)$', f['name'], re.I) and (f.get('source') == 'original' or f['name'].lower().endswith('.mp3')): print('  ', f['name'], '|', f.get('length'), '|', f.get('title') or '', '|', f.get('size'), '|', f.get('format'), '|', f.get('source'))

item('Enthusiast-12325')
for w in ('Saudi Arabia national anthem', 'سيد درويش', 'Sayed Darwish', 'Umm Kulthum', 'zaghrouta', 'ululation', 'Arabic song', 'oud', 'darbuka', 'daf', 'Eid takbir', 'laughter', 'evil laugh', 'applause', 'cheering crowd', 'drum roll', 'rimshot', 'air horn', 'record scratch', 'boing', 'cash register', 'heartbeat', 'thunder', 'rain', 'ocean waves', 'wind', 'horse neigh', 'camel', 'dog barking', 'fireworks', 'alarm clock', 'telephone ringing', 'glass breaking', 'baby laughing', 'engine start', 'coin', 'gong', 'fanfare', 'slide whistle', 'harp', 'sheep', 'cow moo', 'owl', 'lion roar', 'elephant', 'crickets', 'frogs', 'fire crackling', 'door knock', 'bicycle bell', 'doorbell', 'school bell', 'clock ticking', 'train horn', 'airplane takeoff', 'water drop', 'toilet flush', 'snoring', 'sneeze', 'cough', 'burp', 'scream', 'sigh', 'gasp', 'crying baby', 'bubbles', 'whip', 'sword', 'gun', 'arcade', 'game sound', 'error sound', 'notification sound', 'magic wand', 'bell chime', 'trumpet', 'violin', 'piano', 'guitar', 'clapping'): find(w, 25, 90); time.sleep(1.0)
for c, d in (('Sound effects', 1), ('Laughter', 0), ('Applause', 0), ('Audio files of thunder', 0), ('Audio files of rain', 0), ('Audio files of music from Saudi Arabia', 0), ('National anthem of Saudi Arabia', 0), ('Audio files of the oud', 0), ('Sayed Darwish', 1), ('Umm Kulthum', 0)): cat(c, d, 240)
