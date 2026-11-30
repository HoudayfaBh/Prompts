"""The marble hand is the sculpt from art/surface, baked again without its cracks, pits and plaster tooth.

Reads the sculpt (art/surface/hand.glb) and the shipped low mesh (site/public/surface/hand.bin),
writes an object-space normal map for the same UVs.

  python 1_bake.py [size]
"""
import sys, json, numpy as np, trimesh, scipy.sparse as sp
from scipy.spatial import cKDTree
from scipy.ndimage import distance_transform_edt
from PIL import Image

R = int(sys.argv[1]) if len(sys.argv) > 1 else 4096
SRC, PUB, OUT = '../surface/hand.glb', '../../site/public/surface', '../../site/public/architect'

# ---- the sculpt, in the rig's space (as art/surface/1_prep.py and 3_low.py left it)
m = trimesh.load(SRC, force='mesh', process=False)
m = trimesh.Trimesh(np.array(m.vertices), np.array(m.faces), process=True); m.merge_vertices()
m = max(m.split(only_watertight=False), key=lambda c: len(c.faces))
g, F = np.array(m.vertices), np.array(m.faces)
V = np.c_[-g[:, 2], g[:, 1], g[:, 0]].astype(np.float64)
y = V[:, 1]; a = -.27; V[:, 1] = np.where(y < a, a - (a - y) * (1 + 1.5 * np.clip((a - y) / .10, 0, 1)), y)
hi = trimesh.Trimesh(V, F, process=False); N = np.array(hi.vertex_normals)
print('sculpt', len(V), len(F), flush=True)

# ---- melt: average the normals over the surface, so pores and fine wrinkles go and the form stays
e = np.vstack([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]])
A = sp.csr_matrix((np.ones(len(e) * 2), (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])), shape=(len(V),) * 2); A.data[:] = 1
L = sp.diags(1 / np.maximum(np.asarray(A.sum(1)).ravel(), 1)) @ A
def melt(n, it):
    for _ in range(it): n = .5 * n + .5 * (L @ n)
    return n / (np.linalg.norm(n, axis=1, keepdims=True) + 1e-9)
N1 = melt(N, 3)

# ---- the low mesh, as shipped
h = json.load(open('../../site/surface/rig.json'))['hand']; n = h['count']; b = open(f'{PUB}/hand.bin', 'rb').read(); o = 0
q = np.frombuffer(b, '<u2', n * 4, o).reshape(n, 4)[:, :3]; o += n * 8
uv = np.frombuffer(b, '<u2', n * 2, o).reshape(n, 2) / 65535; o += n * 4
o += n * 12
idx = np.frombuffer(b, '<u2', h['tri'], o).reshape(-1, 3).astype(np.int64)
lo, hi_ = np.array(h['lo']), np.array(h['hi']); P = lo + q / 65535 * (hi_ - lo)

# ---- every texel's place on the low mesh
pos = np.zeros((R, R, 3), np.float32); cov = np.zeros((R, R), bool)
T = uv[idx] * R - .5
for t in range(len(idx)):
    (x0, y0), (x1, y1), (x2, y2) = T[t]
    xa, xb = max(int(np.floor(min(x0, x1, x2))) - 1, 0), min(int(np.ceil(max(x0, x1, x2))) + 1, R - 1)
    ya, yb = max(int(np.floor(min(y0, y1, y2))) - 1, 0), min(int(np.ceil(max(y0, y1, y2))) + 1, R - 1)
    if xb < xa or yb < ya: continue
    d = (y1 - y2) * (x0 - x2) + (x2 - x1) * (y0 - y2)
    if abs(d) < 1e-12: continue
    X, Y = np.meshgrid(np.arange(xa, xb + 1), np.arange(ya, yb + 1))
    w0 = ((y1 - y2) * (X - x2) + (x2 - x1) * (Y - y2)) / d; w1 = ((y2 - y0) * (X - x2) + (x0 - x2) * (Y - y2)) / d; w2 = 1 - w0 - w1
    k = (w0 >= -.02) & (w1 >= -.02) & (w2 >= -.02)
    if not k.any(): continue
    p = w0[k, None] * P[idx[t, 0]] + w1[k, None] * P[idx[t, 1]] + w2[k, None] * P[idx[t, 2]]
    pos[Y[k], X[k]] = p; cov[Y[k], X[k]] = True
print('coverage', cov.mean(), flush=True)

# ---- look the normal up on the sculpt
ti = np.where(cov.ravel())[0]; Q = pos.reshape(-1, 3)[ti]
dist, i = cKDTree(V).query(Q, k=6, workers=-1); w = 1 / (dist + 2e-5) ** 2; w /= w.sum(1, keepdims=True)
print('lookup', np.percentile(dist[:, 0], [50, 99]), flush=True)
fill = distance_transform_edt(~cov, return_distances=False, return_indices=True)
def save(nv, name):
    nn = (nv[i] * w[..., None]).sum(1); nn /= np.linalg.norm(nn, axis=1, keepdims=True) + 1e-9
    o = np.zeros((R * R, 3)); o[ti] = nn * .5 + .5; o = o.reshape(R, R, 3)[fill[0], fill[1]]
    Image.fromarray((np.clip(o[::-1], 0, 1) * 255 + .5).astype('u1')).save(f'{OUT}/{name}.webp', quality=90, method=6); print(name, flush=True)
import os; os.makedirs(OUT, exist_ok=True)
save(N1, 'nrm')
