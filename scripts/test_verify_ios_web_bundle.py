import shutil
import tempfile
import unittest
from pathlib import Path
from verify_ios_web_bundle import verify


class BundleTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.build = Path(self.temp.name) / 'build'
        self.bundle = Path(self.temp.name) / 'public'
        for name in ('index.html', 'asset-manifest.json', 'static/js/main.js', 'static/css/main.css'):
            path = self.build / name
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text(name, encoding='utf-8')
        shutil.copytree(self.build, self.bundle)

    def test_exact_assets(self):
        self.assertEqual(len(verify(self.build, self.bundle)), 4)

    def test_stale_javascript(self):
        (self.bundle / 'static/js/main.js').write_text('stale', encoding='utf-8')
        with self.assertRaisesRegex(ValueError, 'mismatch'):
            verify(self.build, self.bundle)

    def test_missing_asset(self):
        (self.bundle / 'static/css/main.css').unlink()
        with self.assertRaisesRegex(ValueError, 'missing'):
            verify(self.build, self.bundle)

    def test_missing_generated_assets(self):
        (self.build / 'static/js/main.js').unlink()
        with self.assertRaisesRegex(ValueError, 'missing generated js'):
            verify(self.build, self.bundle)

    def test_linked_asset(self):
        path = self.bundle / 'index.html'
        path.unlink()
        path.symlink_to(self.build / 'index.html')
        with self.assertRaisesRegex(ValueError, 'linked'):
            verify(self.build, self.bundle)


if __name__ == '__main__':
    unittest.main()
