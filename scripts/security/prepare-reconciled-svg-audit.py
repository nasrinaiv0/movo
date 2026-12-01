"""Audit-only provenance check; never modify the checked-out package files."""
import json
import os
import hashlib
import pathlib

def main():
    t=pathlib.Path(os.environ['RUNNER_TEMP']).resolve()
    root=pathlib.Path(os.environ['GITHUB_WORKSPACE']).resolve()
    a=t/'svg-input'
    s=t/'audit-scratch'
    assert s.is_dir() and not s.is_symlink() and not s.is_relative_to(root)
    assert hashlib.sha256((a/'ARTIFACT_SHA256SUMS').read_bytes()).hexdigest()=='be4bb3456cdcbf338820f661c099fbcb894a82d666335260c7e826df0987493f'
    seen=set()
    for line in (a/'ARTIFACT_SHA256SUMS').read_text().splitlines():
        digest,name=line.split(maxsplit=1)
        p=a/name
        assert p.resolve().is_relative_to(a.resolve()) and p.is_file() and not p.is_symlink()
        assert p.resolve() not in seen and hashlib.sha256(p.read_bytes()).hexdigest()==digest
        seen.add(p.resolve())
    assert len(seen)==55
    assert seen=={p.resolve() for p in a.rglob('*') if p.is_file() and p.name!='ARTIFACT_SHA256SUMS'}
    assert (a/'source-head.txt').read_text().strip()=='00eb1b195c5c0e1fa19481b3f45f39d7ec1bd07c'
    assert (a/'svg/head.txt').read_text().strip()=='00eb1b195c5c0e1fa19481b3f45f39d7ec1bd07c'
    assert (a/'svg.exit').read_text().strip()=='0' and (a/'svg/status.txt').read_text().strip()=='0'
    old=json.loads((a/'svg/original-package.json').read_bytes())
    now=json.loads((root/'package.json').read_bytes())
    assert {k:v for k,v in old.items() if k!='scripts'}=={k:v for k,v in now.items() if k!='scripts'}
    assert 'scripts/withdrawal-qr.test.cjs' in now['scripts']['prebuild']
    assert (root/'package-lock.json').read_bytes()==(a/'svg/original-lock.json').read_bytes()
    cp=a/'svg/package.json'
    cl=a/'svg/package-lock.json'
    assert hashlib.sha256(cp.read_bytes()).hexdigest()=='8e053beede7cea395105bf68d0788d3619c255d67b401a6623fa99e1f57fcb80'
    assert hashlib.sha256(cl.read_bytes()).hexdigest()=='94f3d85ccfbf1371f9dce69e8c567b9c543eaa312ff5809fc7ba1c088e6abc1e'
    candidate=json.loads(cp.read_bytes())
    expected=dict(old['overrides'],**{'react-scripts@5.0.1':{'@svgr/webpack':'6.5.1'},'@svgr/plugin-svgo@6.5.1':{'svgo':'2.8.4'}})
    assert candidate==dict(old,overrides=expected)
    before=json.loads((root/'package-lock.json').read_bytes())
    after=json.loads(cl.read_bytes())
    prod=lambda x: (x['packages'][''],{k:v for k,v in x['packages'].items() if k and v.get('dev') is not True})
    assert before['lockfileVersion']==after['lockfileVersion']==3 and prod(before)==prod(after) and len(prod(before)[1])==163
    for name in ['package.json','package-lock.json']:
        assert (s/name).is_file() and not (s/name).is_symlink() and (s/name).read_bytes()==(root/name).read_bytes()
    (s/'package.json').write_text(json.dumps(dict(now,overrides=expected),indent=2)+'\n')
    (s/'package-lock.json').write_bytes(cl.read_bytes())
    print('Verified prior candidate; retained current scripts and identical production graph; scratch only')

if __name__=='__main__':
    main()
