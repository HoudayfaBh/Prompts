"""Cobalt key for MASA: unmix the known flat blue backdrop out of each pixel.
P = a*F + (1-a)*B. Food is never blue, so blueness(F) ~ 0 and a = 1 - blueness(P)/blueness(B).
"""
import numpy as np

def backdrop(rgb):
    # median of a border ring
    h, w, _ = rgb.shape
    ring = np.concatenate([rgb[:8].reshape(-1, 3), rgb[-8:].reshape(-1, 3), rgb[:, :8].reshape(-1, 3), rgb[:, -8:].reshape(-1, 3)])
    return np.median(ring, axis=0)

def key(rgb, B=None, lo=0.10, hi=0.92):
    P = rgb.astype(np.float32) / 255.0
    if B is None: B = backdrop(rgb) / 255.0
    bl = lambda x: x[..., 2] - np.maximum(x[..., 0], x[..., 1])
    kb = bl(B[None, None, :])
    t = np.clip(bl(P) / kb, 0, 1)                    # 1 = pure backdrop
    a = 1 - np.clip((t - lo) / (hi - lo), 0, 1)
    a = a * a * (3 - 2 * a) if False else a
    F = (P - (1 - a)[..., None] * B[None, None, :]) / np.maximum(a, 1e-3)[..., None]
    F = np.clip(F, 0, 1)
    # despill: food blue never above its brighter warm channel by much
    F[..., 2] = np.minimum(F[..., 2], np.maximum(F[..., 0], F[..., 1]) + 0.03)
    F[a < 0.004] = 0
    return np.dstack([F, a])

if __name__ == '__main__':
    import sys
    from PIL import Image
    src, out = sys.argv[1], sys.argv[2]
    rgba = key(np.asarray(Image.open(src).convert('RGB')))
    Image.fromarray((rgba * 255 + 0.5).astype(np.uint8), 'RGBA').save(out)
