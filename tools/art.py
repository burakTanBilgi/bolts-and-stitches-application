"""Prepares the site's pictures from the source drawings (the drawings are large and are not kept in this repo).

    python3 tools/art.py <folder with the drawings> public/img

car.webp      the inside of the car, the window keyed out (magenta -> transparent)
wall.webp     the station's far wall, as a strip that repeats (the drawing followed by its mirror image, so the seam never shows)
floor.webp    the platform floor, the same way
tunnel.webp   the tunnel wall, the same way
train.webp    the other train's car, everything magenta keyed out: we look through its windows
"""
import sys
from PIL import Image, ImageChops

SRC, OUT = sys.argv[1], sys.argv[2]
INK = (22, 27, 46)


def key_magenta(im):
    """Magenta -> transparent. The soft edge of the key takes the ink colour, so no pink fringe is left."""
    r, g, b = im.convert('RGB').split()
    d = ImageChops.subtract(ImageChops.darker(r, b), g)          # how magenta a pixel is
    alpha = d.point(lambda v: 255 - min(255, max(0, (v - 40) * 5)))
    edge = alpha.point(lambda v: 255 if v < 255 else 0)
    rgb = Image.composite(Image.new('RGB', im.size, INK), im.convert('RGB'), edge)
    out = rgb.convert('RGBA')
    out.putalpha(alpha)
    return out


def mirrored(im):
    """The picture followed by its mirror image: a strip that repeats without a seam."""
    out = Image.new(im.mode, (im.width * 2, im.height))
    out.paste(im, (0, 0))
    out.paste(im.transpose(Image.FLIP_LEFT_RIGHT), (im.width, 0))
    return out


def first_row(im, test, x):
    """The first row of column x whose pixel passes the test."""
    px = im.convert('RGB').load()
    return next(y for y in range(im.height) if test(*px[x, y]))


def save(im, name, width, quality=88):
    im = im.resize((width, round(im.height * width / im.width)), Image.LANCZOS)
    im.save(f'{OUT}/{name}.webp', quality=quality, method=6)
    print(f'{name}.webp', im.size)


# the car, with the kid at the window
save(key_magenta(Image.open(f'{SRC}/kid1.png')), 'car', 2720, 90)

# the station: the far wall above, the platform below. They are two layers because the other train stands between them.
station = Image.open(f'{SRC}/station1.png').convert('RGB')
edge = first_row(station, lambda r, g, b: r > 170 and g > 120 and b < 110, station.width // 2)   # where the yellow strip begins
print('platform edge at row', edge, 'of', station.height)
save(mirrored(station.crop((0, 0, station.width, edge))), 'wall', 3120)
save(mirrored(station.crop((0, edge, station.width, station.height))), 'floor', 3120)

save(mirrored(Image.open(f'{SRC}/tunnel1.png').convert('RGB')), 'tunnel', 3120, 84)

train = key_magenta(Image.open(f'{SRC}/train1.png'))
box = train.getchannel('A').point(lambda v: 255 if v > 40 else 0).getbbox()
print('train box', box)
save(train.crop(box), 'train', 1800, 88)
