# Export PELAGIC art to site/public/pelagic as WebP.
# RGBA images are resized colour and alpha separately (Pillow premultiplies RGBA on resize),
# colour is pushed out under transparent pixels, and saved with exact=True.
import sys
import numpy as np
from PIL import Image, ImageFilter
OUT = '../../site/public/pelagic/'

def bleed(rgb, a):
    # pull-push: spread colour of opaque pixels into transparent areas
    c = rgb.astype(np.float32) * (a[..., None] > 8)
    w = (a > 8).astype(np.float32)
    acc_c, acc_w = c.copy(), w.copy()
    for r in (2, 6, 16, 40):
        bc = np.asarray(Image.fromarray(np.uint8(np.clip(c, 0, 255))).filter(ImageFilter.BoxBlur(r)), np.float32)
        bw = np.asarray(Image.fromarray(np.uint8(w * 255)).filter(ImageFilter.BoxBlur(r)), np.float32) / 255
        fill = acc_w < 0.5
        acc_c[fill] = (bc[fill] / np.maximum(bw[fill][..., None], 1e-3))
        acc_w[fill] = np.where(bw[fill] > 0.01, 1, acc_w[fill])
    return np.clip(acc_c, 0, 255).astype(np.uint8)

def rgba(src, dst, width, q=88):
    im = Image.open(src).convert('RGBA')
    h = round(im.height * width / im.width)
    rgb = np.asarray(im.convert('RGB'))
    a = np.asarray(im.getchannel('A'))
    rgb = bleed(rgb, a)
    r = Image.fromarray(rgb).resize((width, h), Image.LANCZOS)
    al = Image.fromarray(a).resize((width, h), Image.LANCZOS)
    r.putalpha(al)
    r.save(OUT + dst, 'WEBP', quality=q, exact=True, method=6)

def rgb(src, dst, width, q=84):
    im = Image.open(src).convert('RGB')
    h = round(im.height * width / im.width)
    im.resize((width, h), Image.LANCZOS).save(OUT + dst, 'WEBP', quality=q, method=6)

if __name__ == '__main__':
    for job in sys.argv[1:]:
        kind, src, dst, w = job.split(':')
        (rgba if kind == 'a' else rgb)(src, dst, int(w))
        print('ok', dst)
