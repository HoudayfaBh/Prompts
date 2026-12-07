# Draw each product's silhouette, flat grey on chroma green, on a 9:16 4K canvas.
# The silhouette's box is recorded so the painted artwork can be cut back out.
import json, sys
from PIL import Image, ImageDraw
W, H, M = 2160, 3840, 130
data = json.load(open('outlines.json'))
boxes = {}
for o in data:
    s = (H - 2 * M) / o['L']                 # pixels per metre
    w = o['W'] * s
    x0, y0 = (W - w) / 2, M
    im = Image.new('RGB', (W, H), (0, 177, 64))
    d = ImageDraw.Draw(im)
    for poly in o['polys']:
        pts = [(W / 2 + x * s, M + (o['L'] / 2 - y) * s) for x, y in poly]
        d.polygon(pts, fill=(150, 150, 150))
    im.save(f"tpl/{o['slug']}.png")
    boxes[o['slug']] = [round(x0), y0, round(w), H - 2 * M]
json.dump(boxes, open('tpl/boxes.json', 'w'))
print(boxes)
