"""Turns the captured frames into what the site loads.

  python3 art/vertigo/build.py            sheets, stills, archive, man
  python3 art/vertigo/build.py films      encode the films (slow); add slugs to do only those
  python3 art/vertigo/build.py review     only the contact sheet of the picks

Per featured work (art/vertigo/work/<slug>/f_*.jpg + times.json):
  s-<slug>.webp     8 stills, 4 x 2, 512 x 320 each: the ribbon's screens
  h-<slug>.webp     the first frame at 1280 x 800: the featured screen at rest
  p-<slug>-N.webp   six stills at 1280 x 800: the project page
  f-<slug>.mp4      the film
"""
import glob, json, os, subprocess, sys
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
OUT = os.path.join(ROOT, 'site/public/vertigo')
FF = '/Applications/Screen Studio.app/Contents/Resources/app.asar.unpacked/bin/ffmpeg-darwin-arm64'
FEATURED = ['calea', 'chronos', 'sumi', 'pigment', 'offseason', 'terra', 'underground', 'cartographia', 'aurel', 'tideline']
ARCHIVE = ['linea', 'prism', 'altitude', 'forma', 'below', 'uniform', 'navarro', 'vector', 'musashi', 'district',
           'aer', 'stride', 'verdant', 'otto', 'unknown', 'cove', 'hive', 'negative', 'other', 'vista',
           'abyss', 'architect', 'folio', 'monolith', 'ronin', 'singularity', 'unwritten', 'vault', 'clause', 'obsidian',
           'surface', 'afterhours']
TW, TH = 512, 320
# where in the film each still is taken (fraction of the scroll); hand-tuned per site after review
PICKS = {
    '*': [0, .12, .25, .38, .5, .63, .76, .9],
    'calea': [0, .12, .25, .36, .5, .63, .70, .9],
    'terra': [0, .12, .25, .38, .5, .63, .76, .84],
}
# films: the busy ones (halftone, fine line work) get a stronger squeeze so no film is heavier than a few MB
CRF = {'*': 29, 'underground': 35, 'cartographia': 34, 'sumi': 31, 'chronos': 31}
os.makedirs(OUT, exist_ok=True)


def frames(slug):
    fs = sorted(glob.glob(os.path.join(HERE, 'work', slug, 'f_*.jpg')))
    t = json.load(open(os.path.join(HERE, 'work', slug, 'times.json')))
    ts = t['frames'][:len(fs)]
    return fs, ts, t


def scroll_span(ts, meta):
    """Time during which the page was actually being scrolled."""
    total = meta['distance'] / meta['speed']
    return ts[0], min(ts[-1], ts[0] + total)


def pick(slug):
    fs, ts, meta = frames(slug)
    a, b = scroll_span(ts, meta)
    out = []
    for f in PICKS.get(slug, PICKS['*']):
        want = a + (b - a) * f
        i = min(range(len(ts)), key=lambda n: abs(ts[n] - want))
        out.append(fs[i])
    return out


def review():
    picks = [pick(s) for s in FEATURED]
    w, h = 300, 188
    sheet = Image.new('RGB', (w * 8, h * len(FEATURED)), (0, 0, 0))
    for r, row in enumerate(picks):
        for c, f in enumerate(row):
            sheet.paste(Image.open(f).convert('RGB').resize((w - 4, h - 4), Image.LANCZOS), (c * w + 2, r * h + 2))
    p = os.path.join(HERE, 'work', 'picks.jpg')
    sheet.save(p, quality=86)
    print('review', p)


def stills():
    for slug in FEATURED:
        ps = pick(slug)
        sheet = Image.new('RGB', (TW * 4, TH * 2))
        for i, f in enumerate(ps):
            im = Image.open(f).convert('RGB')
            sheet.paste(im.resize((TW, TH), Image.LANCZOS), ((i % 4) * TW, (i // 4) * TH))
            if i == 0:
                im.save(os.path.join(OUT, f'h-{slug}.webp'), quality=90, method=6)
            elif i <= 6:
                im.save(os.path.join(OUT, f'p-{slug}-{i}.webp'), quality=84, method=6)
        sheet.save(os.path.join(OUT, f's-{slug}.webp'), quality=84, method=6)
        print('stills', slug)


def archive():
    cols = 6
    rows = (len(ARCHIVE) + cols - 1) // cols
    sheet = Image.new('RGB', (TW * cols, TH * rows))
    for i, slug in enumerate(ARCHIVE):
        im = Image.open(os.path.join(ROOT, 'site/public/covers', f'{slug}.webp')).convert('RGB')
        sheet.paste(im.resize((TW, TH), Image.LANCZOS), ((i % cols) * TW, (i // cols) * TH))
    sheet.save(os.path.join(OUT, 'archive.webp'), quality=82, method=6)
    print('archive', sheet.size)


def man():
    im = Image.open(os.path.join(HERE, 'gen/man_back.png')).convert('RGBA')
    im = im.crop(im.getbbox())
    h = 1100
    im = im.resize((round(im.width * h / im.height), h), Image.LANCZOS)
    im.save(os.path.join(OUT, 'man.webp'), quality=90, method=6)
    print('man', im.size)


def films(only=()):
    for slug in (only or FEATURED):
        fs, ts, meta = frames(slug)
        a, b = scroll_span(ts, meta)
        b = min(ts[-1], b + 0.9)
        lst = os.path.join(HERE, 'work', slug, 'list.txt')
        with open(lst, 'w') as o:
            for i, f in enumerate(fs):
                if ts[i] > b:
                    break
                d = (ts[i + 1] - ts[i]) if i + 1 < len(ts) else 1 / 60
                d = max(1 / 120, min(d, 1 / 30))        # a stall in the page costs nothing in the film
                o.write(f"file '{f}'\nduration {d:.5f}\n")
        dst = os.path.join(OUT, f'f-{slug}.mp4')
        subprocess.run([FF, '-nostdin', '-loglevel', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', lst,
                        '-vf', 'fps=30,scale=1152:720:flags=lanczos', '-c:v', 'libx264', '-preset', 'slow', '-crf', str(CRF.get(slug, CRF['*'])),
                        '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-an', dst], check=True)
        print('film', slug, round(os.path.getsize(dst) / 1e6, 2), 'MB')


if __name__ == '__main__':
    arg = sys.argv[1] if len(sys.argv) > 1 else ''
    if arg == 'review':
        review()
    elif arg == 'films':
        films(sys.argv[2:])
    else:
        review(); stills(); archive(); man()
