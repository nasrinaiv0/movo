"""Apple signing material stays in the disposable runner's private directories."""
import base64
import datetime
import hashlib
import json
import os
import plistlib
import re
import secrets
import shlex
import shutil
import subprocess
from pathlib import Path
from xml.parsers.expat import ExpatError

APP = 'com.nasrinai.movo'
WATCH = APP + '.watchkitapp'
WIDGET = APP + '.widgets'
GROUP = 'group.' + APP
COMBINED = 'iPhone + iPad + Duo + Apple Watch'
PHONE_ONLY = 'iPhone + iPad + Duo'
ATTEST = 'com.apple.developer.devicecheck.appattest-environment'
GROUPS = 'com.apple.security.application-groups'
PUBLIC_ENTITLEMENTS = frozenset({'application-identifier', 'com.apple.developer.team-identifier',
                                 'get-task-allow', 'beta-reports-active', 'keychain-access-groups', ATTEST, GROUPS})
PROFILE_KEYS = {APP: 'APPLE_APP_PROVISIONING_PROFILE_BASE64', WATCH: 'APPLE_WATCH_PROVISIONING_PROFILE_BASE64',
                WIDGET: 'APPLE_WIDGET_PROVISIONING_PROFILE_BASE64'}
CERT = 'APPLE_DISTRIBUTION_CERTIFICATE_BASE64'
PASSWORD = 'APPLE_DISTRIBUTION_CERTIFICATE_PASSWORD'
SECRET_NAMES = ['APPLE_TEAM_ID', CERT, PASSWORD, PROFILE_KEYS[APP], PROFILE_KEYS[WATCH]]
PROFILE_DIR = Path.home() / 'Library/Developer/Xcode/UserData/Provisioning Profiles'
UUID = r'[a-fA-F0-9]{8}(?:-[a-fA-F0-9]{4}){3}-[a-fA-F0-9]{12}'


class Held(Exception):
    """Only fixed messages and public configuration names may be printed."""


def require(ok, message):
    if not ok:
        raise Held(message)


def widgets_selected(env):
    """The owner's explicit choice for this build. A typo must never quietly leave the widgets out."""
    value = env.get('MOVO_INCLUDE_WIDGETS')
    require(value in (None, 'true', 'false'), 'Invalid Home Screen widgets option.')
    return value == 'true'


def ipa_bundles(target, widgets=False):
    require(target in (COMBINED, PHONE_ONLY), 'Invalid IPA build target.')
    require(isinstance(widgets, bool), 'Invalid Home Screen widgets option.')
    return ((APP, WATCH) if target == COMBINED else (APP,)) + ((WIDGET,) if widgets else ())


def target_name(bundle):
    names = {APP: ' (iPhone app)', WATCH: ' (Watch companion)', WIDGET: ' (Home Screen widgets)'}
    require(bundle in names, 'Unknown signing target.')
    return bundle + names[bundle]


def decode_dict(data, error):
    try:
        value = plistlib.loads(data)
    except (ValueError, TypeError, OverflowError, ExpatError, IndexError):
        raise Held(error) from None
    require(isinstance(value, dict), error)
    return value


def run(*command, error, data=None):
    # Never stream tool output or propagate subprocess exceptions (arguments
    # may include passwords). Xcode receives no raw secret environment.
    try:
        result = subprocess.run(command, input=data, capture_output=True)
    except (OSError, subprocess.SubprocessError):
        raise Held(error + ' Could not run the required tool.') from None
    if result.returncode:
        output = result.stdout + result.stderr
        if command[0] == 'xcodebuild' and b'MOVOWatch' in output and b'error:' in output:
            error += ' Check MOVOWatch build settings, watchOS and its profile.'
        raise Held(error)
    return result.stdout


def take_secrets(env, target=COMBINED, widgets=False):
    bundles = ipa_bundles(target, widgets)
    values = {k: env.pop(k, '') for k in [*SECRET_NAMES, PROFILE_KEYS[WIDGET]]}
    for bundle in PROFILE_KEYS.keys() - set(bundles):
        values.pop(PROFILE_KEYS[bundle])
    missing = [k for k, value in values.items() if not value.strip()]
    require(not missing, 'Missing GitHub secrets: ' + ', '.join(missing))
    require(re.fullmatch('[A-Z0-9]{10}', values['APPLE_TEAM_ID']), 'Invalid APPLE_TEAM_ID. Use the 10-character developer Team ID.')
    for key in [CERT, *(PROFILE_KEYS[b] for b in bundles)]:
        try:
            values[key] = base64.b64decode(''.join(values[key].split()), validate=True)
        except ValueError:
            raise Held('Invalid base64 in ' + key) from None
    return values


def read_profile(path, bundle):
    target = target_name(bundle)
    data = run('security', 'cms', '-D', '-i', path, error=target + ': invalid signed provisioning profile.')
    return decode_dict(data, target + ': cannot decode provisioning profile plist.')


