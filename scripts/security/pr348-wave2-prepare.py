"""Isolated diagnostics only. Exact reconciled source, pinned archive, unchanged production graph."""
import hashlib,json,os,pathlib,subprocess,sys
T=pathlib.Path(os.environ['RUNNER_TEMP']).resolve()
R=pathlib.Path(os.environ['GITHUB_WORKSPACE']).resolve()
I=T/'input'; S=T/'scratch'; O=T/'evidence'
SOURCE='5149420f577ce8f0071c8bd77c7bd56ab41069b5'
MODE=os.environ['MODE']
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def read(p):return json.loads(p.read_bytes())
def git(root,*args):return subprocess.check_output(['git','-C',str(root),*args],text=True).strip()
def prod(l):return l['packages'][''],{k:v for k,v in l['packages'].items() if k and v.get('dev') is not True}
def source_ok():
    assert git(R,'rev-parse','HEAD')==SOURCE and git(R,'status','--porcelain')==''
    assert not S.is_relative_to(R) and not S.is_symlink()
    assert sha(R/'package-lock.json')=='fd84e3f93f7eb2435fa43e73364c44646069792109a03ae73211d5162e77a295'
def prepare():
    source_ok()
    assert MODE in ('tar','webpack')
    assert sha(I/'SHA256SUMS')=='5ac5a82b24aeb0abc2713fdc43f0b53d981f32a2a95fe27b87a63b1e229d3759'
    seen=set()
    for line in (I/'SHA256SUMS').read_text().splitlines():
        digest,name=line.split(maxsplit=1);p=I/name
        assert p.resolve().is_relative_to(I) and p.is_file() and not p.is_symlink() and p.resolve() not in seen
        assert sha(p)==digest
        seen.add(p.resolve())
    assert len(seen)==115 and seen=={p.resolve() for p in I.rglob('*') if p.is_file() and p.name!='SHA256SUMS'}
    assert read(I/'provenance.json')['source']==SOURCE
    assert sha(I/'package.json')=='f8cfbfbe10be1d5aa4a185ade95df587b6d230cc7effff09c841cab675fc41d5'
    assert sha(I/'package-lock.json')=='1bbe1dda7273d766f3323ec50d7cf879f8f1aeb64d58ebd0553ba220efdc881c'
    package=read(I/'package.json'); lock=read(I/'package-lock.json'); orig=read(R/'package.json')
    assert {k:v for k,v in package.items() if k!='overrides'}=={k:v for k,v in orig.items() if k!='overrides'}
    assert prod(lock)==prod(read(R/'package-lock.json')) and len(prod(lock)[1])==163
    assert lock['packages']['node_modules/@capacitor/cli']['version']=='8.6.0'
    targets={'node_modules/tar':('7.5.22','8.0.0')}
    additions={'@capacitor/cli':{'tar':'8.0.0'}}
    if MODE=='webpack':
        targets.update({'node_modules/webpack-dev-server':('4.15.2','5.2.6'),'node_modules/webpack-dev-middleware':('5.3.4','7.4.6')})
        assert package['overrides']['react-scripts@5.0.1']=={'@svgr/webpack':'6.5.1'}
        package['overrides']['react-scripts@5.0.1']['webpack-dev-server']='5.2.6'
        additions['webpack-dev-server@5.2.6']={'webpack-dev-middleware':'7.4.6'}
    assert not set(additions).intersection(package['overrides'])
    package['overrides'].update(additions)
    for path,(old,new) in targets.items():
        assert lock['packages'][path]['version']==old and lock['packages'][path]['dev'] is True
        del lock['packages'][path]
    subprocess.run(['git','-C',str(R),'worktree','add','--detach',str(S),SOURCE],check=True)
    (S/'package.json').write_bytes((json.dumps(package,indent=2)+'\n').encode())
    (S/'package-lock.json').write_bytes((json.dumps(lock,indent=2)+'\n').encode())
    (O/'source-head.txt').write_text(SOURCE+'\n')
def verify():
    source_ok()
    assert git(S,'rev-parse','HEAD')==SOURCE
    for n in ['package.json','package-lock.json']:(O/n).write_bytes((S/n).read_bytes())
    prior=read(I/'package-lock.json'); lock=read(S/'package-lock.json')
    assert prod(lock)==prod(prior)==prod(read(R/'package-lock.json'))
    assert lock['packages']['node_modules/@capacitor/cli']==prior['packages']['node_modules/@capacitor/cli']
    expected={'tar':{'8.0.0'},'cross-spawn':{'7.1.0'},'websocket-driver':{'0.8.1'},'http-proxy-middleware':{'2.0.12'},'ws':{'7.5.14','8.23.0'},'terser':{'5.51.3'},'node-forge':{'1.4.4'},'webpack-dev-server':{'5.2.6'} if MODE=='webpack' else {'4.15.2'},'webpack-dev-middleware':{'7.4.6'} if MODE=='webpack' else {'5.3.4'}}
    for name,versions in expected.items():
        entries=[v for k,v in lock['packages'].items() if k.rsplit('node_modules/',1)[-1]==name]
        if MODE=='webpack' and name=='node-forge' and not entries:
            # The newer selfsigned dependency removes node-forge entirely. Only
            # permit verified absence when no manifest/lock record consumes it.
            assert not any(name in v.get(field,{}) for v in lock['packages'].values() for field in ('dependencies','devDependencies','optionalDependencies','peerDependencies'))
            continue
        assert entries and {v['version'] for v in entries}==versions and all(v.get('dev') is True for v in entries),(name,[(v['version'],v.get('dev')) for v in entries])
    a,b=prior['packages'],lock['packages'];diff=[{'path':k,'before':a.get(k),'after':b.get(k)} for k in sorted(set(a)|set(b)) if a.get(k)!=b.get(k)]
    assert all(v is None or v.get('dev') is True for d in diff for v in (d['before'],d['after']))
    (O/'graph-diff.json').write_text(json.dumps(diff,indent=2)+'\n')
    (O/'provenance.json').write_text(json.dumps({'source':SOURCE,'mode':MODE,'productionRecords':163,'package':sha(S/'package.json'),'lock':sha(S/'package-lock.json')},indent=2)+'\n')
def finish():
    source_ok()
    assert git(S,'rev-parse','HEAD')==SOURCE
    for n in ['package.json','package-lock.json']:assert sha(S/n)==sha(O/n)
    files={p.relative_to(S/'build').as_posix():sha(p) for p in sorted((S/'build').rglob('*')) if p.is_file()}
    assert 'index.html' in files and 'asset-manifest.json' in files
    (O/'build-manifest.json').write_text(json.dumps(files,indent=2)+'\n')
def checksums():
    O.mkdir(exist_ok=True)
    (O/'SHA256SUMS').write_text(''.join(f'{sha(p)}  {p.relative_to(O).as_posix()}\n' for p in sorted(O.rglob('*')) if p.is_file() and p.name!='SHA256SUMS'))
if __name__=='__main__':{'prepare':prepare,'verify':verify,'finish':finish,'checksums':checksums}[sys.argv[1]]()
