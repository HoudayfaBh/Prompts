# Exports RESONANCE's black-and-white sources to site/public/resonance as green duotone WebP
# (full + "-s" for phones). Every picture goes through the same ink ramps.
# Run with a venv that has pillow + numpy:  python art/resonance/export.py [names...]
import sys
from pathlib import Path
import numpy as np
from PIL import Image

here = Path(__file__).parent
gen = here / 'gen'
out = here.parent.parent / 'site' / 'public' / 'resonance'
out.mkdir(parents=True, exist_ok=True)


def hexrgb(h):
    h = h.lstrip('#')
    return [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]


RAMPS = {
    # pictures on the pale paper: forest shadows, emerald mids, mint lights, paper highs
    'jade': [(0.00, '#05241a'), (0.22, '#0a4a33'), (0.45, '#0d7550'), (0.66, '#4fae7f'),
             (0.84, '#b9e3c7'), (1.00, '#eef3ec')],
    # the dark work section
    'night': [(0.00, '#03130d'), (0.28, '#08382a'), (0.55, '#0f6e4b'), (0.78, '#62b88b'),
              (1.00, '#e6f2e7')],
    # the hero shell on the emerald field: pushed light so it stands off the ground
    'shell': [(0.00, '#021a10'), (0.20, '#063d28'), (0.42, '#0c6545'), (0.62, '#3fa577'),
              (0.80, '#a8e2bf'), (1.00, '#f3fbf4')],
}


def ramp(name):
    stops = RAMPS[name]
    xs = np.array([s[0] for s in stops])
    cs = np.array([hexrgb(s[1]) for s in stops])
    t = np.linspace(0, 1, 1024)
    return np.stack([np.interp(t, xs, cs[:, c]) for c in range(3)], 1)


def duotone(img, ramp_name, lo=0.8, hi=99.5, gamma=1.0):
    a = np.asarray(img.convert('RGBA')).astype(np.float32) / 255
    rgb, alpha = a[..., :3], a[..., 3]
    lum = rgb[..., 0] * 0.2126 + rgb[..., 1] * 0.7152 + rgb[..., 2] * 0.0722
    sel = lum[alpha > 0.5] if (alpha > 0.5).any() else lum
    l0, l1 = np.percentile(sel, [lo, hi])
    lum = np.clip((lum - l0) / max(1e-4, l1 - l0), 0, 1) ** gamma
    col = ramp(ramp_name)[(lum * 1023).astype(np.int32)]
    return Image.fromarray((np.concatenate([col, alpha[..., None]], -1) * 255 + 0.5).astype(np.uint8))


# name: (source, ramp, full max width, small max width, quality, gamma)
jobs = {
    'shell':    ('hero_shell.png', 'shell', 1500, 760, 86, 1.0),
    'p-listen': ('p_listen.png', 'jade', 2688, 1200, 82, 1.0),
    'p-tune':   ('p_tune.png', 'jade', 2688, 1200, 82, 0.95),
    'p-move':   ('p_move.png', 'jade', 2688, 1200, 82, 1.1),
    'w-tea':    ('w_tea.png', 'night', 2048, 1100, 82, 1.0),
    'w-rail':   ('w_rail.png', 'night', 2048, 1100, 82, 1.0),
    'w-fern':   ('w_fern.png', 'night', 2048, 1100, 82, 1.0),
    'w-gallery': ('w_gallery.png', 'night', 2048, 1100, 82, 1.0),
    # square crops for the approach disc faces: (cx, cy, side as a fraction of the height)
    'd-voice':  ('p_listen.png', 'jade', 1024, 560, 84, 1.0, (0.36, 0.58, 0.8)),
    'd-tone':   ('p_tune.png', 'jade', 1024, 560, 84, 0.95, (0.64, 0.5, 1.0)),
    'd-move':   ('p_move.png', 'jade', 1024, 560, 84, 1.1, (0.5, 0.45, 0.9)),
    'c-strategy': ('c_strategy.png', 'jade', 900, 600, 82, 1.0),
    'c-campaigns': ('c_campaigns.png', 'jade', 900, 600, 82, 1.0),
    'c-digital': ('c_digital.png', 'jade', 900, 600, 82, 1.0),
    'c-content': ('c_content.png', 'jade', 900, 600, 82, 1.0),
}

only = set(sys.argv[1:])
for name, job in jobs.items():
    src, rp, wf, ws, q, g = job[:6]
    if only and name not in only:
        continue
    p = gen / src
    if not p.exists():
        print('missing', p)
        continue
    src_im = Image.open(p)
    if len(job) > 6:
        cx, cy, f = job[6]
        side = round(src_im.height * f)
        x0 = min(max(0, round(cx * src_im.width - side / 2)), src_im.width - side)
        y0 = min(max(0, round(cy * src_im.height - side / 2)), src_im.height - side)
        src_im = src_im.crop((x0, y0, x0 + side, y0 + side))
    im = duotone(src_im, rp, gamma=g)
    if np.asarray(im)[..., 3].min() == 255:
        im = im.convert('RGB')
    for suffix, w in (('', wf), ('-s', ws)):
        r = im if im.width <= w else im.resize((w, round(im.height * w / im.width)), Image.LANCZOS)
        r.save(out / f'{name}{suffix}.webp', quality=q, method=6)
    print(name, im.size)
