import gzip
import io
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
import zipfile

from check_play_bundle import PACKAGE, PUBLIC, check_assets, check_manifest, check_sensitive_files, check_source, main

MANIFEST = f'''<manifest xmlns:android="http://schemas.android.com/apk/res/android"
    package="{PACKAGE}" android:versionCode="12" android:compileSdkVersion="36">
    <uses-sdk android:minSdkVersion="24" android:targetSdkVersion="36"/>
    <application android:allowBackup="false" android:fullBackupContent="false">
      <activity android:name="{PACKAGE}.MainActivity"><intent-filter>
        <data android:host="auth-callback" android:scheme="movo"/>
        <data android:host="log" android:scheme="movo"/>
        <data android:host="wear-log" android:scheme="movo"/>
        <data android:host="friend" android:scheme="movo"/>
      </intent-filter></activity>
    </application>
</manifest>'''


class PlayBundleTest(unittest.TestCase):
    def test_manifest(self):
        check_manifest(MANIFEST, '12')
        for before, after in [(PACKAGE, PACKAGE + '.authcheck'), ('12', '11'), ('24', '22'),
                              ('compileSdkVersion="36"', 'compileSdkVersion="35"'), ('targetSdkVersion="36"', 'targetSdkVersion="35"'),
                              ('auth-callback', 'wrong'), ('wear-log', 'wrong'), ('"movo"', '"movo-authcheck"'),
                              ('false', 'true'), ('<application', '<application android:debuggable="true"'),
                              ('<application', '<application android:usesCleartextTraffic="true"'),
                              ('<application', '<application android:testOnly="true"')]:
            with self.subTest(after=after), self.assertRaises(ValueError):
                check_manifest(MANIFEST.replace(before, after), '12')

    def test_clean_source_stamp_and_seasonal_provenance(self):
        commit = '1' * 40
        artwork = 'a' * 64
        with tempfile.TemporaryDirectory() as folder, patch.dict('os.environ', RUNNER_TEMP=folder):
            web = Path(folder)
            stamp = web / '.well-known/movo-release.json'
            stamp.parent.mkdir()
            stamp.write_text(json.dumps({'commit': commit}))
            check_source(web, commit, '')
            with self.assertRaises(ValueError):
                check_source(web, '2' * 40, '')
            stamp.write_text(json.dumps({'commit': None}))
            with self.assertRaises(ValueError):
                check_source(web, commit, '')
            record = web / 'branding-assets/branding-provenance.json'
            record.parent.mkdir()
            record.write_text(json.dumps({'masterSha256': artwork}))
            check_source(web, commit, artwork)
            with self.assertRaises(ValueError):
                check_source(web, commit, 'b' * 64)

    def test_assets(self):
        with tempfile.TemporaryDirectory() as directory:
            web = Path(directory)
            (web / 'index.html').write_bytes(b'expected')

            model = 'ocr/lang/eng.traineddata'
            (web / 'ocr/lang').mkdir(parents=True)
            (web / (model + '.gz')).write_bytes(gzip.compress(b'model'))
            (web / '.well-known').mkdir()
            (web / '.well-known/security.txt').write_bytes(b'web-only')

            def check(files, **config):
                with zipfile.ZipFile(io.BytesIO(), 'w') as archive:
                    archive.writestr('base/assets/capacitor.config.json', json.dumps({
                        'appId': PACKAGE, 'loggingBehavior': 'none', **config}))
                    for name, content in files.items():
                        archive.writestr(PUBLIC + name, content)
                    check_assets(archive, web)

            valid = {model: b'model', 'index.html': b'expected', 'cordova.js': b'', 'cordova_plugins.js': b''}
            check(valid)
            for files in [{}, {**valid, model: b'wrong'}, {**valid, 'index.html': b'changed'}, {**valid, 'cordova.js': b'injected'},
                          {**valid, 'extra.js': b'extra'}]:
                with self.assertRaises(ValueError):
                    check(files)
            (web / 'source.js.map').write_bytes(b'map')
            with self.assertRaisesRegex(ValueError, 'source maps'):
                check({**valid, 'source.js.map': b'map'})
            (web / 'source.js.map').unlink()
            with self.assertRaises(ValueError):
                check(valid, server={'url': 'http://localhost'})
            with self.assertRaises(ValueError):
                check(valid, loggingBehavior='debug')
            with self.assertRaises(ValueError):
                check(valid, android={'webContentsDebuggingEnabled': True})

    def test_sensitive_files(self):
        for name, content in [('upload.jks', b'placeholder'), ('.env.production', b'dummy'),
                              ('config.json', b'{"type": "service_account"}'),
                              ('main.js', b'-----BEGIN PRIVATE KEY-----')]:
            with self.subTest(name=name), zipfile.ZipFile(io.BytesIO(), 'w') as archive:
                archive.writestr('base/assets/' + name, content)
                with self.assertRaisesRegex(ValueError, 'sensitive'):
                    check_sensitive_files(archive)

    def test_reject_untrusted_tool_before_execution(self):
        with self.assertRaisesRegex(ValueError, 'checksum'):
            main(__file__, 'unused', '12')


if __name__ == '__main__':
    unittest.main()
