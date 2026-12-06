"""Blue-set key. Everything on the set is painted one blue, so the man and the laptop are whatever is not blue.
usage: key.py <in.png> <out_dir>
Writes key_alpha.png (soft matte of man + laptop) and prints the parts it found."""
import sys, numpy as np, cv2
from scipy import ndimage as ndi

src, out = sys.argv[1], sys.argv[2]
bgr = cv2.imread(src, cv2.IMREAD_COLOR).astype(np.float32) / 255
b, g, r = bgr[..., 0], bgr[..., 1], bgr[..., 2]
ratio = (b - np.maximum(r, g)) / np.maximum(b, 1e-3)   # ~0.7 on paint whatever the shading, ~0 on anything real
lo, hi = 0.30, 0.56
t = np.clip((ratio - lo) / (hi - lo), 0, 1)
a = 1 - t * t * (3 - 2 * t)
a[b < 0.085] = 1                                       # nothing painted is this dark
core = ndi.binary_opening(a > 0.5, iterations=2)
lab, n = ndi.label(core)
sizes = ndi.sum(core, lab, range(1, n + 1))
keep = np.isin(lab, 1 + np.flatnonzero(sizes > 40000))
filled = ndi.binary_fill_holes(keep)                   # the watch dial is blue too
inner = ndi.binary_erosion(filled, iterations=5)
near = ndi.binary_dilation(keep, iterations=14)
a = np.where(inner, 1.0, a) * near
a = cv2.GaussianBlur(a.astype(np.float32), (0, 0), 0.7)
cv2.imwrite(f'{out}/key_alpha.png', np.round(a * 255).astype(np.uint8))
lab2, n2 = ndi.label(ndi.binary_dilation(keep, iterations=3))
for i in range(1, n2 + 1):
    ys, xs = np.nonzero(lab2 == i)
    print('part', i, 'x', xs.min(), xs.max(), 'y', ys.min(), ys.max(), 'area', len(xs))
cv2.imwrite(f'{out}/key_parts.png', lab2.astype(np.uint8))
