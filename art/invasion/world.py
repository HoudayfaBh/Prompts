# Land mask in the Natural Earth projection (Savric et al.), from world-atlas land-50m topojson.
#   python world.py <land-50m.json>  -> site/public/invasion/land.png
# The page uses the same projection (see PROJ in site/invasion/spread.ts) to place routes.
import json, math, os, sys
import numpy as np
from PIL import Image, ImageDraw

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '..', '..', 'site', 'public', 'invasion')
W, H = 2048, 1024
# visible window in projected units: drop Antarctica, keep the Arctic
X0, X1 = -2.75, 2.75
Y0, Y1 = -1.02, 1.36   # projected y for about -58 .. +84 degrees


def proj(lon, lat):
    l, p = math.radians(lon), math.radians(lat)
    p2 = p * p; p4 = p2 * p2
    x = l * (0.8707 - 0.131979 * p2 + p4 * (-0.013791 + p4 * p2 * (0.003971 - 0.001529 * p2)))
    y = p * (1.007226 + p2 * (0.015085 + p4 * (-0.044475 + 0.028874 * p2 - 0.005916 * p4)))
    return x, y


def px(x, y):
    return (x - X0) / (X1 - X0) * W, (Y1 - y) / (Y1 - Y0) * H


def main(path):
    topo = json.load(open(path))
    sc, tr = topo['transform']['scale'], topo['transform']['translate']
    arcs = []
    for a in topo['arcs']:
        x = y = 0; pts = []
        for dx, dy in a:
            x += dx; y += dy
            pts.append((x * sc[0] + tr[0], y * sc[1] + tr[1]))
        arcs.append(pts)

    def ring(idx):
        pts = []
        for i in idx:
            seg = arcs[i] if i >= 0 else arcs[~i][::-1]
            pts.extend(seg if not pts else seg[1:])
        return pts

    img = Image.new('L', (W * 2, H * 2), 0)
    d = ImageDraw.Draw(img)
    for g in topo['objects']['land']['geometries']:
        polys = g['arcs'] if g['type'] == 'MultiPolygon' else [g['arcs']]
        for poly in polys:
            for k, r in enumerate(poly):
                pts = ring(r)
                if max(p[1] for p in pts) < -60: continue   # Antarctica
                # unwrap longitudes across the antimeridian, then draw the ring at -360/0/+360
                un = [pts[0]]
                for lo, la in pts[1:]:
                    p0 = un[-1][0]
                    while lo - p0 > 180: lo -= 360
                    while lo - p0 < -180: lo += 360
                    un.append((lo, la))
                mean = sum(lo for lo, _ in un) / len(un)
                shift = -360 * round(mean / 360)
                un = [(lo + shift, la) for lo, la in un]
                for off in (-360, 0, 360):
                    q = [px(*proj(lo + off, la)) for lo, la in un]   # x is linear in longitude, so it runs past the edge
                    q = [(x * 2, y * 2) for x, y in q]
                    d.polygon(q, fill=255 if k == 0 else 0)
    # clip to the projection outline (meridians -180 and +180)
    edge = Image.new('L', (W * 2, H * 2), 0)
    rim = [px(*proj(-180, la)) for la in range(-90, 91)] + [px(*proj(180, la)) for la in range(90, -91, -1)]
    ImageDraw.Draw(edge).polygon([(x * 2, y * 2) for x, y in rim], fill=255)
    img = Image.fromarray((np.asarray(img).astype(np.uint16) * np.asarray(edge) // 255).astype(np.uint8))
    edge.resize((W, H), Image.LANCZOS).save(os.path.join(OUT, 'globe.png'), optimize=True)
    img = img.resize((W, H), Image.LANCZOS)
    img.save(os.path.join(OUT, 'land.png'), optimize=True)
    print('land', os.path.getsize(os.path.join(OUT, 'land.png')) // 1024, 'KB')


if __name__ == '__main__':
    main(sys.argv[1])
