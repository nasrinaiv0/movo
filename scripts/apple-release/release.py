"""Build a device archive and publish evidence only after verifying the exported bytes."""
import hashlib
import json
import os
import plistlib
import re
import shutil
import sys
from pathlib import Path

from signing import (APP, WATCH, Held, cleanup, install, read_profile, require, run,
                     validate_entitlements, validate_profile)

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from verify_ios_web_bundle import verify

PROJECT = Path('ios/App/App.xcodeproj')
XCODE = ['xcodebuild', '-project', PROJECT, '-scheme', 'App', '-configuration', 'Release',
         '-destination', 'generic/platform=iOS', '-onlyUsePackageVersionsFromResolvedFile']


def tools():
    error = 'Select stable Xcode 26+ with both iOS and watchOS device SDKs.'
    xcode = run('xcodebuild', '-version', error=error).decode().strip()
    versions = {'xcode': xcode.splitlines()[0].removeprefix('Xcode ')}
    for platform in ['iphoneos', 'watchos']:
        versions[platform] = run('xcrun', '--sdk', platform, '--show-sdk-version', error=error).decode().strip()
    require(all(re.fullmatch(r'\d+(?:\.\d+){0,2}', v) and int(v.split('.')[0]) >= 26
                for v in versions.values()), error)
    versions['xcodeBuild'] = xcode.splitlines()[-1].removeprefix('Build version ')
    return versions


def resolve(temp):
    native = temp / 'movo-native'
    verify('build', native / 'ios/App/App/public')
    privacy = plistlib.loads((native / 'ios/App/App/PrivacyInfo.xcprivacy').read_bytes())
    require(any(item.get('NSPrivacyAccessedAPIType') == 'NSPrivacyAccessedAPICategoryUserDefaults'
                and 'CA92.1' in item.get('NSPrivacyAccessedAPITypeReasons', [])
                for item in privacy.get('NSPrivacyAccessedAPITypes', [])), 'Check Preferences privacy manifest.')
    run('xcodebuild', '-resolvePackageDependencies', '-project', native / PROJECT, '-scheme', 'App',
        '-onlyUsePackageVersionsFromResolvedFile', '-derivedDataPath', native / 'DerivedData',
        error='Cannot resolve pinned Swift packages. Verify the App scheme, network and Capacitor pin.')


def archive(native, work, team, profiles, number):
    archive_path = work / 'MOVO.xcarchive'
    args = [native / PROJECT if arg == PROJECT else arg for arg in XCODE]
    run(*args, '-derivedDataPath', native / 'DerivedData', '-archivePath', archive_path,
        'MOVO_TEAM=' + team, 'MOVO_BUILD=' + number, 'MOVO_APP_PROFILE=' + profiles[APP],
        'MOVO_WATCH_PROFILE=' + profiles[WATCH], 'archive',
        error='Archive failed. Check exact-main native compilation, distribution signing and App Attest.')
    run('xcodebuild', '-exportArchive', '-archivePath', archive_path, '-exportPath', work / 'export',
        '-exportOptionsPlist', work / 'ExportOptions.plist',
        error='App Store export failed. Check App and MOVOWatch profiles, certificate, icons and entitlements.')
    ipas = list((work / 'export').glob('*.ipa'))
    require(len(ipas) == 1 and ipas[0].stat().st_size > 0, 'Expected exactly one exported App Store IPA.')
    return ipas[0]


def check_info(info, bundle, version, number):
    watch = bundle == WATCH
    require(info.get('CFBundleIdentifier') == bundle and info.get('CFBundleDisplayName') == 'MOVO'
            and info.get('CFBundlePackageType') == 'APPL', bundle + ': incorrect exported app identity.')
    require(info.get('CFBundleShortVersionString') == version and info.get('CFBundleVersion') == number,
            bundle + ': build or marketing version mismatch.')
    platform = 'watchos' if watch else 'iphoneos'
    require(info.get('DTPlatformName') == platform and
            info.get('CFBundleSupportedPlatforms') == (['WatchOS'] if watch else ['iPhoneOS']),
            bundle + ': simulator or wrong device platform.')
    if watch:
        require(info.get('WKCompanionAppBundleIdentifier') == APP and info.get('WKApplication') is True,
                'MOVOWatch companion identity mismatch.')


