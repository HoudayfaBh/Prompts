"""Cuts fish.png (one flat picture on black) into a body and six fins, and packs the stills.
   Coordinates are in a 1600-unit-wide copy of the picture; anatomy.ts uses the same ones."""
import json, sys
import numpy as np, cv2
from PIL import Image
from scipy import ndimage as nd

OUT = '../../site/public/folio/'
src = np.asarray(Image.open('fish.png').convert('RGB')).astype(np.float32) / 255
H, W = src.shape[:2]; K = W / 1600

TOP = [(92,490),(100,485),(108,475),(120,470),(150,457),(180,443),(220,420),(260,403),(300,391),(340,381),(380,371),(420,365),(460,361),(500,358),(560,358),(620,358),(680,359),(720,364),(760,376),(800,390),(840,399),(880,406),(920,412),(950,411),(975,425),(992,455)]
BOT = [(92,492),(100,510),(120,535),(150,556),(190,575),(240,593),(290,597),(320,602),(360,604),(400,602),(440,600),(500,596),(560,596),(620,597),(680,595),(720,588),(760,580),(800,573),(840,567),(880,559),(900,553),(930,551),(950,552),(975,535),(992,505)]
poly = (np.array(TOP + BOT[::-1]) * K).astype(np.int32)
body = np.zeros((H, W), np.uint8); cv2.fillPoly(body, [poly], 1)

m = src.max(2)
sil = (cv2.GaussianBlur(m, (0, 0), 2) > 0.05)
sil = nd.binary_opening(sil, iterations=2)
holes, nh = nd.label(~sil); size = np.bincount(holes.ravel()); sil |= (size < 1500)[holes]
fins = sil & ~nd.binary_dilation(body.astype(bool), iterations=2)
# ventral fins touch at the root, and each other: cut them apart by hand
def line(a, b, w=3):
    z = np.zeros((H, W), np.uint8); cv2.line(z, tuple(int(v*K) for v in a), tuple(int(v*K) for v in b), 1, w); return z.astype(bool)
def cut(pts, w):
    for a, b in zip(pts, pts[1:]): fins[line(a, b, w)] = False
cut([(331,594),(328,610),(331,640),(332.5,660),(333.5,690),(332,720),(330,735)], 6)
cut([(988,800),(992,840),(996,870),(1000.5,890),(1001.5,902),(1006,925),(1012,950)], 4)
lab, n = nd.label(fins)
seeds = dict(caudal=(1250, 480), dorsal=(700, 220), anal=(700, 800), ventralA=(300, 720), ventralB=(365, 690))
boxes = dict(caudal=(930, 0, 1530, 1010), dorsal=(450, 20, 1050, 420), anal=(375, 540, 1020, 1035), ventralA=(255, 590, 340, 960), ventralB=(322, 590, 400, 985))
meta = {}
for name, (sx, sy) in seeds.items():
    l = lab[int(sy*K), int(sx*K)]; assert l, name
    mask = (lab == l)
    if name in ('anal', 'ventralB'):  # these two touch at the belly
        yy, xx = np.mgrid[:H, :W] / K; side = xx > 383 + np.clip((yy - 600) * .2, 0, 14)
        mask &= side if name == 'anal' else ~side
    print(name, l, int(mask.sum()))
    # the fin also runs on under the body, so that no gap opens at the root
    near = nd.binary_dilation(mask, iterations=int(26*K)) & body.astype(bool)
    full = nd.binary_closing(np.pad(mask | near, 12), iterations=8)[12:-12, 12:-12] if name[0] != 'v' else mask | (near & (np.arange(W) > int(306*K)) & (np.arange(W) < int(372*K)))
    soft = cv2.GaussianBlur(full.astype(np.float32), (0, 0), 1.6)
    edge = np.clip((soft - .62) / .36, 0, 1)
    lum = cv2.GaussianBlur(m, (0, 0), .8)
    a = np.clip(.30 + lum * 1.15, 0, 1) ** 1.1
    a = np.where(near, 1, a) * edge
    rgb = src / np.maximum(np.clip(a, .35, 1)[..., None], 1e-3)
    peak = rgb.max(2, keepdims=True); rgb = np.where(peak > 1, rgb / np.maximum(peak, 1), rgb)
    # carry colour outwards past the edge so mip levels never pull in black
    ok = nd.binary_erosion(full, iterations=3) & (m > .10)
    idx = nd.distance_transform_edt(~ok, return_distances=False, return_indices=True)
    fill = rgb[idx[0], idx[1]]
    rgb = np.where(ok[..., None], rgb, fill)
    x0, y0, x1, y1 = [int(round(v*K)) for v in boxes[name]]; y1 = min(y1, H)
    im = np.dstack([rgb, a])[y0:y1, x0:x1]
    Image.fromarray((im * 255 + .5).astype(np.uint8), 'RGBA').save(f'{OUT}{name}.webp', quality=88, method=6, alpha_quality=92)
    meta[name] = boxes[name]
# body: colour pushed past the outline
b = body.astype(bool); inner = nd.binary_erosion(b, iterations=5)
idx = nd.distance_transform_edt(~inner, return_distances=False, return_indices=True)
rgb = src[idx[0], idx[1]]
x0, y0, x1, y1 = [int(v*K) for v in (80, 340, 1010, 620)]
Image.fromarray((rgb[y0:y1, x0:x1] * 255).astype(np.uint8)).save(OUT + 'body.webp', quality=92, method=6)
