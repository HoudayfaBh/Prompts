"""The chrome hand: its own sculpt (hand.glb, made from hand_back.png + hand_palm.png), brought into
the rig's space, given joints, bone weights, smooth normals and occlusion, and written for the page.

  python 4_hand.py view     # pictures of the sculpt in the rig's space, with a grid, to place the joints by
  python 4_hand.py          # the build
"""
import os, sys, json, numpy as np, trimesh, scipy.sparse as sp, fast_simplification as fs
from PIL import Image, ImageDraw

OUT = '../../site/public/architect'
m = trimesh.load('hand.glb', force='mesh', process=False)
m = trimesh.Trimesh(np.array(m.vertices), np.array(m.faces), process=True); m.merge_vertices()
m = max(m.split(only_watertight=False), key=lambda c: len(c.faces))
V, F = np.array(m.vertices, float), np.array(m.faces)

# ---- into the rig's space: fingers +Y, back of the hand +Z, thumb -X (the sculpt is the other hand, so it is mirrored)
AX = json.load(open('frame.json')) if os.path.exists('frame.json') else {'perm': [0, 1, 2], 'sign': [1, 1, 1], 'scale': 1, 'shift': [0, 0, 0]}
V = V[:, AX['perm']] * np.array(AX['sign']) * AX['scale'] + np.array(AX['shift'])
if np.prod(AX['sign']) * (1 if AX['perm'] in ([0, 1, 2], [1, 2, 0], [2, 0, 1]) else -1) < 0: F = F[:, ::-1]

def picture(name, flip):
    """looking down -Z (flip: from behind), lit from the upper left, with a grid every 0.1"""
    S, lo, hi = 1500, np.array([-.45, -1.0]), np.array([.45, .62]); k = S / (hi[1] - lo[1]); W = int((hi[0] - lo[0]) * k)
    tm = trimesh.Trimesh(V, F, process=False); P, fi = trimesh.sample.sample_surface(tm, 4_000_000); n = tm.face_normals[fi]; z = P[:, 2] * (-1 if flip else 1); o = np.argsort(z)
    x = ((P[:, 0] * (-1 if flip else 1) - lo[0]) * k).astype(int); y = ((hi[1] - P[:, 1]) * k).astype(int); ok = (x >= 0) & (x < W) & (y >= 0) & (y < S)
    sh = np.clip(n @ np.array([-.4, .5, .77 * (-1 if flip else 1)]), 0, 1) * .8 + .2
    im = np.full((S, W), 40, 'u1'); o = o[ok[o]]; im[y[o], x[o]] = (sh[o] * 255).astype('u1')
    im = Image.fromarray(im).convert('RGB'); d = ImageDraw.Draw(im)
    for g in np.arange(-.4, .45, .1): d.line([((g - lo[0]) * k, 0), ((g - lo[0]) * k, S)], fill=(90, 60, 60) if abs(g) > 1e-6 else (200, 80, 80)); d.text(((g - lo[0]) * k + 2, 2), f'{g * (-1 if flip else 1):.1f}', fill=(255, 160, 160))
    for g in np.arange(-1.0, .65, .1): d.line([(0, (hi[1] - g) * k), (W, (hi[1] - g) * k)], fill=(60, 60, 90) if abs(g) > 1e-6 else (80, 80, 200)); d.text((2, (hi[1] - g) * k + 2), f'{g:.1f}', fill=(160, 160, 255))
    im.save(name)

if len(sys.argv) > 1 and sys.argv[1] == 'view':
    print('verts', len(V), 'faces', len(F), 'bounds', V.min(0).round(3), V.max(0).round(3))
    picture(sys.argv[2] if len(sys.argv) > 2 else 'view_back.png', False); picture((sys.argv[2] if len(sys.argv) > 2 else 'view.png').replace('back', 'palm').replace('view.png', 'view_palm.png'), True)
    sys.exit()

