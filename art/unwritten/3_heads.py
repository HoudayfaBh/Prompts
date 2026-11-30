"""Registers the four witnesses on top of each other, mirrors them, and packs colour + shared silhouette."""
import sys, numpy as np, cv2
from PIL import Image
D = 'art/unwritten/'; OUT = 'site/public/unwritten/'; W, H = 1344, 1792
def load(n): return cv2.resize(cv2.imread(D + n + '.png', cv2.IMREAD_UNCHANGED), (W, H), interpolation=cv2.INTER_AREA).astype(np.float32)
def feat(m):
    a = m[..., 3:] / 255; g = cv2.cvtColor((m[..., :3] * a + 160 * (1 - a)).astype(np.uint8), cv2.COLOR_BGR2GRAY)
    g = cv2.GaussianBlur(cv2.createCLAHE(3, (8, 8)).apply(g), (0, 0), 3).astype(np.float32); e = np.hypot(cv2.Sobel(g, cv2.CV_32F, 1, 0), cv2.Sobel(g, cv2.CV_32F, 0, 1))
    return cv2.GaussianBlur(e / (cv2.GaussianBlur(e, (0, 0), 40) + 8) + m[..., 3] / 255, (0, 0), 3)
ref = load('h_oil'); fr = feat(ref); out = {'oil': ref}
for n in ['eng', 'marble', 'geo']:
    m = load('h_' + n); w = np.eye(2, 3, dtype=np.float32); best = None
    try:
        for s in (0.25, 0.5, 1.0):
            A, B = [cv2.resize(x, None, fx=s, fy=s, interpolation=cv2.INTER_AREA) for x in (fr, feat(m))]; w2 = w.copy(); w2[:, 2] *= s
            cc, w2 = cv2.findTransformECC(A, B, w2, cv2.MOTION_AFFINE, (3, 200, 1e-6), None, 5); w2[:, 2] /= s; w = w2; best = cc
    except cv2.error as e: print(n, 'ecc stopped', e.err)
    print(n, best, w.round(4).tolist())
    m = cv2.warpAffine(m, w, (W, H), flags=cv2.INTER_AREA | cv2.WARP_INVERSE_MAP, borderMode=cv2.BORDER_REPLICATE)
    # local residual
    f = cv2.calcOpticalFlowFarneback(*[(np.clip(x, 0, 3) * 80).astype(np.uint8) for x in (fr, feat(m))], None, 0.5, 5, 61, 5, 7, 1.5, cv2.OPTFLOW_FARNEBACK_GAUSSIAN); f = cv2.GaussianBlur(f, (0, 0), 24); print('  flow p95', np.percentile(np.hypot(f[..., 0], f[..., 1]), 95))
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32); out[n] = cv2.remap(m, xx + f[..., 0], yy + f[..., 1], cv2.INTER_LANCZOS4, borderMode=cv2.BORDER_REPLICATE)
for n, m in out.items():
    m = np.clip(m, 0, 255); a = m[..., 3]; a = np.clip((a - 24) / (231 - 24), 0, 1)
    # bleed colour outward so minified edges never pick up black
    c = m[..., :3]; k = (a > .9).astype(np.float32); acc, wg = c * k[..., None], k.copy()
    for s in (2, 6, 18, 60): acc2, w2 = cv2.GaussianBlur(c * k[..., None], (0, 0), s), cv2.GaussianBlur(k, (0, 0), s); acc = np.where((wg > .02)[..., None], acc, acc2); wg = np.where(wg > .02, wg, w2)
    c = np.where((a > .9)[..., None], c, acc / np.maximum(wg, 1e-3)[..., None])
    im = np.dstack([c[..., ::-1], a * 255])[:, ::-1].clip(0, 255).astype(np.uint8); Image.fromarray(im, 'RGBA').save(OUT + f'head-{n}.webp', quality=88, method=6, exact=True)
