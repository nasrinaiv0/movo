"""Import MOVO's Shadow HD masters and marks from the owner archive, then draw every icon. Run from the repo root."""
from hashlib import sha256
from io import BytesIO
from pathlib import Path
from zipfile import ZipFile
import argparse
import json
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
            if tone == 'christmas':
                files['public/shadow/christmas.png'] = archive.read('christmas/web-pwa-192.png')
            elif tone != 'platinum':  # launcher-icons.py draws that one from silver
                files[f'public/shadow/{tone}-mark.png'] = scaled(archive, tone, 512)
        files['public/email-mark.png'] = scaled(archive, 'color', 192)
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
    subprocess.run([sys.executable, 'scripts/app-icons/launcher-icons.py'], cwd=ROOT, check=True)
