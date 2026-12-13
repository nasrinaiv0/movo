"""Package the verified 512px Shadow tile for the iOS aspect-fill launch screen."""
from io import BytesIO
from pathlib import Path
import json
import sys

from PIL import Image


def package(source, catalog):
    with Image.open(source, formats=['PNG']) as tile:
        if tile.size != (512, 512) or tile.mode != 'RGB':
            raise ValueError('Expected an opaque 512px Shadow icon')
        # Extend the opaque edge colour so the tile disappears into the canvas.
        splash = Image.new('RGB', (2732, 2732), tile.getpixel((0, 0)))
        offset = (splash.width - tile.width) // 2
        splash.paste(tile, (offset, offset))
    data = BytesIO()
    splash.save(data, format='PNG', optimize=True)
    for entry in json.loads((catalog / 'Contents.json').read_text())['images']:
        (catalog / entry['filename']).write_bytes(data.getvalue())


if __name__ == '__main__':
    package(sys.argv[1], Path(__file__).resolve().parents[2] / 'ios/App/App/Assets.xcassets/Splash.imageset')