def allows(grant, value):
    if isinstance(value, list):
        return all(allows(grant, item) for item in value)
    if isinstance(grant, list):
        return any(allows(item, value) for item in grant)
    if isinstance(grant, str) and isinstance(value, str) and grant.endswith('*'):
        return value.startswith(grant[:-1])
    return type(grant) is type(value) and grant == value


def validate_profile(p, bundle, team, fingerprint, grouped=False):
    label = target_name(bundle) + ': '
    require(isinstance(p, dict), label + 'invalid provisioning profile.')
    require(isinstance(p.get('UUID'), str) and re.fullmatch(UUID, p['UUID']), label + 'invalid profile UUID.')
    require(p.get('TeamIdentifier') == [team], label + 'profile does not match APPLE_TEAM_ID.')
    expiry = p.get('ExpirationDate')
    require(isinstance(expiry, datetime.datetime) and expiry.replace(tzinfo=datetime.timezone.utc) >
            datetime.datetime.now(datetime.timezone.utc), label + 'expired profile. Recheck Apple provisioning.')
    ent = p.get('Entitlements')
    require(isinstance(ent, dict), label + 'missing or invalid profile entitlements.')
    require('ProvisionedDevices' not in p, label + 'profile lists individual devices.')
    require(not p.get('ProvisionsAllDevices'), label + 'profile allows all devices.')
    require(ent.get('get-task-allow') is False, label + 'profile get-task-allow must be false.')
    require(ent.get('beta-reports-active') is True, label + 'profile beta-reports-active must be true.')
    require(ent.get('com.apple.developer.team-identifier') == team, label + 'profile team-identifier mismatch.')
    require(ent.get('application-identifier') == team + '.' + bundle, label + 'profile application-identifier mismatch.')
    certificates = p.get('DeveloperCertificates')
    require(isinstance(certificates, list) and all(isinstance(der, bytes) and der for der in certificates),
            label + 'invalid profile certificate list.')
    require(any(hashlib.sha1(der).hexdigest().upper() == fingerprint for der in certificates),
            label + 'profile does not include the signing certificate.')
    if bundle == APP:
        require(allows(ent.get(ATTEST), 'production'), label + 'profile does not allow production App Attest.')
    # Turning the group on in Apple Developer adds it to every later App profile, also for a build without widgets.
    # That build ignores it. A build with widgets needs exactly this group, and the Watch never uses it.
    if grouped and bundle != WATCH:
        require(ent.get(GROUPS) == [GROUP], label + 'profile does not share ' + GROUP
                + '. Select it under App Groups for this identifier.')
    return p['UUID']


def validate_entitlements(signed, profile, bundle, team, grouped=False):
    label = target_name(bundle) + ': '
    require(signed.get('application-identifier') == team + '.' + bundle, label + 'signed application-identifier mismatch.')
    require(signed.get('com.apple.developer.team-identifier') == team, label + 'signed team-identifier mismatch.')
    require(signed.get('get-task-allow', False) is False, label + 'signed get-task-allow must not enable debugging.')
    # Xcode may leave this out of an extension. It must never turn it off.
    require(signed.get('beta-reports-active', bundle == WIDGET) is True, label + 'signed beta-reports-active must be true.')
    if grouped and bundle != WATCH:
        require(signed.get(GROUPS) == [GROUP], label + 'signed App Group must be exactly ' + GROUP + '.')
    else:
        require(GROUPS not in signed, label + 'signed App Group without Home Screen widgets.')
    if bundle == APP:
        try:
            expected = decode_dict(Path('ios/App/App/AppAttest.entitlements').read_bytes(),
                                   label + 'invalid App Attest source plist.')
        except OSError:
            raise Held(label + 'cannot read App Attest source plist.') from None
        require(expected.get(ATTEST) == 'production', label + 'source must require production App Attest.')
        require(signed.get(ATTEST) == 'production', label + 'missing or changed signed production App Attest.')
        require(all(signed.get(k) == v for k, v in expected.items()), label + 'signed App Attest source mismatch.')
    grants = profile['Entitlements']
    for index, (key, value) in enumerate(signed.items(), start=1):
        # Never forward an arbitrary entitlement name (or its value) into a workflow command.
        name = key if key in PUBLIC_ENTITLEMENTS else '#' + str(index)
        require(key in grants, label + 'signed entitlement ' + name + ' is not granted by the profile.')
        require(allows(grants[key], value), label + 'signed entitlement ' + name + ' exceeds the profile grant.')


