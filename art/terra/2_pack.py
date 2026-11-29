"""Grade fixes, depth strip, and the .film container the page scrubs through.
   2_pack.py <ffmpeg> <workdir> <public dir> <height> <crf> A B C D
   One picture = colour on top; underneath, depth (half width) and the motion to the next picture (x and y, a quarter each),
   so a moment between two pictures can be drawn by moving pixels instead of fading.
   File = u32 length + JSON, then Annex B pictures back to back. A key picture every GOP."""
import sys, json, struct, subprocess, numpy as np, cv2
from scipy.ndimage import gaussian_filter1d
FF, WORK, OUT, H, CRF, *CL = sys.argv[1:]
H = int(H); W = H * 16 // 9; S = H // 3; GOP = 6; FLOW = .07

def frames(c):
    p = subprocess.Popen([FF, '-v', 'error', '-i', f'{c}.mp4', '-vf', f'scale={W}:{H}:flags=lanczos', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], stdout=subprocess.PIPE)
    while (b := p.stdout.read(W * H * 3)): yield np.frombuffer(b, 'u1').reshape(H, W, 3)
ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
X = np.linspace(0, 1, W, dtype='f4')[None, :]; Y = np.linspace(0, 1, H, dtype='f4')[:, None]

def fix(c, i, im):
    if c == 'C' and i > 55:      # garden green at the passage mouth becomes dry brush in shadow
        f = im.astype('f4'); r, g, b = f[..., 0], f[..., 1], f[..., 2]
        m = ss(-2, 14, g - np.maximum(r * .97, b)) * ss(.60, .72, X); m = cv2.GaussianBlur(m, (0, 0), H / 360)[..., None]
        y = (f @ np.array([.3, .55, .15], 'f4'))[..., None]
        return (f * (1 - m) + y * np.array([.92, .62, .42], 'f4') * m).clip(0, 255).astype('u1')
    if c == 'B' and i > 118:     # the grey end of the bench takes the colour of the wall
        f = im.astype('f4'); sat = f.max(-1) - f.min(-1); y = f.mean(-1)
        m = ss(34, 16, sat) * ss(.36, .30, X) * ss(.60, .64, Y) * ss(12, 26, y); m = cv2.GaussianBlur(m, (0, 0), H / 360)[..., None]
        return (f * (1 - m) + y[..., None] * np.array([1.22, .82, .5], 'f4') * m).clip(0, 255).astype('u1')
    return im

def dusk(n=110):                 # one unbroken sunset: the generated clip lets the sun climb again, this does not
    all_ = list(frames('D')); A, B = all_[0:8], all_[103:]
    for k in range(n):
        t = k / (n - 1)
        a = A[min(len(A) - 1, int(t * len(A)))].astype('f4') / 255
        u = t * (len(B) - 1); j = int(u); v = u - j
        b = B[j].astype('f4') / 255
        if j + 1 < len(B): b = b * (1 - v) + B[j + 1].astype('f4') / 255 * v
        s = ss(0, 1, np.clip(t * 1.45 - .45 * ss(.0, .58, Y) * (1 - .35 * ss(.58, 1, Y)), 0, 1))[..., None]
        out = (a ** 1.6 * (1 - s) + b ** 1.6 * s) ** (1 / 1.6)
        yield (out * 255 + .5).clip(0, 255).astype('u1')

def joined(c, nxt, k=16):        # the clip's tail is drawn onto the next clip's first picture, so the cut cannot be seen
    fs = list(frames(c)); b = next(frames(nxt)); small = lambda x: cv2.cvtColor(cv2.resize(x, (960, 540), interpolation=cv2.INTER_AREA), cv2.COLOR_RGB2GRAY)
    fl = cv2.calcOpticalFlowFarneback(small(b), small(fs[-1]), None, .5, 5, 31, 5, 7, 1.5, 0)
    fl = cv2.GaussianBlur(cv2.resize(fl, (W, H)) * (W / 960), (0, 0), H / 180); gx, gy = np.meshgrid(np.arange(W, dtype='f4'), np.arange(H, dtype='f4'))
    for i, f in enumerate(fs):
        t = (i - (len(fs) - 1 - k)) / k
        if t > 0:
            w = t * t * (3 - 2 * t); o = cv2.remap(f, gx + fl[..., 0] * w, gy + fl[..., 1] * w, cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)
            f = cv2.addWeighted(o, 1 - w ** 2, b, w ** 2, 0)
        yield f