# ---- the joints, read off the pictures (x, y); depth is the middle of the flesh there
P = {'index': [(-.060, .180), (-.074, .290), (-.083, .356), (-.092, .428)], 'middle': [(.022, .182), (.019, .313), (.017, .392), (.015, .472)],
     'ring': [(.078, .172), (.095, .292), (.105, .364), (.115, .438)], 'pinky': [(.128, .142), (.158, .235), (.176, .290), (.195, .347)],
     'thumb': [(-.065, .000), (-.135, .100), (-.185, .168), (-.226, .215)], 'wrist': [(.035, -.090)], 'elbow': [(.035, -.60)]}
J = {}
for k, l in P.items():
    for i, (x, y) in enumerate(l):
        z = V[(np.abs(V[:, 0] - x) < .007) & (np.abs(V[:, 1] - y) < .007), 2]
        if i == 3 or not len(z): z = V[np.argsort((V[:, 0] - x) ** 2 + (V[:, 1] - y) ** 2)[:40], 2]
        b = .12 if i == 0 and k in ('index', 'middle', 'ring', 'pinky') else .05 if i in (1, 2) else 0     # knuckles sit towards the back of the hand
        J[f'{k}{i}'] = np.array([x, y, (z.min() + z.max()) / 2 + b * (z.max() - z.min())])
# a longer forearm, so its end never comes into the picture
def ext(v): v = v.copy(); y = v[:, 1]; a = -.30; v[:, 1] = np.where(y < a, a - (a - y) * 1.6, y); return v
V = ext(V); J['elbow0'] = ext(J['elbow0'][None])[0]
if len(sys.argv) > 1 and sys.argv[1] == 'joints':
    picture(sys.argv[2], False); im = Image.open(sys.argv[2]); d = ImageDraw.Draw(im); k = 1500 / 1.62
    for n, p in J.items(): x, y = (p[0] + .45) * k, (.62 - p[1]) * k; d.ellipse([x - 5, y - 5, x + 5, y + 5], outline=(255, 60, 60), width=2)
    im.save(sys.argv[2]); sys.exit()

FING = ('thumb', 'index', 'middle', 'ring', 'pinky')
names = ['forearm', 'hand'] + [f'{k}{i}' for k in FING for i in range(3)]
head = {'forearm': J['elbow0'], 'hand': J['wrist0'], **{f'{k}{i}': J[f'{k}{i}'] for k in FING for i in range(3)}}
par = {'forearm': None, 'hand': 'forearm', **{f'{k}{i}': 'hand' if i == 0 else f'{k}{i - 1}' for k in FING for i in range(3)}}
ax = {}
for k in FING:
    for i in range(3):
        d = J[f'{k}{i + 1}'] - J[f'{k}{i}']; d /= np.linalg.norm(d); a = np.cross(d, [0, 0, -1]); a /= np.linalg.norm(a)
        if k == 'thumb': a = a * .55 + np.array([0, 0, -1]) * .8; a -= d * (a @ d); a /= np.linalg.norm(a)
        ax[f'{k}{i}'] = a
# bones as line segments: the palm is a fan from the wrist to every knuckle
seg = {'forearm': [(J['elbow0'] + np.array([0, -1., 0]), J['wrist0'])], 'hand': [(J['wrist0'], J[f'{k}0']) for k in FING]}
for k in FING:
    for i in range(3): a, b = J[f'{k}{i}'], J[f'{k}{i + 1}']; seg[f'{k}{i}'] = [(a, b + (b - a) * (.6 if i == 2 else 0))]

def graph(v, f):
    e = np.vstack([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]); A = sp.csr_matrix((np.ones(len(e) * 2), (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])), shape=(len(v),) * 2); A.data[:] = 1
    return sp.diags(1 / np.maximum(np.asarray(A.sum(1)).ravel(), 1)) @ A
def relax(L, x, it):
    for _ in range(it): x = .5 * x + .5 * (L @ x)
    return x
