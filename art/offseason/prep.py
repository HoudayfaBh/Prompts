"""Cut the generated sheets into sprites and compress everything for the site.

    python prep.py   (venv with numpy, scipy, pillow)
-> site/public/offseason/img/*.webp and site/offseason/sprites.json
"""
import json
from pathlib import Path as P

import numpy as np
from PIL import Image
from scipy import ndimage

HERE = P(__file__).resolve().parent
GEN = HERE / 'gen'
OUT = HERE.parent.parent / 'site' / 'public' / 'offseason' / 'img'
OUT.mkdir(parents=True, exist_ok=True)
meta = {}


def save(im, name, q=82):
    im.save(OUT / f'{name}.webp', 'WEBP', quality=q, method=6)


def parts(path, min_area, merge=6):
    """Connected pieces of a transparent sheet (pieces closer than `merge` px are one)."""
    im = Image.open(path).convert('RGBA')
    a = np.asarray(im)[..., 3] > 24
    lab, n = ndimage.label(ndimage.binary_dilation(a, iterations=merge))
    out = []
    for i, sl in enumerate(ndimage.find_objects(lab)):
        h, w = sl[0].stop - sl[0].start, sl[1].stop - sl[1].start
        if (lab[sl] == i + 1).sum() < min_area:
            continue
        out.append((sl, im))
    return out, im.size


# 1. Motion study: 8 phases in a 4x2 grid. Keep each figure's box in its cell,
# so the feet (ground) and the head heights stay true across phases.
figs, (W, H) = parts(GEN / 'study.png', 20000, merge=10)
cw, ch = W / 4, H / 2
phases = []
for sl, im in figs:
    y0, y1, x0, x1 = sl[0].start, sl[0].stop, sl[1].start, sl[1].stop
    cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
    col, row = int(cx // cw), int(cy // ch)
    phases.append((row * 4 + col, x0 - col * cw, y0 - row * ch, x1 - x0, y1 - y0, sl, im))
phases.sort()
assert len(phases) == 8, len(phases)
# ground = lowest foot among the grounded phases (1, 2, 6, 7, 8)
ground = max(p[2] + p[4] for p in phases if p[0] in (0, 1, 5, 6, 7))
study = []
for i, x, y, w, h, sl, im in phases:
    crop = im.crop((sl[1].start, sl[0].start, sl[1].stop, sl[0].stop))
    save(crop, f'study-{i + 1}', 86)
    # in units of the cell height (= the scale every figure shares)
    study.append({'x': round(x / ch, 4), 'y': round((y - ground) / ch, 4), 'w': round(w / ch, 4), 'h': round(h / ch, 4)})
meta['study'] = study

# 2. Single cut-outs
for name in ('hurdle', 'print'):
    im = Image.open(GEN / f'{name}.png').convert('RGBA')
    bb = im.getbbox()
    im = im.crop(bb)
    im.thumbnail(({'hurdle': 900, 'print': 1200}[name],) * 2, Image.LANCZOS)
    save(im, name, 86)
    meta[name] = {'w': im.width, 'h': im.height}

# 3. The kit: eight items laid out flat; name them by where they were prompted
# to lie (pairs, socks and spikes, come out as two pieces and are merged).
SPOTS = {'jacket': (.22, .27), 'crew': (.56, .28), 'beanie': (.83, .13), 'watch': (.84, .39),
         'shorts': (.18, .79), 'socks': (.41, .79), 'spikes': (.61, .77), 'pants': (.83, .76)}
items, (W, H) = parts(GEN / 'kit.png', 15000, merge=8)
groups = {}
for sl, im in items:
    x0, y0, x1, y1 = sl[1].start, sl[0].start, sl[1].stop, sl[0].stop
    c = ((x0 + x1) / 2 / W, (y0 + y1) / 2 / H)
    name = min(SPOTS, key=lambda k: (SPOTS[k][0] - c[0]) ** 2 + (SPOTS[k][1] - c[1]) ** 2)
    g = groups.setdefault(name, [x0, y0, x1, y1])
    groups[name] = [min(g[0], x0), min(g[1], y0), max(g[2], x1), max(g[3], y1)]
assert sorted(groups) == sorted(SPOTS), groups.keys()
sheet = Image.open(GEN / 'kit.png').convert('RGBA')
kit = {}
for name, (x0, y0, x1, y1) in groups.items():
    crop = sheet.crop((x0, y0, x1, y1))
    crop.thumbnail((900, 900), Image.LANCZOS)
    save(crop, f'kit-{name}', 84)
    kit[name] = {'box': [round(x0 / W, 4), round(y0 / H, 4), round(x1 / W, 4), round(y1 / H, 4)], 'w': crop.width, 'h': crop.height}
meta['kit'] = kit
meta['kitAspect'] = W / H

# 4. Photographs
for name, size in (('bleachers', 1500), ('rope', 1500), ('fog', 1800), ('tape', 1300), ('bars', 1500), ('towel', 1500), ('pool', 1800)):
    im = Image.open(GEN / f'{name}.png').convert('RGB')
    im.thumbnail((size, size), Image.LANCZOS)
    save(im, name, 80)
    meta[name] = {'w': im.width, 'h': im.height}

(HERE.parent.parent / 'site' / 'offseason' / 'sprites.json').write_text(json.dumps(meta, indent=1))
print(json.dumps({k: v for k, v in meta.items() if k in ('study', 'kit')}, indent=0)[:2000])
