"""Cut and compress the generated pictures into what the site ships. python pack.py"""
import json
import numpy as np
from PIL import Image
from pathlib import Path

OUT = Path(__file__).resolve().parents[2] / 'site/public/pigment/img'
OUT.mkdir(parents=True, exist_ok=True)
info = {}

def save(name, im, full, small, q=84):
    for suffix, w in (('', full), ('-s', small)):
        x = im if im.width <= w else im.resize((w, round(im.height * w / im.width)), Image.LANCZOS)
        x.save(OUT / f'{name}{suffix}.webp', 'WEBP', quality=q, method=6)
    info[name] = {'w': im.width, 'h': im.height}

def trim(im, pad=6):
    a = np.asarray(im)[:, :, 3]; ys, xs = np.where(a > 20)
    return im.crop((max(xs.min() - pad, 0), max(ys.min() - pad, 0), min(xs.max() + pad + 1, im.width), min(ys.max() + pad + 1, im.height)))

o = lambda n: Image.open(f'{n}.png')
save('hero', o('hero-man').convert('RGB'), 2480, 1240, 88)
save('palette', trim(o('palette')), 1800, 1000, 86)
for n in ('valley', 'cave', 'furnace'): save(n, o(n).convert('RGB'), 2560, 1440)
for n in ('macro', 'grains'): save(n, o(n).convert('RGB'), 1600, 1024)
save('paper', o('paper').convert('RGB'), 1920, 1200)
save('lapis', trim(o('lapis')), 1500, 800)
save('powder', trim(o('powder')), 1200, 700)
save('cactus', trim(o('cactus')), 1500, 900)
save('vial', trim(o('vial')), 800, 500)
save('jars', trim(o('jars')), 1600, 900, 80)
save('murex', trim(o('murex')), 160, 160, 90)
m = trim(o('muller')); m.thumbnail((220, 220), Image.LANCZOS); m.save(OUT / 'muller.webp', 'WEBP', quality=90)

# The crucible pair: same crop for both, so they stay registered.
raw, blue = np.asarray(o('crucible-raw').convert('RGB')).astype(float), np.asarray(o('crucible-blue').convert('RGB')).astype(float)
lum = raw.max(2); ys, xs = np.where(lum > 30); box = (xs.min() - 20, ys.min() - 20, xs.max() + 21, ys.max() + 21)
print('crucible box', box, 'mean abs diff outside contents', np.abs(raw - blue)[lum < 30].mean().round(2))
for n, a in (('crucible-raw', raw), ('crucible-blue', blue)): save(n, Image.fromarray(a.astype(np.uint8)).crop(box), 1200, 720)

# The hand: black on white -> white with alpha.
h = 255 - np.asarray(o('hand').convert('L')); ys, xs = np.where(h > 128)
h = h[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
img = Image.fromarray(np.dstack([np.full_like(h, 255)] * 3 + [h])); img.thumbnail((512, 512), Image.LANCZOS); img.save(OUT / 'hand.png')

# Six brushstrokes: luminance becomes alpha, cut by connected boxes in a 3 x 2 grid.
s = np.asarray(o('strokes').convert('L')); H, W = s.shape
for i in range(6):
    c, r = i % 3, i // 3; cell = s[r * H // 2:(r + 1) * H // 2, c * W // 3:(c + 1) * W // 3]
    ys, xs = np.where(cell > 40); cell = cell[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
    img = Image.fromarray(np.dstack([np.full_like(cell, 255)] * 3 + [cell])); img.thumbnail((560, 560), Image.LANCZOS)
    img.save(OUT / f'stroke{i + 1}.webp', 'WEBP', quality=80)
(OUT / 'sizes.json').write_text(json.dumps(info))
print(json.dumps(info))
