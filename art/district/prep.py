"""DISTRICT: cut the generated stills down to what the page loads.

  figures   gen/m_<man>.png + gen/l_<man>.png -> m-<man>.webp (+ -s)       the man, cropped to his outline plus a margin
                                              -> m-<man>-map.webp (+ -s)   four garment distance fields + his outline, one opaque atlas
  products  gen/p_<man>.png  -> p-<man>-<n>.webp                            the four pieces of the sheet, each on its own
  floor     gen/concrete.png -> concrete.webp                               the floor, made to repeat
  paint     fonts            -> paint.webp                                  everything painted on the ground, as distance fields
  site/district/art.json                                                    sizes, scales, garment boxes and tag points

Run with a venv holding numpy, pillow, scipy, opencv, fonttools:  python prep.py <fonts dir> [figures|products|floor|paint]...
"""
import json, os, sys
import numpy as np
import cv2
from PIL import Image, ImageDraw, ImageFont
from scipy import ndimage as ndi

HERE = os.path.dirname(os.path.abspath(__file__))
GEN = os.path.join(HERE, 'gen')
OUT = os.path.join(HERE, '..', '..', 'site', 'public', 'district')
ART = os.path.join(HERE, '..', '..', 'site', 'district', 'art.json')
os.makedirs(OUT, exist_ok=True)
os.makedirs(os.path.dirname(ART), exist_ok=True)

MEN = ['ren', 'malik', 'arjun', 'finn', 'teo']
TALL = {'ren': 1.80, 'malik': 1.87, 'arjun': 1.80, 'teo': 1.81}     # metres, crown to sole; the crouching man takes the others' scale
SCALE = 0.6          # source pixels -> page pixels
PAD = 48             # margin round the figure in page pixels: room for the cut line and its shadow
RANGE = 40.0         # distance-field reach in page pixels
PALETTE = np.array([[255, 0, 0], [0, 0, 255], [0, 255, 0], [255, 255, 0], [255, 255, 255], [0, 0, 0]], np.float32)

art = json.load(open(ART)) if os.path.exists(ART) else {}


def resize_rgba(a, size):
    """Resize straight-alpha RGBA through premultiplied floats, so no dark fringe creeps in."""
    f = a.astype(np.float32) / 255.0
    f[..., :3] *= f[..., 3:4]
    f = cv2.resize(f, size, interpolation=cv2.INTER_AREA)
    al = np.clip(f[..., 3:4], 1e-5, 1)
    f[..., :3] = np.where(f[..., 3:4] > 1e-4, f[..., :3] / al, 0)
    return (np.clip(f, 0, 1) * 255 + 0.5).astype(np.uint8)


def save(arr, name, q=90, lossless=False):
    im = Image.fromarray(arr)
    if lossless:
        im.save(os.path.join(OUT, name + '.webp'), 'WEBP', lossless=True, method=6)
    else:
        im.save(os.path.join(OUT, name + '.webp'), 'WEBP', quality=q, method=6, alpha_quality=100)


