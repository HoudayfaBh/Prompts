# COVE: turn a generated 5 s clip into the film the site plays.
#
#   film.py <clip> <start still> <end still> <out name> <seconds> [ease | ease-in,ease-out] [head] [tail] [steady[=<join frame>,...]]
#
# 0. `steady` (for a shot the model made with nothing but a first frame, which it films as if carried
#    on foot): the footsteps are taken out first, and where shots were joined (`steady=104`) the
#    sudden stop of the sideways drift at the join is rounded off. See steady() below.
# 1. Colour: the clip's first and last frames are fitted to the stills they were made from
#    (gain and offset per channel), and the correction is carried across the clip.
# 2. Time: the clip is re-paced. Its own motion is measured (optical flow) and laid along an
#    ease-in, ease-out curve, so every journey starts and lands gently whatever the model did.
# 3. Frames: 60 a second. In-between frames come from the optical flow, and each output frame is
#    the average of several instants across its exposure, which gives the fast middle real motion
#    blur and keeps the slow ends from stepping.
# 4. The first and last few frames ease onto the stills themselves, so the film begins and ends
#    on exactly the picture the page is showing.
# `head` and `tail` are for a film joined from several shots (join.py): the number of source frames
# at the start and at the end over which the colour fit to each still fades out, so that the fit to
# the last picture is not spread back over shots that have nothing to do with it.
# Writes <out>.mp4 and <out>-back.mp4 (the same journey returned), plus 720p copies for phones.
import subprocess, sys
from pathlib import Path
import cv2
import numpy as np

FF = '/Applications/Screen Studio.app/Contents/Resources/app.asar.unpacked/bin/ffmpeg-darwin-arm64'
HERE = Path(__file__).parent
OUT = HERE / '../../site/public/cove'
FPS = 60
SHUTTER = 0.72          # part of the frame interval the "shutter" is open
ARC = 0.65              # 0 = keep the clip's own pacing, 1 = pace purely by measured motion
SETTLE = 0.3            # seconds over which the film eases onto a still at each end


def read(path):
    cap = cv2.VideoCapture(str(path))
    out = []
    while True:
        ok, f = cap.read()
        if not ok: break
        out.append(f)
    cap.release()
    return out


def fit(src, dst):
    """Gain and offset per channel that take src to dst (least squares on blurred, small copies)."""
    a = cv2.resize(src, (320, 180), interpolation=cv2.INTER_AREA).astype(np.float32)
    b = cv2.resize(dst, (320, 180), interpolation=cv2.INTER_AREA).astype(np.float32)
    g, o = np.ones(3, np.float32), np.zeros(3, np.float32)
    for c in range(3):
        x, y = a[..., c].ravel(), b[..., c].ravel()
        A = np.stack([x, np.ones_like(x)], 1)
        (g[c], o[c]), *_ = np.linalg.lstsq(A, y, rcond=None)
    return g, o


def ease(u, k):
    """Ease in and out. k = 0 linear, 1 = smootherstep; a pair (in, out) eases each end by its own amount."""
    s = u * u * u * (u * (u * 6 - 15) + 10)
    k_in, k_out = k if isinstance(k, tuple) else (k, k)
    return u + (s - u) * (k_in + (k_out - k_in) * u)