def verify_bundle(folder, bundle, work, team, fingerprint, profiles, version, number):
    info = plistlib.loads((folder / 'Info.plist').read_bytes())
    check_info(info, bundle, version, number)
    require((folder / 'Assets.car').is_file(), bundle + ': missing compiled assets.')
    error = bundle + ': invalid distribution code signature, certificate or entitlements.'
    run('codesign', '--verify', '--deep', '--strict', '--verbose=2', folder, error=error)
    cert = work / (bundle + '.cert')
    run('codesign', '-d', '--extract-certificates', cert, folder, error=error)
    require(hashlib.sha1(Path(str(cert) + '0').read_bytes()).hexdigest().upper() == fingerprint, error)
    embedded = folder / 'embedded.mobileprovision'
    require(embedded.is_file() and embedded.read_bytes() == (work / (bundle + '.mobileprovision')).read_bytes(),
            bundle + ': missing or substituted provisioning profile.')
    profile = read_profile(embedded, bundle)
    require(validate_profile(profile, bundle, team, fingerprint) == profiles[bundle], error)
    signed = run('codesign', '-d', '--entitlements', '-', folder, error=error)
    validate_entitlements(plistlib.loads(signed), profile, bundle, team)


def inspect_ipa(ipa, work, team, fingerprint, profiles, version, number):
    unpack = work / 'unpacked'
    run('ditto', '-x', '-k', ipa, unpack, error='Cannot unpack exported IPA.')
    payload = unpack / 'Payload'
    phone = payload / 'App.app'
    watch = phone / 'Watch/MOVOWatch.app'
    require({p for p in payload.rglob('*.app')} == {phone, watch} and not any(payload.rglob('*.appex')),
            'Require App.app and embedded MOVOWatch.app only. Review provisioning for any new target.')
    for folder, bundle in [(phone, APP), (watch, WATCH)]:
        verify_bundle(folder, bundle, work, team, fingerprint, profiles, version, number)
    for idx, framework in enumerate(payload.rglob('*.framework')):
        error = 'Embedded framework has an invalid or different distribution signature.'
        run('codesign', '--verify', '--strict', framework, error=error)
        cert = work / ('framework-' + str(idx))
        run('codesign', '-d', '--extract-certificates', cert, framework, error=error)
        require(hashlib.sha1(Path(str(cert) + '0').read_bytes()).hexdigest().upper() == fingerprint, error)
    privacy = phone / 'PrivacyInfo.xcprivacy'
    require(plistlib.loads(privacy.read_bytes()) == plistlib.loads(Path('ios/App/App/PrivacyInfo.xcprivacy').read_bytes()),
            'Exported privacy manifest changed.')
    for sdk in ['Capacitor', 'Cordova']:
        manifest = phone / 'Frameworks' / (sdk + '.framework') / 'PrivacyInfo.xcprivacy'
        source = 'CapacitorCordova' if sdk == 'Cordova' else sdk
        expected = Path('node_modules/@capacitor/ios') / source / source / 'PrivacyInfo.xcprivacy'
        require(manifest.is_file() and plistlib.loads(manifest.read_bytes()) == plistlib.loads(expected.read_bytes()),
                sdk + ': verify the locked binary SDK privacy manifest.')
    assets = verify('build', phone / 'public')
    # Validate all policy-controlled media too, including files outside static/.
    bundled = phone / 'public'
    for target in bundled.rglob('*'):
        if target.is_file():
            relative = target.relative_to(bundled)
            require(not target.is_symlink() and (Path('build', relative).is_file() or
                    str(relative) in {'cordova.js', 'cordova_plugins.js'}), 'Unreviewed web resource in signed IPA.')
    for file in Path('build').rglob('*'):
        if file.is_file():
            target = phone / 'public' / file.relative_to('build')
            require(target.is_file() and target.read_bytes() == file.read_bytes(), 'Exported web asset mismatch.')
    return len(assets)


