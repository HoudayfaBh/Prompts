"""The flight, packed for scrubbing, and the still the page rests on.
   1_pack.py <ffmpeg> <clip.mp4> <depth.mp4> <still.png> <public dir> <height> <crf> <still width> [first frame] [step]
   The clip is a second rendering of the still, softer and framed wider, so it is matched to it: colour by channel,
   a little sharpening, and the placement of the still inside its first picture goes into the header as `fit`.
   One picture = colour on top; underneath, depth (half width, square root of nearness) and the motion to the next
   picture (x and y, a quarter each), so a moment between two pictures is drawn by moving pixels, not by fading.
   File = u32 length + JSON, then Annex B pictures back to back. A key picture every GOP."""
import sys, os, json, struct, subprocess, numpy as np, cv2
from scipy.ndimage import gaussian_filter1d
FF, CLIP, DEPTH, STILL, OUT, H, CRF, SW = sys.argv[1:9]
FIRST = int(sys.argv[9]) if len(sys.argv) > 9 else 0; STEP = int(sys.argv[10]) if len(sys.argv) > 10 else 1
H = int(H); W = H * 16 // 9; S = H // 3; SW = int(SW); GOP = 5; FLOW = .07

def frames(path, w, h, gray=False):
    p = subprocess.Popen([FF, '-v', 'error', '-i', path, '-vf', f'scale={w}:{h}:flags=lanczos', '-f', 'rawvideo', '-pix_fmt', 'gray' if gray else 'rgb24', '-'], stdout=subprocess.PIPE)
    n = w * h * (1 if gray else 3)
    while (b := p.stdout.read(n)): yield np.frombuffer(b, 'u1').reshape((h, w) if gray else (h, w, 3))

