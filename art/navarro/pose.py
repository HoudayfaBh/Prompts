"""Fit a small 3D model of the laptop to the hero still.

A generated photograph is not an exact projection, so this does not try to recover the true camera.
It fits an object-centred one instead, the same the page uses to animate the laptop:

    screen = a + F * (R p).xy / (1 + k (R p).z)

p in glass widths from the glass centre (x right, y down, z away from the viewer), R the pose,
a the centre on the picture, F the glass width in pixels, k the strength of perspective.
The deck (keyboard side) is hinged under the glass at the opening angle.

usage: pose.py <hero.png> <out.json> <debug.jpg>"""
import sys, json, numpy as np, cv2
from scipy.optimize import least_squares
from scipy.spatial.transform import Rotation as Rot

im = cv2.imread(sys.argv[1]); h, w = im.shape[:2]
# glass corners TL, TR, BR, BL (measure.py); deck top corners back-left, back-right, front-right, front-left (read off the still)
glass = np.array([[543.35, 1324.84], [1246.1, 1330.68], [1340.22, 1856.43], [643.42, 1922.46]])
deck = np.array([[641, 1940], [1346, 1877], [1728, 1938], [1012, 2015]], np.float64)
GH = 1 / 1.52          # glass height in glass widths (16:10 panel plus its bezel)

def project(P, rv, a, F, k):
    Q = Rot.from_rotvec(rv).apply(P)
    return a + F * Q[:, :2] / (1 + k * Q[:, 2:3])

def glass_pts():
    return np.array([[-.5, -GH / 2, 0], [.5, -GH / 2, 0], [.5, GH / 2, 0], [-.5, GH / 2, 0]])

def deck_pts(theta, depth, chin, side):
    fwd = np.array([0, -np.cos(theta), -np.sin(theta)])
    hy = GH / 2 + chin; hw = .5 + side
    back = np.array([[-hw, hy, 0], [hw, hy, 0]])
    return np.vstack([back, back[::-1] + fwd * depth])     # BL, BR, FR, FL

def unpack(x): return x[:3], x[3:5], x[5], x[6]
def res(x):
    rv, a, F, k = unpack(x)
    e1 = project(glass_pts(), rv, a, F, k) - glass
    e2 = project(deck_pts(*x[7:11]), rv, a, F, k) - deck
    return np.concatenate([e1.ravel() * 3, e2.ravel()])     # the glass is measured far better than the deck

best = None
for yaw in (-60, -45, -30, 30, 45, 60):
    x0 = np.r_[Rot.from_euler('yx', [yaw, 5], degrees=True).as_rotvec(), glass.mean(0), 900, 0.2, np.radians(108), 0.66, 0.03, 0.02]
    r = least_squares(res, x0, bounds=([-4] * 3 + [0, 0, 300, 0.02, np.radians(95), 0.5, 0, 0], [4] * 3 + [w, h, 3000, 0.6, np.radians(125), 0.8, 0.08, 0.06]))
    if best is None or r.cost < best.cost: best = r
x = best.x; rv, a, F, k = unpack(x); theta, depth, chin, side = x[7:11]
gp = project(glass_pts(), rv, a, F, k); dp = project(deck_pts(theta, depth, chin, side), rv, a, F, k)
print('glass err px', np.abs(gp - glass).max().round(2), 'deck err px', np.abs(dp - deck).max().round(2), file=sys.stderr)
R = Rot.from_rotvec(rv)
print('euler yxz', R.as_euler('yxz', degrees=True).round(2), 'F', round(F, 1), 'k', round(k, 4), 'angle', np.degrees(theta).round(1), 'depth', depth.round(3), 'chin', chin.round(4), 'side', side.round(4), file=sys.stderr)

out = {'size': [w, h], 'gh': GH, 'quat': R.as_quat().tolist(), 'a': a.tolist(), 'F': float(F), 'k': float(k),
       'angle': float(np.degrees(theta)), 'depth': float(depth), 'chin': float(chin), 'side': float(side),
       'glassPx': glass.tolist(), 'deckPx': deck.tolist(), 'glassFit': gp.tolist(), 'deckFit': dp.tolist()}
json.dump(out, open(sys.argv[2], 'w'), indent=1)

dbg = im.copy()
cv2.polylines(dbg, [np.round(gp).astype(np.int32)], True, (0, 255, 0), 2)
cv2.polylines(dbg, [np.round(dp).astype(np.int32)], True, (0, 255, 255), 2)
dn = np.array([0, np.sin(theta), -np.cos(theta)])
for th, col in ((0.02, (0, 0, 255)), (0.035, (255, 0, 255)), (0.05, (255, 255, 0))):
    cv2.polylines(dbg, [np.round(project(deck_pts(theta, depth, chin, side) + dn * th, rv, a, F, k)).astype(np.int32)], True, col, 1)
for rim in (0.012, 0.02):
    L = glass_pts() * np.array([1 + 2 * rim, 1 + 2 * rim / GH, 1])
    cv2.polylines(dbg, [np.round(project(L, rv, a, F, k)).astype(np.int32)], True, (255, 128, 0), 1)
cv2.imwrite(sys.argv[3], dbg[1237:2140, 456:1820], [cv2.IMWRITE_JPEG_QUALITY, 92])
