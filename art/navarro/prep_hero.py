"""Cut the hero still into the layers the page animates.

in : gen/hero_a.png (with laptop), gen/hero_nolap.png (same set, laptop removed), work/pose.json
out: site/public/navarro/{plate,plate-s,man,lid,deck,front,side,shadow}.webp and site/navarro/art.json

The set is painted one blue, so everything real is keyed out by colour (see key.py).
The plate is left with paint only (the man is painted out under his own cut-out), which is what
lets the page repaint the room: every plate pixel is the same paint, more or less lit.

usage: prep_hero.py   (run from art/navarro)"""
import json, numpy as np, cv2
from scipy import ndimage as ndi
from scipy.spatial.transform import Rotation as Rot
from PIL import Image

OUT = '../../site/public/navarro'
A = cv2.imread('gen/hero_a.png').astype(np.float32) / 255       # with laptop
B = cv2.imread('gen/hero_nolap.png').astype(np.float32) / 255   # without
H, W = B.shape[:2]
pose = json.load(open('work/pose.json'))
LUM = np.array([0.114, 0.587, 0.299], np.float32)               # BGR

def key(img):
    b, g, r = img[..., 0], img[..., 1], img[..., 2]
    ratio = (b - np.maximum(r, g)) / np.maximum(b, 1e-3)
    t = np.clip((ratio - 0.30) / 0.26, 0, 1)
    a = 1 - t * t * (3 - 2 * t)
    a[b < 0.085] = 1
    core = ndi.binary_opening(a > 0.5, iterations=2)
    lab, n = ndi.label(core)
    sizes = ndi.sum(core, lab, range(1, n + 1))
    keep = np.isin(lab, 1 + np.flatnonzero(sizes > 40000))
    inner = ndi.binary_erosion(ndi.binary_fill_holes(keep), iterations=5)
    a = np.where(inner, 1.0, a) * ndi.binary_dilation(keep, iterations=14)
    return cv2.GaussianBlur(a.astype(np.float32), (0, 0), 0.7), keep