col = list(frames(CLIP, W, H))[FIRST::STEP]; dep = [d.astype('f4') / 255 for d in frames(DEPTH, W // 2, S, True)][FIRST::STEP]
n = min(len(col), len(dep)); col, dep = col[:n], dep[:n]

# where the still sits in the first picture, and what the clip did to its colour
png = cv2.cvtColor(cv2.imread(STILL), cv2.COLOR_BGR2RGB); ph = png.shape[1] * 9 // 16; png = png[(png.shape[0] - ph) // 2:][:ph]
ref = cv2.resize(png, (W, H), interpolation=cv2.INTER_AREA); gray = lambda x: cv2.cvtColor(x, cv2.COLOR_RGB2GRAY)
sift = cv2.SIFT_create(6000); ka, da = sift.detectAndCompute(gray(ref), None); kb, db = sift.detectAndCompute(gray(col[0]), None)
good = [a for a, b in cv2.BFMatcher().knnMatch(da, db, k=2) if a.distance < .7 * b.distance]
M, _ = cv2.estimateAffinePartial2D(np.float32([ka[g.queryIdx].pt for g in good]), np.float32([kb[g.trainIdx].pt for g in good]), ransacReprojThreshold=2.0)
fit = [round(float(M[0, 0]), 5), round(float(M[0, 2]) / W, 5), round(float(M[1, 2]) / H, 5)]
x0, y0, x1, y1 = int(M[0, 2]) + 4, int(M[1, 2]) + 4, int(M[0, 2] + M[0, 0] * W) - 4, int(M[1, 2] + M[0, 0] * H) - 4
a = col[0][y0:y1, x0:x1].reshape(-1, 3).astype('f4'); b = ref.reshape(-1, 3).astype('f4')
gain = b.std(0) / a.std(0); lift = b.mean(0) - a.mean(0) * gain
def match(im):
    f = im.astype('f4') * gain + lift; return np.clip(f + .55 * (f - cv2.GaussianBlur(f, (0, 0), H / 700)), 0, 255).astype('u1')
col = [match(c) for c in col]

D = gaussian_filter1d(np.stack(dep), 1.0, axis=0)          # depth does not flicker
small = lambda x: cv2.cvtColor(cv2.resize(x, (960, 540), interpolation=cv2.INTER_AREA), cv2.COLOR_RGB2GRAY)
dis = cv2.DISOpticalFlow_create(cv2.DISOPTICAL_FLOW_PRESET_MEDIUM); dis.setFinestScale(1)
flows = [dis.calc(small(col[i]), small(col[i + 1]), None) for i in range(n - 1)] + [np.zeros((540, 960, 2), 'f4')]
# even pace: the page asks for a share of the distance flown, not of the time
pace = gaussian_filter1d(np.array([np.percentile(np.hypot(f[..., 0], f[..., 1]), 70) for f in flows[:-1]] + [1.]), 3)
cum = np.concatenate([[0], np.cumsum(pace[:-1])]); cum /= cum[-1]
time = (.6 * cum + .4 * np.arange(n) / (n - 1)).round(5).tolist()

def picture(i):
    pic = np.zeros((H + S, W, 3), 'u1'); pic[:H] = col[i]
    pic[H:, :W // 2] = (np.sqrt(np.clip(D[i], 0, 1)) * 255).round().astype('u1')[..., None]
    fl = cv2.GaussianBlur(cv2.medianBlur(flows[i], 5), (0, 0), 2.0) / np.array([960, 540], 'f4') / FLOW
    fl = np.sign(fl) * np.sqrt(np.clip(np.abs(fl), 0, 1))  # finer steps for small moves
    for k in (0, 1): pic[H:, W // 2 + k * W // 4: W // 2 + (k + 1) * W // 4] = (cv2.resize(fl[..., k], (W // 4, S), interpolation=cv2.INTER_AREA) * 127 + 128).round().clip(0, 255).astype('u1')[..., None]
    return pic

raw264 = f'{OUT}/fly-{H}.264'
p = subprocess.Popen([FF, '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H + S}', '-r', '24', '-i', '-',
    '-vf', 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv',
    '-c:v', 'libx264', '-profile:v', 'high', '-level', '5.0', '-preset', 'slow', '-crf', CRF,
    '-x264-params', f'keyint={GOP}:min-keyint={GOP}:scenecut=0:bframes=0:ref=1:aud=1:repeat-headers=1:aq-mode=3:aq-strength=1.1', '-f', 'h264', raw264], stdin=subprocess.PIPE)
for i in range(n): p.stdin.write(picture(i).tobytes())
p.stdin.close(); p.wait()
raw = open(raw264, 'rb').read(); cut = []; k = raw.find(b'\0\0\0\1\x09')
while k >= 0: cut.append(k); k = raw.find(b'\0\0\0\1\x09', k + 5)
sizes = [b - a for a, b in zip(cut, cut[1:] + [len(raw)])]
assert len(sizes) == n, (len(sizes), n)
head = json.dumps(dict(w=W, h=H, strip=S, n=n, gop=GOP, codec='avc1.640032', fit=fit, time=time, sizes=sizes), separators=(',', ':')).encode()
open(f'{OUT}/fly-{H}.film', 'wb').write(struct.pack('<I', len(head)) + head + raw[cut[0]:]); os.remove(raw264)

# the still: the picture itself, with the first frame's depth brought across to it
sh = SW * 9 // 16; ss_ = sh // 3; pic = np.zeros((sh + ss_, SW, 3), 'u1'); pic[:sh] = cv2.resize(png, (SW, sh), interpolation=cv2.INTER_AREA)
d0 = cv2.resize(D[0], (W, H), interpolation=cv2.INTER_CUBIC)
dp = cv2.warpAffine(d0, M, (W, H), flags=cv2.INTER_LINEAR | cv2.WARP_INVERSE_MAP, borderMode=cv2.BORDER_REPLICATE)
pic[sh:, :SW // 2] = (np.sqrt(np.clip(cv2.resize(dp, (SW // 2, ss_), interpolation=cv2.INTER_AREA), 0, 1)) * 255).round().astype('u1')[..., None]; pic[sh:, SW // 2:] = 128
cv2.imwrite(f'{OUT}/still-{SW}.webp', cv2.cvtColor(pic, cv2.COLOR_RGB2BGR), [cv2.IMWRITE_WEBP_QUALITY, 90])
print(H, n, round(len(raw) / 1e6, 2), 'MB', 'fit', fit, 'gain', gain.round(3).tolist(), 'lift', lift.round(1).tolist(), flush=True)
