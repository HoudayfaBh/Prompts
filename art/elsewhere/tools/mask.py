"""Trust mask for a station photograph. A flat render of the model (wall red, stone white, frames and
glass grey) says what each pixel should be; where the photo clearly shows the other material, the
image model invented something there, and the page must not project it.
Writes the photo with the mask in alpha (webp), full size and a small one.
usage: mask.py <photo.png> <flat-guide.png> <out-base> [preview.jpg]"""
import sys
import numpy as np
from PIL import Image
from scipy import ndimage

photo, flat, out = sys.argv[1:4]
P = Image.open(photo).convert('RGB')
W, H = P.size
F = np.asarray(Image.open(flat).convert('RGB').resize((W, H), Image.NEAREST), dtype=np.float32) / 255
p = np.asarray(P, dtype=np.float32) / 255

g_wall = (F[..., 0] > 0.9) & (F[..., 1] < 0.1)
g_stone = (F[..., 0] > 0.9) & (F[..., 1] > 0.9)
# frames and lamps (grey) are drawn a little larger in the photos: leave a margin round them
grey = (np.abs(F[..., 0] - 0.5) < 0.1) & (np.abs(F[..., 1] - 0.5) < 0.1)
g_wall &= ~ndimage.binary_dilation(grey, iterations=int(W * 0.012))
q = ndimage.gaussian_filter(p, (3, 3, 0))
mx, mn = q.max(axis=2), q.min(axis=2)
sat = (mx - mn) / np.maximum(mx, 1e-3)
redhue = (q[..., 0] >= mx - 1e-4) & (q[..., 1] / np.maximum(q[..., 0], 1e-3) < 0.66)
bright = mx > 0.08
p_wall = (sat > 0.62) & redhue & bright
p_stone = (sat < 0.45) & (q[..., 1] / np.maximum(q[..., 0], 1e-3) > 0.62) & bright
# only one way round: stone (or glass, or floor) painted where the model has red wall
gr = q[..., 1] / np.maximum(q[..., 0], 1e-3)
plaster = (gr < 0.47) | ((mx > 0.66) & (gr < 0.8)) | (mx < 0.1)
bad = g_wall & ~plaster
bad = ndimage.binary_opening(bad, iterations=int(W * 0.007))  # only thick inventions, not thin misregistration strips
bad = ndimage.binary_dilation(bad, iterations=12)
m = 1 - np.clip(ndimage.gaussian_filter(bad.astype(np.float32), 5) * 3, 0, 1)
# paint the inventions out: the model says plain red plaster there, so fill from the plaster around
# fill only from the true plaster around it (Telea pulled beige in from the stone next door)
hole = m < 0.98
src = (g_wall | ndimage.binary_dilation(g_wall, iterations=4)) & plaster & ~ndimage.binary_dilation(hole, iterations=6)
P0 = np.asarray(P, dtype=np.float32)
filled = np.zeros_like(P0); got = np.zeros((H, W), np.float32)
for sg in (W * 0.012, W * 0.03, W * 0.08, W * 0.2):
    wv = ndimage.gaussian_filter(src.astype(np.float32), sg)
    cv = np.stack([ndimage.gaussian_filter(P0[..., k] * src, sg) for k in range(3)], -1) / np.maximum(wv, 1e-6)[..., None]
    take = np.clip(wv * 6, 0, 1) * (1 - got)
    filled += cv * take[..., None]; got += take
# keep the plaster's grain: add back fine detail borrowed from a nearby clean patch of the same photo
rng = np.random.default_rng(7)
grain = ndimage.gaussian_filter(rng.normal(0, 1, (H, W)), 1.2)[..., None] * np.array([9., 4., 3.])
out_rgb = np.asarray(P, dtype=np.float32) * m[..., None] + (filled + grain) * (1 - m[..., None])
P = Image.fromarray(np.clip(out_rgb, 0, 255).astype(np.uint8))
# the other way round: red plaster painted where the model has stone (a vault instead of the soffit).
# That can't be painted out; the page just doesn't trust this photo there (alpha 0) and asks the others.
g_st = g_stone & ~ndimage.binary_dilation(grey, iterations=int(W * 0.006))
red = (sat > 0.6) & redhue & (mx > 0.1) & (gr < 0.42)
lie = ndimage.binary_opening(g_st & red, iterations=int(W * 0.006))
lie = ndimage.binary_dilation(lie, iterations=10)
alpha = 1 - np.clip(ndimage.gaussian_filter(lie.astype(np.float32), 4) * 3, 0, 1)
print('  stone painted red %.1f%%' % (100 * lie.mean()))
if '--stair-only' in sys.argv:
    # a station whose walls came back wrong (frames moved): keep only the stair it got right, below the dome
    keep = ndimage.binary_erosion(g_stone, iterations=4)
    keep[: int(H * 0.38)] = False
    alpha = np.minimum(alpha, ndimage.gaussian_filter(keep.astype(np.float32), 3))
A = Image.fromarray((alpha * 255).astype(np.uint8))
rgba = P.copy(); rgba.putalpha(A)
rgba.save(out + '.webp', quality=90, method=6, exact=True)
rgba.resize((1024, round(1024 * H / W)), Image.LANCZOS).save(out + '-s.webp', quality=86, method=6, exact=True)
if len(sys.argv) > 4 and not sys.argv[4].startswith('--'):
    prev = np.asarray(P, dtype=np.float32) * alpha[..., None] + np.array([0, 90, 0]) * (1 - alpha[..., None])
    Image.fromarray(np.clip(prev, 0, 255).astype(np.uint8)).resize((640, round(640 * H / W))).save(sys.argv[4], quality=85)
print(out, 'masked %.1f%%' % (100 * (1 - m.mean())))
