"""Hero cut-out: remove the white table (keep the laptop base), measure the screen, cut the fingers that lie over it."""
import json, numpy as np, cv2
im = cv2.imread('gen/a_hug.png', cv2.IMREAD_UNCHANGED)
h, w = im.shape[:2]
rgb = im[..., :3].astype(np.float32); a = im[..., 3].astype(np.float32) / 255
lum = rgb.max(-1)
yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)

# --- the table's far edge (arms rest on it): a slightly sloping line
line = np.full_like(xx, 2086.0)

# --- laptop base outline below that line, from its edges
gx = np.abs(cv2.Sobel(cv2.GaussianBlur(lum, (0, 0), 1.6), cv2.CV_32F, 1, 0, ksize=3))
pts_l, pts_r = [], []
for y in range(2125, 2226, 3):
    pts_l.append((780 + int(np.argmax(gx[y, 780:960])), y))      # table -> base, strongest step
    pts_r.append((2540 + int(np.argmax(gx[y, 2540:2730])), y))
def fitx(p):  # x = m*y + c
    p = np.array(p, np.float64); m, c = np.polyfit(p[:, 1], p[:, 0], 1); return m, c
def robust(p):
    p = np.array(p, np.float64)
    for _ in range(3):
        m, c = np.polyfit(p[:, 1], p[:, 0], 1); d = np.abs(p[:, 0] - (m * p[:, 1] + c)); p = p[d <= max(1.2, np.percentile(d, 70))]
    return np.polyfit(p[:, 1], p[:, 0], 1)
ml, cl = robust(pts_l); mr, cr = robust(pts_r)
# bottom of the lip: strongest dark->bright step going up, per column
bot = []
g = cv2.GaussianBlur(lum, (0, 0), 1.2)
for x in range(1000, 2520, 8):
    col = g[2270:2334, x]; d = col[:-2] - col[2:]     # bright above, dark below
    bot.append((x, 2271 + int(np.argmax(d))))
bot = np.array(bot, np.float64); mb, cb = np.polyfit(bot[:, 0], bot[:, 1], 1)
print('left edge x=%.4f*y+%.1f  right x=%.4f*y+%.1f  bottom y=%.5f*x+%.1f' % (ml, cl, mr, cr, mb, cb))
ybot = mb * xx + cb - 2.0
R = 34.0                                              # rounded front corners
YC = 2238.0                                           # where the top face ends and the front lip begins
yc = np.minimum(yy, YC)
xl = ml * yc + cl + 2.0; xr = mr * yc + cr - 2.0
inside = (xx >= xl) & (xx <= xr) & (yy <= ybot)
# round the two front corners
for sgn, xe in ((1, xl), (-1, xr)):
    cx = xe + sgn * R; cy = ybot - R
    corner = (sgn * (xx - cx) < 0) & (yy > cy)
    inside &= ~(corner & (((xx - cx) ** 2 + (yy - cy) ** 2) > R * R))
deck = cv2.GaussianBlur(inside.astype(np.float32), (0, 0), 0.9)
above = np.clip((line - yy) / 2.0 + 0.5, 0, 1)        # 2px feather at the table line
alpha = a * above   # the laptop's base goes too: it sits behind the letters (deck mask kept above for reference)
out = np.dstack([im[..., :3], (alpha * 255 + .5).astype(np.uint8)])
# trim empty rows at the bottom
last = np.flatnonzero((alpha > 0.02).any(1))[-1] + 2
out = out[:last]
cv2.imwrite('work/hero.png', out)
print('hero', out.shape)

# --- the screen: glass quad from quad.py, inset to leave a bezel (and clear the chin)
glass = np.array([[978.0, 1109.85], [2521.58, 1110.0], [2534.74, 2023.02], [959.27, 2023.03]], np.float32)
unit = np.array([[0, 0], [1, 0], [1, 1], [0, 1]], np.float32)
G = cv2.getPerspectiveTransform(unit, glass)
gw, gh = 1560.0, 913.0
it, isd, ib = 34 / gh, 20 / gw, 18 / gh
inner = np.array([[isd, it], [1 - isd, it], [1 - isd, 1 - ib], [isd, 1 - ib]], np.float32).reshape(-1, 1, 2)
quad = cv2.perspectiveTransform(inner, G).reshape(4, 2)
print('quad', quad.tolist())

# --- whatever is not black inside the screen (fingers) goes on its own layer, above the live screen
mask = np.zeros((h, w), np.uint8); cv2.fillConvexPoly(mask, np.round(quad * 8).astype(np.int32), 255, cv2.LINE_AA, 3)
m = cv2.GaussianBlur(lum, (0, 0), 1.0)
fa = np.clip((m - 34) / 30, 0, 1)
fa = cv2.GaussianBlur(fa, (0, 0), 0.7) * (mask / 255.0) * a
ys, xs = np.nonzero(fa > 0.03)
print('finger pixels span x', xs.min(), xs.max(), 'y', ys.min(), ys.max())
fing = np.dstack([im[..., :3], (fa * 255 + .5).astype(np.uint8)])
cv2.imwrite('work/fingers_full.png', fing[:last])
meta = {'size': [w, int(last)], 'quad': [[round(float(x), 2), round(float(y), 2)] for x, y in quad], 'tableLine': 2086}
json.dump(meta, open('work/hero.json', 'w'))
# preview on lilac with a tomato band where the letters go
pv = np.zeros((int(last) + 500, w, 3), np.float32); pv[:] = (255, 179, 185)
pv[2086:] = (46, 74, 255)
al = out[..., 3:4] / 255.0; pv[:last] = out[..., :3] * al + pv[:last] * (1 - al)
cv2.polylines(pv, [np.round(quad).astype(np.int32)], True, (0, 255, 0), 2)
cv2.imwrite('/private/tmp/claude-501/s/852511759575/scratchpad/hero_cut.jpg', cv2.resize(pv.astype(np.uint8), None, fx=.45, fy=.45, interpolation=cv2.INTER_AREA))
z = pv[1950:2380, 600:1400].astype(np.uint8); cv2.imwrite('/private/tmp/claude-501/s/852511759575/scratchpad/hero_cut_zoom.jpg', z)
