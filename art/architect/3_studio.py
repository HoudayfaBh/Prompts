"""The studio the chrome reflects. studio.png is a generated panorama (prompt in studio.txt);
this closes its left-right seam and writes it small, since a mirror only ever sees it through a cube map.

  python 3_studio.py
"""
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter

im = np.asarray(Image.open('studio.png').convert('RGB')).astype(np.float32) / 255
h, w, _ = im.shape; b = int(w * .05)
# cross-fade the two ends into each other, so the wrap has no edge
r = np.linspace(0, 1, b)[None, :, None]; r = r * r * (3 - 2 * r)
left, right = im[:, :b].copy(), im[:, -b:].copy()
im[:, :b] = right * (1 - r) * .5 + left * (.5 + .5 * r); im[:, -b:] = right * (1 - .5 * r) + left * .5 * r
# the poles of a painted panorama are never right: let the top and bottom rows run to their own average
for rows, k in ((slice(0, h // 14), 1), (slice(h - h // 14, h), -1)):
    band = im[rows]; t = np.linspace(1, 0, band.shape[0])[::k][:, None, None]; im[rows] = band * (1 - t) + band.mean(1, keepdims=True) * t
out = Image.fromarray((np.clip(im, 0, 1) * 255 + .5).astype('u1')).resize((2048, 1024), Image.LANCZOS)
out.save('../../site/public/architect/studio.webp', quality=90, method=6); print('studio', out.size)
