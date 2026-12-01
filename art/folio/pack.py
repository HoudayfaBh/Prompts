"""Stills and screenshots into site/public/folio. usage: pack.py <folder of screenshots>"""
import sys
from PIL import Image
OUT = '../../site/public/folio/'
for n, w in dict(look=900, shape=900, build=900, tune=900, vessel=1100, fan=1800).items():
    im = Image.open(n + '.png').convert('RGB'); im.resize((w, round(w * im.height / im.width)), Image.LANCZOS).save(f'{OUT}{n}.webp', quality=84, method=6)
PICK = dict(architect=[2, 3], cartographia=[4, 5], solitude=[2, 6], unwritten=[4, 5], terra=[3, 6], hive=[3, 6], ronin=[1, 3], stride=[2, 4], vista=[3, 6], surface=[1, 3], marionette=[3], clause=[1], abyss=[1], obsidian=[1])
for s, ks in PICK.items():
    for i, k in enumerate(ks, 1):
        im = Image.open(f'{sys.argv[1]}/{s}-{k}.jpg').convert('RGB').resize((1440, 900), Image.LANCZOS); im.save(f'{OUT}{s}-{i}.webp', quality=80, method=6)
