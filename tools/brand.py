"""Builds the BLINKCHAT brand files (fonts as WOFF, wordmark, icons) into web/static. Run once; the results are committed."""
import math, os, sys
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.boundsPen import BoundsPen

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'web', 'static')
os.makedirs(os.path.join(OUT, 'fonts'), exist_ok=True)
os.makedirs(os.path.join(OUT, 'brand'), exist_ok=True)
PLEX = sys.argv[1]
DM = sys.argv[2]

for w in ('Regular', 'Bold'):
    f = TTFont(f'{PLEX}/IBMPlexSansArabic-{w}.ttf')
    f.flavor = 'woff'
    f.save(f'{OUT}/fonts/plex-arabic-{w.lower()}.woff')

def glyph_run(text, wght, x0, size, track):
    f = TTFont(DM)
    axes = {a.axisTag: a for a in f['fvar'].axes}
    loc = {'wght': wght}
    if 'opsz' in axes: loc['opsz'] = axes['opsz'].maxValue
    f = instancer.instantiateVariableFont(f, loc)
    gs, cmap, upm = f.getGlyphSet(), f.getBestCmap(), f['head'].unitsPerEm
    s = size / upm
    d, x = [], x0
    for ch in text:
        g = gs[cmap[ord(ch)]]
        pen = SVGPathPen(gs, ntos=lambda v: ('%.1f' % v).rstrip('0').rstrip('.'))
        g.draw(TransformPen(pen, (s, 0, 0, -s, x, 0)))
        d.append(pen.getCommands())
        x += g.width * s + track
    return ''.join(d), x

b, x = glyph_run('BLINK', 800, 0, 100, 1.0)
c, x2 = glyph_run('CHAT', 500, x + 1, 100, 1.0)
W = x2
def swoosh(w):
    # a calligraphic line that thickens in the middle, like the one under the name in the designs
    y = 13
    return (f'M{w*0.02:.1f} {y+9:.1f}C{w*0.16:.1f} {y-9:.1f} {w*0.30:.1f} {y-6:.1f} {w*0.45:.1f} {y+5:.1f}'
            f'C{w*0.62:.1f} {y+18:.1f} {w*0.76:.1f} {y+4:.1f} {w*0.98:.1f} {y+3:.1f}'
            f'C{w*0.80:.1f} {y+1:.1f} {w*0.64:.1f} {y+10:.1f} {w*0.45:.1f} {y-1:.1f}'
            f'C{w*0.30:.1f} {y-10:.1f} {w*0.14:.1f} {y-9:.1f} {w*0.02:.1f} {y+9:.1f}Z')
def wordmark(cb1, cb2, cc1, cc2, name, sw=True):
    h = 106 if sw else 74
    svg = (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 -74 {W:.0f} {h}" role="img" aria-label="BLINKCHAT">'
           f'<defs><linearGradient id="b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="{cb1}"/><stop offset="1" stop-color="{cb2}"/></linearGradient>'
           f'<linearGradient id="c" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="{cc1}"/><stop offset="1" stop-color="{cc2}"/></linearGradient>'
           f'<linearGradient id="s" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="{cc2}" stop-opacity=".25"/><stop offset=".25" stop-color="{cc2}"/><stop offset=".7" stop-color="{cc1}"/><stop offset="1" stop-color="{cc1}" stop-opacity=".25"/></linearGradient></defs>'
           f'<path fill="url(#b)" d="{b}"/><path fill="url(#c)" d="{c}"/>' + (f'<path fill="url(#s)" d="{swoosh(W)}"/>' if sw else '') + '</svg>')
    open(f'{OUT}/brand/{name}.svg', 'w').write(svg)
wordmark('#940a22', '#5c0010', '#f2b54a', '#d8922a', 'wordmark')
wordmark('#ffffff', '#f3e6d8', '#f7cf86', '#dc9c3b', 'wordmark-dark')

# ---- the calligraphic B: a broad nib (a slanted line) swept along three pen strokes
def bez(p, n=26):
    out = []
    for i in range(0, len(p) - 1, 3):
        a, b_, c_, d_ = p[i:i+4]
        for k in range(n + 1):
            t = k / n
            if i and k == 0: continue
            m = 1 - t
            out.append(tuple(m**3*a[j] + 3*m*m*t*b_[j] + 3*m*t*t*c_[j] + t**3*d_[j] for j in (0, 1)))
    return out
