"""Key the menu plates off cobalt, crop to the plate and save small WebPs. usage: menu.py <gen dir> <out dir>"""
import sys, os, numpy as np
from PIL import Image
sys.path.insert(0, os.path.dirname(__file__))
from key import key
gen, out = sys.argv[1:3]
for name, src in [('pastor', 'plate.png'), ('asada', 'menu/asada.png'), ('birria', 'menu/birria.png'), ('pescado', 'menu/pescado.png'), ('hongos', 'menu/hongos.png')]:
    rgba = key(np.asarray(Image.open(f'{gen}/{src}').convert('RGB')))
    a = rgba[..., 3]; ys, xs = np.where(a > .5)
    m = 12; y0, y1, x0, x1 = max(ys.min() - m, 0), ys.max() + m, max(xs.min() - m, 0), xs.max() + m
    im = Image.fromarray((rgba[y0:y1, x0:x1] * 255 + .5).astype(np.uint8))
    im.thumbnail((880, 880), Image.LANCZOS)
    im.save(f'{out}/{name}.webp', 'WEBP', quality=84, alpha_quality=90, method=6)
    print(name, im.size, os.path.getsize(f'{out}/{name}.webp') // 1024, 'KB')
