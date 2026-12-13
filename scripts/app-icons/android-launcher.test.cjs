'use strict';
const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const { res, checkIcon } = require('./android-launcher.cjs');
const read = p => fs.readFileSync(path.join(res, p), 'utf8');

test('default launcher matches Shadow HD for every density, mask and Android version', () => {
  checkIcon('ic_launcher', 'ic_launcher_background', '9f3f382082792f9fb9aed3c3e20a11871eedf4b9ed0fbbdec5ec785549bd656c');
  assert.match(read('values/ic_launcher_background.xml'), /#FFFFFF/i);
});

test('API 33 themed layer retains its single-colour vector and canonical proportions', () => {
  const mono = read('drawable/ic_launcher_monochrome.xml');
  assert.match(mono, /android:scaleX="0\.48" android:scaleY="0\.48"/);
  assert.match(mono, /android:translateX="24\.24" android:translateY="27\.6"/);
  assert.match(mono, /android:fillColor="#FFFFFFFF" android:fillType="evenOdd"/);
  assert.doesNotMatch(mono, /#20000000|#30000000/);
});

test('native splash uses the adaptive Shadow HD foreground in all orientations', () => {
  const splash = read('drawable/splash.xml');
  assert.match(splash, /android:drawable="@drawable\/ic_launcher_foreground"/);
  assert.match(splash, /android:gravity="center"/);
  const theme = read('values/styles.xml');
  assert.match(theme, /<item name="windowSplashScreenAnimatedIcon">@drawable\/ic_launcher_foreground<\/item>/);
  assert.match(theme, /<item name="windowSplashScreenBackground">@color\/ic_launcher_background<\/item>/);
  for (const dir of fs.readdirSync(res)) {
    assert.ok(!fs.existsSync(path.join(res, dir, 'splash.png')), `${dir}/splash.png shadows canonical splash`);
  }
  const manifest = read('../AndroidManifest.xml');
  assert.match(manifest, /android:icon="@mipmap\/ic_launcher"/);
  assert.match(manifest, /android:roundIcon="@mipmap\/ic_launcher_round"/);
});

test('launcher aliases never disable MainActivity or carry auth filters; exactly one starts enabled',()=>{
  const manifest=fs.readFileSync(path.join(res,'../AndroidManifest.xml'),'utf8');
  const activity=manifest.match(/<activity\s[\s\S]*?<\/activity>/)[0];
  assert.doesNotMatch(activity,/android.intent.category.LAUNCHER/);
  assert.match(activity,/android:name="\.MainActivity"/);
  assert.match(activity,/android:host="auth-callback"/);
  assert.match(activity,/android:host="wear-log"/);
  const aliases=[...manifest.matchAll(/<activity-alias\s[\s\S]*?<\/activity-alias>/g)].map(m=>m[0]);
  assert.equal(aliases.length,5);
  for (const [i,name] of ['Default','Bronze','Silver','Gold','Platinum'].entries()){
    const alias=aliases[i];
    assert.ok(alias.includes('android:name="com.nasrinai.movo.Launcher'+name+'"'));
    assert.ok(alias.includes('android:targetActivity="com.nasrinai.movo.MainActivity"'));
    assert.ok(alias.includes('android:enabled="'+(i===0)+'"'));
    assert.match(alias,/android.intent.category.LAUNCHER/);
    assert.doesNotMatch(alias,/android.intent.action.VIEW|android:host=/);
    const id=i===0?'ic_launcher':'movo_icon_'+name.toLowerCase();
    assert.ok(alias.includes('android:icon="@mipmap/'+id+'"'));
    assert.ok(alias.includes('android:roundIcon="@mipmap/'+id+'_round"'));
  }
});

test('Wear OS uses the same round Shadow HD icon in its separate launcher', () => {
  const wear = path.resolve(__dirname, '../../android/wear/src/main');
  assert.match(fs.readFileSync(path.join(wear, 'AndroidManifest.xml'), 'utf8'), /android:icon="@drawable\/ic_wear"/);
  assert.equal(fs.existsSync(path.join(wear, 'res/drawable/ic_wear.xml')), false);
  assert.deepEqual(fs.readFileSync(path.join(wear, 'res/drawable-xxxhdpi/ic_wear.png')),
    fs.readFileSync(path.join(res, 'mipmap-xxxhdpi/ic_launcher_round.png')));
});