def install_identity(work, values):
    keychain = work / 'signing.keychain-db'
    password = secrets.token_hex(32)
    error = 'Temporary keychain setup failed. Check the hosted macOS runner.'
    current = shlex.split(run('security', 'list-keychains', '-d', 'user', error=error).decode())
    (work / 'original.json').write_text(json.dumps(current))
    run('security', 'create-keychain', '-p', password, keychain, error=error)
    run('security', 'set-keychain-settings', '-lut', '7200', keychain, error=error)
    run('security', 'unlock-keychain', '-p', password, keychain, error=error)
    run('security', 'list-keychains', '-d', 'user', '-s', keychain, *current, error=error)
    p12 = work / 'identity.p12'
    p12.write_bytes(values[CERT])
    run('security', 'import', p12, '-P', values[PASSWORD], '-f', 'pkcs12', '-k', keychain,
        '-T', '/usr/bin/codesign', '-T', '/usr/bin/security',
        error='Invalid distribution .p12 or password. Export the certificate with its private key.')
    p12.unlink()
    run('security', 'set-key-partition-list', '-S', 'apple-tool:,apple:,codesign:', '-s', '-k', password,
        keychain, error='Unlock the distribution private key. Check the .p12 export.')
    identities = run('security', 'find-identity', '-v', '-p', 'codesigning', keychain, error=error).decode()
    matches = re.findall(r'([A-F0-9]{40}) "Apple Distribution: [^"\n]+ \(([A-Z0-9]{10})\)"', identities)
    require(len(matches) == 1, 'Expected one valid Apple Distribution identity. Check expiry, certificate chain and private key.')
    fingerprint, team = matches[0]
    require(team == values['APPLE_TEAM_ID'], 'Distribution certificate does not match APPLE_TEAM_ID.')
    return fingerprint


DOWNLOAD = 'Download IPA only'
INTERNAL = 'TestFlight Internal Build'
PRODUCTION = 'App Store Production Build'


def distribution(env):
    mode = env.get('MOVO_DISTRIBUTION')
    require(mode in (DOWNLOAD, INTERNAL, PRODUCTION), 'Unknown Apple distribution audience.')
    require(env.get('UPLOAD_REQUESTED') == ('false' if mode == DOWNLOAD else 'true'),
            'Apple distribution does not match the delivery request.')
    return mode


def export_options(team, fingerprint, profiles, mode):
    require(mode in (DOWNLOAD, INTERNAL, PRODUCTION), 'Unknown Apple distribution audience.')
    # Xcode marks the build during export. The next job can only transport the
    # verified bytes, so setting a tester group at upload time would be too late.
    return dict(method='app-store-connect', destination='export', signingStyle='manual',
                teamID=team, signingCertificate=fingerprint, provisioningProfiles=profiles,
                testFlightInternalTestingOnly=mode == INTERNAL,
                manageAppVersionAndBuildNumber=False, uploadSymbols=False)


def install(work, target=COMBINED, widgets=False):
    mode = distribution(os.environ)
    values = take_secrets(os.environ, target, widgets)
    work.mkdir(mode=0o700)
    team = values['APPLE_TEAM_ID']
    fingerprint = install_identity(work, values)
    profiles = {}
    PROFILE_DIR.mkdir(parents=True, exist_ok=True)
    for bundle in ipa_bundles(target, widgets):
        key = PROFILE_KEYS[bundle]
        source = work / (bundle + '.mobileprovision')
        source.write_bytes(values[key])
        uuid = validate_profile(read_profile(source, bundle), bundle, team, fingerprint, widgets)
        destination = PROFILE_DIR / (uuid + '.mobileprovision')
        require(not destination.exists(), bundle + ': conflicting profile already installed.')
        (work / (uuid + '.installed')).touch()
        with destination.open('xb') as installed:
            installed.write(values[key])
        profiles[bundle] = uuid
    options = export_options(team, fingerprint, profiles, mode)
    (work / 'ExportOptions.plist').write_bytes(plistlib.dumps(options))
    return team, fingerprint, profiles


def cleanup(temp):
    work = temp / 'movo-signing'
    failures = []
    try:
        (temp / 'movo-provision.json').unlink(missing_ok=True)
    except OSError:
        failures.append('provisioning inventory')
    if work.exists():
        for marker in work.glob('*.installed'):
            if re.fullmatch(UUID, marker.stem):
                try:
                    (PROFILE_DIR / (marker.stem + '.mobileprovision')).unlink(missing_ok=True)
                except OSError:
                    failures.append('profile')
        original = work / 'original.json'
        keychain = work / 'signing.keychain-db'
        if original.exists():
            try:
                run('security', 'list-keychains', '-d', 'user', '-s', *json.loads(original.read_text()),
                    error='Cannot restore keychain list.')
            except (Held, OSError, ValueError):
                failures.append('search list')
        if keychain.exists():
            try:
                run('security', 'delete-keychain', keychain, error='Cannot delete signing keychain.')
            except (Held, OSError):
                failures.append('keychain')
    for folder in [temp / 'movo-delivery', work, temp / 'movo-native', *temp.glob('movo-key-*'), *temp.glob('movo-cert-*')]:
        if folder.exists():
            try:
                shutil.rmtree(folder)
            except OSError:
                failures.append('temporary files')
    require(not failures, 'Credential cleanup failed. Discard runner. Check ' + ', '.join(failures))
