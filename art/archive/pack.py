# Cuts the chosen stills of every work into the pictures THE ARCHIVE hangs:
#   site/public/archive/t-<n>.webp      sheets of small pictures, one for each panel on the walls, in hanging order
#   site/public/archive/w/<slug>-<k>.webp   the same pictures large, for the panel that comes out and for the project page
#   site/archive/art.ts                 which of a work's pictures are close details
# python art/archive/pack.py <captures> <captures-hd> [check.jpg]      (after: node art/archive/plan.mjs > art/archive/gen/plan.json)
import json, os, sys
from PIL import Image

here = os.path.dirname(os.path.abspath(__file__))
root = os.path.dirname(os.path.dirname(here))
caps, hd = sys.argv[1].split(','), sys.argv[2]
plan = json.load(open(os.path.join(here, 'gen', 'plan.json')))

# A number is a still (how far down the page it was taken). 'd<still>:x,y,zoom' is a close detail of one.
PICK = {
    'ronin': [0, 'd0:.52,.56,2.1'], 'abyss': [0, 'd0:.30,.64,2.1'], 'clause': [0, 'd0:.24,.52,2.3'], 'obsidian': [0, 'd0:.5,.74,2.0'],
    'marionette': [0, 'd0:.5,.74,2.3', 'd0:.24,.3,2.1'], 'architect': [0, 1, 2], 'linea': [0, 'd0:.66,.66,2.3', 'd0:.42,.2,2.0'],
    'unknown': [0, 3, 'd0:.5,.42,2.3'], 'cove': [0, 'd0:.42,.5,2.3', 'd0:.72,.62,2.3'],
    'terra': [0, 1, 2, 4], 'stride': [0, 2, 3, 1], 'vista': [0, 5, 4, 2], 'unwritten': [0, 2, 3, 5], 'cartographia': [0, 3, 4, 5], 'solitude': [0, 1, 4, 5],
    'hive': [0, 1, 2, 4, 5], 'folio': [0, 1, 2, 3, 4], 'forma': [0, 1, 2, 4, 5], 'chronos': [0, 1, 2, 3, 5], 'singularity': [0, 1, 2, 4, 3], 'verdant': [0, 1, 2, 3, 4], 'pigment': [0, 1, 2, 3, 5],
    'vector': [0, 1, 3, 5], 'below': [0, 1, 2, 3], 'musashi': [0, 1, 2, 4], 'aer': [0, 3, 4, 5], 'prism': [0, 2, 3, 4], 'aurel': [0, 2, 3, 5], 'sumi': [0, 1, 3, 4],
    'calea': [0, 2, 4, 5], 'tideline': [0, 2, 4, 5], 'other': [0, 2, 4, 5], 'offseason': [0, 2, 4, 5], 'underground': [0, 2, 3, 4], 'uniform': [0, 1, 2, 4],
    'altitude': [0, 2, 3, 5], 'otto': [0, 1, 2, 4], 'district': [0, 2, 3, 5], 'navarro': [0, 5, 1, 2], 'negative': [0, 1, 3, 5],
    'monolith': [0, 1, 2, 3, 4, 5, 'd3:.5,.52,1.9', 'd5:.42,.5,1.9'],
}
TW, TH, PER, COLS = 384, 240, 40, 5
BW, BH = 1280, 800

def still(slug, k, sharp=False):
    for d in ([hd] if sharp else []) + caps:
        f = os.path.join(d, f'{slug}-{k}.webp')
        if os.path.exists(f): return Image.open(f).convert('RGB')
    raise SystemExit(f'no still {slug}-{k}')

def picture(slug, spec):
    if isinstance(spec, int): return still(slug, spec), 'f'
    k, rest = spec[1:].split(':'); x, y, zoom = map(float, rest.split(','))
    im = still(slug, int(k), True)
    w, h = im.size[0] / zoom, im.size[1] / zoom
    l = min(max(x * im.size[0] - w / 2, 0), im.size[0] - w); t = min(max(y * im.size[1] - h / 2, 0), im.size[1] - h)
    return im.crop((round(l), round(t), round(l + w), round(t + h))), 'd'

out = os.path.join(root, 'site', 'public', 'archive'); os.makedirs(os.path.join(out, 'w'), exist_ok=True)
small, kinds = [], {}
for w in plan['works']:
    slug, n = w['slug'], len(w['cells'])
    specs = PICK[slug]
    assert len(specs) == n, f'{slug}: {len(specs)} pictures for {n} panels'
    kinds[slug] = ''
    for k, spec in enumerate(specs):
        im, kind = picture(slug, spec)
        kinds[slug] += kind
        im.resize((BW, BH), Image.LANCZOS).save(os.path.join(out, 'w', f'{slug}-{k}.webp'), quality=80, method=6)
        small.append(im.resize((TW, TH), Image.LANCZOS))
for s in range(0, len(small), PER):
    part = small[s:s + PER]
    sheet = Image.new('RGB', (COLS * TW, -(-len(part) // COLS) * TH))
    for i, im in enumerate(part): sheet.paste(im, ((i % COLS) * TW, (i // COLS) * TH))
    sheet.save(os.path.join(out, f't-{s // PER}.webp'), quality=80, method=6)
with open(os.path.join(root, 'site', 'archive', 'art.ts'), 'w') as f:
    f.write('// Written by art/archive/pack.py. For each work, its pictures in hanging order: f a whole screen, d a close detail.\n')
    f.write('export const ART: Record<string, string> = ' + json.dumps(kinds) + ';\n')
if len(sys.argv) > 3:
    # everything that will hang, on one sheet, to look over before it goes up
    cw, ch = 256, 160
    sheet = Image.new('RGB', (12 * cw, -(-len(small) // 12) * ch), (20, 20, 20))
    for i, im in enumerate(small): sheet.paste(im.resize((cw, ch), Image.LANCZOS), ((i % 12) * cw, (i // 12) * ch))
    sheet.save(sys.argv[3], quality=84)
print(len(small), 'pictures')
