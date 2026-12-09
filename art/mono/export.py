# Exports MONO & CO. stills to site/public/mono as WebP (full + "-s" for phones).
# Swap any picture in gen/ (same name) and rerun: the site needs no other change.
#   python3 art/mono/export.py
from pathlib import Path
from PIL import Image

here = Path(__file__).parent
gen = here / 'gen'
out = here.parent.parent / 'site' / 'public' / 'mono'
out.mkdir(parents=True, exist_ok=True)

# name: longest side for desktop, for phones
SIZES = {
    'f1': (900, 520), 'f2': (760, 440), 'f3': (760, 440), 'f4': (760, 440), 'b1': (1100, 640),
    'b2': (1200, 700), 'b3': (1200, 700), 'p1': (1150, 680),
    'w1': (1500, 900), 'w2': (1500, 900), 'w3': (1400, 860), 'w4': (1400, 860), 'w5': (1500, 900),
}
for n, (full, small) in SIZES.items():
    im = Image.open(gen / f'{n}.png').convert('RGB')
    for suffix, m in (('', full), ('-s', small)):
        k = m / max(im.size)
        r = im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS) if k < 1 else im
        r.save(out / f'{n}{suffix}.webp', 'WEBP', quality=84, method=6)
    print(n, r.size)