def steady(frames, joins=(), fps=24.0, keep=0.3, turn=8.0, ends=12):
    """Take the footsteps out of a shot. A clip made from a first frame alone comes back with a walker's
    bob: the whole picture rises and falls a few pixels three times a second, and played faster than it
    was shot that reads as a shake. The up/down drift of the picture is measured frame to frame (dense
    optical flow, median over the picture, which is far quieter than tracked corners), the slow part of
    that path is kept, and each frame is moved by the difference. Sideways is not smoothed that way:
    there the measurement is mostly parallax noise and correcting by it adds jitter.
    `joins` are frames where one shot was cut onto the next (join.py). The earlier shot is still
    drifting sideways there and the later one starts from rest, so the drift stops dead in one frame.
    The step is measured (speed just before, speed just after) and rounded off: the frames either side
    are slid so that the drift dies away over about `turn` frames each way instead.
    The first and last frames are left exactly as they were, since stills are fitted to them, and the
    picture is enlarged, only where and as much as needed, so that no edge is ever uncovered."""
    M = len(frames); H, W = frames[0].shape[:2]
    sw, sh = 640, 360
    dis = cv2.DISOpticalFlow_create(cv2.DISOPTICAL_FLOW_PRESET_MEDIUM)
    g = [cv2.cvtColor(cv2.resize(f, (sw, sh), interpolation=cv2.INTER_AREA), cv2.COLOR_BGR2GRAY) for f in frames]
    d = np.array([np.median(dis.calc(g[i], g[i + 1], None).reshape(-1, 2), axis=0) for i in range(M - 1)]) * (H / sh)
    idx = np.arange(M, dtype=np.float64)

    def smooth(v, sigma):
        k = int(np.ceil(sigma * 3))
        ker = np.exp(-0.5 * (np.arange(-k, k + 1) / sigma) ** 2); ker /= ker.sum()
        return np.convolve(np.pad(v, k, mode='reflect', reflect_type='odd'), ker, mode='valid')

    path = np.concatenate([[0.0], np.cumsum(d[:, 1])])            # how far the picture has drifted up/down by each frame
    fy = smooth(path, keep * fps) - path
    fx = np.zeros(M)
    for J in joins:
        before, after = float(np.median(d[J - 6:J, 0])), float(np.median(d[J:J + 6, 0]))
        if abs(before - after) < 2:
            print(f'  join at frame {J}: sideways drift {before:+.1f} -> {after:+.1f} px a frame, left as it is'); continue
        step = np.where(idx <= J, before, after) * (idx - J)       # the drift as two straight runs meeting at the join
        bump = smooth(step, turn) - step
        fx += bump
        print(f'  join at frame {J}: sideways drift {before:+.1f} -> {after:+.1f} px a frame, rounded off (frames slid by up to {np.abs(bump).max():.0f} px)')
    need = np.maximum(np.abs(fx) * 2 / W, np.abs(fy) * 2 / H)
    R = 15
    run = np.array([need[max(0, i - R):i + R + 1].max() for i in range(M)])
    ker = np.exp(-0.5 * (np.arange(-R, R + 1) / 5.0) ** 2); ker /= ker.sum()
    room = np.convolve(np.pad(run, R, mode='edge'), ker, mode='valid') + 0.001
    t = np.clip(np.minimum(idx, M - 1 - idx) / ends, 0, 1)
    t = t * t * (3 - 2 * t)                                        # nothing at either end
    print(f'  steadied: frames moved by up to {np.abs(fy * t).max():.1f} px up/down (rms {(fy * t).std():.1f}); picture enlarged by {np.median(room * t) * 100:.2f} % typically, {(room * t).max() * 100:.2f} % at most')
    out = []
    for i, f in enumerate(frames):
        if t[i] == 0: out.append(f); continue
        s = 1 + room[i] * t[i]
        A = np.array([[s, 0, (1 - s) * W / 2 + fx[i] * t[i]], [0, s, (1 - s) * H / 2 + fy[i] * t[i]]], np.float64)
        out.append(cv2.warpAffine(f, A, (W, H), flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_REFLECT))
    return out


