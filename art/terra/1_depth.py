"""Depth for every frame (Depth Anything V2 small) and how far the picture moves between frames.
   1_depth.py <ffmpeg> <model.onnx> <outdir> A B C"""
import sys, subprocess, numpy as np, cv2, onnxruntime as ort
FF, MODEL, OUT, *CL = sys.argv[1:]
W, H = 700, 392
so = ort.SessionOptions(); so.intra_op_num_threads = 8
net = ort.InferenceSession(MODEL, so, providers=['CPUExecutionProvider'])
M, SD = np.array([.485, .456, .406], 'f4'), np.array([.229, .224, .225], 'f4')
for c in CL:
    p = subprocess.Popen([FF, '-v', 'error', '-i', f'{c}.mp4', '-vf', f'scale={W}:{H}:flags=area', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], stdout=subprocess.PIPE)
    D, F, prev = [], [0.0], None
    while (b := p.stdout.read(W * H * 3)):
        im = np.frombuffer(b, 'u1').reshape(H, W, 3)
        x = ((im / 255. - M) / SD).astype('f4').transpose(2, 0, 1)[None]
        D.append(net.run(None, {'pixel_values': x})[0][0].astype('f4'))
        g = cv2.resize(cv2.cvtColor(im, cv2.COLOR_RGB2GRAY), (462, 259))
        if prev is not None:
            fl = cv2.calcOpticalFlowFarneback(prev, g, None, .5, 4, 25, 3, 7, 1.5, 0)
            F.append(float(np.percentile(np.hypot(fl[..., 0], fl[..., 1]), 70)))
        prev = g
        if len(D) % 24 == 0: print(c, len(D), flush=True)
    np.save(f'{OUT}/{c}_depth.npy', np.stack(D).astype('f2')); np.save(f'{OUT}/{c}_flow.npy', np.array(F))
    print(c, len(D), np.round(F, 2).tolist())
