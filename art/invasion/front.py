# Arrival-time maps for the growth fronts.
# Roots are cheap corridors, soil is expensive: the minimal-cost arrival from the bottom edge
# gives a front that runs ahead along the roots and fills in slowly between them.
#   python front.py -> site/public/invasion/front_up.png (from the bottom edge)
import os, math
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as ndi
from skimage.graph import MCP_Geometric

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '..', '..', 'site', 'public', 'invasion')
W, H = 1600, 1000


def noise(rng, cell, sigma):
    n = ndi.gaussian_filter(rng.random((H // cell + 2, W // cell + 2)), sigma)
    n = np.asarray(Image.fromarray(((n - n.min()) / (n.max() - n.min()) * 255).astype(np.uint8)).resize((W, H), Image.BICUBIC)) / 255.0
    return n


def roots(rng, n_start=34):
    img = Image.new('L', (W, H), 0)
    d = ImageDraw.Draw(img)
    starts = []
    def grow(x, y, ang, width, depth, length):
        pts = [(x, y)]
        for i in range(length):
            ang += rng.normal(0, 0.16) + 0.04 * math.sin(i * 0.2 + depth)
            ang = -math.pi / 2 + (ang + math.pi / 2) * 0.97   # tend upward
            step = 5.0
            x += math.cos(ang) * step; y += math.sin(ang) * step
            if x < -40 or x > W + 40 or y < -40: break
            pts.append((x, y))
            if depth < 4 and rng.random() < 0.035 * (1 if depth < 2 else 0.6):
                side = rng.choice([-1, 1])
                grow(x, y, ang + side * rng.uniform(0.45, 1.1), max(1, width * 0.6), depth + 1, int(length * rng.uniform(0.25, 0.55)))
        for i in range(len(pts) - 1):
            k = i / max(1, len(pts) - 1)
            w = max(1, round(width * (1 - 0.75 * k)))
            d.line([pts[i], pts[i + 1]], fill=255 if depth < 2 else 200, width=w)
    xs = np.sort(rng.uniform(-20, W + 20, n_start))
    for x in xs:
        starts.append((H - 1, int(np.clip(x, 0, W - 1))))
        grow(x, H + 5, -math.pi / 2 + rng.normal(0, 0.35), rng.uniform(2, 3.6), 0, int(rng.uniform(140, 230)))
    return np.asarray(img) / 255.0, starts


def build(seed, name):
    rng = np.random.default_rng(seed)
    r, starts = roots(rng)
    n1 = noise(rng, 40, 1.2); n2 = noise(rng, 8, 1.0)
    soil = 1.0 * (0.55 + 0.9 * n1 + 0.35 * n2)
    cost = soil * (1 - r) + r * (0.1 + 0.12 * (1 - r))
    starts = starts + [(H - 1, x) for x in range(0, W, 3)]
    m = MCP_Geometric(cost)
    t, _ = m.find_costs(starts)
    t = np.asarray(t, dtype=np.float64)
    lo, hi = np.quantile(t, 0.0), np.quantile(t, 0.997)
    t = np.clip((t - lo) / (hi - lo), 0, 1)
    t = ndi.gaussian_filter(t, 0.7)
    Image.fromarray((t * 255 + 0.5).astype(np.uint8)).save(os.path.join(OUT, name), optimize=True)
    Image.fromarray(((t < 0.5) * 255).astype(np.uint8)).resize((W // 2, H // 2)).save(os.path.join(HERE, 'look_' + name))
    print(name, os.path.getsize(os.path.join(OUT, name)) // 1024, 'KB')


if __name__ == '__main__':
    build(11, 'front_up.png')
