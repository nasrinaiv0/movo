"""Synthetic signing tests. Mac tests use a system signature and an ad hoc fixture only."""
import base64
import datetime
import hashlib
import json
import os
import pickle
import plistlib
import subprocess
import sys
import tempfile
import unittest
import zipfile
from pathlib import Path
from unittest.mock import patch

import check_targets
from intent_metadata import check_intents
import release
import signing
from signing import APP, WATCH, WIDGET, GROUP, GROUPS, ATTEST, Held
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


ICON_FILES = ('AppIcon60x60@2x.png', 'AppIcon76x76@2x~ipad.png')


def icon_files(base):
    png = Path('ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png').read_bytes()
    return {base + name: png for name in ICON_FILES}


def info(bundle):
    return dict(CFBundleIdentifier=bundle, CFBundleDisplayName='MOVO', CFBundlePackageType='APPL',
                CFBundleShortVersionString='1.0', CFBundleVersion='1000.1.1',
                DTXcodeBuild='27C47', DTSDKName='iphoneos27.3' if bundle == APP else 'watchos27.3',
                DTPlatformName='iphoneos' if bundle == APP else 'watchos',
                CFBundleSupportedPlatforms=['iPhoneOS' if bundle == APP else 'WatchOS'],
                WKCompanionAppBundleIdentifier=APP, WKApplication=True,
                **({key: {'CFBundlePrimaryIcon': {'CFBundleIconName': 'AppIcon', 'CFBundleIconFiles': names}}
                    for key, names in [('CFBundleIcons', ['AppIcon60x60']),
                                       ('CFBundleIcons~ipad', ['AppIcon60x60', 'AppIcon76x76'])]}
                   if bundle == APP else {}))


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
                           {'DTSDKName': info(bundle)['DTPlatformName'] + '27.1'}, {'DTSDKName': None},
                           {'DTSDKName': info(bundle)['DTPlatformName'] + '27.2'}, {'DTXcodeBuild': '27A9275'},
                           {'DTPlatformName': 'iphonesimulator'}, {'CFBundleSupportedPlatforms': ['WatchSimulator']}]:
                with self.assertRaises(Held):
                    release.check_info({**info(bundle), **change}, bundle, '1.0', '1000.1.1')
        for change in [{'WKCompanionAppBundleIdentifier': 'another'}, {'WKWatchOnly': True},
                       {'WKApplication': False}, {'WKRunsIndependentlyOfCompanionApp': True}]:
            with self.subTest(change=change), self.assertRaisesRegex(Held, 'companion'):
                release.check_info({**info(WATCH), **change}, WATCH, '1.0', '1000.1.1')

    def test_missing_watch_extra_extension_and_invalid_signature(self):
        phone = self.temp / 'unpacked/Payload/App.app'
        phone.mkdir(parents=True)
        args = ('synthetic', self.temp, TEAM, FINGERPRINT, {APP: UUID, WATCH: UUID}, '1.0', '1000.1.1')
        with patch.object(release, 'run') as run:
            with self.assertRaisesRegex(Held, 'embedded MOVOWatch'):
                release.inspect_ipa(*args)
            (phone / 'Watch/MOVOWatch.app').mkdir(parents=True)
            extension = phone / 'unexpected.appex'
            extension.mkdir()
            with self.assertRaisesRegex(Held, 'provisioning'):
                release.inspect_ipa(*args)
            extension.rmdir()
            watch = phone / 'Watch/MOVOWatch.app'
            (watch / 'Info.plist').write_bytes(plistlib.dumps(info(WATCH)))
            (watch / 'Assets.car').touch()
            run.side_effect = [b'', Held('invalid code signature')]
            with self.assertRaisesRegex(Held, 'invalid code signature'):
                release.inspect_ipa(*args)
            self.assertEqual(run.call_args.args[0:4], ('codesign', '--verify', '--deep', '--strict'))
            self.assertEqual(run.call_args.args[-1], watch)

    def test_unsigned_builds_use_the_expected_sdk_and_platform(self):
        from unsigned_builds import inspect_app
        app = self.temp / 'App.app'
        app.mkdir()
        for platform in ('iphonesimulator', 'iphoneos'):
            for sdk in ('27.1', '27.2', '27.3', '28.0'):
                data = {**info(APP), 'DTPlatformName':platform, 'DTSDKName':platform + sdk}
                (app / 'Info.plist').write_bytes(plistlib.dumps(data))
                if sdk != '27.3':
                    with self.assertRaises(ValueError):
                        inspect_app(app, platform)
                else:
                    self.assertEqual(inspect_app(app, platform)['sdk'], platform + sdk)
            data.update(DTSDKName=platform + '27.3', DTXcodeBuild='27B99')
            (app / 'Info.plist').write_bytes(plistlib.dumps(data))
            with self.assertRaises(ValueError):
                inspect_app(app, platform)
        (app / 'Info.plist').write_bytes(plistlib.dumps(info(APP)))
        (app / 'embedded.mobileprovision').write_bytes(b'synthetic')
        with self.assertRaisesRegex(ValueError, 'signing material'):
            inspect_app(app, 'iphoneos')

    def test_exact_xcode_and_device_sdks(self):
        current = b'Xcode 27.3\nBuild version 27C47'
        with patch.object(release, 'run', side_effect=[current, b'27.3', b'27.3']):
            self.assertEqual(release.tools(), {'xcode':'27.3', 'xcodeBuild':'27C47',
                                               'iphoneos':'27.3', 'watchos':'27.3'})
        for versions in [[b'Xcode 26.6\nBuild version 17F113', b'26.5', b'26.5'],
                         [b'Xcode 27.3\nBuild version 27B00a', b'27.3', b'27.3'],
                         [current, b'27.3', b'27.1'], [current, b'27.2', b'27.3'],
                         [current, b'27.3 beta', b'27.3'], [b'', b'27.3', b'27.3']]:
            with self.subTest(versions), patch.object(release, 'run', side_effect=versions), self.assertRaises(Held):
                release.tools()

    def intent_fixture(self, work, description='Review a payment.'):
        path = work / 'MOVO.xcarchive/Products/Applications/App.app/Metadata.appintents/extract.actionsdata'
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(json.dumps({'actions': [{'identifier': 'ReviewMOVOApplePayIntent',
            'descriptionMetadata': {'descriptionText': {'key': description}}}]}))
        return path

    def test_intent_sources_and_translations(self):
        source = self.temp / 'Another.swift'
        for declaration in ('IntentDescription(\n  "Review APPLE payments")',
                            'IntentDescription("Use Siri")', 'IntentDescription("applepay")',
                            'IntentDescription(someVariable)', 'shortTitle: "Apple wallet"',
                            'phrases: ["Hey Siri"]', '@Parameter(title: "Card", description: " Pay")'):
            source.write_text('import AppIntents\n' + declaration)
            with self.subTest(declaration=declaration), self.assertRaisesRegex(Held, 'ITMS-90626'):
                check_intents(self.temp)
        source.write_text('import AppIntents\nstatic var description = IntentDescription("Review payment")')
        table = self.temp / 'Localizable.xcstrings'
        def entry(value):
            return {'localizations': {'fr': {'stringUnit': {'value': value}}}}
        table.write_text(json.dumps({'strings': {'Login': entry('Apple'), 'Review payment': entry('Paiement')}}))
        check_intents(self.temp)
        table.write_text(json.dumps({'strings': {'Review payment': entry('Paiement Apple')}}))
        with self.assertRaisesRegex(Held, 'ITMS-90626'):
            check_intents(self.temp)
        table.unlink()
        for data in ['"Review payment" = "SIRI";'.encode('utf-16'),
                     plistlib.dumps({'Review payment': 'Apple'}, fmt=plistlib.FMT_BINARY)]:
            (self.temp / 'Localizable.strings').write_bytes(data)
            with self.assertRaisesRegex(Held, 'ITMS-90626'):
                check_intents(self.temp)

    def test_generated_intent_metadata_stops_export(self):
        with patch.object(release, 'run') as run:
            self.intent_fixture(self.temp, 'Review Apple payments')
            with self.assertRaisesRegex(Held, 'ITMS-90626'):
                release.archive(self.temp, self.temp, TEAM, {APP: 'A', WATCH: 'B'}, '1.0.25')
            run.assert_called_once()
            self.assertIn('archive', run.call_args.args)
        with self.assertRaisesRegex(Held, 'ITMS-90626'):
            check_intents(self.temp / 'missing', compiled=True)

    def test_archive_export_commands_are_device_only(self):
        work = self.temp
        self.intent_fixture(work)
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

    @unittest.skipUnless(sys.platform == 'darwin', 'Xcode advertises the internal-only export option on macOS')
    def test_installed_xcode_supports_internal_testing_only(self):
        release.require_internal_export_tool()

    def test_manual_exports_distinguish_delivery_from_audience(self):
        for target in (signing.PHONE_ONLY, signing.COMBINED):
            profiles = dict.fromkeys(signing.ipa_bundles(target), UUID)
            for mode in ('App Store Production Build', 'TestFlight Internal Build', 'Download IPA only'):
                options = signing.export_options(TEAM, FINGERPRINT, profiles, mode)
                self.assertIs(options['testFlightInternalTestingOnly'], mode == 'TestFlight Internal Build')
                self.assertEqual(options['method'], 'app-store-connect')
                self.assertEqual(options['destination'], 'export')
                self.assertEqual(options['provisioningProfiles'], profiles)
                self.assertEqual(options['signingStyle'], 'manual')
                self.assertIs(options['manageAppVersionAndBuildNumber'], False)
                self.assertIs(options['uploadSymbols'], False)
            for bad in ('yes', 'True', 'true', 'false', None, ''):
                with self.assertRaises(Held):
                    signing.export_options(TEAM, FINGERPRINT, profiles, bad)

    def test_internal_export_cannot_downgrade_to_app_store_eligible(self):
        base = {'method':'app-store-connect','destination':'export'}
        for invalid in [base, *[{**base, 'testFlightInternalTestingOnly': v} for v in (True, 'false', None, 0)]]:
            with self.assertRaises(Held):
                release.verify_export(invalid, False)
        self.assertIs(release.verify_export({**base, 'testFlightInternalTestingOnly': False}, False), False)
        self.assertTrue(release.verify_export({'testFlightInternalTestingOnly': True,
                                              'method':'app-store-connect','destination':'export'}, True))
        for value in (False, 'true', None, 1):
            with self.assertRaises(Held):
                release.verify_export({'testFlightInternalTestingOnly':value,
                                       'method':'app-store-connect','destination':'export'}, True)
        with self.assertRaises(Held):
            release.verify_export({'testFlightInternalTestingOnly':True,
                                   'method':'app-store-connect','destination':'upload'}, True)

    def test_delivery_rechecks_the_packaged_disclosures_and_keeps_encryption_answers_unchanged(self):
        ipa = self.temp / 'MOVO.ipa'
        phone = 'Payload/App.app/'
        metadata = {**plistlib.loads(Path('ios/App/App/Info.plist').read_bytes()), **info(APP)}
        files = {**icon_files(phone), phone+'Info.plist':plistlib.dumps(metadata),
                 phone+'PrivacyInfo.xcprivacy':Path('ios/App/App/PrivacyInfo.xcprivacy').read_bytes(),
                 phone+'public/app-store-assets.json':b'{"policy":"original-only","approvedByApple":false}'}
        for name in ['terms.html','privacy.html','third-party-notices.txt','support.html','account-deletion.html']:
            files[phone+'public/'+name] = Path('public',name).read_bytes()

        def check(changes=None, target=signing.PHONE_ONLY):
            with zipfile.ZipFile(ipa, 'w') as archive:
                for key, value in {**files, **(changes or {})}.items():
                    if value is not None:
                        archive.writestr(key,value)
            notices = hashlib.sha256(files[phone+'public/third-party-notices.txt']).hexdigest()
            release.check_delivery_payload(ipa, target, '1.0', '1000.1.1', notices)

        check()
        watch = {phone+'Watch/MOVOWatch.app/Info.plist':plistlib.dumps(info(WATCH))}
        check(watch, signing.COMBINED)
        for key, name in zip(('CFBundleIcons', 'CFBundleIcons~ipad'), ICON_FILES):
            with self.subTest(key=key), self.assertRaisesRegex(Held, 'primary app icon'):
                check({phone+'Info.plist':plistlib.dumps({**metadata, key:{'CFBundlePrimaryIcon':{'CFBundleIconName':'Other'}}})})
            for invalid in (None, b'not an icon' * 10):
                with self.subTest(name=name, missing=invalid is None), self.assertRaisesRegex(Held, 'primary app icon'):
                    check({phone+name:invalid})
        for changes in (watch, {phone+'public/privacy.html':b'changed'},
                        {phone+'public/third-party-notices.txt':b'unlicensed'},
                        {phone+'PrivacyInfo.xcprivacy':plistlib.dumps({})},
                        {phone+'public/app-store-assets.json':b'{"policy":"unreviewed"}'},
                        {phone+'Info.plist':plistlib.dumps({**metadata,'NSCameraUsageDescription':''})},
                        {phone+'Info.plist':plistlib.dumps({**metadata,'ITSAppUsesNonExemptEncryption':False})},
                        {phone+'Info.plist':plistlib.dumps({**metadata,'NSAppTransportSecurity':{'NSAllowsArbitraryLoads':True}})}):
            with self.assertRaises(Held):
                check(changes)
        with self.assertRaises(Held):
            check(target=signing.COMBINED)

    # Reproduce the widget-enabled release runner even in ordinary PR checks.
    @patch.dict(os.environ, MOVO_INCLUDE_WIDGETS='true')
    def test_delivery_uses_the_producer_notices_across_runners_and_rejects_tampering(self):
        # npm installs a platform-specific canvas package on the signing Mac.
        # The delivery checkout has no node_modules and carries a different notice.
        local = Path('public/third-party-notices.txt').read_bytes()
        generated = self.temp / 'generated.txt'
        generated.write_bytes(local + b'\nSynthetic optional darwin-arm64 notice\n')
        source = self.temp / 'export.ipa'
        phone = 'Payload/App.app/'
        metadata = {**plistlib.loads(Path('ios/App/App/Info.plist').read_bytes()), **info(APP)}
        with zipfile.ZipFile(source, 'w') as archive:
            for name, png in icon_files(phone).items():
                archive.writestr(name, png)
            archive.writestr(phone+'Info.plist', plistlib.dumps(metadata))
            archive.write('ios/App/App/PrivacyInfo.xcprivacy', phone+'PrivacyInfo.xcprivacy')
            archive.writestr(phone+'public/app-store-assets.json', b'{"policy":"original-only","approvedByApple":false}')
            for name in ['terms.html','privacy.html','support.html','account-deletion.html']:
                archive.write(Path('public',name), phone+'public/'+name)
            archive.write(generated, phone+'public/third-party-notices.txt')
        out = self.temp / 'movo-ipa'
        env = dict(VERSION='1.0', BUILD_NUMBER='1000.1.1', GITHUB_SHA='a'*40, GITHUB_RUN_ID='1',
                   GITHUB_RUN_ATTEMPT='1', UPLOAD_REQUESTED='true', MOVO_DISTRIBUTION=signing.INTERNAL, MOVO_BUILD_TARGET=signing.PHONE_ONLY)
        with patch.object(release, 'NOTICE_SOURCE', generated):
            digest = release.evidence(source, out, env, {}, 1, internal_only=True)
        receipt = out / 'manifest.json'
        delivery = {**env, 'VERIFIED_SHA256': digest}
        # Equal bytes cannot move between audiences.
        production = {**delivery, 'MOVO_DISTRIBUTION':signing.PRODUCTION}
        with patch.dict(os.environ, production, clear=True), self.assertRaisesRegex(Held, 'audience'):
            release.verify_delivery(self.temp)
        internal_record = receipt.read_bytes()
        production_record = {**json.loads(internal_record), 'distributionMode': signing.PRODUCTION,
                             'testFlightInternalTestingOnly':False}
        receipt.write_text(json.dumps(production_record))
        with patch.dict(os.environ, production, clear=True):
            release.verify_delivery(self.temp)
        with patch.dict(os.environ, delivery, clear=True), self.assertRaisesRegex(Held, 'audience'):
            release.verify_delivery(self.temp)
        receipt.write_bytes(internal_record)
        # The runner's widget selection must reject a package with no extension.
        with patch.dict(os.environ, delivery), self.assertRaisesRegex(Held, 'Home Screen widgets option'):
            release.verify_delivery(self.temp)
        # Check the producer's notices using only the settings that created this package.
        with patch.dict(os.environ, delivery, clear=True):
            release.verify_delivery(self.temp)
            self.assertEqual((out/'MOVO.ipa').read_bytes(), source.read_bytes())
            manifest = json.loads(receipt.read_text())
            for bad in (hashlib.sha256(local).hexdigest(), None, ''):
                manifest['compliance']['licenseNoticesSha256'] = bad
                receipt.write_text(json.dumps(manifest))
                with self.assertRaisesRegex(Held, 'license notices'):
                    release.verify_delivery(self.temp)
            (out/'MOVO.ipa').write_bytes(b'tampered')
            with self.assertRaisesRegex(Held, 'differs from the verified build'):
                release.verify_delivery(self.temp)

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
        env.update(UPLOAD_REQUESTED='true', MOVO_DISTRIBUTION=signing.INTERNAL)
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
            self.assertIs(options['testFlightInternalTestingOnly'], True)
            self.assertFalse(options['manageAppVersionAndBuildNumber'])
            self.assertEqual(len(list(directory.glob('*.mobileprovision'))), 2)
            signing.cleanup(self.temp)
            self.assertFalse(list(directory.iterdir()))

    def test_phone_only_install_and_archive_have_no_watch_profile_or_requirement(self):
        target = 'iPhone + iPad + Duo'
        directory, work = self.temp / 'profiles', self.temp / 'movo-signing'
        env = dict.fromkeys(signing.SECRET_NAMES, base64.b64encode(b'fictional').decode())
        env['APPLE_TEAM_ID'] = TEAM
        env.update(UPLOAD_REQUESTED='true', MOVO_DISTRIBUTION=signing.PRODUCTION)
        env.pop(signing.PROFILE_KEYS[WATCH])
        with self.assertRaisesRegex(Held, 'APPLE_WATCH_PROVISIONING_PROFILE_BASE64'):
            signing.take_secrets(env.copy())
        with patch.dict(os.environ, env, clear=True), patch.object(signing, 'PROFILE_DIR', directory), \
                patch.object(signing, 'install_identity', return_value=FINGERPRINT), \
                patch.object(signing, 'read_profile', return_value=profile(APP)) as read:
            _, _, installed = signing.install(work, target)
            read.assert_called_once_with(work / (APP + '.mobileprovision'), APP)
            self.assertEqual(installed, {APP: UUID})
            options = plistlib.loads((work / 'ExportOptions.plist').read_bytes())
            self.assertEqual(options['provisioningProfiles'], {APP: UUID})
            self.assertFalse(options.get('testFlightInternalTestingOnly'))
            self.assertEqual(options['signingCertificate'], FINGERPRINT)
            self.assertEqual(options['method'], 'app-store-connect')
            self.assertFalse(options['manageAppVersionAndBuildNumber'])
            self.assertFalse((work / (WATCH + '.mobileprovision')).exists())
            self.intent_fixture(work)
            (work / 'export').mkdir()
            (work / 'export/test.ipa').write_bytes(b'fixture')
            with patch.object(release, 'run') as run:
                release.archive(self.temp, work, TEAM, installed, '1000.1.1', target)
                args = run.call_args_list[0].args
                self.assertIn('MOVO_APP_PROFILE=' + UUID, args)
                self.assertFalse(any('MOVO_WATCH_PROFILE' in str(arg) for arg in args))
                with self.assertRaises(Held):
                    release.archive(self.temp, work, TEAM, installed, '1000.1.1')
            signing.cleanup(self.temp)
            self.assertFalse(list(directory.iterdir()))

    def test_invalid_targets_never_select_iphone_signing(self):
        for target in ['Apple Watch (test only)', '', None, 'iPhone', 'unrecognized']:
            with self.subTest(target=target), self.assertRaisesRegex(Held, 'target'):
                signing.ipa_bundles(target)

    def test_phone_only_uses_the_iphone_sdk_and_reports_only_that_product(self):
        with patch.object(release, 'run', side_effect=[b'Xcode 27.3\nBuild version 27C47', b'27.3']) as run:
            versions = release.tools('iPhone + iPad + Duo')
        self.assertEqual(run.call_count, 2)
        self.assertIn('iphoneos', versions)
        self.assertNotIn('watchos', versions)
        with patch.object(release, 'run', side_effect=[b'Xcode 27.3\nBuild version 27C47', b'25.9']), \
                self.assertRaises(Held):
            release.tools('iPhone + iPad + Duo')

    @patch("builtins.print")
    def test_transient_capacitor_download_retries_once_without_changing_the_unsigned_build(self, _output):
        diagnostic = ("xcodebuild: error: Could not resolve package dependencies:\n"
                      "  failed downloading 'https://github.com/ionic-team/capacitor-swift-pm/releases/download/"
                      "8.6.0/Capacitor.xcframework.zip' which is required by binary target 'Capacitor': "
                      "Could not connect to the server.\n  fatalError")
        failure = subprocess.CompletedProcess([], 74, diagnostic)
        success = subprocess.CompletedProcess([], 0, 'ok')
        with patch('time.sleep') as wait, patch.object(subprocess, 'run', side_effect=[failure, success]) as run:
            check_targets.xcodebuild('-target', 'MOVOWatch')
            self.assertEqual(run.call_count, 2)
            self.assertEqual(run.call_args_list[0], run.call_args_list[1])
            self.assertIn('CODE_SIGNING_ALLOWED=NO', run.call_args.args[0])
            wait.assert_called_once()
        with patch('time.sleep'), patch.object(subprocess, 'run', return_value=failure) as run:
            with self.assertRaisesRegex(Held, 'Unsigned target'):
                check_targets.xcodebuild('-target', 'MOVOWatch')
            self.assertEqual(run.call_count, 2)
        for error in ('error: Swift compile error', diagnostic.replace('Could not connect to the server.', 'checksum mismatch'),
                      diagnostic.replace('ionic-team', 'different-owner'), diagnostic.replace('8.6.0', '8.6.1'),
                      diagnostic + '\n  error: checksum mismatch'):
            with self.subTest(error=error), patch('time.sleep'), patch.object(
                    subprocess, 'run', return_value=subprocess.CompletedProcess([], 74, error)) as run:
                with self.assertRaisesRegex(Held, 'Unsigned target'):
                    check_targets.xcodebuild('-target', 'MOVOWatch')
                self.assertEqual(run.call_count, 1)

    def test_only_pinned_package_resolution_can_retry_before_archiving(self):
        diagnostic = ("xcodebuild: error: Could not resolve package dependencies:\n"
                      "  failed downloading 'https://github.com/ionic-team/capacitor-swift-pm/releases/download/"
                      "8.6.0/Cordova.xcframework.zip' which is required by binary target 'Cordova': "
                      "The request timed out.")
        failure = subprocess.CompletedProcess([], 74, diagnostic)
        with patch('time.sleep'), patch.object(subprocess, 'run', side_effect=[failure, subprocess.CompletedProcess([], 0, '')]) as run:
            result = release.xcode_preflight('-resolvePackageDependencies', '-onlyUsePackageVersionsFromResolvedFile')
            self.assertEqual(result.returncode, 0)
            self.assertEqual(run.call_count, 2)
            self.assertEqual(run.call_args_list[0], run.call_args_list[1])
        for args in [('archive',), ('-exportArchive',), ('-resolvePackageDependencies',), ('build',)]:
            with self.subTest(args=args), patch.object(subprocess, 'run') as run:
                with self.assertRaises(Held):
                    release.xcode_preflight(*args)
                run.assert_not_called()

    def test_watch_job_runs_only_the_unsigned_simulator_build(self):
        with patch.object(check_targets, 'check_watch_product') as check, \
                patch.object(check_targets.subprocess, 'run', return_value=subprocess.CompletedProcess([], 0, 'ok')) as run:
            label = check_targets.build_watch(self.temp)
            check.assert_called_once_with(self.temp / 'MOVOWatch-test-only')
            command = run.call_args.args[0]
            self.assertEqual(command[command.index('-target') + 1], 'MOVOWatch')
            self.assertEqual(command[command.index('-sdk') + 1], 'watchsimulator')
            self.assertIn('CODE_SIGNING_ALLOWED=NO', command)
            self.assertEqual(command[-1], 'build')
            self.assertNotIn('archive', command)
            self.assertNotIn('-scheme', command)
            self.assertIn('test-only', label)
            self.assertIn('depends on MOVO for iPhone', label)

    def test_watch_test_product_rejects_iphone_archive_and_independent_or_device_payloads(self):
        products = self.temp / 'products'
        watch = products / 'MOVOWatch.app'
        watch.mkdir(parents=True)
        data = {**info(WATCH), 'CFBundleExecutable':'MOVOWatch', 'DTPlatformName':'watchsimulator',
                'CFBundleSupportedPlatforms':['WatchSimulator'], 'DTSDKName':'watchsimulator27.3'}
        plist = watch / 'Info.plist'
        (watch / 'MOVOWatch').write_bytes(b'fixture')
        with patch.object(check_targets.subprocess, 'check_output', return_value=' platform WATCHOSSIMULATOR\n') as tool:
            for key, value in [('WKWatchOnly', True), ('WKRunsIndependentlyOfCompanionApp', True),
                               ('WKCompanionAppBundleIdentifier', 'other'), ('CFBundleIdentifier', APP),
                               ('DTSDKName','watchsimulator27.1'), ('DTXcodeBuild','27A9275'),
                               ('DTPlatformName', 'watchos'), ('CFBundleSupportedPlatforms', ['iPhoneSimulator'])]:
                with self.subTest(key=key), self.assertRaises(Held):
                    plist.write_bytes(plistlib.dumps({**data, key:value}))
                    check_targets.check_watch_product(products)
            plist.write_bytes(plistlib.dumps(data))
            check_targets.check_watch_product(products)
            for extra in ['App.app', 'App.xcarchive', 'MOVO.ipa', 'MOVOWatch.app/embedded.mobileprovision']:
                with self.subTest(extra=extra):
                    path = products / extra
                    path.touch()
                    with self.assertRaises(Held):
                        check_targets.check_watch_product(products)
                    path.unlink()
            tool.return_value = ' platform IOS\n'
            with self.assertRaisesRegex(Held, 'Mach-O'):
                check_targets.check_watch_product(products)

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
                   GITHUB_RUN_ATTEMPT='1', UPLOAD_REQUESTED='false', MOVO_DISTRIBUTION=signing.DOWNLOAD, APPLE_TEAM_ID='do-not-print')
        digest = release.evidence(source, out, env, {'xcode': '27.3'}, 3)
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
        self.assertIs(manifest['testFlightInternalTestingOnly'], False)
        self.assertEqual(manifest['compliance']['internalOnlyExport'], 'not requested')
        production = self.temp / 'store'
        store = {**env, 'UPLOAD_REQUESTED':'true', 'MOVO_DISTRIBUTION':signing.PRODUCTION}
        release.evidence(source, production, store, {}, 3)
        record = json.loads((production / 'manifest.json').read_text())
        self.assertEqual(record['distributionMode'], signing.PRODUCTION)
        self.assertIs(record['testFlightInternalTestingOnly'], False)
        self.assertIs(record['uploadRequested'], True)
        for invalid in ({'MOVO_DISTRIBUTION':None}, {'MOVO_DISTRIBUTION':signing.DOWNLOAD},
                        {'UPLOAD_REQUESTED':'false'}, {'UPLOAD_REQUESTED':True}):
            with self.assertRaises(Held):
                release.evidence(source, self.temp / 'bad', {**store, **invalid}, {}, 3)
        internal = self.temp / 'internal'
        release.evidence(source, internal, {**env, 'UPLOAD_REQUESTED':'true', 'MOVO_DISTRIBUTION':signing.INTERNAL}, {'xcode':'27.3'}, 3, internal_only=True)
        internal_receipt = json.loads((internal / 'manifest.json').read_text())
        self.assertIs(internal_receipt['testFlightInternalTestingOnly'], True)
        self.assertEqual(internal_receipt['compliance']['internalOnlyExport'], 'confirmed')
        self.assertEqual(internal_receipt['sha256'], digest)
        with self.assertRaises(Held):
            release.evidence(source, self.temp / 'unconfirmed', {**env, 'UPLOAD_REQUESTED':'true', 'MOVO_DISTRIBUTION':signing.INTERNAL}, {}, 3)
        self.assertNotIn('do-not-print', json.dumps(manifest))
        phone = self.temp / 'phone'
        release.evidence(source, phone, {**env, 'MOVO_BUILD_TARGET': 'iPhone + iPad + Duo'}, {'xcode':'27.3'}, 3)
        result = json.loads((phone / 'manifest.json').read_text())
        self.assertEqual(result['buildTarget'], 'iPhone + iPad + Duo')
        self.assertNotIn('watchBundleId', result)
        self.assertEqual(result['signing']['verified'], [APP])
        self.assertNotIn(WATCH, json.dumps(result))
        self.assertEqual(manifest['buildTarget'], 'iPhone + iPad + Duo + Apple Watch')
        self.assertEqual(manifest['watchBundleId'], WATCH)

    def test_summary_never_confuses_artifact_with_apple_acceptance(self):
        env = dict(GITHUB_SHA='a' * 40, STATUS='failure', GITHUB_RUN_ID='1', ARTIFACT='https://example.invalid',
                   SIGNING='success', ASSETS='success', STEPS_JSON='{"upload":{"outcome":"failure"}}',
                   UPLOAD_REQUESTED='true', MOVO_DISTRIBUTION=signing.INTERNAL, DELIVERY='failure')
        waiting = summary({**env, 'STATUS': 'success', 'DELIVERY': 'pending', 'STEPS_JSON': '{}'})
        self.assertIn('Upload requested', waiting)
        self.assertIn('TestFlight Internal Only', waiting)
        production = summary({**env, 'STATUS':'success', 'DELIVERY':'pending', 'STEPS_JSON':'{}',
                              'MOVO_DISTRIBUTION':signing.PRODUCTION})
        self.assertIn('App Store production', production)
        self.assertIn('/'+'a'*40+'/ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png', production)
        self.assertNotIn('AppIcon-512@2x.png', summary({**env, 'SIGNING':'failure'}))
        self.assertNotIn('TestFlight Internal Only', production)
        self.assertNotIn('Accepted by Apple', production)
        self.assertNotIn('dispatch reviewed main again', waiting)
        self.assertNotIn('Accepted by Apple', waiting)
        self.assertNotIn('store reviews for upload', waiting)
        self.assertIn('Public submission remains separate', waiting)
        text = summary(env)
        self.assertIn('Download', text)
        self.assertIn('unconfirmed', text)
        self.assertNotIn('Accepted by Apple', text)
        self.assertIn('Disabled', summary({**env, 'UPLOAD_REQUESTED': 'false'}))
        self.assertIn('Build target — iPhone + iPad + Duo\n', summary({**env, 'MOVO_BUILD_TARGET': 'iPhone + iPad + Duo'}))
        self.assertIn('Build target — iPhone + iPad + Duo + Apple Watch\n', summary(env))
        self.assertIn('Review store declarations and applicable rights before public distribution', summary(env))
        self.assertNotIn('records — verified', summary({**env, 'EVIDENCE': 'verified'}))
        self.assertIn('Accepted by Apple', summary({**env, 'DELIVERY': 'success', 'ACCEPTED': 'true'}))