def main():
    opt = [a for a in sys.argv if a.startswith('steady')]
    argv = [a for a in sys.argv if a not in opt]
    clip, a_path, b_path, name, seconds = argv[1:6]
    k_ease = tuple(float(x) for x in argv[6].split(',')) if len(argv) > 6 else (0.9,)
    k_ease = k_ease if len(k_ease) == 2 else k_ease[0]
    seconds = float(seconds)
    head = int(argv[7]) if len(argv) > 7 else 0
    tail = int(argv[8]) if len(argv) > 8 else 0
    frames = read(HERE / clip)
    if opt: frames = steady(frames, [int(x) for x in opt[0].partition('=')[2].split(',') if x])
    M = len(frames)
    H, W = frames[0].shape[:2]
    A = cv2.resize(cv2.imread(str(HERE / a_path)), (W, H), interpolation=cv2.INTER_AREA)
    B = cv2.resize(cv2.imread(str(HERE / b_path)), (W, H), interpolation=cv2.INTER_AREA)
    g0, o0 = fit(frames[0], A)
    g1, o1 = fit(frames[-1], B)
    print(f'{name}: {M} frames {W}x{H}; colour fit start gain {np.round(g0, 3)} off {np.round(o0, 1)}, end gain {np.round(g1, 3)} off {np.round(o1, 1)}')

    # optical flow between neighbours, both ways, at half size
    dis = cv2.DISOpticalFlow_create(cv2.DISOPTICAL_FLOW_PRESET_MEDIUM)
    small = [cv2.cvtColor(cv2.resize(f, (W // 2, H // 2), interpolation=cv2.INTER_AREA), cv2.COLOR_BGR2GRAY) for f in frames]
    fwd, bwd, speed = [], [], []
    for i in range(M - 1):
        f = dis.calc(small[i], small[i + 1], None)
        b = dis.calc(small[i + 1], small[i], None)
        fwd.append(f); bwd.append(b)
        speed.append(float(np.hypot(f[..., 0], f[..., 1]).mean()))
    speed = np.array(speed)
    print(f'  motion per frame (px at half size): mean {speed.mean():.1f}, max {speed.max():.1f}, first {speed[:5].mean():.1f}, last {speed[-5:].mean():.1f}')

    # source position as a function of travelled distance
    arc = np.concatenate([[0], np.cumsum(np.maximum(speed, 0.05 * speed.mean()))])
    arc /= arc[-1]
    lin = np.linspace(0, 1, M)
    prog = (1 - ARC) * lin + ARC * arc           # progress reached at each source frame
    N = int(round(seconds * FPS))

    def source_at(u):                            # u in 0..1 of output time -> source frame position
        return float(np.interp(ease(min(1, max(0, u)), k_ease), prog, np.arange(M)))

    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)

    def sample(s):
        """The clip at a fractional frame position, colour corrected, float32."""
        s = min(M - 1, max(0, s))
        i = min(M - 2, int(s)); t = s - i
        if t < 1e-3: img = frames[i].astype(np.float32)
        elif t > 1 - 1e-3: img = frames[i + 1].astype(np.float32)
        else:
            f = cv2.resize(fwd[i], (W, H), interpolation=cv2.INTER_LINEAR) * 2
            b = cv2.resize(bwd[i], (W, H), interpolation=cv2.INTER_LINEAR) * 2
            w0 = cv2.remap(frames[i], xx - t * f[..., 0], yy - t * f[..., 1], cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
            w1 = cv2.remap(frames[i + 1], xx - (1 - t) * b[..., 0], yy - (1 - t) * b[..., 1], cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
            img = w0.astype(np.float32) * (1 - t) + w1.astype(np.float32) * t
        q = s / (M - 1)
        w0 = max(0.0, 1 - s / head) if head else 1 - q
        w1 = max(0.0, 1 - (M - 1 - s) / tail) if tail else q
        return img * (1 + (g0 - 1) * w0 + (g1 - 1) * w1) + (o0 * w0 + o1 * w1)

    out = []
    nset = max(2, int(round(SETTLE * FPS)))
    Af, Bf = A.astype(np.float32), B.astype(np.float32)
    for n in range(N):
        u = n / (N - 1)
        lo, hi = source_at(u - 0.5 * SHUTTER / (N - 1)), source_at(u + 0.5 * SHUTTER / (N - 1))
        span = hi - lo
        K = int(min(9, max(1, np.ceil(span * 2.5))))
        if K == 1: img = sample(source_at(u))
        else:
            img = np.zeros((H, W, 3), np.float32)
            for j in range(K): img += sample(lo + span * (j + 0.5) / K)
            img /= K
        # ease onto the stills at both ends
        if n < nset:
            w = 1 - n / nset; w = w * w * (3 - 2 * w)
            img = img * (1 - w) + Af * w
        if n >= N - nset:
            w = (n - (N - 1 - nset)) / nset; w = w * w * (3 - 2 * w)
            img = img * (1 - w) + Bf * w
        out.append(np.clip(img + 0.5, 0, 255).astype(np.uint8))
        if n % 30 == 0: print(f'  frame {n}/{N} (source {source_at(u):.1f}, exposure spans {span:.2f} frames, {K} samples)', flush=True)

    OUT.mkdir(parents=True, exist_ok=True)

    def encode(seq, path, height, crf):
        vf = f'scale=-2:{height}:flags=lanczos:in_range=full:out_range=tv:out_color_matrix=bt709,format=yuv420p'
        p = subprocess.Popen([FF, '-hide_banner', '-loglevel', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'bgr24', '-s', f'{W}x{H}', '-r', str(FPS), '-i', '-',
                              '-vf', vf, '-c:v', 'libx264', '-preset', 'veryslow', '-crf', str(crf), '-profile:v', 'high', '-g', str(FPS), '-bf', '3',
                              '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv',
                              '-movflags', '+faststart', '-an', str(path)], stdin=subprocess.PIPE)
        for f in seq: p.stdin.write(f.tobytes())
        p.stdin.close(); p.wait()
        print(f'  {path.name}: {path.stat().st_size / 1e6:.2f} MB')

    # crf 25 / 26 with the slowest preset: half the size of crf 20, no difference to see, and a film that has to
    # arrive before the first click (crf 20 was ~21 Mbit/s, so a first visit on an ordinary line got the fallback)
    encode(out, OUT / f'{name}.mp4', 1080, 25)
    encode(out[::-1], OUT / f'{name}-back.mp4', 1080, 25)
    encode(out, OUT / f'{name}-m.mp4', 720, 26)
    encode(out[::-1], OUT / f'{name}-back-m.mp4', 720, 26)


main()
