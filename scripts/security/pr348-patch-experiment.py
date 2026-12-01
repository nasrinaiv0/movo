"""Fail-closed scratch-only remediation experiment. No source dependency writes."""
import hashlib,json,os,pathlib,subprocess,sys
SOURCE="5149420f577ce8f0071c8bd77c7bd56ab41069b5"
PINS={
'baseline':{'package.json':'494b8c28851391efd495bbb4fb970a3fd8d0f7c111ac06d1fc482b8092ce4694','package-lock.json':'fd84e3f93f7eb2435fa43e73364c44646069792109a03ae73211d5162e77a295'},
'svg':{'package.json':'ca5e7cbc51a0f62b96e4763ac5a67297abe000dfcd5dd6f939eddcda002ce7a1','package-lock.json':'94f3d85ccfbf1371f9dce69e8c567b9c543eaa312ff5809fc7ba1c088e6abc1e'}}
root=pathlib.Path(os.environ['GITHUB_WORKSPACE']).resolve()
tmp=pathlib.Path(os.environ['RUNNER_TEMP']).resolve()
variant=os.environ['VARIANT']
inp=tmp/'prior-audit'
scratch=tmp/'scratch'
out=tmp/'evidence'
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def read(p):return json.loads(p.read_bytes())
def production(lock):
    assert lock['lockfileVersion']==3
    return lock['packages'][''],{k:v for k,v in lock['packages'].items() if k and v.get('dev') is not True}
def source_ok():
    assert not scratch.is_relative_to(root) and not scratch.is_symlink()
    assert subprocess.check_output(['git','-C',str(root),'rev-parse','HEAD'],text=True).strip()==SOURCE
    assert subprocess.check_output(['git','-C',str(root),'status','--porcelain'],text=True).strip()==''
    assert sha(root/'package.json')==PINS['baseline']['package.json']
    assert sha(root/'package-lock.json')==PINS['baseline']['package-lock.json']
def prepare():
    source_ok()
    seen=set()
    for line in (inp/'SHA256SUMS').read_text().splitlines():
        digest,name=line.split(maxsplit=1);p=inp/name
        assert p.resolve().is_relative_to(inp) and p.is_file() and not p.is_symlink() and p.resolve() not in seen
        assert sha(p)==digest
        seen.add(p.resolve())
    assert len(seen)==13 and seen=={p.resolve() for p in inp.rglob('*') if p.is_file() and p.name!='SHA256SUMS'}
    assert (inp/'source-head.txt').read_text().strip()==SOURCE
    for name,digest in PINS[variant].items():assert sha(inp/name)==digest
    original=read(root/'package.json');p=read(inp/'package.json');lock=read(inp/'package-lock.json')
    assert p['scripts']==original['scripts'] and 'scripts/withdrawal-qr.test.cjs' in p['scripts']['prebuild']
    assert production(lock)==production(read(root/'package-lock.json')) and len(production(lock)[1])==163
    spawn=[(k,v) for k,v in lock['packages'].items() if k.endswith('/cross-spawn')]
    assert len(spawn)==1 and spawn[0][1]['version']=='7.0.6' and spawn[0][1]['dev'] is True
    assert lock['packages']['node_modules/rimraf']['version']=='6.1.4'
    assert lock['packages']['node_modules/rimraf/node_modules/glob']['version']=='14.0.3'
    assert lock['packages']['node_modules/rimraf/node_modules/glob']['dev'] is True
    assert 'cross-spawn' not in p['overrides'] and 'rimraf@6.1.4' not in p['overrides']
    p['overrides'].update({'cross-spawn':'7.1.0','rimraf@6.1.4':{'glob':'14.0.6'}})
    subprocess.run(['git','-C',str(root),'worktree','add','--detach',str(scratch),SOURCE],check=True)
    scratch.chmod(0o700)
    (scratch/'package.json').write_text(json.dumps(p,indent=2)+'\n')
    # npm retained the existing nested version despite the scoped override.
    # Invalidate only the affected dev-only lock entry; npm must resolve it afresh.
    del lock['packages']['node_modules/rimraf/node_modules/glob']
    (scratch/'package-lock.json').write_text(json.dumps(lock,indent=2)+'\n')
    (out/'source-head.txt').write_text(SOURCE+'\n')
def verify():
    source_ok()
    before=read(inp/'package-lock.json');after=read(scratch/'package-lock.json')
    # Preserve the resolver output even when validation rejects it.
    for name in PINS[variant]:(out/name).write_bytes((scratch/name).read_bytes())
    assert production(before)==production(after)==production(read(root/'package-lock.json'))
    spawn=[v for k,v in after['packages'].items() if k.endswith('/cross-spawn')]
    assert spawn and all(v['version']=='7.1.0' and v['dev'] is True for v in spawn)
    rim=after['packages']['node_modules/rimraf'];assert rim['version']=='6.1.4'
    assert after['packages']['node_modules/rimraf/node_modules/glob']['version']=='14.0.6'
    assert after['packages']['node_modules/rimraf/node_modules/glob']['dev'] is True
    assert after['packages']['node_modules/glob']==before['packages']['node_modules/glob']
    a,b=before['packages'],after['packages']
    changes=[{'path':k,'before':a.get(k),'after':b.get(k)} for k in sorted(set(a)|set(b)) if a.get(k)!=b.get(k)]
    for change in changes:
        assert all(v is None or v.get('dev') is True for v in [change['before'],change['after']])
    (out/'graph-diff.json').write_text(json.dumps({'productionRecords':163,'changes':changes},indent=2)+'\n')
    for name in PINS[variant]:(out/name).write_bytes((scratch/name).read_bytes())
    print('Production graph unchanged; patched paths verified')
if sys.argv[1]=='prepare':prepare()
elif sys.argv[1]=='verify':verify()
else:raise ValueError('invalid mode')
