"""Reproduce MOVO's Shadow HD artwork from the owner archive. Run from the repo root."""
from hashlib import sha256
from io import BytesIO
from pathlib import Path
from zipfile import ZipFile
import argparse
import json
import struct
import subprocess
import sys

from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
TONES = ('color', 'mono', 'white', 'bronze', 'silver', 'gold', 'platinum', 'christmas')
ARCHIVE = '985204df4c518fb926a9bd9d253c64202fd325c59ea448d1011cb3dc532a1dec'


def scaled(archive, tone, size):
    # Preserve the transparent padding, highlights and antialiased edges.
    with Image.open(BytesIO(archive.read(f'{tone}/transparent-shadow-2048.png'))) as mark:
        target = mark.resize((size, size), Image.Resampling.LANCZOS)
        buffer = BytesIO()
        target.save(buffer, format='PNG', optimize=True)
        return buffer.getvalue()


def export(source, root):
    raw = source.read_bytes()
    if sha256(raw).hexdigest() != ARCHIVE:
        raise ValueError('Expected the verified MOVO Shadow HD archive')
    with ZipFile(BytesIO(raw)) as archive:
        files = {}
        for tone in TONES:
            master = f'{tone}/ios-app-icon-1024.png'
            files['scripts/app-icons/shadow/' + master] = archive.read(master)
            files[f'public/shadow/{tone}.png'] = archive.read(f'{tone}/web-pwa-192.png')
            if tone != 'christmas':
                files[f'public/shadow/{tone}-mark.png'] = scaled(archive, tone, 512)
        for target, original in {
            'public/favicon.png': 'favicon-32.png',
            'public/icon-192.png': 'web-pwa-192.png',
            'public/icon-512.png': 'web-pwa-512.png',
            'public/apple-touch-icon.png': 'apple-touch-180.png',
            'store/google-play-icon.png': 'google-play-512.png',
            'store/apple-icon.png': 'ios-app-icon-1024.png',
        }.items():
            files[target] = archive.read('color/' + original)
        # Play requires a 32-bit PNG. Keep the RGB values and add opaque alpha.
        with Image.open(BytesIO(files['store/google-play-icon.png'])) as tile:
            play = BytesIO()
            tile.convert('RGBA').save(play, format='PNG', optimize=True)
            files['store/google-play-icon.png'] = play.getvalue()
        files['public/email-mark.png'] = scaled(archive, 'color', 192)
        # One lossless 32px PNG entry for clients that request /favicon.ico directly.
        png = files['public/favicon.png']
        files['public/favicon.ico'] = struct.pack('<HHHBBBBHHII', 0, 1, 1, 32, 32, 0, 0, 1, 24, len(png), 22) + png
        for name, data in files.items():
            dest = root / name
            dest.parent.mkdir(parents=True, exist_ok=True)
            dest.write_bytes(data)
        # Pins are reviewed separately. Regeneration cannot authorize a changed file.
        pins = json.loads((ROOT / 'scripts/app-icons/shadow-web.json').read_text())
        for name, expected in pins.items():
            if sha256(files['public/' + name]).hexdigest() != expected:
                raise ValueError(f'Unexpected web icon digest for {name}')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('archive', type=Path)
    args = parser.parse_args()
    export(args.archive, ROOT)
    subprocess.run([sys.executable, 'scripts/app-icons/android-launcher.py', args.archive.resolve(),
                    'android/app/src/main/res', 'android/wear/src/main/res'], cwd=ROOT, check=True)
    subprocess.run(['node', 'scripts/app-icons/render.cjs'], cwd=ROOT, check=True)
