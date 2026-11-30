"""The shipped hand bends well enough for stone, but a mirror shows every vertex whose bone weights
disagree with its neighbours' as a crease at the joint. This relaxes the weights over the surface
and writes the hand again, same layout (see art/surface/8_export.py), for site/public/architect.

  python 2_weights.py [iterations]
"""
import sys, json, numpy as np, scipy.sparse as sp

IT = int(sys.argv[1]) if len(sys.argv) > 1 else 40
PUB, OUT = '../../site/public/surface', '../../site/public/architect'
rig = json.load(open('../../site/surface/rig.json'))
for name in ('hand', 'far'):
    h = rig[name]; n = h['count']; b = open(f'{PUB}/{name}.bin', 'rb').read()
    q = np.frombuffer(b, '<u2', n * 4, 0).reshape(n, 4); o = n * 12 + n * 4
    bi = np.frombuffer(b, 'u1', n * 4, o).reshape(n, 4); bw = np.frombuffer(b, 'u1', n * 4, o + n * 4).reshape(n, 4) / 255
    idx = np.frombuffer(b, '<u2', h['tri'], o + n * 8).reshape(-1, 3).astype(np.int64)
    W = np.zeros((n, 17)); np.add.at(W, (np.repeat(np.arange(n), 4), bi.ravel()), bw.ravel())
    # vertices split by the UV seams are one point of the surface
    _, inv = np.unique(q[:, :3], axis=0, return_inverse=True); inv = inv.ravel(); m = inv.max() + 1
    Wm = np.zeros((m, 17)); np.add.at(Wm, inv, W); cnt = np.bincount(inv, minlength=m)[:, None]; Wm /= cnt
    f = inv[idx]; e = np.vstack([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]])
    A = sp.csr_matrix((np.ones(len(e) * 2), (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])), shape=(m, m)); A.data[:] = 1
    L = sp.diags(1 / np.maximum(np.asarray(A.sum(1)).ravel(), 1)) @ A
    rough = np.abs(Wm - L @ Wm).sum(1)
    for _ in range(IT if name == 'hand' else IT // 3): Wm = .5 * Wm + .5 * (L @ Wm)
    print(name, 'roughness', rough.mean(), '->', np.abs(Wm - L @ Wm).sum(1).mean())
    W = Wm[inv]; o4 = np.argsort(-W, 1)[:, :4]; ww = np.take_along_axis(W, o4, 1); ww /= ww.sum(1, keepdims=True)
    wb = np.round(ww * 255).astype(int); wb[:, 0] += 255 - wb.sum(1)
    head = n * 12 + n * 4
    open(f'{OUT}/{name}.bin', 'wb').write(b[:head] + o4.astype('u1').tobytes() + wb.astype('u1').tobytes() + b[head + n * 8:])
