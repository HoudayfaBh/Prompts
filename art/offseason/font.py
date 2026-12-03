"""OFFSEASON display face (OS Display): a compressed, high-contrast wedge serif.

Built from Yeseva One (SIL OFL 1.1, reserved name "Yeseva", so ours is renamed)
to sit where the reference's condensed newspaper display face sits: every
outline is squeezed to SX of its width, then thickened horizontally by W units
(the union of N copies slid across W). Vertical stems get their weight back,
horizontal hairlines stay thin. Kerning and anchors are scaled with the
outlines. Latin only, no hinting.

Targets, measured on the reference's MIRANDA slab: stem 0.17 of the cap
height, a letter 0.53 cap heights wide. Solved for Yeseva: SX 0.47, W 41.
(Rakkas, Rozha One and Abril Fatface were tried; a stems-only thickening by
morphological opening left comb artefacts and is kept behind L > 0.)

    python font.py   -> ../../site/offseason/fonts/os-display.woff2
"""
import sys
from pathlib import Path as P

import pathops
from fontTools import subset
from fontTools.pens.cu2quPen import Cu2QuPen
from fontTools.pens.recordingPen import RecordingPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.ttLib import TTFont

HERE = P(__file__).resolve().parent
OUT = HERE.parent.parent / 'site' / 'offseason' / 'fonts'

BASE = sys.argv[1] if len(sys.argv) > 1 else 'YesevaOne-Regular'
SX = float(sys.argv[2]) if len(sys.argv) > 2 else 0.47
W = float(sys.argv[3]) if len(sys.argv) > 3 else 41
L = float(sys.argv[4]) if len(sys.argv) > 4 else 0    # > 0: only strokes wider than L get thicker (ragged; unused)
SRC = HERE / 'src' / f'{BASE}.ttf'
N = 10
NAME = 'OS Display'

f = TTFont(SRC)
opts = subset.Options()
opts.layout_features = ['kern', 'liga', 'lnum', 'case', 'ccmp', 'mark', 'mkmk', 'locl']
opts.hinting = False
opts.drop_tables += ['DSIG']
opts.name_IDs = ['*']
s = subset.Subsetter(opts)
s.populate(unicodes=list(range(0x20, 0x7f)) + list(range(0xa0, 0x180)) + [0x2013, 0x2014, 0x2018, 0x2019, 0x201c, 0x201d, 0x2022, 0x2026, 0x20ac, 0x2116, 0x2122, 0x2192, 0x2190, 0x2197])
s.subset(f)

glyf, hmtx, gs = f['glyf'], f['hmtx'], f.getGlyphSet()


def slid(path, a, b, n):
    """Copies of path translated across [a, b] in x."""
    out = []
    for k in range(n + 1):
        p = pathops.Path()
        path.draw(TransformPen(p.getPen(), (1, 0, 0, 1, a + (b - a) * k / n, 0)))
        out.append(p)
    return out


def fatten(name):
    rec = RecordingPen()
    gs[name].draw(rec)
    raw = pathops.Path()
    rec.replay(TransformPen(raw.getPen(), (SX, 0, 0, 1, W / 2, 0)))
    base = pathops.Path()   # through pathops once, so every contour has its winding (TrueType's is the opposite)
    pathops.union([raw], base.getPen())
    if L <= 0:
        out = RecordingPen()
        pathops.union(slid(base, -W / 2, W / 2, N), out)
        tt = TTGlyphPen(None)
        out.replay(Cu2QuPen(tt, max_err=0.5, reverse_direction=False))
        return tt.glyph()
    # erosion by the segment [0, L]: points where the whole segment fits inside
    ero = None
    for p in slid(base, 0, -L, 8):
        ero = p if ero is None else pathops.op(ero, p, pathops.PathOp.INTERSECTION)
    stems = pathops.Path()
    if ero is not None and len(list(ero.segments)):
        pathops.union(slid(ero, -W / 2, L + W / 2, N), stems.getPen())
    out = RecordingPen()
    pathops.union([base, stems], out)
    tt = TTGlyphPen(None)
    out.replay(Cu2QuPen(tt, max_err=0.5, reverse_direction=False))
    return tt.glyph()


new = {}
for name in f.getGlyphOrder():
    g = glyf[name]
    if g.isComposite():
        for c in g.components:
            c.x = round(c.x * SX)
        new[name] = g
    elif g.numberOfContours == 0:
        new[name] = g
    else:
        new[name] = fatten(name)
for name, g in new.items():
    glyf[name] = g
    adv, _ = hmtx[name]
    g.recalcBounds(glyf)
    hmtx[name] = (round(adv * SX + W), getattr(g, 'xMin', 0))


def scale_value(v):
    if v is None:
        return
    for a in ('XAdvance', 'XPlacement'):
        if hasattr(v, a) and getattr(v, a):
            setattr(v, a, round(getattr(v, a) * SX))


def walk(obj, seen=set()):
    if id(obj) in seen or isinstance(obj, (int, float, str, bytes)):
        return
    seen.add(id(obj))
    if type(obj).__name__ == 'ValueRecord':
        scale_value(obj)
        return
    if type(obj).__name__ == 'Anchor':
        obj.XCoordinate = round(obj.XCoordinate * SX + W / 2)
        return
    if isinstance(obj, (list, tuple)):
        for o in obj:
            walk(o)
        return
    if isinstance(obj, dict):
        for o in obj.values():
            walk(o)
        return
    if hasattr(obj, '__dict__'):
        for o in vars(obj).values():
            walk(o)


if 'GPOS' in f:
    walk(f['GPOS'].table.LookupList)

names = f['name']
for rec in list(names.names):
    if rec.nameID in (1, 4, 16):
        rec.string = NAME
    elif rec.nameID == 6:
        rec.string = NAME.replace(' ', '')
    elif rec.nameID == 3:
        rec.string = f'{NAME}; derived from Rakkas'
    elif rec.nameID in (17, 2):
        rec.string = 'Regular'
f['OS/2'].recalcAvgCharWidth(f)

OUT.mkdir(parents=True, exist_ok=True)
f.flavor = 'woff2'
f.save(OUT / 'os-display.woff2')
(OUT / 'OFL.txt').write_text((HERE / 'src' / 'OFL.txt').read_text())
print('saved', OUT / 'os-display.woff2', SX, W, L)
