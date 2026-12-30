"""Build a device archive and publish evidence only after verifying the exported bytes."""
import hashlib
import json
import os
import plistlib
import re
import shutil
import subprocess
import sys
import tempfile
import time
import zipfile
from pathlib import Path

from intent_metadata import check_intents
from signing import (APP, WATCH, WIDGET, GROUP, COMBINED, Held, cleanup, decode_dict, install, ipa_bundles,
                     read_profile, require, run, target_name, validate_entitlements, validate_profile,
                     widgets_selected, distribution, INTERNAL, PRODUCTION, DOWNLOAD)

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import ios_toolchain
from verify_ios_web_bundle import verify

PROJECT = Path('ios/App/App.xcodeproj')
NOTICE_SOURCE = Path('public/third-party-notices.txt')
WIDGET_PATH = 'PlugIns/MOVOWidgets.appex'
WIDGET_ART = Path('src/assets/widget')
XCODE = ['xcodebuild', '-project', PROJECT, '-scheme', 'App', '-configuration', 'Release',
         '-destination', 'generic/platform=iOS', '-onlyUsePackageVersionsFromResolvedFile']


def tools(target=COMBINED):
    platforms = ('iphoneos', 'watchos') if WATCH in ipa_bundles(target) else ('iphoneos',)
    error = f'Select stable Xcode {ios_toolchain.VERSION} ({ios_toolchain.BUILD}) with matching device SDKs.'
    xcode = run('xcodebuild', '-version', error=error).decode().strip()
    require(ios_toolchain.matches_xcode(xcode), error)
    versions = {'xcode': ios_toolchain.VERSION, 'xcodeBuild': ios_toolchain.BUILD}
    for platform in platforms:
        versions[platform] = run('xcrun', '--sdk', platform, '--show-sdk-version', error=error).decode().strip()
        require(versions[platform] == ios_toolchain.VERSION, f'{platform}: ' + error)
    return versions


def require_internal_export_tool():
    # Unknown export plist keys can be ignored. Confirm this Xcode knows the
    # audience restriction before creating an internal-only archive.
    help_text = subprocess.run(['xcodebuild', '-help'], stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
                               timeout=60, text=True)
    require(help_text.returncode == 0 and 'testFlightInternalTestingOnly' in help_text.stdout,
            'Selected Xcode must support TestFlight Internal Only exports.')


def verify_export(options, internal_only):
    require(options.get('method') == 'app-store-connect' and options.get('destination') == 'export'
            and options.get('testFlightInternalTestingOnly') is internal_only,
            'Xcode distribution or TestFlight audience mismatch.')
    return internal_only


# Only a transport error for the pinned public package can justify retrying.
# Never repeat signing, exporting, validation or delivery on a runner.
SWIFT_NETWORK_ERROR = re.compile(
    r"failed downloading 'https://github\.com/ionic-team/capacitor-swift-pm/releases/download/"
    r"8\.6\.0/(Capacitor|Cordova)\.xcframework\.zip' which is required by binary target '\1': "
    r"(?:Could not connect to the server|The request timed out|The network connection was lost)\.?"
)


def xcode_preflight(*args):
    resolving = args[:1] == ('-resolvePackageDependencies',) and '-onlyUsePackageVersionsFromResolvedFile' in args
    unsigned = args[-3:] == ('CODE_SIGNING_ALLOWED=NO', 'CODE_SIGNING_REQUIRED=NO', 'build')
    require((resolving or unsigned) and 'archive' not in args and '-exportArchive' not in args,
            'Expected pinned package resolution or unsigned build.')
    command = ['xcodebuild', *args]

    def execute():
        return subprocess.run(command, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)

    result = execute()
    marker = 'xcodebuild: error: Could not resolve package dependencies:'
    if result.returncode and marker in result.stdout:
        diagnostics = result.stdout.rsplit(marker, 1)[1]
        failures = [line.strip() for line in diagnostics.splitlines() if line.strip() not in ('', 'fatalError')]
        if failures and all(SWIFT_NETWORK_ERROR.fullmatch(line) for line in failures):
            print('Pinned Swift package download interrupted. Retrying the same preflight once.')
            time.sleep(10)
            return execute()
    return result