def evidence(ipa, out, env, versions, count):
    out.mkdir(mode=0o700)
    target = out / 'MOVO.ipa'
    shutil.copyfile(ipa, target)
    with target.open('rb') as binary:
        checksum = hashlib.sha256()
        for chunk in iter(lambda: binary.read(1024 * 1024), b''):
            checksum.update(chunk)
        digest = checksum.hexdigest()
    (out / 'MOVO.ipa.sha256').write_text(digest + '  MOVO.ipa\n')
    manifest = {
        'application': 'MOVO', 'bundleId': APP, 'watchBundleId': WATCH, 'version': env['VERSION'],
        'build': env['BUILD_NUMBER'], 'commit': env['GITHUB_SHA'], 'sha256': digest,
        'run': env['GITHUB_RUN_ID'], 'attempt': env['GITHUB_RUN_ATTEMPT'], 'toolchain': versions,
        'distribution': 'app-store-connect', 'signing': {
            'verified': [APP, WATCH], 'profiles': 'matched', 'entitlements': 'verified', 'appAttest': 'production'},
        'compliance': {'stage': 'apple build', 'records': 'not evaluated',
                       'assets': 'original-only passed', 'upload': 'not evaluated',
                       'privacyManifests': ['App', 'Capacitor', 'Cordova'], 'wearableContract': 'passed',
                       'submission': 'not evaluated'},
        'diagnostics': {'scheme': 'App', 'configuration': 'Release', 'verifiedWebEntrypointsAndChunks': count,
                        'tests': 'passed', 'dependencyAudit': 'passed'},
        'uploadRequested': env['UPLOAD_REQUESTED'] == 'true', 'deliveryResult': 'See workflow summary',
    }
    (out / 'manifest.json').write_text(json.dumps(manifest, indent=2) + '\n')
    return digest


def sign(temp):
    work = temp / 'movo-signing'
    env = os.environ
    number, version = env['BUILD_NUMBER'], env['VERSION']
    require(re.fullmatch(r'[1-9][0-9]{0,3}(?:\.(?:0|[1-9][0-9]?)){0,2}', number), 'Invalid Apple build number.')
    try:
        team, fingerprint, profiles = install(work)
        versions = tools()
        ipa = archive(temp / 'movo-native', work, team, profiles, number)
        count = inspect_ipa(ipa, work, team, fingerprint, profiles, version, number)
        digest = evidence(ipa, temp / 'movo-ipa', env, versions, count)
        with open(env['GITHUB_OUTPUT'], 'a') as output:
            print('sha256=' + digest, file=output)
    finally:
        cleanup(temp)


if __name__ == '__main__':
    os.umask(0o077)
    try:
        command = sys.argv[1]
        if command == 'tools':
            print(json.dumps(tools()))
        else:
            {'resolve': resolve, 'sign': sign, 'cleanup': cleanup}[command](Path(os.environ['RUNNER_TEMP']))
    except Held as exc:
        if os.getenv('GITHUB_STEP_SUMMARY'):
            with open(os.environ['GITHUB_STEP_SUMMARY'], 'a') as summary:
                print('**Release blocked** — ' + str(exc), file=summary)
        sys.exit('::error::' + str(exc))
    except Exception as exc:
        # Never print raw paths, subprocess arguments or data from private files.
        sys.exit('::error::Apple release step failed (' + type(exc).__name__ +
                 '). Inspect runner tools, native bundle layout and credential formats.')
