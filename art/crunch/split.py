# Split a transparent sheet into separate trimmed pieces (alpha islands), row order.
# usage: split.py sheet.png out_prefix  -> out_prefix1.webp ... (max side 420 px)
import sys, numpy as np
from PIL import Image
from scipy import ndimage
src, prefix = sys.argv[1], sys.argv[2]
a = np.array(Image.open(src).convert('RGBA'))
mask = a[..., 3] > 20
lab, n = ndimage.label(ndimage.binary_dilation(mask, iterations=10))
objs = ndimage.find_objects(lab)
sizes = ndimage.sum(mask, lab, range(1, n + 1))
keep = [i for i in range(n) if sizes[i] > 0.002 * mask.size]
rowh = a.shape[0] / 3
keep.sort(key=lambda i: (int(((objs[i][0].start + objs[i][0].stop) / 2) // rowh), objs[i][1].start))
for k, i in enumerate(keep):
    sl = objs[i]; pad = 6
    y0, y1 = max(sl[0].start - pad, 0), min(sl[0].stop + pad, a.shape[0])
    x0, x1 = max(sl[1].start - pad, 0), min(sl[1].stop + pad, a.shape[1])
    piece = a[y0:y1, x0:x1].copy()
    piece[..., 3] = np.where(lab[y0:y1, x0:x1] == i + 1, piece[..., 3], 0)
    im = Image.fromarray(piece); im.thumbnail((420, 420), Image.LANCZOS)
    im.save(f'{prefix}{k + 1}.webp', quality=88, method=6)
    print(prefix.split('/')[-1], k + 1, im.size)
