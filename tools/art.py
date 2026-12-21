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
from PIL import Image, ImageChops, ImageFilter

SRC, OUT = sys.argv[1], sys.argv[2]
INK = (22, 27, 46)


def key_magenta(im, at=(0.02, 0.02), shadows=True):
    """The flat backdrop colour -> transparent. The colour is read from the drawing itself (a patch at `at`, as parts of
    the width and height), because every drawing's pink is a little different and has paper grain in it.
    A pixel is cleared by how near it is to that colour. Specks cleared inside a solid area are closed again.
    The soft edge takes the ink colour, so no pink fringe is left. With `shadows`, what is left of the backdrop in a
    darker pink (a shadow the drawing cast on it) becomes a plain soft shadow."""
    im = im.convert('RGB')
    x, y = round(at[0] * im.width), round(at[1] * im.height)
    patch = im.crop((x, y, x + 60, y + 60)).resize((1, 1), Image.BOX).getpixel((0, 0))
    dr, dg, db = ImageChops.difference(im, Image.new('RGB', im.size, patch)).split()
    far = ImageChops.add(ImageChops.add(dr, dg), db)             # how far from the backdrop colour (sum of the three differences)
    alpha = far.point(lambda v: min(255, max(0, (v - 70) * 4)))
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
car = key_magenta(Image.open(f'{SRC}/kid1.png'), at=(0.2, 0.4), shadows=False)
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
wind = Image.open(f'{SRC}/windsurf1.png').convert('RGB').point(lambda v: max(0, round((v - 26) * 255 / 229)))
save(wind, 'windsurf', 1800, 86)
