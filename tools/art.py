"""Prepares the site's pictures from the source drawings (the drawings are large and are not kept in this repo).

    python3 tools/art.py <folder with the drawings> public/img

car.webp      the inside of the car, the window keyed out (magenta -> transparent)
roller.webp   the ad box, kiosk.webp the screen totem: cut out, their green window keyed out too (its place is printed, for the styles)
bench.webp, bin.webp, laptop1..3.webp   single things cut out of sheets
windsurf.webp the graffiti: its near-black wall pushed to black, so "screen" blending leaves only the paint
wall.webp     the station's far wall, as a strip that repeats (the drawing followed by its mirror image, so the seam never shows)
floor.webp    the platform floor, the same way
tunnel.webp   the tunnel wall, the same way
train.webp    the other train's car, everything magenta keyed out: we look through its windows
"""
import sys
from PIL import Image, ImageChops, ImageDraw, ImageFilter

SRC, OUT = sys.argv[1], sys.argv[2]
INK = (22, 27, 46)


def key_magenta(im, at=(0.02, 0.02), shadows=True, lo=70, gain=4):
    """The flat backdrop colour -> transparent. The colour is read from the drawing itself (a patch at `at`, as parts of
    the width and height), because every drawing's pink is a little different and has paper grain in it.
    A pixel is cleared by how near it is to that colour. Specks cleared inside a solid area are closed again.
    The soft edge takes the ink colour, so no pink fringe is left. With `shadows`, what is left of the backdrop in a
    darker pink (a shadow the drawing cast on it) becomes a plain soft shadow.
    `lo`, `gain`: how far from the backdrop a pixel must be to count as drawing, and how fast it becomes solid. A drawing
    with skin or red in it needs a low `lo` and a high `gain`: those colours are near the pink in two channels of three."""
    im = im.convert('RGB')
    x, y = round(at[0] * im.width), round(at[1] * im.height)
    patch = im.crop((x, y, x + 60, y + 60)).resize((1, 1), Image.BOX).getpixel((0, 0))
    dr, dg, db = ImageChops.difference(im, Image.new('RGB', im.size, patch)).split()
    far = ImageChops.add(ImageChops.add(dr, dg), db)             # how far from the backdrop colour (sum of the three differences)
    alpha = far.point(lambda v: min(255, max(0, (v - lo) * gain)))
    alpha = alpha.filter(ImageFilter.MaxFilter(5)).filter(ImageFilter.MinFilter(5))
    edge = alpha.point(lambda v: 255 if v < 255 else 0)
    if shadows:
        r, g, b = im.split()
        pink = ImageChops.subtract(ImageChops.darker(r, b), g).point(lambda v: 255 if v > 24 else 0)
        edge = ImageChops.lighter(edge, pink)
        alpha = ImageChops.composite(alpha.point(lambda v: min(v, 84)), alpha, pink)
    rgb = Image.composite(Image.new('RGB', im.size, INK), im, edge)
    out = rgb.convert('RGBA')
    out.putalpha(alpha)
    return out


def mirrored(im):
    """The picture followed by its mirror image: a strip that repeats without a seam."""
    out = Image.new(im.mode, (im.width * 2, im.height))
    out.paste(im, (0, 0))
    out.paste(im.transpose(Image.FLIP_LEFT_RIGHT), (im.width, 0))
    return out


