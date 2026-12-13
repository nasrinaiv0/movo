"""Legacy post-render check. The approved iOS exports must stay byte-identical."""
from pathlib import Path
from PIL import Image

root = Path(__file__).resolve().parents[2] / 'ios/App/App/Assets.xcassets'
for path in sorted(root.glob('AppIcon*.appiconset/*.png')):
    with Image.open(path, formats=['PNG']) as image:
        if image.size != (1024, 1024) or image.mode != 'RGB' or 'transparency' in image.info:
            raise ValueError(f'{path} is not an opaque 1024px app icon')
        image.verify()
        print('opaque', path.name)
