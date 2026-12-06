"""The other two rooms (about, contact) and the four project pictures.

Rooms: same blue-set key as the hero. The plate keeps only paint; whatever is real becomes a cut-out.
out: site/public/navarro/{about,about-man,contact,contact-man,p-*}.webp, and the numbers are merged into art.json

usage: prep_rest.py   (run from art/navarro)"""
import json, sys, numpy as np, cv2
from scipy import ndimage as ndi
from PIL import Image

OUT = '../../site/public/navarro'
LUM = np.array([0.114, 0.587, 0.299], np.float32)

def key(img, navy=False):
    b, g, r = img[..., 0], img[..., 1], img[..., 2]
    ratio = (b - np.maximum(r, g)) / np.maximum(b, 1e-3)
    t = np.clip((ratio - 0.30) / 0.26, 0, 1)
    a = 1 - t * t * (3 - 2 * t)
    a[b < 0.085] = 1
    if navy:                                   # navy trousers are blue too, but darker than the paint ever gets in his shadow
        lum = img @ LUM                        # (measured: trousers up to 0.17, wall in shadow from 0.23)
        dark = 1 - np.clip((lum - 0.185) / 0.04, 0, 1)
        dark[:, 1106:] = 0                     # only his legs: right of them is the shadow he throws on the wall,
        dark[:1640] = 0                        # and above the hem the plain key is already clean
        a = np.maximum(a, dark)
    core = ndi.binary_opening(a > 0.5, iterations=2)
    lab, n = ndi.label(core)
    sizes = ndi.sum(core, lab, range(1, n + 1))
    keep = np.isin(lab, 1 + np.flatnonzero(sizes > 40000))
    inner = ndi.binary_erosion(ndi.binary_fill_holes(keep), iterations=5)
    a = np.where(inner, 1.0, a) * ndi.binary_dilation(keep, iterations=14)
    return cv2.GaussianBlur(a.astype(np.float32), (0, 0), 0.7)

def room(name, src, navy=False, small=None, hair=0):
    img = cv2.imread(src).astype(np.float32) / 255
    H, W = img.shape[:2]
    a = key(img, navy)
    hole = cv2.dilate((a > 0.004).astype(np.uint8), np.ones((41, 41), np.uint8))   # generous: no hair tips left in the plate
    near = cv2.dilate(hole, np.ones((181, 181), np.uint8)) - hole                  # and single hairs further out, above his shoulders
    med = cv2.medianBlur(np.round(img * 255).astype(np.uint8), 41).astype(np.float32) / 255
    stray = (((med - img) @ LUM) > 0.011) & (near > 0)
    stray[hair:] = False
    hole = np.maximum(hole, cv2.dilate(stray.astype(np.uint8), np.ones((9, 9), np.uint8)))
    sm = cv2.resize(img, (W // 4, H // 4), interpolation=cv2.INTER_AREA)
    m = cv2.resize(hole, (W // 4, H // 4), interpolation=cv2.INTER_NEAREST)
    fill = cv2.inpaint(np.round(sm * 255).astype(np.uint8), m, 6, cv2.INPAINT_TELEA).astype(np.float32) / 255
    paint = cv2.resize(fill, (W, H), interpolation=cv2.INTER_CUBIC)
    aa = a[..., None]
    F = np.clip(np.where(aa > 0.999, img, (img - (1 - aa) * paint) / np.maximum(aa, 0.06)), 0, 1)
    soft = a < 0.985                               # no blue fuzz left in the soft edge
    F[..., 0] = np.where(soft, np.minimum(F[..., 0], 1.06 * np.maximum(F[..., 1], F[..., 2]) + 0.012), F[..., 0])
    plate = np.where(hole[..., None] > 0, paint, img)
    ys, xs = np.nonzero(a > 0.01)
    x0, y0, x1, y1 = max(xs.min() - 10, 0), max(ys.min() - 10, 0), min(xs.max() + 10, W), min(ys.max() + 10, H)
    rgba = np.dstack([F[y0:y1, x0:x1, ::-1], a[y0:y1, x0:x1]])
    Image.fromarray(np.round(rgba * 255).astype(np.uint8), 'RGBA').save(f'{OUT}/{name}-man.webp', 'WEBP', quality=92, alpha_quality=100, method=6)
    Image.fromarray(np.round(np.clip(plate[..., ::-1], 0, 1) * 255).astype(np.uint8)).save(f'{OUT}/{name}.webp', 'WEBP', quality=88, method=6)
    if small:
        Image.fromarray(np.round(img[..., ::-1] * 255).astype(np.uint8)).resize(small, Image.LANCZOS).save(f'{OUT}/{name}-s.webp', 'WEBP', quality=84, method=6)
    chk = np.full_like(img, (0.25, 0.8, 0.25)); chk = F * aa + chk * (1 - aa)
    cv2.imwrite(f'work/chk_{name}.jpg', cv2.resize(np.round(chk * 255).astype(np.uint8), (W // 3, H // 3), interpolation=cv2.INTER_AREA))
    return {'size': [W, H], 'man': [int(x0), int(y0), int(x1 - x0), int(y1 - y0)]}

def picture(name, src, width, q=86):
    im = Image.open(src)
    if im.mode == 'RGBA':
        box = im.getchannel('A').point(lambda v: 255 if v > 8 else 0).getbbox()
        im = im.crop(box)
    h = round(width * im.size[1] / im.size[0])
    im = im.resize((width, h), Image.LANCZOS)
    im.save(f'{OUT}/{name}.webp', 'WEBP', quality=q, alpha_quality=92, method=6)
    return [width, h]

art = json.load(open('../../site/navarro/art.json'))
art['about'] = room('about', 'gen/about_a.png', small=(1280, 1600), hair=1150)
art['contact'] = room('contact', 'gen/contact_a.png', navy=True, small=(1920, 1080), hair=690)
art['pictures'] = {
    'p-bike': picture('p-bike', 'gen/p_bike.png', 1500),
    'p-hotel': picture('p-hotel', 'gen/p_hotel.png', 1600, 84),
    'p-sculpt': picture('p-sculpt', 'gen/p_sculpt.png', 900),
    'p-phones': picture('p-phones', 'gen/p_phones.png', 1000),
}
json.dump(art, open('../../site/navarro/art.json', 'w'), indent=1)
print(art['about'], art['contact'], art['pictures'])
