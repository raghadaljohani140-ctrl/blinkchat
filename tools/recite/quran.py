# Verses and supplications out of free (CC0) recitations, cut exactly at their ends. Where a passage lies is found by laying its text over the sound
# (forced alignment); the cut goes to the silence around it; and what was cut is written down again by another ear (Whisper) and compared with the text.
import json, os, re, subprocess, sys, urllib.parse, urllib.request, difflib, pathlib
import numpy as np
SHARD, SHARDS = int(os.environ.get('SHARD', 0)), int(os.environ.get('SHARDS', 1)); OUT = pathlib.Path('out'); OUT.mkdir(exist_ok=True); TMP = pathlib.Path('tmp'); TMP.mkdir(exist_ok=True)
UA = 'BLINKCHAT-sound-library/1.0 (https://github.com/raghadaljohani140-ctrl/blinkchat; public repository)'
T = {int(k): [x['text'] for x in v] for k, v in json.load(open(sys.argv[1])).items()}; BAS = 'بسم الله الرحمن الرحيم'
F = lambda n, name, k='Murattal', v='', sep=',': f"Chapter {n}{sep} {name} ({k}){v} - Recitation of the Holy Qur'an"
NAMES = {1: ('الفاتحة', 'Al-Fatiha'), 2: ('البقرة', 'Al-Baqarah'), 3: ('آل عمران', 'Al Imran'), 7: ('الأعراف', "Al-A'raf"), 9: ('التوبة', 'At-Tawbah'), 12: ('يوسف', 'Yusuf'), 13: ('الرعد', "Ar-Ra'd"), 14: ('إبراهيم', 'Ibrahim'), 17: ('الإسراء', 'Al-Isra'), 18: ('الكهف', 'Al-Kahf'), 20: ('طه', 'Ta-Ha'), 21: ('الأنبياء', 'Al-Anbiya'), 23: ('المؤمنون', 'Al-Muʼminun'), 25: ('الفرقان', 'Al-Furqan'), 27: ('النمل', 'An-Naml'), 28: ('القصص', 'Al-Qasas'), 29: ('العنكبوت', 'Al-Ankabut'), 30: ('الروم', 'Ar-Rum'), 36: ('يس', 'Ya-Sin'), 37: ('الصافات', 'As-Saaffat'), 39: ('الزمر', 'Az-Zumar'), 48: ('الفتح', 'Al-Fath'), 50: ('ق', 'Qaf'), 53: ('النجم', 'An-Najm'), 55: ('الرحمن', 'Ar-Rahman'), 56: ('الواقعة', "Al-Waqi'a"), 59: ('الحشر', 'Al-Hashr'), 65: ('الطلاق', 'At-Talaq'), 67: ('الملك', 'Al-Mulk'), 71: ('نوح', 'Nuh'), 89: ('الفجر', 'Al-Fajr'), 91: ('الشمس', 'Ash-Shams'), 93: ('الضحى', 'Ad-Dhuha'), 94: ('الشرح', 'Ash-Sharh'), 97: ('القدر', 'Al-Qadr'), 99: ('الزلزلة', 'Al-Zalzalah'), 102: ('التكاثر', 'At-Takathur'), 103: ('العصر', 'Al-Asr'), 104: ('الهمزة', 'Al-Humazah'), 105: ('الفيل', 'Al-Fil'), 106: ('قريش', 'Quraysh'), 107: ('الماعون', "Al-Ma'un"), 108: ('الكوثر', 'Al-Kawthar'), 109: ('الكافرون', 'Al-Kafirun'), 110: ('النصر', 'An-Nasr'), 111: ('المسد', 'Al-Masad'), 112: ('الإخلاص', 'Al-Ikhlas'), 113: ('الفلق', 'Al-Falaq'), 114: ('الناس', 'Al-Nas')}
FILE = {7: F(7, "Al-A'raf", v=' v2'), 89: F(89, 'Al-Fajr', sep='.'), 105: F(105, 'Al-Fil', v=' v2'), 110: F(110, 'An-Nasr', v=' v2'), 113: F(113, 'Al-Falaq', v=' v2')}; WAV = {3, 9, 71}
# whole chapters
WHOLE = [1, 94, 97, 102, 103, 104, 105, 106, 107, 108, 109, 110, 111, 112, 113, 114]
# key, title, chapter, first verse, last verse, the words it begins with when that is not the beginning of the verse, the words it ends with when that is not its end, kind
P = [
 ('kursi', 'آية الكرسي', 2, 255, 255, '', '', 'quran'), ('sabirin', 'وبشر الصابرين', 2, 155, 157, 'وبشر الصابرين', '', 'quran'), ('qarib', 'فإني قريب', 2, 186, 186, '', '', 'quran'), ('hasana', 'ربنا آتنا في الدنيا حسنة', 2, 201, 201, 'ربنا آتنا', '', 'dua'), ('latuakhithna', 'ربنا لا تؤاخذنا', 2, 286, 286, 'ربنا لا تؤاخذنا', '', 'dua'),
 ('latuzigh', 'ربنا لا تزغ قلوبنا', 3, 8, 8, '', '', 'dua'), ('malik', 'قل اللهم مالك الملك', 3, 26, 27, '', '', 'dua'), ('aalawn', 'ولا تهنوا ولا تحزنوا', 3, 139, 139, '', '', 'quran'), ('thalamna', 'ربنا ظلمنا أنفسنا', 7, 23, 23, 'ربنا ظلمنا', '', 'dua'), ('hasbi', 'حسبي الله لا إله إلا هو', 9, 129, 129, 'حسبي الله', '', 'dua'), ('kataba', 'لن يصيبنا إلا ما كتب الله لنا', 9, 51, 51, '', '', 'quran'),
 ('bathi', 'إنما أشكو بثي وحزني إلى الله', 12, 86, 86, '', '', 'quran'), ('tatmain', 'ألا بذكر الله تطمئن القلوب', 13, 28, 28, '', '', 'quran'), ('muqim', 'رب اجعلني مقيم الصلاة', 14, 40, 41, '', '', 'dua'), ('irhamhuma', 'رب ارحمهما كما ربياني صغيرا', 17, 24, 24, '', '', 'dua'), ('mudkhal', 'رب أدخلني مدخل صدق', 17, 80, 80, 'رب أدخلني', '', 'dua'), ('kahf', 'ربنا آتنا من لدنك رحمة', 18, 10, 10, 'ربنا آتنا', '', 'dua'), ('zina', 'المال والبنون زينة الحياة الدنيا', 18, 46, 46, '', '', 'quran'),
 ('ishrah', 'رب اشرح لي صدري', 20, 25, 28, 'رب اشرح', '', 'dua'), ('ilma', 'رب زدني علما', 20, 114, 114, '', '', 'dua'), ('yunus', 'دعاء يونس', 21, 87, 88, '', '', 'dua'), ('ayyub', 'أني مسني الضر', 21, 83, 84, '', '', 'dua'), ('irham', 'رب اغفر وارحم', 23, 118, 118, '', '', 'dua'), ('qurra', 'هب لنا من أزواجنا وذرياتنا قرة أعين', 25, 74, 74, 'ربنا هب لنا', '', 'dua'), ('ibad', 'وعباد الرحمن', 25, 63, 66, '', '', 'quran'), ('awzini', 'رب أوزعني أن أشكر نعمتك', 27, 19, 19, 'رب أوزعني', '', 'dua'), ('khayr', 'رب إني لما أنزلت إلي من خير فقير', 28, 24, 24, 'رب إني', '', 'dua'), ('nafs', 'كل نفس ذائقة الموت', 29, 57, 57, '', '', 'quran'), ('mawadda', 'مودة ورحمة', 30, 21, 21, '', '', 'quran'),
 ('yasin', 'يس', 36, 1, 6, '', '', 'quran'), ('kun', 'كن فيكون', 36, 82, 83, '', '', 'quran'), ('subhan', 'سبحان ربك رب العزة', 37, 180, 182, '', '', 'dua'), ('taqnatu', 'لا تقنطوا من رحمة الله', 39, 53, 53, '', '', 'quran'), ('fath', 'إنا فتحنا لك فتحا مبينا', 48, 1, 3, '', '', 'quran'), ('warid', 'ونحن أقرب إليه من حبل الوريد', 50, 16, 16, '', '', 'quran'), ('saa', 'وأن ليس للإنسان إلا ما سعى', 53, 39, 42, '', '', 'quran'), ('rahman', 'الرحمن', 55, 1, 9, '', '', 'quran'), ('rahman2', 'ولمن خاف مقام ربه جنتان', 55, 46, 51, '', '', 'quran'), ('waqia', 'الواقعة', 56, 1, 9, '', '', 'quran'),
 ('hashr', 'هو الله الذي لا إله إلا هو', 59, 23, 24, '', '', 'quran'), ('ikhwan', 'ربنا اغفر لنا ولإخواننا', 59, 10, 10, 'ربنا اغفر لنا', '', 'dua'), ('makhraja', 'ومن يتق الله يجعل له مخرجا', 65, 2, 3, 'ومن يتق الله يجعل له مخرجا', '', 'quran'), ('mulk', 'الملك', 67, 1, 3, '', '', 'quran'), ('walidayy', 'رب اغفر لي ولوالدي', 71, 28, 28, '', '', 'dua'), ('mutmainna', 'يا أيتها النفس المطمئنة', 89, 27, 30, '', '', 'quran'), ('shams', 'قد أفلح من زكاها', 91, 7, 10, '', '', 'quran'), ('duha', 'الضحى', 93, 1, 5, '', '', 'quran'), ('duha2', 'ألم يجدك يتيما فآوى', 93, 6, 11, '', '', 'quran'), ('mithqal', 'فمن يعمل مثقال ذرة خيرا يره', 99, 6, 8, '', '', 'quran')]
