"""Package the five native Android aliases from the approved MOVO Shadow HD ZIP.

Run with Python 3 and Pillow. The CI checks pin the output of each alias.
"""
import argparse
import hashlib
import io
from pathlib import Path
from zipfile import ZipFile

from PIL import Image, ImageDraw

ARCHIVE_SHA = '985204df4c518fb926a9bd9d253c64202fd325c59ea448d1011cb3dc532a1dec'
DENSITIES = dict(mdpi=48, hdpi=72, xhdpi=96, xxhdpi=144, xxxhdpi=192)
TONES = ('color', 'bronze', 'silver', 'gold', 'platinum')


def circular(source):
    size = source.width * 4
    mask = Image.new('L', (size, size))
    ImageDraw.Draw(mask).ellipse((0, 0, size - 1, size - 1), fill=255)
    result = source.convert('RGBA')
    result.putalpha(mask.resize(source.size, Image.Resampling.LANCZOS))
    return result


def adaptive(source):
    # xxxhdpi is 4 pixels per dp. Preserve the source's optical centering
    # and include the entire shadow inside Android's central 66dp circle.
    layer = Image.new('RGBA', (432, 432))
    layer.paste(source.resize((300, 300), Image.Resampling.LANCZOS), (66, 66))
    alpha = layer.getchannel('A')
    for y in range(432):
        for x in range(432):
            if alpha.getpixel((x, y)) and (x - 215.5) ** 2 + (y - 215.5) ** 2 > 132 ** 2:
                raise ValueError('Adaptive icon exceeds safe zone')
    return layer


def generate(archive, res, wear):
    raw = archive.read_bytes()
    if hashlib.sha256(raw).hexdigest() != ARCHIVE_SHA:
        raise ValueError('Expected the approved MOVO Shadow HD archive')
    with ZipFile(io.BytesIO(raw)) as source:
        for tone in TONES:
            name = 'ic_launcher' if tone == 'color' else 'movo_icon_' + tone
            for density, size in DENSITIES.items():
                dest = res / ('mipmap-' + density)
                dest.mkdir(parents=True, exist_ok=True)
                data = source.read(f'{tone}/android-{density}-{size}.png')
                (dest / f'{name}.png').write_bytes(data)
                with Image.open(io.BytesIO(data)) as artwork:
                    circular(artwork).save(dest / f'{name}_round.png')
            dest = res / 'drawable-xxxhdpi'
            dest.mkdir(parents=True, exist_ok=True)
            with Image.open(io.BytesIO(source.read(f'{tone}/transparent-shadow-2048.png'))) as artwork:
                adaptive(artwork).save(dest / f'{name}_foreground.png')
    # The companion is a separate APK with its own resource table.
    watch = wear / 'drawable-xxxhdpi/ic_wear.png'
    watch.parent.mkdir(parents=True, exist_ok=True)
    watch.write_bytes((res / 'mipmap-xxxhdpi/ic_launcher_round.png').read_bytes())


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('archive', type=Path)
    parser.add_argument('res', type=Path)
    parser.add_argument('wear', type=Path)
    args = parser.parse_args()
    generate(args.archive, args.res, args.wear)
