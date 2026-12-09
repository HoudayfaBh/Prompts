# Exports VELO stills to site/public/velo as WebP (full + "-s" for phones).
# Swap any picture in gen/ (same name) and rerun: the site needs no other change.
#   python3 art/velo/export.py
from pathlib import Path
from PIL import Image

here = Path(__file__).parent
gen = here / 'gen'
out = here.parent.parent / 'site' / 'public' / 'velo'
out.mkdir(parents=True, exist_ok=True)

# name: longest side for desktop, for phones
SIZES = {
    **{f'm{i}': (900, 560) for i in range(1, 7)},
    **{f'c{i}': (1100, 700) for i in range(1, 5)},
    **{f'w{i}': (1536, 900) for i in range(1, 6)},
    **{f'a{i}': (900, 640) for i in range(1, 5)},
}
for n, (full, small) in SIZES.items():
    im = Image.open(gen / f'{n}.png').convert('RGB')
    for suffix, m in (('', full), ('-s', small)):
        k = m / max(im.size)
        r = im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS) if k < 1 else im
        r.save(out / f'{n}{suffix}.webp', 'WEBP', quality=84, method=6)
    print(n, r.size)
