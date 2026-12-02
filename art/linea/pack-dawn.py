# The dawn backdrop for the opening: full size for desktop, half for phones.
from PIL import Image
im = Image.open('dawn.png').convert('RGB')
out = '../../site/public/linea/'
im.save(out + 'dawn.webp', quality=86, method=6)
im.resize((im.width // 2, im.height // 2), Image.LANCZOS).save(out + 'dawn-s.webp', quality=84, method=6)
print(im.size)
