"""Finishes the Galaxy drawings: no haze around them, a closed-eyes picture for the blink and one small sheet for the picker.

    python3 -I scripts/galaxy-mascots/finish.py [--clean] [--out folder]

`--clean` rewrites the pose sheets without the haze. The other two pictures are always written.
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage

ART = Path(__file__).resolve().parents[2] / 'src/assets/galaxy-zodiac'
SIGNS = 'aries taurus gemini cancer leo virgo libra scorpio sagittarius capricorn aquarius pisces'.split()
CELL, THUMB = 512, 240
# The part of the calm drawing that the blink covers. src/components/GalaxyMascots.css places it there again.
FACE = (176, 112, 432, 256)
# Left, top, right and bottom of both eyes with their lashes. The first is the nearer one, its lashes point outwards.
EYES = {
    'aries': ((234, 150, 317, 212), (368, 137, 407, 192)), 'taurus': ((231, 147, 311, 215), (364, 136, 407, 189)),
    'gemini': ((200, 146, 273, 205), (323, 128, 371, 188)), 'cancer': ((201, 187, 274, 243), (323, 169, 367, 225)),
    'leo': ((219, 185, 292, 241), (332, 166, 379, 219)), 'virgo': ((247, 152, 317, 210), (355, 135, 400, 194)),
    'libra': ((213, 169, 309, 240), (363, 153, 413, 221)), 'scorpio': ((251, 180, 319, 233), (180, 203, 227, 250)),
    'sagittarius': ((230, 177, 303, 230), (340, 162, 384, 215)), 'capricorn': ((241, 156, 333, 223), (385, 156, 430, 214)),
    'aquarius': ((207, 139, 274, 194), (311, 119, 358, 172)), 'pisces': ((218, 135, 277, 189), (304, 119, 351, 173)),
}


def calm(sign):
    return Image.open(ART / f'galaxy-{sign}.webp').convert('RGBA').crop((0, 0, CELL, CELL))


def without_haze(image):
    """Keeps every drawing with its soft edge, and nothing of the faint cloud that surrounds some of them."""
    pixels = np.asarray(image.convert('RGBA')).copy()
    alpha = pixels[..., 3]
    marks, count = ndimage.label(alpha > 128)
    size = np.bincount(marks.ravel(), minlength=count + 1)
    drawn = (size > 40)[marks] & (marks > 0)
    pixels[~ndimage.binary_dilation(drawn, iterations=4), 3] = 0
    return Image.fromarray(pixels)


def close(pixels, box, outward):
    """Paints the skin around an eye over it, then the line of the closed lid. `outward` is where its lashes point."""
    left, top, right, bottom = box
    wide, high = right - left, bottom - top
    y, x = np.mgrid[:CELL, :CELL]
    round_ = np.abs((x - (left + right) / 2) / (wide / 2 + 1)) ** 2.3 + np.abs((y - (top + bottom) / 2) / (high / 2 + 1)) ** 2.3
    ring = (round_ > 1.05) & (round_ < 1.5) & (y > top + .35 * high) & (pixels[..., 3] > 250)
    colour = pixels[..., :3].astype(float)
    skin = np.median(colour[ring], axis=0)
    source = (round_ > 1.03) & (round_ < 2.4) & (np.abs(colour - skin).max(-1) < 34)
    weight = ndimage.gaussian_filter(source.astype(float), 9) + 1e-6
    smooth = np.stack([ndimage.gaussian_filter(np.where(source, colour[..., i], 0), 9) / weight for i in range(3)], -1)
    trust = np.clip(weight * 30, 0, 1)[..., None]
    smooth = smooth * trust + skin * (1 - trust)
    cover = np.clip((1.06 - round_) / .10, 0, 1)[..., None]
    colour = colour * (1 - cover) + smooth * cover

    sharp = 4
    lid = Image.new('L', (CELL * sharp, CELL * sharp))
    pen = ImageDraw.Draw(lid)
    near = lambda u: left + wide * (u if outward < 0 else 1 - u)
    bow = lambda u: top + high * (.60 + .26 * np.sin(np.pi * min(1, .06 + .9 * u)) + .04 * u)
    for u in np.linspace(0.04, .96, 160):
        half = high * (.018 + .040 * np.sin(np.pi * min(1, .10 + .82 * (1 - u))))
        pen.ellipse([sharp * v for v in (near(u) - half, bow(u) - half, near(u) + half, bow(u) + half)], fill=255)
    for start, reach, drop in ((.05, .10, .10), (.17, .08, .17)):
        a, b = (near(start), bow(start)), (near(start - reach), bow(start) + drop * high)
        for v in np.linspace(0, 1, 40):
            half = high * .032 * (1 - .75 * v)
            px, py = a[0] + (b[0] - a[0]) * v, a[1] + (b[1] - a[1]) * v
            pen.ellipse([sharp * w for w in (px - half, py - half, px + half, py + half)], fill=255)
    ink = np.asarray(lid.resize((CELL, CELL), Image.LANCZOS)).astype(float)[..., None] / 255
    colour = colour * (1 - ink) + np.array([44, 24, 34]) * ink
    pixels[..., :3] = np.clip(colour, 0, 255).astype(np.uint8)


def blinks():
    """Three by four faces. Only the changed pixels are there, so the drawing below shows everywhere else."""
    wide, high = FACE[2] - FACE[0], FACE[3] - FACE[1]
    sheet = Image.new('RGBA', (wide * 3, high * 4))
    for i, sign in enumerate(SIGNS):
        before = np.asarray(calm(sign))
        after = before.copy()
        near, far = EYES[sign]
        way = -1 if near[0] < far[0] else 1
        close(after, near, way)
        close(after, far, -way)
        changed = np.abs(after[..., :3].astype(int) - before[..., :3]).max(-1) > 3
        after[..., 3] = np.minimum(before[..., 3], 255 * np.clip(ndimage.gaussian_filter(
            ndimage.binary_dilation(changed, iterations=2).astype(float), .8), 0, 1)).astype(np.uint8)
        sheet.paste(Image.fromarray(after).crop(FACE), (i % 3 * wide, i // 3 * high))
    return sheet


def thumbs():
    sheet = Image.new('RGBA', (THUMB * 4, THUMB * 3))
    for i, sign in enumerate(SIGNS):
        sheet.paste(calm(sign).resize((THUMB, THUMB), Image.LANCZOS), (i % 4 * THUMB, i // 4 * THUMB))
    return sheet


def main(words):
    out = Path(words[words.index('--out') + 1]) if '--out' in words else ART
    if '--clean' in words:
        for file in [ART / f'galaxy-{name}.webp' for name in [*SIGNS, 'angry-a', 'angry-b', 'angry-c']]:
            before = file.stat().st_size
            without_haze(Image.open(file)).save(out / file.name, quality=92, alpha_quality=100, method=6)
            print(file.name, before, '->', (out / file.name).stat().st_size)
    for name, sheet in (('galaxy-blink', blinks()), ('galaxy-small', thumbs())):
        sheet.save(out / f'{name}.webp', quality=88, alpha_quality=100, method=6)
        print(name, sheet.size, (out / f'{name}.webp').stat().st_size)


main(sys.argv[1:])
