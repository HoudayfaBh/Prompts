import numpy as np
from PIL import Image
OUT = '../../site/public/static/'
def crop(im):
    a = np.array(im); ys, xs = np.where(a[..., 3] > 24)
    return im.crop((xs.min(), ys.min(), xs.max() + 1, ys.max() + 1))
f = crop(Image.open('gen/face.png').convert('RGBA')); f.save(OUT + 'face.webp', quality=88, method=6); print('face', f.size)
t = Image.open('gen/tree.png').convert('RGBA'); t.save(OUT + 'tree.webp', quality=86, method=6); print('tree', t.size)
d = crop(Image.open('gen/dial.png').convert('RGBA')); d.save(OUT + 'dial.webp', quality=88, method=6); print('dial', d.size)
# closing scene: yellow ink on near-black (white paper -> ink, black -> ground)
q = np.asarray(Image.open('gen/quiet.png').convert('L')).astype(np.float32) / 255
q = np.clip((q - .18) / .64, 0, 1) ** 1.1
ink = np.array([227, 255, 31], np.float32); gnd = np.array([15, 15, 18], np.float32)
rgb = gnd + (ink - gnd) * q[..., None]
Image.fromarray(rgb.astype(np.uint8)).save(OUT + 'quiet.webp', quality=86, method=6)
Image.fromarray(rgb.astype(np.uint8)).save('quiet_yellow.jpg', quality=90)
