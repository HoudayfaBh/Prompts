"""UNIFORM: which pixel of each man belongs to which piece of clothing.

A clothes-parsing network (SegFormer) finds upper body / trousers / shoes / bag; where two
pieces are worn one over the other (coat over knit) they are told apart by lightness, since
every look pairs a dark piece with a light one. The result is snapped to the photograph's own
edges with a guided filter and written as one RGB picture per man:
  piece 1 = red, piece 2 = green, piece 3 = blue, piece 4 = white (decoded as min(r,g,b)).

usage: python seg.py [name ...]      (run with the scratch venv: torch, transformers, cv2)
"""
import json
import sys
from pathlib import Path

import cv2
import numpy as np
import torch
from PIL import Image
from transformers import AutoModelForSemanticSegmentation, SegformerImageProcessor

HERE = Path(__file__).parent
GEN = HERE / 'gen'
OUT = HERE / 'seg'
OUT.mkdir(exist_ok=True)

# label ids of the parser
UPPER, PANTS, LSHOE, RSHOE, BAG = 4, 6, 9, 10, 16
SKIN = (11, 12, 13, 14, 15)

# per man: the pieces in display order. 'outer'/'inner' split the upper body by lightness.
LOOKS = {
    'coat':  [('outer', 'dark'), ('inner', 'light'), ('pants',), ('shoes',)],
    'shirt': [('outer', 'dark'), ('inner', 'light'), ('pants',), ('shoes',)],
    'knit':  [('upper',), ('pants',), ('shoes',), ('bag',)],
    'suit':  [('outer', 'dark'), ('pants',), ('inner', 'light'), ('shoes',)],
    'chore': [('outer', 'light'), ('inner', 'dark'), ('pants',), ('shoes',)],
}

MODELS = ['sayeed99/segformer_b3_clothes', 'mattmdjaga/segformer_b2_clothes']
GARMENT = (UPPER, PANTS, LSHOE, BAG)


def guided(guide, src, r, eps):
    """He et al. guided filter, grey guide."""
    k = (2 * r + 1, 2 * r + 1)
    mean = lambda a: cv2.blur(a, k)
    mI, mp = mean(guide), mean(src)
    a = (mean(guide * src) - mI * mp) / (mean(guide * guide) - mI * mI + eps)
    b = mp - a * mI
    return mean(a) * guide + mean(b)


def tidy(lab):
    """A stray patch of one garment inside another (a trouser leg read as shirt) joins what surrounds it."""
    lab = lab.copy()
    lab[lab == RSHOE] = LSHOE
    for _ in range(2):
        for g in GARMENT:
            n, cc, stats, _ = cv2.connectedComponentsWithStats((lab == g).astype(np.uint8), 8)
            if n <= 2:
                continue
            areas = stats[1:, cv2.CC_STAT_AREA]
            big = areas.max()
            for i in range(1, n):
                if stats[i, cv2.CC_STAT_AREA] >= (0.3 if g != LSHOE else 0.15) * big:
                    continue
                blob = (cc == i).astype(np.uint8)
                ring = cv2.dilate(blob, np.ones((9, 9), np.uint8)).astype(bool) & ~blob.astype(bool)
                around = lab[ring]
                around = around[(around != 0) & (around != g)]
                lab[blob.astype(bool)] = np.bincount(around).argmax() if len(around) else 0
    return lab


