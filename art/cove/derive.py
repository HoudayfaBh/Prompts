# COVE, film first: a still made from a film's own resting frame.
#
#   derive.py <gen name> <clip name> <plate name>
#
# gen/<gen>.png is the sharp re-photograph of frames/<clip>_last.png (a video frame). The image model
# keeps everything in place but stretches the frame by a fraction of a percent, so the still is fitted
# back onto the video frame (affine, found by ECC) before it is used. Writes the site plates
# (<plate>.jpg 2560x1440, <plate>-m.jpg 1600x900) and frames/<gen>.png (1920x1080), which the film ends
# on and the next film starts from. Prints the largest shift left between the two, in 1080p pixels.
import sys
from pathlib import Path
import cv2
import numpy as np

HERE = Path(__file__).parent
OUT = HERE / '../../site/public/cove'
gen, clip, plate = sys.argv[1:4]
a = cv2.imread(str(HERE / 'frames' / f'{clip}_last.png'))
src = cv2.imread(str(HERE / 'gen' / f'{gen}.png'))
soft = lambda im: cv2.GaussianBlur(cv2.cvtColor(im, cv2.COLOR_BGR2GRAY), (0, 0), 2).astype(np.float32)
ga, gb = soft(a), soft(cv2.resize(src, (1920, 1080), interpolation=cv2.INTER_AREA))
warp = np.eye(2, 3, dtype=np.float32)
_, warp = cv2.findTransformECC(cv2.resize(ga, (960, 540)), cv2.resize(gb, (960, 540)), warp, cv2.MOTION_AFFINE,
                               (cv2.TERM_CRITERIA_EPS | cv2.TERM_CRITERIA_COUNT, 300, 1e-6))

def fitted(w, h):
    """The still, laid over the video frame, at w x h."""
    k = w / 960
    m = warp.copy(); m[:, 2] *= k
    big = cv2.resize(src, (w, h), interpolation=cv2.INTER_AREA if w < src.shape[1] else cv2.INTER_LANCZOS4)
    return cv2.warpAffine(big, m, (w, h), flags=cv2.INTER_LANCZOS4 + cv2.WARP_INVERSE_MAP, borderMode=cv2.BORDER_REPLICATE)

f = fitted(1920, 1080)
cv2.imwrite(str(HERE / 'frames' / f'{gen}.png'), f)
cv2.imwrite(str(OUT / f'{plate}.jpg'), fitted(2560, 1440), [cv2.IMWRITE_JPEG_QUALITY, 86, cv2.IMWRITE_JPEG_PROGRESSIVE, 1, cv2.IMWRITE_JPEG_OPTIMIZE, 1])
cv2.imwrite(str(OUT / f'{plate}-m.jpg'), fitted(1600, 900), [cv2.IMWRITE_JPEG_QUALITY, 82, cv2.IMWRITE_JPEG_PROGRESSIVE, 1, cv2.IMWRITE_JPEG_OPTIMIZE, 1])
gf, worst = soft(f), 0.0
for r in range(3):
    for c in range(4):
        x0, y0 = c * 480, r * 360
        (lx, ly), _ = cv2.phaseCorrelate(ga[y0:y0 + 360, x0:x0 + 480], gf[y0:y0 + 360, x0:x0 + 480], cv2.createHanningWindow((480, 360), cv2.CV_32F))
        worst = max(worst, abs(lx), abs(ly))
print(plate, 'largest shift left', round(worst, 1), 'px')
