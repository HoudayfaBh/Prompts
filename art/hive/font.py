"""glyphs.txt -> Petiole, a bitmap typeface (woff2), and glyphs.json, which the small ants build from.
usage: font.py <public dir> <source dir>"""
import json, sys
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen

out, src = sys.argv[1:3]
raw = open('glyphs.txt').read().split('\n')
G = {}
for i in range(0, len(raw) - 10, 11):
    if not raw[i]: break
    G[raw[i]] = raw[i + 1:i + 11]
    assert len({len(r) for r in G[raw[i]]}) == 1, raw[i]
U = 100


def outline(rows):
    h, w = len(rows), len(rows[0])
    on = lambda x, y: 0 <= x < w and 0 <= y < h and rows[y][x] == '#'
    edges = {}
    for y in range(h):
        for x in range(w):
            if not on(x, y): continue
            for a, b, n in (((x, y), (x + 1, y), (x, y - 1)), ((x + 1, y), (x + 1, y + 1), (x + 1, y)),
                            ((x + 1, y + 1), (x, y + 1), (x, y + 1)), ((x, y + 1), (x, y), (x - 1, y))):
                if not on(*n): edges.setdefault(a, []).append(b)
    loops = []
    while edges:
        a = next(iter(edges)); loop = [a]; cur = a; prev = None
        while True:
            opts = edges[cur]; k = 0
            if len(opts) > 1 and prev:
                d = (cur[0] - prev[0], cur[1] - prev[1]); r = (-d[1], d[0])
                k = next((j for j, o in enumerate(opts) if (o[0] - cur[0], o[1] - cur[1]) == r), 0)
            nxt = opts.pop(k)
            if not opts: del edges[cur]
            prev, cur = cur, nxt
            if cur == a: break
            loop.append(cur)
        n = len(loop)
        loops.append([p for j, p in enumerate(loop)
                      if not (loop[j - 1][0] == p[0] == loop[(j + 1) % n][0] or loop[j - 1][1] == p[1] == loop[(j + 1) % n][1])])
    return loops


order = ['.notdef', 'space']; cmap = {32: 'space', 160: 'space'}; adv = {'.notdef': 900, 'space': 500}
glyf = {n: TTGlyphPen(None).glyph() for n in order}
extra = {"'": [0x2019], '>': [0x2192], '-': [0x2013, 0x2014]}
for ch, rows in G.items():
    n = f'u{ord(ch):04x}'; order.append(n); cmap[ord(ch)] = n
    if ch.isalpha(): cmap[ord(ch.lower())] = n
    for c in extra.get(ch, []): cmap[c] = n
    p = TTGlyphPen(None)
    for loop in outline(rows):
        pts = [(x * U, (10 - y) * U) for x, y in loop]
        p.moveTo(pts[0])
        for q in pts[1:]: p.lineTo(q)
        p.closePath()
    glyf[n] = p.glyph(); adv[n] = (len(rows[0]) + 1) * U
fb = FontBuilder(1000, isTTF=True)
fb.setupGlyphOrder(order); fb.setupCharacterMap(cmap); fb.setupGlyf(glyf)
fb.setupHorizontalMetrics({n: (adv[n], getattr(glyf[n], 'xMin', 0)) for n in order})
fb.setupHorizontalHeader(ascent=1000, descent=0)
fb.setupNameTable({'familyName': 'Petiole', 'styleName': 'Regular'})
fb.setupOS2(sTypoAscender=1000, sTypoDescender=0, sTypoLineGap=0, usWinAscent=1000, usWinDescent=0, sCapHeight=1000, sxHeight=1000)
fb.setupPost()
fb.font.flavor = 'woff2'
fb.save(f'{out}/petiole.woff2')
json.dump(G, open(f'{src}/glyphs.json', 'w'), separators=(',', ':'))
print(len(G), 'glyphs')
