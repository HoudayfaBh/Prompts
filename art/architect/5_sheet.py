"""The cyanotype sheet the drawing is printed on. sheet.png is generated (prompt in sheet.txt).

  python 5_sheet.py
"""
from PIL import Image
im = Image.open('sheet.png').convert('RGB'); w, h = im.size
# the deckle edge and the shadow behind it stay outside the picture
m = int(w * .004); im = im.crop((m, m, w - m, h - m)).resize((3072, 1728), Image.LANCZOS)
im.save('../../site/public/architect/sheet.webp', quality=84, method=6)
im.resize((1536, 864), Image.LANCZOS).save('../../site/public/architect/sheet-s.webp', quality=82, method=6)
