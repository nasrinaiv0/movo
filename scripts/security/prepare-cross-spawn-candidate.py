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
targets = {"cross-spawn": "7.1.0", "glob": "14.0.6"}
verified = {}
for name, version in targets.items():
    meta = json.loads(npm("view", f"{name}@{version}", "--json", "--registry", registry, capture=True))
    dist = meta["dist"]
    assert meta["version"] == version
    assert dist["tarball"] == registry + f"{name}/-/{name}-{version}.tgz"
    packed = json.loads(npm("pack", f"{name}@{version}", "--ignore-scripts", "--json", "--registry", registry, capture=True))[0]
    archive = work / packed["filename"]
    assert sha512(archive) == dist["integrity"] == packed["integrity"], "Registry tarball integrity mismatch"
    verified[name] = {"version": version, "dist": dist, "tarball_sha512": sha512(archive)}
# npm pkg set interprets dots in rimraf@6.1.4 as path separators.
# Construct the exact scoped override object, rather than an invalid nested key.
manifest_file = work / "package.json"
manifest = json.loads(manifest_file.read_text())
manifest.setdefault("overrides", {})["cross-spawn"] = "7.1.0"
manifest["overrides"]["rimraf@6.1.4"] = {"glob": "14.0.6"}
manifest_file.write_text(json.dumps(manifest, indent=2) + "\n")
npm("install", "--package-lock-only", "--ignore-scripts", "--no-audit", "--fund=false", "--registry", registry)
old = json.loads((ROOT / "package-lock.json").read_text())
new = json.loads((work / "package-lock.json").read_text())
old_manifest = json.loads((ROOT / "package.json").read_text())
new_manifest = json.loads((work / "package.json").read_text())
old_manifest.setdefault("overrides", {})["cross-spawn"] = "7.1.0"
old_manifest["overrides"]["rimraf@6.1.4"] = {"glob": "14.0.6"}
assert old_manifest == new_manifest, "Unrelated package manifest change"
paths = set(old["packages"]) | set(new["packages"])
changed = sorted(p for p in paths if old["packages"].get(p) != new["packages"].get(p))
# The registry's glob patch updates its existing minimatch subtree. Only the
# observed development-only closure may change; every surviving changed
# entry must independently match registry metadata and downloaded tarball.
required = {"node_modules/cross-spawn", "node_modules/rimraf/node_modules/glob"}
allowed = required | {
    "node_modules/@isaacs/nonrecursive-glob-match",
    "node_modules/rimraf/node_modules/balanced-match",
    "node_modules/rimraf/node_modules/brace-expansion",
    "node_modules/rimraf/node_modules/minimatch",
}
assert set(changed) <= allowed, f"Unexpected lockfile drift: {changed}"
for path in changed:
    before = old["packages"].get(path)
    item = new["packages"].get(path)
    assert before is None or before.get("dev") is True
    if item is None:
        assert path not in required, f"Required package removed: {path}"
        continue
    assert item.get("dev") is True
    name = path.rsplit("node_modules/", 1)[-1]
    if name in targets:
        continue  # Verified above, with lockfile assertions below.
    version = item["version"]
    meta = json.loads(npm("view", f"{name}@{version}", "--json", "--registry", registry, capture=True))
    assert meta["name"] == name and meta["version"] == version
    dist = meta["dist"]
    assert dist["tarball"].startswith(registry)
    packed = json.loads(npm("pack", f"{name}@{version}", "--ignore-scripts", "--json", "--registry", registry, capture=True))[0]
    assert sha512(work / packed["filename"]) == dist["integrity"] == packed["integrity"]
    assert item.get("integrity") == dist["integrity"] and item.get("resolved") == dist["tarball"]
    assert item.get("dependencies", {}) == meta.get("dependencies", {})
    verified[name] = {"version": version, "dist": dist, "tarball_sha512": dist["integrity"]}
for path, name in (("node_modules/cross-spawn","cross-spawn"),("node_modules/rimraf/node_modules/glob","glob")):
    item = new["packages"][path]
    metadata = verified[name]
    assert item["version"] == targets[name] and item["integrity"] == metadata["dist"]["integrity"] and item["resolved"] == metadata["dist"]["tarball"]
    assert item.get("dev") is True, f"Unexpected production exposure: {path}"
assert all(v["version"] == "7.1.0" for path,v in new["packages"].items() if path.endswith("/cross-spawn"))
npm("ci", "--ignore-scripts", "--no-audit", "--fund=false", "--registry", registry)
# An ordinary audit exit code of 1 can mean existing baseline findings; the
# unchanged regression gate determines whether those findings are allowed.
audit = subprocess.run(["npx","--yes","npm@11.19.1","audit","--json","--registry",registry],
                       cwd=work, text=True, capture_output=True, timeout=120)
assert audit.returncode in (0,1), "npm audit did not complete"
report = json.loads(audit.stdout)
assert not report.get("error") and isinstance(report.get("vulnerabilities"),dict)
(evidence / "audit.json").write_text(audit.stdout)
for name in ("package.json","package-lock.json"):
    shutil.copyfile(work/name,evidence/name)
# Retain evidence even when the unchanged advisory gate fails. A diagnostic
# artifact is NOT approval: acceptance requires an explicit passing status.
gate = subprocess.run(["node",str(ROOT/"scripts/security/check-advisory-regression.cjs"),str(evidence/"audit.json"),str(work/"package-lock.json")],check=False)
production = subprocess.run(["npx","--yes","npm@11.19.1","audit","--omit=dev","--registry",registry],cwd=work,check=False,timeout=120)
accepted = gate.returncode == 0 and production.returncode == 0 and not ({"cross-spawn","glob"} & set(report["vulnerabilities"]))
(evidence/"provenance.json").write_text(json.dumps({"head":HEAD,"registry":registry,"targets":verified,"changed_packages":changed,"advisory_gate_exit":gate.returncode,"production_audit_exit":production.returncode,"accepted":accepted,"sha256":{name:hashlib.sha256((evidence/name).read_bytes()).hexdigest() for name in ("package.json","package-lock.json","audit.json")}},indent=2)+"\n")
if not accepted:
    raise SystemExit("Candidate failed unchanged advisory acceptance; diagnostic artifact only")
print("PASS: registry tarball hashes, minimal lockfile diff, npm ci, existing audit gates; candidate only")
