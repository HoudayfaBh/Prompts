# Parallax layers for the windows: crop to the content, make them loop sideways, premultiply alpha, write webp.
from PIL import Image
import numpy as np
out = '../../site/public/linea/'
spec = {'mid-north': (0.25, 2560), 'mid-south': (0.25, 2560), 'near-north': (0.45, 2048), 'near-south': (0.45, 2048)}
for n, (top, width) in spec.items():
    a = np.asarray(Image.open(f'{n}.png').convert('RGBA')).astype(np.float32) / 255
    h, w, _ = a.shape
    a = a[int(h * top):]
    a[..., :3] *= a[..., 3:4]                       # premultiply
    o = int(w * 0.18)
    t = np.linspace(0, 1, o)[None, :, None]; t = t * t * (3 - 2 * t)
    head = a[:, :o] * t + a[:, w - o:] * (1 - t)
    loop = np.concatenate([head, a[:, o:w - o]], axis=1)
    im = Image.fromarray((loop.clip(0, 1) * 255).astype(np.uint8), 'RGBA')
    hh = round(im.height * width / im.width)
    big = im.resize((width, hh), Image.LANCZOS)
    big.save(f'{out}{n}.webp', quality=86, method=6, exact=True)
    big.resize((width // 2, hh // 2), Image.LANCZOS).save(f'{out}{n}-s.webp', quality=84, method=6, exact=True)
    print(n, big.size, 'span ratio w/h', round(big.width / big.height, 3))
