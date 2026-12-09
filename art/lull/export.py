# Lull v2: generated stills -> site/public/lull (webp). The v1 session and bedroom photos are retired.
import os
from PIL import Image
O = '../../site/public/lull'; os.makedirs(O, exist_ok=True)
def save(im, name, w, q=82):
    if im.width != w: im = im.resize((w, round(im.height * w / im.width)), Image.LANCZOS)
    im.save(f'{O}/{name}.webp', quality=q, method=6)
save(Image.open('gen/l_cloud.png').convert('RGB'), 'cloud', 1536, 86)
for n in ['c_breath', 'c_rain', 'c_moon', 'c_rest']:
    if not os.path.exists(f'gen/{n}.png'): continue
    im = Image.open(f'gen/{n}.png').convert('RGB')
    if n == 'c_breath':  # the cloud sits small in its frame: crop in around it
        w = im.width; c = round(w * 0.2); im = im.crop((c, round(w * 0.16), w - c, w - round(w * 0.24)))
    save(im, n, 320, 84)
if os.path.exists('gen/w_dream.png'): save(Image.open('gen/w_dream.png').convert('RGB'), 'w_dream', 1000, 82)
print(sorted(os.listdir(O)))
# the hero's soft-focus copy: padded by 15% of the width on every side so the blur can spill, then blurred
from PIL import ImageFilter
src = Image.open('gen/l_cloud.png').convert('RGB').resize((1536, 1024), Image.LANCZOS)
P = round(1536 * 0.15)
pad = Image.new('RGB', (1536 + 2 * P, 1024 + 2 * P), 'black'); pad.paste(src, (P, P))
pad = pad.resize((pad.width // 2, pad.height // 2), Image.LANCZOS).filter(ImageFilter.GaussianBlur(13))
pad.save(f'{O}/cloud-soft.webp', quality=84, method=6)
print('soft', pad.size)
