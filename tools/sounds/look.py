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
A = 'https://archive.org/advancedsearch.php?'
def arch(name, q, rows=40):
    print('## archive', name)
    for x in js(A + urllib.parse.urlencode({'q': q, 'fl[]': ['identifier', 'title', 'creator', 'licenseurl', 'downloads'], 'rows': rows, 'output': 'json', 'sort[]': 'downloads desc'}, doseq=True)).get('response', {}).get('docs', []): print('|'.join(str(x.get(k, '')) for k in ('identifier', 'title', 'creator', 'licenseurl', 'downloads'))[:240])
for n, q in (('holizna2', 'holizna AND mediatype:audio'), ('rosevere', 'creator:("Lee Rosevere") AND mediatype:audio'), ('broke', 'creator:("Broke For Free") AND mediatype:audio'), ('skiff', 'creator:("Eric Skiff") AND mediatype:audio'), ('zabriskie', 'creator:("Chris Zabriskie") AND mediatype:audio'), ('golman', 'creator:("Yakov Golman") AND mediatype:audio'), ('bartmann', 'creator:("John Bartmann") AND mediatype:audio'), ('mekanik', 'creator:("Beat Mekanik") AND mediatype:audio'), ('visager', 'creator:(Visager) AND mediatype:audio'), ('rolemusic', 'creator:(Rolemusic) AND mediatype:audio'), ('boxcat', 'creator:("BoxCat Games") AND mediatype:audio'), ('punch', '"Punch Deck" AND mediatype:audio'), ('buckley', 'creator:("Scott Buckley") AND mediatype:audio'), ('nakarada', 'creator:("Alexander Nakarada") AND mediatype:audio'), ('ende', 'creator:("Sascha Ende") AND mediatype:audio'), ('woodward', 'creator:("Josh Woodward") AND mediatype:audio'), ('monplaisir', 'creator:(Monplaisir) AND mediatype:audio'), ('furious', '"Soft and Furious" AND mediatype:audio'), ('combs', 'creator:("Steve Combs") AND mediatype:audio'), ('shaw', 'creator:("Jason Shaw") AND mediatype:audio'), ('tours', 'creator:(Tours) AND title:(enthusiast) AND mediatype:audio')): arch(n, q, 25)
SFX = 'applause;crowd cheering;crickets;drum roll;rimshot;sad trombone;fanfare;tada;wilhelm scream;scream;evil laugh;laughter;baby laugh;boing;slide whistle;air horn;record scratch;dun dun dun;heartbeat;cash register;camera shutter;glass breaking;police siren;thunder;rain;sea waves;wind;fire crackling;cat meow;dog bark;rooster;camel;horse neigh;ululation;zaghrouta;whistle;party horn;pop sound;ding;bell;buzzer wrong answer;correct answer;typing keyboard;phone ringing;car horn;car engine start;airplane;footsteps;door knock;door creak;explosion;gunshot;punch;whoosh;coin;level up;game over;snoring;sneeze;burp;kiss;clock ticking;alarm clock;birds;frog;water drop;coffee pouring;fireworks;gong;church organ;harp glissando;vinyl crackle'.split(';')
for w in SFX: commons('sfx ' + w, S(f'{w} filetype:audio filesize:>8'), 12); time.sleep(1.2)
for w in ('adhan', 'azan', 'takbeer eid', 'dhikr', 'dua islam', 'دعاء', 'oud', 'nasheed', 'saudi', 'arabic song', 'darbuka', 'daf drum', 'qanun', 'ney flute'): commons('more ' + w, S(w + ' filetype:audio'), 25); time.sleep(2)
for u in ('https://bigsoundbank.com/licenses.html', 'https://bigsoundbank.com/', 'https://incompetech.com/music/royalty-free/licenses/', 'https://freemusicarchive.org/music/holiznacc0/', 'https://freemusicarchive.org/robots.txt', 'https://bigsoundbank.com/robots.txt'):
    b = get(u, 1).decode('utf8', 'replace'); print('## page', u, len(b)); print(clean(re.sub(r'(?s)<(script|style).*?</\1>', ' ', b))[:1800] if 'robots' not in u else b[:900])
