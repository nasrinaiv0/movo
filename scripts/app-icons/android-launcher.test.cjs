'use strict';
const assert=require('node:assert/strict');
const test=require('node:test');
const fs=require('node:fs');
const path=require('node:path');
const {PATHS,DENSITIES,render}=require('./android-launcher.cjs');
const root=path.resolve(__dirname,'../..');
const res=path.join(root,'android/app/src/main/res');
const read=p=>fs.readFileSync(path.join(res,p),'utf8');
test('every legacy density exactly matches the deterministic MOVO wallet, not template art',()=>{
  const favicon=fs.readFileSync(path.join(root,'public/favicon.svg'),'utf8');
  for(const [color,d] of PATHS)assert.ok(favicon.includes(`fill="${color}" d="${d}"`),'Canonical favicon changed: review the launcher geometry');
  for(const [density,n] of Object.entries(DENSITIES))for(const round of [false,true]){
    const name=`mipmap-${density}/ic_launcher${round?'_round':''}.png`;
    assert.ok(fs.readFileSync(path.join(res,name)).equals(Buffer.from(render(n,round))),`${name} does not match canonical generated art`);
  }
});
test('API 26 and 33 normal/round icons reference the canonical adaptive vector and correct themed layer',()=>{
  const v=read('drawable-v24/ic_launcher_foreground.xml');
  for(const [color,d] of PATHS)assert.ok(v.includes(`android:fillColor="${color}" android:pathData="${d}"`),'Adaptive vector differs from canonical mark');
  assert.match(v,/android:scaleX="0\.48" android:scaleY="0\.48"/);
  assert.match(v,/android:translateX="24\.24" android:translateY="27\.6"/);
  assert.match(v,/android:pathData="M99 76A5 5 0 1 0 89 76A5 5 0 1 0 99 76Z"/);
  assert.match(read('drawable/ic_launcher_monochrome.xml'),/android:fillType="evenOdd"/);
  assert.match(read('values/ic_launcher_background.xml'),/#FFFFFF/i);
  for(const api of [26,33])for(const name of ['ic_launcher','ic_launcher_round']){
    const xml=read(`mipmap-anydpi-v${api}/${name}.xml`);
    assert.match(xml,/android:drawable="@drawable\/ic_launcher_foreground"/);
    assert.match(xml,/android:drawable="@color\/ic_launcher_background"/);
    assert.equal(xml.includes('<monochrome '),api===33);
    if(api===33)assert.match(xml,/android:drawable="@drawable\/ic_launcher_monochrome"/);
  }
  const manifest=fs.readFileSync(path.join(res,'../AndroidManifest.xml'),'utf8');
  assert.match(manifest,/android:icon="@mipmap\/ic_launcher"/);
  assert.match(manifest,/android:roundIcon="@mipmap\/ic_launcher_round"/);
});
test('native launch theme and portrait/landscape resources cannot select an old Capacitor splash or foreground bitmap',()=>{
  const splash=read('drawable/splash.xml');
  assert.match(splash,/android:drawable="@drawable\/ic_launcher_foreground"/);
  assert.match(splash,/android:gravity="center"/);
  const theme=read('values/styles.xml');
  assert.match(theme,/<item name="windowSplashScreenAnimatedIcon">@drawable\/ic_launcher_foreground<\/item>/);
  assert.match(theme,/<item name="windowSplashScreenBackground">@color\/ic_launcher_background<\/item>/);
  for(const dir of fs.readdirSync(res))if(fs.statSync(path.join(res,dir)).isDirectory()){
    assert.ok(!fs.existsSync(path.join(res,dir,'splash.png')),`${dir}/splash.png shadows canonical splash`);
    assert.ok(!fs.existsSync(path.join(res,dir,'ic_launcher_foreground.png')),`${dir}/ic_launcher_foreground.png is stale`);
  }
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

test('adaptive shadow layers preserve canonical geometry and themed monochrome', () => {
  const vector = read('drawable-v24/ic_launcher_foreground.xml');
  assert.match(vector, /android:translateY="3"/);
  assert.match(vector, /android:translateY="2"/);
  assert.doesNotMatch(read('drawable/ic_launcher_monochrome.xml'), /#20000000|#30000000/);
});
