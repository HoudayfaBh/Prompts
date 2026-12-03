"""MUSASHI orbit: four anchored Kling quarters -> one 360-degree, evenly paced,
matted frame sequence for scroll scrubbing.

  a  front -> left      (forward)
  f  back  -> left      (played reversed: left -> back)
  c  back  -> right     (forward)
  e  front -> right     (played reversed: right -> front)

Run from art/musashi with the scratch venv:  python -I build_seq.py
Writes seq/raw/NNN.png (RGBA, full 1920x1080) and seq/meta.json.
"""
import json, os, subprocess, sys
import numpy as np, cv2
from PIL import Image

FF = '/Applications/Screen Studio.app/Contents/Resources/app.asar.unpacked/bin/ffmpeg-darwin-arm64'
PER_QUARTER = int(os.environ.get('PER_Q', 60))

def frames(clip):
    d = f'frames/{clip}'
    if not os.path.isdir(d) or not os.listdir(d):
        os.makedirs(d, exist_ok=True)
        subprocess.run([FF, '-loglevel', 'error', '-y', '-i', f'{clip}.mp4', f'{d}/%03d.png'], check=True)
    return sorted(os.path.join(d, x) for x in os.listdir(d) if x.endswith('.png'))

quarters = [('a', False), ('f', True), ('c', False), ('e', True)]

def small(p):
    g = cv2.cvtColor(cv2.imread(p), cv2.COLOR_BGR2GRAY)
    return cv2.resize(g, (480, 270), interpolation=cv2.INTER_AREA)

from rembg import new_session, remove
sess = new_session('isnet-general-use')
os.makedirs('seq/lowmask', exist_ok=True)
def lowmask(p):
    q = 'seq/lowmask/' + p.split('/')[1] + '_' + os.path.basename(p)
    if not os.path.exists(q):
        im = Image.open(p).convert('RGB').resize((960, 540))
        remove(im, session=sess, only_mask=True).resize((480, 270)).save(q)
    return np.array(Image.open(q), np.float32) / 255

picked = []  # (path, quarter, progress)
for qi, (clip, rev) in enumerate(quarters):
    fs = frames(clip)
    if rev:
        fs = fs[::-1]
    # progress = cumulative optical-flow magnitude, averaged over the figure only
    cum = [0.0]
    prev = small(fs[0])
    for p in fs[1:]:
        cur = small(p)
        flow = cv2.calcOpticalFlowFarneback(prev, cur, None, 0.5, 3, 21, 3, 5, 1.1, 0)
        m = lowmask(p)
        mag = np.linalg.norm(flow, axis=2)
        cum.append(cum[-1] + float((mag * m).sum() / max(m.sum(), 1)) + 1e-4)
        prev = cur
    cum = np.array(cum) / cum[-1]
    # PER_QUARTER samples at progress k/PER_QUARTER (k=0..PER_QUARTER-1); next quarter supplies its end
    for k in range(PER_QUARTER):
        t = k / PER_QUARTER
        i = int(np.argmin(np.abs(cum - t)))
        picked.append((fs[i], qi, float(t)))
    print(clip, 'rev' if rev else 'fwd', len(fs), 'frames; flow curve at 25/50/75%:',
          [int(np.argmin(np.abs(cum - x))) for x in (0.25, 0.5, 0.75)], file=sys.stderr)

os.makedirs('seq/raw', exist_ok=True)
os.makedirs('seq/cache', exist_ok=True)
import shutil
for n, (p, qi, t) in enumerate(picked):
    out = f'seq/raw/{n:03d}.png'
    c = 'seq/cache/' + p.split('/')[1] + '_' + os.path.basename(p)
    if not os.path.exists(c):
        im = Image.open(p).convert('RGB')
        a = remove(im, session=sess, only_mask=True)
        rgba = im.copy(); rgba.putalpha(a)
        rgba.save(c)
    shutil.copy(c, out)
    if n % 20 == 0:
        print('matte', n, '/', len(picked), file=sys.stderr)

json.dump({'count': len(picked), 'perQuarter': PER_QUARTER,
           'source': [(p, qi, t) for p, qi, t in picked]}, open('seq/meta.json', 'w'), indent=0)
