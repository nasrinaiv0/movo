"""Six widget poses per sign, on one 3x2 sheet, from MOVO's plush zodiac pictures.

    python3 scripts/companion/widget_poses.py
Needs Pillow with WebP. Run widget_resources.py afterwards to copy the sheets into the Android app.
"""
from concurrent.futures import ProcessPoolExecutor
from io import BytesIO
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
PLUSH = ROOT / 'src/assets/plush-zodiac'
OUT = ROOT / 'src/assets/widget'
SIGNS = ('aries', 'taurus', 'gemini', 'cancer', 'leo', 'virgo', 'libra', 'scorpio', 'sagittarius', 'capricorn', 'aquarius', 'pisces')
TILE = 256
LIMIT = 82000  # widget_resources.py refuses a larger sheet
# rest, wave, celebrate, sleep, umbrella, garden: the order Widgets.swift, WidgetArt.java and poses.js read.
FACES = ('', '-happy', '-happy', '', '-concerned', '-happy')


def sheet(sign):
    atlas = Image.new('RGBA', (TILE * 3, TILE * 2))
    for index, face in enumerate(FACES):
        with Image.open(PLUSH / f'{sign}{face}.webp') as picture:
            pose = picture.convert('RGBA').resize((TILE, TILE), Image.Resampling.LANCZOS)
        atlas.paste(pose, (index % 3 * TILE, index // 3 * TILE))
    return atlas


def write(sign):
    picture = sheet(sign)
    for quality in range(80, 56, -4):
        data = BytesIO()
        picture.save(data, format='WEBP', quality=quality, alpha_quality=70, method=5)
        if data.tell() <= LIMIT:
            break
    (OUT / f'atlas_{sign}.webp').write_bytes(data.getvalue())
    return f'{sign} quality {quality}, {data.tell()} bytes'


if __name__ == '__main__':
    with ProcessPoolExecutor() as pool:
        for line in pool.map(write, SIGNS):
            print(line)
