# Exports MOTIVE's black-and-white sources to site/public/motive as crimson duotone WebP
# (full + "-s" for phones). Every picture goes through the same ink ramps, so the whole
# site shares one set of inks.
# Run with a venv that has pillow + numpy:  python art/motive/export.py [names...]
import sys
from pathlib import Path
import numpy as np
from PIL import Image

here = Path(__file__).parent
gen = here / 'gen'
out = here.parent.parent / 'site' / 'public' / 'motive'
out.mkdir(parents=True, exist_ok=True)


def hexrgb(h):
    h = h.lstrip('#')
    return [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]


# luminance stop -> ink
RAMPS = {
    # the house ramp: oxblood shadows, crimson mids, ivory paper
    'crimson': [(0.00, '#170406'), (0.26, '#5a0710'), (0.50, '#a30f1c'), (0.70, '#c9282f'),
                (0.86, '#edc6b9'), (1.00, '#f5eee3')],
    # for the dark work section: deeper, the crimson held back for the mids
    'night': [(0.00, '#0e0506'), (0.30, '#3b080e'), (0.58, '#8e0f1a'), (0.80, '#d2584f'),
              (1.00, '#f2e8da')],
    # light, almost a print on ivory
    'pale': [(0.00, '#4a060d'), (0.35, '#a3101c'), (0.65, '#e07a6e'), (0.85, '#f0cfc4'),
             (1.00, '#f6f0e6')],
}


def ramp(name):
    stops = RAMPS[name]
    xs = np.array([s[0] for s in stops])
    cs = np.array([hexrgb(s[1]) for s in stops])
    t = np.linspace(0, 1, 1024)
    lut = np.stack([np.interp(t, xs, cs[:, c]) for c in range(3)], 1)
    return lut


def duotone(img, ramp_name, lo=1.0, hi=99.4, gamma=1.0):
    a = np.asarray(img.convert('RGBA')).astype(np.float32) / 255
    rgb, alpha = a[..., :3], a[..., 3]
    lum = rgb[..., 0] * 0.2126 + rgb[..., 1] * 0.7152 + rgb[..., 2] * 0.0722
    sel = lum[alpha > 0.5] if (alpha > 0.5).any() else lum
    l0, l1 = np.percentile(sel, [lo, hi])
    lum = np.clip((lum - l0) / max(1e-4, l1 - l0), 0, 1) ** gamma
    lut = ramp(ramp_name)
    col = lut[(lum * 1023).astype(np.int32)]
    res = np.concatenate([col, alpha[..., None]], -1)
    return Image.fromarray((res * 255 + 0.5).astype(np.uint8))


# name: (source, ramp, full max width, small max width, quality, gamma)
jobs = {
    'horse':      ('hero_horse.png', 'crimson', 1600, 820, 84, 1.05),
    'f-identity': ('face_identity2.png', 'crimson', 2400, 1100, 80, 1.0),
    'f-direction': ('face_direction.png', 'crimson', 2400, 1100, 80, 1.0),
    'f-digital':  ('face_digital.png', 'crimson', 2400, 1100, 80, 0.95),
    'w-halden':   ('work_halden.png', 'night', 2048, 1100, 80, 1.0),
    'w-ardente':  ('work_ardente.png', 'night', 2048, 1100, 80, 1.0),
    'w-kiln':     ('work_kiln.png', 'night', 2048, 1100, 80, 1.0),
    'w-northline': ('work_northline.png', 'night', 2048, 1100, 80, 1.0),
}

only = set(sys.argv[1:])
for name, (src, rp, wf, ws, q, g) in jobs.items():
    if only and name not in only:
        continue
    p = gen / src
    if not p.exists():
        print('missing', p)
        continue
    im = duotone(Image.open(p), rp, gamma=g)
    has_alpha = np.asarray(im)[..., 3].min() < 255
    if not has_alpha:
        im = im.convert('RGB')
    for suffix, w in (('', wf), ('-s', ws)):
        x = im if im.width <= w else im.resize((w, round(im.height * w / im.width)), Image.LANCZOS)
        x.save(out / f'{name}{suffix}.webp', quality=q, method=6, alpha_quality=90)
    print(name, im.size, 'alpha' if has_alpha else '')
