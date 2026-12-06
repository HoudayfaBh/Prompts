# NEGATIVE: web sizes of the twelve photographs.  python prep.py
import json, os
from PIL import Image, ImageOps
here = os.path.dirname(os.path.abspath(__file__))
out = os.path.join(here, '..', '..', 'site', 'public', 'negative')
keys = ['tide', 'stair', 'watch', 'road', 'sheet', 'horse', 'bake', 'pier', 'cross', 'bird', 'train', 'olive']
meta = {}
for k in keys:
    im = Image.open(os.path.join(here, 'gen', k + '.png')).convert('L')
    w, h = im.size
    meta[k] = round(w / h, 4)
    def save(suffix, long_side, q):
        s = long_side / max(w, h)
        r = im if s >= 1 else im.resize((round(w * s), round(h * s)), Image.LANCZOS)
        r.convert('RGB').save(os.path.join(out, k + suffix + '.webp'), quality=q, method=6)
    save('-l', 2240, 88)
    save('', 1400, 86)
    save('-s', 800, 84)
    t = ImageOps.fit(im, (132, 88), Image.LANCZOS, centering=(0.5, 0.42))
    t.convert('RGB').save(os.path.join(out, k + '-t.webp'), quality=80, method=6)
print(json.dumps(meta))
