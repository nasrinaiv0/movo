"""Package the native glass launcher, badge choices and separate web artwork.

    python3 scripts/app-icons/launcher-icons.py

Each icon has a plain twin without the light. The owner console decides which one MOVO offers
(iconFireworks in lib/appConfigRules.js), so both must be in every build.
Needs Pillow 13.0.0. The supplied Shadow HD masters and transparent marks are read, never changed.
Pins are reviewed separately: launcher-icons.json holds the approved bytes, and --pin rewrites it.
"""
import argparse
import json
import math
import random
import struct
from functools import lru_cache
from hashlib import sha256
from io import BytesIO
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw

ROOT = Path(__file__).resolve().parents[2]
PINS = Path(__file__).with_name('launcher-icons.json')
GLASS = Path(__file__).with_name('glass')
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

# One firework colour per tile, and how strongly it shows. Faint on purpose (owner, 2026-12-23).
FIREWORKS = dict(glass=((192, 192, 192), .24), color=((16, 150, 92), .40), mono=((110, 114, 118), .34), white=((236, 238, 240), .32),
                 bronze=((222, 152, 104), .42), silver=((204, 212, 220), .36), gold=((240, 198, 98), .38),
                 platinum=((214, 222, 234), .36))
# Bursts around the wallet: centre x, centre y, radius (shares of the visible tile) and sparks.
BURSTS = ((.175, .150, .165, 26), (.795, .140, .200, 30), (.190, .880, .150, 24), (.815, .885, .165, 26),
          (.500, .945, .085, 16))
# Small stars between them: centre x, centre y and radius.
STARS = ((.405, .070, .020), (.535, .125, .013), (.355, .140, .010), (.050, .345, .015), (.955, .400, .013),
         (.045, .690, .012), (.955, .700, .016), (.365, .905, .014), (.640, .900, .012), (.655, .965, .010))


def fireworks(size, inset=0.0):
    """How strongly each pixel is lit. `inset` is the hidden border around the visible tile."""
    scale = 4 if size <= 512 else 2
    big = size * scale
    tile = big * (1 - 2 * inset)
    light = Image.new('L', (big, big))
    draw = ImageDraw.Draw(light)
    dice = random.Random(2026)

    def spark(cx, cy, angle, start, end, thick, level):
        # A thin streak that is finest where it starts.
        along = (math.cos(angle), math.sin(angle))
        points = []
        for reach, half in ((start, thick * .35), (end, thick)):
            x, y = big * inset + (cx + along[0] * reach) * tile, big * inset + (cy + along[1] * reach) * tile
            points.append(((x - along[1] * half * tile, y + along[0] * half * tile),
                           (x + along[1] * half * tile, y - along[0] * half * tile), (x, y, half * tile)))
        (a, b, _), (c, d, (x, y, half)) = points
        draw.polygon((a, b, d, c), fill=level)
        draw.ellipse((x - half, y - half, x + half, y + half), fill=level)

    for cx, cy, radius, sparks in BURSTS:
        thin = .0022 + .0045 * radius
        for index in range(sparks):
            angle = 2 * math.pi * (index + dice.uniform(-.14, .14)) / sparks
            reach = radius * ((1, .80)[index % 2] + dice.uniform(-.06, .04))
            # Each spark is a long streak, a short one and a dot, like light breaking up as it flies.
            spark(cx, cy, angle, reach * (.20, .34)[index % 2], reach * .60, thin * .8, 200)
            spark(cx, cy, angle, reach * .67, reach * .85, thin, 255)
            spark(cx, cy, angle, reach * .955, reach * .96, thin * 1.15, 255)
    for cx, cy, radius in STARS:
        for index in range(8):
            spark(cx, cy, math.pi * index / 4, radius * .28, radius * (1, .62)[index % 2], .0021, 255)
    return light.resize((size, size), LANCZOS)


# Platinum is one cool family, white to ice blue to a hint of violet (owner, 2026-12-23). The supplied
# version mixed rose, aqua, yellow and lilac, which turned olive and brown on the dark half.
PLATINUM_FLAP = ((255, 255, 255), (244, 250, 255), (223, 240, 255), (224, 233, 255), (239, 233, 253))
PLATINUM_BODY = ((181, 220, 244), (169, 205, 246), (177, 195, 246), (198, 196, 240))


def sheen(size, stops):
    """A soft blend of `stops` across the wallet, from its top left to its bottom right."""
    left, top, right, bottom = WALLET
    small = Image.new('RGB', (128, 128))
    for y in range(128):
        for x in range(128):
            along = .62 * ((x + .5) / 128 - left) / (right - left) + .38 * ((y + .5) / 128 - top) / (bottom - top)
            place = max(0, min(1, along)) * (len(stops) - 1)
            index = min(int(place), len(stops) - 2)
            ease = (place - index) ** 2 * (3 - 2 * (place - index))
            small.putpixel((x, y), tuple(round(a + (b - a) * ease) for a, b in zip(stops[index], stops[index + 1])))
    return small.resize((size, size), Image.Resampling.BICUBIC)


