# Web assets for site/public/pop: popsicles (2 sizes), ingredient pieces, and
# pre-blurred copies of every piece for the out-of-focus foreground layer.
import numpy as np, os
from PIL import Image
from scipy.ndimage import gaussian_filter
src, out = 'art/pop/cut', 'site/public/pop'
os.makedirs(out, exist_ok=True)
def save(im, path, q=86):
    im.save(path, 'WEBP', quality=q, alpha_quality=90, method=6)
def blur(im, r):
    pad = int(r * 3)
    a = np.zeros((im.height + 2 * pad, im.width + 2 * pad, 4), np.float32)
    a[pad:-pad, pad:-pad] = np.asarray(im, np.float32) / 255
    al = a[..., 3:4]; rgb = a[..., :3] * al
    rgb = np.stack([gaussian_filter(rgb[..., c], r) for c in range(3)], -1)
    al = gaussian_filter(al[..., 0], r)[..., None]
    rgb = np.where(al > 1e-4, rgb / np.maximum(al, 1e-4), 0)
    return Image.fromarray((np.concatenate([rgb, al], -1).clip(0, 1) * 255).astype(np.uint8), 'RGBA')
for f in ['pistachio', 'strawberry', 'mango', 'chocolate']:
    p = Image.open(f'{src}/{f}_pop.png').convert('RGBA')
    for h, tag in [(1500, ''), (900, '-s')]:
        save(p.resize((round(p.width * h / p.height), h), Image.LANCZOS), f'{out}/{f}{tag}.webp')
    for i in range(1, 7):
        im = Image.open(f'{src}/{f}_i{i}.png').convert('RGBA')
        k = 520 / max(im.size); im = im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS)
        save(im, f'{out}/{f}-{i}.webp')
        b = blur(im.resize((im.width // 2, im.height // 2), Image.LANCZOS), 7)
        save(b, f'{out}/{f}-{i}-b.webp', 80)
print(sorted(os.listdir(out)))
