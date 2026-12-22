"""sky.py: draws the star map on the Yıldızlar Projesi billboard from that project's own public data.

    python3 tools/sky.py ../art/concepts/metro/sky public/img/work_sky.svg

The folder holds two files copied from github.com/burakTanBilgi/yildizlarProjesi, folder data/:
  bsc5.json                  the Yale Bright Star Catalog (per star: RA, Dec, Vmag, B-V)
  constellations.lines.json  the constellations' lines (d3-celestial; points are RA and Dec in degrees)
The drawing follows the project's own rules (sketch.js, astro_math.js, globals.js): a stereographic projection, each
star coloured by its B-V index, the lines faint white, the chosen constellation's lines gold. Nothing is placed by
hand: every dot is a catalogued star at its place, sized by its brightness.
"""
import json
import math
import re
import sys

SRC, OUT = sys.argv[1], sys.argv[2]
W, H = 700, 435                       # the map's part of the billboard
RA0, DEC0 = 66.1, 5.0                 # the middle of the view: west of Orion, so Orion stands in the left third, Taurus beside it
SCALE = 12.5 * 180 / math.pi          # pixels for one radian at the middle (12.5 px for a degree)
FAINTEST = 6.0                        # stars fainter than this are left out
CHOSEN = 'Ori'


def place(ra, dec):
    """Stereographic projection. East is to the left, as the sky is seen from the ground. None if behind the view."""
    a, d, d0 = math.radians(ra - RA0), math.radians(dec), math.radians(DEC0)
    c = 1 + math.sin(d0) * math.sin(d) + math.cos(d0) * math.cos(d) * math.cos(a)
    if c < 0.4:
        return None
    k = 2 / c * SCALE / 2
    return (W * 0.5 - k * math.cos(d) * math.sin(a),
            H * 0.5 - k * (math.cos(d0) * math.sin(d) - math.sin(d0) * math.cos(d) * math.cos(a)))


def degrees(text, hours=False):
    n = [float(v) for v in re.findall(r'[\d.]+', text)]
    v = n[0] + n[1] / 60 + n[2] / 3600
    return v * 15 if hours else (-v if text.strip().startswith('-') else v)


def colour(bv):
    """The project's own bvToColor (astro_math.js)."""
    if bv < 0:
        c = (155 + bv * 100, 175 + bv * 100, 255)
    elif bv < 0.5:
        c = (155 + bv * 200, 175 + bv * 160, 255)
    elif bv < 1.0:
        c = (255, 255 - (bv - 0.5) * 100, 240 - (bv - 0.5) * 150)
    elif bv < 1.5:
        c = (255, 205 - (bv - 1) * 100, 165 - (bv - 1) * 150)
    else:
        c = (255, 155 - (bv - 1.5) * 150, 90 - (bv - 1.5) * 80)
    return '#%02x%02x%02x' % tuple(max(0, min(255, round(v))) for v in c)


def inside(p, margin=30):
    return p is not None and -margin < p[0] < W + margin and -margin < p[1] < H + margin


out = [f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}">']
faint, gold = [], []
for feature in json.load(open(f'{SRC}/constellations.lines.json'))['features']:
    for line in feature['geometry']['coordinates']:
        points = [place(ra, dec) for ra, dec in line]
        for a, b in zip(points, points[1:]):
            if inside(a, 200) and inside(b, 200) and (inside(a) or inside(b)):
                (gold if feature['id'] == CHOSEN else faint).append(f'M{a[0]:.1f} {a[1]:.1f}L{b[0]:.1f} {b[1]:.1f}')
out.append(f'<path d="{"".join(faint)}" fill="none" stroke="#fff" stroke-opacity=".26" stroke-width="1.2"/>')
out.append(f'<path d="{"".join(gold)}" fill="none" stroke="#FFD700" stroke-opacity=".95" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>')
stars = 0
for star in json.load(open(f'{SRC}/bsc5.json')):
    try:
        mag = float(star['Vmag'])
        p = place(degrees(star['RA'], hours=True), degrees(star['Dec']))
    except (KeyError, ValueError, IndexError):
        continue
    if mag > FAINTEST or not inside(p, 4):
        continue
    try:
        bv = float(star.get('B-V', '0.6'))
    except ValueError:
        bv = 0.6
    r = max(0.6, 4.6 - 0.68 * mag)                                         # the brighter, the larger
    dim = '' if mag < 4.2 else ' opacity=".75"'
    out.append(f'<circle cx="{p[0]:.1f}" cy="{p[1]:.1f}" r="{r:.2f}" fill="{colour(bv)}"{dim}/>')
    stars += 1
out.append('</svg>')
open(OUT, 'w').write('\n'.join(out) + '\n')
print(f'{OUT}: {stars} stars, {len(gold)} gold and {len(faint)} faint line pieces')
