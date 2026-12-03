# Turns the generated stills in art/calea/ into the web assets in site/public/calea/.
# Every picture gets a full size and a small (-s) size for phones.
# Run with any Python that has Pillow + numpy:  python prepare.py
from pathlib import Path
from PIL import Image

here = Path(__file__).parent
out = here.parent.parent / 'site/public/calea'
out.mkdir(parents=True, exist_ok=True)


def save(img, name, width, small, q=84):
    for suffix, w in (('', width), ('-s', small)):
        im = img
        if im.width > w:
            # Pillow resizes RGBA with premultiplied alpha, so cut-out edges stay clean.
            im = im.resize((w, round(im.height * w / im.width)), Image.LANCZOS)
        im.save(out / f'{name}{suffix}.webp', 'WEBP', quality=q, method=6)


# Photographs.
for name, w, s in (('hero', 2560, 1400), ('dusk', 2560, 1400), ('terrace', 2560, 1400), ('interior', 2560, 1400),
                   ('pool', 1500, 860), ('bedroom', 1400, 800), ('cove', 1500, 860), ('roof', 1400, 800), ('detail', 1200, 700)):
    save(Image.open(here / f'{name}.png').convert('RGB'), name, w, s, 82)

# Botanical cut-outs, trimmed to their alpha.
for name in ('flame', 'hibiscus', 'frangipani'):
    im = Image.open(here / f'b-{name}.png').convert('RGBA')
    im = im.crop(im.getchannel('A').point(lambda a: 255 if a > 8 else 0).getbbox())
    save(im, name, 1400, 760, 86)

for f in sorted(out.iterdir()):
    print(f.name, f.stat().st_size // 1024, 'KB')
