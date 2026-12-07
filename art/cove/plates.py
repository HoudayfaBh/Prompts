# COVE: export a generated still as the plate the site shows.
#
#   plates.py <gen name> <plate name> [<gen name> <plate name> ...]
#
# Crops to exactly 16:9, then writes <plate>.jpg (2560x1440) and <plate>-m.jpg (1600x900, phones)
# into site/public/cove, and frames/<gen name>.png (1920x1080) for the clip model.
import sys
from pathlib import Path
from PIL import Image

HERE = Path(__file__).parent
OUT = HERE / '../../site/public/cove'
OUT.mkdir(parents=True, exist_ok=True)
(HERE / 'frames').mkdir(exist_ok=True)

args = sys.argv[1:]
for gen, plate in zip(args[0::2], args[1::2]):
    im = Image.open(HERE / 'gen' / f'{gen}.png').convert('RGB')
    w, h = im.size
    ch = round(w * 9 / 16)
    top = (h - ch) // 2
    im = im.crop((0, top, w, top + ch))
    im.resize((2560, 1440), Image.LANCZOS).save(OUT / f'{plate}.jpg', quality=86, progressive=True, optimize=True)
    im.resize((1600, 900), Image.LANCZOS).save(OUT / f'{plate}-m.jpg', quality=82, progressive=True, optimize=True)
    im.resize((1920, 1080), Image.LANCZOS).save(HERE / 'frames' / f'{gen}.png')
    print(plate, [f'{(OUT / n).stat().st_size / 1e3:.0f} kB' for n in (f'{plate}.jpg', f'{plate}-m.jpg')])