norm = lambda s: re.sub(r'[^\u0621-\u064a ]', '', re.sub(r'[\u064b-\u065f\u0670\u0640\u06d6-\u06ed]', '', s or '')).replace('ٱ', 'ا').replace('أ', 'ا').replace('إ', 'ا').replace('آ', 'ا').replace('ى', 'ي').replace('ة', 'ه').replace('ؤ', 'و').replace('ئ', 'ي').replace('ء', '')
glue = lambda s: re.sub(r'\s+', '', norm(s))
def sh(*a, **k): return subprocess.run(a, check=True, capture_output=True, **k).stdout
def fetch(ch):
    t = FILE.get(ch) or F(ch, NAMES[ch][1]); ext = 'wav' if ch in WAV else 'mp3'; q = 'https://commons.wikimedia.org/w/api.php?' + urllib.parse.urlencode({'action': 'query', 'format': 'json', 'titles': f'File:{t}.{ext}', 'prop': 'imageinfo', 'iiprop': 'url|extmetadata'})
    d = json.load(urllib.request.urlopen(urllib.request.Request(q, headers={'User-Agent': UA}), timeout=60)); p = next(iter(d['query']['pages'].values())); i = p['imageinfo'][0]; lic = i['extmetadata']['LicenseShortName']['value']
    if lic != 'CC0': raise SystemExit(f'{t}: {lic}')
    f = TMP / f'{ch}.src'; sh('curl', '-sSfL', '--retry', '4', '--retry-delay', '5', '-A', UA, '-o', str(f), i['url'].split('?')[0]); w = TMP / f'{ch}.wav'; sh('ffmpeg', '-y', '-v', 'error', '-i', str(f), '-ac', '1', '-ar', '44100', '-c:a', 'pcm_s16le', str(w)); f.unlink()
    return w, 'https://commons.wikimedia.org/wiki/' + urllib.parse.quote(f'File:{t}.{ext}'.replace(' ', '_'))