def resolve(temp):
    native = temp / 'movo-native'
    verify('build', native / 'ios/App/App/public')
    privacy = plistlib.loads((native / 'ios/App/App/PrivacyInfo.xcprivacy').read_bytes())
    require(any(item.get('NSPrivacyAccessedAPIType') == 'NSPrivacyAccessedAPICategoryUserDefaults'
                and 'CA92.1' in item.get('NSPrivacyAccessedAPITypeReasons', [])
                for item in privacy.get('NSPrivacyAccessedAPITypes', [])), 'Check Preferences privacy manifest.')
    result = xcode_preflight('-resolvePackageDependencies', '-project', native / PROJECT, '-scheme', 'App',
                             '-onlyUsePackageVersionsFromResolvedFile', '-derivedDataPath', native / 'DerivedData')
    require(result.returncode == 0, 'Cannot resolve pinned Swift packages. Verify the App scheme, network and Capacitor pin.')


def archive(native, work, team, profiles, number, target=COMBINED, widgets=False):
    selected = ipa_bundles(target, widgets)
    require(set(profiles) == set(selected) and all(profiles.values()), 'Profile selection differs from the IPA target.')
    archive_path = work / 'MOVO.xcarchive'
    args = [native / PROJECT if arg == PROJECT else arg for arg in XCODE]
    profile_args = ['MOVO_APP_PROFILE=' + profiles[APP]]
    if WATCH in selected:
        profile_args.append('MOVO_WATCH_PROFILE=' + profiles[WATCH])
    if widgets:
        profile_args.append('MOVO_WIDGET_PROFILE=' + profiles[WIDGET])
    run(*args, '-derivedDataPath', native / 'DerivedData', '-archivePath', archive_path,
        'MOVO_TEAM=' + team, 'MOVO_BUILD=' + number, *profile_args, 'archive',
        error='Archive failed. Check exact-main native compilation, distribution signing and App Attest.')
    check_intents(archive_path / 'Products/Applications/App.app', compiled=True)
    run('xcodebuild', '-exportArchive', '-archivePath', archive_path, '-exportPath', work / 'export',
        '-exportOptionsPlist', work / 'ExportOptions.plist',
        error='App Store export failed for ' + target + '. Check profiles, certificate, icons and entitlements.')
    ipas = list((work / 'export').glob('*.ipa'))
    require(len(ipas) == 1 and ipas[0].stat().st_size > 0, 'Expected exactly one exported App Store IPA.')
    return ipas[0]


def check_companion(info):
    require(info.get('WKCompanionAppBundleIdentifier') == APP and info.get('WKApplication') is True
            and info.get('WKRunsIndependentlyOfCompanionApp', False) is False
            and info.get('WKWatchOnly', False) is False,
            'MOVOWatch must be the companion for MOVO on iPhone.')


def check_info(info, bundle, version, number):
    watch = bundle == WATCH
    require(info.get('CFBundleIdentifier') == bundle and info.get('CFBundleDisplayName') == 'MOVO'
            and info.get('CFBundlePackageType') == ('XPC!' if bundle == WIDGET else 'APPL'),
            bundle + ': incorrect exported app identity.')
    require(info.get('CFBundleShortVersionString') == version and info.get('CFBundleVersion') == number,
            bundle + ': build or marketing version mismatch.')
    platform = 'watchos' if watch else 'iphoneos'
    require(ios_toolchain.matches_product(info, platform),
            f'{bundle}: expected Xcode {ios_toolchain.BUILD} and {platform}{ios_toolchain.VERSION}.')
    require(info.get('DTPlatformName') == platform and
            info.get('CFBundleSupportedPlatforms') == (['WatchOS'] if watch else ['iPhoneOS']),
            bundle + ': simulator or wrong device platform.')
    if watch:
        check_companion(info)
    if bundle == WIDGET:
        require(info.get('NSExtension', {}).get('NSExtensionPointIdentifier') == 'com.apple.widgetkit-extension',
                bundle + ': expected a WidgetKit extension.')


def check_sharing(info, extension=None):
    """The app and its widgets name the same signed group. Without widgets the app names none."""
    if extension is None:
        require('MOVOSharedSuite' not in info and 'NSSupportsLiveActivities' not in info,
                'App.app is set up for Home Screen widgets that this build does not include.')
        return
    require(info.get('MOVOSharedSuite') == extension.get('MOVOSharedSuite') == GROUP
            and info.get('NSSupportsLiveActivities') is True,
            'App.app and its Home Screen widgets must share ' + GROUP + '.')


