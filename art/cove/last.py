# COVE, film first: look at a generated clip, and take the frame the tour will rest on.
#
#   last.py <clip name> sheet            nine evenly spaced frames in one picture (scratch check)
#   last.py <clip name> take [n]         frames/<clip>_last.png = the frame n from the end (default 0),
#                                        and vid/<clip>_cut.mp4 = the clip up to that frame
import subprocess, sys
from pathlib import Path
import cv2
import numpy as np

FF = '/Applications/Screen Studio.app/Contents/Resources/app.asar.unpacked/bin/ffmpeg-darwin-arm64'
HERE = Path(__file__).parent
name, what = sys.argv[1], sys.argv[2]
cap = cv2.VideoCapture(str(HERE / 'vid' / f'{name}.mp4'))
frames = []
while True:
    ok, f = cap.read()
    if not ok: break
    frames.append(f)
fps = cap.get(cv2.CAP_PROP_FPS) or 24
print(len(frames), 'frames', frames[0].shape[1], 'x', frames[0].shape[0], f'{fps:.2f} fps')

if what == 'sheet':
    out = Path(sys.argv[3]) if len(sys.argv) > 3 else HERE / 'vid' / f'{name}_sheet.jpg'
    pick = [frames[round(i * (len(frames) - 1) / 8)] for i in range(9)]
    small = [cv2.resize(f, (960, 540), interpolation=cv2.INTER_AREA) for f in pick]
    rows = [np.hstack(small[r * 3:r * 3 + 3]) for r in range(3)]
    cv2.imwrite(str(out), np.vstack(rows), [cv2.IMWRITE_JPEG_QUALITY, 88])
    print(out)
else:
    n = int(sys.argv[3]) if len(sys.argv) > 3 else 0
    keep = len(frames) - n
    cv2.imwrite(str(HERE / 'frames' / f'{name}_last.png'), cv2.resize(frames[keep - 1], (1920, 1080), interpolation=cv2.INTER_LANCZOS4))
    subprocess.run([FF, '-v', 'error', '-y', '-i', str(HERE / 'vid' / f'{name}.mp4'), '-frames:v', str(keep), '-c:v', 'libx264', '-crf', '12', '-pix_fmt', 'yuv420p', str(HERE / 'vid' / f'{name}_cut.mp4')], check=True)
    print('took frame', keep - 1, 'of', len(frames))