def platinum(silver):
    """Platinum from the silver artwork, which has the same shape and the same shading without colour."""
    colours = silver.convert('RGB')
    grey = colours.convert('L')

    def metal(curve, stops):
        return ImageChops.multiply(Image.merge('RGB', (grey.point(curve),) * 3), sheen(silver.width, stops))

    def above(low, high):
        return grey.point(lambda v: max(0, min(255, round((v - low) * 255 / (high - low)))))

    flap = metal(lambda v: round(255 - (255 - v) / 2), PLATINUM_FLAP)
    body = metal(lambda v: min(255, round(v * 1.36)), PLATINUM_BODY)
    # The tile and the shadow are darker than any part of the wallet and stay as they are.
    result = Image.composite(Image.composite(flap, body, above(146, 170)), colours, above(40, 80))
    if silver.mode == 'RGBA':
        result.putalpha(silver.getchannel('A'))
    return result


@lru_cache(None)
def artwork(path, tone):
    with Image.open(ROOT / path.format('silver' if tone == 'platinum' else tone)) as source:
        source.load()
        return platinum(source) if tone == 'platinum' else source.copy()


def master(tone):
    return artwork('scripts/app-icons/shadow/{}/ios-app-icon-1024.png', tone).convert('RGB')


def mark(tone):
    return artwork('public/shadow/{}-mark.png', tone).convert('RGBA')


def tile_colour(tone):
    return master(tone).getpixel((2, 2))


def sparks(tone, size, inset=0.0):
    """The same thin bursts, with no paint between the sparks."""
    colour, strength = FIREWORKS[tone]
    layer = Image.new('RGBA', (size, size), colour)
    layer.putalpha(fireworks(size, inset).point(lambda v: round(v * strength)))
    # Keep fully transparent pixels empty even in previews that discard alpha.
    return Image.alpha_composite(Image.new('RGBA', layer.size), layer)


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


def apple_default(tone, lit=True):
    """Apple's Any appearance, store listing and watch require opaque RGB."""
    art = placed(master(tone), 1024, SHARE)
    if not lit:
        return art
    cover = placed(mark(tone).getchannel('A'), 1024, SHARE)
    flat = Image.new('RGB', art.size, tile_colour(tone))
    light = sparks(tone, 1024)
    back = Image.composite(light.convert('RGB'), flat, light.getchannel('A'))
    free = Image.merge('RGB', (ImageChops.invert(cover),) * 3)
    art = ImageChops.add(art, ImageChops.multiply(ImageChops.subtract(back, flat), free))
    return ImageChops.subtract(art, ImageChops.multiply(ImageChops.subtract(flat, back), free))


def clear_pair(tone, size, inset=0.0):
    """Transparent icon and its plain twin. Keep the same visible wallet at every inset."""
    wallet = placed(mark(tone), size, SHARE * (1 - 2 * inset))
    return Image.alpha_composite(sparks(tone, size, inset), wallet), wallet


def foreground(tone, glass=None):
    """Android's 108dp layer at 4 pixels per dp. Launchers show the 72dp in the middle."""
    if glass is None:
        layer = placed(mark(tone), 432, SHARE * 72 / 108)
    else:
        # This master already includes the 78% optical placement. Apply only the adaptive inset.
        layer = Image.new('RGBA', (432, 432))
        layer.paste(glass.resize((288, 288), LANCZOS), (72, 72))
    solid = layer.getchannel('A').load()
    threshold = 4 if glass is not None else 200
    for y in range(432):
        for x in range(432):
            if solid[x, y] > threshold and math.hypot(x - 215.5, y - 215.5) > 132:
                raise ValueError('The wallet leaves the safe circle')
    return layer


def circular(square):
    size = square.width * 4
    mask = Image.new('L', (size, size))
    ImageDraw.Draw(mask).ellipse((0, 0, size - 1, size - 1), fill=255)
    result = square.convert('RGBA')
    result.putalpha(ImageChops.multiply(result.getchannel('A'), mask.resize(square.size, LANCZOS)))
    return result


def png(image):
    data = BytesIO()
    image.save(data, format='PNG', optimize=True)
    return data.getvalue()


def web_icons(large, maskable, end=''):
    files = {f'public/{name}{end}.png': png(large.resize((size, size), LANCZOS))
             for name, size in {'icon-512': 512, 'apple-touch-icon': 180}.items()}
    files[f'public/icon-maskable-512{end}.png'] = png(maskable)
    return files


