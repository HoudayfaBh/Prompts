# Split an engraving (black ink + one magenta wash on white) into ink and tint,
# then bake page-ready images in the INVASION palette.
#   python split.py            -> all specimens + plates into site/public/invasion
import sys, os
import numpy as np
from PIL import Image
from scipy import ndimage as ndi
import cv2

HERE = os.path.dirname(os.path.abspath(__file__))
GEN = os.path.join(HERE, 'gen')
OUT = os.path.join(HERE, '..', '..', 'site', 'public', 'invasion')
os.makedirs(OUT, exist_ok=True)

PAPER = np.array([236, 231, 220]) / 255.0   # bone herbarium paper
INK = np.array([22, 19, 16]) / 255.0
MAG = np.array([226, 23, 125]) / 255.0      # loosestrife magenta
M = np.array([224, 23, 125]) / 255.0        # the wash we asked the model for


def split(rgb):
    """rgb float 0..1 -> ink (0..1), tint (0..1). Model: rgb = (1-ink) * (1 - t*(1-M))."""
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    q = np.clip(g / np.maximum(r, 1e-3), 0, 1)
    t = np.clip((1 - q) / ((1 - M[1]) - (1 - M[0]) * q), 0, 1)
    # tint is unreliable where the ink is dark; spread it from the lit neighbours
    lit = r > 0.18
    tw = np.where(lit, t, 0.0)
    w = ndi.gaussian_filter(lit.astype(float), 3)
    tf = ndi.gaussian_filter(tw, 3) / np.maximum(w, 1e-3)
    t = np.where(lit, t, np.clip(tf, 0, 1))
    t = np.where(t < 0.12, 0, np.clip((t - 0.12) / 0.75, 0, 1))
    ink = 1 - np.clip(r / np.maximum(1 - (1 - M[0]) * t, 1e-3), 0, 1)
    ink = np.clip((ink - 0.04) / 0.9, 0, 1)
    return ink, t


def silhouette(ink, tint, close=9, grow=5):
    m = (ink > 0.22) | (tint > 0.3)
    m = ndi.binary_closing(m, iterations=close)
    m = ndi.binary_fill_holes(m)
    # keep the big pieces only (drop stray specks)
    lab, n = ndi.label(m)
    if n:
        sizes = ndi.sum(m, lab, range(1, n + 1))
        keep = np.zeros(n + 1, bool); keep[1:] = sizes > sizes.max() * 0.002
        m = keep[lab]
    m = ndi.binary_dilation(m, iterations=grow)
    a = ndi.gaussian_filter(m.astype(float), 1.2)
    return np.clip(a, 0, 1)


def bake(ink, tint, alpha, paper=PAPER):
    col = paper * (1 - tint[..., None]) + MAG * tint[..., None]
    col = col * (1 - ink[..., None]) + INK * ink[..., None]
    rgba = np.dstack([col, alpha])
    return Image.fromarray((np.clip(rgba, 0, 1) * 255 + 0.5).astype(np.uint8), 'RGBA')


def crop_box(alpha, pad=8):
    ys, xs = np.where(alpha > 0.02)
    return max(0, xs.min() - pad), max(0, ys.min() - pad), min(alpha.shape[1], xs.max() + pad), min(alpha.shape[0], ys.max() + pad)


def load(name):
    return np.asarray(Image.open(os.path.join(GEN, name + '.png')).convert('RGB')).astype(np.float32) / 255.0


