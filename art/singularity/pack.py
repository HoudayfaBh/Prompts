"""Cuts and compresses the generated pictures into what the site ships. python pack.py [name ...]"""
import os, sys
import numpy as np
from PIL import Image
from scipy import ndimage as nd
H = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(H, '../../site/public/singularity'); os.makedirs(OUT, exist_ok=True)
only = sys.argv[1:]
want = lambda n: not only or n in only
src = lambda n: Image.open(os.path.join(H, n + '.png')).convert('RGB')
arr = lambda n: np.asarray(src(n)).astype(np.float32)
gray = lambda a: a @ np.array([.299, .587, .114], np.float32)
def save(a, n, q=80, aq=92):
    im = a if isinstance(a, Image.Image) else Image.fromarray(np.clip(a, 0, 255).astype(np.uint8))
    im.save(os.path.join(OUT, n + '.webp'), quality=q, method=6, alpha_quality=aq); print(n, im.size, im.mode, os.path.getsize(os.path.join(OUT, n + '.webp')) // 1024, 'KB')
def fit(a, w): im = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)); return im.resize((w, round(im.height * w / im.width)), Image.LANCZOS)
def key(n, lift=1.0):
    """Takes the figure off its green ground: grey plus alpha."""
    a = arr(n); r, g, b = a[..., 0], a[..., 1], a[..., 2]; green = g - np.maximum(r, b)
    al = 1 - np.clip((green - 18) / 130, 0, 1); y = np.where(green > 8, np.maximum(r, b), gray(a)); al = np.clip((al - .07) / .93, 0, 1); e = np.zeros_like(al); e[10:-10, 10:-10] = 1; al = al * (e if n in ('other', 'within', 'debris', 'fall', 'moth') else 1); return np.clip(y * lift, 0, 255) * (al > 0), al * 255
def box(al, pad=8):
    ys, xs = np.where(al > 40); return slice(max(0, ys.min() - pad), ys.max() + pad), slice(max(0, xs.min() - pad), xs.max() + pad)
def cut(y, al, w): return Image.merge('LA', [fit(y, w), fit(al, w)]).convert('RGBA')
def seam(a, ax, n):
    """Makes an edge meet the opposite one by laying the last n pixels over the first."""
    a = np.moveaxis(a, ax, 0); t = np.linspace(0, 1, n)[:, None]; out = a[:-n].copy(); out[:n] = np.maximum(a[:n] * np.clip(t * 2, 0, 1), a[-n:] * np.clip(2 - t * 2, 0, 1)); return np.moveaxis(out, 0, ax)

if want('script'):
    a = np.clip((gray(arr('script')) - 46) * 1.3, 0, 255); a = seam(a, 1, 36); a = seam(a, 0, 4)
    im = Image.fromarray(a.astype(np.uint8)).resize((3072, 1728), Image.LANCZOS); save(im, 'script', 62); save(im.resize((1536, 864), Image.LANCZOS), 'script-s', 60)
if want('diagrams'):
    a = np.clip((gray(arr('diagrams')) - 40) * 1.35, 0, 255); a = seam(a, 1, 16); a = seam(a, 0, 8); save(Image.fromarray(a.astype(np.uint8)).resize((2048, 1536), Image.LANCZOS), 'diagrams', 64)
for n, w in (('observer', 620), ('chair', 620)):
    if want(n): y, al = key(n, 1.25); s = box(np.maximum(key('observer')[1], key('chair')[1])); save(cut(y[s], al[s], 1000), n, 82)
if want('fall'):
    y, al = key('fall', 1.35); lab, k = nd.label(al > 60); sizes = nd.sum(np.ones_like(al), lab, range(1, k + 1)); big = np.argsort(sizes)[::-1][:2] + 1
    for i in big:
        m = nd.binary_dilation(lab == i, iterations=3); ys, xs = np.where(m); s = (slice(ys.min() - 4, ys.max() + 4), slice(xs.min() - 4, xs.max() + 4)); n = 'faller' if ys.mean() < 1000 else 'loose'
        save(cut(y[s], (al * m)[s], 1200 if n == 'faller' else 560), n, 82)
for n in ('eye-open', 'eye-shut'):
    if want(n): a = gray(arr(n))[170:1100]; save(fit(a, 2200), n, 74)
if want('cyclone'):
    a = gray(arr('cyclone')); h, w = a.shape; v, u = np.mgrid[0:h, 0:w]; d = np.hypot((u / w - .5) / .5, (v / h - .5) / .5); e = np.clip((1.06 - d) / .5, 0, 1); e = e * e * (3 - 2 * e)
    al = np.clip((244 - a) * 1.12, 0, 255) * e; save(Image.merge('LA', [Image.new('L', (1400, round(1400 * h / w)), 11), fit(al, 1400)]).convert('RGBA'), 'cyclone', 60, 70)
