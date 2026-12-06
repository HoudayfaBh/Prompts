"""Find the laptop's black screen in a cut-out and print its four corners (source pixels)."""
import sys, json, numpy as np, cv2
src = sys.argv[1]
im = cv2.imread(src, cv2.IMREAD_UNCHANGED)
h, w = im.shape[:2]
rgb, a = im[..., :3].astype(np.int32), im[..., 3]
thr = int(sys.argv[2]) if len(sys.argv) > 2 else 26
black = ((rgb.max(-1) < thr) & (a > 250)).astype(np.uint8)
black = cv2.morphologyEx(black, cv2.MORPH_OPEN, np.ones((7, 7), np.uint8))
n, lab, stats, _ = cv2.connectedComponentsWithStats(black, 8)
k = 1 + np.argmax(stats[1:, cv2.CC_STAT_AREA])
m = (lab == k).astype(np.uint8)
x0, y0, bw, bh = stats[k, :4]
print('bbox', x0, y0, bw, bh, 'area', stats[k, 4], file=sys.stderr)
def fit(points):  # least squares line a*x + b*y = c
    p = np.asarray(points, np.float64); c = p.mean(0)
    u, s, vt = np.linalg.svd(p - c); nrm = vt[1]
    return nrm[0], nrm[1], nrm @ c
def side(axis, lo, hi, first):
    pts = []
    rng = range(int(lo), int(hi), 3)
    for t in rng:
        line = m[:, t] if axis == 'x' else m[t, :]
        idx = np.flatnonzero(line)
        if idx.size < 20: continue
        v = idx[0] if first else idx[-1] + 1
        pts.append((t, v) if axis == 'x' else (v, t))
    pts = np.asarray(pts, np.float64)
    # RANSAC: chin and fingers bite into the edge, so keep the line most points agree with
    rs = np.random.RandomState(1); best = None
    for _ in range(600):
        i, j = rs.choice(len(pts), 2, replace=False)
        if abs((pts[i] - pts[j]).sum()) < 40: continue
        l = fit(pts[[i, j]]); d = np.abs(pts @ np.array([l[0], l[1]]) - l[2])
        inl = d < 1.6
        if best is None or inl.sum() > best.sum(): best = inl
    print(axis, first, 'inliers', int(best.sum()), 'of', len(pts), file=sys.stderr)
    return fit(pts[best])
top = side('x', x0 + bw * .12, x0 + bw * .88, True)
bot = side('x', x0 + bw * .12, x0 + bw * .88, False)
lef = side('y', y0 + bh * .03, y0 + bh * .97, True)
rig = side('y', y0 + bh * .03, y0 + bh * .97, False)
def cross(l1, l2):
    A = np.array([[l1[0], l1[1]], [l2[0], l2[1]]]); return np.linalg.solve(A, np.array([l1[2], l2[2]]))
q = [cross(top, lef), cross(top, rig), cross(bot, rig), cross(bot, lef)]
print(json.dumps({'size': [w, h], 'quad': [[round(float(x), 2), round(float(y), 2)] for x, y in q]}))
dbg = cv2.cvtColor(im[..., :3].copy(), cv2.COLOR_BGR2RGB)[..., ::-1].copy()
cv2.polylines(dbg, [np.round(np.array(q)).astype(np.int32)], True, (0, 255, 0), 3)
cv2.imwrite(sys.argv[3] if len(sys.argv) > 3 else '/tmp/quad.jpg', cv2.resize(dbg, (w // 2, h // 2)))
