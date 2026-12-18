import io
import struct
import unittest
import zipfile
from check_android_bundle import inspect_bundle


def library(alignment=16384, machine=183, offset=0):
    ident = b'\x7fELF\x02\x01\x01' + bytes(9)
    header = struct.pack('<16sHHIQQQIHHHHHH', ident, 3, machine, 1, 0, 64, 0, 0, 64, 56, 1, 0, 0, 0)
    return header + struct.pack('<IIQQQQQQ', 1, 5, offset, 0, 0, 64, 64, alignment)


def bundle(entries):
    stream = io.BytesIO()
    with zipfile.ZipFile(stream, 'w') as archive:
        archive.writestr('base/manifest/AndroidManifest.xml', b'test')
        for name, data in entries.items():
            archive.writestr(name, data)
    return stream


ARM = 'base/lib/arm64-v8a/libexample.so'
ARM32 = 'base/lib/armeabi-v7a/libexample.so'


class BundleTests(unittest.TestCase):
    def test_no_native_code(self):
        self.assertEqual(inspect_bundle(bundle({})), 0)
        with self.assertRaises(ValueError):
            inspect_bundle(io.BytesIO(b'not a bundle'))

    def test_load_alignment_and_architecture(self):
        self.assertEqual(inspect_bundle(bundle({ARM: library(), 'base/lib/x86_64/liba.so': library(65536, 62)})), 2)
        for data in [library(4096), library(20000), library(offset=1), library(machine=62), library()[:68], b'garbage']:
            with self.subTest(data=data), self.assertRaises(ValueError):
                inspect_bundle(bundle({ARM: data}))

    def test_matching_64_bit_library_per_module(self):
        self.assertEqual(inspect_bundle(bundle({ARM32: b'32', ARM: library()})), 2)
        for wrong in [{}, {ARM.replace('base/', 'extra/'): library()}, {ARM.replace('example', 'other'): library()}]:
            with self.assertRaisesRegex(ValueError, '64-bit'):
                inspect_bundle(bundle({ARM32: b'32', **wrong}))


if __name__ == '__main__':
    unittest.main()
