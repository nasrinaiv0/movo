"""Require opaque iOS defaults while preserving transparency in dark appearances."""
from pathlib import Path
from PIL import Image

root = Path(__file__).resolve().parents[2] / 'ios/App/App/Assets.xcassets'
for path in sorted(root.glob('AppIcon*.appiconset/*.png')):
    with Image.open(path, formats=['PNG']) as image:
        dark = path.name.endswith('-Dark.png')
        mode = 'RGBA' if dark else 'RGB'
        if image.size != (1024, 1024) or image.mode != mode or 'transparency' in image.info:
            raise ValueError(f'{path} must be a 1024px {mode} app icon')
        image.verify()
    if dark:
        with Image.open(path, formats=['PNG']) as image:
            low, high = image.getextrema()[3]
            if low != 0 or high == 0:
                raise ValueError(f'{path} must contain visible artwork against a clear background')
    print('dark' if dark else 'opaque', path.name)
