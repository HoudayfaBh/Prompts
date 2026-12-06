"""Write every OTTO picture to site/public/otto and the measurements to site/otto/art.json."""
import json, os, numpy as np, cv2
from PIL import Image
OUT = '../../site/public/otto/'; os.makedirs(OUT, exist_ok=True)
art = {}
def save(arr, name, q=88, maxw=None):
    """arr: BGRA or BGR uint8."""
    if maxw and arr.shape[1] > maxw:
        s = maxw / arr.shape[1]; arr = cv2.resize(arr, (maxw, round(arr.shape[0] * s)), interpolation=cv2.INTER_AREA)
    mode = cv2.COLOR_BGRA2RGBA if arr.shape[2] == 4 else cv2.COLOR_BGR2RGB
    Image.fromarray(cv2.cvtColor(arr, mode)).save(OUT + name + '.webp', quality=q, method=6, alpha_quality=96)
    print('%-14s %5dx%-5d %6.0f kB' % (name, arr.shape[1], arr.shape[0], os.path.getsize(OUT + name + '.webp') / 1024))
    return arr.shape[1], arr.shape[0]
def trim(im, pad=4):
    ys, xs = np.nonzero(im[..., 3] > 8)
    x0, y0 = max(xs.min() - pad, 0), max(ys.min() - pad, 0); x1, y1 = min(xs.max() + pad + 1, im.shape[1]), min(ys.max() + pad + 1, im.shape[0])
    return im[y0:y1, x0:x1], (int(x0), int(y0))
def over_screen(im, glass, lo=34, hi=64):
    """Whatever is not black inside the glass (fingers), as its own cut-out; returns crop and its offset."""
    h, w = im.shape[:2]; lum = cv2.GaussianBlur(im[..., :3].max(-1).astype(np.float32), (0, 0), 1.0)
    m = np.zeros((h, w), np.uint8); cv2.fillConvexPoly(m, np.round(np.array(glass) * 8).astype(np.int32), 255, cv2.LINE_AA, 3)
    a = cv2.GaussianBlur(np.clip((lum - lo) / (hi - lo), 0, 1), (0, 0), 0.7) * (m / 255.) * (im[..., 3] / 255.)
    f = np.dstack([im[..., :3], (a * 255 + .5).astype(np.uint8)])
    xs = np.round(np.array(glass)[:, 0]).astype(int); ys = np.round(np.array(glass)[:, 1]).astype(int)
    x0, y0, x1, y1 = xs.min() - 2, ys.min() - 2, xs.max() + 2, ys.max() + 2
    return f[y0:y1, x0:x1], (int(x0), int(y0))

# ---- hero
hero = cv2.imread('work/hero.png', cv2.IMREAD_UNCHANGED)
glassA = [[978.0, 1109.85], [2521.58, 1110.0], [2534.74, 2023.02], [959.27, 2023.03]]
w, h = save(hero, 'hero', 86); save(hero, 'hero-s', 84, 1752)
# what lies over the screen, each on its own (a clipped half of one picture is rasterised small and blurs when zoomed):
# the two sets of fingertips from the 4x upscale (work/grips_up.png = crops at (940,1380) and (2400,1380), 160x440 each), and the chin
full = cv2.imread('gen/a_hug.png', cv2.IMREAD_UNCHANGED)
up = cv2.imread('work/grips_up.png'); grips = {}
for name, x0, col in (('l', 940, 0), ('r', 2400, 640)):
    t = up[:, col:col + 640]
    lum = cv2.GaussianBlur(t.max(-1).astype(np.float32), (0, 0), 2.2)
    m = np.zeros(t.shape[:2], np.uint8)
    cv2.fillConvexPoly(m, np.round((np.array(glassA) - [x0, 1380]) * 4 * 8).astype(np.int32), 255, cv2.LINE_AA, 3)
    al = cv2.GaussianBlur(np.clip((lum - 34) / 30, 0, 1), (0, 0), 1.4) * (m / 255.)
    p = np.dstack([t, (al * 255 + .5).astype(np.uint8)])
    p = cv2.resize(p, None, fx=.5, fy=.5, interpolation=cv2.INTER_AREA)          # 2x the photograph
    p, (tx, ty) = trim(p, 2)
    pw, ph = save(p, 'hero-grip-' + name, 92)
    grips[name] = {'at': [x0 + tx / 2, 1380 + ty / 2], 'size': [pw / 2, ph / 2]}
fing, off = over_screen(full, glassA)
chin = fing[0:60, 600:1000]; chin, (tx, ty) = trim(chin, 2)
pw, ph = save(chin, 'hero-chin', 92)
grips['c'] = {'at': [off[0] + 600 + tx, off[1] + ty], 'size': [pw, ph]}
faces = json.load(open('work/faces.json')); save(cv2.imread('work/faces.png', cv2.IMREAD_UNCHANGED), 'hero-faces', 90)
art['hero'] = {'size': [w, h], 'glass': glassA, 'line': 2086, 'grips': grips, 'faces': faces}

