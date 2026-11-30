"""Trims, cleans and packs the paper-theatre cast. Prints the sizes cast.ts needs."""
import numpy as np, cv2
from PIL import Image
D, OUT = 'art/unwritten/', 'site/public/unwritten/'
def pack(im, name, size, trim=True):
    m = np.asarray(im.convert('RGBA')).astype(np.float32); a = np.clip((m[..., 3] - 40) / (225 - 40), 0, 1)
    n, lab, st, _ = cv2.connectedComponentsWithStats((a > .3).astype(np.uint8)); small = np.isin(lab, [i for i in range(1, n) if st[i, 4] < 260]); a[cv2.dilate(small.astype(np.uint8), np.ones((5, 5))) > 0] = 0
    a[cv2.dilate((lab > 0).astype(np.uint8), np.ones((7, 7))) == 0] = 0
    if trim: ys, xs = np.where(a > .3); y0, y1, x0, x1 = max(0, ys.min() - 2), ys.max() + 3, max(0, xs.min() - 2), xs.max() + 3; m, a = m[y0:y1, x0:x1], a[y0:y1, x0:x1]
    s = min(1, size / max(a.shape)); wh = (round(a.shape[1] * s), round(a.shape[0] * s)); c = cv2.resize(m[..., :3] * a[..., None], wh, interpolation=cv2.INTER_AREA); a = cv2.resize(a, wh, interpolation=cv2.INTER_AREA)
    k = (a > .9).astype(np.float32); src = np.where(k[..., None] > 0, c / np.maximum(a, 1e-3)[..., None], 0); col = src.copy(); done = k > 0
    for r in (2, 5, 14, 40, 120):
        w = cv2.GaussianBlur(k, (0, 0), r); f = cv2.GaussianBlur(src * k[..., None], (0, 0), r) / np.maximum(w, 1e-4)[..., None]; pick = ~done & (w > .01); col[pick] = f[pick]; done |= pick
    Image.fromarray(np.dstack([col, a * 255]).clip(0, 255).astype(np.uint8), 'RGBA').save(OUT + name + '.webp', quality=86, method=6, exact=True, alpha_quality=90); print(f"  {name}: {wh[0] / wh[1]:.4f},")
for n, name, size in [('c_men', 'men', 2048), ('c_rock', 'rock', 2048), ('r_man', 'wader', 1400), ('r_sky', 'sun', 1600), ('a_archer', 'archer', 1500), ('a_arrow', 'arrow', 1600), ('a_tortoise', 'tortoise', 1200), ('a_apple', 'apple', 560), ('t_hand', 'hand', 1600), ('o_basket', 'basket', 1300)]: pack(Image.open(D + n + '.png'), name, size)
# the wave machine has to run for ever: keep a whole number of crests and melt the seam
w = np.asarray(Image.open(D + 'r_wave.png').convert('RGBA')).astype(np.float32); a = w[..., 3]; ys = np.where((a > 120).sum(1) > 60)[0]; w = w[ys.min():ys.max() + 1]; g = w[..., 1] * w[..., 3] / 255; W = w.shape[1]
p = min(range(W * 4 // 7, W - 160), key=lambda s: np.abs(g[:, :150] - g[:, s:s + 150]).mean()); f = np.clip((np.arange(150) - 20) / 110, 0, 1)[None, :, None]; print('wave period', p, W)
t = w[:, :p].copy(); t[:, :150] = w[:, p:p + 150] * (1 - f) + t[:, :150] * f; pack(Image.fromarray(t.clip(0, 255).astype(np.uint8), 'RGBA'), 'wave', 2048, False)
