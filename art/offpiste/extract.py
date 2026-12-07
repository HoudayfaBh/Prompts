# Cut a painted top sheet out of its 9:16 canvas and save it as the texture for
# the outline box (height 2400): python extract.py <slug> [...]
import json, sys
import numpy as np, cv2
from PIL import Image
data = {o['slug']: o for o in json.load(open('outlines.json'))}
H = 2400
for slug in sys.argv[1:]:
    o = data[slug]
    im = np.array(Image.open(f'gen/{slug}.png').convert('RGB')).astype(np.int16)
    r, g, b = im[..., 0], im[..., 1], im[..., 2]
    green = (g > 110) & (g - r > 60) & (g - b > 50)
    art = (~green).astype(np.uint8)
    n, lab, stats, _ = cv2.connectedComponentsWithStats(art, 8)
    keep = np.zeros_like(art)
    big = [i for i in range(1, n) if stats[i, cv2.CC_STAT_AREA] > 0.02 * art.size * 0.1]
    for i in big: keep[lab == i] = 1
    ys, xs = np.nonzero(keep)
    x0, x1, y0, y1 = xs.min(), xs.max() + 1, ys.min(), ys.max() + 1
    W = round(H * o['W'] / o['L'])
    crop = im[y0:y1, x0:x1].astype(np.uint8)
    mask = green[y0:y1, x0:x1].astype(np.uint8)
    # fill the green outside the shape with the colours just inside it
    mask = cv2.dilate(mask, np.ones((5, 5), np.uint8))
    crop = cv2.inpaint(crop, mask * 255, 9, cv2.INPAINT_TELEA)
    out = cv2.resize(crop, (W, H), interpolation=cv2.INTER_AREA)
    Image.fromarray(out).save(f'../../site/public/offpiste/top/{slug}.webp', quality=90, method=6)
    print(slug, 'box', x0, y0, x1 - x0, y1 - y0, 'aspect', round((y1 - y0) / (x1 - x0), 3), 'want', round(o['L'] / o['W'], 3), '->', W, H)
