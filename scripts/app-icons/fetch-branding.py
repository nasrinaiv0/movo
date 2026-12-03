"""Fetch only an explicitly approved hash from a configured HTTPS origin. No redirects."""
import argparse, hashlib, os, re, urllib.parse, urllib.request
from pathlib import Path
class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self,*args,**kwargs): return None
p=argparse.ArgumentParser();p.add_argument('--sha',required=True);p.add_argument('--out',type=Path,required=True);a=p.parse_args()
origin=os.environ.get('MOVO_BRANDING_ORIGIN','');token=os.environ.get('MOVO_BRANDING_READ_TOKEN','')
u=urllib.parse.urlsplit(origin)
if not re.fullmatch('[a-f0-9]{64}',a.sha) or u.scheme!='https' or not u.hostname or u.username or u.password or u.path not in ('','/') or u.query or u.fragment or len(token)<32:
    raise SystemExit('Branding configuration invalid')
req=urllib.request.Request(origin.rstrip('/')+'/api/owner?view=branding_build&sha='+a.sha,headers={'Authorization':'Bearer '+token,'Accept':'image/png'})
try:
    with urllib.request.build_opener(NoRedirect()).open(req,timeout=30) as response:
        if response.headers.get_content_type()!='image/png': raise ValueError()
        data=response.read(2500001)
    if len(data)>2500000 or hashlib.sha256(data).hexdigest()!=a.sha: raise ValueError()
except Exception: raise SystemExit('Approved branding download or checksum failed') from None
a.out.write_bytes(data)