def load(w, a=0, b=None, sr=16000):
    raw = sh('ffmpeg', '-v', 'error', '-ss', str(max(0, a)), *(['-t', str(b - max(0, a))] if b else []), '-i', str(w), '-ac', '1', '-ar', str(sr), '-f', 'f32le', '-'); return np.frombuffer(raw, np.float32).copy()
length = lambda w: float(sh('ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', str(w)))
import torch, torchaudio, uroman
from faster_whisper import WhisperModel
torch.set_num_threads(os.cpu_count()); B = torchaudio.pipelines.MMS_FA; model = B.get_model().eval(); D = B.get_dict(star='*'); tok, ali = B.get_tokenizer(), B.get_aligner(); U = uroman.Uroman(); ear = WhisperModel('large-v3-turbo', device='cpu', compute_type='int8', cpu_threads=os.cpu_count())
def rom(w): r = re.sub(r"[^a-z']", '', U.romanize_string(norm(w), lcode='ara').lower()); return r or 'a'
def emit(x):
    out = []; step, pad = 30 * 16000, 2 * 16000
    for i in range(0, len(x), step):
        a, b = max(0, i - pad), min(len(x), i + step + pad); y = torch.from_numpy(x[a:b])[None]
        if y.shape[1] < 16000: y = torch.nn.functional.pad(y, (0, 16000 - y.shape[1]))
        with torch.inference_mode(): e, _ = model(y)
        n0 = (i - a) // 320; n1 = n0 + (min(len(x), i + step) - i) // 320; out.append(e[0, n0:n1])
    return torch.cat(out)
