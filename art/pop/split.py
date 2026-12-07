# Split a transparent ingredient sheet into separate trimmed PNGs (by alpha islands).
import sys, numpy as np
from PIL import Image
from scipy import ndimage
src, prefix = sys.argv[1], sys.argv[2]
im = Image.open(src).convert('RGBA'); a = np.array(im)
mask = a[..., 3] > 24
mask = ndimage.binary_dilation(mask, iterations=6)
lab, n = ndimage.label(mask)
objs = ndimage.find_objects(lab)
sizes = ndimage.sum(np.ones_like(lab), lab, range(1, n + 1))
keep = [i for i in range(n) if sizes[i] > 0.004 * mask.size]
keep.sort(key=lambda i: (objs[i][0].start // 300, objs[i][1].start))
for k, i in enumerate(keep):
    sl = objs[i]; pad = 8
    y0, y1 = max(sl[0].start - pad, 0), min(sl[0].stop + pad, a.shape[0])
    x0, x1 = max(sl[1].start - pad, 0), min(sl[1].stop + pad, a.shape[1])
    piece = a[y0:y1, x0:x1].copy()
    piece[..., 3] = np.where(lab[y0:y1, x0:x1] == i + 1, piece[..., 3], 0)
    Image.fromarray(piece).save(f'{prefix}{k + 1}.png'); print(prefix, k + 1, piece.shape[1], piece.shape[0])