def verify_widgets(phone):
    """The whole extension and the part of the app that feeds it, in unsigned products and signed exports alike."""
    folder = phone / WIDGET_PATH
    check_sharing(*(plistlib.loads((path / 'Info.plist').read_bytes()) for path in (phone, folder)))
    binary = folder / 'MOVOWidgets'
    require(binary.is_file() and not binary.is_symlink() and binary.stat().st_size > 0, 'Missing widget executable.')
    require(b'MovoWidgetsPlugin' in (phone / 'App').read_bytes(), 'App.app cannot send cards to its Home Screen widgets.')
    source = Path('ios/App/MOVOWidgets/PrivacyInfo.xcprivacy')
    require(plistlib.loads((folder / source.name).read_bytes()) == plistlib.loads(source.read_bytes()),
            'Changed widget privacy manifest.')
    art = {path.name: path.read_bytes() for path in WIDGET_ART.glob('atlas_*.webp')}
    require(len(art) == 12 and {path.name: path.read_bytes() for path in folder.glob('*.webp')} == art,
            'Changed widget artwork.')
    require(len(list(folder.glob('*.lproj/Localizable.strings'))) == 12, 'Missing widget translations.')


def verify_signature(folder, target, work, fingerprint, *, deep):
    flags = ('--deep', '--strict', '--verbose=2') if deep else ('--strict',)
    run('codesign', '--verify', *flags, folder, error=target + ': strict code signature verification failed.')
    # codesign takes an optional prefix on the option itself. A separate
    # argument can be interpreted as another code object to inspect.
    with tempfile.TemporaryDirectory(dir=work) as private:
        prefix = Path(private) / 'signer'
        run('codesign', '-d', '--extract-certificates=' + str(prefix), folder,
            error=target + ': signing certificate extraction failed.')
        leaf = prefix.with_name('signer0')
        require(not leaf.is_symlink() and leaf.is_file(), target + ': missing signing leaf certificate.')
        try:
            der = leaf.read_bytes()
        except OSError:
            raise Held(target + ': cannot read signing leaf certificate.') from None
        require(der, target + ': empty signing leaf certificate.')
        require(hashlib.sha1(der).hexdigest().upper() == fingerprint,
                target + ': signing leaf certificate does not match the selected Apple Distribution identity.')


def read_signed_entitlements(folder, target):
    # The default display format on current macOS is a human-readable tree.
    # Request the signed XML explicitly. Never substitute profile grants.
    signed = run('codesign', '-d', '--entitlements', '-', '--xml', folder,
                 error=target + ': signed entitlements extraction failed.')
    require(signed.strip(), target + ': empty signed entitlements.')
    return decode_dict(signed, target + ': invalid signed entitlements plist.')


def verify_bundle(folder, bundle, work, team, fingerprint, profiles, version, number):
    target = target_name(bundle)
    info = plistlib.loads((folder / 'Info.plist').read_bytes())
    check_info(info, bundle, version, number)
    require(bundle == WIDGET or (folder / 'Assets.car').is_file(), bundle + ': missing compiled assets.')
    verify_signature(folder, target, work, fingerprint, deep=True)
    embedded = folder / 'embedded.mobileprovision'
    selected = work / (bundle + '.mobileprovision')
    require(not embedded.is_symlink() and embedded.is_file(), target + ': missing embedded provisioning profile.')
    require(not selected.is_symlink() and selected.is_file(), target + ': missing selected provisioning profile.')
    try:
        require(embedded.read_bytes() == selected.read_bytes(),
                target + ': embedded provisioning profile differs from the selected profile.')
    except OSError:
        raise Held(target + ': cannot read provisioning profiles for comparison.') from None
    profile = read_profile(embedded, bundle)
    grouped = WIDGET in profiles
    require(validate_profile(profile, bundle, team, fingerprint, grouped) == profiles.get(bundle),
            target + ': embedded profile UUID does not match the selected profile.')
    claims = read_signed_entitlements(folder, target)
    validate_entitlements(claims, profile, bundle, team, grouped)


