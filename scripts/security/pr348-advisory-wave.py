"""Exact-source Windows and corrected SVG acceptance; scratch only."""
import hashlib,json,os,pathlib,subprocess,sys
ROOT=pathlib.Path(os.environ['GITHUB_WORKSPACE']).resolve()
TEMP=pathlib.Path(os.environ['RUNNER_TEMP']).resolve()
IN=TEMP/'platform-input'
SCRATCH=TEMP/'platform-scratch'
OUT=TEMP/'platform-evidence'
SOURCE='5149420f577ce8f0071c8bd77c7bd56ab41069b5'
VARIANT=os.environ['VARIANT']
PINS={
'baseline':('93310ba3e8fdcde7bc6d37f0d5d52adf072fb63e4ea559833f0dcbace0fa1997','aaf52fbf3abbfe9324f4f1c0a3b4059caad6e6fb92cbf6d6a9711e08cd2e92ea','85fe9b24a237c8ace14d613215dd7b2a1dba9d84f5a0210be83c0202d29ef14e',14,'14.0.6'),
'svg':('e2aadc1b7c63fb4ef8012605149721e685b93935d321b405772a48943aa208ce','7f548f5e60ec9a7997a8da5747aa7eba2fd5f3ad8a2119050792c4d75f6f19a8','5825a219ffccf9287d4b3185fefdc53e5c62bef8db973077cb6d3ab33c5f5f7e',113,'14.0.7')}
TARGETS={'node_modules/websocket-driver':('0.7.5','0.8.1'),'node_modules/http-proxy-middleware':('2.0.11','2.0.12'),'node_modules/ws':('7.5.13','7.5.14'),'node_modules/webpack-dev-server/node_modules/ws':('8.22.1','8.23.0'),'node_modules/terser':('5.51.2','5.51.3'),'node_modules/node-forge':('1.4.3','1.4.4')}
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def read(p):return json.loads(p.read_bytes())
def git(root,*args):return subprocess.check_output(['git','-C',str(root),*args],text=True).strip()
def prod(l):return l['packages'][''],{k:v for k,v in l['packages'].items() if k and v.get('dev') is not True}
def source_ok():
    assert git(ROOT,'rev-parse','HEAD')==SOURCE and git(ROOT,'status','--porcelain')==''
    assert not SCRATCH.is_relative_to(ROOT) and not SCRATCH.is_symlink()
    raw=subprocess.check_output(['git','-C',str(ROOT),'cat-file','blob',SOURCE+':package-lock.json'])
    expected='fd84e3f93f7eb2435fa43e73364c44646069792109a03ae73211d5162e77a295'
    assert hashlib.sha256(raw).hexdigest()==expected
    current=(ROOT/'package-lock.json').read_bytes()
    assert current==raw, f'checkout bytes differ: sha256={hashlib.sha256(current).hexdigest()}, CRLF={current.count(bytes([13,10]))}'
    assert hashlib.sha256(current).hexdigest()==expected
def check_lock(lock):
    orig=read(ROOT/'package-lock.json')
    assert lock['lockfileVersion']==orig['lockfileVersion']==3
    assert prod(lock)==prod(orig) and len(prod(lock)[1])==163
    entries=lock['packages']
    assert entries['node_modules/cross-spawn']['version']=='7.1.0' and entries['node_modules/cross-spawn']['dev'] is True
    assert entries['node_modules/rimraf/node_modules/glob']['version']==PINS[VARIANT][4]
    assert entries['node_modules/rimraf/node_modules/glob']['dev'] is True
    assert entries['node_modules/glob']==orig['packages']['node_modules/glob']
