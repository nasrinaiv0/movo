"""Check Apple-returned CMS profiles before installation. No profile contents in logs."""
import sys
import tempfile
from pathlib import Path
from signing import Held, read_profile, validate_profile

bundle, team, fingerprint, *options = sys.argv[1:]
if options not in ([], ['grouped']):
    sys.exit(1)
with tempfile.TemporaryDirectory() as directory:
    path = Path(directory) / 'profile.mobileprovision'
    path.write_bytes(sys.stdin.buffer.read())
    profile = read_profile(path, bundle)
    try:
        validate_profile(profile, bundle, team, fingerprint, bool(options))
    except Held:
        sys.exit(2)
