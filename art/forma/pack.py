"""Cuts the generated pictures into what the site ships. python pack.py [name ...]"""
import sys, glob, os, json
import numpy as np
from PIL import Image, ImageFilter
H = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(H, '../../site/public/forma'); os.makedirs(OUT, exist_ok=True)
only = sys.argv[1:]
def src(n): return Image.open(os.path.join(H, n + '.png'))
def save(im, n, q=86): im.save(os.path.join(OUT, n + '.webp'), quality=q, method=6); print(n, im.size, os.path.getsize(os.path.join(OUT, n + '.webp')) // 1024, 'KB')
def want(n): return (not only or n in only) and os.path.exists(os.path.join(H, n + '.png'))

for c in ['saltimbanco', 'limonaia', 'aragosta', 'lepre', 'falena']:
    n = 'plate-' + c
    if not want(n): continue
    im = src(n).convert('RGB'); a = np.asarray(im).astype(int).sum(2)
    # The disc: robust bounds from rows and columns that are mostly not black.
    ys = np.where((a > 90).sum(1) > 60)[0]; xs = np.where((a > 90).sum(0) > 60)[0]
    x0, x1, y0, y1 = xs[0], xs[-1], ys[0], ys[-1]
    print(n, 'bounds', x0, x1, y0, y1)
    disc = im.crop((x0, y0, x1 + 1, y1 + 1)).resize((2048, 2048), Image.LANCZOS)
    save(disc, n, 84)
    yy, xx = np.mgrid[0:2048, 0:2048]; d = np.hypot(xx - 1023.5, yy - 1023.5)
    al = np.clip((1016 - d) / 2, 0, 1)
    rgba = np.dstack([np.asarray(disc), (al * 255).astype(np.uint8)])
    save(Image.fromarray(rgba, 'RGBA').resize((560, 560), Image.LANCZOS), 'disc-' + c, 84)

if want('wall'): save(src('wall').convert('RGB').resize((3072, 1728), Image.LANCZOS), 'wall', 82); save(src('wall').convert('RGB').resize((1536, 864), Image.LANCZOS), 'wall-s', 80)
if want('motifs'): save(src('motifs').convert('RGB').resize((2304, 1536), Image.LANCZOS), 'motifs', 80)
if want('acrobat'):
    im = src('acrobat'); b = im.getchannel('A').point(lambda v: 255 if v > 40 else 0).getbbox(); im = im.crop(b); print('acrobat', b, im.size)
    a = np.asarray(im.getchannel('A')); top = np.where(a[:60].max(0) > 120)[0]; print('soles', top[0] / im.width, top[-1] / im.width)
    save(im.resize((1000, round(1000 * im.height / im.width)), Image.LANCZOS), 'acrobat', 86)
for c in ['limonaia', 'aragosta', 'lepre', 'falena']:
    if want('card-' + c): save(src('card-' + c).convert('RGB').resize((1080, 1350), Image.LANCZOS), 'card-' + c, 82)
for f in sorted(glob.glob(os.path.join(H, 'item-*.png'))):
    n = os.path.basename(f)[:-4]
    if not want(n): continue
    im = Image.open(f).convert('RGBA'); a = np.asarray(im.getchannel('A'))
    b = Image.fromarray(np.where(a > 30, 255, 0).astype(np.uint8)).getbbox(); im = im.crop(b)
    s = 1000 / max(im.size); im = im.resize((round(im.width * s), round(im.height * s)), Image.LANCZOS)
    save(im, n, 84)
if want('table'): save(src('table').convert('RGB').resize((2560, 1440), Image.LANCZOS), 'table', 78); save(src('table').convert('RGB').resize((1280, 720), Image.LANCZOS), 'table-s', 78)
if want('painter'): save(src('painter').convert('RGB').resize((1120, 1400), Image.LANCZOS), 'painter', 80)
if want('stems'):
    im = src('stems')
    # Three stems: each column starts and ends in clear space. Kept with the x of its tip, so that it can be hung on a point.
    for k, (a, b) in enumerate([(20, 540), (560, 1180), (1184, 1784)]):
        st = im.crop((a, 0, b, 2240)); al = np.asarray(st.getchannel('A')); xs = np.where(al[60] > 120)[0]; xb = np.where(al[2232] > 120)[0]
        print('stem', k, 'tip', xs.mean() / st.width, 'base', xb.mean() / st.width, 'aspect', st.width / st.height)
        save(st.resize((round(st.width * .5), 1120), Image.LANCZOS), f'stem-{k}', 84)