# ---- about (lying on the floor)
b = cv2.imread('gen/b_floor.png', cv2.IMREAD_UNCHANGED)
glassB = [[89.22, 1206.35], [910.71, 1190.25], [996.12, 1756.32], [176.98, 1844.81]]
bt, (ox, oy) = trim(b); art_about_off = (ox, oy)
w, h = save(bt, 'about', 84)
fing, off = over_screen(b, glassB)
fw, fh = save(fing, 'about-fingers', 90)
art['about'] = {'size': [w, h], 'glass': [[x - ox, y - oy] for x, y in glassB], 'fingers': {'at': [off[0] - ox, off[1] - oy], 'size': [fw, fh]}}

# ---- contact (the wave)
c = cv2.imread('gen/c_wave.png', cv2.IMREAD_UNCHANGED)
cb = cv2.imread('work/contact_b.png', cv2.IMREAD_UNCHANGED)
both = np.maximum(c[..., 3], cb[..., 3]); tmp = c.copy(); tmp[..., 3] = both
_, (ox, oy) = trim(tmp); ys, xs = np.nonzero(both > 8); x1, y1 = min(xs.max() + 5, c.shape[1]), min(ys.max() + 5, c.shape[0])
CW = 1500; sc = CW / (x1 - ox)
w, h = save(c[oy:y1, ox:x1], 'contact', 84, CW); save(cb[oy:y1, ox:x1], 'contact-wave', 84, CW)
bl = json.load(open('work/blinks.json'))
def patch(src, name, meta, ox, oy, sc):
    im = cv2.imread(src, cv2.IMREAD_UNCHANGED)
    if sc != 1: im = cv2.resize(im, None, fx=sc, fy=sc, interpolation=cv2.INTER_AREA)
    pw, ph = save(im, name, 90)
    return {'at': [round((meta['at'][0] - ox) * sc, 2), round((meta['at'][1] - oy) * sc, 2)], 'size': [pw, ph]}
art['contact'] = {'size': [w, h], 'blink': patch('work/c_blinkpatch.png', 'contact-blink', bl['contact'], ox, oy, sc)}
art['about']['blink'] = patch('work/b_blinkpatch.png', 'about-blink', bl['about'], art_about_off[0], art_about_off[1], 1)
# the small portrait beside the services list: the head alone
a_full = cv2.imread('gen/a_hug.png', cv2.IMREAD_UNCHANGED)
save(a_full[0:1200, 1150:2350], 'me', 86, 600)

# ---- project pictures
can, _ = trim(cv2.imread('gen/p_can.png', cv2.IMREAD_UNCHANGED)); save(can, 'p-can', 86, 420)
radio, _ = trim(cv2.imread('gen/p_radio.png', cv2.IMREAD_UNCHANGED)); save(radio, 'p-radio', 86, 1200)
def split(src, names, maxh):
    im = cv2.imread(src, cv2.IMREAD_UNCHANGED)
    n, lab, st, _ = cv2.connectedComponentsWithStats((cv2.dilate(im[..., 3], np.ones((25, 25), np.uint8)) > 8).astype(np.uint8), 8)
    big = sorted([i for i in range(1, n) if st[i, cv2.CC_STAT_AREA] > 20000], key=lambda i: st[i, 0])
    out = {}
    for i, name in zip(big, names):
        x, y, ww, hh = st[i, :4]; part = im[y:y + hh, x:x + ww].copy(); part[..., 3][lab[y:y + hh, x:x + ww] != i] = 0
        part, _ = trim(part)
        if part.shape[0] > maxh: part = cv2.resize(part, (round(part.shape[1] * maxh / part.shape[0]), maxh), interpolation=cv2.INTER_AREA)
        out[name] = save(part, name, 86)
    return out
art['pots'] = split('gen/p_pots.png', ['p-pot1', 'p-pot2', 'p-pot3'], 900)
art['plants'] = split('gen/p_plants.png', ['p-plant1', 'p-plant2', 'p-plant3'], 820)
json.dump(art, open('../../site/otto/art.json', 'w'), indent=1)

# ---- the four previews as stills (captured from the page itself: scratch steps_stills.mjs), for the phone's laptop screens
for i in range(4):
    st = cv2.imread('work/still_%d.png' % i)
    hh, ww = st.shape[:2]; cw = round(hh * 1.66); x0 = (ww - cw) // 2
    save(st[:, x0:x0 + cw], 's-%d' % i, 80, 760)
