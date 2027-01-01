import hashlib, importlib.util, io, json, tempfile, unittest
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
                path=root/g.RES/name;path.parent.mkdir(parents=True,exist_ok=True);path.write_text('@drawable/movo_splash_mark')
            (root/'public').mkdir();(root/'public/manifest.json').write_text('{"icons":[{"src":"favicon.svg"},{"src":"icon-192.png"},{"src":"icon-maskable-512.png","purpose":"maskable"}]}');(root/'public/index.html').write_text('<link href="favicon.svg"/><link href="icon-192.png"/>')
            master=Image.new('RGB',(1024,1024),'white');ImageDraw.Draw(master).ellipse((200,200,824,824),fill='#126f48')
            buf=io.BytesIO();master.save(buf,format='PNG');data=buf.getvalue();sha=hashlib.sha256(data).hexdigest()
            record=g.generate(root,data,sha,out);self.assertEqual(len(record['files']),33)
            native = out/'ios/App/App/AppIcon.icon'
            recipe = json.loads((native/'icon.json').read_text())
            self.assertEqual([layer['image-name'] for group in recipe['groups'] for layer in group['layers']], ['Wallet.png'])
            self.assertFalse(recipe['groups'][0]['layers'][0]['glass'])
            self.assertEqual((native/'Assets/Wallet.png').read_bytes(), (out/'store/apple-icon.png').read_bytes())
            with Image.open(out/'ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-Dark.png') as dark:
                self.assertEqual((dark.mode, dark.size), ('RGBA', (1024, 1024)))
                self.assertEqual(dark.getpixel((512, 512)), (18, 111, 72, 255))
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

