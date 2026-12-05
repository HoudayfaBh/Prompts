"""Colours: which colours each design is made of, for the library's colour filter.

Reads each design's cover (site/public/covers/<slug>-800.webp) and writes
catalog/colors.json: the palette (key, name, swatch) and, per design, its
colours, strongest first. Run from the repo root: python3 scripts/colors.py
"""
import colorsys, json, os
from PIL import Image

# key, name, swatch. Hue colours are matched by hue; black, white and brown by tone.
PALETTE = [
    ('black', 'Black', '#121214'),
    ('white', 'White', '#efede8'),
    ('grey', 'Grey', '#8a8a8e'),
    ('red', 'Red', '#d93a2b'),
    ('orange', 'Orange', '#ee7a2a'),
    ('yellow', 'Yellow', '#e9c33f'),
    ('green', 'Green', '#3f9a4f'),
    ('teal', 'Teal', '#2aa5a1'),
    ('blue', 'Blue', '#2f6fd6'),
    ('purple', 'Purple', '#7c4fd0'),
    ('pink', 'Pink', '#e05b9c'),
    ('brown', 'Brown', '#8a5a36'),
]
HUES = [(15, 'red'), (40, 'orange'), (66, 'yellow'), (160, 'green'), (195, 'teal'), (255, 'blue'), (290, 'purple'), (340, 'pink'), (361, 'red')]

def colours(path):
    im = Image.open(path).convert('RGB')
    im.thumbnail((160, 160))
    px = list(im.getdata())
    n = len(px)
    share = {k: 0.0 for k, _, _ in PALETTE}
    lum = 0
    for r, g, b in px:
        h, s, v = colorsys.rgb_to_hsv(r / 255, g / 255, b / 255)
        lum += (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255
        if s > 0.24 and v > 0.2:
            deg = h * 360
            k = next(name for top, name in HUES if deg < top)
            if k in ('orange', 'red', 'yellow') and v < 0.5 and s < 0.85: k = 'brown'
            share[k] += s * v
        elif v < 0.17: share['black'] += 0.35
        elif v > 0.76 and s < 0.16: share['white'] += 0.6
        elif v > 0.32 and s < 0.16: share['grey'] += 0.3
    for k in share: share[k] /= n
    lum /= n
    ranked = sorted(share.items(), key=lambda kv: -kv[1])
    out = [k for k, x in ranked if x > (0.03 if k not in ('black', 'white', 'grey') else 0.1)][:3] or [ranked[0][0]]
    return out, {k: round(x, 3) for k, x in share.items() if x > 0.01}, round(lum, 2)

if __name__ == '__main__':
    import sys
    sys.path.insert(0, '.')
    covers = 'site/public/covers'
    designs = {}
    for f in sorted(os.listdir(covers)):
        if not f.endswith('-800.webp'): continue
        slug = f[:-9]
        cs, raw, lum = colours(f'{covers}/{f}')
        designs[slug] = cs
        print(f'{slug:22} {lum:4} {cs}  {raw}')
    json.dump({'palette': [{'key': k, 'name': n, 'hex': h} for k, n, h in PALETTE], 'designs': designs},
              open('catalog/colors.json', 'w'), indent=1)
