"""No Apple credentials, network calls, macOS tools or real signing in these tests."""
import base64
import datetime
import hashlib
import json
import os
import plistlib
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import release
import signing
from signing import APP, WATCH, ATTEST, Held
from summary import summary

TEAM = '0123456789'
UUID = '12345678-0000-0000-0000-000000000000'
LEAF = b'synthetic distribution certificate'
FINGERPRINT = hashlib.sha1(LEAF).hexdigest().upper()


def profile(bundle):
    return {
        'UUID': UUID, 'TeamIdentifier': [TEAM], 'DeveloperCertificates': [LEAF],
        'ExpirationDate': datetime.datetime.now(datetime.timezone.utc) + datetime.timedelta(days=3),
        'Entitlements': {'application-identifier': TEAM + '.' + bundle, 'beta-reports-active': True,
                         'com.apple.developer.team-identifier': TEAM, 'get-task-allow': False,
                         'keychain-access-groups': [TEAM + '.*'],
                         **({ATTEST: ['production', 'development']} if bundle == APP else {})},
    }


def info(bundle):
    return dict(CFBundleIdentifier=bundle, CFBundleDisplayName='MOVO', CFBundlePackageType='APPL',
                CFBundleShortVersionString='1.0', CFBundleVersion='1000.1.1',
                DTPlatformName='iphoneos' if bundle == APP else 'watchos',
                CFBundleSupportedPlatforms=['iPhoneOS' if bundle == APP else 'WatchOS'],
                WKCompanionAppBundleIdentifier=APP, WKApplication=True)