def figures():
    src_scale = []
    raw = {}
    for man in MEN:
        a = np.asarray(Image.open(os.path.join(GEN, f'm_{man}.png')).convert('RGBA'))
        ys, xs = np.where(a[..., 3] > 96)
        raw[man] = (a, int(xs.min()), int(xs.max()) + 1, int(ys.min()), int(ys.max()) + 1)
        if man in TALL:
            src_scale.append((ys.max() + 1 - ys.min()) / TALL[man])
    pxm_src = float(np.mean(src_scale))

    for man in MEN:
        a, x0, x1, y0, y1 = raw[man]
        lab = np.asarray(Image.open(os.path.join(GEN, f'l_{man}.png')).convert('RGB').resize((a.shape[1], a.shape[0]), Image.LANCZOS))
        own = (y1 - y0) / TALL[man] if man in TALL else pxm_src
        k = SCALE * pxm_src / own                         # every man ends at the same pixels per metre
        pxm = SCALE * pxm_src
        bw, bh = round((x1 - x0) * k), round((y1 - y0) * k)
        body = resize_rgba(a[y0:y1, x0:x1], (bw, bh))
        labc = cv2.resize(lab[y0:y1, x0:x1], (bw, bh), interpolation=cv2.INTER_NEAREST)
        W, H = bw + 2 * PAD, bh + 2 * PAD
        W += W % 2; H += H % 2
        fig = np.zeros((H, W, 4), np.uint8)
        fig[PAD:PAD + bh, PAD:PAD + bw] = body
        lab_c = np.zeros((H, W, 3), np.uint8)
        lab_c[PAD:PAD + bh, PAD:PAD + bw] = labc
        alpha = fig[..., 3]
        solid = alpha > 127

        # read the painted map, keep the sure core of every class, let the photograph decide the seams
        d = ((lab_c[:, :, None, :].astype(np.float32) - PALETTE[None, None]) ** 2).sum(-1)
        cls = d.argmin(-1)
        markers = np.zeros((H, W), np.int32)
        k5 = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (9, 9))
        for c in range(5):
            core = cv2.erode(((cls == c) & solid).astype(np.uint8), k5)
            markers[core > 0] = c + 1
        markers[cv2.erode((alpha < 8).astype(np.uint8), k5) > 0] = 6
        bgr = cv2.cvtColor(fig[..., :3], cv2.COLOR_RGB2BGR)
        bgr = cv2.bilateralFilter(bgr, 7, 40, 5)
        cv2.watershed(bgr, markers)
        seg = markers.copy()
        seg[seg <= 0] = 0
        ridge = seg == 0
        if ridge.any():
            idx = ndi.distance_transform_edt(ridge, return_distances=False, return_indices=True)
            seg = seg[tuple(idx)]

        pieces, fields = [], []
        for c in range(4):
            m = ((seg == c + 1) & solid).astype(np.float32)
            m = cv2.GaussianBlur(m, (0, 0), 1.4) > 0.5
            lbl, n = ndi.label(m)
            if n > 1:
                sizes = ndi.sum(m, lbl, range(1, n + 1))
                keep = [i + 1 for i, s in enumerate(sizes) if s > 0.012 * sizes.max()]
                m = np.isin(lbl, keep)
            inside = ndi.distance_transform_edt(m)
            outside = ndi.distance_transform_edt(~m)
            fields.append(np.clip((inside - outside) / RANGE, -1, 1) * 0.5 + 0.5)
            yy, xx = np.where(m)
            gy0, gy1 = int(yy.min()), int(yy.max()) + 1
            ay, ax = np.unravel_index(np.argmax(inside), inside.shape)

            # where a swing tag can be tied: a point on the garment that is also the edge of the man, one per side
            def tie(side):
                best, best_cost = None, 1e9
                for y in range(gy0 + int(0.2 * (gy1 - gy0)), gy0 + int(0.92 * (gy1 - gy0)), 3):
                    row = np.where(m[y])[0]
                    if not len(row):
                        continue
                    x = int(row[0]) if side == 'l' else int(row[-1])
                    out = x - 10 if side == 'l' else x + 10
                    if 0 <= out < W and alpha[y, out] > 24:
                        continue                              # something else of him lies outside it here
                    cost = abs((y - gy0) / (gy1 - gy0) - 0.62)
                    if cost < best_cost:
                        best, best_cost = (x + (9 if side == 'l' else -9), y), cost
                if best is None:
                    best = (int(ax), int(ay))
                return [round(best[0] / W, 4), round(best[1] / H, 4)]

            pieces.append({
                'l': tie('l'), 'r': tie('r'),
                'mid': [round(float(ax) / W, 4), round(float(ay) / H, 4)],
                'box': [round(float(xx.min()) / W, 4), round(gy0 / H, 4), round(float(xx.max() + 1) / W, 4), round(gy1 / H, 4)],
                'area': round(float(m.sum()) / (W * H), 4),
            })
        whole = ndi.distance_transform_edt(solid) - ndi.distance_transform_edt(~solid)
        whole = np.clip(whole / RANGE, -1, 1) * 0.5 + 0.5

        atlas = np.zeros((H, W * 2, 3), np.float32)
        atlas[:, :W, 0], atlas[:, :W, 1], atlas[:, :W, 2] = fields[0], fields[1], fields[2]
        atlas[:, W:, 0], atlas[:, W:, 1] = fields[3], whole
        at = cv2.resize((atlas * 255 + 0.5).astype(np.uint8), (W, H // 2), interpolation=cv2.INTER_AREA)
        save(at, f'm-{man}-map', lossless=True)
        save(cv2.resize(at, (W // 2, H // 4), interpolation=cv2.INTER_AREA), f'm-{man}-map-s', lossless=True)
        save(fig, f'm-{man}', q=90)
        save(resize_rgba(fig, (W // 2, H // 2)), f'm-{man}-s', q=86)

        # where his weight meets the floor: the middle of the lowest band of him
        feet = np.where(solid[PAD + bh - max(8, int(0.04 * bh)):PAD + bh].any(0))[0]
        art[man] = {
            'w': W, 'h': H, 'pxm': round(pxm, 2), 'pad': PAD, 'range': RANGE,
            'top': PAD, 'sole': PAD + bh, 'foot': round(float(feet.min() + feet.max()) / 2, 1),
            'left': PAD, 'right': PAD + bw, 'pieces': pieces,
        }
        print(man, W, H, 'pxm', round(pxm, 1), 'tall', round(bh / pxm, 3), [p['area'] for p in pieces])
        # a check picture: the seams over the photograph
        chk = fig[..., :3].copy().astype(np.float32)
        tint = np.array([[255, 60, 60], [60, 90, 255], [60, 220, 90], [250, 220, 40]], np.float32)
        for c in range(4):
            e = np.abs(fields[c] - 0.5) < 0.02
            chk[e] = tint[c]
        chk[~solid] = 150
        for p, t in zip(pieces, tint):
            for s in ('l', 'r'):
                cv2.circle(chk, (int(p[s][0] * W), int(p[s][1] * H)), 9, t.tolist(), -1)
                cv2.circle(chk, (int(p[s][0] * W), int(p[s][1] * H)), 9, (0, 0, 0), 2)
        Image.fromarray(chk.astype(np.uint8)).save(os.path.join(GEN, f'check_{man}.jpg'), quality=85)


def products():
    out = {}
    for man in MEN:
        a = np.asarray(Image.open(os.path.join(GEN, f'p_{man}.png')).convert('RGBA'))
        H, W = a.shape[:2]
        solid = a[..., 3] > 40
        lbl, n = ndi.label(solid)
        boxes = [None] * 4
        for i, sl in enumerate(ndi.find_objects(lbl)):
            size = int((lbl[sl] == i + 1).sum())
            if size < 0.0008 * W * H:
                continue
            cy, cx = (sl[0].start + sl[0].stop) / 2, (sl[1].start + sl[1].stop) / 2
            q = (1 if cx > W / 2 else 0) + (2 if cy > H / 2 else 0)
            b = [sl[1].start, sl[0].start, sl[1].stop, sl[0].stop]
            boxes[q] = b if boxes[q] is None else [min(boxes[q][0], b[0]), min(boxes[q][1], b[1]), max(boxes[q][2], b[2]), max(boxes[q][3], b[3])]
        for q, b in enumerate(boxes):
            w, h = b[2] - b[0], b[3] - b[1]
            m = int(0.07 * max(w, h))
            x0, y0, x1, y1 = max(0, b[0] - m), max(0, b[1] - m), min(W, b[2] + m), min(H, b[3] + m)
            crop = a[y0:y1, x0:x1].copy()
            # only this quadrant's item: anything else that strays into the margin is cleared
            keep = np.zeros(crop.shape[:2], bool)
            keep[b[1] - y0:b[3] - y0, b[0] - x0:b[2] - x0] = True
            keep = ndi.binary_dilation(keep, iterations=6)
            crop[~keep, 3] = 0
            k = min(1.0, 760 / max(crop.shape[:2]))
            size = (round(crop.shape[1] * k), round(crop.shape[0] * k))
            save(resize_rgba(crop, size), f'p-{man}-{q + 1}', q=88)
            out[f'{man}-{q + 1}'] = {'w': size[0], 'h': size[1]}
        print(man, [out[f'{man}-{q + 1}'] for q in range(4)])
    art['products'] = out


def floor():
    im = np.asarray(Image.open(os.path.join(GEN, 'concrete.png')).convert('RGB')).astype(np.float32)
    g = im.mean(-1)
    g = cv2.resize(g, (1024, 1024), interpolation=cv2.INTER_AREA)
    # take out the slow drift so a repeat never shows as a lighter or darker patch
    low = cv2.GaussianBlur(g, (0, 0), 90, borderType=cv2.BORDER_REFLECT)
    g = g - low + low.mean()
    # blend the picture with itself shifted by half, weighted so each copy only counts away from its own edge
    n = g.shape[0]
    t = (np.arange(n) + 0.5) / n
    w1 = np.minimum(t, 1 - t) * 2
    wa = np.outer(w1, w1) ** 1.2
    shifted = np.roll(g, (n // 2, n // 2), (0, 1))
    wb = np.roll(wa, (n // 2, n // 2), (0, 1))
    mean = g.mean()
    out = ((g - mean) * wa + (shifted - mean) * wb) / np.sqrt(wa ** 2 + wb ** 2 + 1e-6) + mean   # keep the contrast of one layer
    out = (out - out.mean()) * 1.0 + 128
    save(np.clip(out, 0, 255).astype(np.uint8), 'concrete', q=84)
    print('concrete', out.std().round(2))


def paint(fonts):
    """Words and marks painted on the ground, each a distance field in one sheet."""
    wide = os.path.join(fonts, 'any-x900.ttf')                # Anybody at its widest and heaviest
    tall = os.path.join(fonts, 'any-t900.ttf')                # and narrow, for the wall on an upright screen
    kanji = os.path.join(fonts, 'zen-900.ttf')
    R = 12.0                                              # reach in sheet pixels
    items = [('district', 'DISTRICT', wide, 150), ('rooftop', 'ROOFTOP', wide, 150), ('arcade', 'ARCADE', wide, 150),
             ('depot', 'DEPOT', wide, 150), ('canal', 'CANAL', wide, 150), ('tall', 'DISTRICT', tall, 150), ('ku', '区', kanji, 300)]
    items += [(f'k{i + 1}', c + '区', kanji, 170) for i, c in enumerate('一二三四五')]
    items += [(f'n{i + 1}', f'0{i + 1}', wide, 150) for i in range(5)]
    tiles = []
    S = 4                                                 # drawn four times larger, then reduced
    for key, text, font, height in items:
        f = ImageFont.truetype(font, 600)
        l, t, r, b = f.getbbox(text)
        k = height * S / (b - t)
        f = ImageFont.truetype(font, max(8, round(600 * k)))
        l, t, r, b = f.getbbox(text)
        pad = int((R + 3) * S)
        im = Image.new('L', (r - l + 2 * pad, b - t + 2 * pad), 0)
        ImageDraw.Draw(im).text((pad - l, pad - t), text, font=f, fill=255)
        tiles.append((key, np.asarray(im) > 127))
    # the straight-ahead arrow of a road
    aw, ah = 150 * S, 420 * S
    pad = int((R + 3) * S)
    im = Image.new('L', (aw + 2 * pad, ah + 2 * pad), 0)
    d = ImageDraw.Draw(im)
    d.polygon([(pad + aw / 2, pad), (pad + aw, pad + ah * 0.42), (pad + aw * 0.66, pad + ah * 0.42), (pad + aw * 0.66, pad + ah),
               (pad + aw * 0.34, pad + ah), (pad + aw * 0.34, pad + ah * 0.42), (pad, pad + ah * 0.42)], fill=255)
    tiles.append(('arrow', np.asarray(im) > 127))

    fields = []
    for key, m in tiles:
        sd = ndi.distance_transform_edt(m) - ndi.distance_transform_edt(~m)
        sd = cv2.resize(sd.astype(np.float32), (m.shape[1] // S, m.shape[0] // S), interpolation=cv2.INTER_AREA) / S
        fields.append((key, np.clip(sd / R, -1, 1) * 0.5 + 0.5))
    # shelf packing
    SW = 2048
    x = y = shelf = 0
    place = {}
    for key, f in sorted(fields, key=lambda kf: -kf[1].shape[0]):
        h, w = f.shape
        if x + w > SW:
            x, y, shelf = 0, y + shelf, 0
        place[key] = (x, y, w, h)
        x += w + 16                                       # a gutter, so no mark bleeds into its neighbour when seen small
        shelf = max(shelf, h + 16)
    SH = y + shelf
    sheet = np.zeros((SH, SW), np.float32)
    for key, f in fields:
        px, py, w, h = place[key]
        sheet[py:py + h, px:px + w] = f
    save((sheet * 255 + 0.5).astype(np.uint8), 'paint', lossless=True)
    pad = R + 3
    art['paint'] = {'w': SW, 'h': SH, 'pad': pad, 'marks': {k: list(v) for k, v in place.items()}}
    print('paint', SW, SH, {k: v[2:] for k, v in place.items()})


if __name__ == '__main__':
    fonts = sys.argv[1]
    todo = sys.argv[2:] or ['figures', 'products', 'floor', 'paint']
    for step in todo:
        if step == 'paint':
            paint(fonts)
        else:
            globals()[step]()
    json.dump(art, open(ART, 'w'), separators=(',', ':'))
