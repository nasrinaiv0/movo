import hashlib, importlib.util, io, tempfile, unittest
from pathlib import Path
from PIL import Image, ImageDraw
spec=importlib.util.spec_from_file_location('generator',Path(__file__).with_name('generate-branding.py'))
g=importlib.util.module_from_spec(spec);spec.loader.exec_module(g)
class BrandingGeneratorTest(unittest.TestCase):
    def test_generated_assets_and_splash(self):
        with tempfile.TemporaryDirectory() as temp:
            root=Path(temp)/'source';out=Path(temp)/'output'
            for api in (26,33):
                for name in ('ic_launcher','ic_launcher_round'):
                    path=root/g.RES/f'mipmap-anydpi-v{api}/{name}.xml';path.parent.mkdir(parents=True,exist_ok=True);path.write_text('@drawable/ic_launcher_backdrop @drawable/ic_launcher_foreground')
            for name in ('drawable/splash.xml','values/styles.xml'):
                path=root/g.RES/name;path.parent.mkdir(parents=True,exist_ok=True);path.write_text('@drawable/ic_launcher_foreground')
            (root/'public').mkdir();(root/'public/manifest.json').write_text('{"icons":[{"src":"favicon.svg"},{"src":"icon-192.png"},{"src":"icon-maskable-512.png","purpose":"maskable"}]}');(root/'public/index.html').write_text('<link href="favicon.svg"/><link href="icon-192.png"/>')
            master=Image.new('RGB',(1024,1024),'white');ImageDraw.Draw(master).ellipse((200,200,824,824),fill='#126f48')
            buf=io.BytesIO();master.save(buf,format='PNG');data=buf.getvalue();sha=hashlib.sha256(data).hexdigest()
            record=g.generate(root,data,sha,out);self.assertEqual(len(record['files']),30)
            with Image.open(out/'public/favicon.png') as im:self.assertEqual(im.size,(32,32))
            self.assertEqual((out/'public/favicon.ico').read_bytes()[22:],(out/'public/favicon.png').read_bytes())
            for path,h in record['files'].items(): self.assertEqual(hashlib.sha256((out/path).read_bytes()).hexdigest(),h)
            for density,size in g.DENSITIES.items():
                for suffix in ('','_round'):
                    with Image.open(out/g.RES/f'mipmap-{density}/ic_launcher{suffix}.png') as im:self.assertEqual(im.size,(size,size))
            for name in ('splash-2732x2732.png','splash-2732x2732-1.png','splash-2732x2732-2.png'):
                with Image.open(out/'ios/App/App/Assets.xcassets/Splash.imageset'/name) as im:self.assertEqual(im.size,(2732,2732));self.assertEqual(im.getpixel((0,0)),(255,255,255));self.assertEqual(im.getpixel((1366,1366)),(18,111,72))
            for name in ('drawable/splash.xml','values/styles.xml'):self.assertIn('movo_seasonal_foreground',(out/g.RES/name).read_text())
            for api in (26,33):self.assertEqual((out/g.RES/f'mipmap-anydpi-v{api}/ic_launcher.xml').read_text(),'@color/ic_launcher_background @drawable/movo_seasonal_foreground')
            self.assertNotIn('maskable',(out/'public/manifest.json').read_text())
            with Image.open(out/'store/google-play-icon.png') as im:self.assertEqual((im.size,im.mode),((512,512),'RGBA'))
            self.assertLessEqual((out/'store/google-play-icon.png').stat().st_size,1024*1024)
            with Image.open(out/'store/apple-icon.png') as im:self.assertEqual((im.size,im.mode),((1024,1024),'RGB'))
            self.assertEqual(record,g.generate(root,data,sha,out))
            with self.assertRaises(ValueError):g.generate(root,data,'0'*64,out)
            with self.assertRaises(ValueError):g.generate(root,data+b'x',sha,out)
if __name__=='__main__':unittest.main()
