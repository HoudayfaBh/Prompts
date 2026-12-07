# How closely do a film's first and last frames sit on the stills they were made from?
import sys, glob, numpy as np, cv2
d, a, b = sys.argv[1], sys.argv[2], sys.argv[3]
fr = sorted(glob.glob(d + '/f_*.png'))
def rep(tag, f, still):
    x = cv2.imread(f).astype(np.float32); y = cv2.imread(still).astype(np.float32)
    if x.shape != y.shape: y = cv2.resize(y, (x.shape[1], x.shape[0]), interpolation=cv2.INTER_AREA)
    diff = np.abs(x - y).mean()
    # global shift by phase correlation on grey
    gx = cv2.cvtColor(x, cv2.COLOR_BGR2GRAY); gy = cv2.cvtColor(y, cv2.COLOR_BGR2GRAY)
    (dx, dy), resp = cv2.phaseCorrelate(gx, gy)
    print(tag, 'mean abs diff %.2f | shift (%.2f, %.2f) resp %.2f | mean BGR film %s still %s | std film %.1f still %.1f' % (diff, dx, dy, resp, np.round(x.mean((0,1)),1), np.round(y.mean((0,1)),1), gx.std(), gy.std()))
rep('first', fr[0], a); rep('second', fr[1], a); rep('last', fr[-1], b); rep('last-1', fr[-2], b)
