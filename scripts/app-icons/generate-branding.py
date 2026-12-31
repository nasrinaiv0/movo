"""Build-only asset generator. Input: approved 1024px PNG and its SHA-256."""
import argparse, hashlib, io, json, re
from pathlib import Path
from PIL import Image, ImageDraw

DENSITIES = dict(mdpi=48, hdpi=72, xhdpi=96, xxhdpi=144, xxxhdpi=192)
RES = 'android/app/src/main/res/'
MAX = 2500000

def digest(data): return hashlib.sha256(data).hexdigest()

def generate(root, data, sha, out):
    if not re.fullmatch(r'[a-f0-9]{64}', sha) or len(data)>MAX or digest(data)!=sha:
        raise ValueError('Master checksum or size mismatch')
    with Image.open(io.BytesIO(data), formats=['PNG']) as source:
        if source.size!=(1024,1024) or getattr(source,'n_frames',1)!=1 or source.mode not in ('RGB','RGBA'):
            raise ValueError('Expected one 1024px RGB/RGBA PNG')
        source.load()
        master=Image.new('RGB',source.size,'white')
        rgba=source.convert('RGBA'); master.paste(rgba,mask=rgba.getchannel('A'))
    files={}
    def save(path,image):
        buf=io.BytesIO(); image.save(buf,format='PNG',optimize=True); files[path]=buf.getvalue()
    def replace(path,old,new):
        original=files[path].decode() if path in files else (root/path).read_text()
        if old not in original: raise ValueError('Missing asset anchor: '+path)
        files[path]=original.replace(old,new).encode()
    for density,size in DENSITIES.items():
        for rounded in (False,True):
            img=master.resize((size,size),Image.Resampling.LANCZOS).convert('RGBA')
            if rounded:
                mask=Image.new('L',(size*4,size*4)); ImageDraw.Draw(mask).ellipse((0,0,size*4-1,size*4-1),fill=255)
                img.putalpha(mask.resize((size,size),Image.Resampling.LANCZOS))
            save(RES+f'mipmap-{density}/ic_launcher'+('_round' if rounded else '')+'.png',img)
    # Entire square artwork fits inside the circular 66dp safe zone (46dp square).
    fg=Image.new('RGBA',(432,432)); fg.paste(master.resize((184,184),Image.Resampling.LANCZOS),(124,124))
    save(RES+'drawable-nodpi/movo_seasonal_foreground.png',fg)
    for api in (26,33):
        for name in ('ic_launcher','ic_launcher_round'):
            replace(RES+f'mipmap-anydpi-v{api}/{name}.xml','@drawable/ic_launcher_foreground','@drawable/movo_seasonal_foreground')
            # The fireworks belong to the standard icon only.
            replace(RES+f'mipmap-anydpi-v{api}/{name}.xml','@drawable/ic_launcher_backdrop','@color/ic_launcher_background')
    for name in ('drawable/splash.xml', 'values/styles.xml'):
        replace(RES+name,'@drawable/movo_splash_mark','@drawable/movo_seasonal_foreground')
    save('ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png',master)
    # Keep an owner-selected seasonal icon in dark mode, including any source transparency.
    save('ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-Dark.png',rgba)
    # Preserve storyboard and existing image-set names; keep artwork within center crop.
    splash=Image.new('RGB',(2732,2732),'white'); splash.paste(master.resize((512,512),Image.Resampling.LANCZOS),(1110,1110))
    for name in ('splash-2732x2732.png','splash-2732x2732-1.png','splash-2732x2732-2.png'):
        save('ios/App/App/Assets.xcassets/Splash.imageset/'+name,splash)
    for name,size in [('favicon.png',32),('icon-192.png',192),('icon-512.png',512),('apple-touch-icon.png',180)]:
        save('public/'+name,master.resize((size,size),Image.Resampling.LANCZOS))
    # Keep clients requesting the legacy favicon URL on the same approved artwork.
    import struct
    png = files['public/favicon.png']
    files['public/favicon.ico'] = struct.pack('<HHHBBBBHHII', 0, 1, 1, 32, 32, 0, 0, 1, 24, len(png), 22) + png
    manifest=json.loads((root/'public/manifest.json').read_text()); manifest['icons']=[x for x in manifest['icons'] if not x['src'].endswith('.svg') and x.get('purpose')!='maskable']
    files['public/manifest.json']=(json.dumps(manifest,indent=2)+'\n').encode()
    html=(root/'public/index.html').read_text(); html=re.sub(r'<link\b[^>]*href="[^"\n]*favicon\.svg"[^>]*>','',html); files['public/index.html']=html.encode()
    save('store/google-play-icon.png',master.resize((512,512),Image.Resampling.LANCZOS).convert('RGBA'))
    if len(files['store/google-play-icon.png'])>1024*1024: raise ValueError('Google Play icon exceeds 1024 KB')
    save('store/apple-icon.png',master)
    # Icon Composer takes precedence over the catalog. Keep a selected seasonal master
    # intact on modern iOS too, with no default wallet effects or firework layer.
    native = 'ios/App/App/AppIcon.icon/'
    files[native+'Assets/Wallet.png'] = files['store/apple-icon.png']
    recipe = {
        'fill': {'solid': 'gray:1.00000,1.00000'},
        'groups': [{
            'layers': [{'name': 'Approved artwork', 'image-name': 'Wallet.png', 'glass': False}],
            'specular': False,
            'shadow': {'kind': 'none', 'opacity': 0},
            'translucency': {'enabled': False, 'value': .5},
        }],
        'supported-platforms': {'squares': ['iOS']},
    }
    files[native+'icon.json'] = (json.dumps(recipe, indent=2)+'\n').encode()
    for path,content in files.items():
        dst=(out/path); dst.parent.mkdir(parents=True,exist_ok=True); dst.write_bytes(content)
    record={'masterSha256':sha,'files':{p:digest(v) for p,v in sorted(files.items())}}
    (out/'branding-provenance.json').write_text(json.dumps(record,indent=2)+'\n')
    return record

if __name__=='__main__':
    p=argparse.ArgumentParser(); p.add_argument('--master',type=Path,required=True);p.add_argument('--sha',required=True);p.add_argument('--root',type=Path,default=Path('.'));p.add_argument('--out',type=Path,required=True);a=p.parse_args()
    print(json.dumps(generate(a.root,a.master.read_bytes(),a.sha,a.out)))
