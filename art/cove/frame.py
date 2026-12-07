# Crop a generated still to exact 16:9 and write the 1920x1080 frame fed to the video model.
import sys
from PIL import Image
for name in sys.argv[1:]:
    im = Image.open(f'gen/{name}.png').convert('RGB')
    w, h = im.size
    th = round(w * 9 / 16)
    top = (h - th) // 2
    im = im.crop((0, top, w, top + th))
    im.resize((1920, 1080), Image.LANCZOS).save(f'frames/{name}.png')
    print(name, (w, h), '->', im.size)