class Contract(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.temp = Path(directory.name)

    def test_missing_secrets_and_invalid_base64(self):
        with self.assertRaises(Held) as failure:
            signing.take_secrets({})
        for key in signing.SECRET_NAMES:
            self.assertIn(key, str(failure.exception))
        values = dict.fromkeys(signing.SECRET_NAMES, base64.b64encode(b'fake').decode())
        with self.assertRaisesRegex(Held, 'TEAM_ID'):
            signing.take_secrets(values.copy())
        values['APPLE_TEAM_ID'] = TEAM
        values[signing.PROFILE_KEYS[WATCH]] = 'not-base64!'
        with self.assertRaisesRegex(Held, 'APPLE_WATCH'):
            signing.take_secrets(values)
        self.assertFalse(values)

    def test_profiles_are_bound_to_target_team_certificate_and_channel(self):
        for bundle in [APP, WATCH]:
            self.assertEqual(signing.validate_profile(profile(bundle), bundle, TEAM, FINGERPRINT), UUID)
            for change in [{'TeamIdentifier': ['OTHER']}, {'UUID': '../unsafe'}, {'DeveloperCertificates': [b'other']},
                           {'ProvisionedDevices': []}, {'ProvisionsAllDevices': True},
                           {'ExpirationDate': datetime.datetime(2000, 1, 1)}]:
                with self.subTest(change=change), self.assertRaises(Held):
                    signing.validate_profile({**profile(bundle), **change}, bundle, TEAM, FINGERPRINT)
            with self.assertRaises(Held):
                signing.validate_profile(profile(bundle), WATCH if bundle == APP else APP, TEAM, FINGERPRINT)
        for key, value in [('get-task-allow', True), ('beta-reports-active', False), (ATTEST, 'development')]:
            p = profile(APP)
            p['Entitlements'][key] = value
            with self.assertRaises(Held):
                signing.validate_profile(p, APP, TEAM, FINGERPRINT)

    def test_signed_entitlements(self):
        p = profile(APP)
        signed = {**p['Entitlements'], ATTEST: 'production', 'keychain-access-groups': [TEAM + '.' + APP]}
        signing.validate_entitlements(signed, p, APP, TEAM)
        for change in [{ATTEST: 'development'}, {'get-task-allow': True}, {'application-identifier': TEAM + '.' + WATCH},
                       {'keychain-access-groups': ['another.app']}, {'ungranted': True}]:
            with self.assertRaises(Held):
                signing.validate_entitlements({**signed, **change}, p, APP, TEAM)

    def test_device_version_companion_and_identity(self):
        for bundle in [APP, WATCH]:
            release.check_info(info(bundle), bundle, '1.0', '1000.1.1')
            for change in [{'CFBundleVersion': '1'}, {'CFBundleIdentifier': 'another'},
                           {'DTPlatformName': 'iphonesimulator'}, {'CFBundleSupportedPlatforms': ['WatchSimulator']}]:
                with self.assertRaises(Held):
                    release.check_info({**info(bundle), **change}, bundle, '1.0', '1000.1.1')
        with self.assertRaises(Held):
            release.check_info({**info(WATCH), 'WKCompanionAppBundleIdentifier': 'another'}, WATCH, '1.0', '1000.1.1')

    def test_missing_watch_extra_extension_and_invalid_signature(self):
        phone = self.temp / 'unpacked/Payload/App.app'
        phone.mkdir(parents=True)
        args = ('synthetic', self.temp, TEAM, FINGERPRINT, {}, '1.0', '1000.1.1')
        with patch.object(release, 'run') as run:
            with self.assertRaisesRegex(Held, 'embedded MOVOWatch'):
                release.inspect_ipa(*args)
            (phone / 'Watch/MOVOWatch.app').mkdir(parents=True)
            extension = phone / 'unexpected.appex'
            extension.mkdir()
            with self.assertRaisesRegex(Held, 'provisioning'):
                release.inspect_ipa(*args)
            extension.rmdir()
            (phone / 'Info.plist').write_bytes(plistlib.dumps(info(APP)))
            (phone / 'Assets.car').touch()
            run.side_effect = [b'', Held('invalid code signature')]
            with self.assertRaisesRegex(Held, 'invalid code signature'):
                release.inspect_ipa(*args)
            self.assertEqual(run.call_args.args[0:4], ('codesign', '--verify', '--deep', '--strict'))

    def test_toolchain_floor_and_device_sdks(self):
        with patch.object(release, 'run', side_effect=[b'Xcode 26.6\nBuild version 17F113', b'26.5', b'26.5']):
            self.assertEqual(release.tools()['watchos'], '26.5')
        for versions in [[b'Xcode 25', b'26', b'26'], [b'Xcode 26', b'26', b'25'], [b'Xcode 26', b'25', b'26']]:
            with patch.object(release, 'run', side_effect=versions), self.assertRaises(Held):
                release.tools()

    def test_archive_export_commands_are_device_only(self):
        work = self.temp
        (work / 'export').mkdir()
        with patch.object(release, 'run') as run:
            with self.assertRaisesRegex(Held, 'exactly one'):
                release.archive(work, work, TEAM, {APP: 'A', WATCH: 'B'}, '1000.1.1')
            archive, export = run.call_args_list
            self.assertIn('generic/platform=iOS', archive.args)
            self.assertIn('MOVO_APP_PROFILE=A', archive.args)
            self.assertIn('MOVO_WATCH_PROFILE=B', archive.args)
            self.assertNotIn('-allowProvisioningUpdates', archive.args)
            self.assertIn('-exportArchive', export.args)

    def test_certificate_team_expiry_and_empty_identity(self):
        values = {signing.CERT: b'synthetic', signing.PASSWORD: 'synthetic', 'APPLE_TEAM_ID': TEAM}
        for found, message in [(b'0 valid identities found', 'expiry'),
                               ((FINGERPRINT + ' "Apple Distribution: Test (OTHERTEAM0)"').encode(), 'TEAM_ID')]:
            def security(*args, **kwargs):
                return found if args[1] == 'find-identity' else b''
            with patch.object(signing, 'run', side_effect=security), self.assertRaisesRegex(Held, message):
                signing.install_identity(self.temp, values)
            self.assertFalse((self.temp / 'identity.p12').exists())

    def test_export_options_map_both_profiles_and_prevent_renumbering(self):
        directory = self.temp / 'profiles'
        work = self.temp / 'movo-signing'
        env = dict.fromkeys(signing.SECRET_NAMES, base64.b64encode(b'fictional').decode())
        env['APPLE_TEAM_ID'] = TEAM
        identifiers = {APP: UUID, WATCH: UUID.replace('1234', '5678')}

        def decode(_, bundle):
            return {**profile(bundle), 'UUID': identifiers[bundle]}

        with patch.dict(os.environ, env), patch.object(signing, 'PROFILE_DIR', directory), \
                patch.object(signing, 'install_identity', return_value=FINGERPRINT), \
                patch.object(signing, 'read_profile', side_effect=decode):
            self.assertEqual(signing.install(work), (TEAM, FINGERPRINT, identifiers))
            self.assertTrue(all(k not in os.environ for k in signing.SECRET_NAMES))
            options = plistlib.loads((work / 'ExportOptions.plist').read_bytes())
            self.assertEqual(options['method'], 'app-store-connect')
            self.assertEqual(options['destination'], 'export')
            self.assertEqual(options['provisioningProfiles'], identifiers)
            self.assertFalse(options['manageAppVersionAndBuildNumber'])
            self.assertEqual(len(list(directory.glob('*.mobileprovision'))), 2)
            signing.cleanup(self.temp)
            self.assertFalse(list(directory.iterdir()))

    def test_reject_substituted_profile_and_signing_leaf(self):
        folder = self.temp / 'App.app'
        folder.mkdir()
        (folder / 'Info.plist').write_bytes(plistlib.dumps(info(APP)))
        (folder / 'Assets.car').touch()
        (folder / 'embedded.mobileprovision').write_bytes(b'wrong')
        (self.temp / (APP + '.mobileprovision')).write_bytes(b'correct')
        cert = self.temp / (APP + '.cert0')
        for leaf, error in [(b'other', 'invalid distribution'), (LEAF, 'substituted')]:
            cert.write_bytes(leaf)
            with patch.object(release, 'run'), self.assertRaisesRegex(Held, error):
                release.verify_bundle(folder, APP, self.temp, TEAM, FINGERPRINT, {APP: UUID}, '1.0', '1000.1.1')

    def test_failure_cleanup_uses_only_owned_paths(self):
        work = self.temp / 'movo-signing'
        work.mkdir()
        (work / (UUID + '.installed')).touch()
        (work / 'identity.p12').touch()
        (work / 'signing.keychain-db').touch()
        (work / 'original.json').write_text('["login.keychain-db"]')
        (self.temp / 'movo-delivery/private_keys').mkdir(parents=True)
        (self.temp / 'movo-native').mkdir()
        owned = self.temp / (UUID + '.mobileprovision')
        owned.touch()
        unrelated = self.temp / 'another.mobileprovision'
        unrelated.touch()
        with patch.object(signing, 'PROFILE_DIR', self.temp), patch.object(signing, 'run') as run:
            signing.cleanup(self.temp)
            signing.cleanup(self.temp)
            self.assertEqual([c.args[1] for c in run.call_args_list], ['list-keychains', 'delete-keychain'])
        self.assertEqual(list(self.temp.iterdir()), [unrelated])

    def test_partial_install_cannot_publish(self):
        with patch.dict(os.environ, VERSION='1.0', BUILD_NUMBER='1000.1.1'), \
                patch.object(release, 'install', side_effect=Held('expired')), patch.object(release, 'cleanup') as clean:
            with self.assertRaisesRegex(Held, 'expired'):
                release.sign(self.temp)
            clean.assert_called_once_with(self.temp)
            self.assertFalse((self.temp / 'movo-ipa').exists())

    def test_manifest_checksum_and_public_fields(self):
        source = self.temp / 'synthetic-bytes'
        source.write_bytes(b'fixture only')
        out = self.temp / 'artifact'
        env = dict(VERSION='1.0', BUILD_NUMBER='1000.1.1', GITHUB_SHA='a' * 40, GITHUB_RUN_ID='1',
                   GITHUB_RUN_ATTEMPT='1', UPLOAD_REQUESTED='false', APPLE_TEAM_ID='do-not-print')
        digest = release.evidence(source, out, env, {'xcode': '26.6'}, 3)
        self.assertEqual(digest, hashlib.sha256(source.read_bytes()).hexdigest())
        self.assertEqual((out / 'MOVO.ipa.sha256').read_text(), digest + '  MOVO.ipa\n')
        manifest = json.loads((out / 'manifest.json').read_text())
        self.assertEqual(manifest['signing']['verified'], [APP, WATCH])
        self.assertEqual(manifest['compliance']['stage'], 'apple build')
        self.assertEqual(manifest['compliance']['records'], 'not evaluated')
        self.assertNotIn('attestation', manifest['compliance'])
        self.assertEqual(manifest['compliance']['upload'], 'not evaluated')
        self.assertEqual(manifest['compliance']['submission'], 'not evaluated')
        self.assertEqual(manifest['commit'], env['GITHUB_SHA'])
        self.assertFalse(manifest['uploadRequested'])
        self.assertNotIn('do-not-print', json.dumps(manifest))

    def test_summary_never_confuses_artifact_with_apple_acceptance(self):
        env = dict(GITHUB_SHA='a' * 40, STATUS='failure', GITHUB_RUN_ID='1', ARTIFACT='https://example.invalid',
                   SIGNING='success', ASSETS='success', STEPS_JSON='{"upload":{"outcome":"failure"}}',
                   UPLOAD_REQUESTED='true', DELIVERY='failure')
        waiting = summary({**env, 'STATUS': 'success', 'DELIVERY': 'pending', 'STEPS_JSON': '{}'})
        self.assertIn('Separate approval required', waiting)
        self.assertNotIn('dispatch reviewed main again', waiting)
        text = summary(env)
        self.assertIn('Download', text)
        self.assertIn('unconfirmed', text)
        self.assertNotIn('Accepted by Apple', text)
        self.assertIn('Disabled', summary({**env, 'UPLOAD_REQUESTED': 'false'}))
        self.assertIn('Review store declarations and applicable rights before upload', summary(env))
        self.assertNotIn('records — verified', summary({**env, 'EVIDENCE': 'verified'}))
        self.assertIn('Accepted by Apple', summary({**env, 'DELIVERY': 'success', 'ACCEPTED': 'true'}))


if __name__ == '__main__':
    unittest.main()
