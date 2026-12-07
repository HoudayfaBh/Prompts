"""Key the two MASA films and three stills into transparent WebP for the site.
usage: frames.py <raw1 dir> <raw2 dir> <gen dir> <out dir>
"""
import sys, os, json, glob
import numpy as np
from PIL import Image
from multiprocessing import Pool
from scipy import ndimage as nd
sys.path.insert(0, os.path.dirname(__file__))
from key import key, backdrop

raw1, raw2, gen, out = sys.argv[1:5]
SIZES = {'d': 2048, 'm': 960}
STILL = {'d': 2400, 'm': 1280}
FEATHER = 0.03

def feather(a):
    h, w = a.shape
    fx = np.clip(np.minimum(np.arange(w), w - 1 - np.arange(w)) / (FEATHER * w), 0, 1)
    fy = np.clip(np.minimum(np.arange(h), h - 1 - np.arange(h)) / (FEATHER * h), 0, 1)
    s = lambda t: t * t * (3 - 2 * t)
    return a * s(fy)[:, None] * s(fx)[None, :]

def save(rgba, path, width, q):
    im = Image.fromarray((np.clip(rgba, 0, 1) * 255 + 0.5).astype(np.uint8))
    h = round(rgba.shape[0] * width / rgba.shape[1] / 2) * 2
    im = im.resize((width, h), Image.LANCZOS)
    im.save(path, 'WEBP', quality=q, alpha_quality=90, method=5)

def clean_edge(rgba):
    # the 4K upscaler rings dark blue just outside every edge: pull the matte in ~1px and
    # recolour the soft edge from the inside of the object so no purple fringe survives
    a = rgba[..., 3]
    a = nd.grey_erosion(a, size=(3, 3))
    a = nd.gaussian_filter(a, 0.6)
    core = (rgba[..., 3] > 0.97).astype(np.float32)
    w = nd.gaussian_filter(core, 3) + 1e-4
    fill = np.dstack([nd.gaussian_filter(rgba[..., c] * core, 3) / w for c in range(3)])
    edge = np.clip((0.97 - rgba[..., 3]) / 0.5, 0, 1)[..., None] * (w[..., None] > 0.02)
    rgba[..., :3] = rgba[..., :3] * (1 - edge) + fill * edge
    rgba[..., 3] = a
    return rgba

def job(args):
    src, B, name = args
    rgb = np.asarray(Image.open(src).convert('RGB'))
    rgba = key(rgb, backdrop(rgb) / 255.0, hi=0.86)   # the films' backdrop drifts: measure it on every frame
    rgba = clean_edge(rgba)
    rgba[..., 3] = feather(rgba[..., 3])
    for k, w in SIZES.items():
        if k == 'm' and int(name[-3:]) % 2: continue   # phones get every other frame
        save(rgba, f'{out}/{k}/{name}.webp', w, 78 if k == 'd' else 70)

if __name__ == '__main__':
    for k in SIZES: os.makedirs(f'{out}/{k}', exist_ok=True)
    jobs, counts = [], []
    for i, d in enumerate([raw1, raw2]):
        fs = sorted(glob.glob(d + '/*.png'))
        B = backdrop(np.asarray(Image.open(fs[0]).convert('RGB'))) / 255.0
        counts.append(len(fs))
        jobs += [(f, B, f'{i + 1}-{j:03d}') for j, f in enumerate(fs)]
    with Pool(8) as p: p.map(job, jobs)
    for n in ['hero', 'explode', 'plate']:
        rgb = np.asarray(Image.open(f'{gen}/{n}.png').convert('RGB'))
        rgba = key(rgb); rgba[..., 3] = feather(rgba[..., 3])
        for k, w in STILL.items(): save(rgba, f'{out}/{k}/{n}.webp', w, 86)
    json.dump({'films': counts, 'aspect': 1912 / 1080}, open(f'{out}/frames.json', 'w'))