class HomeScreenWidgets(unittest.TestCase):
    """The option is off by default. Off, nothing about today's build may change. On, only the app and its widgets share
    one group, and anything missing or extra stops the build."""

    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.temp = Path(directory.name)

    @staticmethod
    def profile(bundle, groups=None):
        p = profile(bundle)
        if groups is not None:
            p['Entitlements'][GROUPS] = groups
        return p

    @staticmethod
    def signed(bundle, groups=None):
        claims = {**profile(bundle)['Entitlements'], 'keychain-access-groups': [TEAM + '.' + bundle]}
        if bundle == APP:
            claims[ATTEST] = 'production'
        if groups is not None:
            claims[GROUPS] = groups
        return claims

    @staticmethod
    def info(bundle, grouped=True):
        if bundle == WIDGET:
            return {**info(APP), 'CFBundleIdentifier': WIDGET, 'CFBundlePackageType': 'XPC!', 'MOVOSharedSuite': GROUP,
                    'NSExtension': {'NSExtensionPointIdentifier': 'com.apple.widgetkit-extension'}}
        return {**info(bundle), **({'MOVOSharedSuite': GROUP, 'NSSupportsLiveActivities': True}
                                   if grouped and bundle == APP else {})}

    def test_option_and_bundles(self):
        for value, on in [(None, False), ('false', False), ('true', True)]:
            self.assertIs(signing.widgets_selected({} if value is None else {'MOVO_INCLUDE_WIDGETS': value}), on)
        for value in ['', 'True', '1', 'yes']:
            with self.assertRaisesRegex(Held, 'widgets option'):
                signing.widgets_selected({'MOVO_INCLUDE_WIDGETS': value})
        self.assertEqual(signing.ipa_bundles(signing.COMBINED, True), (APP, WATCH, WIDGET))
        self.assertEqual(signing.ipa_bundles(signing.PHONE_ONLY, True), (APP, WIDGET))
        self.assertIn('Home Screen widgets', signing.target_name(WIDGET))

    def test_profiles_need_exactly_the_shared_group_only_when_selected(self):
        for bundle in (APP, WIDGET):
            check = lambda groups, grouped: signing.validate_profile(self.profile(bundle, groups), bundle, TEAM, FINGERPRINT, grouped)
            self.assertEqual(check([GROUP], True), UUID)
            for groups in (None, [], ['group.other'], [GROUP, 'group.other'], GROUP):
                with self.subTest(bundle=bundle, groups=groups), self.assertRaisesRegex(Held, 'App Groups'):
                    check(groups, True)
            # Once the group is on in Apple Developer every later profile lists it. A build without widgets still works.
            for groups in (None, [], [GROUP]):
                self.assertEqual(check(groups, False), UUID)
        self.assertEqual(signing.validate_profile(self.profile(WATCH), WATCH, TEAM, FINGERPRINT, True), UUID)

    def test_signed_group_matches_the_option(self):
        def check(bundle, claims, grouped, groups=(GROUP,)):
            signing.validate_entitlements(claims, self.profile(bundle, list(groups)), bundle, TEAM, grouped)

        for bundle in (APP, WIDGET):
            check(bundle, self.signed(bundle, [GROUP]), True)
            for groups in (None, [], ['group.other'], [GROUP, 'group.other']):
                with self.subTest(bundle=bundle, groups=groups), self.assertRaises(Held):
                    check(bundle, self.signed(bundle, groups), True)
        check(APP, self.signed(APP), False)
        for bundle, grouped in ((APP, False), (WATCH, False), (WATCH, True)):
            with self.subTest(bundle=bundle), self.assertRaisesRegex(Held, 'App Group'):
                check(bundle, self.signed(bundle, [GROUP]), grouped)
        # Xcode may leave the TestFlight flag out of an extension only. It may never be off.
        for bundle, accepted in ((WIDGET, True), (APP, False)):
            claims = self.signed(bundle, [GROUP])
            claims.pop('beta-reports-active')
            if accepted:
                check(bundle, claims, True)
            else:
                with self.assertRaisesRegex(Held, 'beta-reports-active'):
                    check(bundle, claims, True)
            with self.assertRaisesRegex(Held, 'beta-reports-active'):
                check(bundle, {**claims, 'beta-reports-active': False}, True)

    def test_install_uses_and_always_removes_the_widget_profile(self):
        directory, work = self.temp / 'profiles', self.temp / 'movo-signing'
        identifiers = {APP: UUID, WIDGET: UUID.replace('1234', '5678')}
        env = dict.fromkeys(signing.SECRET_NAMES, base64.b64encode(b'fictional').decode())
        env['APPLE_TEAM_ID'] = TEAM
        with self.assertRaisesRegex(Held, 'APPLE_WIDGET_PROVISIONING_PROFILE_BASE64'):
            signing.take_secrets(env.copy(), widgets=True)
        env[signing.PROFILE_KEYS[WIDGET]] = env[signing.PROFILE_KEYS[APP]]
        unused = env.copy()
        self.assertNotIn(signing.PROFILE_KEYS[WIDGET], signing.take_secrets(unused))
        self.assertFalse(unused)
        env.update(UPLOAD_REQUESTED='false', MOVO_DISTRIBUTION=signing.DOWNLOAD)
        with patch.dict(os.environ, env, clear=True), patch.object(signing, 'PROFILE_DIR', directory), \
                patch.object(signing, 'install_identity', return_value=FINGERPRINT), \
                patch.object(signing, 'read_profile', side_effect=lambda _, bundle:
                             {**self.profile(bundle, [GROUP]), 'UUID': identifiers[bundle]}):
            _, _, installed = signing.install(work, signing.PHONE_ONLY, True)
            self.assertEqual(installed, identifiers)
            self.assertEqual(set(os.environ), {"UPLOAD_REQUESTED", "MOVO_DISTRIBUTION"})
            options = plistlib.loads((work / 'ExportOptions.plist').read_bytes())
            self.assertEqual(options['provisioningProfiles'], identifiers)
            self.assertEqual(len(list(directory.iterdir())), 2)
        Contract.intent_fixture(self, work)
        (work / 'export').mkdir()
        with patch.object(release, 'run') as run, self.assertRaisesRegex(Held, 'exactly one'):
            release.archive(self.temp, work, TEAM, installed, '1000.1.1', signing.PHONE_ONLY, True)
        self.assertIn('MOVO_WIDGET_PROFILE=' + identifiers[WIDGET], run.call_args_list[0].args)
        with patch.object(signing, 'PROFILE_DIR', directory):
            signing.cleanup(self.temp)
        self.assertFalse(list(directory.iterdir()))
        self.assertFalse(work.exists())

    def test_extension_identity(self):
        good = self.info(WIDGET)
        release.check_info(good, WIDGET, '1.0', '1000.1.1')
        for change in [{'CFBundlePackageType': 'APPL'}, {'NSExtension': {'NSExtensionPointIdentifier': 'com.apple.share-services'}},
                       {'NSExtension': {}}, {'CFBundleVersion': '1'}, {'CFBundleIdentifier': APP + '.other'},
                       {'DTPlatformName': 'iphonesimulator'}]:
            with self.subTest(change=change), self.assertRaises(Held):
                release.check_info({**good, **change}, WIDGET, '1.0', '1000.1.1')
        with self.assertRaises(Held):
            release.check_info({**info(APP), 'CFBundlePackageType': 'XPC!'}, APP, '1.0', '1000.1.1')

    def app(self, paired=True, grouped=True):
        phone = self.temp / 'unpacked/Payload/App.app'
        folder = phone / 'PlugIns/MOVOWidgets.appex'
        folder.mkdir(parents=True)
        if paired:
            (phone / 'Watch/MOVOWatch.app').mkdir(parents=True)
        (phone / 'Info.plist').write_bytes(plistlib.dumps(self.info(APP, grouped)))
        (phone / 'App').write_bytes(b'binary MovoWidgetsPlugin binary')
        (folder / 'Info.plist').write_bytes(plistlib.dumps(self.info(WIDGET)))
        (folder / 'MOVOWidgets').write_bytes(b'binary')
        (folder / 'PrivacyInfo.xcprivacy').write_bytes(Path('ios/App/MOVOWidgets/PrivacyInfo.xcprivacy').read_bytes())
        for art in Path('src/assets/widget').glob('atlas_*.webp'):
            (folder / art.name).write_bytes(art.read_bytes())
        for number in range(12):
            (folder / (str(number) + '.lproj')).mkdir()
            (folder / (str(number) + '.lproj/Localizable.strings')).write_text('"MOVO" = "MOVO";')
        return phone, folder

    def test_exactly_one_extension_when_selected(self):
        phone, folder = self.app()
        watch = phone / 'Watch/MOVOWatch.app'
        self.assertEqual(release.app_paths(phone, signing.COMBINED, True), [(folder, WIDGET), (watch, WATCH), (phone, APP)])
        with self.assertRaises(Held):
            release.app_paths(phone, signing.COMBINED)
        with self.assertRaises(Held):
            release.app_paths(phone, signing.PHONE_ONLY, True)
        for extra in ('PlugIns/Other.appex', 'Watch/MOVOWatch.app/PlugIns/MOVOWidgets.appex'):
            (phone / extra).mkdir(parents=True)
            with self.subTest(extra=extra), self.assertRaisesRegex(Held, 'MOVOWidgets.appex'):
                release.app_paths(phone, signing.COMBINED, True)
            (phone / extra).rmdir()
        folder.rename(folder.with_name('Renamed.appex'))
        with self.assertRaises(Held):
            release.app_paths(phone, signing.COMBINED, True)

    def test_the_whole_extension_and_the_part_of_the_app_that_feeds_it(self):
        phone, folder = self.app()
        release.verify_widgets(phone)
        wrong = {**self.info(APP), 'MOVOSharedSuite': 'group.other'}
        for file, content in [(folder / 'atlas_leo.webp', b'other'), (folder / 'PrivacyInfo.xcprivacy', plistlib.dumps({})),
                              (folder / 'MOVOWidgets', b''), (phone / 'App', b'an app without the plugin'),
                              (phone / 'Info.plist', plistlib.dumps(wrong)), (phone / 'Info.plist', plistlib.dumps(info(APP))),
                              (folder / 'Info.plist', plistlib.dumps({**self.info(WIDGET), 'MOVOSharedSuite': '$(MOVO_APP_GROUP)'}))]:
            before = file.read_bytes()
            file.write_bytes(content)
            with self.subTest(file=file.name), self.assertRaises(Held):
                release.verify_widgets(phone)
            file.write_bytes(before)
        (folder / '3.lproj/Localizable.strings').unlink()
        with self.assertRaisesRegex(Held, 'translations'):
            release.verify_widgets(phone)

    def test_inspection_signs_off_nested_code_first(self):
        phone, folder = self.app(paired=False)
        profiles = {APP: UUID, WIDGET: UUID}
        args = ('fixture', self.temp, TEAM, FINGERPRINT, profiles, '1.0', '1000.1.1', signing.PHONE_ONLY)
        with patch.object(release, 'run'), patch.object(release, 'verify_bundle') as verify, \
                patch.object(release, 'verify_resources', return_value=52):
            self.assertEqual(release.inspect_ipa(*args, True), 52)
            self.assertEqual([call.args[1] for call in verify.call_args_list], [WIDGET, APP])
            (folder / 'atlas_leo.webp').write_bytes(b'other')
            with self.assertRaisesRegex(Held, 'artwork'):
                release.inspect_ipa(*args, True)

    def test_delivery_accepts_only_the_selected_contents(self):
        base = 'Payload/App.app/'
        metadata = plistlib.loads(Path('ios/App/App/Info.plist').read_bytes())
        public = ['terms.html', 'privacy.html', 'third-party-notices.txt', 'support.html', 'account-deletion.html']
        files = {**icon_files(base), base + 'PrivacyInfo.xcprivacy': Path('ios/App/App/PrivacyInfo.xcprivacy').read_bytes(),
                 base + 'public/app-store-assets.json': b'{"policy":"original-only","approvedByApple":false}',
                 **{base + 'public/' + name: Path('public', name).read_bytes() for name in public}}
        notices = hashlib.sha256(files[base + 'public/third-party-notices.txt']).hexdigest()
        extension = {base + 'PlugIns/MOVOWidgets.appex/Info.plist': plistlib.dumps(self.info(WIDGET))}
        app = lambda grouped: {base + 'Info.plist': plistlib.dumps({**metadata, **self.info(APP, grouped)})}

        def check(contents, widgets):
            with zipfile.ZipFile(self.temp / 'MOVO.ipa', 'w') as archive:
                for name, value in {**files, **contents}.items():
                    archive.writestr(name, value)
            release.check_delivery_payload(self.temp / 'MOVO.ipa', signing.PHONE_ONLY, '1.0', '1000.1.1', notices, widgets)

        check(app(False), False)
        check({**app(True), **extension}, True)
        other = {base + 'PlugIns/Other.appex/Info.plist': b''}
        for contents, widgets in [(app(True), True), (app(True), False), ({**app(False), **extension}, True),
                                  ({**app(False), **extension}, False), ({**app(False), **other}, False),
                                  ({**app(True), **extension, **other}, True)]:
            with self.subTest(names=len(contents), widgets=widgets), self.assertRaises(Held):
                check(contents, widgets)

    def test_manifest_and_summary_name_the_widgets(self):
        source = self.temp / 'bytes'
        source.write_bytes(b'fixture only')
        env = dict(VERSION='1.0', BUILD_NUMBER='1000.1.1', GITHUB_SHA='a' * 40, GITHUB_RUN_ID='1', GITHUB_RUN_ATTEMPT='1',
                   UPLOAD_REQUESTED='true', MOVO_DISTRIBUTION=signing.INTERNAL, MOVO_BUILD_TARGET=signing.COMBINED)
        out = self.temp / 'movo-ipa'
        digest = release.evidence(source, out, {**env, 'MOVO_INCLUDE_WIDGETS': 'true'}, {}, 3, internal_only=True)
        manifest = json.loads((out / 'manifest.json').read_text())
        self.assertEqual(manifest['widgetBundleId'], WIDGET)
        self.assertEqual(manifest['appGroup'], GROUP)
        self.assertEqual(manifest['signing']['verified'], [APP, WATCH, WIDGET])
        for value, widgets in [('true', True), ('false', False), (None, False)]:
            chosen = {**env, 'VERIFIED_SHA256': digest, **({'MOVO_INCLUDE_WIDGETS': value} if value else {})}
            with patch.dict(os.environ, chosen, clear=True), patch.object(release, 'check_delivery_payload') as check:
                if widgets:
                    release.verify_delivery(self.temp)
                    self.assertIs(check.call_args.args[-1], True)
                else:
                    with self.assertRaisesRegex(Held, 'widgets option'):
                        release.verify_delivery(self.temp)
                    check.assert_not_called()
        text = dict(GITHUB_SHA='a' * 40, STATUS='success', GITHUB_RUN_ID='1', STEPS_JSON='{}', SIGNING='success', ASSETS='success',
                    UPLOAD_REQUESTED='false', MOVO_DISTRIBUTION=signing.DOWNLOAD, DELIVERY='pending', ARTIFACT='https://example.invalid', MOVO_BUILD_TARGET=signing.PHONE_ONLY)
        self.assertIn('Build target — iPhone + iPad + Duo with Home Screen widgets\n', summary({**text, 'MOVO_INCLUDE_WIDGETS': 'true'}))
        self.assertNotIn('widgets', summary({**text, 'MOVO_INCLUDE_WIDGETS': 'false'}))

    def test_profile_check_runs_with_and_without_the_group(self):
        for options, groups, code in [([], None, 0), ([], [GROUP], 0), (['grouped'], [GROUP], 0), (['grouped'], None, 1),
                                      (['grouped'], [], 1), (['other'], [GROUP], 1), (['grouped', 'grouped'], [GROUP], 1)]:
            script = ("import sys, runpy, signing\nfrom unittest.mock import patch\n"
                      "sys.argv = ['profile_check.py', signing.APP, %r, %r, *%r]\n"
                      "import pickle\n"
                      "with patch.object(signing, 'read_profile', return_value=pickle.loads(sys.stdin.buffer.read())):\n"
                      "    runpy.run_path('scripts/apple-release/profile_check.py', run_name='__main__')\n"
                      % (TEAM, FINGERPRINT, options))
            result = subprocess.run([sys.executable, '-c', script], input=pickle.dumps(self.profile(APP, groups)),
                                    capture_output=True, env={**os.environ, 'PYTHONPATH': 'scripts/apple-release'})
            with self.subTest(options=options, groups=groups):
                self.assertEqual(result.returncode != 0, bool(code), result.stderr.decode()[-300:])


