"""The sky of the last scene, cut along roof, buttes and cliff.   4_sky.py <ffmpeg> <workdir> <public dir>"""
import sys, subprocess, numpy as np, cv2
FF, WORK, OUT = sys.argv[1:]
W, H = 1920, 1080
im = np.frombuffer(subprocess.run([FF, '-v', 'error', '-i', 'D.mp4', '-vf', f"select=eq(n\\,1),scale={W}:{H}:flags=lanczos", '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'bgr24', '-'], capture_output=True).stdout, 'u1').reshape(H, W, 3)
m = np.full((H, W), cv2.GC_PR_BGD, 'u1')
d = cv2.resize(np.load(f'{WORK}/D_depth.npy')[0].astype('f4'), (W, H), interpolation=cv2.INTER_CUBIC)
d = (d - d.min()) / (d.max() - d.min())
m[d < .02] = cv2.GC_PR_FGD; m[d > .08] = cv2.GC_PR_BGD; m[d > .25] = cv2.GC_BGD
m[:int(H * .25), int(W * .05):int(W * .85)] = cv2.GC_FGD; m[int(H * .30):int(H * .50), int(W * .40):int(W * .80)] = cv2.GC_FGD; m[int(H * .60):] = cv2.GC_BGD
b = np.zeros((1, 65)); f = np.zeros((1, 65)); cv2.grabCut(im, m, None, b, f, 8, cv2.GC_INIT_WITH_MASK)
k = np.isin(m, (1, 3)).astype('u1')
bx = np.s_[int(H * .505):int(H * .59), int(W * .60):int(W * .68)]  # the sun itself
k[bx] |= (cv2.GaussianBlur(im[bx], (0, 0), 1.2)[..., 2] > 178).astype('u1')
n, lab = cv2.connectedComponents(k); k = (lab == lab[10, W // 2]).astype('u1')
k = 1 - k; n, lab = cv2.connectedComponents(k); k = 1 - (lab == lab[H - 5, W // 2]).astype('u1')
a = cv2.GaussianBlur(cv2.erode(k, np.ones((2, 2), 'u1')).astype('f4'), (0, 0), 1.0)
cv2.imwrite(f'{OUT}/sky.webp', (a * 255).astype('u1'), [cv2.IMWRITE_WEBP_QUALITY, 90])
p = im.copy(); p[..., 1] = np.where(k > 0, 255, p[..., 1]); cv2.imwrite(f'{WORK}/skychk.jpg', np.hstack([p[::2, ::2], cv2.cvtColor((d[::2, ::2] * 255).astype('u1'), cv2.COLOR_GRAY2BGR)]))
