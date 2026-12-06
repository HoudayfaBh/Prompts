"""Second wave frame (arm only, on the original cut-out) and blink patches for the About and Contact portraits."""
import json, numpy as np, cv2

# ---- wave frame B: the original everywhere, the new arm inside a feathered box
A = cv2.imread('gen/c_wave.png', cv2.IMREAD_UNCHANGED); H, W = A.shape[:2]
B2 = cv2.imread('gen/c_wave2.png')
al2 = cv2.resize(cv2.imread('gen/c_wave2_cut.png', cv2.IMREAD_UNCHANGED)[..., 3], (W, H), interpolation=cv2.INTER_CUBIC)
yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
bx, by, f = 0.36 * W, 0.47 * H, 70.0
wgt = np.clip((bx - xx) / f, 0, 1) * np.clip((by - yy) / f, 0, 1)
ga = cv2.cvtColor(cv2.imread('work/c_full.png'), cv2.COLOR_BGR2GRAY).astype(np.float32) / 255
gb = cv2.cvtColor(B2, cv2.COLOR_BGR2GRAY).astype(np.float32) / 255
m = ((A[..., 3] > 200) & (wgt == 0)).astype(np.uint8) * 255
s = 0.25; sm = lambda g: cv2.resize(g, None, fx=s, fy=s, interpolation=cv2.INTER_AREA)
Wm = np.eye(2, 3, dtype=np.float32)
cc, Wm = cv2.findTransformECC(sm(ga), sm(gb), Wm, cv2.MOTION_EUCLIDEAN, (cv2.TERM_CRITERIA_EPS | cv2.TERM_CRITERIA_COUNT, 200, 1e-7), cv2.resize(m, None, fx=s, fy=s), 5)
Wm[:, 2] /= s
print('wave ecc %.4f shift (%.2f, %.2f)' % (cc, Wm[0, 2], Wm[1, 2]))
warp = lambda im: cv2.warpAffine(im, Wm, (W, H), flags=cv2.INTER_LANCZOS4 + cv2.WARP_INVERSE_MAP, borderMode=cv2.BORDER_REPLICATE)
B2, al2 = warp(B2), warp(al2)
w3 = wgt[..., None]
rgb = A[..., :3].astype(np.float32) * (1 - w3) + B2.astype(np.float32) * w3
alpha = A[..., 3].astype(np.float32) * (1 - wgt) + al2.astype(np.float32) * wgt
cv2.imwrite('work/contact_b.png', np.dstack([rgb, alpha]).astype(np.uint8))

# ---- blink patches
def blink(head, var, x0, y0, n, cx, cy, rx, ry, out):
    base = cv2.imread(head); v = cv2.resize(cv2.imread(var), (n, n), interpolation=cv2.INTER_AREA)
    gy, gx = np.mgrid[0:n, 0:n].astype(np.float32)
    d = np.sqrt(((gx - cx) / rx) ** 2 + ((gy - cy) / ry) ** 2)
    am = np.ones((n, n), np.uint8) * 255; am[d < 1.25] = 0
    Wm = np.eye(2, 3, dtype=np.float32)
    g = lambda im: cv2.cvtColor(im, cv2.COLOR_BGR2GRAY).astype(np.float32) / 255
    cc, Wm = cv2.findTransformECC(g(base), g(v), Wm, cv2.MOTION_AFFINE, (cv2.TERM_CRITERIA_EPS | cv2.TERM_CRITERIA_COUNT, 300, 1e-7), am, 5)
    al = cv2.warpAffine(v, Wm, (n, n), flags=cv2.INTER_LANCZOS4 + cv2.WARP_INVERSE_MAP, borderMode=cv2.BORDER_REFLECT)
    hard = (d < 1).astype(np.uint8) * 255
    mixed = cv2.seamlessClone(al, base, hard, (int(cx), int(cy)), cv2.NORMAL_CLONE)
    alpha = np.clip((1 - np.sqrt(((gx - cx) / (rx - 5)) ** 2 + ((gy - cy) / (ry - 5)) ** 2)) * min(rx, ry) / 22, 0, 1)
    px0, py0, px1, py1 = int(cx - rx - 4), int(cy - ry - 4), int(cx + rx + 4), int(cy + ry + 4)
    cv2.imwrite(out, np.dstack([mixed, (alpha * 255).astype(np.uint8)])[py0:py1, px0:px1])
    print(out, 'ecc %.4f shift (%.2f, %.2f)' % (cc, Wm[0, 2], Wm[1, 2]))
    full = base.astype(np.float32); a3 = alpha[..., None]; chk = (mixed * a3 + full * (1 - a3)).astype(np.uint8)
    return {'at': [x0 + px0, y0 + py0], 'size': [px1 - px0, py1 - py0]}, np.hstack([cv2.resize(base, (500, 500)), cv2.resize(chk, (500, 500))])
mb, cb = blink('work/b_head.png', 'gen/b_blink.png', 710, 200, 1000, 480, 520, 270, 120, 'work/b_blinkpatch.png')
mc, ccx = blink('work/c_head.png', 'gen/c_blink.png', 730, 0, 1000, 520, 500, 270, 120, 'work/c_blinkpatch.png')
json.dump({'about': mb, 'contact': mc}, open('work/blinks.json', 'w'))
cv2.imwrite('/private/tmp/claude-501/s/852511759575/scratchpad/blink_chk.jpg', np.hstack([cb, ccx]))
pv = np.zeros((H, W, 3), np.float32); pv[:] = (46, 74, 255); a = alpha[..., None] / 255
cv2.imwrite('/private/tmp/claude-501/s/852511759575/scratchpad/wave_b.jpg', cv2.resize((rgb * a + pv * (1 - a)).astype(np.uint8)[:1700, :1500], None, fx=.5, fy=.5))
