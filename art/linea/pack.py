# Makes each panorama loop sideways (the last 18% is crossfaded over the start) and writes webp for the site.
import sys
from PIL import Image
import numpy as np
out = '../../site/public/linea/'
for n in ['north-lake', 'north-mountain', 'south-lake', 'south-valley']:
    a = np.asarray(Image.open(f'{n}.png').convert('RGB')).astype(np.float32)
    h, w, _ = a.shape
    o = int(w * 0.18)
    t = np.linspace(0, 1, o)[None, :, None]
    t = t * t * (3 - 2 * t)
    head = a[:, :o] * t + a[:, w - o:] * (1 - t)
    loop = np.concatenate([head, a[:, o:w - o]], axis=1).clip(0, 255).astype(np.uint8)
    im = Image.fromarray(loop)
    im.save(f'{out}{n}.webp', quality=84, method=6)
    im.resize((im.width // 2, im.height // 2), Image.LANCZOS).save(f'{out}{n}-s.webp', quality=82, method=6)
    print(n, im.size)
