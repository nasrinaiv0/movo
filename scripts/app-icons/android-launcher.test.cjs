'use strict';
const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const { res, checkIcon, checkPlainIcon } = require('./android-launcher.cjs');
const read = p => fs.readFileSync(path.join(res, p), 'utf8');

test('default launcher matches the reviewed icon for every density, mask and Android version', () => {
  checkIcon('ic_launcher');
  checkPlainIcon('ic_launcher');
  assert.match(read('values/ic_launcher_background.xml'), /#FFFFFF/i);
});

test('the optional plain adaptive icons keep their wallet layer over a clear background', () => {
  const colors = read('values/movo_icon_plain.xml');
  for (const name of ['ic_launcher_plain', 'movo_icon_plain']) {
    assert.ok(colors.includes(`<color name="${name}">#00000000</color>`), name);
  }
});

test('API 33 themed layer retains its single-colour vector and the same size as the colour icon', () => {
  const mono = read('drawable/ic_launcher_monochrome.xml');
  assert.match(mono, /android:scaleX="0\.5014" android:scaleY="0\.5014"/);
  assert.match(mono, /android:translateX="23\.91" android:translateY="26\.42"/);
  assert.match(mono, /android:fillColor="#FFFFFFFF" android:fillType="evenOdd"/);
  assert.doesNotMatch(mono, /#20000000|#30000000/);
});

test('native splash keeps the original mark independently of the glass launcher', () => {
  const splash = read('drawable/splash.xml');
  assert.match(splash, /android:drawable="@drawable\/movo_splash_mark"/);
  assert.match(splash, /android:gravity="center"/);
  const theme = read('values/styles.xml');
  assert.match(theme, /<item name="windowSplashScreenAnimatedIcon">@drawable\/movo_splash_mark<\/item>/);
  const original = fs.readFileSync(path.join(res, 'drawable-xxxhdpi/movo_splash_mark.png'));
  assert.equal(require('node:crypto').createHash('sha256').update(original).digest('hex'),
    '1705a1b868ed39c66ad2ba5182530ee5a31e671a17533b94c714f87931b78a6b');
  assert.ok(!original.equals(fs.readFileSync(path.join(res, 'drawable-xxxhdpi/ic_launcher_foreground.png'))));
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
  assert.equal(aliases.length,10);
  const java=fs.readFileSync(path.join(res,'../java/com/nasrinai/movo/LauncherIconSelection.java'),'utf8');
  const suffixes=java.match(/SUFFIXES = \{([^}]+)\}/)[1].match(/\w+/g);
  // Android remembers the enabled alias by name, so the order and every shipped name stay.
  assert.deepEqual(suffixes,['Default','Bronze','Silver','Gold','Platinum','Plain','BronzePlain','SilverPlain','GoldPlain','PlatinumPlain']);
  for (const [i,name] of suffixes.entries()){
    const alias=aliases[i];
    assert.ok(alias.includes('android:name="com.nasrinai.movo.Launcher'+name+'"'));
    assert.ok(alias.includes('android:targetActivity="com.nasrinai.movo.MainActivity"'));
    assert.ok(alias.includes('android:enabled="'+(i===0)+'"'));
    assert.match(alias,/android.intent.category.LAUNCHER/);
    assert.doesNotMatch(alias,/android.intent.action.VIEW|android:host=/);
    const badge=name.replace(/Plain$|^Default$/,'').toLowerCase();
    const id=(badge?'movo_icon_'+badge:'ic_launcher')+(i<5?'':'_plain');
    assert.ok(alias.includes('android:icon="@mipmap/'+id+'"'));
    assert.ok(alias.includes('android:roundIcon="@mipmap/'+id+'_round"'));
  }
});

test('Wear OS uses the same round glass icon in its separate launcher', () => {
  const wear = path.resolve(__dirname, '../../android/wear/src/main');
  assert.match(fs.readFileSync(path.join(wear, 'AndroidManifest.xml'), 'utf8'), /android:icon="@drawable\/ic_wear"/);
  assert.equal(fs.existsSync(path.join(wear, 'res/drawable/ic_wear.xml')), false);
  assert.deepEqual(fs.readFileSync(path.join(wear, 'res/drawable-xxxhdpi/ic_wear.png')),
    fs.readFileSync(path.join(res, 'mipmap-xxxhdpi/ic_launcher_round.png')));
});