def app_paths(phone, target, widgets=False):
    """Require the selected payload independently of the provisioned profiles."""
    payload = phone.parent
    watch = phone / 'Watch/MOVOWatch.app'
    paired = WATCH in ipa_bundles(target)
    apps = [(watch, WATCH), (phone, APP)] if paired else [(phone, APP)]
    extensions = [(phone / WIDGET_PATH, WIDGET)] if widgets else []
    message = ('Require App.app and embedded MOVOWatch.app only.' if paired else
               'Require App.app only, without Watch content.')
    require({p for p in payload.rglob('*.app')} == {p for p, _ in apps} and
            all(p.is_dir() and not p.is_symlink() for p, _ in apps + extensions)
            and {p for p in payload.rglob('*.appex')} == {p for p, _ in extensions},
            message + (' Include only the MOVOWidgets.appex extension.' if widgets else '')
            + ' Review provisioning for any new target.')
    if not paired:
        require(not (phone / 'Watch').exists() and not (phone / 'Watch').is_symlink()
                and not any(payload.parent.glob('WatchKitSupport*')), message)
    # Nested code first: see inspect_ipa.
    return extensions + apps


def inspect_ipa(ipa, work, team, fingerprint, profiles, version, number, target=COMBINED, widgets=False):
    unpack = work / 'unpacked'
    run('ditto', '-x', '-k', ipa, unpack, error='Cannot unpack exported IPA.')
    payload = unpack / 'Payload'
    phone = payload / 'App.app'
    watch = phone / 'Watch/MOVOWatch.app'
    apps = app_paths(phone, target, widgets)
    require(set(profiles) == set(ipa_bundles(target, widgets)), 'Unexpected provisioning profiles for the selected IPA.')
    # Check nested code first. Otherwise the phone's deep verification can
    # hide a failure in its companion or a framework. Keep both deep checks.
    for idx, framework in enumerate(sorted(payload.rglob('*.framework')), start=1):
        owner = WATCH if watch in framework.parents else APP
        name = framework.name if framework.name in {'Capacitor.framework', 'Cordova.framework'} else str(idx)
        verify_signature(framework, target_name(owner) + ' embedded framework ' + name, work, fingerprint, deep=False)
    for folder, bundle in apps:
        verify_bundle(folder, bundle, work, team, fingerprint, profiles, version, number)
    if widgets:
        verify_widgets(phone)
    return verify_resources(phone)


def verify_resources(phone):
    """Compare both unsigned Release products and exported apps with the same reviewed inputs."""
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
    for asset in bundled.rglob('*'):
        if asset.is_file():
            relative = asset.relative_to(bundled)
            require(not asset.is_symlink() and (Path('build', relative).is_file() or
                    str(relative) in {'cordova.js', 'cordova_plugins.js'}), 'Unreviewed web resource in App.app.')
    for file in Path('build').rglob('*'):
        if file.is_file():
            asset = bundled / file.relative_to('build')
            require(asset.is_file() and asset.read_bytes() == file.read_bytes(), 'Exported web asset mismatch.')
    return len(assets)


def check_disclosures(info, read, notices_sha256):
    """Run the same checks on the unsigned Release product, signed export and downloaded IPA."""
    source = plistlib.loads(Path('ios/App/App/Info.plist').read_bytes())
    for key in ('NSCameraUsageDescription', 'NSMicrophoneUsageDescription', 'NSFaceIDUsageDescription',
                'NSPhotoLibraryUsageDescription', 'NSPhotoLibraryAddUsageDescription'):
        require(info.get(key) and info[key] == source.get(key), 'Check privacy usage key ' + key + '.')
    # No automatic exemption or export answer. Match the reviewed source
    # exactly and defer unresolved questions to App Store Connect.
    for key in ('NSAppTransportSecurity', 'ITSAppUsesNonExemptEncryption', 'ITSEncryptionExportComplianceCode'):
        require(info.get(key) == source.get(key), 'Unexpected security or encryption declaration: ' + key)
    require(not info.get('NSAppTransportSecurity', {}).get('NSAllowsArbitraryLoads'),
            'Transport security must remain enabled.')
    require(decode_dict(read('PrivacyInfo.xcprivacy'), 'Invalid signed privacy manifest.') ==
            plistlib.loads(Path('ios/App/App/PrivacyInfo.xcprivacy').read_bytes()), 'Changed privacy manifest.')
    policy = json.loads(read('public/app-store-assets.json'))
    require(policy.get('policy') == 'original-only' and policy.get('approvedByApple') is False,
            'Expected original-only assets.')
    for name in ('privacy.html', 'terms.html', 'account-deletion.html', 'support.html'):
        require(read('public/'+name) == Path('public',name).read_bytes(),
                'Changed packaged policy: ' + name)
    # The locked optional packages installed on macOS differ from those
    # used to generate the example in Git. Compare to the signing job.
    notices = read('public/third-party-notices.txt')
    require(len(notices) >= 1000 and hashlib.sha256(notices).hexdigest() == notices_sha256,
            'Missing or changed license notices in the verified build.')


