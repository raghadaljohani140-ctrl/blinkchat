# What free sounds are there? Fourth look: the songs inside the chosen albums, effects by category, and a few names that the search was too busy for.
import json, re, time, urllib.parse, urllib.request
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
    for k in range(7):
        d = js(C + urllib.parse.urlencode({**II, 'generator': 'search', 'gsrnamespace': 6, 'gsrlimit': n, 'gsrsearch': w + ' filetype:audio'}))
        if d.get('error'): time.sleep(6 + 5 * k); continue
        show(d, most); return
    print('still too busy')
def item(i):
    d = js('https://archive.org/metadata/' + i); m = d.get('metadata', {}); print('## item', i, '|', m.get('title'), '|', m.get('creator'), '|', m.get('licenseurl'), '|', d.get('server'), d.get('dir')); fs = d.get('files', [])
    for f in fs:
        if re.search(r'\.(mp3|flac|wav|ogg)$', f['name'], re.I) and (f.get('source') == 'original' or f['name'].lower().endswith('.mp3')): print('  ', f['name'], '|', f.get('length'), '|', f.get('title') or '', '|', f.get('size'), '|', f.get('format'), '|', f.get('source'))
print('## robots incompetech'); print(get('https://incompetech.com/robots.txt', 1).decode('utf8', 'replace')[:900]); print('## robots archive'); print(get('https://archive.org/robots.txt', 1).decode('utf8', 'replace')[:600])
for i in ('punch-deck-icant-stop', 'punchdeckdestabilized', 'punch-deck-walking-in-like-you-own-the-place', 'BrokeForFreeLayers', 'Directionless_EP-8295', 'DirectionlessEP', 'Slam_Funk-7603', 'LoyaltyFreakMusic-INSTRUMENTALRBBEATSTOSINGORRAPON', 'loyalty-freak-music-lofi-ambient-songs', 'LoyaltyFreakMusicPOSITIVEATTITUDE20170920175908839', 'LoyaltyFreakMusicMELODIESWITHABEAT2018030251947223', 'LoyaltyFreakMusicTOCHILLANDSTAYAWAKE20170923132621469', 'LoyaltyFreakMusic-ROLLERDISCODANCEDANCE', 'ROBOTDANCE', 'loyalty-freak-music-chill-for-real', 'LoyaltyFreakMusicHYPERMETAL2017122060804395', 'loyalty-freak-music-you-heard-it-somewhere', 'loyalty-freak-music-best-of-4-4-kodek', 'Komiku-Poupis_incredible_adventures', 'komiku-animal-summer-music-camp', 'komiku-cliff-road-chill', 'Komiku-HeliceAwesomeDanceAdventure', 'komiku-incredible-kart-game', 'Komiku-the_binge_watchers', 'Komikuitstimeforadventure', 'Komiku-ItsTimeForAdventureVol2', 'sb_reverie', 'sb_insearchofsolitude', 'Scott_Buckley-permafrost', 'passage-of-time', 'Scott_Buckley-juggernaut', 'last-and-first-light', 'scott-buckley', 'Scott_Buckley-moonlight', 'sb_legionnaire2022', 'sb_therewasatime', 'Scott_Buckley-glow', 'sb_racethesun', 'age-of-wonder', 'path-through-the-mountains', 'The_Simple_Life_Part_2_1667-16369', 'JoshWoodwardSelection', 'Crawford_Street-17897', 'JoshWoodward-TheShadeFromOurTrees', 'JoshWoodward-Ashes', 'JoshWoodward-HereToday', 'JoshWoodward-Breadcrumbs', 'josh-woodward-sandcastles', 'Monplaisir-RelaxingUkulele', 'Monplaisir-FreeToUse', 'SoftAndFurious-YouKnowWhereToFindMe', 'Resistor_Anthems-9016', 'rolemusic_singles', 'TheBlackDot', 'Audionautix_Tech_Urban_Dance-9869', 'Audionautix_Acoustic-9870', 'Enthusiast-12325', 'ChrisZabriskieDirectToVideo', 'cz-ogreatqueenelectric', 'dreamscape_202312', 'exhale_202308', 'the-day-we-met', 'holizna-cc-0-cosmic-waves'): item(i)
for w in ('Saudi Arabia national anthem', 'النشيد الوطني السعودي', 'Sayed Darwish', 'سيد درويش', 'Umm Kulthum', 'Mohammed Abdel Wahab', 'zaghrouta', 'ululation', 'adhan', 'azan', 'أذان', 'eid takbir', 'arabic song', 'nasheed', 'oud', 'darbuka', 'camel sound', 'evil laugh', 'laughter', 'applause', 'drum roll', 'rimshot', 'sad trombone', 'air horn', 'record scratch', 'boing', 'whoosh', 'cash register', 'heartbeat', 'thunder', 'rain', 'sea waves', 'wind howling', 'horse', 'dog barking', 'fireworks', 'alarm clock', 'phone ringing', 'glass breaking', 'baby laughing', 'crowd cheering', 'car drift', 'engine start', 'coin', 'gong', 'dramatic sting', 'fail', 'slide whistle', 'harp glissando', 'fanfare'): find(w); time.sleep(1.5)
for c, d in (('Sound effects', 3), ('Laughter', 1), ('Applause', 1), ('Audio files of music by genre', 0), ('Audio files of thunder', 1), ('Audio files of rain', 1), ('Sounds of nature', 2), ('Audio files of animals', 2), ('Sounds of vehicles', 2), ('Audio files of bells', 1), ('Audio files of percussion instruments', 1), ('Audio files of the oud', 1), ('Arabic music', 1), ('Audio files of Arabic music', 2), ('Music of Saudi Arabia', 2), ('Audio files of national anthems of Saudi Arabia', 0), ('National anthem of Saudi Arabia', 0), ('Sayed Darwish', 1), ('Umm Kulthum', 1)): cat(c, d)
