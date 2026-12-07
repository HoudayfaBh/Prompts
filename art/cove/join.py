# COVE, film first: several shots, each started from a frame of the one before, laid end to end
# as one continuous walk.
#
#   join.py <out name> <clip>:<last frame>[:soft][:crisp] <clip>:<last frame>[:soft][:crisp] ...
#
# Each clip is used from its first frame to <last frame>; the next clip was generated from that very
# frame, so its own first frame is a repeat and is dropped. `soft` marks a clip whose start picture
# was the sharp re-photograph of the frame instead of the frame itself: the texture and colour then
# differ a little across the join, so the first frames of that clip are carried over from the old
# look to the new one (the old frame, moved along with the new clip's own motion, fading out).
# `crisp` marks a clip started from a plain video frame, which comes back softer: it is sharpened a little.
# Writes vid/<out>.mp4.
import subprocess, sys
from pathlib import Path
import cv2
import numpy as np

FF = '/Applications/Screen Studio.app/Contents/Resources/app.asar.unpacked/bin/ffmpeg-darwin-arm64'
HERE = Path(__file__).parent
TEX = 14       # frames over which the old texture gives way
TONE = 40      # frames over which the old colour gives way
CRISP = 0.3     # unsharp amount for a clip marked `crisp`


def read(path, upto):
    cap = cv2.VideoCapture(str(path))
    out = []
    while len(out) <= upto:
        ok, f = cap.read()
        if not ok: break
        out.append(f)
    cap.release()
    return out


def fit(src, dst):
    a = cv2.resize(src, (320, 180), interpolation=cv2.INTER_AREA).astype(np.float32)
    b = cv2.resize(dst, (320, 180), interpolation=cv2.INTER_AREA).astype(np.float32)
    g, o = np.ones(3, np.float32), np.zeros(3, np.float32)
    for c in range(3):
        x, y = a[..., c].ravel(), b[..., c].ravel()
        (g[c], o[c]), *_ = np.linalg.lstsq(np.stack([x, np.ones_like(x)], 1), y, rcond=None)
    return g, o


smooth = lambda t: t * t * (3 - 2 * t)
name, parts = sys.argv[1], [p.split(':') for p in sys.argv[2:]]
out, fps = [], 24
dis = cv2.DISOpticalFlow_create(cv2.DISOPTICAL_FLOW_PRESET_MEDIUM)
for n, part in enumerate(parts):
    frames = read(HERE / 'vid' / f'{part[0]}.mp4', int(part[1]))
    H, W = frames[0].shape[:2]
    if n == 0:
        out += frames
        continue
    prev = out[-1]
    if 'crisp' in part[2:]:
        # a clip started from a video frame comes back softer than the frame: give back some edge
        for k in range(len(frames)):
            f = frames[k].astype(np.float32)
            frames[k] = np.clip(f + (f - cv2.GaussianBlur(f, (0, 0), 1.4)) * CRISP + 0.5, 0, 255).astype(np.uint8)
    if 'soft' in part[2:]:
        g, o = fit(frames[0], prev)
        print(f'  {part[0]}: colour of its start against the frame before: gain {np.round(g, 3)} offset {np.round(o, 1)}')
        yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
        gray = lambda f: cv2.cvtColor(cv2.resize(f, (W // 2, H // 2), interpolation=cv2.INTER_AREA), cv2.COLOR_BGR2GRAY)
        g0 = gray(frames[0])
        for k in range(1, len(frames)):
            f = frames[k].astype(np.float32)
            if k < TONE:
                w = 1 - smooth(k / TONE)
                f = f * (1 + (g - 1) * w) + o * w
            if k < TEX:
                fl = cv2.resize(dis.calc(gray(frames[k]), g0, None), (W, H), interpolation=cv2.INTER_LINEAR) * 2
                old = cv2.remap(prev, xx + fl[..., 0], yy + fl[..., 1], cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE).astype(np.float32)
                w = 1 - smooth(k / TEX)
                f = f * (1 - w) + old * w
            frames[k] = np.clip(f + 0.5, 0, 255).astype(np.uint8)
    d = float(np.abs(prev.astype(np.float32) - frames[1]).mean())
    print(f'  {part[0]}: {len(frames) - 1} frames added; step across the join {d:.1f} (mean abs difference)')
    out += frames[1:]

H, W = out[0].shape[:2]
path = HERE / 'vid' / f'{name}.mp4'
p = subprocess.Popen([FF, '-hide_banner', '-loglevel', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'bgr24', '-s', f'{W}x{H}', '-r', str(fps), '-i', '-',
                      '-c:v', 'libx264', '-preset', 'medium', '-crf', '10', '-pix_fmt', 'yuv420p', str(path)], stdin=subprocess.PIPE)
for f in out: p.stdin.write(f.tobytes())
p.stdin.close(); p.wait()
print(f'{path.name}: {len(out)} frames')
