"""ALTITUDE: cut the generated stills down to what the page loads.

  figures   gen/m_<look>.png  ->  <look>.webp (+ -s)            the man, cropped to his outline plus a margin
  masks     gen/l_<look>.png  ->  <look>-map.webp (+ -s)        four garment distance fields in one opaque atlas
  products  gen/p_<look>_<n>.png -> <look>-<n>.webp (+ -s)      the piece on its own
  macros    gen/x_<look>_<n>.png -> <look>-<n>-x.webp (+ -s)    its fabric, close up
  site/altitude/art.json                                         sizes, body boxes, garment anchors and boxes

Run with the scratch venv (numpy, pillow, scipy, opencv): python prep.py [figures|products|macros]...
"""
import json, os, sys
import numpy as np
import cv2
from PIL import Image
from scipy import ndimage as ndi

HERE = os.path.dirname(os.path.abspath(__file__))
GEN = os.path.join(HERE, 'gen')
OUT = os.path.join(HERE, '..', '..', 'site', 'public', 'altitude')
ART = os.path.join(HERE, '..', '..', 'site', 'altitude', 'art.json')
os.makedirs(OUT, exist_ok=True)

LOOKS = ['treeline', 'ridge', 'glacier', 'summit']
PAD = 72            # margin round the figure, in source pixels: room for the outline and its rings
RANGE = 64.0        # distance-field reach in source pixels
# label colours painted by the map: garment 1..4, skin, background
PALETTE = np.array([[255, 0, 0], [0, 0, 255], [0, 255, 0], [255, 255, 0], [255, 255, 255], [0, 0, 0]], np.float32)

art = json.load(open(ART)) if os.path.exists(ART) else {}


def save(img, name, q=90, small=0.5):
    img.save(os.path.join(OUT, name + '.webp'), 'WEBP', quality=q, method=6, alpha_quality=100, exact=False)
    if small:
        s = img.resize((max(1, round(img.width * small)), max(1, round(img.height * small))), Image.LANCZOS)
        s.save(os.path.join(OUT, name + '-s.webp'), 'WEBP', quality=q - 4, method=6, alpha_quality=100)


