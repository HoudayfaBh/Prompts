# SHIFT assets.
#  1. The hero sculpture: Mona Sans "S" at wght 900 / wdth 125, flattened to a polygon and cut
#     into horizontal bands with shapely. Written as site/public/shift/s.json:
#     { bands: [ { y0, y1, polys: [[x, y, x, y, ...], ...] } ], h, w } in units of the cap height.
#  2. The work pictures: the user's own site covers, copied to site/public/shift/work.
# Run: <venv with fonttools brotli shapely pillow>/bin/python art/shift/export.py
import json
from pathlib import Path
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
from fontTools.pens.recordingPen import RecordingPen
from shapely.geometry import Polygon, box
from shapely.ops import unary_union
from PIL import Image

root = Path(__file__).resolve().parents[2]
out = root / 'site' / 'public' / 'shift'
(out / 'work').mkdir(parents=True, exist_ok=True)

font = TTFont(root / 'node_modules/@fontsource-variable/mona-sans/files/mona-sans-latin-wdth-normal.woff2')
inst = instantiateVariableFont(font, {'wght': 900, 'wdth': 125})
gs = inst.getGlyphSet()
name = inst.getBestCmap()[ord('S')]
pen = RecordingPen()
gs[name].draw(pen)


def qpt(p0, p1, p2, t):
    u = 1 - t
    return (u * u * p0[0] + 2 * u * t * p1[0] + t * t * p2[0], u * u * p0[1] + 2 * u * t * p1[1] + t * t * p2[1])


def cpt(p0, p1, p2, p3, t):
    u = 1 - t
    return tuple(u**3 * p0[i] + 3 * u * u * t * p1[i] + 3 * u * t * t * p2[i] + t**3 * p3[i] for i in (0, 1))


SEG = 24
contours, cur, pos = [], [], None
for op, args in pen.value:
    if op == 'moveTo':
        cur = [args[0]]; pos = args[0]
    elif op == 'lineTo':
        cur.append(args[0]); pos = args[0]
    elif op == 'qCurveTo':
        # TrueType implied on-curve points between consecutive off-curve points
        pts = list(args)
        offs, end = pts[:-1], pts[-1]
        if end is None:
            end = pos
        chain = [pos]
        for i, o in enumerate(offs):
            nxt = end if i == len(offs) - 1 else ((o[0] + offs[i + 1][0]) / 2, (o[1] + offs[i + 1][1]) / 2)
            for k in range(1, SEG + 1):
                cur.append(qpt(chain[-1], o, nxt, k / SEG))
            chain.append(nxt)
        pos = end
    elif op == 'curveTo':
        p1, p2, p3 = args
        for k in range(1, SEG + 1):
            cur.append(cpt(pos, p1, p2, p3, k / SEG))
        pos = p3
    elif op in ('closePath', 'endPath'):
        if len(cur) > 2:
            contours.append(cur)
        cur = []

shape = unary_union([Polygon(c).buffer(0) for c in contours])
x0, y0, x1, y1 = shape.bounds
H = y1 - y0
cx = (x0 + x1) / 2
print('S bounds', shape.bounds, 'aspect', (x1 - x0) / H)


def bands(n, gap):
    res = []
    for i in range(n):
        a = y0 + H * i / n + (gap * H / 2 if i > 0 else 0)
        b = y0 + H * (i + 1) / n - (gap * H / 2 if i < n - 1 else 0)
        cut = shape.intersection(box(x0 - 10, a, x1 + 10, b))
        geoms = getattr(cut, 'geoms', [cut])
        polys = []
        for g in geoms:
            if g.is_empty or g.geom_type != 'Polygon' or g.area < 1e-6 * H * H:
                continue
            g = g.simplify(H * 0.0012)
            ext = list(g.exterior.coords)[:-1]
            if Polygon(ext).exterior.is_ccw is False:
                ext = ext[::-1]
            polys.append([round(v, 5) for p in ext for v in ((p[0] - cx) / H, (p[1] - y0) / H - 0.5)])
        res.append({'y0': round((a - y0) / H - 0.5, 5), 'y1': round((b - y0) / H - 0.5, 5), 'polys': polys})
    return res


data = {'w': round((x1 - x0) / H, 5), 'full': bands(14, 0.012), 'lite': bands(9, 0.016)}
(out / 's.json').write_text(json.dumps(data, separators=(',', ':')))
print('s.json', (out / 's.json').stat().st_size, 'bytes')

# work: the user's own sites, as SHIFT's case studies
covers = root / 'site' / 'public' / 'covers'
for n in ['pelagic', 'prism', 'mochi', 'heat', 'otherworld', 'underground']:
    im = Image.open(covers / f'{n}.webp').convert('RGB')
    im.save(out / 'work' / f'{n}.webp', quality=86, method=6)
    im.resize((960, 600), Image.LANCZOS).save(out / 'work' / f'{n}-s.webp', quality=82, method=6)
print('work done')
