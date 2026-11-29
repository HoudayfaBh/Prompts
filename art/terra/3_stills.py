"""Rock layers, posters, card pictures.   3_stills.py <ffmpeg> <public dir>"""
import sys, subprocess, numpy as np
from PIL import Image, ImageFilter
FF, OUT = sys.argv[1:]
for n in ('rockL', 'rockR'):
    im = np.asarray(Image.open(f'{n}.png').convert('RGBA')).astype('f4')
    a = im[..., 3] / 255
    # bleed colour outward so filtered edges never pick up the transparent black
    rgb = im[..., :3].copy(); w = a.copy()
    for r in (2, 6, 18, 50):
        num = np.stack([np.asarray(Image.fromarray((rgb[..., k] * w).clip(0, 255).astype('u1')).filter(ImageFilter.GaussianBlur(r))) for k in range(3)], -1).astype('f4')
        den = np.asarray(Image.fromarray((w * 255).astype('u1')).filter(ImageFilter.GaussianBlur(r))).astype('f4')[..., None] / 255
        fill = num / np.maximum(den, 1e-3); m = (w < .98)[..., None] & (den > .02)
        rgb = np.where(m, rgb * w[..., None] + fill * (1 - w[..., None]), rgb); w = np.maximum(w, (den[..., 0] > .02).astype('f4'))
    o = Image.fromarray(np.dstack([rgb.clip(0, 255), im[..., 3]]).astype('u1'), 'RGBA')
    box = o.getchannel('A').point(lambda v: 255 if v > 8 else 0).getbbox(); print(n, box)
    o.resize((2560, 1440), Image.LANCZOS).save(f'{OUT}/{n}.webp', quality=84, method=6, exact=True)
for n, f in (('A', 0),):
    raw = subprocess.run([FF, '-v', 'error', '-i', f'{n}.mp4', '-vf', f"select=eq(n\\,{f}),scale=2560:1440:flags=lanczos", '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], capture_output=True).stdout
    Image.fromarray(np.frombuffer(raw, 'u1').reshape(1440, 2560, 3)).save(f'{OUT}/poster.webp', quality=86, method=6)
for i in range(1, 5):
    Image.open(f's{i}.png').convert('RGB').resize((960, 1200), Image.LANCZOS).save(f'{OUT}/s{i}.webp', quality=82, method=6)