def check_primary_icons(info, archive, phone):
    """Check the device renditions emitted by the pinned Xcode AppIcon catalog."""
    for key, stem, suffix, device in (
            ('CFBundleIcons', 'AppIcon60x60', '@2x.png', 'iPhone'),
            ('CFBundleIcons~ipad', 'AppIcon76x76', '@2x~ipad.png', 'iPad')):
        icons = info.get(key)
        primary = icons.get('CFBundlePrimaryIcon') if isinstance(icons, dict) else None
        files = primary.get('CFBundleIconFiles') if isinstance(primary, dict) else None
        message = f'Missing or invalid MOVO primary app icon for {device}.'
        require(isinstance(files, list) and stem in files and primary.get('CFBundleIconName') == 'AppIcon', message)
        try:
            icon = archive.getinfo(phone + stem + suffix)
        except KeyError:
            raise Held(message) from None
        require(32 < icon.file_size <= 4 * 1024 * 1024 and archive.read(icon).startswith(b'\x89PNG\r\n\x1a\n'), message)


def check_delivery_payload(ipa, target, version, number, notices_sha256, widgets=False):
    """Read the signed ZIP in place. Never unpack, re-sign or rewrite it during delivery."""
    phone = 'Payload/App.app/'
    watch = phone + 'Watch/MOVOWatch.app/'
    with zipfile.ZipFile(ipa) as archive:
        members = archive.namelist()
        require(len(members) == len(set(members)), 'Ambiguous IPA entries.')
        bundled = set(members)

        def read(name):
            require(name in bundled and archive.getinfo(name).file_size <= 4 * 1024 * 1024,
                    'Missing or invalid signed disclosure or metadata.')
            return archive.read(name)

        info = decode_dict(read(phone + 'Info.plist'), 'Invalid iPhone Info.plist.')
        check_info(info, APP, version, number)
        check_primary_icons(info, archive, phone)
        if WATCH in ipa_bundles(target):
            check_info(decode_dict(read(watch + 'Info.plist'), 'Invalid Watch Info.plist.'), WATCH, version, number)
        else:
            require(not any(name.startswith(phone+'Watch/') for name in bundled), 'Unexpected Watch payload.')
        extension = None
        if widgets:
            extension = decode_dict(read(phone + WIDGET_PATH + '/Info.plist'), 'Invalid widget Info.plist.')
            check_info(extension, WIDGET, version, number)
        require({part for name in bundled for part in [name.split('.appex/')[0]] if '.appex/' in name}
                == ({(phone + WIDGET_PATH).removesuffix('.appex')} if widgets else set()), 'Unexpected app extension.')
        check_sharing(info, extension)
        check_disclosures(info, lambda name: read(phone + name), notices_sha256)
        if 'ITSAppUsesNonExemptEncryption' not in info:
            print('No bundled export declaration. Check for encryption questions in App Store Connect after processing.')


def file_sha256(path):
    checksum = hashlib.sha256()
    with path.open('rb') as binary:
        for chunk in iter(lambda: binary.read(1024 * 1024), b''):
            checksum.update(chunk)
    return checksum.hexdigest()


def verify_delivery(temp):
    env = os.environ
    mode = distribution(env)
    ipa = temp / 'movo-ipa/MOVO.ipa'
    require(mode != DOWNLOAD and ipa.is_file() and not ipa.is_symlink(),
            'Expected the original signed delivery artifact.')
    require(file_sha256(ipa) == env.get('VERIFIED_SHA256'), 'Downloaded IPA differs from the verified build.')
    receipt = ipa.with_name('manifest.json')
    require(receipt.is_file() and not receipt.is_symlink(), 'Missing build manifest.')
    manifest = json.loads(receipt.read_bytes())
    require(manifest.get('sha256') == env['VERIFIED_SHA256'] and manifest.get('distributionMode') == mode
            and manifest.get('distribution') == 'app-store-connect' and manifest.get('uploadRequested') is True
            and manifest.get('testFlightInternalTestingOnly') is (mode == INTERNAL),
            'Verified export does not match the requested audience.')
    widgets = widgets_selected(env)
    require(manifest.get('widgetBundleId') == (WIDGET if widgets else None),
            'The verified build does not match the Home Screen widgets option.')
    check_delivery_payload(ipa, env['MOVO_BUILD_TARGET'], env['VERSION'], env['BUILD_NUMBER'],
                           manifest.get('compliance', {}).get('licenseNoticesSha256'), widgets)


