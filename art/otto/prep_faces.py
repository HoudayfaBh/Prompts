"""Register each expression frame to the original head and cut it into a soft-edged face patch (one sprite sheet)."""
import json, numpy as np, cv2
N = 1200; X0, Y0 = 1150, 0                       # where the head crop sits in the 4k portrait
base = cv2.imread('work/head.png')
gb = cv2.cvtColor(base, cv2.COLOR_BGR2GRAY).astype(np.float32) / 255
yy, xx = np.mgrid[0:N, 0:N].astype(np.float32)
# align on everything except eyes and brows (those are what changes)
eyeband = ((xx - 600) / 330) ** 2 + ((yy - 620) / 170) ** 2 < 1
amask = np.ones((N, N), np.uint8) * 255; amask[eyeband] = 0; amask[1085:] = 0
# the patch: brows to the tip of the nose for glances, the whole face for the wink
def oval(cx, cy, rx, ry, feather):
    d = np.sqrt(((xx - cx) / rx) ** 2 + ((yy - cy) / ry) ** 2)
    return np.clip((1 - d) * min(rx, ry) / feather, 0, 1)
REG = {'eyes': (600, 610, 300, 150), 'face': (600, 720, 330, 350)}
names = ['blink', 'down', 'left', 'right', 'up', 'wink']
bx0, by0, bx1, by1 = 250, 350, 950, 1080          # sprite cell in head-crop pixels
cells = []
for k in names:
    v = cv2.resize(cv2.imread(f'gen/v_{k}.png'), (N, N), interpolation=cv2.INTER_AREA)
    gv = cv2.cvtColor(v, cv2.COLOR_BGR2GRAY).astype(np.float32) / 255
    W = np.eye(2, 3, dtype=np.float32)
    try:
        cc, W = cv2.findTransformECC(gb, gv, W, cv2.MOTION_AFFINE, (cv2.TERM_CRITERIA_EPS | cv2.TERM_CRITERIA_COUNT, 300, 1e-7), amask, 5)
    except cv2.error as e:
        cc = -1; print('ECC failed', k, e)
    al = cv2.warpAffine(v, W, (N, N), flags=cv2.INTER_LANCZOS4 + cv2.WARP_INVERSE_MAP, borderMode=cv2.BORDER_REFLECT)
    reg = REG['face' if k == 'wink' else 'eyes']
    hard = (oval(*reg, 1) > 0).astype(np.uint8) * 255
    # colour drift: match mean/std in a ring just outside the patch
    ring = (oval(reg[0], reg[1], reg[2] + 60, reg[3] + 60, 1) > 0) & (hard == 0) & (yy < 1080)
    for c in range(3):
        a, b = al[..., c][ring].astype(np.float32), base[..., c][ring].astype(np.float32)
        g = b.std() / max(a.std(), 1e-3); al[..., c] = np.clip((al[..., c].astype(np.float32) - a.mean()) * g + b.mean(), 0, 255)
    ys, xs = np.nonzero(hard); cx, cy = int((xs.min() + xs.max()) / 2), int((ys.min() + ys.max()) / 2)
    mixed = cv2.seamlessClone(al, base, hard, (cx, cy), cv2.NORMAL_CLONE)
    alpha = oval(reg[0], reg[1], reg[2] - 6, reg[3] - 6, 26)
    diff = np.abs(mixed.astype(np.int32) - base.astype(np.int32)).max(-1)
    print(k, 'ecc %.4f' % cc, 'shift (%.2f, %.2f)' % (W[0, 2], W[1, 2]), 'scale %.4f' % np.sqrt(abs(np.linalg.det(W[:, :2]))),
          'changed inside patch: %.1f%%' % (100 * (diff[hard > 0] > 12).mean()), 'ring diff after match: %.1f' % np.abs(al[ring].astype(np.int32) - base[ring].astype(np.int32)).mean())
    cells.append(np.dstack([mixed, (alpha * 255).astype(np.uint8)])[by0:by1, bx0:bx1])
    cv2.imwrite(f'work/chk_{k}.jpg', cv2.resize(np.hstack([base, mixed]), (1200, 600)))
sheet = np.hstack(cells)
cv2.imwrite('work/faces.png', sheet)
json.dump({'names': names, 'cell': [bx1 - bx0, by1 - by0], 'at': [X0 + bx0, Y0 + by0]}, open('work/faces.json', 'w'))
print('sheet', sheet.shape)
# contact sheet of composites on the full head
tiles = [cv2.resize(base, (500, 500))]
for i, k in enumerate(names):
    c = cells[i].astype(np.float32); full = base.astype(np.float32).copy()
    a = c[..., 3:4] / 255; full[by0:by1, bx0:bx1] = c[..., :3] * a + full[by0:by1, bx0:bx1] * (1 - a)
    tiles.append(cv2.resize(full.astype(np.uint8), (500, 500)))
tiles.append(np.zeros((500, 500, 3), np.uint8))
cv2.imwrite('/private/tmp/claude-501/s/852511759575/scratchpad/faces_chk.jpg', np.vstack([np.hstack(tiles[:4]), np.hstack(tiles[4:])]))
