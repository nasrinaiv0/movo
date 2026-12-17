"""Check native AAB libraries before artifact upload. APK zip alignment and
runtime behavior still need bundletool and a device with 16 KB pages.
"""
import re
import struct
import sys
import zipfile

PAIRS = {'armeabi-v7a': 'arm64-v8a', 'x86': 'x86_64'}
MACHINES = {'arm64-v8a': 183, 'x86_64': 62}
PAGE = 16384
HEADER = struct.Struct('<16sHHIQQQIHHHHHH')
PROGRAM = struct.Struct('<IIQQQQQQ')


def check_loads(stream, abi, entry):
    data = stream.read(HEADER.size)
    if len(data) != HEADER.size:
        raise ValueError(f'Truncated ELF header in {entry.filename}')
    ident, kind, machine, version, _, start, _, _, size, stride, count, *_ = HEADER.unpack(data)
    if (not ident.startswith(b'\x7fELF\x02\x01\x01') or kind != 3 or version != 1
            or machine != MACHINES[abi] or size != HEADER.size or stride != PROGRAM.size
            or start < size or start + count * stride > entry.file_size):
        raise ValueError(f'Invalid {abi} shared library in {entry.filename}')
    stream.seek(start)
    found = False
    for _ in range(count):
        segment, _, offset, virtual, _, length, memory, alignment = PROGRAM.unpack(stream.read(stride))
        if segment != 1:  # PT_LOAD
            continue
        found = True
        if (alignment < PAGE or alignment & (alignment - 1) or (virtual - offset) % alignment
                or offset + length > entry.file_size or length > memory):
            raise ValueError(f'Invalid or incompatible 16 KB load segment in {entry.filename}')
    if not found:
        raise ValueError(f'No load segments in {entry.filename}')


def inspect_bundle(source):
    if not zipfile.is_zipfile(source):
        raise ValueError('Expected an Android App Bundle')
    with zipfile.ZipFile(source) as archive:
        names = set(archive.namelist())
        if 'base/manifest/AndroidManifest.xml' not in names or len(names) != len(archive.infolist()):
            raise ValueError('Missing base manifest or duplicate entries')
        libraries = 0
        for entry in archive.infolist():
            match = re.fullmatch(r'([^/]+)/lib/([^/]+)/([^/]+\.so)', entry.filename)
            if not match:
                continue
            module, abi, library = match.groups()
            libraries += 1
            if abi in PAIRS:
                if f'{module}/lib/{PAIRS[abi]}/{library}' not in names:
                    raise ValueError(f'Missing 64-bit counterpart for {entry.filename}')
            elif abi in MACHINES:
                with archive.open(entry) as stream:
                    check_loads(stream, abi, entry)
            else:
                raise ValueError(f'Unreviewed ABI in {entry.filename}')
        return libraries


if __name__ == '__main__':
    total = inspect_bundle(sys.argv[1])
    print(f'Checked {total} native libraries for ABI coverage and 64-bit ELF load alignment.')