def paint_under(img, a, grow=41, hair=0):
    """The paint behind a keyed thing, guessed from the paint around it.
    The hole is cut generously: stray hair tips just outside the matte would stay in the plate as specks."""
    hole = cv2.dilate((a > 0.004).astype(np.uint8), np.ones((grow, grow), np.uint8))
    if hair:                                   # above this row: single hairs further out, darker than the wall around them
        near = cv2.dilate(hole, np.ones((181, 181), np.uint8)) - hole
        med = cv2.medianBlur(np.round(img * 255).astype(np.uint8), 41).astype(np.float32) / 255
        stray = (((med - img) @ LUM) > 0.011) & (near > 0)
        stray[hair:] = False
        hole = np.maximum(hole, cv2.dilate(stray.astype(np.uint8), np.ones((9, 9), np.uint8)))
    small = cv2.resize(img, (W // 4, H // 4), interpolation=cv2.INTER_AREA)
    m = cv2.resize(hole, (W // 4, H // 4), interpolation=cv2.INTER_NEAREST)
    fill = cv2.inpaint(np.round(small * 255).astype(np.uint8), m, 6, cv2.INPAINT_TELEA).astype(np.float32) / 255
    return cv2.resize(fill, (W, H), interpolation=cv2.INTER_CUBIC), hole

def lift(img, a, paint):
    """C = a F + (1 - a) P  ->  F: the thing's own colour, with the paint taken out of its soft edge."""
    aa = a[..., None]
    F = np.clip(np.where(aa > 0.999, img, (img - (1 - aa) * paint) / np.maximum(aa, 0.06)), 0, 1)
    # what is left of the paint in a soft edge (hair wisps) would show as blue fuzz on any other colour
    soft = a < 0.985
    cap = 1.06 * np.maximum(F[..., 1], F[..., 2]) + 0.012
    F[..., 0] = np.where(soft, np.minimum(F[..., 0], cap), F[..., 0])
    return F

def save_rgba(path, bgr, a, q=90):
    rgba = np.dstack([bgr[..., ::-1], a])
    Image.fromarray(np.round(np.clip(rgba, 0, 1) * 255).astype(np.uint8), 'RGBA').save(path, 'WEBP', quality=q, alpha_quality=100, method=6)

# ---- the man and the plate, both from the laptop-less still so they never disagree
aB, _ = key(B)
paintB, holeB = paint_under(B, aB, hair=1060)
man = lift(B, aB, paintB)
plate = np.where(holeB[..., None] > 0, paintB, B)
ys, xs = np.nonzero(aB > 0.01)
pad = 10
mx0, my0, mx1, my1 = max(xs.min() - pad, 0), max(ys.min() - pad, 0), min(xs.max() + pad, W), min(ys.max() + pad, H)
save_rgba(f'{OUT}/man.webp', man[my0:my1, mx0:mx1], aB[my0:my1, mx0:mx1], 92)
rgbP = np.round(np.clip(plate[..., ::-1], 0, 1) * 255).astype(np.uint8)
Image.fromarray(rgbP).save(f'{OUT}/plate.webp', 'WEBP', quality=88, method=6)
Image.fromarray(rgbP).resize((1920, 1080), Image.LANCZOS).save(f'{OUT}/plate-s.webp', 'WEBP', quality=86, method=6)
# for phones (no repainting there): the room as photographed, man included
Image.fromarray(np.round(B[..., ::-1] * 255).astype(np.uint8)).resize((1920, 1080), Image.LANCZOS).save(f'{OUT}/room-s.webp', 'WEBP', quality=84, method=6)

# ---- the laptop, from the first still
aA, keepA = key(A)
lab, n = ndi.label(ndi.binary_dilation(keepA, iterations=3))
left = min(range(1, n + 1), key=lambda i: np.nonzero(lab == i)[1].min())
aL = aA * ndi.binary_dilation(lab == left, iterations=12)
paintA, _ = paint_under(A, aL)
lap = lift(A, aL, paintA)

R = Rot.from_quat(pose['quat']); a0 = np.array(pose['a']); F = pose['F']; k = pose['k']; GH = pose['gh']
theta = np.radians(pose['angle']); depth = pose['depth']; chin = pose['chin']; side = pose['side']
THICK = 0.035                                           # base thickness in glass widths, read off the overlay
def project(P):
    Q = R.apply(np.atleast_2d(P)); return a0 + F * Q[:, :2] / (1 + k * Q[:, 2:3])
fwd = np.array([0, -np.cos(theta), -np.sin(theta)])     # along the deck, hinge to front
dn = np.array([0, np.sin(theta), -np.cos(theta)])       # out of the deck's underside
hinge_y = GH / 2 + chin
hw = .5 + side
def deck(u, v, t=0.0): return np.array([u, hinge_y, 0]) + fwd * v + dn * t

# lid above the hinge, base below it, as the hinge is drawn on the picture
h0, h1 = project([[-hw, hinge_y, 0], [hw, hinge_y, 0]])
yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
d = ((xx - h0[0]) * (h1[1] - h0[1]) - (yy - h0[1]) * (h1[0] - h0[0])) / np.hypot(*(h1 - h0))
above = np.clip(d / 1.5 + .5, 0, 1)

def rectify(alpha, corners3d, width):
    pts = project(corners3d).astype(np.float32)
    e = lambda i, j: np.linalg.norm(np.array(corners3d[i]) - np.array(corners3d[j]))
    size = (width, max(8, round(width * e(1, 2) / e(0, 1))))
    dst = np.array([[0, 0], [size[0], 0], [size[0], size[1]], [0, size[1]]], np.float32)
    M = cv2.getPerspectiveTransform(pts, dst)
    rgb = cv2.warpPerspective(lap, M, size, flags=cv2.INTER_CUBIC)
    al = cv2.warpPerspective(alpha, M, size, flags=cv2.INTER_CUBIC)
    return rgb, np.clip(al, 0, 1), size

parts = {}
def part(name, alpha, corners3d, width, q=90):
    rgb, al, size = rectify(alpha, corners3d, width)
    save_rgba(f'{OUT}/{name}.webp', rgb, al, q)
    parts[name] = {'px': list(size), 'at': [[round(float(c), 5) for c in p] for p in corners3d]}

LM = dict(l=0.035, r=0.03, t=0.035, b=chin + 0.012)
part('lid', aL * above, [[-.5 - LM['l'], -GH / 2 - LM['t'], 0], [.5 + LM['r'], -GH / 2 - LM['t'], 0],
                         [.5 + LM['r'], GH / 2 + LM['b'], 0], [-.5 - LM['l'], GH / 2 + LM['b'], 0]], 1800)
below = aL * (1 - above)
m = 0.012
part('deck', below, [deck(-hw - m, -0.03), deck(hw + m, -0.03), deck(hw + m, depth + 0.006), deck(-hw - m, depth + 0.006)], 1800)
part('front', below, [deck(-hw - m, depth, -0.004), deck(hw + m, depth, -0.004), deck(hw + m, depth, THICK + 0.003), deck(-hw - m, depth, THICK + 0.003)], 1800)
part('side', below, [deck(-hw, -0.01, -0.004), deck(-hw, depth + 0.012, -0.004), deck(-hw, depth + 0.012, THICK + 0.003), deck(-hw, -0.01, THICK + 0.003)], 1100)
# deck corners are numpy arrays: make them plain lists for json
for p in parts.values(): p['at'] = [[float(c) for c in q] for q in p['at']]

# ---- contact shadow: the footprint of the base on the desk, soft
foot = project([deck(-hw, 0, THICK), deck(hw, 0, THICK), deck(hw, depth, THICK), deck(-hw, depth, THICK)])
mask = np.zeros((H, W), np.float32)
cv2.fillPoly(mask, [np.round(foot).astype(np.int32)], 1.0)
sh = 0.55 * cv2.GaussianBlur(mask, (0, 0), 9) + 0.28 * cv2.GaussianBlur(mask, (0, 0), 42)
sh = np.roll(sh, 8, axis=0)
ys, xs = np.nonzero(sh > 0.004)
sx0, sy0, sx1, sy1 = xs.min(), ys.min(), xs.max() + 1, ys.max() + 1
s = sh[sy0:sy1, sx0:sx1]
Image.fromarray(np.dstack([np.zeros((*s.shape, 3), np.uint8), np.round(np.clip(s, 0, 1) * 255).astype(np.uint8)]), 'RGBA').save(f'{OUT}/shadow.webp', 'WEBP', quality=80, alpha_quality=90, method=6)

wall = B[int(H * .08):int(H * .5), int(W * .05):int(W * .5)].reshape(-1, 3)
base_col = np.percentile(wall, 60, axis=0)                 # the paint, lit (BGR)
front_col = B[int(H * .985):, int(W * .3):int(W * .7)].reshape(-1, 3).mean(0)
art = {
    'size': [W, H],
    'man': [int(mx0), int(my0), int(mx1 - mx0), int(my1 - my0)],
    'shadow': [int(sx0), int(sy0), int(sx1 - sx0), int(sy1 - sy0)],
    'paint': [round(float(c), 4) for c in base_col[::-1]],            # RGB 0..1, as stored
    'front': round(float(front_col @ LUM) / float(base_col @ LUM), 4),  # how lit the desk's front face is
    'laptop': {'quat': pose['quat'], 'a': pose['a'], 'F': pose['F'], 'k': pose['k'], 'gh': GH,
               'angle': pose['angle'], 'depth': depth, 'chin': chin, 'side': side, 'thick': THICK,
               'glassPx': pose['glassPx'], 'parts': parts},
}
json.dump(art, open('../../site/navarro/art.json', 'w'), indent=1)
print(json.dumps({k: art[k] for k in ('man', 'shadow', 'paint', 'front')}), {k: v['px'] for k, v in parts.items()})
