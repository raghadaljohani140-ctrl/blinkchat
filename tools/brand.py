"""Builds the files of the «ghamza» look into web/static: the logo in all its forms, from the letters of Baloo Bhaijaan 2 (kept in tools/art). Run once; the results are committed.
   python3 tools/brand.py BalooBhaijaan2[wght].ttf   (from https://github.com/google/fonts, ofl/baloobhaijaan2, SIL Open Font License 1.1)
   After it: node tools/art/icons.mjs   (the PNG icons)"""
import os
import sys
from fontTools import subset
from fontTools.pens.boundsPen import BoundsPen
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'web', 'static')
FONT = sys.argv[1]
ORANGE, PLUM, LILAC = '#FF6A13', '#2A0F3A', '#D9C2F7'

# ---- the font: every weight in one file, with the letters that people write (needs the brotli module for WOFF2)
f = TTFont(FONT)
o = subset.Options()
o.layout_features, o.flavor, o.name_IDs, o.notdef_outline, o.glyph_names, o.hinting = ['*'], 'woff2', ['*'], True, False, False
s = subset.Subsetter(o)
s.populate(unicodes=[c for a, b in ((0x20, 0x7e), (0xa0, 0x17f), (0x2c6, 0x2dd), (0x300, 0x304), (0x600, 0x6ff), (0x750, 0x77f), (0x200b, 0x200f), (0x2010, 0x2027), (0x202a, 0x202e),
                                    (0x2030, 0x203a), (0x2044, 0x2044), (0x2066, 0x2069), (0x20ac, 0x20ac), (0x2122, 0x2122), (0x2190, 0x2193), (0x2212, 0x2215), (0x25cc, 0x25cc),
                                    (0xfb50, 0xfdff), (0xfe70, 0xfeff)) for c in range(a, b + 1)])
s.subset(f)
f.flavor = 'woff2'
LETTERS = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'art', 'baloo-bhaijaan.woff2')
f.save(LETTERS)

# ---- the logo: a chat bubble with one eye open and one that winks
BUBBLE = 'M50 8C77 8 94 26 94 48S76 87 50 87c-7 0-13-1-18-3L12 92l5-19C10 66 6 58 6 48 6 26 23 8 50 8Z'
WINK = 'M56 50q10-14 20 0'


def face(body, eyes):
    return f'<path fill="{body}" d="{BUBBLE}"/><circle cx="34" cy="47" r="9.5" fill="{eyes}"/><path d="{WINK}" fill="none" stroke="{eyes}" stroke-width="8" stroke-linecap="round"/>'


def save(name, box, body):
    with open(f'{OUT}/brand/{name}.svg', 'w') as h:
        h.write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{box}">{body}</svg>')


save('icon', '0 0 512 512', f'<rect width="512" height="512" rx="120" fill="{ORANGE}"/><g transform="translate(88 88) scale(3.36)">{face(PLUM, ORANGE)}</g>')
save('icon-square', '0 0 512 512', f'<rect width="512" height="512" fill="{ORANGE}"/><g transform="translate(88 88) scale(3.36)">{face(PLUM, ORANGE)}</g>')
save('b-mark', '4 6 92 88', face(ORANGE, PLUM))        # beside the names of PLUS members, and wherever the logo stands alone
save('b-mark-plum', '4 6 92 88', face(PLUM, ORANGE))   # the same on orange

# ---- the name, drawn as outlines so it looks the same everywhere
w = instancer.instantiateVariableFont(TTFont(FONT), {'wght': 800})
gs, cmap, upm = w.getGlyphSet(), w.getBestCmap(), w['head'].unitsPerEm


def word(text, size, track=0):
    k, x, d, box = size / upm, 0, [], [1e9, 1e9, -1e9, -1e9]
    for ch in text:
        g = gs[cmap[ord(ch)]]
        p, b = SVGPathPen(gs, ntos=lambda v: ('%.1f' % v).rstrip('0').rstrip('.')), BoundsPen(gs)
        g.draw(TransformPen(p, (k, 0, 0, -k, x, 0)))
        g.draw(TransformPen(b, (k, 0, 0, -k, x, 0)))
        d.append(p.getCommands())
        if b.bounds:
            box = [min(box[0], b.bounds[0]), min(box[1], b.bounds[1]), max(box[2], b.bounds[2]), max(box[3], b.bounds[3])]
        x += g.width * k + track
    return ''.join(d), box


d, (x0, y0, x1, y1) = word('blinkchat', 100, -0.9)
for name, ink in (('wordmark', PLUM), ('wordmark-dark', '#fff')):
    save(name, f'{x0:.1f} {y0:.1f} {x1 - x0:.1f} {y1 - y0:.1f}', f'<path fill="{ink}" d="{d}"/>')
print('font', os.path.getsize(LETTERS) // 1024, 'KB; the name is', round((x1 - x0) / (y1 - y0), 2), 'times as wide as high')
