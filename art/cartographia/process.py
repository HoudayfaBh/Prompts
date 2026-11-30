"""Turns each engraving into the two files the page draws with.

  name.webp       luma = ink, alpha = the moment that bit of ink is cut (0..1).
                  A front runs quickly along the lines and slowly over bare paper,
                  so thresholding it makes the plate engrave itself, stroke by stroke.
  name-wash.webp  the flat colour plate, filled in underneath the ink, alpha = silhouette.

Run from this folder: python process.py [name ...]
Needs numpy scipy pillow opencv-python-headless scikit-image. Also writes sprites.json.
"""
import json, os, sys
import cv2, numpy as np
from PIL import Image
from scipy import ndimage as nd
from skimage.graph import MCP_Geometric

OUT = '../../site/public/cartographia'
META = '../../site/cartographia/sprites.json'
os.makedirs(OUT, exist_ok=True)
# name: (longest side, kind, where the burin starts in x,y 0..1)
JOBS = dict(
    ship=(1500, 'cut', (.1, .95)), sun=(1300, 'cut', (.5, .5)), swell=(2048, 'strip', (0, .9)), crests=(2048, 'strip', (0, .9)),
    wave=(1800, 'cut', (.98, .98)), leviathan=(2048, 'cut', (.05, .5)), eye=(1800, 'full', (.5, .5)), deep=(2048, 'sheet', (0, .5)),
    boreas=(1600, 'cut', (.9, .1)), clouds=(2048, 'strip', (0, .1)), sky=(1800, 'invert', (.5, .5)), astrolabe=(1300, 'cut', (.5, 0)),
    alidade=(1100, 'cut', (.5, .5)), tools=(1700, 'sheet', (.5, 0)), lead=(700, 'cut', (.5, 0)), hand=(1500, 'cut', (.05, .05)),
    coast=(2048, 'cut', (0, 1)), headland=(1800, 'cut', (1, 1)), navigator=(1500, 'cut', (.5, 1)), birds=(1500, 'sheet', (.5, .5)),
    marks=(1800, 'sheet', (0, 1)), cartouche=(1400, 'cut', (.5, 0)))
FLAT = np.array([[255, 255, 255], [229, 69, 43], [240, 178, 60]], float)


def load(name):
    im = np.array(Image.open(f'{name}.png').convert('RGBA')).astype(np.float32)
    a = np.clip((im[..., 3] - 90) / 130, 0, 1)  # the generator leaves a faint halo; drop it
    return im[..., :3], a


def ranks(t, mask):
    v = t[mask]
    if not len(v): return np.zeros_like(t)
    q = np.quantile(v, np.linspace(0, 1, 256))
    return np.interp(t, q, np.linspace(0, 1, 256))


def cut_time(ink, seed, boxes=None):
    """When each pixel is engraved. Computed at a third of the size, along the lines."""
    h, w = ink.shape
    s = min(1, 720 / max(h, w))
    small = cv2.resize(ink, (max(2, round(w * s)), max(2, round(h * s))), interpolation=cv2.INTER_AREA)
    cost = 1 + 14 * (1 - np.clip(small * 1.6, 0, 1)) ** 2 + np.random.default_rng(4).random(small.shape) * .8
    H, W = small.shape
    T = np.zeros_like(small)
    for (x0, y0, x1, y1) in boxes or [(0, 0, 1, 1)]:
        a, b, c, d = int(y0 * H), max(int(y0 * H) + 2, int(np.ceil(y1 * H))), int(x0 * W), max(int(x0 * W) + 2, int(np.ceil(x1 * W)))
        sub, subink = cost[a:b, c:d], small[a:b, c:d]
        p = (min(sub.shape[0] - 1, int(seed[1] * sub.shape[0])), min(sub.shape[1] - 1, int(seed[0] * sub.shape[1])))
        t = MCP_Geometric(sub, fully_connected=True).find_costs([p])[0]
        T[a:b, c:d] = ranks(t, subink > .25)
    return np.clip(cv2.resize(T.astype(np.float32), (w, h), interpolation=cv2.INTER_CUBIC), 0, 1)


def flats(rgb, a):
    """Nearest flat colour for every pixel, grown under the ink from the pixels beside it."""
    lum = rgb.min(2) / 255
    chroma = rgb.max(2) - rgb.min(2)
    cls = np.argmin(((rgb[..., None, :] / np.maximum(rgb.max(2), 60)[..., None, None] * 255 - FLAT) ** 2).sum(-1), -1)
    cls[chroma < 60] = 0
    sure = ((rgb.max(2) > 185) & (a > .9))
    sure &= ~((cls == 0) & (chroma > 34))
    if sure.sum() < 50: return np.full(rgb.shape, 255.), lum
    i = nd.distance_transform_edt(~sure, return_distances=False, return_indices=True)
    cls = cls[i[0], i[1]]
    return FLAT[cls], lum


def ink_of(rgb, wash, a):
    # how far below its own flat colour a pixel is
    ref = np.maximum(wash.max(2), 1)
    d = 1 - rgb.max(2) / ref
    return np.clip((d - .18) / .5, 0, 1) * a


