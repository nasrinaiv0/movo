"""Check MOVO's packaged release against the same job's web build and version."""
import gzip
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import xml.etree.ElementTree as ET
import zipfile

ANDROID = '{http://schemas.android.com/apk/res/android}'
PACKAGE = 'com.nasrinai.movo'
PUBLIC = 'base/assets/public/'
BUNDLETOOL_SHA256 = 'a099cfa1543f55593bc2ed16a70a7c67fe54b1747bb7301f37fdfd6d91028e29'


def check_manifest(xml, version):
    root = ET.fromstring(xml)
    sdk = root.find('uses-sdk')
    app = root.find('application')
    if root.get('package') != PACKAGE or root.get(ANDROID + 'versionCode') != version:
        raise ValueError('Unexpected MOVO package or versionCode')
    if (sdk is None or sdk.get(ANDROID + 'minSdkVersion') != '24'
            or sdk.get(ANDROID + 'targetSdkVersion') != '36' or root.get(ANDROID + 'compileSdkVersion') != '36'):
        raise ValueError('Unexpected MOVO SDK levels')
    if app is None or app.get(ANDROID + 'debuggable', 'false') != 'false' or app.get(ANDROID + 'testOnly', 'false') != 'false':
        raise ValueError('Debug or test application in release')
    if (app.get(ANDROID + 'allowBackup') != 'false' or app.get(ANDROID + 'fullBackupContent') != 'false'
            or app.get(ANDROID + 'usesCleartextTraffic', 'false') != 'false'):
        raise ValueError('Unexpected release backup or cleartext network policy')
    routes = {(d.get(ANDROID + 'scheme'), d.get(ANDROID + 'host'))
              for activity in app.findall('activity') if activity.get(ANDROID + 'name') == PACKAGE + '.MainActivity'
              for d in activity.findall('intent-filter/data')}
    if routes != {('movo', host) for host in ('auth-callback', 'log', 'wear-log', 'friend')}:
        raise ValueError('Unexpected release deep links')


def check_source(web, commit, artwork):
    if not re.fullmatch('[0-9a-f]{40}', commit):
        raise ValueError('Invalid source commit')
    stamp = json.loads((web / '.well-known/movo-release.json').read_bytes())
    if artwork:
        # The approved overlay intentionally changes tracked files before CRA.
        # Its original checkout and each generated file were checked by the job.
        record = Path(os.environ['RUNNER_TEMP']) / 'branding-assets/branding-provenance.json'
        if (not re.fullmatch('[0-9a-f]{64}', artwork) or json.loads(record.read_bytes()).get('masterSha256') != artwork
                or stamp.get('commit') not in (None, commit)):
            raise ValueError('Unexpected release artwork or source')
    elif stamp.get('commit') != commit:
        raise ValueError('The bundled web build is missing the exact checkout stamp')
    print(f'Checked release source {commit}.')


def check_sensitive_files(bundle):
    """Reject common private material without echoing the matching bytes."""
    marker = re.compile(
        rb'-----BEGIN (?:RSA |EC |OPENSSH |ENCRYPTED )?PRIVATE KEY-----'
        rb'|"type"\s*:\s*"service_account"|sb_secret_[A-Za-z0-9_-]{20,}'
    )
    for item in bundle.infolist():
        name = Path(item.filename).name.lower()
        if (name.endswith(('.jks', '.keystore', '.p12', '.pfx')) or name == '.env'
                or name.startswith('.env.') or marker.search(bundle.read(item))):
            raise ValueError('Potentially sensitive material in bundle')


def check_assets(bundle, web):
    config = json.loads(bundle.read('base/assets/capacitor.config.json'))
    android = config.get('android', {})
    if (config.get('appId') != PACKAGE or config.get('loggingBehavior') != 'none'
            or config.get('server', {}).get('url') or android.get('webContentsDebuggingEnabled')
            or config.get('webContentsDebuggingEnabled')):
        raise ValueError('Unexpected Capacitor release configuration')
    files = {p.relative_to(web).as_posix(): p for p in web.rglob('*') if p.is_file()}
    # The Android asset merger omits these web-only dot paths and inflates .gz assets.
    for name in ('.well-known/security.txt', '.well-known/movo-release.json', 'brands/.gitkeep'):
        files.pop(name, None)
    model = 'ocr/lang/eng.traineddata'
    if model + '.gz' not in files or model in files:
        raise ValueError('Expected one compressed OCR model in the web build')
    files[model] = files.pop(model + '.gz')
    packaged = {item.filename[len(PUBLIC):] for item in bundle.infolist()
                if item.filename.startswith(PUBLIC) and not item.is_dir()}
    if any(name.endswith('.map') for name in packaged):
        raise ValueError('Web source maps in release')
    # Capacitor adds two empty bridge placeholders when no Cordova plugins are installed.
    extras = packaged - files.keys()
    if 'index.html' not in files or files.keys() - packaged or extras - {'cordova.js', 'cordova_plugins.js'}:
        raise ValueError('Unexpected packaged web file set')
    if any(bundle.read(PUBLIC + name) for name in extras):
        raise ValueError('Unexpected Cordova bridge content')
    for name, path in files.items():
        content = path.read_bytes()
        if name == model:
            content = gzip.decompress(content)
        if bundle.read(PUBLIC + name) != content:
            raise ValueError('Packaged web content differs from build')
    print(f'Checked {len(files)} web assets against the local build.')


def main(tool, bundle, version, commit=None, artwork=''):
    web = Path('build')
    if commit is not None:
        check_source(web, commit, artwork)
    with open(tool, 'rb') as f:
        if hashlib.file_digest(f, 'sha256').hexdigest() != BUNDLETOOL_SHA256:
            raise ValueError('Unexpected Bundletool 1.18.3 checksum')
    cmd = ['java', '-jar', tool]
    subprocess.run([*cmd, 'validate', '--bundle=' + bundle], check=True)
    manifest = subprocess.check_output([*cmd, 'dump', 'manifest', '--bundle=' + bundle, '--module=base'])
    check_manifest(manifest, version)
    with zipfile.ZipFile(bundle) as archive:
        check_sensitive_files(archive)
        check_assets(archive, web)
    print(f'Validated {PACKAGE} versionCode {version}.')


if __name__ == '__main__':
    main(*sys.argv[1:])
