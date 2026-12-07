# HEAT assets: trims each generated still to its content, writes WebP with alpha.
# lino_*.png -> public/heat/lino-*.webp (square, ink only); cut_*.png -> cut-*.webp (trimmed).
import sys, pathlib
from PIL import Image
here = pathlib.Path(__file__).parent
out = here.parent.parent / 'site' / 'public' / 'heat'
out.mkdir(parents=True, exist_ok=True)
for p in sorted((here / 'gen').glob('*.png')):
    kind, name = p.stem.split('_', 1)
    im = Image.open(p).convert('RGBA')
    a = im.getchannel('A').point(lambda v: 255 if v > 8 else 0)
    box = a.getbbox()
    im = im.crop(box)
    if kind == 'lino':
        # keep only the ink: any paper the model filled in white becomes transparent
        import numpy as np
        px = np.array(im).astype(np.float32)
        lumi = px[..., :3].mean(-1)
        ink = np.clip((215 - lumi) / (215 - 80), 0, 1)
        px[..., 3] *= ink
        px[..., :3] = 0
        im = Image.fromarray(px.astype(np.uint8), 'RGBA')
        s = max(im.size); pad = int(s * 0.04); S = s + 2 * pad
        sq = Image.new('RGBA', (S, S), (0, 0, 0, 0)); sq.paste(im, ((S - im.width) // 2, (S - im.height) // 2))
        im = sq.convert('RGBa').resize((1024, 1024), Image.LANCZOS).convert('RGBA')
    else:
        im = im.convert('RGBa'); im.thumbnail((900, 900), Image.LANCZOS); im = im.convert('RGBA')
    dst = out / f'{kind}-{name}.webp'
    im.save(dst, 'WEBP', quality=88, method=6, exact=True)
    print(dst.name, im.size, dst.stat().st_size // 1024, 'KB')
