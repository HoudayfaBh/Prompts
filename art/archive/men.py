# Cuts the generated row of men into a strip of square cells for the hall's scale figures.
import sys, numpy as np
from PIL import Image
from scipy import ndimage as ndi
src, out = sys.argv[1], sys.argv[2]
im = np.asarray(Image.open(src).convert('RGBA')).astype(np.float32) / 255
a = im[..., 3]
print('alpha quantiles', np.quantile(a, [0.5, 0.7, 0.8, 0.9, 0.95]))
solid = a > 0.9
solid = ndi.binary_opening(solid, iterations=2)
lab, n = ndi.label(solid)
sizes = ndi.sum(solid, lab, range(1, n + 1))
keep = [i + 1 for i in np.argsort(sizes)[::-1][:6]]
boxes = sorted([ndi.find_objects(lab == k)[0] for k in keep], key=lambda b: b[1].start)
CELL = 512
strip = np.zeros((CELL, CELL * len(boxes), 4), np.float32)
for i, (ys, xs) in enumerate(boxes):
    pad = 6
    y0, y1, x0, x1 = max(ys.start - pad, 0), min(ys.stop + pad, a.shape[0]), max(xs.start - pad, 0), min(xs.stop + pad, a.shape[1])
    crop = im[y0:y1, x0:x1].copy()
    m = (lab[y0:y1, x0:x1] == lab[ys, xs][solid[ys, xs]][0])
    # keep only this man's own soft edge: alpha remapped so the glow around him is dropped
    al = np.clip((crop[..., 3] - 0.55) / 0.4, 0, 1) * ndi.binary_dilation(m, iterations=3)
    # colour bleeds outwards so edges don't darken when filtered
    idx = ndi.distance_transform_edt(~m, return_distances=False, return_indices=True)
    rgb = crop[..., :3][idx[0], idx[1]]
    h, w = al.shape; s = (CELL - 4) / h
    nw, nh = max(1, round(w * s)), CELL - 4
    cell = np.dstack([rgb, al])
    cell = np.asarray(Image.fromarray((cell * 255).astype(np.uint8)).resize((nw, nh), Image.LANCZOS)).astype(np.float32) / 255
    ox = i * CELL + (CELL - nw) // 2
    strip[CELL - nh:, ox:ox + nw] = cell
    print(i, 'box', x0, y0, x1, y1, 'cell width', nw)
Image.fromarray((strip * 255).astype(np.uint8)).save(out, quality=90, method=6)
print('wrote', out, strip.shape)