for c in CL:
    D = np.load(f'{WORK}/{c}_depth.npy').astype('f4'); F = np.load(f'{WORK}/{c}_flow.npy')
    if c == 'D': D = np.repeat(D[:1], 110, 0); F = np.ones(110)
    lo = gaussian_filter1d(np.percentile(D, 1, axis=(1, 2)), 6); hi = gaussian_filter1d(np.percentile(D, 98.5, axis=(1, 2)), 6)
    D = gaussian_filter1d(D, .8, axis=0)
    n = len(D)
    f = gaussian_filter1d(np.clip(F, .15, 14), 4); cum = np.concatenate([[0], np.cumsum(f[1:])]); cum /= cum[-1]
    time = (.72 * cum + .28 * np.arange(n) / (n - 1)).round(5).tolist()
    p = subprocess.Popen([FF, '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H + S}', '-r', '24', '-i', '-',
        '-vf', 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv',
        '-c:v', 'libx264', '-profile:v', 'high', '-level', '5.0', '-preset', 'slow', '-crf', CRF,
        '-x264-params', f'keyint={GOP}:min-keyint={GOP}:scenecut=0:bframes=0:ref=1:aud=1:repeat-headers=1:aq-mode=3:aq-strength=1.1', '-f', 'h264', f'{WORK}/{c}.264'], stdin=subprocess.PIPE)
    src = iter(dusk() if c == 'D' else joined('A', 'B') if c == 'A' else frames(c))
    dis = cv2.DISOpticalFlow_create(cv2.DISOPTICAL_FLOW_PRESET_MEDIUM); dis.setFinestScale(1)
    small = lambda x: cv2.cvtColor(cv2.resize(x, (960, 540), interpolation=cv2.INTER_AREA), cv2.COLOR_RGB2GRAY)
    cur = fix(c, 0, next(src))
    for i in range(n):
        nx = next(src, None); nx = fix(c, i + 1, nx) if nx is not None else None
        pic = np.zeros((H + S, W, 3), 'u1'); pic[:H] = cur
        d = np.clip((D[i] - lo[i]) / (hi[i] - lo[i]), 0, 1)
        pic[H:, :W // 2] = cv2.resize((d * 255).astype('f4'), (W // 2, S), interpolation=cv2.INTER_CUBIC).clip(0, 255).astype('u1')[..., None]
        fl = np.zeros((540, 960, 2), 'f4') if c == 'D' or nx is None or i + 1 >= n else dis.calc(small(cur), small(nx), None)
        fl = cv2.GaussianBlur(cv2.medianBlur(fl, 5), (0, 0), 2.0) / np.array([960, 540], 'f4') / FLOW
        fl = np.sign(fl) * np.sqrt(np.clip(np.abs(fl), 0, 1))          # finer steps for small moves
        for k in (0, 1): pic[H:, W // 2 + k * W // 4: W // 2 + (k + 1) * W // 4] = (cv2.resize(fl[..., k], (W // 4, S), interpolation=cv2.INTER_AREA) * 127 + 128).round().clip(0, 255).astype('u1')[..., None]
        p.stdin.write(pic.tobytes()); cur = nx
    p.stdin.close(); p.wait()
    raw = open(f'{WORK}/{c}.264', 'rb').read(); cut = []; k = raw.find(b'\0\0\0\1\x09')
    while k >= 0: cut.append(k); k = raw.find(b'\0\0\0\1\x09', k + 5)
    sizes = [b - a for a, b in zip(cut, cut[1:] + [len(raw)])]
    assert len(sizes) == n, (len(sizes), n)
    head = json.dumps(dict(w=W, h=H, strip=S, n=n, gop=GOP, codec='avc1.640032', time=time, sizes=sizes), separators=(',', ':')).encode()
    open(f'{OUT}/{c.lower()}-{H}.film', 'wb').write(struct.pack('<I', len(head)) + head + raw[cut[0]:])
    print(c, H, n, round(len(raw) / 1e6, 2), 'MB', flush=True)
