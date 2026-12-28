"""Prepares the site's pictures from the source drawings (the drawings are large and are not kept in this repo).

    python3 tools/art.py <folder with the drawings> public/img

car.webp      the inside of the car with the hedgehog at the window, the window keyed out (magenta -> transparent)
y0..y3, yt    the fish reading on the seat by the door, five drawings of one pose (rest, a page turning, a foot tapping)
pigeon, mouse, fig_dog, fig_cat   animals and platform people, cut out
roller.webp   the ad box, kiosk.webp the screen totem: cut out, their green window keyed out too (its place is printed, for the styles)
bench.webp, bin.webp, laptop1..3.webp   single things cut out of sheets
windsurf.webp the graffiti: its near-black wall pushed to black, so "screen" blending leaves only the paint
wall.webp     the station's far wall, as a strip that repeats (the drawing followed by its mirror image, so the seam never shows)
floor.webp    the platform floor, the same way
tunnel.webp   the tunnel wall, the same way
train_a1.webp … train_b4.webp   the other train's car (passengers a or b, line 1 to 4), the paper keyed out: we look through its windows
game_*.webp   the game's own sprites for station 1's billboards; concept_01..10.webp  ten of the game's concept drawings for a screen
ad_*.webp     the pictures on the advertisements (three earlier jobs and the legal side), cut out of their flat backdrop
"""
import os
import sys
from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageStat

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


def red_kept(out, source):
    """Red that is not the backdrop is put back. The key measures how far a colour is from the pink paper; the other
    train's red stripe is near it in two channels of three, so the key took grains of the stripe for paper edge and
    painted them ink-dark and half see-through (black specks along the stripe, seen on 21 Dec). The backdrop has much
    more blue in it than the stripe, which is how the two are told apart here."""
    src = source.convert('RGB')
    r, g, b = src.split()
    red = ImageChops.multiply(ImageChops.multiply(r.point(lambda v: 255 if v > 150 else 0), g.point(lambda v: 255 if v < 120 else 0)),
                              b.point(lambda v: 255 if v < 105 else 0))
    return Image.composite(src.convert('RGBA'), out, red)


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


# the car. v2/car2_plate.png is the empty car in the ink-and-flat-colour look (Tan, 21 Dec: the car and the two
# passengers are redrawn; one pole, not two; the bench is one piece). v2/car2_plate_hedgehog.png is the same drawing with
# the small hedgehog kneeling on the third seat, arms on the window ledge. The edit that drew it also redrew a strip of
# the ledge beside it, a few pixels off. So only the hedgehog is taken from that drawing: where the two drawings differ,
# and only in the columns its body is in. The earlier car (car_plate.png) and its people are kept with the drawings, not used.
plate = Image.open(f'{SRC}/v2/car2_plate.png').convert('RGB')
hog = Image.open(f'{SRC}/v2/car2_plate_hedgehog.png').convert('RGB')
differs = ImageChops.difference(plate, hog).convert('L').point(lambda v: 255 if v > 10 else 0)
body = Image.new('L', plate.size, 0)
body.paste(255, (668, 880, 936, 1280))                                # the hedgehog, generously
body.paste(0, (668, 972, 681, 1016)); body.paste(0, (905, 972, 936, 1016))   # ...but beside its sleeves the ledge stays the plate's own
differs = ImageChops.darker(differs, body).filter(ImageFilter.MaxFilter(3))
plate.paste(hog, (0, 0), differs)
car = key_magenta(plate, at=(0.2, 0.4), shadows=False)
# Around the window the drawing keeps a thin rim of the backdrop's pink (on the frame, between the quills): ink it.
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

# The other train: one car drawing, with two sets of passengers (a: a fox, a rabbit, a badger; b: an owl, a raccoon,
# a goat. train1.png, the first drawing, had people in it and is kept as a source only). What is left of the paper
# around the car is cleared. Tan, 19:49: the train that passes may differ from station to station, so each line's
# train carries its stripe in the line's own colour (the colour of the band on that station's wall).
LINES = {'1': None, '2': (31, 163, 154), '3': (123, 92, 214), '4': (224, 160, 33)}      # None: the red it was drawn in
STRIPE = (0.765, 0.875)                                                                 # the stripe's rows, as parts of the car's height


