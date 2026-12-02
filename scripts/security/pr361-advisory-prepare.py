"""PR361 disposable dependency candidate, never a production source update."""
import hashlib
import json
import os
import pathlib
import subprocess
import sys

ROOT = pathlib.Path(__file__).resolve().parents[2]
SOURCE = ROOT / 'source'
TEMP = pathlib.Path(os.environ['RUNNER_TEMP']).resolve()
INPUT = TEMP / 'pr361-prior'
OUT = TEMP / 'pr361-evidence'
BASE = '3f9944e43df1c4542391f5ba3287decd4540d180'

def require(condition, message):
    if not condition:
        raise RuntimeError(message)

def digest(p):
    return hashlib.sha256(p.read_bytes()).hexdigest()

def read(p):
    return json.loads(p.read_bytes())

def write(p, data):
    p.write_text(json.dumps(data, indent=2) + '\n', encoding='utf-8')

def git(*args):
    return subprocess.check_output(['git', '-C', str(SOURCE), *args], text=True).strip()

def prod(lock):
    return {k: v for k,v in lock['packages'].items() if k and v.get('dev') is not True}

def exact_source():
    require(git('rev-parse', 'HEAD') == BASE, 'source SHA mismatch')
    require(git('rev-parse', 'HEAD:package-lock.json') == '7345947352651df5db196daecbf67ad92ae2996d', 'source lock mismatch')

def prepare():
    exact_source()
    require(not git('status', '--porcelain'), 'source must start clean')
    OUT.mkdir(parents=True, exist_ok=True)
    manifest = read(SOURCE / 'package.json')
    original = read(SOURCE / 'package-lock.json')
    require(len(prod(original)) == 163, 'unexpected production graph')
    for name, expected in [
        ('package.json', '09360c620ffa7ce1fffcc5bb6b67cf71b0e80a3319c8277f593f05ccdbf98ac2'),
        ('package-lock.json', '94ff599e8089de7ed99ec2b2025beacbe3456ba479188680c4a8fb93a77f128e')]:
        require(digest(INPUT / name) == expected, 'prior evidence hash mismatch: ' + name)
    prior = read(INPUT / 'package.json')
    candidate = read(INPUT / 'package-lock.json')
    require(prod(candidate) == prod(original), 'prior candidate production graph differs')
    require(candidate['packages'][''] == original['packages'][''], 'root lock record differs')
    require(all(prior['overrides'].get(k) == v for k,v in manifest['overrides'].items()), 'original overrides changed')
    require(prior['overrides']['@capacitor/cli'] == {'tar':'8.0.0'}, 'unexpected prior tar override')
    manifest['overrides'] = prior['overrides']
    manifest['overrides']['@capacitor/cli']['tar'] = '8.0.2'
    tar = candidate['packages']['node_modules/tar']
    require(tar['version'] == '8.0.0' and tar.get('dev') is True, 'unexpected prior tar record')
    del candidate['packages']['node_modules/tar']
    write(OUT / 'original-lock.json', original)
    write(OUT / 'original-manifest.json', read(SOURCE / 'package.json'))
    write(SOURCE / 'package.json', manifest)
    write(SOURCE / 'package-lock.json', candidate)
    (OUT / 'source-head.txt').write_text(BASE + '\n', encoding='utf-8')

def verify():
    exact_source()
    original = read(OUT / 'original-lock.json')
    lock = read(SOURCE / 'package-lock.json')
    manifest = read(SOURCE / 'package.json')
    old = read(OUT / 'original-manifest.json')
    require({k:v for k,v in manifest.items() if k!='overrides'} == {k:v for k,v in old.items() if k!='overrides'}, 'manifest changes outside overrides')
    require(prod(lock) == prod(original) and len(prod(lock)) == 163, 'production graph changed')
    require(lock['packages'][''] == original['packages'][''], 'root lock record changed')
    require(lock['packages']['node_modules/@capacitor/cli'] == original['packages']['node_modules/@capacitor/cli'], 'Capacitor record changed')
    expected = {'tar':{'8.0.2'}, 'cross-spawn':{'7.1.0'}, 'webpack-dev-server':{'5.2.6'}, 'webpack-dev-middleware':{'7.4.6'}}
    for name, versions in expected.items():
        entries = [v for k,v in lock['packages'].items() if k.rsplit('node_modules/',1)[-1] == name]
        require(entries and {v['version'] for v in entries} == versions and all(v.get('dev') is True for v in entries), 'incorrect target: ' + name)
    diff = [{'path':k,'before':original['packages'].get(k),'after':lock['packages'].get(k)}
            for k in sorted(set(original['packages']) | set(lock['packages']))
            if original['packages'].get(k) != lock['packages'].get(k)]
    require(all(v is None or v.get('dev') is True for d in diff for v in (d['before'],d['after'])), 'non-dev record changed')
    for n in ['package.json','package-lock.json']:
        (OUT / n).write_bytes((SOURCE / n).read_bytes())
    write(OUT / 'graph-diff.json', diff)
    write(OUT / 'provenance.json', {'source':BASE,'productionRecords':163,'tar':'8.0.2','package':digest(SOURCE/'package.json'),'lock':digest(SOURCE/'package-lock.json')})

def finish():
    exact_source()
    for n in ['package.json','package-lock.json']:
        require(digest(SOURCE/n) == digest(OUT/n), n + ' changed after resolution')
    files = {p.relative_to(SOURCE/'build').as_posix():digest(p) for p in sorted((SOURCE/'build').rglob('*')) if p.is_file()}
    require('index.html' in files and 'asset-manifest.json' in files, 'missing production build output')
    write(OUT/'build-manifest.json', files)

def checksums():
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT/'SHA256SUMS').write_text(''.join(f'{digest(p)}  {p.relative_to(OUT).as_posix()}\n' for p in sorted(OUT.rglob('*')) if p.is_file() and p.name!='SHA256SUMS'), encoding='utf-8')

if __name__ == '__main__':
    {'prepare':prepare,'verify':verify,'finish':finish,'checksums':checksums}[sys.argv[1]]()