class LauncherArtworkTest(unittest.TestCase):
    root = Path(__file__).resolve().parents[2]

    def test_colorless_glass_transmits_the_pouch_edge_through_the_clasp(self):
        for resource, size, padding in [
            ('store/google-play-icon.png', 512, 0),
            ('ios/App/App/Assets.xcassets/AppIcon-Plain.appiconset/AppIcon-Plain-Dark.png', 1024, 0),
            (g.RES+'drawable-xxxhdpi/ic_launcher_foreground.png', 432, 72),
        ]:
            with self.subTest(resource=resource), Image.open(self.root/resource) as image:
                self.assertEqual((image.size, image.mode), ((size, size), 'RGBA'))
                red, green, blue, alpha = image.split()
                self.assertEqual(red.tobytes(), green.tobytes())
                self.assertEqual(red.tobytes(), blue.tobytes())
                self.assertLess(alpha.getextrema()[1], 255)
                self.assertEqual(alpha.getpixel((0, 0)), 0)
                def point(x, y):
                    return tuple(padding + round(p*(size-2*padding)/1024) for p in (x, y))
                for position in [(275,370), (512,330), (500,700), (754,661), (854,661)]:
                    self.assertTrue(32 < alpha.getpixel(point(*position)) < 218)
                # The right wall refracts through the clasp. A uniform strap hides this edge.
                def brightness(x):
                    p = point(x,660)
                    return red.getpixel(p) * alpha.getpixel(p) / 255
                self.assertGreater(brightness(898), brightness(860) + 4)
                self.assertGreater(brightness(898), brightness(925) + 18)

    def test_round_clasp_and_pouch_corners_roll_off_without_a_bright_outline(self):
        for name in ['store/google-play-icon.png', 'ios/App/App/AppIcon.icon/Assets/Wallet.png']:
            with self.subTest(name=name), Image.open(self.root/name) as glass:
                def pixel(x, y):
                    return glass.getpixel((round(x*glass.width/1024), round(y*glass.height/1024)))
                # A half-circle cap turns away before the old square-ended clasp. The
                # pouch also rolls away earlier, leaving clear pixels outside the arc.
                for x, y in [(930, 612), (930, 711), (853, 801), (153, 245)]:
                    self.assertLess(pixel(x, y)[3], 5)
                for x, y in [(932, 661), (918, 612), (818, 799), (181, 249)]:
                    self.assertGreater(pixel(x, y)[3], 32)
                def light(x, y):
                    r, _, _, alpha = pixel(x, y)
                    return r * alpha / 255
                self.assertLess(light(169, 247), light(217, 247) - 5)
                self.assertLess(light(137, 735), light(173, 735) - 3)
                self.assertLess(light(933, 660), light(918, 660))

    def test_translucent_clasp_fits_inside_android_adaptive_mask(self):
        with Image.open(self.root / g.RES / 'drawable-xxxhdpi/ic_launcher_foreground.png') as image:
            # Include the translucent pane. The old opaque-pixel cutoff missed the whole clasp.
            alpha = image.getchannel('A').load()
            outside = (alpha[x, y] for x in range(432) for y in range(432)
                       if (x - 215.5) ** 2 + (y - 215.5) ** 2 > 132 ** 2)
            self.assertLessEqual(max(outside), 4)  # Allow subpixel resampling at the edge.

    def test_only_apple_default_icons_have_solid_backgrounds(self):
        exports = json.loads(Path(__file__).with_name('launcher-icons.json').read_text())
        for name in exports:
            if not name.endswith('.png'):
                continue
            with self.subTest(name=name), Image.open(self.root / name) as image:
                if name == 'store/apple-icon.png' or ('.appiconset/' in name and not name.endswith('-Dark.png')):
                    self.assertEqual(image.mode, 'RGB')
                    continue
                self.assertEqual(image.mode, 'RGBA')
                alpha = image.getchannel('A')
                # Even the smallest downsampled bursts must leave substantial negative space.
                # A solid round plate has just 21.5% outside its circle.
                counts = alpha.histogram()
                self.assertGreater(counts[0], image.width * image.height * .10)
                self.assertGreater(sum(counts[:32]), image.width * image.height * .35)
                if name.endswith(('_backdrop.png', '/Fireworks.png')):
                    self.assertTrue(0 < alpha.getextrema()[1] < 150)
                elif (name == 'store/google-play-icon.png' or
                      name.endswith(('/Wallet.png', '/AppIcon-Dark.png', '/AppIcon-Plain-Dark.png',
                                     '/ic_launcher_foreground.png', '/ic_wear.png')) or
                      ('/mipmap-' in name and Path(name).name.startswith('ic_launcher'))):
                    self.assertTrue(0 < alpha.getextrema()[1] < 255)
                    self.assertTrue(32 < alpha.getpixel((image.width // 2, image.height // 2)) < 218)
                else:
                    self.assertEqual(alpha.getpixel((image.width // 2, image.height // 2)), 255)

    def test_all_wallets_keep_their_size_and_fireworks_toggle(self):
        for tone in ('color', 'bronze', 'silver', 'gold', 'platinum'):
            base = 'AppIcon' if tone == 'color' else 'AppIcon-' + tone.title()
            catalog = self.root / 'ios/App/App/Assets.xcassets'
            for lit, plain in [
                (self.root / f'public/shadow/{tone}.png', self.root / f'public/shadow/{tone}-plain.png'),
                (catalog / f'{base}.appiconset/{base}-Dark.png',
                 catalog / f'{base}-Plain.appiconset/{base}-Plain-Dark.png'),
            ]:
                with self.subTest(name=lit.name), Image.open(lit) as sparks, Image.open(plain) as wallet:
                    self.assertEqual(sparks.size, wallet.size)
                    size = sparks.width
                    self.assertEqual(sparks.getpixel((size // 2, size // 2)), wallet.getpixel((size // 2, size // 2)))
                    # Measure across the flap to exclude the protruding clasp and its shadow.
                    y = round(.4 * size)
                    threshold = 32 if plain.name == 'AppIcon-Plain-Dark.png' else 200
                    ink = [x for x in range(size) if wallet.getpixel((x, y))[3] > threshold]
                    self.assertAlmostEqual((ink[-1] - ink[0] + 1) / size, .78, delta=.012)
                    self.assertAlmostEqual((ink[-1] + 1 + ink[0]) / size, 1, delta=.012)
                    sky = (0, 0, size, size // 7)
                    self.assertGreater(sparks.getchannel('A').crop(sky).getextrema()[1], 16)
                    self.assertEqual(wallet.getchannel('A').crop(sky).getextrema()[1], 0)


if __name__=='__main__':unittest.main()