def glass_launcher(files):
    """Only native launchers and listings use the neutral glass. Keep the supplied exports intact."""
    wallet = (GLASS / 'Wallet.png').read_bytes()
    apple = (GLASS / 'AppStore.png').read_bytes()
    files['store/apple-icon.png'] = apple
    files['store/google-play-icon.png'] = (GLASS / 'GooglePlay.png').read_bytes()
    with Image.open(BytesIO(wallet), formats=['PNG']) as source:
        if source.size != (1024, 1024) or source.mode != 'RGBA':
            raise ValueError('The glass wallet needs a transparent 1024px layer')
        low, high = source.getextrema()[3]
        if low != 0 or high in (0, 255):
            raise ValueError('The glass wallet needs a clear background and translucent panes')
        plain = source.copy()
    light = sparks('glass', 1024)
    large = Image.alpha_composite(light, plain)
    for name in ('AppIcon', 'AppIcon-Plain'):
        lit = name == 'AppIcon'
        catalog = f'{IOS}{name}.appiconset/'
        # Xcode prefers the layered icon. The standard RGB export also supplies Watch and the store.
        files[catalog + ('AppIcon-512@2x.png' if lit else 'AppIcon-Plain.png')] = apple
        files[catalog + name + '-Dark.png'] = png(large) if lit else wallet
        folder = f'ios/App/App/{name}.icon/Assets/'
        files[folder + 'Wallet.png'] = wallet
        if lit:
            files[folder + 'Fireworks.png'] = png(light)
    # Android shared one drawable between launcher and splash. The splash keeps its old bytes.
    files[RES + 'drawable-xxxhdpi/movo_splash_mark.png'] = png(foreground('color'))
    return large, plain


def icons():
    files = {}
    for tone in ('color', 'bronze', 'silver', 'gold', 'platinum'):
        large, plain = clear_pair(tone, 1024)
        files[f'public/shadow/{tone}.png'] = png(large.resize((192, 192), LANCZOS))
        files[f'public/shadow/{tone}-plain.png'] = png(plain.resize((192, 192), LANCZOS))
        if tone == 'color':
            maskable, maskable_plain = clear_pair(tone, 512, (1 - MASKABLE) / 2)
            files['public/icon-192.png'] = files['public/shadow/color.png']
            files |= web_icons(large, maskable)
            files |= web_icons(plain, maskable_plain, '-plain')
            tab = files['public/favicon.png'] = png(plain.resize((32, 32), LANCZOS))
            files['public/favicon.ico'] = struct.pack(
                '<HHHBBBBHHII', 0, 1, 1, 32, 32, 0, 0, 1, 32, len(tab), 22) + tab
            large, plain = glass_launcher(files)
        else:
            title = '-' + tone.title()
            files[f'{IOS}AppIcon{title}.appiconset/AppIcon{title}.png'] = png(apple_default(tone))
            files[f'{IOS}AppIcon{title}-Plain.appiconset/AppIcon{title}-Plain.png'] = png(apple_default(tone, lit=False))
            for suffix, dark in [('', large), ('-Plain', plain)]:
                icon = f'AppIcon{title}{suffix}'
                files[f'{IOS}{icon}.appiconset/{icon}-Dark.png'] = png(dark)
        name = 'ic_launcher' if tone == 'color' else 'movo_icon_' + tone
        for density, size in DENSITIES.items():
            small = large.resize((size, size), LANCZOS)
            files[f'{RES}mipmap-{density}/{name}.png'] = png(small)
            files[f'{RES}mipmap-{density}/{name}_round.png'] = png(circular(small))
        # Only Android 7 reads these. One size is enough: the system scales it.
        small = plain.resize((192, 192), LANCZOS)
        files[f'{RES}mipmap-xxxhdpi/{name}_plain.png'] = png(small)
        files[f'{RES}mipmap-xxxhdpi/{name}_plain_round.png'] = png(circular(small))
        files[f'{RES}drawable-xxxhdpi/{name}_foreground.png'] = png(foreground(tone, plain if tone == 'color' else None))
        files[f'{RES}drawable-xxxhdpi/{name}_backdrop.png'] = png(sparks('glass' if tone == 'color' else tone, 432, 18 / 108))
    files['public/shadow/platinum-mark.png'] = png(mark('platinum'))
    for tone in ('mono', 'white'):
        files[f'public/shadow/{tone}.png'] = png(clear_pair(tone, 1024)[0].resize((192, 192), LANCZOS))
    # The watch app is a separate package with its own copy.
    files['android/wear/src/main/res/drawable-xxxhdpi/ic_wear.png'] = files[RES + 'mipmap-xxxhdpi/ic_launcher_round.png']
    if len(files['store/google-play-icon.png']) > 1024 * 1024:
        raise ValueError('Google Play refuses an icon over 1 MB')
    return files


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('--pin', action='store_true', help='record the reviewed bytes')
    parser.add_argument('--out', type=Path, default=ROOT)
    args = parser.parse_args()
    made = icons()
    for path, data in made.items():
        (args.out / path).parent.mkdir(parents=True, exist_ok=True)
        (args.out / path).write_bytes(data)
    digests = {path: sha256(data).hexdigest() for path, data in sorted(made.items())}
    if args.pin:
        PINS.write_text(json.dumps(digests, indent=2) + '\n')
    changed = [path for path, digest in json.loads(PINS.read_text()).items() if digests.get(path) != digest]
    print(f'{len(made)} icons written, {len(changed)} differ from the reviewed pins')