def level(x, sr=16000, hop=160): n = len(x) // hop; return 20 * np.log10(np.sqrt((x[:n * hop].reshape(n, hop) ** 2).mean(1)) + 1e-6)
def quiet(db, floor): k = np.ones(9) / 9; return np.convolve(db, k, 'same') < floor
def hear(w, a, b, want):
    x = load(w, a, b); best = ''
    for o in ({'vad_filter': False}, {'vad_filter': True, 'vad_parameters': {'min_silence_duration_ms': 400, 'max_speech_duration_s': 14}}, {'vad_filter': True, 'vad_parameters': {'min_silence_duration_ms': 250, 'max_speech_duration_s': 8}}):
        t = ' '.join(s.text.strip() for s in ear.transcribe(x, language='ar', beam_size=5, condition_on_previous_text=False, **o)[0]); best = max(best, t, key=lambda q: alike(q, want))
        if alike(best, want) > 0.985: break
    return best
def alike(heard, want): h, w = glue(heard), glue(want); m = difflib.SequenceMatcher(None, h, w, autojunk=False); return round(m.ratio(), 3)
def cut(w, a, b, key, fade=(0.03, 0.35)):
    m = subprocess.run(['ffmpeg', '-v', 'info', '-ss', f'{a:.3f}', '-t', f'{b - a:.3f}', '-i', str(w), '-af', 'ebur128', '-f', 'null', '-'], capture_output=True, text=True).stderr; I = float(re.findall(r'I:\s+(-?[\d.]+) LUFS', m)[-1]); g = max(-20, min(24, -17 - I)); f = OUT / f'{key}.mp3'
    sh('ffmpeg', '-y', '-v', 'error', '-ss', f'{a:.3f}', '-t', f'{b - a:.3f}', '-i', str(w), '-af', f'afade=t=in:d={fade[0]},afade=t=out:st={b - a - fade[1]:.3f}:d={fade[1]},volume={g:.2f}dB,alimiter=limit=0.89:level=false', '-ac', '1', '-ar', '44100', '-c:a', 'libmp3lame', '-b:a', '80k', '-map_metadata', '-1', str(f))
    x = load(f, sr=16000); k = max(1, len(x) // 100); r = np.array([np.sqrt((x[i * k:(i + 1) * k] ** 2).mean()) for i in range(100)]); return {'secs': round(length(f), 2), 'loud': round(I, 1), 'gain': round(g, 1), 'wave': [int(max(4, round(v))) for v in r / max(r.max(), 1e-4) * 99], 'bytes': f.stat().st_size}
def find(w, dur, ch, v1, v2, begin, end):
    words = []; mark = [] # every word of the chapter with its verse
    for v, t in enumerate(T[ch], 1): ws = t.split(); words += ws; mark += [v] * len(ws)
    i = mark.index(v1); j = len(mark) - 1 - mark[::-1].index(v2)
    if begin: b = begin.split(); i = next(k for k in range(i, j + 1) if [norm(x) for x in words[k:k + len(b)]] == [norm(x) for x in b])
    if end: b = end.split(); j = next(k + len(b) - 1 for k in range(i, j + 1) if [norm(x) for x in words[k:k + len(b)]] == [norm(x) for x in b])
    if v1 == 1 and not begin and ch not in (1, 9) and norm(' '.join(words[:4])) == norm(BAS): pass # the first verse comes with its basmala
    n = np.cumsum([0] + [len(x) + 1.5 for x in words]); est = lambda k: dur * n[k] / n[-1]; m = 0.05 * dur + 30; a, b = max(0, est(i) - m), min(dur, est(j + 1) + m); L, R = max(0, i - 5), min(len(words), j + 6); part = words[L:R]
    x = load(w, a, b); E = emit(x); spans = ali(E, tok(['*'] + [rom(q) for q in part] + ['*']))[1:-1]; sec = lambda f: a + f * 320 / 16000; W = [(sec(s[0].start), sec(s[-1].end), float(np.mean([t.score for t in s]))) for s in spans]
    p, q = i - L, j - L; s0, e1 = W[p][0], W[q][1]; before = W[p - 1][1] if p else a; after = W[q + 1][0] if q + 1 < len(W) else b; db = level(x); loud = np.percentile(db, 80); floor = min(loud - 22, np.percentile(db, 8) + 9); Q = quiet(db, floor); at = lambda t: int((t - a) * 100)
    # the end: on to the next silence, but never into the next word
    k = max(0, at(e1) - 5); lim = min(len(Q) - 1, at(after) if q + 1 < len(W) else at(e1) + 500); z = next((h for h in range(k, lim) if Q[h:h + 12].all()), None); stop = a + (min(z + 30, max(z + 6, lim - 4)) / 100 if z is not None else (k + int(np.argmin(db[k:lim + 1])) if lim > k else lim) / 100)
    k = at(s0) + 5; lim = max(0, at(before)); z = next((h for h in range(k, lim, -1) if Q[max(0, h - 10):h].all()), None); start = a + (max(z - 14, lim + 2) / 100 if z is not None else (lim + int(np.argmin(db[lim:k + 1]))) / 100)
    if v1 == 1 and not begin: start = max(0.0, start)
    return start, stop, ' '.join(words[i:j + 1]), {'at': [round(float(start), 2), round(float(stop), 2)], 'window': [round(a), round(b)], 'sure': round(float(np.mean([c[2] for c in W[p:q + 1]])), 3), 'weak': round(float(min(c[2] for c in W[p:q + 1])), 3), 'gap': [round(float(s0 - before), 2), round(float(after - e1), 2)], 'snr': round(float(loud - np.percentile(db, 8)), 1)}
ONLY = set(filter(None, os.environ.get('ONLY', '').split(','))); rows = []; chs = sorted({*WHOLE, *(p[2] for p in P)}, key=lambda c: -sum(len(t) for t in T[c])); chs = [c for c in chs if not ONLY or any(p[2] == c and p[0] in ONLY for p in P) or 's%03d' % c in ONLY]; mine = [c for n, c in enumerate(chs) if n % SHARDS == SHARD]; print('chapters', mine, flush=True)
for ch in mine:
    try: w, src = fetch(ch)
    except Exception as e: print('NOT FETCHED', ch, e, flush=True); continue
    dur = length(w); jobs = ([('s%03d' % ch, 'سورة ' + NAMES[ch][0], ch, 0, 0, '', '', 'quran')] if ch in WHOLE else []) + [p for p in P if p[2] == ch]
    if ONLY: jobs = [j for j in jobs if j[0] in ONLY]
    for key, title, _, v1, v2, begin, end, kind in jobs:
        try:
            if not v1:
                x = load(w); db = level(x); loud = np.percentile(db, 80); Q = quiet(db, min(loud - 22, np.percentile(db, 8) + 9)); on = np.where(~Q)[0]; a, b = max(0, on[0] / 100 - 0.12), min(dur, on[-1] / 100 + 0.35); want = ' '.join(T[ch]); E = emit(load(w, a, b)); S = ali(E, tok(['*'] + [rom(q) for q in want.split()] + ['*']))[1:-1]; sc = [float(np.mean([t.score for t in s])) for s in S]; info = {'sure': round(float(np.mean(sc)), 3), 'weak': round(min(sc), 3), 'first': round(S[0][0].start * 0.02, 2), 'last': round(b - a - S[-1][-1].end * 0.02, 2), 'at': [round(float(a), 2), round(float(b), 2)], 'snr': round(float(loud - np.percentile(db, 8)), 1)}
            else: a, b, want, info = find(w, dur, ch, v1, v2, begin, end)
            heard = hear(w, a, b, want); r = {'key': key, 'title': title, 'chapter': NAMES[ch][0], 'verses': [v1, v2], 'kind': kind, 'source': src, **cut(w, a, b, key), **info, 'same': alike(heard, want), 'want': want, 'heard': heard}; rows.append(r)
            print(f"{key} | {title} | {NAMES[ch][0]} {v1}-{v2} | {r['secs']}s | same {r['same']} | {info}\n   text : {want}\n   heard: {heard}", flush=True)
        except Exception as e: print('FAILED', key, repr(e), flush=True)
    w.unlink()
json.dump(rows, open(OUT / f'quran-{SHARD}.json', 'w'), ensure_ascii=False)