def figures():
    for look in LOOKS:
        im = Image.open(os.path.join(GEN, f'm_{look}.png')).convert('RGBA')
        lab = Image.open(os.path.join(GEN, f'l_{look}.png')).convert('RGB').resize(im.size, Image.LANCZOS)
        a = np.asarray(im)
        alpha = a[..., 3]
        ys, xs = np.where(alpha > 96)
        x0, x1, y0, y1 = int(xs.min()), int(xs.max()) + 1, int(ys.min()), int(ys.max()) + 1
        # crop to the body box plus PAD, padding with nothing where the picture ends
        W, H = x1 - x0 + 2 * PAD, y1 - y0 + 2 * PAD
        fig = np.zeros((H, W, 4), np.uint8)
        lab_c = np.zeros((H, W, 3), np.uint8)
        sx0, sy0 = max(0, x0 - PAD), max(0, y0 - PAD)
        sx1, sy1 = min(a.shape[1], x1 + PAD), min(a.shape[0], y1 + PAD)
        dx, dy = sx0 - (x0 - PAD), sy0 - (y0 - PAD)
        fig[dy:dy + sy1 - sy0, dx:dx + sx1 - sx0] = a[sy0:sy1, sx0:sx1]
        lab_c[dy:dy + sy1 - sy0, dx:dx + sx1 - sx0] = np.asarray(lab)[sy0:sy1, sx0:sx1]
        alpha = fig[..., 3]
        solid = alpha > 127

        # 1. read the painted map
        d = ((lab_c[:, :, None, :].astype(np.float32) - PALETTE[None, None]) ** 2).sum(-1)
        cls = d.argmin(-1)                                   # 0..3 garments, 4 skin, 5 background
        # 2. keep only the sure core of every class, then let the photograph decide the seams
        markers = np.zeros((H, W), np.int32)
        k5 = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (11, 11))
        for c in range(5):
            core = cv2.erode(((cls == c) & solid).astype(np.uint8), k5)
            markers[core > 0] = c + 1
        markers[cv2.erode((alpha < 8).astype(np.uint8), k5) > 0] = 6
        rgb = cv2.cvtColor(fig[..., :3], cv2.COLOR_RGB2BGR)
        rgb = cv2.bilateralFilter(rgb, 7, 40, 5)
        cv2.watershed(rgb, markers)
        seg = markers.copy()
        seg[seg <= 0] = 0
        # watershed leaves 1px ridges (-1): give each to its commonest neighbour
        ridge = seg == 0
        if ridge.any():
            idx = ndi.distance_transform_edt(ridge, return_distances=False, return_indices=True)
            seg = seg[tuple(idx)]

        pieces, fields = [], []
        for c in range(4):
            m = ((seg == c + 1) & solid).astype(np.float32)
            m = cv2.GaussianBlur(m, (0, 0), 1.6) > 0.5       # take the stair-steps off
            # drop specks
            lbl, n = ndi.label(m)
            if n > 1:
                sizes = ndi.sum(m, lbl, range(1, n + 1))
                keep = [i + 1 for i, s in enumerate(sizes) if s > 0.012 * sizes.max()]
                m = np.isin(lbl, keep)
            inside = ndi.distance_transform_edt(m)
            outside = ndi.distance_transform_edt(~m)
            sd = inside - outside
            fields.append(np.clip(sd / RANGE, -1, 1) * 0.5 + 0.5)
            yy, xx = np.where(m)
            # anchor: the widest point of the garment, kept off the very edge of the body
            ay, ax = np.unravel_index(np.argmax(inside), inside.shape)
            # and the same on each half of the body, so a label on either side has a near point to aim at
            cx = (xx.min() + xx.max()) // 2 if False else W // 2
            half = {}
            for side, sl in (('l', slice(0, cx)), ('r', slice(cx, W))):
                part = inside[:, sl]
                if part.max() < 6:
                    half[side] = [round(float(ax) / W, 4), round(float(ay) / H, 4)]
                else:
                    py, px = np.unravel_index(np.argmax(part), part.shape)
                    half[side] = [round(float(px + sl.start) / W, 4), round(float(py) / H, 4)]
            pieces.append({
                'l': half['l'], 'r': half['r'],
                'anchor': [round(float(ax) / W, 4), round(float(ay) / H, 4)],
                'box': [round(float(xx.min()) / W, 4), round(float(yy.min()) / H, 4), round(float(xx.max() + 1) / W, 4), round(float(yy.max() + 1) / H, 4)],
                'area': round(float(m.sum()) / (W * H), 4),
            })
        body = ndi.distance_transform_edt(solid) - ndi.distance_transform_edt(~solid)
        body = np.clip(body / RANGE, -1, 1) * 0.5 + 0.5

        atlas = np.zeros((H, W * 2, 3), np.float32)
        atlas[:, :W, 0], atlas[:, :W, 1], atlas[:, :W, 2] = fields[0], fields[1], fields[2]
        atlas[:, W:, 0], atlas[:, W:, 1] = fields[3], body
        at = Image.fromarray((atlas * 255 + 0.5).astype(np.uint8))
        at = at.resize((W, H // 2), Image.LANCZOS)            # half size: a distance field upsamples cleanly
        at.save(os.path.join(OUT, f'{look}-map.webp'), 'WEBP', lossless=True, method=6)
        at.resize((W // 2, H // 4), Image.LANCZOS).save(os.path.join(OUT, f'{look}-map-s.webp'), 'WEBP', lossless=True, method=6)

        save(Image.fromarray(fig), look, q=92)
        art[look] = {
            'w': int(W), 'h': int(H),
            # the body inside the crop, as fractions: head top, soles, left, right
            'top': round(PAD / H, 4), 'sole': round((H - PAD) / H, 4), 'left': round(PAD / W, 4), 'right': round((W - PAD) / W, 4),
            'range': RANGE, 'pieces': pieces,
        }
        # a proof sheet to check the seams by eye
        tint = np.array([[255, 60, 40], [60, 90, 255], [40, 220, 90], [255, 220, 40]], np.float32)
        proof = fig[..., :3].astype(np.float32) * (alpha[..., None] / 255.0)
        for c in range(4):
            inm = fields[c] > 0.5
            edge = np.abs(fields[c] - 0.5) < (1.5 / RANGE / 2)
            proof[inm] = proof[inm] * 0.55 + tint[c] * 0.45
            proof[edge] = 255
        Image.fromarray(proof.astype(np.uint8)).save(os.path.join(GEN, f'proof_{look}.jpg'), quality=88)
        print(look, W, H, [p['anchor'] for p in pieces], [p['area'] for p in pieces])


def cutouts():
    for look in LOOKS:
        for n in range(1, 5):
            src = os.path.join(GEN, f'p_{look}_{n}.png')
            if not os.path.exists(src):
                print('missing', src); continue
            im = Image.open(src).convert('RGBA')
            a = np.asarray(im)[..., 3]
            ys, xs = np.where(a > 24)
            pad = 40
            box = (max(0, xs.min() - pad), max(0, ys.min() - pad), min(im.width, xs.max() + 1 + pad), min(im.height, ys.max() + 1 + pad))
            im = im.crop(box)
            k = min(1.0, 1500 / max(im.size))
            if k < 1: im = im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS)
            save(im, f'{look}-{n}', q=90)
            art.setdefault('products', {})[f'{look}-{n}'] = {'w': im.width, 'h': im.height}
            print('product', look, n, im.size)


def macros():
    for look in LOOKS:
        for n in range(1, 5):
            src = os.path.join(GEN, f'x_{look}_{n}.png')
            if not os.path.exists(src):
                print('missing', src); continue
            im = Image.open(src).convert('RGB').resize((1536, 1536), Image.LANCZOS)
            im.save(os.path.join(OUT, f'{look}-{n}-x.webp'), 'WEBP', quality=84, method=6)
            im.resize((768, 768), Image.LANCZOS).save(os.path.join(OUT, f'{look}-{n}-x-s.webp'), 'WEBP', quality=80, method=6)
            print('macro', look, n)


if __name__ == '__main__':
    what = sys.argv[1:] or ['figures', 'products', 'macros']
    if 'figures' in what: figures()
    if 'products' in what: cutouts()
    if 'macros' in what: macros()
    os.makedirs(os.path.dirname(ART), exist_ok=True)
    json.dump(art, open(ART, 'w'), indent=1)
