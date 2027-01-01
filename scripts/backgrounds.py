"""Backgrounds: the scenes of the heroes that work alone behind a hero section.

scripts/backgrounds/list.mjs says which. scripts/backgrounds/film.mjs films the ones that move
and scripts/backgrounds/shoot.mjs photographs the others, from the running heroes, without
their texts and buttons. This writes them for the site, in site/public/plates/: the picture
(16:9, up to 3840x2160) and a small one for the wall, and of a film the loop itself and a small
one for the wall; and the list the platform reads, catalog/backgrounds.json. From the repo root:

    npm run dev                          (in another window)
    node scripts/backgrounds/film.mjs    (only the scenes without a film yet)
    node scripts/backgrounds/shoot.mjs   (only the scenes without a picture yet)
    python3 scripts/backgrounds.py       (add --check to write nothing, only say what is missing)
"""
import json, os, shutil, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
from PIL import Image, ImageStat

PUB = 'site/public'
OUT = f'{PUB}/plates'
SHOTS = 'node_modules/.cache/promptinspo/backgrounds'
FULL, SMALL = (3840, 2160), (960, 540)

scenes = json.loads(subprocess.run(['node', 'scripts/backgrounds/list.mjs'], capture_output=True, text=True, check=True).stdout)
# A film's picture is its first frame, so that nothing jumps when it starts to play.
source = lambda b: f"{SHOTS}/{b['id']}.png" if 'film' in b or 'file' not in b else f"{PUB}/{b['file']}"
films = lambda b: [f"{SHOTS}/films/{b['id']}{k}.mp4" for k in ('', '-s')] if 'film' in b else []

unfilmed = [b['id'] for b in scenes if not all(map(os.path.exists, films(b)))]
if unfilmed:
    sys.exit(f"No film yet for {', '.join(unfilmed)}: run node scripts/backgrounds/film.mjs")
missing = [b['id'] for b in scenes if not os.path.exists(source(b))]
if missing:
    sys.exit(f"No picture yet for {', '.join(missing)}: run node scripts/backgrounds/shoot.mjs")
if '--check' in sys.argv:
    sys.exit()

def wide(img, crop):
    """The largest 16:9 piece: the sides trimmed equally, or the top and bottom at `crop`."""
    w, h = img.size
    if w * 9 > h * 16:
        n = h * 16 // 9
        return img.crop(((w - n) // 2, 0, (w - n) // 2 + n, h))
    n = w * 9 // 16
    top = round((h - n) * crop)
    return img.crop((0, top, w, top + n))

def make(b):
    full, small = f"plates/{b['id']}.webp", f"plates/{b['id']}-s.webp"
    src = source(b)
    made = [f'{PUB}/{full}', f'{PUB}/{small}']
    newest = max(os.path.getmtime(src), os.path.getmtime('scripts/backgrounds/list.mjs') if src.startswith(PUB) else 0)
    img = None
    if not all(os.path.exists(m) and os.path.getmtime(m) >= newest for m in made):
        img = wide(Image.open(src).convert('RGB'), b.get('crop', 0.5))
        if img.width > FULL[0]: img = img.resize(FULL, Image.LANCZOS)
        img.save(made[0], 'WEBP', quality=90, method=4)
        img.resize(SMALL, Image.LANCZOS).save(made[1], 'WEBP', quality=80, method=6)
    w, h = Image.open(made[0]).size
    light = ImageStat.Stat(Image.open(made[1]).convert('L')).mean[0] > 118
    item = {
        'design': b['design'], 'kind': 'image', 'name': b['name'], 'src': full, 'thumb': small,
        'w': w, 'h': h, 'kb': os.path.getsize(made[0]) // 1024,
        'tags': ['light' if light else 'dark', *b['tags']],
    }
    if 'film' in b:
        # The film is what is downloaded; its picture (`still`) stands in for it while it loads.
        clip = [f"plates/{b['id']}.mp4", f"plates/{b['id']}-s.mp4"]
        for f, to in zip(films(b), clip):
            if not os.path.exists(f'{PUB}/{to}') or os.path.getmtime(f'{PUB}/{to}') < os.path.getmtime(f): shutil.copyfile(f, f'{PUB}/{to}')
        item |= {'kind': 'video', 'src': clip[0], 'still': full, 'loop': clip[1], 'kb': os.path.getsize(f'{PUB}/{clip[0]}') // 1024}
    return item

os.makedirs(OUT, exist_ok=True)
with ThreadPoolExecutor(6) as pool:
    items = list(pool.map(make, scenes))

keep = {os.path.basename(i[k]) for i in items for k in ('src', 'thumb', 'still', 'loop') if k in i}
for f in os.listdir(OUT):
    if f.endswith(('.webp', '.mp4')) and f not in keep: os.remove(f'{OUT}/{f}')
json.dump(items, open('catalog/backgrounds.json', 'w'), indent=1)
print(f"{len(items)} backgrounds ({sum(i['kind'] == 'video' for i in items)} films), {sum(i['kb'] for i in items) / 1024:.0f} MB in full; heaviest {max(items, key=lambda i: i['kb'])['src']}")
