# Installs the photographs of the six buildings: gen/p{k}{a,b,c}.png -> site/public/monolith/w{k}-{a,b,c}.webp and a small -s.webp for the slab.
import os, sys
from PIL import Image
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '..', '..', 'site', 'public', 'monolith')
W, H = 2400, 1350
done = []
for k in range(1, 7):
    for v in 'abc':
        src = os.path.join(HERE, 'gen', f'p{k}{v}.png')
        if not os.path.exists(src):
            print('missing', f'p{k}{v}')
            continue
        im = Image.open(src).convert('RGB')
        w, h = im.size
        # the stills come back a touch off 16:9: crop evenly to it, never stretch
        if w * 9 > h * 16:
            nw = round(h * 16 / 9); im = im.crop(((w - nw) // 2, 0, (w - nw) // 2 + nw, h))
        elif w * 9 < h * 16:
            nh = round(w * 9 / 16); im = im.crop((0, (h - nh) // 2, w, (h - nh) // 2 + nh))
        im.resize((W, H), Image.LANCZOS).save(os.path.join(OUT, f'w{k}-{v}.webp'), quality=84, method=6)
        im.resize((480, 270), Image.LANCZOS).save(os.path.join(OUT, f'w{k}-{v}-s.webp'), quality=72, method=6)
        done.append(f'w{k}-{v} from {w}x{h}')
print('\n'.join(done))
