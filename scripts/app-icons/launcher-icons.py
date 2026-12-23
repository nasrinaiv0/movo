"""Every MOVO app icon, at one size, with one-colour fireworks behind the wallet.

    python3 scripts/app-icons/launcher-icons.py            write the icons
    python3 scripts/app-icons/launcher-icons.py --plain    the same icons without fireworks

Needs Pillow 13.0.0. The supplied Shadow HD masters and transparent marks are read, never changed.
Pins are reviewed separately: launcher-icons.json holds the approved bytes, and --pin rewrites it.
"""
import argparse
import json
import math
import random
import struct
from hashlib import sha256
from io import BytesIO
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw

ROOT = Path(__file__).resolve().parents[2]
PINS = Path(__file__).with_name('launcher-icons.json')
RES = 'android/app/src/main/res/'
IOS = 'ios/App/App/Assets.xcassets/'
DENSITIES = dict(mdpi=48, hdpi=72, xhdpi=96, xxhdpi=144, xxxhdpi=192)
LANCZOS = Image.Resampling.LANCZOS

# The wallet fills the same share of the visible tile on every platform. 78% keeps its corners
# inside the 66dp circle that Android guarantees on every launcher shape.
SHARE = .78
# The wallet's own sides in the supplied artwork: left, top, right and bottom as a share of the tile.
# The clasp sticks out on the right. It is left out on purpose, so the wallet is centred (owner, 2026-12-23).
WALLET = (.1875, .248, .8125, .752)
# The share of a maskable web icon that Android shows: 72dp of the 82.5dp it is drawn at.
MASKABLE = 72 / 82.5

# One firework colour per tile, and how strongly it shows.
FIREWORKS = dict(color=((16, 168, 102), .50), mono=((120, 124, 128), .42), white=((236, 238, 240), .42),
                 bronze=((214, 140, 92), .55), silver=((196, 204, 212), .48), gold=((236, 190, 84), .52),
                 platinum=((206, 214, 226), .50))
# Bursts behind the wallet: centre x, centre y, radius (shares of the visible tile) and rays.
BURSTS = ((.665, .195, .180, 18), (.270, .175, .135, 14), (.315, .825, .140, 16), (.755, .850, .115, 12))


def fireworks(size, inset=0.0):
    """How strongly each pixel is lit. `inset` is the hidden border around the visible tile."""
    scale = 4 if size <= 512 else 2
    big = size * scale
    tile = big * (1 - 2 * inset)
    at = lambda x, y: (big * inset + x * tile, big * inset + y * tile)
    light = Image.new('L', (big, big))
    draw = ImageDraw.Draw(light)
    dice = random.Random(2026)
    for cx, cy, radius, rays in BURSTS:
        for ray in range(rays):
            angle = 2 * math.pi * (ray + dice.uniform(-.16, .16)) / rays
            reach = radius * ((1, .74)[ray % 2] + dice.uniform(-.05, .05))
            steps = 90
            for step in range(steps + 1):
                t = .26 + .74 * step / steps
                # Sparks fall a little as they fly.
                x, y = at(cx + math.cos(angle) * reach * t, cy + math.sin(angle) * reach * t + .10 * radius * t * t)
                thick = tile * radius * (.014 + .022 * t)
                if step == steps:
                    thick = tile * radius * .060
                draw.ellipse((x - thick, y - thick, x + thick, y + thick), fill=round(255 * min(1, .25 + .85 * t)))
    return light.resize((size, size), LANCZOS)


def tile_colour(tone):
    with Image.open(ROOT / f'scripts/app-icons/shadow/{tone}/ios-app-icon-1024.png') as master:
        return master.getpixel((2, 2))


def backdrop(tone, size, inset=0.0, lit=True):
    flat = Image.new('RGB', (size, size), tile_colour(tone))
    if not lit:
        return flat
    colour, strength = FIREWORKS[tone]
    glow = fireworks(size, inset).point(lambda v: round(v * strength))
    return Image.composite(Image.new('RGB', flat.size, colour), flat, glow)


def placed(source, size, share):
    """`source` resized so that the wallet is `share` of `size` wide and exactly centred."""
    left, top, right, bottom = WALLET
    whole = size * share / (right - left)
    x, y = whole * (left + right) / 2 - size / 2, whole * (top + bottom) / 2 - size / 2
    ratio = source.width / whole
    box = (x * ratio, y * ratio, (x + size) * ratio, (y + size) * ratio)
    pad = math.ceil(max(0, -min(box), max(box) - source.width))
    if pad:
        blank = Image.new(source.mode, (source.width + 2 * pad,) * 2, source.getpixel((0, 0)))
        blank.paste(source, (pad, pad))
        source, box = blank, tuple(v + pad for v in box)
    return source.resize((size, size), LANCZOS, box=box)