def striped(car, colour):
    """The red stripe in another colour: every red grain of it keeps how light or dark it was."""
    r, g, b, a = car.split()
    red = ImageChops.subtract(r, ImageChops.lighter(g, b)).point(lambda v: 255 if v > 55 else 0)      # also the stripe's shaded end on the cab
    rows = Image.new('L', car.size, 0)
    rows.paste(255, (0, round(STRIPE[0] * car.height), car.width, round(STRIPE[1] * car.height)))
    red = ImageChops.multiply(red, rows)
    light = r.point(lambda v: min(255, round(v * 255 / 207)))                           # 207: the stripe's own red, on average
    new = Image.merge('RGB', [ImageChops.multiply(light, Image.new('L', car.size, c)) for c in colour])
    out = Image.composite(new, car.convert('RGB'), red).convert('RGBA')
    out.putalpha(a)
    return out


def unpinked(car):
    """What the key left of the pink paper inside the car (thin lines along the window frames, the loops of the hand
    straps) loses its colour: it becomes the grey of its own lightness, which is what a frame or a strap is."""
    r, g, b, a = car.split()
    pink = ImageChops.subtract(ImageChops.darker(r, b), g).point(lambda v: 255 if v > 38 else 0)
    grey = Image.merge('RGB', [car.convert('L').point(lambda v: round(v * 0.82))] * 3)
    out = Image.composite(grey, car.convert('RGB'), pink).convert('RGBA')
    out.putalpha(a)
    return out


for who in 'ab':
    drawing = Image.open(f'{SRC}/train_{who}.png')
    train = unpinked(red_kept(key_magenta(drawing, shadows=False), drawing))
    box = body_box(train.getchannel('A'))
    print(f'train {who} box', box, 'aspect', round((box[2] - box[0]) / (box[3] - box[1]), 3))
    for line, colour in LINES.items():
        save(striped(train.crop(box), colour) if colour else train.crop(box), f'train_{who}{line}', 2000, 88)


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
save(wind, 'windsurf', 1400, 82)


# ---- the passengers and the animals -----------------------------------------------------------------------------------
def cut(source, lo=60, gain=6, hair=5, depth=12):
    """A drawing on the flat pink backdrop -> the drawing alone, ending at its own ink line.
    The drawings came with a sticker's edge around the figure: a dark hairline, then a white ring, then the real outline.
    On the car that ring reads as pasted on. The hairline is shaved off (`hair` px), then the outside is let in through
    whatever is white, a pixel at a time, at most `depth` px deep: it stops at the ink."""
    im = key_magenta(Image.open(f'{SRC}/{source}').convert('RGB'), shadows=False, lo=lo, gain=gain)
    r, g, b, a = im.split()
    a = a.filter(ImageFilter.MinFilter(hair * 2 + 1))
    white = ImageChops.darker(ImageChops.darker(r, g), b).point(lambda v: 255 if v > 188 else 0)
    outside = a.point(lambda v: 255 if v < 128 else 0)
    for _ in range(depth):
        outside = ImageChops.lighter(outside, ImageChops.darker(outside.filter(ImageFilter.MaxFilter(3)), white))
    inside = ImageChops.invert(outside).filter(ImageFilter.GaussianBlur(1))
    im.putalpha(ImageChops.darker(a, inside))
    return im


def near(mask, px):
    """A mask grown by px."""
    return mask.filter(ImageFilter.MaxFilter(px * 2 + 1))


