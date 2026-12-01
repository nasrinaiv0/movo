"""Verify exact web entry point and generated JS/CSS copied into an iOS app."""
import argparse
import hashlib
import json
from pathlib import Path


def digest(path):
    with path.open('rb') as f:
        return hashlib.file_digest(f, 'sha256').hexdigest()


def verify(build, bundle):
    build, bundle = Path(build), Path(bundle)
    required = {'index.html', 'asset-manifest.json'}
    for suffix in ('js', 'css'):
        files = {p.relative_to(build).as_posix() for p in (build / 'static' / suffix).glob('*.' + suffix) if p.is_file()}
        if not files:
            raise ValueError('missing generated ' + suffix)
        required.update(files)
    entries = {}
    for name in sorted(required):
        left, right = build / name, bundle / name
        if not left.is_file() or not right.is_file() or left.is_symlink() or right.is_symlink():
            raise ValueError('missing or linked bundle asset: ' + name)
        expected, actual = digest(left), digest(right)
        if expected != actual:
            raise ValueError('bundle asset mismatch: ' + name)
        entries[name] = expected
    return entries


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--build', default='build')
    parser.add_argument('--bundle', required=True)
    parser.add_argument('--checkout', required=True)
    parser.add_argument('--pr-head', default='')
    parser.add_argument('--output', required=True)
    args = parser.parse_args()
    result = {'checkout': args.checkout, 'prHead': args.pr_head, 'passed': False}
    try:
        result['files'] = verify(args.build, args.bundle)
        result['passed'] = True
    except (OSError, ValueError) as exc:
        result['error'] = str(exc)
    out = Path(args.output)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(result, indent=2, sort_keys=True) + '\n', encoding='utf-8')
    if not result['passed']:
        raise SystemExit('iOS bundle verification failed: ' + result['error'])
    print('Verified iOS bundled entrypoint and generated web assets:', len(result['files']))


if __name__ == '__main__':
    main()
