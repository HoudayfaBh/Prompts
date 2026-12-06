"""Measure the laptop in the hero still: the screen's four corners (line fits on the black glass)
and the silhouette's hull corners. usage: measure.py <hero.png> <key_alpha.png> <key_parts.png> <debug.jpg>"""
import sys, json, numpy as np, cv2

im = cv2.imread(sys.argv[1]); a = cv2.imread(sys.argv[2], 0); parts = cv2.imread(sys.argv[3], 0)
h, w = im.shape[:2]
lap = (parts == 2)
black = ((im.max(-1) < 30) & lap).astype(np.uint8)
black = cv2.morphologyEx(black, cv2.MORPH_OPEN, np.ones((9, 9), np.uint8))
n, lab, stats, _ = cv2.connectedComponentsWithStats(black, 8)
k = 1 + np.argmax(stats[1:, cv2.CC_STAT_AREA]); m = (lab == k).astype(np.uint8)
x0, y0, bw, bh = stats[k, :4]

def fit(p):
    p = np.asarray(p, np.float64); c = p.mean(0); _, _, vt = np.linalg.svd(p - c); nrm = vt[1]
    return nrm[0], nrm[1], nrm @ c

def ransac(pts, tol=1.2):
    pts = np.asarray(pts, np.float64); rs = np.random.RandomState(3); best = None
    for _ in range(800):
        i, j = rs.choice(len(pts), 2, replace=False)
        if np.abs(pts[i] - pts[j]).sum() < 60: continue
        l = fit(pts[[i, j]]); d = np.abs(pts @ np.array(l[:2]) - l[2]); inl = d < tol
        if best is None or inl.sum() > best.sum(): best = inl
    return fit(pts[best]), int(best.sum()), len(pts)

def edge(axis, lo, hi, first):
    pts = []
    for t in range(int(lo), int(hi), 2):
        line = m[:, t] if axis == 'x' else m[t, :]
        idx = np.flatnonzero(line)
        if idx.size < 30: continue
        v = idx[0] if first else idx[-1] + 1
        pts.append((t, v) if axis == 'x' else (v, t))
    return ransac(pts)

top, *st = edge('x', x0 + bw * .15, x0 + bw * .85, True)
bot, *sb = edge('x', x0 + bw * .15, x0 + bw * .85, False)
lef, *sl = edge('y', y0 + bh * .08, y0 + bh * .92, True)
rig, *sr = edge('y', y0 + bh * .08, y0 + bh * .92, False)
print('inliers', st, sb, sl, sr, file=sys.stderr)
X = lambda l1, l2: np.linalg.solve(np.array([l1[:2], l2[:2]]), np.array([l1[2], l2[2]]))
quad = [X(top, lef), X(top, rig), X(bot, rig), X(bot, lef)]

cnt, _ = cv2.findContours(lap.astype(np.uint8), cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
cnt = max(cnt, key=cv2.contourArea)
hull = cv2.convexHull(cnt)
poly = cv2.approxPolyDP(hull, 6, True)[:, 0, :]
out = {'size': [w, h], 'screen': [[round(float(x), 2), round(float(y), 2)] for x, y in quad], 'hull': poly.tolist()}
print(json.dumps(out))
dbg = im.copy()
cv2.polylines(dbg, [np.round(np.array(quad)).astype(np.int32)], True, (0, 255, 0), 2)
for i, (x, y) in enumerate(poly):
    cv2.circle(dbg, (int(x), int(y)), 9, (0, 0, 255), 2); cv2.putText(dbg, str(i), (int(x) + 12, int(y) - 8), cv2.FONT_HERSHEY_SIMPLEX, 1.1, (0, 255, 255), 3)
bx0, by0, bx1, by1 = poly[:, 0].min() - 80, poly[:, 1].min() - 80, poly[:, 0].max() + 80, poly[:, 1].max() + 80
cv2.imwrite(sys.argv[4], dbg[max(by0, 0):by1, max(bx0, 0):bx1], [cv2.IMWRITE_JPEG_QUALITY, 90])
print('crop origin', max(bx0, 0), max(by0, 0), file=sys.stderr)
