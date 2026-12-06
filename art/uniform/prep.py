"""UNIFORM: cut the generated stills down to what the page loads.

  gen/m_<man>.png + seg/<man>.png  ->  site/public/uniform/m_<man>.webp      the man, 1800 px tall
                                       site/public/uniform/m_<man>_x.webp    the same at full size, for the close look
                                       site/public/uniform/k_<man>.png       which pixel is which piece (r, g, b, white)
                                       site/public/uniform/t_<man>.webp      a small one for the line-up strip
  gen/p_<man>_<piece>.png          ->  site/public/uniform/p_<man>_<piece>.webp (+ _s)
  and site/uniform/art.json with every size and where each piece sits on its man.

usage: python prep.py      (any Python with numpy and Pillow; seg.py must have run)
"""
import json
from pathlib import Path

import numpy as np
from PIL import Image

HERE = Path(__file__).parent
ROOT = HERE.parent.parent
OUT = ROOT / 'site' / 'public' / 'uniform'
OUT.mkdir(parents=True, exist_ok=True)

MEN = {
    'coat':  ['coat', 'knit', 'trs', 'shoe'],
    'shirt': ['shirt', 'tee', 'trs', 'shoe'],
    'knit':  ['knit', 'trs', 'shoe', 'bag'],
    'suit':  ['jkt', 'trs', 'polo', 'shoe'],
    'chore': ['jkt', 'roll', 'trs', 'shoe'],
}


def bounds(alpha, thr, pad, w, h):
    ys, xs = np.nonzero(alpha > thr)
    return max(0, xs.min() - pad), max(0, ys.min() - pad), min(w, xs.max() + 1 + pad), min(h, ys.max() + 1 + pad)


def webp(im, path, q=86):
    im.save(path, 'WEBP', quality=q, method=6, alpha_quality=100, exact=False)


MARGIN = 0.07   # clear border round every piece, as a share of its size: room for its soft shadow


def margin(im):
    mx, my = round(im.width * MARGIN), round(im.height * MARGIN)
    out = Image.new('RGBA', (im.width + 2 * mx, im.height + 2 * my), (0, 0, 0, 0))
    out.paste(im, (mx, my))
    return out


seg = json.loads((HERE / 'seg' / 'meta.json').read_text())
art = {'margin': MARGIN, 'men': {}, 'pieces': {}}

for man, pieces in MEN.items():
    im = Image.open(HERE / 'gen' / f'm_{man}.png').convert('RGBA')
    a = np.array(im)[..., 3]
    x0, y0, x1, y1 = bounds(a, 10, 10, im.width, im.height)
    crop = im.crop((x0, y0, x1, y1))
    cw, ch = crop.size
    webp(crop, OUT / f'm_{man}_x.webp', 84)
    webp(crop.resize((round(cw * 1800 / ch), 1800), Image.LANCZOS), OUT / f'm_{man}.webp', 86)
    webp(crop.resize((round(cw * 260 / ch), 260), Image.LANCZOS), OUT / f't_{man}.webp', 82)
    mask = Image.open(HERE / 'seg' / f'{man}.png').convert('RGB').crop((x0, y0, x1, y1))
    mask.resize((round(cw * 1200 / ch), 1200), Image.BILINEAR).save(OUT / f'k_{man}.png', optimize=True)

    # how much of the height is the man himself: his eyes sit about 7% below the top of his head
    spots = []
    for info in seg[man]:
        bx = info['box']
        spots.append({
            'c': [round((info['c'][0] - x0) / cw, 4), round((info['c'][1] - y0) / ch, 4)],
            'box': [round((bx[0] - x0) / cw, 4), round((bx[1] - y0) / ch, 4), round((bx[2] - x0) / cw, 4), round((bx[3] - y0) / ch, 4)],
        })
    # centre of mass of the silhouette, so a man is placed by where he stands and not by an outstretched arm
    ca = np.array(crop)[..., 3] > 128
    cols = ca.sum(0).astype(np.float64)
    cx = float((cols * np.arange(cw)).sum() / cols.sum()) / cw
    feet = ca[int(ch * 0.94):].sum(0).astype(np.float64)
    fx = float((feet * np.arange(cw)).sum() / max(feet.sum(), 1)) / cw
    art['men'][man] = {'w': cw, 'h': ch, 'cx': round(cx, 4), 'fx': round(fx, 4), 'spots': spots}
    print(man, crop.size, 'cx', round(cx, 3), 'feet', round(fx, 3))

    for piece in pieces:
        key = f'{man}_{piece}'
        p = Image.open(HERE / 'gen' / f'p_{key}.png').convert('RGBA')
        pa = np.array(p)
        # GPT leaves a faint haze of near-zero alpha around a cut-out: drop it
        pa[..., 3] = np.where(pa[..., 3] < 14, 0, pa[..., 3])
        p = Image.fromarray(pa)
        bx = bounds(pa[..., 3], 24, 8, p.width, p.height)
        p = p.crop(bx)
        s = 1200 / max(p.size)
        big = p.resize((round(p.width * s), round(p.height * s)), Image.LANCZOS)
        webp(margin(big), OUT / f'p_{key}.webp', 86)
        s = 520 / max(p.size)
        webp(margin(p.resize((round(p.width * s), round(p.height * s)), Image.LANCZOS)), OUT / f'p_{key}_s.webp', 84)
        art['pieces'][key] = {'w': big.width, 'h': big.height}

(ROOT / 'site' / 'uniform').mkdir(exist_ok=True)
(ROOT / 'site' / 'uniform' / 'art.json').write_text(json.dumps(art, indent=1))
total = sum(f.stat().st_size for f in OUT.iterdir())
print(f'{len(list(OUT.iterdir()))} files, {total / 1e6:.1f} MB')
