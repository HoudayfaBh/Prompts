# Exports FORMA stills to site/public/forma-agency as WebP (full + "-s" for phones).
# Swap any picture in gen/ (same name) and rerun: the site needs no other change.
#   python3 art/forma-agency/export.py
from pathlib import Path
from PIL import Image

here = Path(__file__).parent
gen = here / 'gen'
out = here.parent.parent / 'site' / 'public' / 'forma-agency'
out.mkdir(parents=True, exist_ok=True)

# name: longest side for desktop, for phones
SIZES = {
    'hero': (2688, 1600),
    'b1': (1536, 1024), 'b2': (1536, 1024), 'b3': (1536, 1024),
    'w1': (1200, 760), 'w2': (1200, 760), 'w3': (1200, 760), 'w4': (1200, 760), 'w5': (1200, 760),
    'a1': (320, 220), 'a2': (320, 220), 'a3': (320, 220),
}
for n, (full, small) in SIZES.items():
    p = gen / f'{n}.png'
    if not p.exists():
        print('missing', n); continue
    im = Image.open(p).convert('RGB')
    for suffix, m in (('', full), ('-s', small)):
        k = m / max(im.size)
        r = im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS) if k < 1 else im
        r.save(out / f'{n}{suffix}.webp', 'WEBP', quality=84 if n != 'hero' else 86, method=6)
    print(n, r.size)