if want('things'):
    a = gray(arr('things')); a = np.clip((a - 8) * 255 / 247, 0, 255)
    for n, y, x in (('tea', 0, 0), ('moon', 0, 1), ('earth', 1, 0), ('sun', 1, 1)):
        q = a[y * 1024:(y + 1) * 1024, x * 1024:(x + 1) * 1024]; ys, xs = np.where(nd.binary_opening(q > 34, iterations=3)); cy, cx = (ys.min() + ys.max()) // 2, (xs.min() + xs.max()) // 2; r = max(ys.max() - ys.min(), xs.max() - xs.min()) // 2 + 14
        p = np.pad(q, 600); q = p[600 + cy - r:600 + cy + r, 600 + cx - r:600 + cx + r]; save(fit(q, 760), 'thing-' + n, 78)
if want('matter'):
    a = np.clip((gray(arr('matter')) - 8) * 1.06, 0, 255); ys = np.where((a > 40).sum(1) > 4)[0]; save(Image.fromarray(a[max(0, ys.min() - 30):ys.max() + 30].astype(np.uint8)), 'matter', 78)
if want('match'): save(fit(np.clip((gray(arr('match')) - 14) * 1.07, 0, 255), 1300), 'match', 78)
if want('paper'): save(fit(np.clip((gray(arr('paper')) - 8) * 1.05, 0, 255)[280:1730, 300:1750], 1400), 'paper', 78)

# second edition
def blend(a, ax, n):
    """Makes an edge run into the opposite one by dissolving the last n pixels into the first."""
    a = np.moveaxis(a, ax, 0); t = np.linspace(0, 1, n)[:, None]; out = a[:-n].copy(); out[:n] = a[:n] * t + a[-n:] * (1 - t); return np.moveaxis(out, 0, ax)
for n in ('other', 'within'):
    if want(n):
        y, al = key(n, 1.12 if n == 'other' else 1.05)
        if n == 'within':
            # The church window beside the clock becomes open night, taken from the hem of the coat.
            from PIL import ImageDraw
            m = Image.new('L', (700, 1600), 0); d = ImageDraw.Draw(m); d.polygon([(355, 232), (395, 250), (428, 300), (440, 350), (438, 396), (395, 430), (340, 482), (300, 470), (262, 440), (262, 350), (285, 285), (318, 252)], fill=255); d.ellipse((158, 418, 328, 588), fill=0)
            m = np.asarray(m.filter(__import__('PIL.ImageFilter', fromlist=['x']).GaussianBlur(3))).astype(np.float32) / 255
            p = np.asarray(Image.fromarray(y[1300 + 1140:1300 + 1400, 1200 + 480:1200 + 630].astype(np.uint8)).resize((190, 270), Image.LANCZOS)).astype(np.float32); f = np.zeros((1600, 700), np.float32); f[225:495, 256:446] = p; b = y[1300:2900, 1200:1900]; y[1300:2900, 1200:1900] = b * (1 - m) + f * m
        save(cut(y, al, 1800), n, 80); save(cut(y, al, 900), n + '-s', 78)
if want('moth'): y, al = key('moth', 1.0); save(cut(y, al, 2560), 'moth', 80); save(cut(y, al, 1200), 'moth-s', 76)
if want('debris'): y, al = key('debris', 1.2); save(cut(y, al, 1536), 'debris', 80)
if want('hand'): y, al = key('hand', 1.1); s_ = box(al, 0); save(cut(y[s_], al[s_], 1100), 'hand', 80)
if want('wall'): a = arr('wall'); a = np.clip((a[..., 1] - 10) * 1.04, 0, 255); a = blend(blend(a, 1, 420), 0, 260); im = fit(a, 3072); save(im, 'wall', 66); save(fit(a, 1536), 'wall-s', 62)
if want('fall'):
    im = Image.open(os.path.join(OUT, 'faller.webp')).convert('RGBA'); a = np.asarray(im).astype(np.float32); g = a[..., 0] / 255; r = np.stack([255 * np.minimum(1, g * 1.25) ** .62, 96 * g ** 1.0, 58 * g ** 1.2, a[..., 3]], -1); save(Image.fromarray(np.clip(r, 0, 255).astype(np.uint8), 'RGBA').resize((800, round(800 * im.height / im.width)), Image.LANCZOS), 'faller-red', 78)