def weights(v, L, it):
    D = np.stack([np.min([np.linalg.norm(v - (a + np.clip(((v - a) @ (b - a)) / ((b - a) @ (b - a)), 0, 1)[:, None] * (b - a)), axis=1) for a, b in seg[n]], 0) for n in names], 1)
    W = np.zeros_like(D); W[np.arange(len(v)), D.argmin(1)] = 1; W = relax(L, W, it); return W / W.sum(1, keepdims=True)

# ---- the smooth sculpt, its normals and what each point can see of the room
hi = trimesh.Trimesh(V, F, process=False); Lh = graph(V, F); Nh = relax(Lh, np.array(hi.vertex_normals), 10); Nh /= np.linalg.norm(Nh, axis=1, keepdims=True)
from scipy.spatial import cKDTree
tree = cKDTree(V); rng = np.random.default_rng(3); H = {}
def pack(name, faces, wit):
    v, f = fs.simplify(V.astype('f4'), F.astype('i4'), 1 - faces / len(F), agg=3); v = v.astype(float); L = graph(v, f)
    dist, i = tree.query(v, k=4); w = 1 / (dist + 1e-6) ** 2; w /= w.sum(1, keepdims=True); n = (Nh[i] * w[..., None]).sum(1); n /= np.linalg.norm(n, axis=1, keepdims=True)
    # occlusion: cosine-weighted rays out of every vertex, into the sculpt itself
    R = 96; u1, u2 = rng.random((len(v), R)), rng.random((len(v), R)); r, ph = np.sqrt(u1), 6.2831853 * u2
    t = np.cross(n, [0, 0, 1.]); t[np.linalg.norm(t, axis=1) < .1] = [1, 0, 0]; t /= np.linalg.norm(t, axis=1, keepdims=True); b = np.cross(n, t)
    d = (r * np.cos(ph))[..., None] * t[:, None] + (r * np.sin(ph))[..., None] * b[:, None] + np.sqrt(1 - u1)[..., None] * n[:, None]
    o = np.repeat(v + n * .004, R, 0); loc, ray, _ = hi.ray.intersects_location(o, d.reshape(-1, 3), multiple_hits=False)
    near = np.linalg.norm(loc - o[ray], axis=1); hit = np.zeros(len(o)); hit[ray] = np.clip(1 - near / .30, 0, 1) ** .7
    ao = relax(L, 1 - hit.reshape(len(v), R).mean(1), 3)
    W = weights(v, L, wit); o4 = np.argsort(-W, 1)[:, :4]; ww = np.take_along_axis(W, o4, 1); ww /= ww.sum(1, keepdims=True); wb = np.round(ww * 255).astype(int); wb[:, 0] += 255 - wb.sum(1)
    lo, hi_ = v.min(0), v.max(0); q = np.round((v - lo) / (hi_ - lo) * 65535).astype('<u2')
    blob = b''.join([np.c_[q, np.zeros(len(v), '<u2')].astype('<u2').tobytes(), np.round(np.c_[n, ao * 2 - 1] * 32767).astype('<i2').tobytes(), o4.astype('u1').tobytes(), wb.astype('u1').tobytes(), f.astype('<u2').tobytes()])
    open(f'{OUT}/{name}.bin', 'wb').write(blob); print(name, len(v), 'verts', len(f), 'tris', len(blob) // 1024, 'KB', 'ao', np.percentile(ao, [1, 50, 99]).round(2))
    assert len(v) < 65536; return dict(count=len(v), tri=len(f) * 3, lo=lo.tolist(), hi=hi_.tolist())
H['hand'] = pack('chrome', 70000, 26); H['far'] = pack('chrome_far', 9000, 6)
H['joints'] = {n: head[n].round(5).tolist() for n in names}; H['parent'] = par; H['axis'] = {n: a.round(5).tolist() for n, a in ax.items()}; H['tips'] = {k: J[f'{k}3'].round(5).tolist() for k in FING}; H['names'] = names
json.dump(H, open('../../site/architect/chrome.json', 'w'))
