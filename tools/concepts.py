"""The concept pictures that slide on a screen at station 1: the game's own concept drawings, fitted to the screen.

    python3 tools/concepts.py <the game's art/concepts folder> public/img

Each drawing is fitted whole and centred on the screen's dark ground, nothing added. A cut-out (transparent ground) is
trimmed to its drawing and keeps a margin; a small one is not blown up past its own sharpness. The quality goes down
until a poster is under 40 KB. The order here is the order on the screen; src/content/concepts.ts holds the same list
with each picture's words and its tag (used, used but changed later, not used).
"""
import os
import sys
from PIL import Image

SRC, OUT = sys.argv[1], sys.argv[2]
SIZE, GROUND, MARGIN, HEAVY, GROW = (480, 800), (0x0C, 0x11, 0x22), 20, 40 * 1024, 1.5

# (drawing, is it a cut-out)
PICTURES = (
    ('patients-v1/robot-belly.png', False), ('tools-v2/sheet_a_hf.png', True), ('old_boot_splash_v024.png', False),
    ('styles-v1/clay-puppets.png', False), ('styles-v2/lineless.png', False), ('rat_original/rat_idle.png', True),
    ('patients-v2/robot-print.png', False), ('office-v2/tall_2.png', False), ('menu-v1/sketch3.png', False),
    ('characters-v1/rat-coat.png', False), ('shop/shop_c.png', False), ('lamp-v1/a.png', True),
    ('table-v1/c.png', True), ('styles-v4/bin-poses.png', False), ('components-v5/battery-models-2.png', False),
    ('patients-v1/alien-belly.png', False), ('room-v1/renewer_hf.png', True), ('styles-v1/zine.png', False),
    ('table-hole/table_hole_B_gnawed.png', True), ('characters-v1/bin-diner.png', False), ('menu-v1/mug_hf.png', False),
    ('styles-v2/pixel.png', False), ('done-v1/examples3.png', False), ('patients-v3/robot-layers.png', False),
    ('comic-words/b_1.png', False), ('styles-v1/rubber-hose.png', False), ('sheet-v1/examples.png', False),
    ('characters-v2/rat-colander.png', False), ('buttons-v1/sheet_hf.png', True), ('clinic-sketches/kungfu_C_paper.png', False),
    ('clinic-sketches/kungfu_E_paper.png', False), ('styles-v2/paper.png', False), ('logbook-r3/A_page.png', False),
    ('face-kit-v1/eyes.png', True), ('face-kit-v1/mouths.png', True), ('components-v2/parts-organs.png', False),
    ('belt-button/belt_button_E.png', True), ('menu-v1/sketch.png', False), ('caps/both.png', False),
    ('shop-tools/hf_b.png', True),
)


def poster(n, source, cutout):
    im = Image.open(os.path.join(SRC, source)).convert('RGBA')
    room, most = SIZE, None
    if cutout:
        im = im.crop(im.getchannel('A').point(lambda v: 255 if v > 24 else 0).getbbox())
        room, most = (SIZE[0] - 2 * MARGIN, SIZE[1] - 2 * MARGIN), GROW
    scale = min(room[0] / im.width, room[1] / im.height)
    if most:
        scale = min(scale, most)
    w, h = max(1, round(im.width * scale)), max(1, round(im.height * scale))
    im = im.convert('RGBa').resize((w, h), Image.LANCZOS).convert('RGBA')
    page = Image.new('RGBA', SIZE, GROUND + (255,))
    page.alpha_composite(im, ((SIZE[0] - w) // 2, (SIZE[1] - h) // 2))
    page = page.convert('RGB')
    name, quality = f'{OUT}/concept_{n:02d}.webp', 80
    while True:
        page.save(name, quality=quality, method=6)
        if os.path.getsize(name) <= HEAVY or quality <= 28:
            break
        quality -= 2
    print(f'concept_{n:02d}.webp', source, f'q{quality}', os.path.getsize(name))


for n, (source, cutout) in enumerate(PICTURES, 1):
    poster(n, source, cutout)