class ExportVerification(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.work = Path(directory.name)
        self.phone = self.work / 'unpacked/Payload/App.app'
        self.watch = self.phone / 'Watch/MOVOWatch.app'
        self.folders = {APP: self.phone, WATCH: self.watch}
        for bundle, folder in self.folders.items():
            folder.mkdir(parents=True)
            (folder / 'Info.plist').write_bytes(plistlib.dumps(info(bundle)))
            (folder / 'Assets.car').touch()
            (folder / 'embedded.mobileprovision').write_bytes(b'private-profile')
            (self.work / (bundle + '.mobileprovision')).write_bytes(b'private-profile')
        self.profiles = {APP: UUID, WATCH: UUID}

    def verify(self, bundle, *, fault=None, claims=None, embedded=None, leaf=LEAF, entitlement_bytes=None):
        p = embedded if embedded is not None else profile(bundle)
        signed = {**profile(bundle)['Entitlements'], 'keychain-access-groups': [TEAM + '.' + bundle]}
        if bundle == APP:
            signed[ATTEST] = 'production'
        signed.update(claims or {})
        folder = self.folders[bundle]

        def tool(command, **kwargs):
            if command[0] == 'security':
                step, data = 'decode', plistlib.dumps(p)
            elif '--verify' in command:
                self.assertEqual(command, ('codesign', '--verify', '--deep', '--strict', '--verbose=2', folder))
                step, data = 'verify', b''
            elif '--entitlements' in command:
                self.assertEqual(command, ('codesign', '-d', '--entitlements', '-', '--xml', folder))
                step = 'entitlements'
                data = plistlib.dumps(signed) if entitlement_bytes is None else entitlement_bytes
            else:
                self.assertEqual(command[:2], ('codesign', '-d'))
                self.assertEqual(command[3:], (folder,))
                self.assertTrue(command[2].startswith('--extract-certificates='))
                destination = Path(command[2].split('=', 1)[1] + '0')
                self.assertTrue(destination.is_relative_to(self.work))
                if leaf is not None:
                    destination.write_bytes(leaf)
                step, data = 'extract', b''
            if fault == step + '-os':
                raise OSError('private-tool-path')
            if step == fault:
                return subprocess.CompletedProcess(command, 1, b'private-output', b'private-stderr')
            return subprocess.CompletedProcess(command, 0, data, b'')

        with patch.object(signing.subprocess, 'run', side_effect=tool):
            release.verify_bundle(folder, bundle, self.work, TEAM, FINGERPRINT, self.profiles, '1.0', '1000.1.1')

    def blocked(self, bundle, expected, **kwargs):
        with self.assertRaises(Held) as failure:
            self.verify(bundle, **kwargs)
        reason = str(failure.exception)
        self.assertIn(bundle, reason)
        self.assertIn('Watch' if bundle == WATCH else 'iPhone', reason)
        self.assertIn(expected, reason)
        for private in [TEAM, UUID, FINGERPRINT, 'private-', str(self.work), 'synthetic distribution']:
            self.assertNotIn(private, reason)

    def test_matching_iphone_and_watch_are_accepted(self):
        for bundle in self.folders:
            self.verify(bundle)

    def test_inspection_requires_each_selected_signature_and_the_same_web_and_privacy_checks(self):
        for mode, order in [('iPhone + iPad + Duo + Apple Watch', [WATCH, APP]), ('iPhone + iPad + Duo', [APP])]:
            if WATCH not in order:
                self.watch.parent.rename(self.work / 'outside-payload')
            profiles = {bundle: UUID for bundle in order}
            with self.subTest(target=mode), patch.object(release, 'run') as unpack, \
                    patch.object(release, 'verify_bundle') as verify, \
                    patch.object(release, 'verify_resources', return_value=52) as assets:
                count = release.inspect_ipa('fixture', self.work, TEAM, FINGERPRINT, profiles, '1.0', '1000.1.1', mode)
                self.assertEqual(unpack.call_args.args[:3], ('ditto', '-x', '-k'))
                self.assertEqual([call.args for call in verify.call_args_list], [
                    (self.folders[b], b, self.work, TEAM, FINGERPRINT, profiles, '1.0', '1000.1.1') for b in order])
                assets.assert_called_once_with(self.phone)
                self.assertEqual(count, 52)

    def test_exact_target_contents_for_both_ipa_variants(self):
        paired, solo = 'iPhone + iPad + Duo + Apple Watch', 'iPhone + iPad + Duo'
        self.assertEqual(release.app_paths(self.phone, paired), [(self.watch, WATCH), (self.phone, APP)])
        with self.assertRaises(Held):
            release.app_paths(self.phone, solo)
        self.watch.rename(self.work / 'other')
        with self.assertRaises(Held):
            release.app_paths(self.phone, paired)
        with self.assertRaises(Held):
            release.app_paths(self.phone, solo)
        self.watch.parent.rmdir()
        self.assertEqual(release.app_paths(self.phone, solo), [(self.phone, APP)])
        for extra in ['Other.app', 'Plugins/extra.appex']:
            path = self.phone / extra
            path.mkdir(parents=True)
            with self.assertRaises(Held):
                release.app_paths(self.phone, solo)
            path.rmdir()
        (self.phone.parent.parent / 'WatchKitSupport2').mkdir()
        with self.assertRaises(Held):
            release.app_paths(self.phone, solo)

    def test_phone_only_still_checks_signing_and_attest(self):
        self.watch.rename(self.work / 'elsewhere')
        self.watch.parent.rmdir()
        for claims, error in [({ATTEST:'development'},'App Attest'), ({'get-task-allow':True},'get-task-allow')]:
            self.blocked(APP, error, claims=claims)
        with patch.object(release, 'run', side_effect=[b'', Held('iPhone signature failure')]) as run:
            with self.assertRaisesRegex(Held, 'iPhone signature failure'):
                release.inspect_ipa('fixture',self.work,TEAM,FINGERPRINT,{APP: UUID},'1.0','1000.1.1','iPhone + iPad + Duo')
            self.assertEqual(run.call_args.args, ('codesign','--verify','--deep','--strict','--verbose=2',self.phone))

    def test_signature_extraction_and_decode_failures_are_distinct_and_private(self):
        for bundle in self.folders:
            for fault, expected in [('verify', 'strict code signature'), ('extract', 'certificate extraction'),
                                    ('extract-os', 'certificate extraction'), ('decode', 'signed provisioning profile'),
                                    ('entitlements', 'entitlements extraction')]:
                with self.subTest(bundle=bundle, fault=fault):
                    self.blocked(bundle, expected, fault=fault)
            for leaf, expected in [(None, 'missing signing leaf'), (b'', 'empty signing leaf'),
                                   (b'private-certificate', 'leaf certificate does not match')]:
                with self.subTest(bundle=bundle, failure=expected):
                    self.blocked(bundle, expected, leaf=leaf)
            for data, expected in [(b'', 'empty signed entitlements'), (b'<plist><dict>', 'invalid signed entitlements'),
                                   (b'[Dict]\n  [Key] private-name\n  [Value] private-data', 'invalid signed entitlements'),
                                   (plistlib.dumps(['private-key']), 'invalid signed entitlements')]:
                with self.subTest(bundle=bundle, failure=expected):
                    self.blocked(bundle, expected, entitlement_bytes=data)

    def test_embedded_profile_binding_and_certificate_membership(self):
        for bundle, folder in self.folders.items():
            self.blocked(bundle, 'profile UUID does not match', embedded={**profile(bundle), 'UUID': UUID.replace('1', '9')})
            self.blocked(bundle, 'profile does not include the signing certificate',
                         embedded={**profile(bundle), 'DeveloperCertificates': [b'private-certificate']})
            file = folder / 'embedded.mobileprovision'
            file.write_bytes(b'private-substitution')
            self.blocked(bundle, 'embedded provisioning profile differs')
            file.unlink()
            self.blocked(bundle, 'missing embedded provisioning profile')

    def test_malformed_and_overprivileged_profiles_name_the_failed_check(self):
        for bundle in self.folders:
            self.blocked(bundle, 'cannot decode provisioning profile plist', embedded=['private-profile'])
            self.blocked(bundle, 'invalid profile certificate list', embedded={**profile(bundle), 'DeveloperCertificates': [0]})
            for key, value, expected in [('application-identifier', 'private-app', 'profile application-identifier'),
                                         ('com.apple.developer.team-identifier', 'private-team', 'profile team-identifier'),
                                         ('get-task-allow', True, 'profile get-task-allow'),
                                         ('beta-reports-active', False, 'profile beta-reports-active')]:
                with self.subTest(bundle=bundle, key=key):
                    p = profile(bundle)
                    p['Entitlements'][key] = value
                    self.blocked(bundle, expected, embedded=p)
        p = profile(APP)
        p['Entitlements'].pop(ATTEST)
        self.blocked(APP, 'profile does not allow production App Attest', embedded=p)

    def test_private_certificate_output_is_fresh_and_removed_even_on_failure(self):
        stale = self.work / (APP + '.cert0')
        stale.write_bytes(LEAF)
        before = set(self.work.iterdir())
        self.blocked(APP, 'missing signing leaf', leaf=None)
        self.blocked(APP, 'leaf certificate does not match', leaf=b'private-other')
        self.assertEqual(set(self.work.iterdir()), before)

    def test_failed_inspection_cleans_up_and_produces_no_ipa_evidence(self):
        signing_dir = self.work / 'movo-signing'
        signing_dir.mkdir()
        options = signing.export_options(TEAM, FINGERPRINT, self.profiles, signing.INTERNAL)
        (signing_dir / 'ExportOptions.plist').write_bytes(plistlib.dumps(options))
        with patch.dict(os.environ, BUILD_NUMBER='1000.1.1', VERSION='1.0', UPLOAD_REQUESTED='true', MOVO_DISTRIBUTION=signing.INTERNAL), \
                patch.object(release, 'install', return_value=(TEAM, FINGERPRINT, self.profiles)), \
                patch.object(release, 'tools'), patch.object(release, 'archive'), \
                patch.object(release, 'inspect_ipa', side_effect=Held('Watch companion verification failed')), \
                patch.object(release, 'evidence') as publish, patch.object(release, 'cleanup') as cleanup:
            with self.assertRaisesRegex(Held, 'Watch companion'):
                release.sign(self.work)
            publish.assert_not_called()
            cleanup.assert_called_once_with(self.work)

    def test_entitlement_diagnostics_never_interpolate_untrusted_keys_or_values(self):
        for bundle in self.folders:
            for key, value, expected in [('application-identifier', 'private-app', 'application-identifier'),
                                         ('com.apple.developer.team-identifier', 'private-team', 'team-identifier'),
                                         ('get-task-allow', True, 'get-task-allow'),
                                         ('beta-reports-active', False, 'beta-reports-active'),
                                         ('keychain-access-groups', ['private-group'], 'keychain-access-groups'),
                                         ('private-entitlement\n::error::', True, 'not granted by the profile')]:
                with self.subTest(bundle=bundle, key=key):
                    self.blocked(bundle, expected, claims={key: value})
        self.blocked(APP, 'production App Attest', claims={ATTEST: 'development'})

    def test_framework_errors_belong_to_the_right_app_and_hide_unknown_paths(self):
        for parent, bundle in [(self.watch, WATCH), (self.phone, APP)]:
            framework = parent / 'Frameworks/private-component.framework'
            framework.mkdir(parents=True)
            result = subprocess.CompletedProcess([], 1, b'private-output', b'private-stderr')
            with patch.object(release, 'run', wraps=release.run) as run, \
                    patch.object(signing.subprocess, 'run', side_effect=[subprocess.CompletedProcess([], 0, b'', b''), result]), \
                    self.assertRaises(Held) as failure:
                release.inspect_ipa('fixture', self.work, TEAM, FINGERPRINT, self.profiles, '1.0', '1000.1.1')
            self.assertIn(bundle, str(failure.exception))
            self.assertIn('framework', str(failure.exception))
            self.assertNotIn('private-', str(failure.exception))
            self.assertEqual(run.call_args.args, ('codesign', '--verify', '--strict', framework))
            framework.rmdir()

    @unittest.skipUnless(sys.platform == 'darwin', 'Requires the Apple system codesign tool')
    def test_macos_reads_the_same_leaf_as_the_public_system_signature(self):
        tool = Path('/usr/bin/codesign')
        subprocess.run([tool, '-d', '--extract-certificates', tool], cwd=self.work, check=True, capture_output=True)
        expected = hashlib.sha1((self.work / 'codesign0').read_bytes()).hexdigest().upper()
        release.verify_signature(tool, 'Public system tool', self.work, expected, deep=False)
        # Affected runners interpret a detached prefix as another code path.
        legacy = subprocess.run([tool, '-d', '--extract-certificates', self.work / 'old', tool],
                                cwd=self.work, capture_output=True)
        accepted = not legacy.returncode and (self.work / 'old0').is_file()
        print('macOS certificate extraction verified. Separate prefix accepted:', accepted)

    @unittest.skipUnless(sys.platform == 'darwin', 'Requires the Apple system codesign tool')
    def test_macos_round_trips_signed_xml_entitlements_without_a_signing_identity(self):
        # A throwaway local program exercises the real display format. Never run
        # the program, consult Keychain, or change a system or production binary.
        tool = self.work / 'fixture'
        plist = self.work / 'fixture.plist'
        claims = {'com.apple.security.app-sandbox': True, 'com.apple.security.network.client': False,
                  'com.apple.security.application-groups': ['group.example.fixture']}
        plist.write_bytes(plistlib.dumps(claims))
        subprocess.run(['xcrun', '--sdk', 'macosx', 'clang', '-x', 'c', '-', '-o', tool],
                       input=b'int main(void) { return 0; }', capture_output=True, check=True)
        subprocess.run(['codesign', '--force', '--sign', '-', '--timestamp=none', '--entitlements', plist, tool],
                       capture_output=True, check=True)
        subprocess.run(['codesign', '--verify', '--strict', tool], capture_output=True, check=True)
        self.assertEqual(release.read_signed_entitlements(tool, 'Ad hoc fixture'), claims)
        default = subprocess.run(['codesign', '-d', '--entitlements', '-', tool],
                                 capture_output=True, check=True).stdout
        self.assertTrue(default.strip())
        try:
            matches = signing.decode_dict(default, 'Default display is not a plist.') == claims
        except Held:
            matches = False
        print('macOS signed XML entitlements verified. Default display matched as plist:', matches)


if __name__ == '__main__':
    unittest.main()
