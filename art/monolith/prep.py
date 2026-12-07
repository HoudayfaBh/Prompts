# Turns the generated concrete photographs into tileable material maps, and trims the scale figures.
#   mat.webp  R smooth concrete, G board-marked concrete, B slow clouding   (all as tone around mid grey)
#   nor.webp  R,G slope of the smooth concrete, B vertical slope of the boards
import json, numpy as np
from PIL import Image
from scipy import ndimage as nd
OUT = '../../site/public/monolith/'
N = 2048

def lum(path):
    a = np.asarray(Image.open(path).convert('RGB')).astype(np.float32) / 255
    return a @ np.array([0.299, 0.587, 0.114], np.float32)

def flatten(l, sigma):                       # take out slow unevenness so a repeat does not show
    return l - nd.gaussian_filter(l, sigma, mode='wrap') + l.mean()

def seam(l, band, axis):                     # cross-fade the two ends of an axis into each other
    l = np.roll(l, l.shape[axis] // 2, axis)
    n = l.shape[axis]; mid = n // 2
    idx = [slice(None)] * 2
    out = l.copy()
    for k in range(-band, band):
        t = (k + band) / (2 * band)          # 0..1 across the seam
        w = 0.5 - 0.5 * np.cos(np.pi * t)
        idx_a = list(idx); idx_a[axis] = (mid - band - (band - k)) % n if False else (mid + k)
        src1 = list(idx); src1[axis] = (mid + k - 2 * band) % n
        src2 = list(idx); src2[axis] = (mid + k + 2 * band) % n
        a = np.take(l, (mid + k - 2 * band) % n, axis=axis) if False else None
    return out

def tile_blend(l, band):
    """Make l tile in both axes: blend each edge band with the opposite edge's continuation."""
    h, w = l.shape
    out = l.copy()
    ramp = (0.5 - 0.5 * np.cos(np.pi * (np.arange(band) + 0.5) / band)).astype(np.float32)   # 0 -> 1
    # horizontal: columns [0, band) are mixed with what lies just past the right edge (wrapping content mirrored about the edge)
    left = l[:, :band]; right = l[:, w - band:]
    out[:, :band] = left * ramp + right[:, ::-1] * (1 - ramp) * 0 + (1 - ramp) * np.roll(l, band, axis=1)[:, :band]
    l2 = out.copy()
    top = l2[:band]
    out[:band] = top * ramp[:, None] + (1 - ramp[:, None]) * np.roll(l2, band, axis=0)[:band]
    return out

def to_tile(l, band=160):
    # crop band px off the right/bottom after blending them into the left/top: the result wraps exactly
    h, w = l.shape
    ramp = (0.5 - 0.5 * np.cos(np.pi * (np.arange(band) + 0.5) / band)).astype(np.float32)
    a = l.copy()
    a[:, :band] = l[:, :band] * ramp + l[:, w - band:] * (1 - ramp)
    a = a[:, : w - band]
    b = a.copy()
    b[:band] = a[:band] * ramp[:, None] + a[h - band:] * (1 - ramp[:, None])
    return b[: h - band]

def norm(l, gain):
    l = (l - l.mean()) / (l.std() + 1e-6)
    return np.clip(0.5 + l * gain, 0, 1)

def resize(a, n=N):
    return np.asarray(Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8)).resize((n, n), Image.LANCZOS)).astype(np.float32) / 255

# --- smooth concrete
s = to_tile(flatten(lum('gen/con_smooth.png'), 90))
s = resize(norm(s, 0.17))

# --- boards: crop a whole number of planks so the ridges meet, then blend only along the planks
b = lum('gen/con_board.png')
prof = b.mean(axis=1); prof = prof - nd.gaussian_filter1d(prof, 40)
peaks = [i for i in range(2, len(prof) - 2) if prof[i] > 0.012 and prof[i] == prof[max(0, i - 30): i + 31].max()]
gaps = np.diff(peaks); period = float(np.median(gaps))
print('ridges', len(peaks), 'period', period, 'first', peaks[:4])
y0 = int(peaks[0] + period / 2); count = int((len(b) - y0 - 8) // period); y1 = int(round(y0 + count * period))
b = b[y0:y1]
print('planks kept', count, 'rows', b.shape)
b = flatten(b, 90)
ramp = (0.5 - 0.5 * np.cos(np.pi * (np.arange(160) + 0.5) / 160)).astype(np.float32)
bb = b.copy(); bb[:, :160] = b[:, :160] * ramp + b[:, -160:] * (1 - ramp); b = bb[:, :-160]
v = 24; r2 = (0.5 - 0.5 * np.cos(np.pi * (np.arange(v) + 0.5) / v)).astype(np.float32)
bb = b.copy(); bb[:v] = b[:v] * r2[:, None] + b[-v:] * (1 - r2[:, None]); b = bb[:-v] if False else bb
b = resize(norm(b, 0.19))
PLANKS = count

# --- slow clouding: tileable noise
rng = np.random.default_rng(7)
c = np.zeros((N, N), np.float32)
for f, a in ((3, 1.0), (6, 0.6), (12, 0.35), (24, 0.2)):
    g = rng.standard_normal((f, f)).astype(np.float32)
    g = np.asarray(Image.fromarray(g, mode='F').resize((N, N), Image.BICUBIC))
    c += a * nd.gaussian_filter(np.tile(g, (3, 3)), N / f / 3, mode='wrap')[N: 2 * N, N: 2 * N]
c = norm(c, 0.2)

Image.fromarray((np.dstack([s, b, c]) * 255).astype(np.uint8)).save(OUT + 'mat.webp', quality=84, method=6)

def slope(h, axis, k):
    d = (np.roll(h, -1, axis) - np.roll(h, 1, axis)) * k
    return np.clip(0.5 + d, 0, 1)
sh = nd.gaussian_filter(s, 2.2, mode='wrap'); bh = nd.gaussian_filter(b, 1.8, mode='wrap')
nm = Image.fromarray((np.dstack([slope(sh, 1, 9), slope(sh, 0, 9), slope(bh, 0, 8)]) * 255).astype(np.uint8)).resize((1024, 1024), Image.LANCZOS)
nm.save(OUT + 'nor.webp', quality=86, method=6)

# --- the scale figures
meta = {'planks': PLANKS}
for name in ('man_back', 'man_walk'):
    im = Image.open(f'gen/{name}.png').convert('RGBA')
    a = np.asarray(im)[..., 3]
    ys, xs = np.where(a > 24)
    im = im.crop((xs.min() - 6, ys.min() - 6, xs.max() + 7, ys.max() + 3))
    h = 640; w = round(im.width * h / im.height)
    im = im.resize((w, h), Image.LANCZOS)
    im.save(OUT + name.replace('_', '-') + '.webp', quality=90, method=6)
    meta[name.replace('man_', '')] = round(w / h, 4)
json.dump(meta, open('prep.json', 'w')); print(meta)
