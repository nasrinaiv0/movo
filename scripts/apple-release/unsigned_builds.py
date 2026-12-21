"""Inspect CI build products without provisioning, signing or archiving."""
import json
from pathlib import Path
import os
import plistlib
import re
import sys


def inspect_app(app, platform):
    if not app.is_dir() or app.is_symlink() or app.name != 'App.app':
        raise ValueError('Expected the compiled App.app directory.')
    info = plistlib.loads((app / 'Info.plist').read_bytes())
    sdk = info.get('DTSDKName', '')
    if info.get('CFBundleIdentifier') != 'com.nasrinai.movo' or info.get('DTPlatformName') != platform:
        raise ValueError('Incorrect MOVO app or platform.')
    if not re.fullmatch(platform + r'27(?:\.\d+){0,2}', sdk):
        raise ValueError('Expected an iOS 27 SDK in the built product.')
    if any(p.is_symlink() or p.suffix.lower() in {'.mobileprovision', '.p8', '.p12', '.key', '.pem'}
           for p in app.rglob('*')):
        raise ValueError('Unexpected link or signing material in the unsigned app.')
    return {'platform': platform, 'sdk': sdk, 'version': info.get('CFBundleShortVersionString'),
            'build': info.get('CFBundleVersion'), 'xcode': info.get('DTXcodeBuild')}


if __name__ == '__main__':
    device, simulator = map(Path, sys.argv[1:])
    print(json.dumps({'checkout': os.environ['GITHUB_SHA'], 'distribution': False,
                      'products': [inspect_app(device, 'iphoneos'), inspect_app(simulator, 'iphonesimulator')]},
                     indent=2))