def specimen(name, scale=1.0, box=None):
    rgb = load(name)
    ink, tint = split(rgb)
    sil = silhouette(ink, tint)
    loose = np.clip(np.maximum(ink, tint * 0.98), 0, 1)
    x0, y0, x1, y1 = box or crop_box(sil)
    sl = (slice(y0, y1), slice(x0, x1))
    out = {}
    for kind, a in (('cut', sil), ('ink', loose)):
        im = bake(ink[sl], tint[sl], a[sl])
        if scale != 1: im = im.resize((round(im.width * scale), round(im.height * scale)), Image.LANCZOS)
        p = os.path.join(OUT, f'{name}_{kind}.webp')
        im.save(p, 'WEBP', quality=90, method=6, alpha_quality=95)
        out[kind] = (im.size, os.path.getsize(p) // 1024)
    print(name, 'box', (x0, y0, x1, y1), out)
    return (x0, y0, x1, y1)


def plates():
    a = load('native'); b = load('smothered')
    ia, _ = split(a); ib, tb = split(b)
    # registration check
    ga = cv2.GaussianBlur((1 - ia).astype(np.float32), (0, 0), 3); gb = cv2.GaussianBlur((1 - np.maximum(ib, tb)).astype(np.float32), (0, 0), 3)
    print('phase shift native->smothered', cv2.phaseCorrelate(ga, gb))
    H, W = ia.shape
    # where the kudzu changed the picture, blurred: this is where the growth happens
    diff = np.clip(np.abs(ib - ia) * 0.6 + tb, 0, 1)
    d = ndi.gaussian_filter(diff, 18); d = d / d.max()
    yy = np.linspace(0, 1, H)[:, None] * np.ones((1, W))
    rng = np.random.default_rng(7)
    n = ndi.gaussian_filter(rng.random((H // 4, W // 4)), 3); n = cv2.resize(n, (W, H)); n = (n - n.min()) / (n.max() - n.min())
    n2 = ndi.gaussian_filter(rng.random((H // 2, W // 2)), 1.2); n2 = cv2.resize(n2, (W, H)); n2 = (n2 - n2.min()) / (n2.max() - n2.min())
    # grows from the ground up and from the densest cover outwards; unchanged sky last
    t = 0.55 * (1 - yy) + 0.35 * (1 - d) + 0.22 * n + 0.08 * n2
    t = (t - t.min()) / (t.max() - t.min())
    Image.fromarray((t * 255).astype(np.uint8), 'L').save(os.path.join(OUT, 'plate_t.jpg'), quality=92)
    pack = np.dstack([ia, ib, tb])
    Image.fromarray((pack * 255 + 0.5).astype(np.uint8), 'RGB').save(os.path.join(OUT, 'plate.png'), optimize=True)
    print('plate', os.path.getsize(os.path.join(OUT, 'plate.png')) // 1024, 'KB')
    # quick look
    bake(ib, tb, np.ones_like(ib)).convert('RGB').resize((W // 3, H // 3)).save(os.path.join(HERE, 'look_smothered.jpg'))
    Image.fromarray((t * 255).astype(np.uint8)).resize((W // 3, H // 3)).save(os.path.join(HERE, 'look_t.jpg'))


def leaves():
    rgb = load('leaves')
    ink, tint = split(rgb)
    sil = silhouette(ink, tint, close=3, grow=2)
    lab, n = ndi.label(sil > 0.5)
    objs = ndi.find_objects(lab)
    big = sorted([(ndi.sum(sil > 0.5, lab, i + 1), i) for i in range(n)], reverse=True)[:6]
    cells = []
    for _, i in sorted(big, key=lambda z: (objs[z[1]][0].start // 300, objs[z[1]][1].start)):
        ys, xs = objs[i]
        m = (lab[ys, xs] == i + 1)
        a = ndi.gaussian_filter(ndi.binary_dilation(m, iterations=2).astype(float), 1.0) * (sil[ys, xs])
        im = bake(ink[ys, xs], tint[ys, xs], a)
        s = 220 / max(im.size)
        cells.append(im.resize((round(im.width * s), round(im.height * s)), Image.LANCZOS))
    atlas = Image.new('RGBA', (256 * 3, 256 * 2), (0, 0, 0, 0))
    for k, im in enumerate(cells):
        atlas.paste(im, ((k % 3) * 256 + (256 - im.width) // 2, (k // 3) * 256 + (256 - im.height) // 2), im)
    atlas.save(os.path.join(OUT, 'leaves.png'), optimize=True)
    print('leaves', len(cells))


def wings():
    # registered parts of the lanternfly: same canvas, so hinges line up
    for n in ['lf_body', 'lf_fore', 'lf_hind']:
        rgb = load(n)
        ink, tint = split(rgb)
        sil = silhouette(ink, tint, close=4, grow=3)
        im = bake(ink, tint, sil)
        im = im.resize((round(im.width * 0.72), round(im.height * 0.72)), Image.LANCZOS)
        a = np.asarray(im)[..., 3]
        ys, xs = np.where(a > 20)
        print(n, im.size, 'bbox', xs.min(), ys.min(), xs.max(), ys.max())
        im.save(os.path.join(OUT, n + '.webp'), 'WEBP', quality=90, method=6, alpha_quality=95)


if __name__ == '__main__':
    what = sys.argv[1:] or ['specimens', 'plates', 'leaves', 'wings']
    if 'leaves' in what: leaves()
    if 'wings' in what: wings()
    if 'specimens' in what:
        for n in ['knotweed', 'kudzu', 'hyacinth', 'loosestrife', 'hornet', 'lanternfly']:
            specimen(n)
    if 'plates' in what:
        plates()
