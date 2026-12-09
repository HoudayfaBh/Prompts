# Exports STUDIO 04 stills to site/public/studio04 as WebP (full + "-s" for phones).
# Swap any picture in gen/ (same name) and rerun: the site needs no other change.
#   python3 art/studio04/export.py
from pathlib import Path
from PIL import Image

here = Path(__file__).parent
gen = here / 'gen'
out = here.parent.parent / 'site' / 'public' / 'studio04'
out.mkdir(parents=True, exist_ok=True)

# name: longest side for desktop, for phones
SIZES = {
    'h1': (1400, 900), 'h2': (1400, 900), 'h3': (1400, 900),
    'f1': (1400, 900), 'f2': (1400, 900), 'f3': (1400, 900), 'f4': (1400, 900),
    'w1': (1500, 900), 'w2': (1500, 900), 'w3': (1500, 900), 'w4': (1500, 900), 'w5': (1400, 900), 'w6': (1500, 900),
}
for n, (full, small) in SIZES.items():
    im = Image.open(gen / f'{n}.png').convert('RGB')
    for suffix, m in (('', full), ('-s', small)):
        k = m / max(im.size)
        r = im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS) if k < 1 else im
        r.save(out / f'{n}{suffix}.webp', 'WEBP', quality=84, method=6)
    print(n, r.size)