def lies_on(base, other, boxes, reach=12):
    """How far `other` must be moved to lie on `base`, judged by the parts in `boxes` (things that should not have changed)."""
    def score(dx, dy, scale):
        total = 0
        for box in boxes:
            size = ((box[2] - box[0]) // scale, (box[3] - box[1]) // scale)
            a = base.crop(box).convert('L').resize(size, Image.BOX)
            b = other.crop((box[0] - dx, box[1] - dy, box[2] - dx, box[3] - dy)).convert('L').resize(size, Image.BOX)
            total += ImageStat.Stat(ImageChops.difference(a, b)).sum[0]
        return total
    _, dx, dy = min((score(x, y, 4), x, y) for x in range(-reach, reach + 1, 4) for y in range(-reach, reach + 1, 4))
    _, dx, dy = min((score(x, y, 1), x, y) for x in range(dx - 3, dx + 4) for y in range(dy - 3, dy + 4))
    return dx, dy


def toe_up(im, heel=(700, 1975), still=1760, full=1850, slope=0.14, left=262, bottom=2120):
    """The foot taps: the shoe is tipped up at the toe, the heel stays down. Every point left of the heel is lifted by
    `slope` x its distance from the heel; the lift fades out towards the ankle (rows `full` to `still`), so the leg holds."""
    box = (left, still, heel[0], bottom)
    piece = im.crop(box)
    lift = lambda x, y: slope * (heel[0] - x) * min(1, max(0, (y - still) / (full - still)))
    mesh, step = [], 16
    for gx in range(0, piece.width, step):
        for gy in range(0, piece.height, step):
            x1, y1 = min(gx + step, piece.width), min(gy + step, piece.height)
            quad = []
            for cx, cy in ((gx, gy), (gx, y1), (x1, y1), (x1, gy)):            # NW, SW, SE, NE: where each corner is taken from
                quad += [cx, cy + lift(box[0] + cx, box[1] + cy)]
            mesh.append(((gx, gy, x1, y1), quad))
    out = im.copy()
    out.paste(piece.transform(piece.size, Image.MESH, mesh, Image.BICUBIC), box[:2])
    return out


def reader():
    """The fish with a comic book on the seat by the door, sitting as people sit: thighs on the cushion, feet on the floor
    (Tan: the cross-legged drawing, v2/fish_y*.png, read as standing on its feet; it is kept, not used).
    v2/fish2_y0.png is the drawing. The three frames of a page turning were drawn again from it (v2/raw/fish2_g1..3.png):
    the whole figure came back redrawn, a little off. So each is laid exactly on the first drawing, and only what really
    changed, around the book, is taken from it. The foot tap is the first drawing with one shoe tipped up."""
    rest = cut('v2/fish2_y0.png', hair=3, depth=0)
    frames = {'y0': rest}
    book = (220, 680, 1020, 1210)                                         # where the book and the hands are
    for n in (1, 2, 3):
        other = cut(f'v2/raw/fish2_g{n}.png', hair=3, depth=0)
        dx, dy = lies_on(rest, other, [(600, 220, 1000, 620), (1050, 620, 1330, 1300)])     # by the head and the far sleeve
        moved = Image.new('RGBA', rest.size, (0, 0, 0, 0))
        moved.paste(other, (dx, dy))
        flat = lambda im: Image.alpha_composite(Image.new('RGBA', im.size, (128, 128, 128, 255)), im).convert('L')
        changed = ImageChops.difference(flat(rest), flat(moved)).point(lambda v: 255 if v > 44 else 0)
        only = Image.new('L', rest.size, 0)
        only.paste(changed.crop(book), book[:2])
        only = only.filter(ImageFilter.MedianFilter(5)).filter(ImageFilter.MaxFilter(31)).filter(ImageFilter.GaussianBlur(5))
        frames[f'y{n}'] = Image.composite(moved, rest, only)
        print(f'y{n}: moved by {dx},{dy}; changed box {only.point(lambda v: 255 if v > 128 else 0).getbbox()}')
    frames['yt'] = toe_up(rest)
    seen = None
    for im in frames.values():
        a = im.getchannel('A').point(lambda v: 255 if v > 40 else 0)
        seen = a if seen is None else ImageChops.lighter(seen, a)
    box = seen.getbbox()
    for n, im in frames.items():
        save(im.crop(box), n, 560, 92)
    w, h = box[2] - box[0], box[3] - box[1]
    eye = (818, 513, 48, 51)                                              # the eye in the drawing: middle, half width, half height
    print(f'reader frames: y0 y1 y2 y3 yt, box {box}, aspect {w / h:.4f}')
    print(f'eyelid: left {(eye[0] - eye[2] - box[0]) / w * 100:.2f}% top {(eye[1] - eye[3] - box[1]) / h * 100:.2f}% '
          f'width {eye[2] * 2 / w * 100:.2f}% height {eye[3] * 2 / h * 100:.2f}%')


def animal(name, source, width):
    im = cut(source)
    box = im.getchannel('A').point(lambda v: 255 if v > 40 else 0).getbbox()
    im = im.crop(box)
    save(im, name, width, 92)
    print(f'{name}.webp aspect {im.width / im.height:.4f}, cut from {box} of the drawing')


def dyed(im, lo, hi, to, sat, val, where):
    """The cloth whose hue lies between lo and hi (0..255) gets the hue `to`, inside the boxes of `where` (parts of the
    picture, so a face keeps its own colours). The cat's hoodie was the yellow of the bench seats and was lost against them."""
    h, s, v = im.convert('RGB').convert('HSV').split()
    rows = Image.new('L', im.size, 0)
    for x0, y0, x1, y1 in where:
        rows.paste(255, (round(x0 * im.width), round(y0 * im.height), round(x1 * im.width), round(y1 * im.height)))
    cloth = ImageChops.darker(ImageChops.darker(h.point(lambda x: 255 if lo <= x <= hi else 0), s.point(lambda x: 255 if x > 70 else 0)), rows)
    cloth = cloth.filter(ImageFilter.MedianFilter(5))
    new = Image.merge('HSV', (Image.new('L', im.size, to), s.point(lambda x: round(x * sat)), v.point(lambda x: round(x * val)))).convert('RGB')
    out = Image.composite(new, im.convert('RGB'), cloth)
    out.putalpha(im.getchannel('A'))
    return out


def opened(im, boxes, dark=70, rim=10):
    """Inside the boxes (fractions of the drawing), large black areas become see-through; a rim of ink stays at their edge.
    The seated dog came with a black block between its legs, what was left of the bench it was drawn on. On the page's own
    bench the seat and the space under it show there instead."""
    w, h = im.size
    black = im.convert('L').point(lambda v: 255 if v < dark else 0).filter(ImageFilter.MaxFilter(7)).filter(ImageFilter.MinFilter(7))
    where = Image.new('L', (w, h), 0)
    for x0, y0, x1, y1 in boxes:
        where.paste(255, (round(x0 * w), round(y0 * h), round(x1 * w), round(y1 * h)))
    hole = ImageChops.multiply(black, where).filter(ImageFilter.MinFilter(2 * rim + 1))
    im.putalpha(ImageChops.subtract(im.getchannel('A'), hole.filter(ImageFilter.GaussianBlur(1.2))))
    return im


def sitter(name, source, width, top=1.06, bottom=0.8, dye=None, see=None, act=None, act_box=None):
    """Someone who sits on a platform bench (Tan: standing they looked out of place; they could sit on a bench). The tubes
    hang overhead, so the figure is lit from above: full light on the head and shoulders, less and less down to the shoes,
    and a little of the station's warm light over all of it.
    `act`: a second drawing of the same figure doing something (Tan: who sits shows a movement). Both are cut from the
    same box, so one lies exactly on the other when the page swaps them. `act_box` (parts of that box): only inside it
    is the second drawing used; outside it the first stays, so what does not move does not flicker."""
    drawings = {'': cut(source)}
    if act:
        drawings['_act'] = cut(act)
    boxes = [im.getchannel('A').point(lambda v: 255 if v > 40 else 0).getbbox() for im in drawings.values()]
    box = (min(b[0] for b in boxes), min(b[1] for b in boxes), max(b[2] for b in boxes), max(b[3] for b in boxes))
    if act and act_box:
        w, h = box[2] - box[0], box[3] - box[1]
        part = (box[0] + round(act_box[0] * w), box[1] + round(act_box[1] * h), box[0] + round(act_box[2] * w), box[1] + round(act_box[3] * h))
        moved = drawings[''].copy()
        moved.paste(drawings['_act'].crop(part), part)
        drawings['_act'] = moved
    for suffix, im in drawings.items():
        im = im.crop(box)
        if dye:
            im = dyed(im, *dye)
        if see:
            im = opened(im, see)
        w, h = im.size
        ramp = Image.new('L', (1, h))
        ramp.putdata([round(255 * min(1, (top + (bottom - top) * (y / h) ** 1.25) / top)) for y in range(h)])
        shade = ramp.resize((w, h))
        r, g, b, a = im.split()
        lit = Image.merge('RGB', [ImageChops.multiply(c, shade).point(lambda v, k=k: min(255, round(v * top * k))) for c, k in ((r, 1.0), (g, 0.975), (b, 0.93))])
        lit.putalpha(a)
        save(lit, name + suffix, width, 92)
    print(f'{name}.webp aspect {w / h:.4f}, cut from {box} of the drawing; own boxes {boxes}')


reader()
animal('pigeon', 'v2/pigeon2.png', 420)
animal('mouse', 'v2/mouse2.png', 320)
# people waiting on the platforms (Tan: small figures in the stations). They sit on the benches. The standing drawings
# (figure_1 to figure_4) are kept in the art folder, not used.
# The four who wait on the benches, one at each station (Tan, 19:49: not the same characters at every station), each
# doing something: the dog looks along the platform and checks his watch, the cat nods to its music, the frog sips
# coffee, the bear has fallen asleep. (sit_dog.png and sit_cat.png, the first drawings without an act, stay as sources.)
sitter('sit_dog', 'v2/sit_dog2.png', 560, act='v2/sit_dog2_act.png', act_box=(0, 0, 1, 0.42), see=[(0.30, 0.545, 0.53, 0.81)])
sitter('sit_frog', 'v2/sit_frog.png', 560, act='v2/sit_frog_act.png')
sitter('sit_bear', 'v2/sit_bear.png', 620)
sitter('sit_cat', 'v2/sit_cat2.png', 520, act='v2/sit_cat2_act.png', act_box=(0, 0, 1, 0.36),
       dye=(18, 42, 148, 0.5, 0.8, [(0, 0.2, 1, 1), (0.55, 0.14, 1, 0.2)]))     # the hoodie: steel blue, not the seats' yellow; the eyes stay yellow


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
ad('ad_legal', 'ad_legal4', cast=True)        # a fanned stack of notices, the top one marked in red pen, reading glasses on it: the privacy notices read for the game (station 1's board, not a job). ad_legal1 to 3 are the other tries, kept
# The rat on the "coming soon" poster is the game's own sprite, as it is in the game.
rat = Image.open(f'{SRC}/../../../assets/sprites/rat_reach.png').convert('RGBA')
save(rat, 'rat_reach', 640, 92)

# ---- station 1's billboards: the game's own pictures, as they are in the game ------------------------------------------
# The menu's wall (one strip of it, behind the game's billboard and the cap mug), the rat, the score button, the stall
# and the cross screwdriver. (banner.webp, the game's title banner, is the game's menu/banner.png as it is.)
GAME = f'{SRC}/../../../assets/sprites'
save(Image.open(f'{GAME}/menu/wall_wide.png').convert('RGB').crop((0, 520, 960, 940)), 'game_wall', 960, 60)
for name, source, width in (('game_rat', 'rat_idle.png', 360), ('game_score', 'menu/score_icon.png', 270),
                            ('game_stall', 'menu/stall.png', 210), ('game_driver', 'tools/cross.png', 640)):
    save(Image.open(f'{GAME}/{source}').convert('RGBA'), name, width, 90)

# ---- the concept pictures on a screen at station 1 ---------------------------------------------------------------------
# Ten of the game's concept drawings (art/concepts in the game's repository; content/concepts.ts says which were used).
# Each is fitted whole and centred on the screen's dark ground, nothing added. A cut-out (transparent ground) is trimmed
# to its drawing and keeps a margin. The quality goes down until a poster is under 50 KB.
def poster(n, source, cutout=False, size=(480, 800), ground=(0x0C, 0x11, 0x22), margin=20):
    im = Image.open(f'{SRC}/../{source}').convert('RGBA')
    room = size
    if cutout:
        im = im.crop(im.getchannel('A').point(lambda v: 255 if v > 24 else 0).getbbox())
        room = (size[0] - 2 * margin, size[1] - 2 * margin)
    scale = min(room[0] / im.width, room[1] / im.height)
    w, h = max(1, round(im.width * scale)), max(1, round(im.height * scale))
    im = im.convert('RGBa').resize((w, h), Image.LANCZOS).convert('RGBA')
    page = Image.new('RGBA', size, ground + (255,))
    page.alpha_composite(im, ((size[0] - w) // 2, (size[1] - h) // 2))
    page = page.convert('RGB')
    quality = 80
    while True:
        page.save(f'{OUT}/concept_{n:02d}.webp', quality=quality, method=6)
        if os.path.getsize(f'{OUT}/concept_{n:02d}.webp') <= 50 * 1024 or quality <= 28:
            break
        quality -= 2
    print(f'concept_{n:02d}.webp', source, f'q{quality}')


for n, (source, cutout) in enumerate((
        ('patients-v1/robot-belly.png', False), ('tools-v2/sheet_a_hf.png', True), ('styles-v1/clay-puppets.png', False),
        ('styles-v2/lineless.png', False), ('patients-v2/robot-print.png', False), ('office-v2/tall_2.png', False),
        ('characters-v1/rat-coat.png', False), ('shop/shop_c.png', False), ('table-v1/c.png', True),
        ('styles-v4/bin-poses.png', False)), 1):
    poster(n, source, cutout)


# ---- the picture on Kimera's billboard at station 3 --------------------------------------------------------------------
# Kimera's documentation is laid out as a children's picture book: flat inks on cream paper, each device an animal.
# Its billboard is a spread of that book, and this is the picture on its light page: cut down to the printed part,
# its edges faded out, so that the page's own paper (given the picture's paper colour) surrounds it without a seam.
# (The seven ink drawings made on 21 Dec for the earlier frames stay in works/, unused: Tan did not like them.)
book = Image.open(f'{SRC}/works/kimera_book.png').convert('RGB')
paper = book.getpixel((40, 40))
printed = ImageChops.difference(book, Image.new('RGB', book.size, paper)).convert('L').point(lambda v: 255 if v > 30 else 0)
box = printed.filter(ImageFilter.MedianFilter(7)).getbbox()
pad = round(book.width * 0.035)
book = book.crop((max(0, box[0] - pad), max(0, box[1] - pad), min(book.width, box[2] + pad), min(book.height, box[3] + pad)))
edge = Image.new('L', book.size, 0)
edge.paste(255, (pad, pad, book.width - pad, book.height - pad))
book.putalpha(edge.filter(ImageFilter.GaussianBlur(pad / 2.2)))
save(book, 'work_kimera_book', 720, 84)
print('kimera book: paper colour #%02x%02x%02x' % paper)


# ---- the street at the start ------------------------------------------------------------------------------------------
# The pavement was drawn at a slight angle: its rows get lower towards the top. The page looks straight down at it (the
# manhole is a circle, the papers lie flat), so the drawing is straightened: its upper corners are pulled outwards until
# the rows are equally high (measured on the drawing: a fifth of the width on each side does it).
def solved(rows, right):
    """Solves the linear equations rows * x = right (Gauss-Jordan; eight unknowns here)."""
    n = len(right)
    m = [row[:] + [r] for row, r in zip(rows, right)]
    for i in range(n):
        p = max(range(i, n), key=lambda r: abs(m[r][i]))
        m[i], m[p] = m[p], m[i]
        m[i] = [v / m[i][i] for v in m[i]]
        for r in range(n):
            if r != i and m[r][i]:
                m[r] = [a - m[r][i] * b for a, b in zip(m[r], m[i])]
    return [m[i][n] for i in range(n)]


def straightened(im, inset=0.20):
    w, h = im.size
    to = [(0, 0), (w, 0), (w, h), (0, h)]                                   # where the corners go
    of = [(inset * w, 0), (w - inset * w, 0), (w, h), (0, h)]               # what part of the drawing they are taken from
    rows, right = [], []
    for (x, y), (u, v) in zip(to, of):
        rows += [[x, y, 1, 0, 0, 0, -u * x, -u * y], [0, 0, 0, x, y, 1, -v * x, -v * y]]
        right += [u, v]
    return im.transform((w, h), Image.PERSPECTIVE, solved(rows, right), Image.BICUBIC)


save(straightened(Image.open(f'{SRC}/street/pavement.png').convert('RGB')), 'street', 1920, 80)
