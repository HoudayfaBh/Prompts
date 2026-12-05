"""Backgrounds: the picture and film plates the designs are built on.

Writes small previews to site/public/plates/ and the list the platform
reads to catalog/backgrounds.json. Only flat images and videos: no 3D maps,
textures, cut-outs or masks. Run from the repo root: python3 scripts/backgrounds.py
"""
import json, os, re, subprocess
from PIL import Image

FF = '/Applications/Screen Studio.app/Contents/Resources/app.asar.unpacked/bin/ffmpeg-darwin-arm64'
PUB = 'site/public'
OUT = f'{PUB}/plates'

# design: [(file under site/public/<design>/, name)], in order. Only pictures
# that fill a hero or a whole section; no tiles, inline pictures, shop photos,
# texture layers or 3D maps.
PICKS = {
    'aurel': [
        ('dusk.webp', 'Dusk lake'),
        ('night.webp', 'Night sky'),
        ('dawn.webp', 'Dawn mist'),
    ],
    'calea': [
        ('hero.webp', 'Pool house'),
        ('terrace.webp', 'Terrace'),
        ('dusk.webp', 'Pool at dusk'),
    ],
    'chronos': [
        ('worn.webp', 'On the wrist'),
    ],
    'forma': [
        ('wall.webp', 'Blue garden'),
    ],
    'hive': [
        ('hero.mp4', 'Ant at work'),
        ('bridge.webp', 'Ant bridge'),
    ],
    'linea': [
        ('dawn.webp', 'Alpine dawn'),
        ('north-lake.webp', 'Alpine lake'),
    ],
    'musashi': [
        ('near.jpg', 'Ink mountains'),
    ],
    'passage': [
        ('img/hall.webp', 'Grand hall'),
        ('img/border.webp', 'Border crossing'),
        ('img/viaduct.webp', 'Viaduct'),
        ('img/arrival.webp', 'Riviera station'),
        ('img/harbour.webp', 'Harbour sunset'),
    ],
    'pigment': [
        ('img/hero.webp', 'The colourman'),
        ('img/valley.webp', 'Valley'),
        ('img/cave.webp', 'Cave hands'),
        ('img/furnace.webp', 'Furnace'),
        ('img/macro.webp', 'Lapis'),
    ],
    'singularity': [
        ('script.webp', 'Equations'),
    ],
    'solitude': [
        ('drift.mp4', 'Lantern field'),
        ('leave.mp4', 'Open door'),
        ('wander.mp4', 'Falling star'),
        ('remember.mp4', 'Lake house'),
        ('see.mp4', 'Light rift'),
        ('return.mp4', 'Homecoming'),
        ('garden.webp', 'Night garden'),
    ],
    'sumi': [
        ('storm.webp', 'Ink storm'),
        ('red.webp', 'Red ink'),
    ],
    'terra': [
        ('poster.webp', 'Canyon house'),
    ],
    'tideline': [
        ('hero.webp', 'Cliff house'),
    ],
    'verdant': [
        ('garden.webp', 'Water garden'),
        ('river.webp', 'River steps'),
        ('roof.webp', 'Roof walk'),
        ('quarry.webp', 'Quarry walk'),
        ('winter.webp', 'Winter garden'),
    ],
}

def thumb(img, dest):
    img = img.convert('RGB')
    img.thumbnail((900, 900), Image.LANCZOS)
    img.save(dest, 'WEBP', quality=78, method=6)
    return img.size

os.makedirs(OUT, exist_ok=True)
items = []
for design, files in PICKS.items():
    for f, title in files:
        src = f'{PUB}/{design}/{f}'
        assert os.path.exists(src), src
        name = re.sub(r'\.\w+$', '', f).replace('/', '-')
        t = f'{OUT}/{design}-{name}.webp'
        if f.endswith('.mp4'):
            still = src[:-4] + '.webp'
            if os.path.exists(still):
                img = Image.open(still)
            else:
                frame = f'{OUT}/.frame.png'
                subprocess.run([FF, '-nostdin', '-loglevel', 'error', '-y', '-ss', '1', '-i', src, '-frames:v', '1', frame], check=True)
                img = Image.open(frame)
            probe = subprocess.run([FF, '-nostdin', '-hide_banner', '-i', src], capture_output=True, text=True).stderr
            w, h = map(int, re.search(r'Video:.*?, (\d{3,5})x(\d{3,5})', probe).groups())
            thumb(img, t)
            if os.path.exists(f'{OUT}/.frame.png'): os.remove(f'{OUT}/.frame.png')
            kind = 'video'
        else:
            img = Image.open(src)
            w, h = img.size
            thumb(img, t)
            kind = 'image'
        items.append({
            'design': design, 'kind': kind, 'name': title,
            'src': f'{design}/{f}', 'thumb': f'plates/{design}-{name}.webp',
            'w': w, 'h': h, 'kb': os.path.getsize(src) // 1024,
        })

keep = {os.path.basename(i['thumb']) for i in items}
for f in os.listdir(OUT):
    if f.endswith('.webp') and f not in keep: os.remove(f'{OUT}/{f}')
json.dump(items, open('catalog/backgrounds.json', 'w'), indent=1)
print(len(items), 'backgrounds,', sum(i['kind'] == 'video' for i in items), 'videos')