def parse(name, nets):
    rgba = np.array(Image.open(GEN / f'm_{name}.png').convert('RGBA'))
    H, W = rgba.shape[:2]
    alpha = rgba[..., 3].astype(np.float32) / 255
    # the parser was trained on photographs: give it a plain studio grey behind the man
    rgb = (rgba[..., :3] * alpha[..., None] + 200 * (1 - alpha[..., None])).astype(np.uint8)

    # it reads clothes best at the size it was trained on: the man about 512 px tall.
    ys, xs = np.nonzero(alpha > 0.5)
    pad = 60
    x0, x1, y0, y1 = max(0, xs.min() - pad), min(W, xs.max() + pad), max(0, ys.min() - pad), min(H, ys.max() + pad)
    crop = rgb[y0:y1, x0:x1]
    ch, cw = crop.shape[:2]
    prob = 0
    for proc, net in nets:
        for hh in (512, 576):
            small = cv2.resize(crop, (round(cw * hh / ch), hh), interpolation=cv2.INTER_AREA)
            for flip in (False, True):
                im = small[:, ::-1].copy() if flip else small
                inp = proc(images=Image.fromarray(im), return_tensors='pt', do_resize=False)
                with torch.no_grad():
                    lg = net(**inp).logits
                pr = torch.nn.functional.interpolate(lg, size=(512, round(cw * 512 / ch)), mode='bilinear', align_corners=False).softmax(1)[0].numpy()
                if flip:
                    pr = pr[:, :, ::-1]
                    pr[[LSHOE, RSHOE]] = pr[[RSHOE, LSHOE]]
                prob = prob + pr
    prob[LSHOE] += prob[RSHOE]
    prob[RSHOE] = 0
    small_lab = tidy(prob.argmax(0).astype(np.uint8))
    lab = np.zeros((H, W), np.uint8)
    lab[y0:y1, x0:x1] = cv2.resize(small_lab, (cw, ch), interpolation=cv2.INTER_NEAREST)
    # the parser's outline is 7x coarser than the photograph: whatever of the man it left blank
    # near his outline takes the nearest label, so no rim stays unclaimed
    blank = (lab == 0) & (alpha > 0.05)
    _, idx = cv2.distanceTransformWithLabels((lab == 0).astype(np.uint8), cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL)
    seeds = np.zeros(idx.max() + 1, np.uint8)
    seeds[idx[lab != 0]] = lab[lab != 0]
    near = cv2.distanceTransform((lab == 0).astype(np.uint8), cv2.DIST_L2, 5) < 40
    lab = np.where(blank & near, seeds[idx], lab)
    lab[alpha < 0.05] = 0

    L = cv2.cvtColor(rgb, cv2.COLOR_RGB2LAB)[..., 0].astype(np.float32)
    upper = lab == UPPER
    masks = []
    split = None
    for piece in LOOKS[name]:
        kind = piece[0]
        if kind in ('outer', 'inner'):
            if split is None:
                # two-means on lightness inside the upper body, then a majority vote to drop speckle
                v = L[upper]
                lo, hi = np.percentile(v, 15), np.percentile(v, 85)
                for _ in range(12):
                    t = (lo + hi) / 2
                    lo, hi = v[v < t].mean(), v[v >= t].mean()
                light = (L >= (lo + hi) / 2) & upper
                k = (41, 41)
                vote = cv2.blur(light.astype(np.float32), k) / np.maximum(cv2.blur(upper.astype(np.float32), k), 1e-3)
                light = (vote > 0.5) & upper
                # the worn-under piece is one patch at the chest; loose flecks of its tone belong to the outer piece
                inner_is = 'light' if ('inner', 'light') in LOOKS[name] else 'dark'
                inner = light if inner_is == 'light' else upper & ~light
                n, cc, stats, _ = cv2.connectedComponentsWithStats(inner.astype(np.uint8), 8)
                if n > 1:
                    inner = cc == (1 + np.argmax(stats[1:, cv2.CC_STAT_AREA]))
                split = {'inner': inner, 'outer': upper & ~inner}
                print(f'  {name}: upper split at L={(lo + hi) / 2:.0f} (dark {lo:.0f}, light {hi:.0f})')
            m = split[kind]
        elif kind == 'upper':
            m = upper
        elif kind == 'pants':
            m = lab == PANTS
        elif kind == 'shoes':
            m = lab == LSHOE
        elif kind == 'bag':
            m = lab == BAG
        masks.append(m)
    return rgba, rgb, alpha, lab, masks


def main(names):
    nets = [(SegformerImageProcessor.from_pretrained(m), AutoModelForSemanticSegmentation.from_pretrained(m).eval()) for m in MODELS]
    meta = {}
    for name in names:
        rgba, rgb, alpha, lab, masks = parse(name, nets)
        H, W = alpha.shape
        grey = cv2.cvtColor(rgb, cv2.COLOR_RGB2GRAY).astype(np.float32) / 255
        soft = []
        for m in masks:
            s = guided(grey, m.astype(np.float32), 14, 4e-4)
            s = cv2.GaussianBlur(np.clip(s, 0, 1), (0, 0), 1.2)
            soft.append(np.clip((s - 0.25) / 0.5, 0, 1) * (alpha > 0.02))
        soft = np.stack(soft)                      # 4,H,W
        total = soft.sum(0)
        soft = soft / np.maximum(total, 1)          # never more than one piece per pixel
        m1, m2, m3, m4 = soft
        out = np.stack([m1 + m4, m2 + m4, m3 + m4], -1)
        Image.fromarray((np.clip(out, 0, 1) * 255).astype(np.uint8)).save(OUT / f'{name}.png')

        info = []
        for s in soft:
            ys, xs = np.nonzero(s > 0.5)
            if len(xs) == 0:
                info.append(None)
                continue
            info.append({'box': [int(xs.min()), int(ys.min()), int(xs.max()), int(ys.max())],
                         'c': [float(np.median(xs)), float(np.median(ys))], 'area': int(len(xs))})
        meta[name] = info

        # a look at it: each piece tinted over the photograph
        tint = np.array([[230, 60, 60], [60, 200, 90], [70, 110, 240], [240, 200, 40]], np.float32)
        view = rgb.astype(np.float32) * 0.45 + 255 * 0.55 * 0 + 0
        col = np.tensordot(soft.transpose(1, 2, 0), tint, 1)
        cover = soft.sum(0)[..., None]
        view = rgb * (1 - 0.6 * cover) + col * 0.6
        view = view * alpha[..., None] + 236 * (1 - alpha[..., None])
        Image.fromarray(view.astype(np.uint8)).resize((W // 4, H // 4), Image.LANCZOS).save(OUT / f'{name}_view.jpg', quality=88)
        print('ok', name, [i and i['area'] for i in info])
    (OUT / 'meta.json').write_text(json.dumps(meta))


if __name__ == '__main__':
    main(sys.argv[1:] or list(LOOKS))
