# prep.py: keys the arcade, builds the arch masks, writes the web textures to site/public/aurel.
import json, sys, numpy as np, cv2
from PIL import Image
from scipy import ndimage as nd
A = sys.path[0]; OUT = A + '/../../site/public/aurel/'
def save(img, name, w, q=86):
    im = Image.fromarray(img); h = round(im.height * w / im.width)
    def rs(size):  # Pillow premultiplies RGBA when resizing; keep the colour under transparent pixels
        if im.mode != 'RGBA': return im.resize(size, Image.LANCZOS)
        rgb = im.convert('RGB').resize(size, Image.LANCZOS); a = im.getchannel('A').resize(size, Image.LANCZOS)
        rgb.putalpha(a); return rgb
    rs((w, h)).save(OUT + name + '.webp', quality=q, method=6, exact=True)
    rs((w // 2, h // 2)).save(OUT + name + '-s.webp', quality=q, method=6, exact=True)
info = {}
def extend(rgb, a):
    # fill transparent pixels with the nearest opaque colours (pull-push), so lossy RGB has nothing to bleed
    w = (a > 0.02).astype(np.float32); acc = rgb * w[..., None]; out = rgb.copy(); lv = [(acc, w)]
    for _ in range(9):
        acc = cv2.resize(acc, (max(1, acc.shape[1] // 2), max(1, acc.shape[0] // 2)), interpolation=cv2.INTER_AREA)
        w = cv2.resize(w, (acc.shape[1], acc.shape[0]), interpolation=cv2.INTER_AREA); lv.append((acc, w))
    fill = lv[-1][0] / np.maximum(lv[-1][1], 1e-6)[..., None]
    for acc, w in reversed(lv[:-1]):
        fill = cv2.resize(fill, (acc.shape[1], acc.shape[0]), interpolation=cv2.INTER_LINEAR)
        k = np.clip(w * 4, 0, 1)[..., None]; fill = acc / np.maximum(w, 1e-6)[..., None] * k + fill * (1 - k)
    m = (a > 0.98)[..., None]; return np.where(m, rgb, fill)

# Arcade: green -> alpha, interiors (green not touching the border) -> arch masks.
a = np.asarray(Image.open(A + '/arcade.png').convert('RGB')).astype(np.float32) / 255
g = a[..., 1] - np.maximum(a[..., 0], a[..., 2])
alpha = 1 - np.clip((g - 0.08) / 0.22, 0, 1)
rgb = a.copy(); rgb[..., 1] = np.minimum(rgb[..., 1], np.maximum(rgb[..., 0], rgb[..., 2]) * 1.02)
green = g > 0.2
lab, n = nd.label(green)
H, W = green.shape
edge = set(np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))) - {0}
inner = [k for k in range(1, n + 1) if k not in edge and (lab == k).sum() > 20000]
cx = {k: np.nonzero(lab == k)[1].mean() for k in inner}; inner.sort(key=lambda k: cx[k])
print('arches', len(inner))
ys, xs = np.nonzero(alpha > 0.5); x0, x1, y0, y1 = xs.min() - 8, xs.max() + 8, ys.min() - 8, H
x0 = max(0, x0); x1 = min(W, x1); y0 = max(0, y0)
interior = np.zeros((H, W), np.float32); ids = np.zeros((H, W), np.float32)
boxes = []
for i, k in enumerate(inner):
    m = lab == k; md = cv2.dilate(m.astype(np.uint8), np.ones((9, 9), np.uint8)) > 0
    interior[md] = (1 - alpha)[md]; ids[md] = (i + 1) / 4
    yy, xx = np.nonzero(m)
    boxes.append([(xx.min() - x0) / (x1 - x0), (yy.min() - y0) / (y1 - y0), (xx.max() - x0) / (x1 - x0), (yy.max() - y0) / (y1 - y0)])
glow = cv2.GaussianBlur(interior, (0, 0), 90); glow /= glow.max()
mask = np.dstack([interior, ids, glow, np.ones_like(glow)])
crop = lambda x: x[y0:y1, x0:x1]
rgba = np.dstack([extend(rgb, alpha), alpha])  # straight alpha, colour extended past the edge
w = 2400
save((crop(rgba) * 255 + .5).astype(np.uint8), 'arcade', w)
save((crop(mask) * 255 + .5).astype(np.uint8), 'arcade-mask', 1200)
info['arcade'] = {'aspect': (x1 - x0) / (y1 - y0), 'boxes': boxes}

for name, w in [('pines', 2880), ('mist', 2880)]:
    p = np.asarray(Image.open(A + f'/{name}.png').convert('RGBA')).astype(np.float32) / 255
    al = p[..., 3:]; pm = np.concatenate([extend(p[..., :3], al[..., 0]), al], -1)
    save((pm * 255 + .5).astype(np.uint8), name, w)
    bottom = p[-40:, :, :3].mean((0, 1)); info[name] = {'aspect': p.shape[1] / p.shape[0], 'bottom': bottom.round(4).tolist(), 'minAlphaBottom': float(al[-60:].min())}
for name, w in [('dusk', 3200), ('night', 2048), ('w-lemon', 1024), ('w-north', 1024), ('w-sand', 1024)] + ([('dawn', 3200)] if len(sys.argv) > 1 else []):
    im = np.asarray(Image.open(A + f'/{name}.png').convert('RGB'))
    save(im, name, w, 84); info[name] = {'aspect': im.shape[1] / im.shape[0], 'mean': (im.reshape(-1, 3).mean(0) / 255).round(4).tolist()}
json.dump(info, open(A + '/info.json', 'w'), indent=1); print(json.dumps(info, indent=1))
