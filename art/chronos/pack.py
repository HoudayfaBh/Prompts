"""Cuts and compresses the generated pictures into what the site ships. python pack.py [name ...]"""
import os, sys, glob
import numpy as np
from PIL import Image
H = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(H, '../../site/public/chronos'); os.makedirs(OUT, exist_ok=True)
only = sys.argv[1:]
want = lambda n: (not only or n in only) and os.path.exists(os.path.join(H, n + '.png'))
src = lambda n: Image.open(os.path.join(H, n + '.png')).convert('RGB')
def save(im, n, q=82): im.save(os.path.join(OUT, n + '.webp'), quality=q, method=6); print(n, im.size, os.path.getsize(os.path.join(OUT, n + '.webp')) // 1024, 'KB')

if want('bird'):
    # Five birds, each cropped to the same box round its own eye, so that they can be laid over one another.
    im = src('bird'); a = np.asarray(im).astype(int).max(2); W, Ht = im.size
    rows = np.where((a > 26).sum(1) > 2)[0]; y0, y1 = rows[0], rows[-1]; band = a[int(Ht * .455):int(Ht * .50)].max(0); bx = []
    for g in (.2005, .3958, .5937, .7974, .9914):  # about where each bill ends
        g = int(g * W); x = min(W - 2, g + 40)
        while band[x] < 50 and x > g - 80: x -= 1
        bx.append(x)
    print('size', W, Ht, 'rows', y0, y1, 'bills', bx); boxw = int(W * .203)
    pad = int(W * .011); top, bot = max(0, y0 - 30), min(Ht, y1 + 30)
    for i, x in enumerate(bx):
        b = im.crop((int(x + pad - boxw), top, int(x + pad), bot)); n = np.asarray(b).astype(np.float32); n = np.clip((n - 9) * 255 / 246, 0, 255)
        # Anything that belongs to a neighbour is faded out at the sides.
        w = b.width; fx = np.clip(np.minimum(np.arange(w), w - 1 - np.arange(w)) / 10, 0, 1)[None, :, None]; n *= fx
        g = Image.fromarray(n.astype(np.uint8)).convert('L'); save(g, f'bird-{i}', 84)
    print('box', boxw, bot - top, 'aspect', boxw / (bot - top))
if want('maker'): save(src('maker').resize((1280, 1600), Image.LANCZOS), 'maker', 80)
if want('worn'): im = src('worn'); save(im.resize((2560, 1440), Image.LANCZOS), 'worn', 80); save(im.resize((1280, 720), Image.LANCZOS), 'worn-s', 78)
for n in ['loupe', 'cushion', 'tweezers', 'roll', 'mat', 'drivers']:
    if want(n): save(src(n).resize((900, 900), Image.LANCZOS), 'good-' + n, 80)
for f in sorted(glob.glob(os.path.join(H, 'strap-*.png'))):
    n = os.path.basename(f)[:-4]
    if want(n): save(src(n).resize((1500, 1000), Image.LANCZOS), n, 82)