def evidence(ipa, out, env, versions, count, *, internal_only=False):
    mode = distribution(env)
    require(internal_only is (mode == INTERNAL), 'Export audience does not match delivery request.')
    build_target = env.get('MOVO_BUILD_TARGET', COMBINED)
    bundles = ipa_bundles(build_target, widgets_selected(env))
    out.mkdir(mode=0o700)
    target = out / 'MOVO.ipa'
    shutil.copyfile(ipa, target)
    digest = file_sha256(target)
    (out / 'MOVO.ipa.sha256').write_text(digest + '  MOVO.ipa\n')
    manifest = {
        'application': 'MOVO', 'bundleId': APP, 'buildTarget': build_target, 'version': env['VERSION'],
        **({'watchBundleId': WATCH} if WATCH in bundles else {}),
        **({'widgetBundleId': WIDGET, 'appGroup': GROUP} if WIDGET in bundles else {}),
        'build': env['BUILD_NUMBER'], 'commit': env['GITHUB_SHA'], 'sha256': digest,
        'run': env['GITHUB_RUN_ID'], 'attempt': env['GITHUB_RUN_ATTEMPT'], 'toolchain': versions,
        'distribution': 'app-store-connect', 'distributionMode': mode,
        'testFlightInternalTestingOnly': internal_only, 'signing': {
            'verified': list(bundles), 'profiles': 'matched', 'entitlements': 'verified', 'appAttest': 'production'},
        'compliance': {'stage': 'apple build', 'records': 'upload preflight passed' if mode == PRODUCTION else 'not evaluated',
                       'internalOnlyExport': 'confirmed' if internal_only else 'not requested',
                       'licenseNoticesSha256': file_sha256(NOTICE_SOURCE),
                       'assets': 'original-only passed', 'upload': 'not evaluated',
                       'privacyManifests': ['App', 'Capacitor', 'Cordova'] + ['MOVOWidgets'] * (WIDGET in bundles),
                       'wearableContract': 'passed',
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
        target = env.get('MOVO_BUILD_TARGET', COMBINED)
        widgets = widgets_selected(env)
        team, fingerprint, profiles = install(work, target, widgets)
        versions = tools(target)
        mode = distribution(env)
        internal_only = mode == INTERNAL
        verify_export(plistlib.loads((work / 'ExportOptions.plist').read_bytes()), internal_only)
        ipa = archive(temp / 'movo-native', work, team, profiles, number, target, widgets)
        receipt = work / 'export/ExportOptions.plist'
        if receipt.exists():
            # Xcode may omit a default-false key from its output receipt.
            require(plistlib.loads(receipt.read_bytes()).get('testFlightInternalTestingOnly', False) is internal_only,
                    'Xcode export receipt does not match the selected distribution audience.')
        count = inspect_ipa(ipa, work, team, fingerprint, profiles, version, number, target, widgets)
        if mode != DOWNLOAD:
            check_delivery_payload(ipa, target, version, number, file_sha256(NOTICE_SOURCE), widgets)
        digest = evidence(ipa, temp / 'movo-ipa', env, versions, count, internal_only=internal_only)
        with open(env['GITHUB_OUTPUT'], 'a') as output:
            print('sha256=' + digest, file=output)
    finally:
        cleanup(temp)


if __name__ == '__main__':
    os.umask(0o077)
    try:
        command = sys.argv[1]
        if command == 'tools':
            if os.getenv('UPLOAD_REQUESTED') == 'true':
                require_internal_export_tool()
            print(json.dumps(tools(os.environ.get('MOVO_BUILD_TARGET', COMBINED))))
        else:
            {'resolve': resolve, 'sign': sign, 'verify-delivery': verify_delivery, 'cleanup': cleanup}[command](Path(os.environ['RUNNER_TEMP']))
    except Held as exc:
        if os.getenv('GITHUB_STEP_SUMMARY'):
            with open(os.environ['GITHUB_STEP_SUMMARY'], 'a') as summary:
                print('**Release blocked** — ' + str(exc), file=summary)
        sys.exit('::error::' + str(exc))
    except Exception as exc:
        # Never print raw paths, subprocess arguments or data from private files.
        sys.exit('::error::Apple release step failed (' + type(exc).__name__ +
                 '). Inspect runner tools, native bundle layout and credential formats.')
