"""Isolated CI only. No credentials, git writes, deployment or advisory exceptions."""
import base64
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess

ROOT = Path(__file__).resolve().parents[2]
if os.environ.get("GITHUB_ACTIONS") != "true" or not os.environ.get("RUNNER_TEMP"):
    raise SystemExit("Requires isolated GitHub Actions runner")
HEAD = subprocess.check_output(["git", "rev-parse", "HEAD"], cwd=ROOT, text=True).strip()
if HEAD != os.environ.get("MOVO_HEAD"):
    raise SystemExit("Candidate provenance mismatch")
work = Path(os.environ["RUNNER_TEMP"]) / "movo-cross-spawn-candidate"
work.mkdir(exist_ok=False)
evidence = work / "evidence"
evidence.mkdir()
for name in ("package.json", "package-lock.json"):
    shutil.copyfile(ROOT / name, work / name)

def npm(*args, capture=False):
    return subprocess.run(["npx", "--yes", "npm@11.19.1", *args],
                          cwd=work, check=True, text=True,
                          stdout=subprocess.PIPE if capture else None, timeout=300).stdout

def sha512(path):
    return "sha512-" + base64.b64encode(hashlib.sha512(path.read_bytes()).digest()).decode()

registry = "https://registry.npmjs.org/"
meta = json.loads(npm("view", "cross-spawn@7.1.0", "--json", "--registry", registry, capture=True))
dist = meta["dist"]
assert meta["version"] == "7.1.0"
assert dist["tarball"] == registry + "cross-spawn/-/cross-spawn-7.1.0.tgz"
packed = json.loads(npm("pack", "cross-spawn@7.1.0", "--ignore-scripts", "--json", "--registry", registry, capture=True))[0]
archive = work / packed["filename"]
assert sha512(archive) == dist["integrity"] == packed["integrity"], "Registry tarball integrity mismatch"
npm("pkg", "set", "overrides.cross-spawn=7.1.0")
npm("install", "--package-lock-only", "--ignore-scripts", "--no-audit", "--fund=false", "--registry", registry)
old = json.loads((ROOT / "package-lock.json").read_text())
new = json.loads((work / "package-lock.json").read_text())
old_manifest = json.loads((ROOT / "package.json").read_text())
new_manifest = json.loads((work / "package.json").read_text())
old_manifest.setdefault("overrides", {})["cross-spawn"] = "7.1.0"
assert old_manifest == new_manifest, "Unrelated package manifest change"
paths = set(old["packages"]) | set(new["packages"])
changed = sorted(p for p in paths if old["packages"].get(p) != new["packages"].get(p))
assert changed and all(p.endswith("/cross-spawn") for p in changed), f"Unrelated lockfile drift: {changed}"
patched = [v for p,v in new["packages"].items() if p.endswith("/cross-spawn")]
assert patched and all(v["version"] == "7.1.0" and v["integrity"] == dist["integrity"] and v["resolved"] == dist["tarball"] for v in patched)
npm("ci", "--ignore-scripts", "--no-audit", "--fund=false", "--registry", registry)
# An ordinary audit exit code of 1 can mean existing baseline findings; the
# unchanged regression gate determines whether those findings are allowed.
audit = subprocess.run(["npx","--yes","npm@11.19.1","audit","--json","--registry",registry],
                       cwd=work, text=True, capture_output=True, timeout=120)
assert audit.returncode in (0,1), "npm audit did not complete"
report = json.loads(audit.stdout)
assert not report.get("error") and "cross-spawn" not in report["vulnerabilities"]
(evidence / "audit.json").write_text(audit.stdout)
subprocess.run(["node",str(ROOT/"scripts/security/check-advisory-regression.cjs"),str(evidence/"audit.json"),str(work/"package-lock.json")],check=True)
npm("audit","--omit=dev","--registry",registry)
for name in ("package.json","package-lock.json"):
    shutil.copyfile(work/name,evidence/name)
(evidence/"provenance.json").write_text(json.dumps({"head":HEAD,"version":meta["version"],"registry":registry,"dist":dist,"changed_packages":changed,"sha256":{name:hashlib.sha256((evidence/name).read_bytes()).hexdigest() for name in ("package.json","package-lock.json","audit.json")}},indent=2)+"\n")
print("PASS: registry tarball hash, minimal lockfile diff, npm ci, existing audit gates; candidate only")
