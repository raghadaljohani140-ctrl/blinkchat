# Free music and effects, cut to the part one wants to hear: a minute at the most, beginning on a beat where a new part begins, ending on one, equally loud.
# picks.json says what to take, from where and under which licence. Another program (AST, trained on AudioSet) says what it hears, as a check.
import json, os, re, subprocess, sys, urllib.parse, urllib.request, pathlib, warnings
import numpy as np
warnings.filterwarnings('ignore'); SHARD, SHARDS = int(os.environ.get('SHARD', 0)), int(os.environ.get('SHARDS', 1)); OUT = pathlib.Path('out'); OUT.mkdir(exist_ok=True); TMP = pathlib.Path('tmp'); TMP.mkdir(exist_ok=True)
UA = 'BLINKCHAT-sound-library/1.0 (https://github.com/raghadaljohani140-ctrl/blinkchat; public repository)'; FREE = {'CC0', 'CC BY 3.0', 'CC BY 4.0', 'Public domain'}
def sh(*a): return subprocess.run(a, check=True, capture_output=True).stdout
def js(u): return json.load(urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': UA}), timeout=90))
def where(p): # the address of the file, its page and its licence as the site gives it
    s = p['src']
    if s.startswith('commons:'):
        t = s[8:]; d = js('https://commons.wikimedia.org/w/api.php?' + urllib.parse.urlencode({'action': 'query', 'format': 'json', 'titles': 'File:' + t, 'prop': 'imageinfo', 'iiprop': 'url|extmetadata'})); i = next(iter(d['query']['pages'].values()))['imageinfo'][0]; lic = i['extmetadata']['LicenseShortName']['value']; lic = 'Public domain' if re.match(r'(?i)public domain|pd', lic) else lic
        return i['url'].split('?')[0], 'https://commons.wikimedia.org/wiki/' + urllib.parse.quote('File:' + t.replace(' ', '_')), lic
    if s.startswith('incompetech:'): return 'https://incompetech.com/music/royalty-free/mp3-royaltyfree/' + urllib.parse.quote(s[12:]), 'https://incompetech.com/', 'CC BY 4.0'
    if s.startswith('archive:'):
        item, f = s[8:].split('/', 1); m = js('https://archive.org/metadata/' + item)['metadata']; u = m.get('licenseurl') or ''; lic = 'CC0' if 'publicdomain' in u else 'CC BY 4.0' if '/by/4.0' in u else 'CC BY 3.0' if '/by/3.0' in u else u or p.get('lic', '?')
        return f'https://archive.org/download/{item}/' + urllib.parse.quote(f), 'https://archive.org/details/' + item, lic
    raise SystemExit('where? ' + s)
def load(f, sr, mono=True): raw = sh('ffmpeg', '-v', 'error', '-i', str(f), '-ac', '1', '-ar', str(sr), '-f', 'f32le', '-'); return np.frombuffer(raw, np.float32).copy()
length = lambda f: float(sh('ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', str(f)))
import librosa
def edges(x, sr): h = sr // 100; n = len(x) // h; db = 20 * np.log10(np.sqrt((x[:n * h].reshape(n, h) ** 2).mean(1)) + 1e-6); on = np.where(db > max(-50, np.percentile(db, 95) - 38))[0]; return (on[0] / 100, on[-1] / 100 + 0.01) if len(on) else (0, len(x) / sr)
def part(x, sr, want, begin):
    dur = len(x) / sr; a0, b0 = edges(x, sr); env = librosa.onset.onset_strength(y=x, sr=sr); tempo, beats = librosa.beat.beat_track(onset_envelope=env, sr=sr, units='time'); beats = np.asarray(beats); tempo = float(np.atleast_1d(tempo)[0]); rms = librosa.feature.rms(y=x)[0]; db = 20 * np.log10(rms + 1e-6); tt = librosa.times_like(rms, sr=sr); mean = lambda a, b: float(db[(tt >= a) & (tt < b)].mean()) if ((tt >= a) & (tt < b)).any() else -80
    onset = lambda t: (lambda f: f[int(np.argmax(env[f]))] * 512 / sr)(np.arange(max(0, int((t - 0.14) * sr / 512)), max(1, min(len(env), int((t + 0.14) * sr / 512) + 1))))
    why = 'from the beginning'; start = a0
    if begin == 'auto' and b0 - a0 > want * 1.25:
        F = np.vstack([librosa.util.normalize(librosa.feature.mfcc(y=x, sr=sr, n_mfcc=13), axis=1), librosa.util.normalize(librosa.feature.chroma_stft(y=x, sr=sr), axis=1)]); k = 43; m = F.shape[1] // k; G = F[:, :m * k].reshape(F.shape[0], m, k).mean(2); bs = librosa.segment.agglomerative(G, max(4, min(14, int(dur / 14)))) * k * 512 / sr
        cand = [a0] + [float(b) for b in bs if a0 + 3 < b < b0 - want * 0.9]; jump = lambda b: 0 if b < a0 + 7 else float(np.clip(mean(b, b + 6) - mean(b - 6, b), -6, 8)); score = lambda b: mean(b, b + min(22, want)) + 0.45 * jump(b) - 0.008 * b; start = max(cand, key=score); why = 'part at %.1f of %s' % (start, [round(c) for c in cand])
        if start != a0 and len(beats): start = onset(float(beats[np.argmin(abs(beats - start))]))
    elif isinstance(begin, (int, float)) and begin > 0: start = float(begin); why = 'as told'; start = onset(float(beats[np.argmin(abs(beats - start))])) if len(beats) else start
    end = min(b0, start + want); 
    if b0 - start <= min(59.5, want * 1.18): end = b0; tail = 'its own end'
    elif len(beats) > 8:
        i = int(np.argmin(abs(beats - start))); step = float(np.median(np.diff(beats))); opts = [(q, beats[i + n]) for n in range(1, len(beats) - i) for q in (32, 16, 8, 4) if n % q == 0 and want * 0.78 <= beats[i + n] - start <= min(58.5, want * 1.15)]; best = max(opts, key=lambda o: (o[0], -abs(o[1] - start - want))) if opts else None; end = float(best[1]) if best else end; tail = f'after {best[0] if best else 0} beats'
    else: tail = 'cut'
    return start, end, {'tempo': round(tempo), 'why': why, 'tail': tail, 'whole': round(dur, 1)}
def write(f, a, b, key, target, stereo, fade, rate):
    m = subprocess.run(['ffmpeg', '-v', 'info', '-ss', f'{a:.3f}', '-t', f'{b - a:.3f}', '-i', str(f), '-af', 'ebur128=peak=true', '-f', 'null', '-'], capture_output=True, text=True).stderr; I = float(re.findall(r'I:\s+(-?[\d.]+|-inf) LUFS', m)[-1].replace('-inf', '-70')); I = I if I > -60 else -30.0; g = max(-24, min(26, target - I)); o = OUT / f'{key}.mp3'
    sh('ffmpeg', '-y', '-v', 'error', '-ss', f'{a:.3f}', '-t', f'{b - a:.3f}', '-i', str(f), '-af', f'afade=t=in:d=0.012,afade=t=out:st={max(0, b - a - fade):.3f}:d={fade}:curve=qsin,volume={g:.2f}dB,alimiter=limit=0.89:level=false', '-ac', '2' if stereo else '1', '-ar', '44100', '-c:a', 'libmp3lame', '-b:a', rate, '-map_metadata', '-1', str(o))
    x = load(o, 16000); k = max(1, len(x) // 100); r = np.array([np.sqrt((x[i * k:(i + 1) * k] ** 2).mean()) for i in range(100)]); return o, {'secs': round(length(o), 2), 'loud': round(I, 1), 'gain': round(g, 1), 'wave': [int(max(4, round(v))) for v in r / max(r.max(), 1e-4) * 99], 'bytes': o.stat().st_size}
from transformers import pipeline
ast = pipeline('audio-classification', model='MIT/ast-finetuned-audioset-10-10-0.4593', top_k=6); ear = None
def tags(o): x = load(o, 16000); n = len(x); t = {}; parts = [x[:160000]] + ([x[n // 2:n // 2 + 160000]] if n > 25 * 16000 else []); [t.__setitem__(r['label'], max(t.get(r['label'], 0), round(r['score'], 2))) for p in parts for r in ast(p.copy())]; return dict(sorted(t.items(), key=lambda q: -q[1])[:7])
rows = []; picks = [p for i, p in enumerate(json.load(open(sys.argv[1]))) if i % SHARDS == SHARD]
for p in picks:
    try:
        u, page, lic = where(p)
        if lic not in FREE: print('NOT FREE', p['key'], lic, flush=True); continue
        f = TMP / (p['key'] + '.src'); sh('curl', '-sSfL', '--retry', '4', '--retry-delay', '6', '-A', UA, '-o', str(f), u); fx = p['cat'] in ('fx', 'nature'); x = load(f, 22050)
        if fx: a, b = edges(x, 22050); a = max(0, a - 0.02) + p.get('skip', 0); b = min(len(x) / 22050, b + 0.12, a + p.get('len', 12)); info = {'whole': round(len(x) / 22050, 1)}; o, w = write(f, a, b, p['key'], p.get('loud', -15), False, min(0.5, (b - a) / 6), '96k')
        else: a, b, info = part(x, 22050, p.get('len', 42), p.get('from', 0)); o, w = write(f, a, min(b + 0.25, len(x) / 22050), p['key'], -14, True, 1.1, '96k')
        r = {**p, 'licence': lic, 'link': p.get('link') or page, **w, **info, 'at': [round(float(a), 2), round(float(b), 2)], 'tags': tags(o)}
        if p['cat'] == 'song' or p.get('hear'):
            if ear is None:
                from faster_whisper import WhisperModel
                ear = WhisperModel('large-v3-turbo', device='cpu', compute_type='int8')
            r['heard'] = ' '.join(s.text.strip() for s in ear.transcribe(load(o, 16000), beam_size=5, condition_on_previous_text=False)[0])
        rows.append(r); f.unlink(); print(f"{p['key']} | {p.get('work') or p['title']} | {r['secs']}s at {r['at']} | {info} | {lic} | {r['tags']}" + (f"\n   heard: {r['heard']}" if 'heard' in r else ''), flush=True)
    except Exception as e: print('FAILED', p['key'], repr(e)[:300], (getattr(e, 'stderr', b'') or b'')[-200:], flush=True)
json.dump(rows, open(OUT / f'music-{SHARD}.json', 'w'), ensure_ascii=False)
