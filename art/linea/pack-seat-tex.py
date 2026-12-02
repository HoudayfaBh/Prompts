# Seat textures for the site at 1024: colour with a leather mask in alpha, normal, and roughness/metal.
import sys
from PIL import Image, ImageFilter
import numpy as np
name = sys.argv[1]
out = '../../site/public/linea/'
N = 1024
col = Image.open(f'{name}-tex1.png').convert('RGB').resize((N, N), Image.LANCZOS)
c = np.asarray(col).astype(np.float32) / 255
mx, mn = c.max(2), c.min(2)
sat = (mx - mn) / np.maximum(mx, 1e-4)
warm = (c[..., 0] > c[..., 1]) & (c[..., 1] > c[..., 2])
r, g, b = c[..., 0], c[..., 1], c[..., 2]
if 'standard' in name:      # pine green fabric
    mask = ((g > r * 1.08) & (g > b * 1.03) & (sat > 0.22)).astype(np.float32)
elif 'atelier' in name:     # aubergine velvet: red and blue over green (the walnut has blue under green)
    mask = ((r > g * 1.2) & (b > g * 1.02) & (sat > 0.18)).astype(np.float32)
else:                       # cognac leather: warm, saturated and fairly light; the walnut is darker
    mask = (warm & (sat > 0.5) & (mx > 0.3)).astype(np.float32)
m = Image.fromarray((mask * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.2))
rgba = col.copy(); rgba.putalpha(m)
rgba.save(f'{out}{name}-color.webp', quality=88, method=6, exact=True)
Image.open(f'{name}-tex0.png').convert('RGB').resize((N, N), Image.LANCZOS).save(f'{out}{name}-normal.webp', quality=92, method=6)
Image.open(f'{name}-tex2.png').convert('RGB').resize((N, N), Image.LANCZOS).save(f'{out}{name}-mr.webp', quality=88, method=6)
S = '/private/tmp/claude-501/-Users-bhhoudayfa-Inspora-Promptinspo/5cb03230-3949-45a1-a83f-414329f73c6f/scratchpad/'
prev = Image.new('RGB', (1024, 512)); prev.paste(col.resize((512, 512)), (0, 0)); prev.paste(m.convert('RGB').resize((512, 512)), (512, 0)); prev.save(S + f'{name}-mask.jpg', quality=85)
print('leather share', round(float(mask.mean()), 3))