def prepare():
    source_ok()
    pins=PINS[VARIANT]
    assert sha(IN/'SHA256SUMS')==pins[0]
    seen=set()
    for line in (IN/'SHA256SUMS').read_text().splitlines():
        digest,name=line.split(maxsplit=1);p=IN/name
        assert p.resolve().is_relative_to(IN) and p.is_file() and not p.is_symlink() and p.resolve() not in seen
        assert sha(p)==digest
        seen.add(p.resolve())
    assert len(seen)==pins[3] and seen=={p.resolve() for p in IN.rglob('*') if p.is_file() and p.name!='SHA256SUMS'}
    assert (IN/'source-head.txt').read_text().strip()==SOURCE
    assert sha(IN/'package.json')==pins[1] and sha(IN/'package-lock.json')==pins[2]
    package=read(IN/'package.json')
    original=read(ROOT/'package.json')
    assert {k:v for k,v in package.items() if k!='overrides'}=={k:v for k,v in original.items() if k!='overrides'}
    expected=dict(original['overrides'],**{'cross-spawn':'7.1.0','rimraf@6.1.4':{'glob':pins[4]}})
    if VARIANT=='svg':expected.update({'react-scripts@5.0.1':{'@svgr/webpack':'6.5.1'},'@svgr/plugin-svgo@6.5.1':{'svgo':'2.8.4'}})
    assert package['overrides']==expected
    check_lock(read(IN/'package-lock.json'))
    subprocess.run(['git','-C',str(ROOT),'worktree','add','--detach',str(SCRATCH),SOURCE],check=True)
    if VARIANT=='svg':
        # Only invalidate verified dev-only affected entries in a disposable seed.
        lock=read(IN/'package-lock.json')
        for path,(old,new) in TARGETS.items():
            entry=lock['packages'][path]
            assert entry['version']==old and entry['dev'] is True
        overrides=package['overrides']
        additions={'websocket-driver':'0.8.1','http-proxy-middleware':'2.0.12','ws@7':'7.5.14','ws@8':'8.23.0','terser':'5.51.3','node-forge':'1.4.4'}
        assert not set(additions).intersection(overrides)
        overrides.update(additions)
        for path in TARGETS:del lock['packages'][path]
        (SCRATCH/'package.json').write_bytes((json.dumps(package,indent=2)+'\n').encode())
        (SCRATCH/'package-lock.json').write_bytes((json.dumps(lock,indent=2)+'\n').encode())
    else:
        (SCRATCH/'package.json').write_bytes((IN/'package.json').read_bytes())
        (SCRATCH/'package-lock.json').write_bytes((IN/'package-lock.json').read_bytes())
    (OUT/'source-head.txt').write_text(SOURCE+'\n')
def verify():
    source_ok()
    assert git(SCRATCH,'rev-parse','HEAD')==SOURCE
    for n in ('package.json','package-lock.json'):(OUT/n).write_bytes((SCRATCH/n).read_bytes())
    lock=read(SCRATCH/'package-lock.json')
    check_lock(lock)
    if VARIANT=='baseline':assert sha(SCRATCH/'package-lock.json')==PINS[VARIANT][2]
    else:
        assert read(SCRATCH/'package.json')['overrides']['rimraf@6.1.4']['glob']=='14.0.7'
        # Verify all resolved copies rather than assuming hoisting stayed the same.
        expected_versions={'websocket-driver':{'0.8.1'},'http-proxy-middleware':{'2.0.12'},'ws':{'7.5.14','8.23.0'},'terser':{'5.51.3'},'node-forge':{'1.4.4'}}
        for name,versions in expected_versions.items():
            entries=[v for k,v in lock['packages'].items() if k.rsplit('node_modules/',1)[-1]==name]
            assert entries and {v['version'] for v in entries}==versions and all(v.get('dev') is True for v in entries), (name,entries)
        before=read(IN/'package-lock.json')['packages'];after=lock['packages']
        diff=[{'path':k,'before':before.get(k),'after':after.get(k)} for k in sorted(set(before)|set(after)) if before.get(k)!=after.get(k)]
        assert all(v is None or v.get('dev') is True for d in diff for v in (d['before'],d['after']))
        (OUT/'graph-diff.json').write_text(json.dumps(diff,indent=2)+'\n')
    (OUT/'provenance.json').write_text(json.dumps({'source':SOURCE,'variant':VARIANT,'platform':sys.platform,'productionRecords':163,'package':sha(SCRATCH/'package.json'),'lock':sha(SCRATCH/'package-lock.json')},indent=2)+'\n')
def finish():
    source_ok()
    assert git(SCRATCH,'rev-parse','HEAD')==SOURCE
    for name in ('package.json','package-lock.json'):assert sha(SCRATCH/name)==sha(OUT/name)
    files={}
    for p in sorted((SCRATCH/'build').rglob('*')):
        if p.is_file():files[p.relative_to(SCRATCH/'build').as_posix()]=sha(p)
    assert 'index.html' in files and 'asset-manifest.json' in files
    (OUT/'build-manifest.json').write_text(json.dumps(files,indent=2)+'\n')
def checksums():
    OUT.mkdir(exist_ok=True)
    files=[p for p in sorted(OUT.rglob('*')) if p.is_file() and p.name!='SHA256SUMS']
    (OUT/'SHA256SUMS').write_text(''.join(f'{sha(p)}  {p.relative_to(OUT).as_posix()}\n' for p in files))
if __name__=='__main__':
    {'prepare':prepare,'verify':verify,'finish':finish,'checksums':checksums}[sys.argv[1]]()