def platform_edge(im):
    """The row where the platform floor begins: the first bright row under the dark track pit."""
    rows = im.convert('L').resize((1, im.height), Image.BOX).load()
    dark = next(y for y in range(im.height // 2, im.height) if rows[0, y] < 70)
    return next(y for y in range(dark, im.height) if rows[0, y] > 120)


def body_box(alpha):
    """The box of the drawn thing, ignoring stray specks of paper grain that the key left."""
    small = alpha.resize((alpha.width // 8, alpha.height // 8), Image.BOX).point(lambda v: 255 if v > 128 else 0)
    x0, y0, x1, y1 = small.getbbox()
    return (x0 * 8, y0 * 8, x1 * 8, y1 * 8)


def save(im, name, width, quality=88):
    im = im.resize((width, round(im.height * width / im.width)), Image.LANCZOS)
    im.save(f'{OUT}/{name}.webp', quality=quality, method=6)
    print(f'{name}.webp', im.size)


# the car, with the kid at the window
# car_plate.png: the empty car (the people in it are separate cut-outs). kid1.png is an earlier drawing with a kid
# at the window; kept, not used (Tan, 21 Dec: the reader on his seat stays, a small child joins at the window's left).
plate = Image.open(f'{SRC}/car_plate.png').convert('RGB')
# The third seat has a cup and a newspaper drawn on it. The child kneels at the left end of the window, wherever that is
# on a screen, so that seat must be free: the empty fifth seat is copied over it (same seat, same light).
seat = plate.crop((1267, 1046, 1610, 1310)).resize((348, 264), Image.LANCZOS)
soft = Image.new('L', seat.size, 0)
soft.paste(255, (5, 0, seat.width - 5, seat.height))
plate.paste(seat, (587, 1046), soft.filter(ImageFilter.GaussianBlur(3)))
car = key_magenta(plate, at=(0.2, 0.4), shadows=False)
# Around the window the drawing keeps a thin rim of the backdrop's pink (on the frame, on the kid's hair): ink it.
# Only in the window's part of the picture: the posters on the car wall have pinks of their own.
r, g, b, a = car.split()
rim = ImageChops.subtract(ImageChops.darker(r, b), g).point(lambda v: 255 if v > 26 else 0)
part = Image.new('L', car.size, 0)
part.paste(255, (0, round(car.height * .19), round(car.width * .66), round(car.height * .69)))
rim = ImageChops.darker(rim, part)
inked = Image.composite(Image.new('RGB', car.size, INK), car.convert('RGB'), rim).convert('RGBA')
inked.putalpha(a)
save(inked, 'car', 2720, 90)      # the backdrop here is the window glass

# the station: the far wall above, the platform below. They are two layers because the other train stands between them.
station = Image.open(f'{SRC}/station1.png').convert('RGB')
edge = platform_edge(station)
print('platform edge at row', edge, 'of', station.height, '=', round(edge / station.height * 100, 2), '%')
save(mirrored(station.crop((0, 0, station.width, edge))), 'wall', 4160)
save(mirrored(station.crop((0, edge, station.width, station.height))), 'floor', 4160)

save(mirrored(Image.open(f'{SRC}/tunnel1.png').convert('RGB')), 'tunnel', 3120, 84)

# the other train: one car. What is left of the paper around it is cleared, so only the car and what is inside it stay.
train = key_magenta(Image.open(f'{SRC}/train1.png'), shadows=False)
box = body_box(train.getchannel('A'))
print('train box', box, 'aspect', round((box[2] - box[0]) / (box[3] - box[1]), 3))
save(train.crop(box), 'train', 2000, 88)


def key_green(im):
    """Pure green -> transparent, on a picture that already has transparency."""
    r, g, b, a = im.split()
    d = ImageChops.subtract(g, ImageChops.lighter(r, b))          # how green a pixel is
    hole = d.point(lambda v: 255 - min(255, max(0, (v - 50) * 6)))
    edge = hole.point(lambda v: 255 if v < 255 else 0)
    rgb = Image.composite(Image.new('RGB', im.size, INK), im.convert('RGB'), edge)
    out = rgb.convert('RGBA')
    out.putalpha(ImageChops.darker(a, hole))
    return out, hole


def widen(im, hole_aspect):
    """Make a device wider without thickening its lines: only the middle band, where nothing but level lines and the
    window lie, is stretched, until the window has the wanted width-to-height."""
    _, hole = key_green(im)
    x0, y0, x1, y1 = hole.point(lambda v: 255 if v < 128 else 0).getbbox()
    add = round(hole_aspect * (y1 - y0)) - (x1 - x0)
    if add <= 0: return im
    a, b = x0 + (x1 - x0) // 4, x1 - (x1 - x0) // 4
    out = Image.new('RGBA', (im.width + add, im.height))
    out.paste(im.crop((0, 0, a, im.height)), (0, 0))
    out.paste(im.crop((a, 0, b, im.height)).resize((b - a + add, im.height), Image.LANCZOS), (a, 0))
    out.paste(im.crop((b, 0, im.width, im.height)), (b + add, 0))
    return out


def device(name, source, width, hole_aspect=None):
    """A device with a green window: cut it out, key the window, and say where the window is (per cent of the picture)."""
    im = key_magenta(Image.open(f'{SRC}/{source}.png'))
    im = im.crop(body_box(im.getchannel('A')))
    if hole_aspect: im = widen(im, hole_aspect)
    im, hole = key_green(im)
    x0, y0, x1, y1 = hole.point(lambda v: 255 if v < 128 else 0).getbbox()
    w, h = im.size
    print(f'{name} window: left {x0 / w * 100:.2f}% top {y0 / h * 100:.2f}% right {(w - x1) / w * 100:.2f}% bottom {(h - y1) / h * 100:.2f}%  picture {w}x{h} aspect {w / h:.4f}  window aspect {(x1 - x0) / (y1 - y0):.4f}')
    save(im, name, width, 90)


def pieces(name, names, height):
    """A sheet of things in a row: split where the columns are empty, save each at the given height."""
    im = key_magenta(Image.open(f'{SRC}/{name}1.png'))
    cols = im.getchannel('A').point(lambda v: 255 if v > 128 else 0).resize((im.width, 1), Image.BOX).load()
    runs, start = [], None
    for x in range(im.width):
        full = cols[x, 0] > 2
        if full and start is None: start = x
        if not full and start is not None:
            if x - start > 40: runs.append((start, x))
            start = None
    if start is not None: runs.append((start, im.width))
    for n, (a, b) in zip(names, runs):
        part = im.crop((a, 0, b, im.height))
        part = part.crop(body_box(part.getchannel('A')))
        w = round(part.width * height / part.height)
        part.resize((w, height), Image.LANCZOS).save(f'{OUT}/{n}.webp', quality=90, method=6)
        print(f'{n}.webp', (w, height), 'aspect', round(w / height, 3))


device('roller', 'roller1', 700)
device('kiosk', 'kiosk2', 760, hole_aspect=0.6)       # kiosk1 is an earlier drawing with a side face; kept, not used
pieces('props', ['bench', 'bin'], 420)
pieces('laptops', ['laptop1', 'laptop2', 'laptop3'], 360)
# The graffiti was drawn on a black wall. Its black becomes transparency (how light a pixel is = how much paint is there)
# and the colour is lifted back to full strength, so the paint lies on our own tunnel wall.
wind = Image.open(f'{SRC}/windsurf1.png').convert('RGB').point(lambda v: max(0, round((v - 26) * 255 / 229)))
r, g, b = wind.split()
paint = ImageChops.lighter(ImageChops.lighter(r, g), b).point(lambda v: min(255, round(v * 1.5)))
full = Image.merge('RGB', [ImageChops.add(c, ImageChops.subtract(Image.new('L', wind.size, 255), paint), scale=1) for c in (r, g, b)])
full = Image.composite(full, wind, paint.point(lambda v: 255 if v > 8 else 0))
wind = full.convert('RGBA')
wind.putalpha(paint)
save(wind, 'windsurf', 1800, 88)


# ---- the people in the car -------------------------------------------------------------------------------------------
def reader():
    """The reader on the seat by the door: five frames of one pose (reader/y0..y3, yt: rest, three of a page turning,
    a foot tapping). They were drawn with a black void in the hood. Tan: less edgy. reader_face1.png is the rest frame
    redrawn with a face in the hood; the face is laid into the void of every frame, so the five still match."""
    face = Image.open(f'{SRC}/reader_face1.png').convert('RGB')
    sx, sy = 0.341, 0.330                                         # the redrawn figure against the old frames (measured on the hood)
    face = face.resize((round(face.width * sx), round(face.height * sy)), Image.LANCZOS)
    for name in ('y0', 'y1', 'y2', 'y3', 'yt'):
        old = Image.open(f'{SRC}/reader/{name}.webp').convert('RGBA')
        r, g, b, a = old.split()
        dark = ImageChops.lighter(ImageChops.lighter(r, g), b).point(lambda v: 255 if v < 46 else 0)
        void = Image.new('L', old.size, 0)
        oval = Image.new('L', old.size, 0)
        ImageDraw.Draw(oval).ellipse((205, 78, 397, 236), fill=255)        # the hood's opening, roughly: nothing outside it is touched
        void.paste(ImageChops.darker(ImageChops.darker(dark, a), oval))
        void = void.filter(ImageFilter.MedianFilter(5)).filter(ImageFilter.MaxFilter(7)).filter(ImageFilter.GaussianBlur(2))
        void = ImageChops.darker(void, oval.filter(ImageFilter.GaussianBlur(3)))
        lay = Image.new('RGBA', old.size, (0, 0, 0, 0))
        lay.paste(face.convert('RGBA'), (1, round(1 - 286 * sy)))
        out = old.copy()
        out.paste(lay, (0, 0), void)
        out.putalpha(a)
        out.save(f'{OUT}/{name}.webp', quality=92, method=6)
    print('reader frames: y0 y1 y2 y3 yt', old.size)


def near(mask, px):
    """A mask grown by px."""
    return mask.filter(ImageFilter.MaxFilter(px * 2 + 1))


def child():
    """The small child at the window's left end, from child1.png. The drawing came with a ledge, shadows and a few
    floor lines of its own: those are taken out (the car has its own ledge), only the child stays."""
    src = Image.open(f'{SRC}/child1.png').convert('RGB')
    im = key_magenta(src, shadows=False)
    w, h = im.size
    r, g, b = src.split()
    red = ImageChops.darker(ImageChops.subtract(r, g), ImageChops.subtract(r, b)).point(lambda v: 255 if v > 38 else 0)      # the sweater, the skin
    blue = ImageChops.subtract(b, r).point(lambda v: 255 if v > 12 else 0)                                                    # the trousers
    lo, hi = ImageChops.darker(ImageChops.darker(r, g), b), ImageChops.lighter(ImageChops.lighter(r, g), b)
    pale = ImageChops.darker(lo.point(lambda v: 255 if v > 150 else 0), ImageChops.subtract(hi, lo).point(lambda v: 255 if v < 46 else 0))   # shoes (and the ledge)
    keep = Image.new('L', im.size, 255)
    band = Image.new('L', im.size, 0)
    band.paste(255, (0, round(h * .268), w, round(h * .52)))                 # the rows where the ledge and its shadow lie
    keep.paste(near(red, 5), (0, 0), band)                                  # there: only the sweater and what touches it
    low = Image.new('L', im.size, 0)
    low.paste(255, (0, round(h * .74), w, h))                               # the rows of the floor lines
    feet = near(ImageChops.lighter(blue, ImageChops.darker(pale, low)), 5)
    keep.paste(feet, (0, 0), low)
    pink = ImageChops.subtract(ImageChops.darker(r, b), g).point(lambda v: 0 if v > 24 else 255)             # what is left of the backdrop's pink
    alpha = ImageChops.darker(ImageChops.darker(im.getchannel('A'), keep), pink)
    body = alpha.filter(ImageFilter.GaussianBlur(14)).point(lambda v: 255 if v > 110 else 0)                # the one big shape: specks fall away
    im.putalpha(ImageChops.darker(alpha, near(body, 9)))
    box = body_box(im.getchannel('A'))
    im = im.crop(box)
    ledge = (round(h * .272) - box[1]) / im.height                          # where the ledge's top was, as a part of the cut-out's height
    print(f'child {im.size} aspect {im.width / im.height:.4f} ledge top at {ledge * 100:.1f}% of its height')
    save(im, 'child', 520, 92)


reader()
child()


# ---- the pictures on the advertisements (tunnel 1) and the film poster (station 4) ------------------------------------
# One picture for each earlier job, of the thing the job was about (Tan: the picture and the ad's subject must belong
# together). They stay square: the rope, the hands and the map run off an edge of the picture, and the ad lets them
# run off its own edge there.
def ad(name, source, cast=False):
    src = Image.open(f'{SRC}/{source}.png').convert('RGB')
    im = key_magenta(src, shadows=False, lo=52, gain=7)
    a = im.getchannel('A')
    solid = a.filter(ImageFilter.GaussianBlur(6)).point(lambda v: 255 if v > 96 else 0)      # specks of backdrop grain fall away
    a = ImageChops.darker(a, near(solid, 4))
    if cast:                                                                                 # the shadow it cast on the backdrop (a darker pink) becomes a plain soft shadow
        r, g, b = src.split()
        pink = ImageChops.subtract(ImageChops.darker(r, b), g).point(lambda v: 255 if v > 50 else 0)
        pink = ImageChops.darker(pink, a.point(lambda v: 255 if v > 0 else 0)).filter(ImageFilter.MaxFilter(5))
        low = Image.new('L', im.size, 0)
        low.paste(255, (0, 0, im.width, round(im.height * .95)))                             # (and a stray dot under it goes)
        a = ImageChops.darker(a, low)
        im = Image.composite(Image.new('RGBA', im.size, INK + (255,)), im, pink)
        a = Image.composite(a.point(lambda v: min(v, 78)).filter(ImageFilter.GaussianBlur(3)), a, pink)
    im.putalpha(a)
    save(im, name, 1100, 90)


ad('ad_brew', 'ad_brew1')        # balls merging, a grappling hook: the ball-merge puzzle and the grapple at Brew Games
ad('ad_map', 'ad_map1', cast=True)        # a town map with one corner still in pencil: the map app at BELSİS that was left unfinished
ad('ad_team', 'ad_team1')        # five hands, one tower, a cup on top: CustomERP's team of five and its award
# The rat on the film poster is the game's own sprite, as it is in the game.
rat = Image.open(f'{SRC}/../../../assets/sprites/rat_reach.png').convert('RGBA')
save(rat, 'rat_reach', 640, 92)
