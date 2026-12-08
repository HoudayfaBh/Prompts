"""AMPLIFY art export: gradient-map the black-and-white photos into the orange
family, crop cards to 4:5, and write webp files into site/amplify/img."""
import numpy as np
from PIL import Image
from pathlib import Path

HERE = Path(__file__).parent
OUT = HERE.parent.parent / 'site' / 'amplify' / 'img'
OUT.mkdir(parents=True, exist_ok=True)

def hexrgb(h):
    h = h.lstrip('#'); return np.array([int(h[i:i+2], 16) for i in (0, 2, 4)], float)

MAPS = {
    'sun':   [(0, '#250a02'), (.38, '#b8340a'), (.62, '#ff5a1f'), (.84, '#ffa274'), (1, '#fff1e6')],
    'ember': [(0, '#100502'), (.5, '#5e1a05'), (.78, '#e8480f'), (1, '#ffc29f')],
    'pale':  [(0, '#6e1f04'), (.35, '#f0480f'), (.7, '#ffa07a'), (1, '#fff6ef')],
}

def gmap(img, name, gamma=1.0):
    g = np.asarray(img.convert('L'), float) / 255.0
    g = g ** gamma
    stops = MAPS[name]
    xs = [s for s, _ in stops]; cs = np.stack([hexrgb(c) for _, c in stops])
    out = np.stack([np.interp(g, xs, cs[:, k]) for k in range(3)], -1)
    return Image.fromarray(np.clip(out, 0, 255).astype(np.uint8))

def crop_ratio(im, ratio, cy=.5, cx=.5):
    w, h = im.size
    if w / h > ratio:
        nw = int(h * ratio); x = int((w - nw) * cx); return im.crop((x, 0, x + nw, h))
    nh = int(w / ratio); y = int((h - nh) * cy); return im.crop((0, y, w, y + nh))

def band(im):
    """Strip flat letterbox bars (rows with almost no variation)."""
    a = np.asarray(im.convert('L'), float)
    var = a.std(1)
    rows = np.where(var > 3)[0]
    return im.crop((0, rows[0] + 4, im.width, rows[-1] - 4))

G = HERE / 'gen'
cards = {  # name: (map, crop centre y)
    'c_identity': ('sun', .55), 'c_campaign': ('pale', .5), 'c_packaging': ('ember', .45),
    'c_social': ('sun', .4), 'c_launch': ('ember', .4), 'c_content': ('pale', .5), 'c_reach': ('sun', .5),
}
for n, (m, cy) in cards.items():
    im = Image.open(G / f'{n}.png')
    if n == 'c_reach': im = band(im)
    im = crop_ratio(im, 4 / 5, cy)
    gmap(im, m).resize((560, 700), Image.LANCZOS).save(OUT / f'{n}.webp', quality=82, method=6)

for n in ['w_northbound', 'w_softhours', 'w_kiln', 'w_lowtide', 'w_field', 'w_orchard']:
    im = Image.open(G / f'{n}.png')
    gmap(im, 'sun').save(OUT / f'{n}.webp', quality=80, method=6)

bust = Image.open(G / 'bust.png').convert('RGBA')
bust = bust.crop(bust.getchannel('A').point(lambda v: 255 if v > 8 else 0).getbbox())
bust.save(OUT / 'bust.webp', quality=88, method=6)
bust.resize((bust.width * 820 // bust.height * 1, 820) if False else (round(bust.width * 1100 / bust.height), 1100), Image.LANCZOS).save(OUT / 'bust-s.webp', quality=86, method=6)
print('bust', bust.size)