def quilt(rgba, frac=.14):
    """Cut the overlap along the least visible seam so the strip can repeat for ever."""
    h, w = rgba.shape[:2]
    n = int(w * frac)
    L, R = rgba[:, :n].astype(np.float32), rgba[:, -n:].astype(np.float32)
    e = np.abs(L - R).sum(2) + 1
    D = e.copy()
    for y in range(1, h):
        m = nd.minimum_filter1d(D[y - 1], 5)
        D[y] += m
    x = int(np.argmin(D[-1])); keep = np.zeros((h, n), np.float32)
    for y in range(h - 1, -1, -1):
        keep[y, x:] = 1
        if y:
            lo = max(0, x - 2); x = lo + int(np.argmin(D[y - 1, lo:x + 3]))
    keep = cv2.GaussianBlur(keep, (5, 5), 0)[..., None]
    body = rgba[:, :-n].copy()
    body[:, :n] = (R * (1 - keep) + L * keep).astype(body.dtype)
    return body


def trim(rgb, a, pad=6, sides='xy'):
    ys, xs = np.where(a > .35)
    y0, y1, x0, x1 = max(0, ys.min() - pad), min(a.shape[0], ys.max() + pad), max(0, xs.min() - pad), min(a.shape[1], xs.max() + pad)
    if 'x' not in sides: x0, x1 = 0, a.shape[1]
    return rgb[y0:y1, x0:x1], a[y0:y1, x0:x1]


def fit(x, side):
    h, w = x.shape[:2]; s = min(1, side / max(h, w))
    return cv2.resize(x, (round(w * s), round(h * s)), interpolation=cv2.INTER_AREA)


def boxes_of(a, want=None):
    lab, n = nd.label(nd.binary_dilation(a > .3, iterations=int(max(a.shape) * .006)))
    bs = [(s[1].start, s[0].start, s[1].stop, s[0].stop) for s in nd.find_objects(lab)]
    bs = [b for b in bs if (b[2] - b[0]) * (b[3] - b[1]) > a.size * .0012]
    H, W = a.shape
    bs.sort(key=lambda b: (round((b[1] + b[3]) / 2 / H * 6), b[0]))
    return [(b[0] / W, b[1] / H, b[2] / W, b[3] / H) for b in bs]


def run(name):
    side, kind, seed = JOBS[name]
    rgb, a = load(name)
    if kind == 'full': a = np.ones_like(a)
    if kind == 'invert': ink = rgb.max(2) / 255 * a; wash = np.full(rgb.shape, 255.)
    boxes = None
    if kind == 'strip':
        rgb, a = trim(rgb, a, 2, 'y')
        q = quilt(np.dstack([rgb, a * 255])); rgb, a = q[..., :3], q[..., 3] / 255
    elif kind in ('cut',): rgb, a = trim(rgb, a)
    if kind != 'invert':
        wash, _ = flats(rgb, a); ink = ink_of(rgb, wash, a)
    k = max(3, int(max(a.shape) / 190) | 1)
    sil = a if kind in ('full',) else cv2.morphologyEx(a, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (k, k)))
    if kind == 'invert': sil = a
    if name == 'cartouche': sil = np.maximum(sil, nd.binary_fill_holes(sil > .4).astype(np.float32))  # its panel is paper
    ink, sil, wash = fit(ink, side), fit(sil, side // 2), fit(wash.astype(np.float32), side // 2)
    if kind == 'sheet': boxes = boxes_of(fit(a, side))
    if kind == 'strip': t = cut_time(ink, seed)
    else: t = cut_time(ink, seed, boxes)
    T = (8 + t * 247).astype(np.uint8)
    g = (np.clip(ink, 0, 1) * 255).astype(np.uint8)
    Image.fromarray(np.dstack([g, g, g, T])).save(f'{OUT}/{name}.webp', quality=78, alpha_quality=60, method=6, exact=True)
    Image.fromarray(np.dstack([wash, sil * 255]).clip(0, 255).astype(np.uint8)).save(f'{OUT}/{name}-wash.webp', quality=70, alpha_quality=80, method=6, exact=True)
    print(name, ink.shape, len(boxes or []), os.path.getsize(f'{OUT}/{name}.webp') // 1024, 'K')
    m = json.load(open(META)) if os.path.exists(META) else {}
    m[name] = dict(a=round(ink.shape[1] / ink.shape[0], 4), **({'b': [[round(v, 4) for v in b] for b in boxes]} if boxes else {}))
    json.dump(m, open(META, 'w'), separators=(',', ':'))
    P = os.environ.get('PREVIEW')
    if P:
        W, H = ink.shape[1], ink.shape[0]
        ws = cv2.resize(wash, (W, H)); s = cv2.resize(sil, (W, H))[..., None]
        def view(th):
            m = (np.clip((th - t) * 30, 0, 1) * ink)[..., None]
            b = np.array([60, 140, 130.]); c = b * (1 - s) + ws * s
            return c * (1 - m) + 18 * m
        fs = [cv2.resize(view(x), (480, round(480 * H / W))) for x in (.3, .65, 1.1)]
        cv2.imwrite(f'{P}/{name}.jpg', np.hstack(fs)[..., ::-1])


if __name__ == '__main__':
    os.makedirs('../../site/cartographia', exist_ok=True)
    for n in sys.argv[1:] or JOBS:
        if os.path.exists(n + '.png'): run(n)
