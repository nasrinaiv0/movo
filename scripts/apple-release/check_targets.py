"""Credential-free Xcode builds. Inspect compiled products without archiving, signing or delivering an IPA."""
import os
from pathlib import Path
import plistlib
import re
import shutil
import subprocess
import sys
import tempfile

from release import (NOTICE_SOURCE, PROJECT, app_paths, check_companion, check_disclosures, check_info,
                     file_sha256, ios_toolchain, verify_resources, verify_widgets)
from intent_metadata import check_intents
from signing import WATCH, WIDGET, Held, ipa_bundles, require, widgets_selected


def xcodebuild(*args):
    result = subprocess.run(['xcodebuild', *args, 'CODE_SIGNING_ALLOWED=NO', 'CODE_SIGNING_REQUIRED=NO', 'build'],
                            stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
    print('\n'.join(result.stdout.splitlines()[-100:]))
    require(result.returncode == 0, 'Unsigned target build failed.')


def check_watch_product(products):
    app = products / 'MOVOWatch.app'
    require({p for p in products.rglob('*.app')} == {app} and app.is_dir() and not app.is_symlink(),
            'Expected only the test MOVOWatch.app.')
    for pattern in ('*.ipa', '*.xcarchive', '*.appex', '*.mobileprovision'):
        require(not any(products.rglob(pattern)), 'Unexpected distributable content in the Watch test build.')
    info = plistlib.loads((app / 'Info.plist').read_bytes())
    require(info.get('CFBundleIdentifier') == WATCH and info.get('CFBundlePackageType') == 'APPL',
            'Expected the MOVOWatch application.')
    check_companion(info)
    require(ios_toolchain.matches_product(info, 'watchsimulator'),
            f'Expected Xcode {ios_toolchain.BUILD} and watchsimulator{ios_toolchain.VERSION}.')
    require(info.get('CFBundleSupportedPlatforms') == ['WatchSimulator']
            and info.get('DTPlatformName') == 'watchsimulator', 'Expected a watchOS Simulator product.')
    binary = app / 'MOVOWatch'
    require(info.get('CFBundleExecutable') == binary.name and binary.is_file() and not binary.is_symlink()
            and binary.stat().st_size > 0, 'Missing Watch executable.')
    platforms = subprocess.check_output(['xcrun', 'vtool', '-show-build', binary], text=True)
    require(set(re.findall(r'^\s*platform\s+(\S+)', platforms, re.MULTILINE)) == {'WATCHOSSIMULATOR'},
            'Expected a watchOS Simulator Mach-O executable.')


def build_watch(temp):
    products = temp / 'MOVOWatch-test-only'
    xcodebuild('-project', PROJECT, '-target', 'MOVOWatch', '-configuration', 'Debug', '-sdk', 'watchsimulator',
               '-destination', 'generic/platform=watchOS Simulator', 'SYMROOT=' + str(temp / 'build'),
               'OBJROOT=' + str(temp / 'intermediates'), 'CONFIGURATION_BUILD_DIR=' + str(products))
    check_watch_product(products)
    return ('Apple Watch · test-only. Verified MOVOWatch.app for watchOS Simulator. '
            'This companion depends on MOVO for iPhone. No iPhone archive, IPA or delivery.')


def check_ios_project(temp, target, widgets=False):
    """Exercise the same staged project and inspect both Release layouts in PR CI."""
    bundles = ipa_bundles(target, widgets)
    versions = set(re.findall(r'MARKETING_VERSION = ([0-9.]+);', (PROJECT / 'project.pbxproj').read_text()))
    require(len(versions) == 1, 'Expected a common native marketing version.')
    version = versions.pop()
    subprocess.run(['node', 'scripts/apple-release/project.cjs'], check=True,
                   env={**os.environ, 'MOVO_BUILD_TARGET': target, 'MOVO_INCLUDE_WIDGETS': str(widgets).lower(),
                        'VERSION': version, 'RUNNER_TEMP': str(temp)})
    native = temp / 'movo-native'
    derived = temp / 'DerivedData'
    xcodebuild('-project', native / PROJECT, '-scheme', 'App', '-configuration', 'Release',
               '-sdk', 'iphoneos', '-destination', 'generic/platform=iOS', '-onlyUsePackageVersionsFromResolvedFile',
               '-derivedDataPath', derived, 'MOVO_BUILD=1')
    products = derived / 'Build/Products'
    if WATCH not in bundles:
        require(not any(products.rglob('MOVOWatch.app')), 'The build without Apple Watch compiled MOVOWatch.')
    # Xcode also stages intermediate products beside App.app. Only the app
    # tree would enter Payload, so inspect that tree in a fresh directory.
    phone = temp / 'Payload/App.app'
    shutil.copytree(products / 'Release-iphoneos/App.app', phone, symlinks=True)
    for folder, bundle in app_paths(phone, target, widgets):
        check_info(plistlib.loads((folder / 'Info.plist').read_bytes()), bundle, version, '1')
        require(bundle == WIDGET or (folder / 'Assets.car').is_file(), 'Missing compiled release artwork.')
    if widgets:
        verify_widgets(phone)
    check_intents(phone, compiled=True)
    count = verify_resources(phone)
    check_disclosures(plistlib.loads((phone / 'Info.plist').read_bytes()),
                      lambda name: (phone / name).read_bytes(), file_sha256(NOTICE_SOURCE))
    return (target + ' · unsigned Release verified for ' + ', '.join(bundles)
            + f' with privacy manifests and {count} web assets. No distribution signing.')


if __name__ == '__main__':
    try:
        require(sys.argv[1:] in (['watch'], ['ios']), 'Choose a target check.')
        with tempfile.TemporaryDirectory(dir=os.environ['RUNNER_TEMP']) as directory:
            root = Path(directory)
            result = (build_watch(root) if sys.argv[1] == 'watch'
                      else check_ios_project(root, os.environ['MOVO_BUILD_TARGET'], widgets_selected(os.environ)))
        print(result)
        if os.environ.get('GITHUB_STEP_SUMMARY'):
            with open(os.environ['GITHUB_STEP_SUMMARY'], 'a') as out:
                print(result, file=out)
    except Held as error:
        sys.exit('::error::' + str(error))
