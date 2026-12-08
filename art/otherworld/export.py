# Exports OTHERWORLD's generated art to site/public/otherworld as WebP (full + "-s" for phones).
# Run with a venv that has pillow + numpy:  python art/otherworld/export.py [names...]
import sys
from pathlib import Path
import numpy as np
from PIL import Image

here = Path(__file__).parent
gen, test = here / 'gen', here / 'test'
out = here.parent.parent / 'site' / 'public' / 'otherworld'
out.mkdir(parents=True, exist_ok=True)

# name: (source, full max width, small max width, quality)
jobs = {
    'sky-day':   (gen / 'sky_day.png', 2560, 1280, 80),
    'sky-dusk':  (gen / 'sky_dusk.png', 2560, 1280, 80),
    'cloud-bank': (gen / 'cloud_bank.png', 2200, 1000, 84),
    'cloud-tower': (gen / 'cloud_tower.png', 1500, 760, 84),
    'cloud-puff': (gen / 'cloud_puff.png', 1700, 820, 84),
    'dusk-bank': (gen / 'dusk_bank.png', 2400, 1100, 84),
    'dusk-tower': (gen / 'dusk_tower.png', 1500, 760, 84),
    'band':      (gen / 'band.png', 2688, 1344, 84),
    'stem-poppy': (gen / 'stem_poppy.png', 1024, 560, 86),
    'stem-umbel': (gen / 'stem_umbel.png', 1024, 560, 86),
    'stem-grass': (gen / 'stem_grass.png', 1024, 560, 86),
    'fly-warm':  (test / 'butterfly_warm.png', 560, 300, 88),
    'fly-blue':  (test / 'butterfly_blue.png', 560, 300, 88),
    'fly-cream': (gen / 'butterfly_cream.png', 560, 300, 88),
    'work-moth': (gen / 'work_moth.png', 1200, 700, 84),
    'work-book': (gen / 'work_book.png', 1200, 700, 84),
    'work-room': (gen / 'work_room.png', 1200, 700, 84),
}


def resize(im: Image.Image, w: int) -> Image.Image:
    if im.width <= w:
        return im
    h = round(im.height * w / im.width)
    if im.mode != 'RGBA':
        return im.resize((w, h), Image.LANCZOS)
    # Resize colour and alpha separately so colour under alpha 0 doesn't go black.
    rgb = im.convert('RGB').resize((w, h), Image.LANCZOS)
    a = im.getchannel('A').resize((w, h), Image.LANCZOS)
    rgb.putalpha(a)
    return rgb


def prepare(name: str, im: Image.Image) -> Image.Image:
    if name.startswith('fly-'):
        # Crop to the wings, centred on the body axis so the hinge is the image centre.
        a = np.array(im.getchannel('A'))
        ys, xs = np.where(a > 8)
        cx = im.width / 2
        half = max(cx - xs.min(), xs.max() - cx) + 6
        box = (int(cx - half), max(0, ys.min() - 6), int(cx + half), min(im.height, ys.max() + 6))
        return im.crop(box)
    if name == 'band':
        # The lower part becomes the page ground: make it fully opaque.
        arr = np.array(im.convert('RGBA'))
        h = arr.shape[0]
        arr[int(h * 0.74):, :, 3] = 255
        return Image.fromarray(arr)
    if name in ('stem-poppy', 'stem-umbel'):
        # Crop, then carry the stalk on downwards (its last rows stretched), so a
        # stem that drifts faster than the page never shows its cut end.
        a = np.array(im.getchannel('A'))
        ys, xs = np.where(a > 4)
        im = im.crop((max(0, xs.min() - 4), max(0, ys.min() - 4), min(im.width, xs.max() + 5), ys.max() - 6))
        strip = im.crop((0, im.height - 30, im.width, im.height))
        ext = int(im.height * 0.7)
        out_im = Image.new('RGBA', (im.width, im.height + ext))
        out_im.paste(im, (0, 0))
        out_im.paste(strip.resize((im.width, ext), Image.BILINEAR), (0, im.height))
        return out_im
    if name.startswith('cloud') or name.startswith('dusk-') or name == 'stem-grass':
        a = np.array(im.getchannel('A'))
        ys, xs = np.where(a > 4)
        return im.crop((max(0, xs.min() - 4), max(0, ys.min() - 4), min(im.width, xs.max() + 5), min(im.height, ys.max() + 5)))
    return im


names = sys.argv[1:] or list(jobs)
for name in names:
    src, w, ws, q = jobs[name]
    if not src.exists():
        print('missing', src)
        continue
    im = Image.open(src)
    im = im.convert('RGBA') if 'A' in im.getbands() else im.convert('RGB')
    im = prepare(name, im)
    for suffix, width in (('', w), ('-s', ws)):
        r = resize(im, width)
        r.save(out / f'{name}{suffix}.webp', 'WEBP', quality=q, method=6, exact=True)
    print(name, im.size, '->', resize(im, w).size)