def tile(tone, size, share=SHARE, inset=0.0, lit=True):
    """The opaque icon: the supplied master, larger, with the light added only where its tile shows."""
    with Image.open(ROOT / f'scripts/app-icons/shadow/{tone}/ios-app-icon-1024.png') as master:
        art = placed(master.convert('RGB'), size, share)
    if not lit:
        return art
    with Image.open(ROOT / f'public/shadow/{tone}-mark.png') as mark:
        cover = placed(mark.convert('RGBA').getchannel('A'), size, share)
    flat = Image.new('RGB', art.size, tile_colour(tone))
    back = backdrop(tone, size, inset)
    free = Image.merge('RGB', (ImageChops.invert(cover),) * 3)
    art = ImageChops.add(art, ImageChops.multiply(ImageChops.subtract(back, flat), free))
    return ImageChops.subtract(art, ImageChops.multiply(ImageChops.subtract(flat, back), free))


def foreground(tone):
    """Android's 108dp layer at 4 pixels per dp. Launchers show the 72dp in the middle."""
    with Image.open(ROOT / f'public/shadow/{tone}-mark.png') as mark:
        layer = placed(mark.convert('RGBA'), 432, SHARE * 72 / 108)
    solid = layer.getchannel('A').load()
    for y in range(432):
        for x in range(432):
            if solid[x, y] > 200 and math.hypot(x - 215.5, y - 215.5) > 132:
                raise ValueError('The wallet leaves the safe circle')
    return layer


def circular(square):
    size = square.width * 4
    mask = Image.new('L', (size, size))
    ImageDraw.Draw(mask).ellipse((0, 0, size - 1, size - 1), fill=255)
    result = square.convert('RGBA')
    result.putalpha(mask.resize(square.size, LANCZOS))
    return result


def png(image):
    data = BytesIO()
    image.save(data, format='PNG', optimize=True)
    return data.getvalue()


def icons(lit=True):
    files = {}
    for tone in ('color', 'bronze', 'silver', 'gold', 'platinum'):
        large = tile(tone, 1024, lit=lit)
        title = '' if tone == 'color' else '-' + tone.title()
        name = 'AppIcon-512@2x.png' if tone == 'color' else f'AppIcon{title}.png'
        files[f'{IOS}AppIcon{title}.appiconset/{name}'] = png(large)
        files[f'public/shadow/{tone}.png'] = png(large.resize((192, 192), LANCZOS))
        name = 'ic_launcher' if tone == 'color' else 'movo_icon_' + tone
        for density, size in DENSITIES.items():
            small = large.resize((size, size), LANCZOS)
            files[f'{RES}mipmap-{density}/{name}.png'] = png(small)
            files[f'{RES}mipmap-{density}/{name}_round.png'] = png(circular(small))
        files[f'{RES}drawable-xxxhdpi/{name}_foreground.png'] = png(foreground(tone))
        files[f'{RES}drawable-xxxhdpi/{name}_backdrop.png'] = png(backdrop(tone, 432, 18 / 108, lit))
        if tone == 'color':
            files['store/apple-icon.png'] = files[f'{IOS}AppIcon.appiconset/AppIcon-512@2x.png']
            for target, size in {'icon-512': 512, 'icon-192': 192, 'apple-touch-icon': 180}.items():
                files[f'public/{target}.png'] = png(large.resize((size, size), LANCZOS))
            files['store/google-play-icon.png'] = png(large.resize((512, 512), LANCZOS).convert('RGBA'))
            files['public/icon-maskable-512.png'] = png(
                tile('color', 512, SHARE * MASKABLE, (1 - MASKABLE) / 2, lit))
            # Rays are noise at 32 pixels, so a browser tab gets the wallet alone.
            tab = files['public/favicon.png'] = png(tile('color', 1024, lit=False).resize((32, 32), LANCZOS))
            files['public/favicon.ico'] = struct.pack(
                '<HHHBBBBHHII', 0, 1, 1, 32, 32, 0, 0, 1, 24, len(tab), 22) + tab
    for tone in ('mono', 'white'):
        files[f'public/shadow/{tone}.png'] = png(tile(tone, 1024, lit=lit).resize((192, 192), LANCZOS))
    # The watch app is a separate package with its own copy.
    files['android/wear/src/main/res/drawable-xxxhdpi/ic_wear.png'] = files[RES + 'mipmap-xxxhdpi/ic_launcher_round.png']
    if len(files['store/google-play-icon.png']) > 1024 * 1024:
        raise ValueError('Google Play refuses an icon over 1 MB')
    return files


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('--plain', action='store_true', help='leave the fireworks out')
    parser.add_argument('--pin', action='store_true', help='record the reviewed bytes')
    parser.add_argument('--out', type=Path, default=ROOT)
    args = parser.parse_args()
    made = icons(lit=not args.plain)
    for path, data in made.items():
        (args.out / path).parent.mkdir(parents=True, exist_ok=True)
        (args.out / path).write_bytes(data)
    digests = {path: sha256(data).hexdigest() for path, data in sorted(made.items())}
    if args.pin:
        PINS.write_text(json.dumps(digests, indent=2) + '\n')
    changed = [path for path, digest in json.loads(PINS.read_text()).items() if digests.get(path) != digest]
    print(f'{len(made)} icons written, {len(changed)} differ from the reviewed pins')
