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

APP = 'com.nasrinai.movo'
WATCH = APP + '.watchkitapp'
ATTEST = 'com.apple.developer.devicecheck.appattest-environment'
PROFILE_KEYS = {APP: 'APPLE_APP_PROVISIONING_PROFILE_BASE64', WATCH: 'APPLE_WATCH_PROVISIONING_PROFILE_BASE64'}
CERT = 'APPLE_DISTRIBUTION_CERTIFICATE_BASE64'
PASSWORD = 'APPLE_DISTRIBUTION_CERTIFICATE_PASSWORD'
SECRET_NAMES = ['APPLE_TEAM_ID', CERT, PASSWORD, *PROFILE_KEYS.values()]
PROFILE_DIR = Path.home() / 'Library/Developer/Xcode/UserData/Provisioning Profiles'
UUID = r'[a-fA-F0-9]{8}(?:-[a-fA-F0-9]{4}){3}-[a-fA-F0-9]{12}'


class Held(Exception):
    """Only fixed messages and public configuration names may be printed."""


def require(ok, message):
    if not ok:
        raise Held(message)


def run(*command, error, data=None):
    # Never stream tool output or propagate subprocess exceptions (arguments
    # may include passwords). Xcode receives no raw secret environment.
    result = subprocess.run(command, input=data, capture_output=True)
    if result.returncode:
        output = result.stdout + result.stderr
        if b'MOVOWatch' in output and b'error:' in output:
            error += ' Check MOVOWatch build settings, watchOS and its profile.'
        raise Held(error)
    return result.stdout


def take_secrets(env):
    values = {k: env.pop(k, '') for k in SECRET_NAMES}
    missing = [k for k, value in values.items() if not value.strip()]
    require(not missing, 'Missing GitHub secrets: ' + ', '.join(missing))
    require(re.fullmatch('[A-Z0-9]{10}', values['APPLE_TEAM_ID']), 'Invalid APPLE_TEAM_ID. Use the 10-character developer Team ID.')
    for key in [CERT, *PROFILE_KEYS.values()]:
        try:
            values[key] = base64.b64decode(''.join(values[key].split()), validate=True)
        except ValueError:
            raise Held('Invalid base64 in ' + key) from None
    return values


def read_profile(path, bundle):
    data = run('security', 'cms', '-D', '-i', path, error=bundle + ': invalid signed provisioning profile.')
    try:
        return plistlib.loads(data)
    except ValueError:
        raise Held(bundle + ': cannot decode provisioning profile.') from None


def allows(grant, value):
    if isinstance(value, list):
        return all(allows(grant, item) for item in value)
    if isinstance(grant, list):
        return any(allows(item, value) for item in grant)
    if isinstance(grant, str) and isinstance(value, str) and grant.endswith('*'):
        return value.startswith(grant[:-1])
    return type(grant) is type(value) and grant == value


def validate_profile(p, bundle, team, fingerprint):
    label = bundle + ': '
    require(re.fullmatch(UUID, p.get('UUID', '')), label + 'invalid profile UUID.')
    require(p.get('TeamIdentifier') == [team], label + 'profile does not match APPLE_TEAM_ID.')
    expiry = p.get('ExpirationDate')
    require(isinstance(expiry, datetime.datetime) and expiry.replace(tzinfo=datetime.timezone.utc) >
            datetime.datetime.now(datetime.timezone.utc), label + 'expired profile. Recheck Apple provisioning.')
    ent = p.get('Entitlements', {})
    require('ProvisionedDevices' not in p and not p.get('ProvisionsAllDevices') and
            ent.get('get-task-allow') is False and ent.get('beta-reports-active') is True,
            label + 'use an App Store Connect distribution profile.')
    require(ent.get('com.apple.developer.team-identifier') == team and
            ent.get('application-identifier') == team + '.' + bundle, label + 'wrong profile App ID or team.')
    require(any(hashlib.sha1(der).hexdigest().upper() == fingerprint for der in p.get('DeveloperCertificates', [])),
            label + 'regenerate profile with the imported distribution certificate.')
    if bundle == APP:
        require(allows(ent.get(ATTEST), 'production'), label + 'enable production App Attest and regenerate profile.')
    return p['UUID']


def validate_entitlements(signed, profile, bundle, team):
    label = bundle + ': '
    require(signed.get('application-identifier') == team + '.' + bundle and
            signed.get('com.apple.developer.team-identifier') == team, label + 'signed identity mismatch.')
    require(not signed.get('get-task-allow') and signed.get('beta-reports-active') is True,
            label + 'invalid App Store entitlements.')
    for key, value in signed.items():
        require(allows(profile['Entitlements'].get(key), value), label + 'entitlement outside the selected profile.')
    if bundle == APP:
        expected = plistlib.loads(Path('ios/App/App/AppAttest.entitlements').read_bytes())
        require(expected.get(ATTEST) == 'production' and all(signed.get(k) == v for k, v in expected.items()),
                'Missing or changed production App Attest entitlements.')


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


def install(work):
    values = take_secrets(os.environ)
    work.mkdir(mode=0o700)
    team = values['APPLE_TEAM_ID']
    fingerprint = install_identity(work, values)
    profiles = {}
    PROFILE_DIR.mkdir(parents=True, exist_ok=True)
    for bundle, key in PROFILE_KEYS.items():
        source = work / (bundle + '.mobileprovision')
        source.write_bytes(values[key])
        uuid = validate_profile(read_profile(source, bundle), bundle, team, fingerprint)
        destination = PROFILE_DIR / (uuid + '.mobileprovision')
        require(not destination.exists(), bundle + ': conflicting profile already installed.')
        (work / (uuid + '.installed')).touch()
        with destination.open('xb') as target:
            target.write(values[key])
        profiles[bundle] = uuid
    options = dict(method='app-store-connect', destination='export', signingStyle='manual',
                   teamID=team, signingCertificate=fingerprint, provisioningProfiles=profiles,
                   manageAppVersionAndBuildNumber=False, uploadSymbols=False)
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
