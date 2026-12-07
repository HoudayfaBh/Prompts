# Contact sheets of the captured stills, for choosing what goes on the walls.
import sys, os
from PIL import Image, ImageDraw
cap, covers, out = sys.argv[1], sys.argv[2], sys.argv[3]
slugs = sys.argv[4:]
TW, TH = 320, 200
for page in range(0, len(slugs), 7):
    part = slugs[page:page + 7]
    sheet = Image.new('RGB', (7 * (TW + 4) + 4, len(part) * (TH + 4) + 4), (20, 20, 20))
    d = ImageDraw.Draw(sheet)
    for r, s in enumerate(part):
        files = [os.path.join(covers, f'{s}.webp')] + [os.path.join(cap, f'{s}-{k}.webp') for k in range(6)]
        for c, f in enumerate(files):
            if not os.path.exists(f): continue
            im = Image.open(f).convert('RGB').resize((TW, TH), Image.LANCZOS)
            sheet.paste(im, (4 + c * (TW + 4), 4 + r * (TH + 4)))
            d.text((8 + c * (TW + 4), 6 + r * (TH + 4)), f'{s} {"c" if c == 0 else c - 1}', fill=(255, 255, 0))
    sheet.save(os.path.join(out, f'review_{page // 7}.jpg'), quality=82)
    print('sheet', page // 7, part)
