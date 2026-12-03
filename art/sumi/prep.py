# prep.py: writes SUMI's web textures to site/public/sumi (full + "-s" half size for phones).
import sys, json, numpy as np, cv2
from PIL import Image
A = sys.path[0]; OUT = A + '/../../site/public/sumi/'
import os; os.makedirs(OUT, exist_ok=True)
def extend(rgb, a):
    # fill transparent pixels with nearby opaque colour (pull-push) so lossy RGB has nothing to bleed
    w = (a > 0.02).astype(np.float32); acc = rgb * w[..., None]; lv = [(acc, w)]
    for _ in range(10):
        acc = cv2.resize(acc, (max(1, acc.shape[1] // 2), max(1, acc.shape[0] // 2)), interpolation=cv2.INTER_AREA)
        w = cv2.resize(w, (acc.shape[1], acc.shape[0]), interpolation=cv2.INTER_AREA); lv.append((acc, w))
    fill = lv[-1][0] / np.maximum(lv[-1][1], 1e-6)[..., None]
    for acc, w in reversed(lv[:-1]):
        fill = cv2.resize(fill, (acc.shape[1], acc.shape[0]), interpolation=cv2.INTER_LINEAR)
        k = np.clip(w * 4, 0, 1)[..., None]; fill = acc / np.maximum(w, 1e-6)[..., None] * k + fill * (1 - k)
    m = (a > 0.98)[..., None]; return np.where(m, rgb, fill)
def save(arr, name, w, q=88):
    im = Image.fromarray(arr); h = round(im.height * w / im.width)
    def rs(size):
        if im.mode != 'RGBA': return im.resize(size, Image.LANCZOS)
        rgb = im.convert('RGB').resize(size, Image.LANCZOS); a = im.getchannel('A').resize(size, Image.LANCZOS)
        rgb.putalpha(a); return rgb
    rs((w, h)).save(OUT + name + '.webp', quality=q, method=6, exact=True)
    rs((w // 2, h // 2)).save(OUT + name + '-s.webp', quality=q, method=6, exact=True)
    print(name, w, h)
def cut(name, w, flip=False):
    p = np.asarray(Image.open(A + f'/{name}.png').convert('RGBA')).astype(np.float32) / 255
    if flip: p = p[:, ::-1]
    al = p[..., 3]
    ys, xs = np.nonzero(al > 0.01); pad = 6
    y0, y1, x0, x1 = max(0, ys.min() - pad), min(p.shape[0], ys.max() + pad), max(0, xs.min() - pad), min(p.shape[1], xs.max() + pad)
    p = p[y0:y1, x0:x1]; al = p[..., 3]
    rgba = np.dstack([extend(p[..., :3], al), al])
    save((rgba * 255 + .5).astype(np.uint8), name, w)
    return (x1 - x0) / (y1 - y0)
info = {}
for n, w in [('storm', 2560), ('red', 2048), ('alcove', 2048), ('w-kumadori', 1360), ('w-forge', 2048), ('w-karasu', 1600)]:
    im = np.asarray(Image.open(A + f'/{n}.png').convert('RGB'))
    save(im, n, w); info[n] = im.shape[1] / im.shape[0]
for n, w in [('dragon', 2400), ('clouds-a', 2880), ('clouds-b', 2048), ('coil', 2400), ('tail', 1200), ('seal', 512)]:
    info[n] = cut(n, w)
# calligraphy: ink amount as a mask (white paper -> 0), kept as a grey picture
c = np.asarray(Image.open(A + '/callig.png').convert('L')).astype(np.float32) / 255
m = np.clip((0.93 - c) / 0.85, 0, 1)
ys, xs = np.nonzero(m > 0.05); y0, y1, x0, x1 = ys.min() - 20, ys.max() + 20, xs.min() - 20, xs.max() + 20
m = m[y0:y1, x0:x1]; info['callig'] = m.shape[1] / m.shape[0]
save((np.dstack([m, m, m]) * 255 + .5).astype(np.uint8), 'callig', 1600)
json.dump(info, open(A + '/info.json', 'w'), indent=1); print(info)