def nib(points, w, ang, taper=(1, 1)):
    n = len(points); d = ''
    dx, dy = math.cos(math.radians(ang)), -math.sin(math.radians(ang))
    left, right = [], []
    for i, (x, y) in enumerate(points):
        t = i / (n - 1)
        k = 1.0
        if t < .18: k = taper[0] + (1 - taper[0]) * (t / .18)
        if t > .82: k = min(k, taper[1] + (1 - taper[1]) * ((1 - t) / .18))
        left.append((x + dx * w * k, y + dy * w * k)); right.append((x - dx * w * k, y - dy * w * k))
    quads = []
    for i in range(n - 1):
        q = [left[i], left[i+1], right[i+1], right[i]]
        area = sum(q[j][0]*q[(j+1) % 4][1] - q[(j+1) % 4][0]*q[j][1] for j in range(4))
        if area < 0: q.reverse()
        quads.append('M' + 'L'.join(f'{x:.1f} {y:.1f}' for x, y in q) + 'Z')
    return ''.join(quads)
stem = bez([(236, 150), (222, 214), (200, 306), (176, 362), (168, 382), (156, 394), (138, 392)])
top = bez([(142, 186), (170, 142), (236, 128), (292, 130), (356, 132), (384, 168), (366, 206), (350, 240), (300, 254), (252, 256)])
low = bez([(252, 252), (322, 248), (378, 270), (372, 320), (366, 368), (300, 392), (232, 388), (206, 386), (190, 380), (178, 368)])
B = nib(stem, 25, 24, (.8, .35)) + nib(top, 17, 48, (.25, .55)) + nib(low, 18, 48, (.5, .3))

GOLD = ('<linearGradient id="g" gradientUnits="userSpaceOnUse" x1="150" y1="110" x2="350" y2="410"><stop offset="0" stop-color="#ffe9b0"/><stop offset=".3" stop-color="#e9b252"/>'
        '<stop offset=".55" stop-color="#b97b22"/><stop offset=".78" stop-color="#f4cf7e"/><stop offset="1" stop-color="#c78a2e"/></linearGradient>'
        '<linearGradient id="r" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f6d58d"/><stop offset=".5" stop-color="#a96b18"/><stop offset="1" stop-color="#f3cd80"/></linearGradient>'
        '<radialGradient id="k" cx=".35" cy=".25" r=".9"><stop offset="0" stop-color="#33302d"/><stop offset=".55" stop-color="#121110"/><stop offset="1" stop-color="#050505"/></radialGradient>')
def icon(name, pad=0, radius=112, border=True):
    inner = (f'<rect x="{12}" y="{12}" width="488" height="488" rx="{radius-8}" fill="none" stroke="url(#r)" stroke-width="15"/>' if border else '')
    body = f'<rect width="512" height="512" rx="{radius}" fill="url(#k)"/>{inner}'
    glyph = f'<path d="{B}" fill="url(#g)" stroke="url(#g)" stroke-width="5" stroke-linejoin="round"/>'
    k = 1 - pad
    g = f'<g transform="translate({256-256*k:.1f} {256-258*k:.1f}) scale({k})">{glyph}</g>'
    open(f'{OUT}/brand/{name}.svg', 'w').write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><defs>{GOLD}</defs>{body}{g}</svg>')
icon('icon')
icon('icon-square', pad=.12, radius=0, border=False)   # iOS and Android cut their own corners
open(f'{OUT}/brand/b-mark.svg', 'w').write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="112 104 296 312"><defs>{GOLD}</defs><path d="{B}" fill="url(#g)" stroke="url(#g)" stroke-width="5" stroke-linejoin="round"/></svg>')

# ---- the lightning B used on the PLUS poster (drawn in the poster's own coordinates)
bolt = ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="430 340 290 290"><defs>'
        '<linearGradient id="w" gradientUnits="userSpaceOnUse" x1="500" y1="360" x2="680" y2="590"><stop offset="0" stop-color="#ffffff"/><stop offset=".55" stop-color="#ffe3e0"/><stop offset="1" stop-color="#f6c49a"/></linearGradient>'
        '<linearGradient id="y" gradientUnits="userSpaceOnUse" x1="560" y1="440" x2="470" y2="610"><stop offset="0" stop-color="#ffe08a"/><stop offset=".5" stop-color="#f3b63f"/><stop offset="1" stop-color="#d98d1e"/></linearGradient></defs>'
        '<path fill="url(#w)" d="M496 370H648C676 370 693 387 690 414C688 438 672 456 646 467C676 470 692 486 689 514C686 543 668 562 638 569L452 612L506 566L630 543C649 539 660 530 662 513C664 496 654 487 634 487H588L604 462L628 458C650 453 661 440 663 420C665 403 656 395 640 395H522Z"/>'
        '<path fill="url(#y)" d="M536 446L608 440L566 480H592L452 612Z"/></svg>')
open(f'{OUT}/brand/plus-mark.svg', 'w').write(bolt)
print('wordmark width', round(W))
